CREATE TYPE "public"."alert_status" AS ENUM('PENDING', 'TRIGGERED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."alert_type" AS ENUM('AUTOMATIC', 'MANUAL');--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"symbol" varchar(20) NOT NULL,
	"instrument_token" integer,
	"trigger_price" numeric(10, 2) NOT NULL,
	"buy_price" numeric(10, 2) NOT NULL,
	"stop_loss" numeric(10, 2) NOT NULL,
	"status" "alert_status" DEFAULT 'PENDING' NOT NULL,
	"triggered_at" timestamp with time zone,
	"trigger_type" "alert_type" DEFAULT 'AUTOMATIC',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alerts_user_symbol_unique" UNIQUE("user_id","symbol")
);
--> statement-breakpoint
CREATE TABLE "app_config" (
	"key" varchar(100) PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"category" varchar(50) NOT NULL,
	"description" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alerts_user_status_idx" ON "alerts" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "alerts_user_symbol_idx" ON "alerts" USING btree ("user_id","symbol");