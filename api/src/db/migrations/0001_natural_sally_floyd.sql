CREATE TABLE IF NOT EXISTS "ask_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"answerable" boolean NOT NULL,
	"citations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ask_history_question_length" CHECK (char_length("question") >= 1 AND char_length("question") <= 500)
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ask_history" ADD CONSTRAINT "ask_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ask_history" ADD CONSTRAINT "ask_history_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ask_history" ADD CONSTRAINT "ask_history_user_id_workspace_id_workspace_memberships_user_id_workspace_id_fk" FOREIGN KEY ("user_id","workspace_id") REFERENCES "public"."workspace_memberships"("user_id","workspace_id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ask_history_workspace_user_created_idx" ON "ask_history" USING btree ("workspace_id","user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "wm_user_id_unique" UNIQUE("user_id");