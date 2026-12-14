CREATE TABLE listening_history (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  episode_id text NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  position_seconds double precision NOT NULL,
  duration_seconds int NOT NULL CHECK (duration_seconds > 0),
  is_completed boolean NOT NULL,
  last_listened_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (position_seconds >= 0 AND position_seconds <= duration_seconds),
  UNIQUE (user_id, episode_id)
);
CREATE INDEX listening_recent ON listening_history(user_id, last_listened_at DESC, episode_id);
CREATE INDEX listening_episode ON listening_history(episode_id);

CREATE TABLE listening_state (
  user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  removed_through timestamptz NOT NULL DEFAULT '-infinity',
  request_window timestamptz NOT NULL DEFAULT now(),
  requests int NOT NULL DEFAULT 1 CHECK (requests BETWEEN 1 AND 120)
);
