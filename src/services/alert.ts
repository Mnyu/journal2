import { NewAlert, AppConfig } from '@/db/schema';
import { NotFoundError, ValidationError, ConflictError, InternalError } from '@/lib/errors';
import { buildPagination } from '@/lib/pagination';
import { AlertListFilters, alertListFiltersSchema, CreateAlertInput, UpdateAlertInput } from '@/schemas/alert';
import { Alert, AppConfig as AppConfigDomain } from '@/types/domain';
import { AlertDTO, AlertStatsDTO, CreateAlertDTO, KiteConfigDTO, UpdateAlertDTO } from '@/types/dto';
import { flattenError } from 'zod';
import 'server-only';

// ==================== Repository Access ====================

const alertRepo = await import('@/repositories/alert');

// ==================== DTO Builders ====================

export const buildAlertDTO = (alert: Alert): AlertDTO => ({
  id: alert.id,
  symbol: alert.symbol,
  instrumentToken: alert.instrumentToken,
  triggerPrice: Number(alert.triggerPrice),
  // buyPrice: Number(alert.buyPrice),
  stopLoss: Number(alert.stopLoss),
  targetPrice: Number(alert.targetPrice),
  status: alert.status,
  triggeredAt: alert.triggeredAt?.toISOString() ?? null,
  triggeredPrice: alert.triggeredPrice != null ? Number(alert.triggeredPrice) : null,
  triggerType: alert.triggerType ?? null,
  createdAt: alert.createdAt.toISOString(),
  updatedAt: alert.updatedAt.toISOString(),
});

const buildAlertStatsDTO = (stats: {
  activeAlerts: number;
  triggeredToday: number;
  lastTriggered: string | null;
}): AlertStatsDTO => ({
  ...stats,
  webhookSuccess: true,
});

// ==================== Alert CRUD ====================

export const getAlerts = async (
  userId: string,
  filters: AlertListFilters,
): Promise<{ data: AlertDTO[]; pagination: any }> => {
  const parsed = alertListFiltersSchema.safeParse(filters);
  if (!parsed.success) {
    throw new ValidationError('Input validation failed', flattenError(parsed.error).fieldErrors);
  }
  const parsedFilters = parsed.data;
  const queryResult = await alertRepo.findAlertsForUser(userId, parsedFilters);
  const pagination = buildPagination(parsedFilters.page, parsedFilters.pageSize, queryResult.total);
  return {
    data: queryResult.rows.map(buildAlertDTO),
    pagination,
  };
};

export const getAlertById = async (id: string): Promise<AlertDTO> => {
  const alert = await alertRepo.findAlertById(id);
  if (!alert) {
    throw new NotFoundError('Alert not found');
  }
  return buildAlertDTO(alert);
};

export const getActiveAlerts = async (userId: string): Promise<Alert[]> => {
  return alertRepo.findPendingAlerts(userId);
};

export const createAlert = async (userId: string, input: CreateAlertInput): Promise<AlertDTO> => {
  const existing = await alertRepo.findAlertBySymbol(userId, input.symbol);
  if (existing) {
    throw new ConflictError(`Alert for symbol ${input.symbol} already exists`);
  }

  // Resolve symbol to instrument token at creation time
  const tokens = await resolveSymbolsToTokens([input.symbol.toUpperCase()]);
  const instrumentToken = tokens[0] ?? null;

  const newAlert: NewAlert = {
    userId,
    symbol: input.symbol.toUpperCase(),
    triggerPrice: input.triggerPrice,
    // buyPrice: input.buyPrice,
    stopLoss: input.stopLoss,
    targetPrice: input.targetPrice,
    status: 'PENDING',
    instrumentToken,
  };

  const created = await alertRepo.createAlerts([newAlert]);
  if (created.length === 0) {
    throw new InternalError('Failed to create alert');
  }
  return buildAlertDTO(created[0]);
};

export const updateAlert = async (id: string, input: UpdateAlertInput): Promise<AlertDTO> => {
  const existing = await alertRepo.findAlertById(id);
  if (!existing) {
    throw new NotFoundError('Alert not found');
  }
  if (existing.status !== 'PENDING') {
    throw new ValidationError('Only pending alerts can be updated');
  }

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (input.symbol) {
    const normalized = input.symbol.toUpperCase();
    const otherAlert = await alertRepo.findAlertBySymbol(existing.userId, normalized);
    if (otherAlert && otherAlert.id !== id) {
      throw new ConflictError(`Alert for symbol ${normalized} already exists`);
    }
    updateData.symbol = normalized;
  }
  if (input.triggerPrice !== undefined) updateData.triggerPrice = input.triggerPrice;
  // if (input.buyPrice !== undefined) updateData.buyPrice = input.buyPrice;
  if (input.stopLoss !== undefined) updateData.stopLoss = input.stopLoss;
  if (input.targetPrice !== undefined) updateData.targetPrice = input.targetPrice;

  const updated = await alertRepo.updateAlert(id, updateData);
  if (!updated) {
    throw new InternalError('Failed to update alert');
  }
  return buildAlertDTO(updated);
};

