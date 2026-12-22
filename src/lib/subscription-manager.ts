import 'server-only';

import type { Ticker } from 'kiteconnect';
import * as alertRepo from '@/repositories/alert';
import { Alert } from '@/types/domain';

// ==================== Internal state ====================
//
// The manager is the single source of truth for "what should be subscribed."
// desiredTokens is derived from the DB (PENDING alerts); actualTokens mirrors
// what the Kite SDK is currently subscribed to. pendingAlertsByToken is an
// in-memory cache so the tick handler can do an O(1) lookup instead of a
// per-tick DB query.

let tickerInstance: Ticker | null = null;
// actualTokens mirrors what the Kite SDK is currently subscribed to — it is the
// baseline for the diff on every reconcile. Subscriptions do not survive a
// disconnect, so init() resets this when a new connection is established.
let actualTokens: Set<number> = new Set();
// O(1) token -> alerts lookup for the tick handler. Only alerts with a
// resolved token are subscribable, so only those appear here.
let pendingAlertsByToken: Map<number, Alert[]> = new Map();
// The full desired-state list (every PENDING alert, with or without a resolved
// token), kept for reporting.
let allPendingAlerts: Alert[] = [];
let lastReconcileTime: Date | null = null;

// Coalescing: events are edge-triggered hints ("something changed"); reconcile
// is level-triggered ("re-read the DB and converge"). If a reconcile is
// already in flight when a new one is requested, we don't start a second —
// we mark dirty and re-run when the first finishes. This makes concurrent
// mutations safe without a lock.
let reconciling = false;
let dirty = false;
let selfHealTimer: ReturnType<typeof setInterval> | null = null;

const SELF_HEAL_INTERVAL_MS = 60_000;

// ==================== Public API ====================

export const init = (ticker: Ticker): void => {
  tickerInstance = ticker;
  // A new connection starts with no subscriptions (they do not survive a
  // disconnect), so reset the baseline — the next reconcile then subscribes to
  // the full desired set instead of diffing against a stale set.
  actualTokens = new Set();
};

// Start the self-healing timer. Idempotent — calling it on every reconnect
// must not spawn a second interval.
export const onStart = (): void => {
  if (selfHealTimer) return;
  selfHealTimer = setInterval(() => {
    void reconcile();
  }, SELF_HEAL_INTERVAL_MS);
};

export const stop = (): void => {
  if (selfHealTimer) {
    clearInterval(selfHealTimer);
    selfHealTimer = null;
  }
};

// ==================== Reconciliation ====================

export const reconcile = async (): Promise<void> => {
  if (reconciling) {
    dirty = true;
    return;
  }
  reconciling = true;
  try {
    do {
      dirty = false;
      await doReconcile();
    } while (dirty);
  } finally {
    reconciling = false;
  }
};

const doReconcile = async (): Promise<void> => {
  try {
    // 1. Refresh desired state from DB (single source of truth)
    allPendingAlerts = await alertRepo.findAllPendingAlerts();

    const newDesired = new Set<number>();
    const newCache = new Map<number, Alert[]>();
    for (const alert of allPendingAlerts) {
      if (alert.instrumentToken !== null) {
        newDesired.add(alert.instrumentToken);
        const existing = newCache.get(alert.instrumentToken) ?? [];
        existing.push(alert);
        newCache.set(alert.instrumentToken, existing);
      }
    }

    // 2. Diff desired vs. actual
    const toSubscribe = [...newDesired].filter((t) => !actualTokens.has(t));
    const toUnsubscribe = [...actualTokens].filter((t) => !newDesired.has(t));

    // 3. Apply
    if (toSubscribe.length > 0 && tickerInstance) {
      tickerInstance.subscribe(toSubscribe);
      tickerInstance.setMode(tickerInstance.modeQuote, toSubscribe);
    }
    if (toUnsubscribe.length > 0 && tickerInstance) {
      tickerInstance.unsubscribe(toUnsubscribe);
    }

    // 4. Update in-memory state. If the SDK instance is missing (not yet
    // initialized), we still update the cache so the tick handler has data,
    // but we do NOT claim the tokens are subscribed — actualTokens stays
    // empty until a real connection applies them.
    if (tickerInstance) {
      actualTokens = new Set(newDesired);
    }
    pendingAlertsByToken = newCache;
    lastReconcileTime = new Date();

    console.log(
      `[SubscriptionManager] Reconciled: +${toSubscribe.length} -${toUnsubscribe.length} tokens ` +
        `(desired=${newDesired.size}, actual=${actualTokens.size})`,
    );
  } catch (error) {
    console.error('[SubscriptionManager] Reconcile failed:', error);
    // Don't crash the tick handler — keep the previous cache
  }
};

// ==================== Lookup for the tick handler ====================

export const getPendingAlertsForToken = (token: number): Alert[] => {
  return pendingAlertsByToken.get(token) ?? [];
};

// The full desired-state list, refreshed on every reconcile. Used by the sync
// endpoints to report what the subscription set currently covers.
export const getPendingAlerts = (): Alert[] => {
  return allPendingAlerts;
};

export const getSubscribedTokens = (): number[] => {
  return Array.from(actualTokens);
};

export const getStatus = () => {
  return {
    subscribedCount: actualTokens.size,
    lastReconcileTime: lastReconcileTime?.toISOString() ?? null,
  };
};