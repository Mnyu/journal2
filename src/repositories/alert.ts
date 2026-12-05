import { db } from '@/db/client';
import { alerts, appConfig, NewAlert } from '@/db/schema';
import { AlertListFilters } from '@/schemas/alert';
import { Alert, AppConfig } from '@/types/domain';
import { and, asc, desc, eq, ilike, sql } from 'drizzle-orm';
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

export const findPendingAlertsByToken = async (instrumentToken: number): Promise<Alert[]> => {
  return db
    .select()
    .from(alerts)
    .where(and(eq(alerts.instrumentToken, instrumentToken), eq(alerts.status, 'PENDING')))
    .orderBy(asc(alerts.symbol));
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
    .where(and(eq(alerts.userId, userId), (alerts.symbol as any).in(symbols), eq(alerts.status, 'PENDING')));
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

export const getAppConfigByKey = async (key: string): Promise<AppConfig | null> => {
  const result = await db.select().from(appConfig).where(eq(appConfig.key, key)).limit(1);
  return (result[0] ?? null) as AppConfig | null;
};

export const upsertAppConfig = async (key: string, value: string, category: string, description?: string): Promise<void> => {
  await db
    .insert(appConfig)
    .values({ key, value, category, description: description ?? null })
    .onConflictDoUpdate({ target: appConfig.key, set: { value, updatedAt: new Date() } });
};

export const deleteAppConfigByKey = async (key: string): Promise<void> => {
  await db.delete(appConfig).where(eq(appConfig.key, key));
};

export const getAllAppConfig = async (): Promise<AppConfig[]> => {
  return db.select().from(appConfig).orderBy(asc(appConfig.key));
};

export type AlertWithDetails = NonNullable<Awaited<ReturnType<typeof findAlertById>>>;
