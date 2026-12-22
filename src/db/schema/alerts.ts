import {
  pgTable,
  timestamp,
  uuid,
  varchar,
  integer,
  numeric,
  pgEnum,
  text,
  index as pgIndex,
  unique as pgUnique,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { user } from './auth-schema';

export const alertStatusEnum = pgEnum('alert_status', ['PENDING', 'TRIGGERED', 'CANCELLED']);
export const alertTypeEnum = pgEnum('alert_type', ['AUTOMATIC', 'MANUAL']);

export const alerts = pgTable(
  'alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: varchar('symbol', { length: 20 }).notNull(),
    instrumentToken: integer('instrument_token'),
    triggerPrice: numeric('trigger_price', { precision: 10, scale: 2, mode: 'number' }).notNull(),
    // buyPrice: numeric('buy_price', { precision: 10, scale: 2, mode: 'number' }).notNull(),
    stopLoss: numeric('stop_loss', { precision: 10, scale: 2, mode: 'number' }).notNull(),
    targetPrice: numeric('target_price', { precision: 10, scale: 2, mode: 'number' }).default(0).notNull(),
    status: alertStatusEnum('status').default('PENDING').notNull(),
    triggeredAt: timestamp('triggered_at', { withTimezone: true }),
    triggeredPrice: numeric('triggered_price', { precision: 10, scale: 2, mode: 'number' }),
    triggerType: alertTypeEnum('trigger_type').default('AUTOMATIC'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    pgIndex('alerts_user_status_idx').on(table.userId, table.status),
    pgIndex('alerts_user_symbol_idx').on(table.userId, table.symbol),
    pgUnique('alerts_user_symbol_unique').on(table.userId, table.symbol),
  ],
);

export type Alert = typeof alerts.$inferSelect;
export type NewAlert = typeof alerts.$inferInsert;
