ALTER TABLE "projects" ADD COLUMN "conversion_critical_routes" jsonb;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "slack_webhook_url" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "verification_min_sessions" integer;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "verification_min_hours" integer;