import { z } from 'zod';

export const upsertConfigSchema = z.object({
  key: z.enum(['kite.api_key', 'kite.api_secret', 'kite.access_token', 'alert.webhook_url']),
  value: z.string(),
});

export type UpsertConfigInput = z.infer<typeof upsertConfigSchema>;
