import 'server-only';

import { KiteTicker } from 'kiteconnect';
import * as alertRepo from '@/repositories/alert';
import * as appConfigRepo from '@/repositories/app-config';
import * as subscriptionManager from './subscription-manager';
import { CONFIG_KEY_ACCESS_TOKEN, CONFIG_KEY_API_KEY, CONFIG_KEY_WEBHOOK_URL } from '@/constants/config-keys';
import { Alert } from '@/types/domain';

// ==================== Singleton Kite Ticker ====================

let tickerInstance: any = null;
let connected = false;
let lastTickTime: Date | null = null;
let webhookDeliveryFailures = 0;

// Cached config — avoids DB reads on every reconnect attempt
let cachedApiKey: string | null = null;
let cachedAccessToken: string | null = null;
let configFetched = false;

// ==================== Event Handlers ====================

const onTicks = async (ticks: { instrument_token: number; last_price: number }[]) => {
  lastTickTime = new Date();

  for (const tick of ticks) {
    console.log(`[KiteTicker] ${new Date().toISOString()} token=${tick.instrument_token} price=${tick.last_price}`);

    // O(1) in-memory lookup — no DB hit per tick
    const pendingAlerts = subscriptionManager.getPendingAlertsForToken(tick.instrument_token);
    for (const alert of pendingAlerts) {
      const triggerPrice = Number(alert.triggerPrice);
      if (tick.last_price >= triggerPrice) {
        await fireAlert(alert, tick.last_price);
      }
    }
  }
};

const fireAlert = async (alert: Alert, actualPrice: number): Promise<void> => {
  try {
    const triggeredAt = new Date();

    // Atomic compare-and-set: only transitions if the alert is still PENDING.
    // A null result means another handler already fired it — skip the webhook.
    const updated = await alertRepo.markAlertTriggered(alert.id, {
      triggeredAt,
      triggeredPrice: actualPrice,
      triggerType: 'AUTOMATIC',
    });
    if (!updated) {
      console.log(`[KiteTicker] Alert ${alert.symbol} already triggered — skipping webhook`);
      return;
    }

    const config = await appConfigRepo.getAppConfigByKey(CONFIG_KEY_WEBHOOK_URL);
    const webhookUrl = config?.value;
    const webhookBodyObj = {
      ticker: alert.symbol,
      action: 'BUY',
      priceClose: actualPrice,
      priceOpen: Number(alert.triggerPrice),
      time: triggeredAt,
      volume: '',
      interval: '1D',
      sl: Number(alert.stopLoss),
      tp: Number(alert.targetPrice),
      strategy: 'V1_Trend_Follower',
    };
    console.log(`[KiteTicker] webhook body : ${JSON.stringify(webhookBodyObj)}`);
    if (webhookUrl) {
      const response = await globalThis.fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(webhookBodyObj),
      });

      if (!response.ok) {
        webhookDeliveryFailures++;
        console.error(`[KiteTicker] Webhook delivery failed for ${alert.symbol}: ${response.status}`);
      } else {
        webhookDeliveryFailures = 0;
      }
    } else {
      console.warn(`[KiteTicker] No webhook URL configured for alert ${alert.symbol}`);
    }

    // The alert is no longer PENDING, so its token drops out of the desired
    // set — unless another PENDING alert still references it.
    await subscriptionManager.reconcile();
  } catch (error) {
    console.error(`[KiteTicker] Error firing alert for ${alert.symbol}:`, error);
  }
};

const onConnect = async () => {
  connected = true;
  console.log('[KiteTicker] WebSocket connected');

  subscriptionManager.init(tickerInstance);

  // Resolve any alerts whose instrument token is missing (e.g. the instrument
  // API was down when the alert was created) and persist the resolved tokens,
  // so the manager's next reconcile picks them up.
  await resolveMissingTokens();

  // Subscribe to every token referenced by a PENDING alert. The manager reads
  // the desired state from the DB and applies the diff against what is
  // currently subscribed.
  await subscriptionManager.reconcile();

  // Start the self-healing timer (idempotent — safe on every reconnect).
  subscriptionManager.onStart();
};

