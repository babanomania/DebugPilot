ALTER TABLE "issues" ADD COLUMN "summary" text;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "repro_steps" jsonb;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "deterministic_script" text;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "refined_script" text;