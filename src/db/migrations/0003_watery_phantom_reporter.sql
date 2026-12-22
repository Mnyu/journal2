ALTER TABLE "alerts" ADD COLUMN "target_price" numeric(10, 2) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "alerts" DROP COLUMN "buy_price";