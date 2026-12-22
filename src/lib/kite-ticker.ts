import 'server-only';

import { KiteTicker } from 'kiteconnect';
import * as alertRepo from '@/repositories/alert';
import * as appConfigRepo from '@/repositories/app-config';
import { CONFIG_KEY_ACCESS_TOKEN, CONFIG_KEY_API_KEY, CONFIG_KEY_WEBHOOK_URL } from '@/constants/config-keys';

// ==================== Singleton Kite Ticker ====================

let tickerInstance: any = null;
let connected = false;
let subscribedTokens: Set<number> = new Set();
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

    const pendingAlerts = await alertRepo.findPendingAlertsByToken(tick.instrument_token);
    for (const alert of pendingAlerts) {
      const triggerPrice = Number(alert.triggerPrice);
      if (tick.last_price >= triggerPrice) {
        await fireAlert(alert, tick.last_price);
      }
    }
  }
};

const fireAlert = async (
  alert: {
    id: string;
    symbol: string;
    triggerPrice: string | number;
    // buyPrice: string | number;
    stopLoss: string | number;
    targetPrice: string | number;
  },
  actualPrice: number,
): Promise<void> => {
  try {
    const triggeredAt = new Date();

    await alertRepo.updateAlert(alert.id, {
      status: 'TRIGGERED',
      triggeredAt,
      triggeredPrice: actualPrice.toString(),
      triggerType: 'AUTOMATIC',
    });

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
  } catch (error) {
    console.error(`[KiteTicker] Error firing alert for ${alert.symbol}:`, error);
  }
};

const subscribe = async () => {
  connected = true;
  console.log('[KiteTicker] WebSocket connected');

  const { requireSession } = await import('@/lib/auth-session');
  const session = await requireSession();
  const pendingAlerts = await alertRepo.findPendingAlerts(session.user.id);

  // Tokens persisted in DB at alert creation time
  const dbTokens = pendingAlerts.map((a) => a.instrumentToken).filter((t): t is number => t !== null);

  // Resolve missing/failed tokens via API (old alerts or API down during creation)
  const missingAlerts = pendingAlerts.filter((a) => a.instrumentToken === null);
  let runtimeTokens: number[] = [];
  if (missingAlerts.length > 0) {
    const { resolveSymbolsToTokens } = await import('@/services/instrument-resolver');
    runtimeTokens = await resolveSymbolsToTokens(missingAlerts.map((a) => a.symbol));

    // Persist resolved tokens back to DB so next reconnect uses them
    const { updateAlertInstrumentToken } = await import('@/repositories/alert');
    for (let i = 0; i < missingAlerts.length; i++) {
      const alert = missingAlerts[i];
      const token = runtimeTokens[i];
      if (token) {
        await updateAlertInstrumentToken(session.user.id, alert.id, token);
      }
    }
  }

  const allTokens = [...dbTokens, ...runtimeTokens];
  if (allTokens.length > 0) {
    tickerInstance?.subscribe(allTokens);
    tickerInstance?.setMode(tickerInstance.modeQuote, allTokens);
    subscribedTokens = new Set(allTokens);
  } else {
    console.warn('[KiteTicker] No tokens to subscribe — instrument API may be unavailable');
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
    tickerInstance.on('connect', subscribe);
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

export const subscribeToTokens = async (tokens: number[]): Promise<void> => {
  const ticker = await getTicker();
  const newTokens = tokens.filter((t) => !subscribedTokens.has(t));
  if (newTokens.length > 0) {
    ticker.subscribe(newTokens);
    ticker.setMode(ticker.modeQuote, newTokens);
    for (const t of newTokens) subscribedTokens.add(t);
  }
};

export const unsubscribeFromTokens = async (tokens: number[]): Promise<void> => {
  if (tickerInstance) {
    tickerInstance.unsubscribe(tokens);
    for (const t of tokens) subscribedTokens.delete(t);
  }
};

export const getSubscribedTokens = (): number[] => {
  return Array.from(subscribedTokens);
};

export const getKiteStatus = () => ({
  connected,
  subscribedCount: subscribedTokens.size,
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
