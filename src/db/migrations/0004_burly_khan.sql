ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "google_id" varchar(64);--> statement-breakpoint
CREATE UNIQUE INDEX "uq_users_google_id" ON "users" USING btree ("google_id") WHERE "users"."google_id" IS NOT NULL;