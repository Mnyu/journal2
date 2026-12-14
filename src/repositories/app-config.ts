import { db } from '@/db/client';
import { appConfig } from '@/db/schema';
import { eq, asc } from 'drizzle-orm';
import { AppConfig } from '@/types/domain';

export const getAppConfigByKey = async (key: string) => {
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
