CREATE TABLE listening_sessions (
  id uuid PRIMARY KEY,
  episode_id text NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  user_id text REFERENCES "user"(id) ON DELETE CASCADE,
  guest_hash text CHECK(guest_hash ~ '^[a-f0-9]{64}$'),
  duration_ms integer NOT NULL CHECK(duration_ms>0),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_activity_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  ended_at timestamptz,
  qualified_at timestamptz,
  completed_at timestamptz,
  active_ms integer NOT NULL DEFAULT 0 CHECK(active_ms>=0),
  elapsed_ms integer NOT NULL DEFAULT 0 CHECK(elapsed_ms>=active_ms),
  sequence integer NOT NULL DEFAULT 0 CHECK(sequence>=0),
  position_ms integer NOT NULL DEFAULT 0 CHECK(position_ms BETWEEN 0 AND duration_ms),
  running boolean NOT NULL DEFAULT false,
  rate real NOT NULL DEFAULT 1 CHECK(rate BETWEEN 0.5 AND 2),
  coverage jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(coverage)='array'),
  segments integer NOT NULL DEFAULT 0 CHECK(segments BETWEEN 0 AND 1023),
  CHECK(num_nonnulls(user_id,guest_hash)=1),
  CHECK(qualified_at IS NULL OR (qualified_at>=started_at AND active_ms>0)),
  CHECK(completed_at IS NULL OR (qualified_at IS NOT NULL AND completed_at>=qualified_at)),
  CHECK(ended_at IS NULL OR (ended_at>=started_at AND NOT running))
);
CREATE INDEX play_report ON listening_sessions(episode_id,started_at);
CREATE INDEX play_recent ON listening_sessions(qualified_at) WHERE qualified_at IS NOT NULL;
CREATE INDEX play_account ON listening_sessions(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX play_expiry ON listening_sessions(last_activity_at);

CREATE TABLE listening_events (
  session_id uuid NOT NULL REFERENCES listening_sessions(id) ON DELETE CASCADE,
  sequence integer NOT NULL CHECK(sequence>0),
  kind text NOT NULL CHECK(kind IN ('start','resume','pause','progress','seek','buffer','rate','end')),
  position_ms integer NOT NULL CHECK(position_ms>=0),
  elapsed_ms integer NOT NULL CHECK(elapsed_ms>=0),
  active_ms integer NOT NULL CHECK(active_ms BETWEEN 0 AND elapsed_ms),
  rate real NOT NULL CHECK(rate BETWEEN 0.5 AND 2),
  reached_completion boolean NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(session_id,sequence)
);
CREATE INDEX event_expiry ON listening_events(received_at);

CREATE TABLE podcast_follow_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  podcast_id text NOT NULL REFERENCES podcasts(id),
  user_id text REFERENCES "user"(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK(event_type IN ('follow','unfollow')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX follower_changes ON podcast_follow_events(podcast_id,created_at);
CREATE INDEX follower_account ON podcast_follow_events(user_id);
CREATE FUNCTION record_follow_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    INSERT INTO podcast_follow_events(podcast_id,user_id,event_type) VALUES(NEW.podcast_id,NEW.user_id,'follow');
  ELSE
    INSERT INTO podcast_follow_events(podcast_id,user_id,event_type)
      VALUES(OLD.podcast_id,(SELECT id FROM "user" WHERE id=OLD.user_id),'unfollow');
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER follow_change AFTER INSERT OR DELETE ON podcast_follows
  FOR EACH ROW EXECUTE FUNCTION record_follow_change();
