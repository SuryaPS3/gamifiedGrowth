CREATE TABLE "attributes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"system_key" varchar(32) NOT NULL,
	"name" varchar(50) NOT NULL,
	"color" varchar(7) DEFAULT '#7c3aed' NOT NULL,
	"icon" varchar(32) DEFAULT 'zap' NOT NULL,
	"daily_xp_cap" integer DEFAULT 100 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_attributes_id_user" UNIQUE("id","user_id")
);
--> statement-breakpoint
CREATE TABLE "badges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(64) NOT NULL,
	"name" varchar(80) NOT NULL,
	"description" text NOT NULL,
	"icon" varchar(64) NOT NULL,
	"badge_type" varchar(32) DEFAULT 'milestone' NOT NULL,
	"trigger_level" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "badges_slug_unique" UNIQUE("slug"),
	CONSTRAINT "chk_badge_type" CHECK ("badges"."badge_type" IN ('milestone', 'special_exam'))
);
--> statement-breakpoint
CREATE TABLE "rest_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"rest_date" date NOT NULL,
	"reason" varchar(40),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "specializations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"attribute_id" uuid NOT NULL,
	"system_key" varchar(32) NOT NULL,
	"name" varchar(50) NOT NULL,
	"icon" varchar(32) DEFAULT 'star',
	"is_pinned" boolean DEFAULT false NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_specializations_id_attr" UNIQUE("id","attribute_id")
);
--> statement-breakpoint
CREATE TABLE "task_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"attribute_id" uuid NOT NULL,
	"specialization_id" uuid,
	"xp_base" integer NOT NULL,
	"xp_awarded" integer NOT NULL,
	"log_date" date NOT NULL,
	"period_key" varchar(16) NOT NULL,
	"client_op_id" uuid,
	"duration_min" integer,
	"voided_at" timestamp with time zone,
	"logged_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"attribute_id" uuid NOT NULL,
	"specialization_id" uuid,
	"title" varchar(120) NOT NULL,
	"xp_value" integer NOT NULL,
	"is_debuff" boolean DEFAULT false NOT NULL,
	"frequency" varchar(20) DEFAULT 'daily' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_task_sign" CHECK (("tasks"."is_debuff" AND "tasks"."xp_value" < 0) OR (NOT "tasks"."is_debuff" AND "tasks"."xp_value" BETWEEN 1 AND 100)),
	CONSTRAINT "chk_task_freq" CHECK ("tasks"."frequency" IN ('daily', 'weekly', 'one_off'))
);
--> statement-breakpoint
CREATE TABLE "user_badges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"badge_id" uuid NOT NULL,
	"status" varchar(16) DEFAULT 'granted' NOT NULL,
	"metadata" jsonb,
	"awarded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_categorization_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"keyword" varchar(80) NOT NULL,
	"attribute_id" uuid NOT NULL,
	"specialization_id" uuid,
	"is_debuff" boolean DEFAULT false NOT NULL,
	"source" varchar(16) DEFAULT 'learned' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"timezone" varchar(64) DEFAULT 'Asia/Kolkata' NOT NULL,
	"rest_shields_per_week" integer DEFAULT 1 NOT NULL,
	"email_verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "attributes" ADD CONSTRAINT "attributes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rest_days" ADD CONSTRAINT "rest_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "specializations" ADD CONSTRAINT "specializations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "specializations" ADD CONSTRAINT "specializations_attribute_id_attributes_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attributes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_logs" ADD CONSTRAINT "task_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_logs" ADD CONSTRAINT "task_logs_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_logs" ADD CONSTRAINT "task_logs_attribute_id_attributes_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attributes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_logs" ADD CONSTRAINT "task_logs_specialization_id_specializations_id_fk" FOREIGN KEY ("specialization_id") REFERENCES "public"."specializations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_attribute_id_attributes_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attributes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_specialization_id_specializations_id_fk" FOREIGN KEY ("specialization_id") REFERENCES "public"."specializations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "fk_tasks_attr_user" FOREIGN KEY ("attribute_id","user_id") REFERENCES "public"."attributes"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "fk_tasks_spec_attr" FOREIGN KEY ("specialization_id","attribute_id") REFERENCES "public"."specializations"("id","attribute_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_badge_id_badges_id_fk" FOREIGN KEY ("badge_id") REFERENCES "public"."badges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_categorization_rules" ADD CONSTRAINT "user_categorization_rules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_categorization_rules" ADD CONSTRAINT "user_categorization_rules_attribute_id_attributes_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attributes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_categorization_rules" ADD CONSTRAINT "user_categorization_rules_specialization_id_specializations_id_fk" FOREIGN KEY ("specialization_id") REFERENCES "public"."specializations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_attributes_user_name_active" ON "attributes" USING btree ("user_id","name") WHERE "attributes"."is_archived" = FALSE;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_rest_days_user_date" ON "rest_days" USING btree ("user_id","rest_date");--> statement-breakpoint
CREATE INDEX "idx_sessions_user" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_specializations_user_name_active" ON "specializations" USING btree ("user_id","name") WHERE "specializations"."is_archived" = FALSE;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_log_once_per_period" ON "task_logs" USING btree ("user_id","task_id","period_key") WHERE "task_logs"."voided_at" IS NULL AND "task_logs"."xp_base" > 0;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_log_op" ON "task_logs" USING btree ("user_id","client_op_id") WHERE "task_logs"."client_op_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_logs_user_date" ON "task_logs" USING btree ("user_id","log_date");--> statement-breakpoint
CREATE INDEX "idx_logs_user_attr" ON "task_logs" USING btree ("user_id","attribute_id");--> statement-breakpoint
CREATE INDEX "idx_logs_user_spec" ON "task_logs" USING btree ("user_id","specialization_id");--> statement-breakpoint
CREATE INDEX "idx_tasks_user_active" ON "tasks" USING btree ("user_id","archived_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_badges_user_badge" ON "user_badges" USING btree ("user_id","badge_id");--> statement-breakpoint
CREATE INDEX "idx_user_badges_user" ON "user_badges" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_cat_rules_user_keyword" ON "user_categorization_rules" USING btree ("user_id","keyword");--> statement-breakpoint
CREATE INDEX "idx_cat_rules_user" ON "user_categorization_rules" USING btree ("user_id");