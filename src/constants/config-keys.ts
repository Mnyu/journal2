/**
 * Configuration keys used in the `app_config` table.
 *
 * Every string literal used with `getAppConfigValue`, `upsertAppConfig`,
 * or `deleteAppConfigByKey` must come from this module — it is the single
 * source of truth for config key names, categories, and descriptions.
 */

// ==================== Kite (Zerodha) ====================

export const CONFIG_KEY_API_KEY = 'kite.api_key' as const;
export const CONFIG_KEY_API_SECRET = 'kite.api_secret' as const;
export const CONFIG_KEY_ACCESS_TOKEN = 'kite.access_token' as const;

// ==================== Alerting ====================

export const CONFIG_KEY_WEBHOOK_URL = 'alert.webhook_url' as const;

// ==================== Category helpers ====================

export const KITE_CATEGORY = 'kite' as const;
export const ALERT_CATEGORY = 'alert' as const;

// ==================== Lookup map ====================

/** All valid config keys — use this for validation / dropdowns / docs. */
export const CONFIG_KEYS = [
  CONFIG_KEY_API_KEY,
  CONFIG_KEY_API_SECRET,
  CONFIG_KEY_ACCESS_TOKEN,
  CONFIG_KEY_WEBHOOK_URL,
] as const;

export type ConfigKey = (typeof CONFIG_KEYS)[number];