const resolveMissingTokens = async (): Promise<void> => {
  const allPending = await alertRepo.findAllPendingAlerts();
  const missing = allPending.filter((a) => a.instrumentToken === null);
  if (missing.length === 0) return;

  const { resolveSymbolsToTokens } = await import('@/services/instrument-resolver');
  const { updateAlertInstrumentToken } = await import('@/repositories/alert');

  // Resolve per-symbol so each token is persisted against the right alert.
  // resolveSymbolsToTokens returns tokens positionally and silently drops
  // unresolved symbols, which would misalign the array — so resolve one at
  // a time and skip whatever fails.
  for (const alert of missing) {
    const tokens = await resolveSymbolsToTokens([alert.symbol]);
    const token = tokens[0];
    if (token) {
      await updateAlertInstrumentToken(alert.userId, alert.id, token);
    }
  }
};

const onDisconnect = (error: Error) => {
  connected = false;
  console.log('[KiteTicker] WebSocket disconnected:', error.message);
};

const onError = (error: Error) => {
  console.error('[KiteTicker] WebSocket error:', error.message);
};

const onClose = (reason: string) => {
  connected = false;
  console.log('[KiteTicker] WebSocket closed:', reason);
};

const onReconnect = (reconnectCount: number, reconnectInterval: number) => {
  console.log(`[KiteTicker] Reconnecting: attempt ${reconnectCount}, interval ${reconnectInterval}s`);
};

const onNoReconnect = () => {
  connected = false;
  console.error('[KiteTicker] Max reconnection attempts reached');
};

// ==================== Public API ====================

export const getTicker = async (): Promise<any> => {
  if (!tickerInstance) {
    // Lazy-fetch config once, then cache in memory
    if (!configFetched) {
      const { getAppConfigValue } = await import('@/services/app-config');
      cachedApiKey = await getAppConfigValue(CONFIG_KEY_API_KEY);
      cachedAccessToken = await getAppConfigValue(CONFIG_KEY_ACCESS_TOKEN);
      configFetched = true;

      // Clear cache on config change (credentials rotated)
      if (!cachedApiKey || !cachedAccessToken) {
        configFetched = false;
        throw new Error('Kite API key or access token not configured');
      }
    }

    tickerInstance = new (KiteTicker as any)({
      api_key: cachedApiKey,
      access_token: cachedAccessToken,
      reconnect: true,
      max_retry: 100,
      max_delay: 60,
    });

    tickerInstance.on('ticks', onTicks);
    tickerInstance.on('connect', onConnect);
    tickerInstance.on('disconnect', onDisconnect);
    tickerInstance.on('error', onError);
    tickerInstance.on('close', onClose);
    tickerInstance.on('reconnect', onReconnect);
    tickerInstance.on('noreconnect', onNoReconnect);

    // Auto-connect on first creation
    tickerInstance.connect();
  }

  if (!connected) {
    // On reconnect, check if credentials changed in DB
    if (configFetched) {
      const { getAppConfigValue } = await import('@/services/app-config');
      const newApiKey = await getAppConfigValue(CONFIG_KEY_API_KEY);
      const newAccessToken = await getAppConfigValue(CONFIG_KEY_ACCESS_TOKEN);

      if (newApiKey !== cachedApiKey || newAccessToken !== cachedAccessToken) {
        // Credentials changed — invalidate cache and rebuild
        cachedApiKey = newApiKey;
        cachedAccessToken = newAccessToken;
        configFetched = false;
        if (!cachedApiKey || !cachedAccessToken) {
          configFetched = true; // prevent retry loop
          throw new Error('Kite API key or access token not configured');
        }
        // Force rebuild the ticker instance with new credentials
        tickerInstance = null;
        return getTicker(); // retry with fresh instance
      }
    }

    tickerInstance.connect();
  }

  return tickerInstance;
};

export const getKiteStatus = () => ({
  connected,
  ...subscriptionManager.getStatus(),
  maxSubscriptions: 20,
  lastTickTime: lastTickTime?.toISOString() ?? null,
  webhookDeliveryFailures,
});

export const disconnect = () => {
  if (tickerInstance) {
    tickerInstance.disconnect();
    connected = false;
  }
  // Clear cached config so reconnect picks up any credential changes
  configFetched = false;
  cachedApiKey = null;
  cachedAccessToken = null;
};

export const isTickerConnected = () => connected;
