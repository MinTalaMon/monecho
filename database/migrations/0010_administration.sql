ALTER TABLE "user" ADD COLUMN suspended boolean NOT NULL DEFAULT false;
ALTER TABLE creators ADD COLUMN publishing text NOT NULL DEFAULT 'active'
  CHECK (publishing IN ('active','restricted','suspended'));
ALTER TABLE podcasts ADD COLUMN moderation text NOT NULL DEFAULT 'allowed'
  CHECK (moderation IN ('allowed','restricted'));
ALTER TABLE episodes ADD COLUMN moderation text NOT NULL DEFAULT 'allowed'
  CHECK (moderation IN ('allowed','restricted'));
ALTER TABLE categories ADD COLUMN display_order integer NOT NULL DEFAULT 100
  CHECK(display_order BETWEEN 0 AND 99999);
CREATE UNIQUE INDEX category_name_key ON categories(catalog_key(name));
ALTER TABLE comments ADD COLUMN prior_hider text REFERENCES "user"(id),
  ADD CHECK (prior_hider IS NULL OR status='removed');

CREATE VIEW public_podcasts AS
  SELECT p.id FROM podcasts p JOIN creators c ON c.id=p.creator_id JOIN "user" u ON u.id=c.user_id
  WHERE p.status='published' AND p.moderation='allowed' AND c.publishing<>'suspended' AND NOT u.suspended;

CREATE TABLE sign_in_days (
  user_id text REFERENCES "user"(id) ON DELETE CASCADE,
  day date NOT NULL,
  PRIMARY KEY(user_id,day)
);
INSERT INTO sign_in_days SELECT DISTINCT "userId",("createdAt" AT TIME ZONE 'UTC')::date FROM "session";
CREATE INDEX login_dates ON sign_in_days(day,user_id);
CREATE FUNCTION check_account_session() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "user" WHERE id=NEW."userId" AND NOT suspended FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account unavailable' USING ERRCODE='42501'; END IF;
  INSERT INTO sign_in_days VALUES(NEW."userId",(NEW."createdAt" AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER account_session BEFORE INSERT ON "session" FOR EACH ROW EXECUTE FUNCTION check_account_session();

CREATE TABLE platform_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  creator_onboarding boolean NOT NULL DEFAULT true
);
INSERT INTO platform_settings DEFAULT VALUES;

ALTER TABLE reports ADD COLUMN assigned_to text REFERENCES "user"(id),
  ADD COLUMN resolved_at timestamptz,
  ADD CHECK(resolved_at IS NULL OR status IN ('resolved','dismissed'));
CREATE INDEX report_assignment ON reports(assigned_to,status);
CREATE INDEX report_target ON reports(target_type,coalesce(podcast_id,episode_id,creator_id,comment_id),created_at DESC);
CREATE TABLE report_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id text NOT NULL REFERENCES reports(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 1500),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX report_notes_recent ON report_notes(report_id,created_at DESC,id);

CREATE TABLE moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  administrator_id text NOT NULL REFERENCES "user"(id),
  report_id text REFERENCES reports(id),
  user_id text REFERENCES "user"(id),
  creator_id text REFERENCES creators(id),
  podcast_id text REFERENCES podcasts(id),
  episode_id text REFERENCES episodes(id),
  comment_id text REFERENCES comments(id),
  target_type text NOT NULL CHECK(target_type IN ('user','creator','podcast','episode','comment','report')),
  action text NOT NULL,
  reason text NOT NULL CHECK(char_length(btrim(reason)) BETWEEN 3 AND 500),
  previous_status text NOT NULL,
  new_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK(num_nonnulls(user_id,creator_id,podcast_id,episode_id,comment_id)=
    CASE WHEN target_type='report' THEN 0 ELSE 1 END),
  CHECK(CASE target_type WHEN 'user' THEN user_id WHEN 'creator' THEN creator_id WHEN 'podcast' THEN podcast_id
    WHEN 'episode' THEN episode_id WHEN 'comment' THEN comment_id ELSE report_id END IS NOT NULL)
);
CREATE INDEX moderation_recent ON moderation_actions(created_at DESC,id);
CREATE INDEX moderation_report ON moderation_actions(report_id) WHERE report_id IS NOT NULL;
CREATE TABLE moderation_notices (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  action_id uuid NOT NULL REFERENCES moderation_actions(id),
  recipient_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  message text NOT NULL CHECK(char_length(message) BETWEEN 1 AND 240),
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(action_id,recipient_id)
);
CREATE INDEX moderation_inbox ON moderation_notices(recipient_id,created_at DESC) WHERE dismissed_at IS NULL;

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id text NOT NULL REFERENCES "user"(id),
  request_id uuid NOT NULL UNIQUE,
  moderation_id uuid UNIQUE REFERENCES moderation_actions(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  previous_values jsonb NOT NULL,
  new_values jsonb NOT NULL,
  reason text NOT NULL CHECK(char_length(reason) BETWEEN 3 AND 500),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX audit_target ON audit_logs(entity_type,entity_id,created_at DESC);
CREATE INDEX audit_actor ON audit_logs(actor_id,created_at DESC);
CREATE INDEX audit_recent ON audit_logs(created_at DESC,id);
CREATE FUNCTION immutable_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Append-only history' USING ERRCODE='42501';
END $$;
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION immutable_decision();
CREATE TRIGGER immutable_moderation BEFORE UPDATE OR DELETE ON moderation_actions FOR EACH ROW EXECUTE FUNCTION immutable_decision();

CREATE INDEX registered_recent ON "user"("createdAt" DESC,id);
CREATE INDEX admin_user_search ON "user" USING gin(search_pairs(catalog_key(name||' '||email)));
CREATE INDEX admin_creator_search ON creators USING gin(search_pairs(catalog_key(display_name||' '||slug)));
CREATE INDEX admin_comment_recent ON comments(created_at DESC,id);
CREATE INDEX admin_comment_search ON comments USING gin(search_pairs(catalog_key(content))) WHERE status<>'deleted';
CREATE INDEX admin_profile_search ON profiles USING gin(search_pairs(catalog_key(display_name||' '||coalesce(username,''))));
CREATE INDEX report_recent ON reports(created_at DESC,id);
CREATE INDEX admin_podcast_recent ON podcasts(created_at DESC,id);
CREATE INDEX admin_episode_recent ON episodes(created_at DESC,id);
CREATE INDEX admin_creator_recent ON creators(created_at DESC,id);
CREATE INDEX listening_platform ON listening_sessions(started_at);
