import { db } from '@/db/client';
import { alerts, NewAlert } from '@/db/schema';
import { AlertListFilters } from '@/schemas/alert';
import { Alert } from '@/types/domain';
import { and, asc, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import { requireSession } from '@/lib/auth-session';

export const findAlertsForUser = async (userId: string, filters: AlertListFilters) => {
  const conditions = [eq(alerts.userId, userId)];

  if (filters.status) {
    conditions.push(eq(alerts.status, filters.status));
  }
  if (filters.symbol) {
    conditions.push(ilike(alerts.symbol, `%${filters.symbol}%`));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (filters.page - 1) * filters.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select()
      .from(alerts)
      .where(whereClause)
      .limit(filters.pageSize)
      .offset(offset),
    db.select({ total: sql<number>`count(*)` }).from(alerts).where(whereClause),
  ]);

  return {
    rows: rows as Alert[],
    total: Number(countResult[0]?.total ?? 0),
  };
};

export const findAlerts = async (filters: AlertListFilters) => {
  const { user } = await requireSession();
  return findAlertsForUser(user.id, filters);
};

export const findPendingAlerts = async (userId: string): Promise<Alert[]> => {
  return db
    .select()
    .from(alerts)
    .where(and(eq(alerts.userId, userId), eq(alerts.status, 'PENDING')))
    .orderBy(asc(alerts.symbol));
};

// Global variant — used by the subscription manager, which owns the single
// shared Kite WebSocket connection and therefore needs every user's pending
// alerts, not just one session's.
export const findAllPendingAlerts = async (): Promise<Alert[]> => {
  return db.select().from(alerts).where(eq(alerts.status, 'PENDING')).orderBy(asc(alerts.symbol));
};

export const findPendingAlertsByToken = async (instrumentToken: number): Promise<Alert[]> => {
  return db
    .select()
    .from(alerts)
    .where(and(eq(alerts.instrumentToken, instrumentToken), eq(alerts.status, 'PENDING')))
    .orderBy(asc(alerts.symbol));
};

// Atomic compare-and-set transition PENDING -> TRIGGERED. The WHERE clause on
// status makes this a true CAS: only the first UPDATE to match the PENDING row
// gets it back in RETURNING; every later UPDATE sees status='TRIGGERED',
// matches zero rows, and returns null so the caller skips the webhook.
// No requireSession() here — this is a system-initiated transition from the
// WebSocket tick handler, which runs outside any request scope.
export const markAlertTriggered = async (
  id: string,
  data: {
    triggeredAt: Date;
    triggeredPrice: number;
    triggerType: 'AUTOMATIC' | 'MANUAL';
  },
): Promise<Alert | null> => {
  const result = await db
    .update(alerts)
    .set({ ...data, status: 'TRIGGERED' as const, updatedAt: new Date() })
    .where(and(eq(alerts.id, id), eq(alerts.status, 'PENDING')))
    .returning();
  return (result[0] ?? null) as Alert | null;
};

export const findAlertBySymbol = async (userId: string, symbol: string): Promise<Alert | null> => {
  return db
    .query.alerts
    .findFirst({
      where: and(eq(alerts.userId, userId), eq(alerts.symbol, symbol)),
    })
    .then((result) => result ?? null);
};

export const findAlertById = async (id: string): Promise<Alert | null> => {
  const { user } = await requireSession();
  return db
    .query.alerts
    .findFirst({
      where: and(eq(alerts.id, id), eq(alerts.userId, user.id)),
    })
    .then((result) => result ?? null);
};

export const createAlerts = async (newAlerts: NewAlert[]): Promise<Alert[]> => {
  if (newAlerts.length === 0) {
    return [];
  }
  return db.insert(alerts).values(newAlerts).onConflictDoNothing().returning() as Promise<Alert[]>;
};

export const updateAlert = async (id: string, updates: Record<string, unknown>): Promise<Alert | null> => {
  const { user } = await requireSession();
  const result = await db
    .update(alerts)
    .set(updates)
    .where(and(eq(alerts.id, id), eq(alerts.userId, user.id)))
    .returning();
  return (result[0] ?? null) as Alert | null;
};

export const updateAlertInstrumentToken = async (
  userId: string,
  alertId: string,
  instrumentToken: number,
): Promise<Alert | null> => {
  const result = await db
    .update(alerts)
    .set({ instrumentToken, updatedAt: new Date() })
    .where(and(eq(alerts.id, alertId), eq(alerts.userId, userId)))
    .returning();
  return (result[0] ?? null) as Alert | null;
};

export const deleteAlert = async (userId: string, id: string): Promise<boolean> => {
  const result = await db
    .delete(alerts)
    .where(and(eq(alerts.id, id), eq(alerts.userId, userId)));
  return (result as any).changes > 0;
};

export const cancelPendingAlertsBySymbol = async (userId: string, symbols: string[]): Promise<void> => {
  if (symbols.length === 0) return;
  await db
    .update(alerts)
    .set({ status: 'CANCELLED' as const })
    .where(and(eq(alerts.userId, userId), inArray(alerts.symbol, symbols), eq(alerts.status, 'PENDING')));
};

export const getAlertStats = async (userId: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [activeCount, triggeredTodayCount, lastTriggered] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)` })
      .from(alerts)
      .where(and(eq(alerts.userId, userId), eq(alerts.status, 'PENDING'))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(alerts)
      .where(
        and(
          eq(alerts.userId, userId),
          eq(alerts.status, 'TRIGGERED'),
          sql`${alerts.triggeredAt} >= ${today.toISOString()}`,
        ),
      ),
    db
      .select({ triggeredAt: alerts.triggeredAt })
      .from(alerts)
      .where(and(eq(alerts.userId, userId), eq(alerts.status, 'TRIGGERED')))
      .orderBy(desc(alerts.triggeredAt))
      .limit(1),
  ]);

  return {
    activeAlerts: Number(activeCount[0]?.count ?? 0),
    triggeredToday: Number(triggeredTodayCount[0]?.count ?? 0),
    lastTriggered: lastTriggered[0]?.triggeredAt?.toISOString() ?? null,
  };
};

export type AlertWithDetails = NonNullable<Awaited<ReturnType<typeof findAlertById>>>;
