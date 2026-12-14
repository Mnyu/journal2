import 'server-only';
import {
  CONFIG_KEY_ACCESS_TOKEN,
  CONFIG_KEY_API_KEY,
  CONFIG_KEY_API_SECRET,
  CONFIG_KEY_WEBHOOK_URL,
  type ConfigKey,
  CONFIG_KEYS,
  ALERT_CATEGORY,
  KITE_CATEGORY,
} from '@/constants/config-keys';

const appConfigRepo = await import('@/repositories/app-config');

// ==================== Generic Config CRUD ====================

/** Read any config value by its key. */
export const getAppConfigValue = async (key: string): Promise<string | null> => {
  const config = await appConfigRepo.getAppConfigByKey(key);
  return config?.value ?? null;
};

/** Upsert any config entry by key. */
export const saveAppConfigValue = async (key: string, value: string): Promise<void> => {
  await appConfigRepo.upsertAppConfig(key, value, '', `Config: ${key}`);
};

/** Delete a config entry by key. */
export const deleteAppConfigValue = async (key: string): Promise<void> => {
  await appConfigRepo.deleteAppConfigByKey(key);
};

/** Read all config values at once. */
export const getAllConfigValues = async (): Promise<Record<ConfigKey, string | null>> => {
  const values = await Promise.all(
    CONFIG_KEYS.map(async (k) => ({
      key: k,
      value: await getAppConfigValue(k),
    })),
  );
  const record: Record<ConfigKey, string | null> = {
    [CONFIG_KEY_API_KEY]: null,
    [CONFIG_KEY_API_SECRET]: null,
    [CONFIG_KEY_ACCESS_TOKEN]: null,
    [CONFIG_KEY_WEBHOOK_URL]: null,
  };
  for (const { key, value } of values) {
    record[key] = value;
  }
  return record;
};

// ==================== Kite (Zerodha) ====================

export const saveKiteConfig = async (apiKey: string, apiSecret: string, accessToken: string): Promise<void> => {
  await appConfigRepo.upsertAppConfig(CONFIG_KEY_API_KEY, apiKey, KITE_CATEGORY, 'Zerodha API key');
  await appConfigRepo.upsertAppConfig(CONFIG_KEY_API_SECRET, apiSecret, KITE_CATEGORY, 'Zerodha API secret');
  await appConfigRepo.upsertAppConfig(CONFIG_KEY_ACCESS_TOKEN, accessToken, KITE_CATEGORY, 'Zerodha OAuth access token');
};

export const getKiteConfig = async (): Promise<string | null> => {
  const apiKey = await getAppConfigValue(CONFIG_KEY_API_KEY);
  const accessToken = await getAppConfigValue(CONFIG_KEY_ACCESS_TOKEN);
  return apiKey && accessToken ? 'configured' : null;
};

export const deleteKiteConfig = async (): Promise<void> => {
  await appConfigRepo.deleteAppConfigByKey(CONFIG_KEY_API_KEY);
  await appConfigRepo.deleteAppConfigByKey(CONFIG_KEY_API_SECRET);
  await appConfigRepo.deleteAppConfigByKey(CONFIG_KEY_ACCESS_TOKEN);
};

// ==================== Alerting ====================

export const saveWebhookUrl = async (url: string): Promise<void> => {
  await appConfigRepo.upsertAppConfig(CONFIG_KEY_WEBHOOK_URL, url, ALERT_CATEGORY, 'Webhook endpoint URL for alert notifications');
};

export const getWebhookUrl = async (): Promise<string | null> => {
  return getAppConfigValue(CONFIG_KEY_WEBHOOK_URL);
};
