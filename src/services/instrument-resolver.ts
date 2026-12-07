import { CONFIG_KEY_ACCESS_TOKEN, CONFIG_KEY_API_KEY } from '@/constants/config-keys';

// Cache instrument tokens to avoid repeated API calls
const tokenCache = new Map<string, number>();
let cacheExpiry: Date | null = null;

export const resolveSymbolsToTokens = async (symbols: string[]): Promise<number[]> => {
  const currentTime = new Date();

  // Refresh cache every 30 minutes
  if (!cacheExpiry || currentTime.getTime() > cacheExpiry.getTime()) {
    await refreshInstrumentCache(currentTime);
  }

  const missingSymbols = symbols.filter((s) => !tokenCache.has(s));
  if (missingSymbols.length > 0) {
    await lookupMissingSymbols(missingSymbols);
  }

  return symbols
    .map((s) => tokenCache.get(s))
    .filter((t): t is number => t !== undefined);
};

const refreshInstrumentCache = async (currentTime: Date) => {
  const { getAppConfigValue } = await import('@/services/app-config');
  const apiKey = await getAppConfigValue(CONFIG_KEY_API_KEY);

  if (!apiKey) {
    console.warn('[InstrumentResolver] Kite API key not configured');
    return;
  }

  const accessToken = await getAppConfigValue(CONFIG_KEY_ACCESS_TOKEN);

  try {
    const response = await fetch('https://api.kite.trade/instruments', {
      headers: { 'X-Kite-Token': accessToken || '' },
    });

    if (!response.ok) {
      console.error('[InstrumentResolver] Failed to fetch instruments:', response.status);
      return;
    }

    const instruments = (await response.json()) as {
      exchange_token: string;
      trading_symbol: string;
    }[];

    for (const inst of instruments) {
      if (inst.exchange_token && inst.trading_symbol) {
        tokenCache.set(inst.trading_symbol.toUpperCase(), parseInt(inst.exchange_token, 10));
      }
    }

    cacheExpiry = new Date(currentTime.getTime() + 30 * 60 * 1000);
    console.log(`[InstrumentResolver] Cached ${tokenCache.size} instruments`);
  } catch (error) {
    console.error('[InstrumentResolver] Failed to refresh instrument cache:', error);
  }
};

const lookupMissingSymbols = async (symbols: string[]) => {
  const { getAppConfigValue } = await import('@/services/alert');
  const accessToken = await getAppConfigValue(CONFIG_KEY_ACCESS_TOKEN);

  if (!accessToken) {
    console.warn('[InstrumentResolver] Access token not configured');
    return;
  }

  try {
    const response = await fetch('https://api.kite.trade/instruments/search', {
      method: 'POST',
      headers: {
        'X-Kite-Token': accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q: symbols.join(' ') }),
    });

    if (!response.ok) {
      console.error('[InstrumentResolver] Search failed:', response.status);
      return;
    }

    const results = (await response.json()) as { exchange_token: string; trading_symbol: string }[];
    for (const result of results) {
      if (result.exchange_token && result.trading_symbol) {
        tokenCache.set(result.trading_symbol.toUpperCase(), parseInt(result.exchange_token, 10));
      }
    }
  } catch (error) {
    console.error('[InstrumentResolver] Failed to search symbols:', error);
  }
};

export const getInstrumentToken = (symbol: string): number | undefined => {
  return tokenCache.get(symbol.toUpperCase());
};
