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
    console.log(`[InstrumentResolver] Missing ${missingSymbols.length} symbol(s) in cache: ${missingSymbols.join(', ')}`);
    await lookupMissingSymbols(missingSymbols);
  }

  const resolved = symbols
    .map((s) => tokenCache.get(s))
    .filter((t): t is number => t !== undefined);

  const notFound = symbols.filter((s) => !resolved.includes(tokenCache.get(s) as number));
  if (notFound.length > 0) {
    console.warn(`[InstrumentResolver] Could not resolve tokens for: ${notFound.join(', ')}`);
  }

  return resolved;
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
    // Kite docs: GET /instruments returns CSV, not JSON
    // Columns: instrument_token, exchange_token, tradingsymbol, name, last_price, expiry, strike, tick_size, lot_size, instrument_type, segment, exchange
    // Filter by NSE equity segment only (equity stocks, no F&O)
    const response = await fetch('https://api.kite.trade/instruments?exchange=NSE', {
      headers: { 'X-Kite-Token': accessToken || '', 'X-Kite-Version': '3' },
    });

    if (!response.ok) {
      console.error('[InstrumentResolver] Failed to fetch instruments:', response.status);
      return;
    }

    const csvText = await response.text();

    // Parse CSV: skip header row, extract tradingsymbol → instrument_token
    const lines = csvText.trim().split('\n');
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',');
      // index 0 = instrument_token, index 2 = tradingsymbol
      const instrumentToken = cols[0]?.trim();
      const tradingSymbol = cols[2]?.trim();
      const segment = cols[11]?.trim(); // segment column (NSE, NFO, etc.)

      // Only cache NSE equity instruments (skip F&O, BSE, commodities)
      if (instrumentToken && tradingSymbol && segment === 'NSE') {
        tokenCache.set(tradingSymbol.toUpperCase(), parseInt(instrumentToken, 10));
      }
    }

    cacheExpiry = new Date(currentTime.getTime() + 30 * 60 * 1000);
    console.log(`[InstrumentResolver] Cached ${tokenCache.size} NSE instruments`);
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
        'X-Kite-Version': '3',
      },
      body: JSON.stringify({ q: symbols.join(' ') }),
    });

    if (!response.ok) {
      console.error('[InstrumentResolver] Search failed:', response.status);
      return;
    }

    const data = await response.json();
    const results = data?.data?.instruments || [];
    console.log(`[InstrumentResolver] Search returned ${results.length} result(s) for: ${symbols.join(', ')}`);

    for (const result of results) {
      const instrumentToken = result?.instrument_token;
      const tradingSymbol = result?.tradingsymbol;
      const segment = result?.segment;

      if (instrumentToken && tradingSymbol) {
        const normalizedSymbol = tradingSymbol.toUpperCase();
        // Check if this result matches any of our requested symbols
        const matches = symbols.some(
          (s) => normalizedSymbol.startsWith(s.toUpperCase()) || s.toUpperCase().startsWith(normalizedSymbol.split('*')[0]),
        );
        if (matches) {
          tokenCache.set(normalizedSymbol, parseInt(instrumentToken, 10));
        }
      }
    }
  } catch (error) {
    console.error('[InstrumentResolver] Failed to search symbols:', error);
  }
};

export const getInstrumentToken = (symbol: string): number | undefined => {
  return tokenCache.get(symbol.toUpperCase());
};