export const deleteAlert = async (userId: string, id: string): Promise<void> => {
  const deleted = await alertRepo.deleteAlert(userId, id);
  // If already deleted (e.g., cascade, or concurrent delete), that's fine —
  // the desired end state (alert gone) is achieved.
  if (!deleted) {
    return;
  }
};

export const cancelAlert = async (id: string): Promise<AlertDTO> => {
  const existing = await alertRepo.findAlertById(id);
  if (!existing) {
    throw new NotFoundError('Alert not found');
  }
  const updated = await alertRepo.updateAlert(id, { status: 'CANCELLED' as const, updatedAt: new Date() });
  if (!updated) {
    throw new InternalError('Failed to cancel alert');
  }
  return buildAlertDTO(updated);
};

export const getAlertStats = async (userId: string): Promise<AlertStatsDTO> => {
  const stats = await alertRepo.getAlertStats(userId);
  return buildAlertStatsDTO(stats);
};

// ==================== Symbol to Token Resolution ====================

export const resolveSymbolsToTokens = async (symbols: string[]): Promise<number[]> => {
  const { resolveSymbolsToTokens: resolveTokens } = await import('./instrument-resolver');
  return resolveTokens(symbols);
};

export const cancelPendingAlertsBySymbol = async (userId: string, symbols: string[]): Promise<void> => {
  await alertRepo.cancelPendingAlertsBySymbol(userId, symbols);
};

// ==================== Webhook Firing ====================

export const fireWebhook = async (alert: Alert): Promise<void> => {
  const { CONFIG_KEY_WEBHOOK_URL } = await import('@/constants/config-keys');
  const { getAppConfigByKey } = await import('@/repositories/app-config');
  const config = await getAppConfigByKey(CONFIG_KEY_WEBHOOK_URL);
  const webhookBodyObj = {
    ticker: alert.symbol,
    action: 'BUY',
    priceClose: Number(alert.triggeredPrice),
    priceOpen: Number(alert.triggerPrice),
    time: alert.triggeredAt,
    volume: '',
    interval: '1D',
    sl: Number(alert.stopLoss),
    tp: Number(alert.targetPrice),
    strategy: 'V1_Trend_Follower',
  };
  console.log(`[AlertService] webhook body : ${webhookBodyObj}`);
  const webhookUrl = config?.value ?? null;
  if (!webhookUrl) {
    console.warn(`[AlertService] No webhook URL configured for alert ${alert.symbol}`);
    return;
  }

  try {
    const response = await globalThis.fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(webhookBodyObj),
    });

    if (!response.ok) {
      console.error(`[AlertService] Webhook delivery failed for ${alert.symbol}: ${response.status}`);
    } else {
      console.log(`[AlertService] Webhook delivered successfully for ${alert.symbol}`);
    }
  } catch (error) {
    console.error(`[AlertService] Webhook delivery error for ${alert.symbol}:`, error);
  }
};

// ==================== App Config ====================

export const getAppConfigValue = async (key: string): Promise<string | null> => {
  const { getAppConfigValue: getAppConfig } = await import('@/services/app-config');
  return getAppConfig(key);
};

export const saveKiteConfig = async (apiKey: string, apiSecret: string, accessToken: string): Promise<void> => {
  const { saveKiteConfig: saveKite } = await import('@/services/app-config');
  await saveKite(apiKey, apiSecret, accessToken);
};

export const getKiteConfig = async (): Promise<KiteConfigDTO> => {
  const { getKiteConfig: getKite } = await import('@/services/app-config');
  const { CONFIG_KEY_API_KEY, CONFIG_KEY_API_SECRET, CONFIG_KEY_ACCESS_TOKEN } =
    await import('@/constants/config-keys');
  const apiKey = await getAppConfigValue(CONFIG_KEY_API_KEY);
  const apiSecret = await getAppConfigValue(CONFIG_KEY_API_SECRET);
  const accessToken = await getAppConfigValue(CONFIG_KEY_ACCESS_TOKEN);
  return {
    connected: !!apiKey && !!apiSecret && !!accessToken,
    subscribedCount: 0,
  };
};

export const getWebhookUrl = async (): Promise<string | null> => {
  const { getWebhookUrl: getWebhook } = await import('@/services/app-config');
  return getWebhook();
};

export const deleteKiteConfig = async (): Promise<void> => {
  const { deleteKiteConfig: deleteKite } = await import('@/services/app-config');
  await deleteKite();
};
