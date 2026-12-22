import { z } from 'zod';

export const createAlertSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(2, 'Symbol must be at least 2 characters'),
  triggerPrice: z.number().positive('Trigger price must be positive'),
  // buyPrice: z.number().positive('Buy price must be positive'),
  stopLoss: z.number().positive('Stop loss must be positive'),
  targetPrice: z.number().positive('Target price must be positive'),
});

export const manualTriggerSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(2, 'Symbol must be at least 2 characters'),
  triggerPrice: z.number().positive('Trigger price must be positive'),
  // buyPrice: z.number().positive('Buy price must be positive'),
  stopLoss: z.number().positive('Stop loss must be positive'),
  targetPrice: z.number().positive('Target price must be positive'),
});

export const alertListFiltersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(1000).default(10),
  status: z.enum(['PENDING', 'TRIGGERED', 'CANCELLED']).optional(),
  symbol: z.string().trim().optional(),
  sort: z.enum(['createdAt', 'symbol', 'triggerPrice']).default('createdAt'),
  direction: z.enum(['asc', 'desc']).default('desc'),
});

export const updateAlertSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(2).optional(),
  triggerPrice: z.number().positive().optional(),
  // buyPrice: z.number().positive().optional(),
  stopLoss: z.number().positive().optional(),
  targetPrice: z.number().positive().optional(),
});

export const kiteConfigSchema = z.object({
  apiKey: z.string().min(5, 'API key is required'),
  apiSecret: z.string().min(5, 'API secret is required'),
  accessToken: z.string().min(10, 'Access token is required'),
});

export const webhookUrlSchema = z.object({
  url: z.string().url('Must be a valid URL'),
});

export type CreateAlertInput = z.infer<typeof createAlertSchema>;
export type ManualTriggerInput = z.infer<typeof manualTriggerSchema>;
export type AlertListFilters = z.infer<typeof alertListFiltersSchema>;
export type UpdateAlertInput = z.infer<typeof updateAlertSchema>;
export type KiteConfigInput = z.infer<typeof kiteConfigSchema>;
export type WebhookUrlInput = z.infer<typeof webhookUrlSchema>;
