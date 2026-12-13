CREATE TABLE episodes (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  podcast_id text NOT NULL REFERENCES podcasts(id),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 150),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9-]+$'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 8000),
  episode_number int CHECK (episode_number > 0),
  season_number int CHECK (season_number > 0),
  artwork_object_key text UNIQUE CHECK (artwork_object_key ~ '^covers/[a-f0-9-]{36}\.webp$'),
  audio_object_key text UNIQUE CHECK (audio_object_key ~ '^audio/[a-f0-9-]{36}\.mp3$'),
  audio_file_size int CHECK (audio_file_size > 0),
  audio_mime_type text CHECK (audio_mime_type = 'audio/mpeg'),
  duration_seconds int CHECK (duration_seconds > 0),
  bitrate_kbps int CHECK (bitrate_kbps > 0),
  sample_rate int CHECK (sample_rate BETWEEN 8000 AND 48000),
  channels int CHECK (channels IN (1,2)),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  audio_status text NOT NULL DEFAULT 'pending' CHECK (audio_status IN ('pending','uploaded','validating','ready','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  archived_at timestamptz,
  UNIQUE (podcast_id, slug),
  CHECK (num_nonnulls(audio_object_key,audio_file_size,audio_mime_type,duration_seconds,bitrate_kbps,sample_rate,channels) IN (0,7)),
  CHECK (audio_status <> 'ready' OR audio_object_key IS NOT NULL),
  CHECK ((status='published') = (published_at IS NOT NULL)),
  CHECK ((status='archived') = (archived_at IS NOT NULL)),
  CHECK (status <> 'published' OR (audio_status='ready' AND trim(description) <> ''))
);
CREATE INDEX episodes_owned ON episodes(podcast_id, created_at DESC, id);
CREATE INDEX episodes_recent ON episodes(published_at DESC, id) WHERE status='published';
CREATE INDEX episodes_by_show ON episodes(podcast_id, published_at DESC, id) WHERE status='published';

CREATE TABLE audio_uploads (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  episode_id text NOT NULL REFERENCES episodes(id),
  staging_key text NOT NULL UNIQUE CHECK (staging_key ~ '^incoming/[a-f0-9-]{36}\.mp3$'),
  delivery_key text NOT NULL UNIQUE CHECK (delivery_key ~ '^audio/[a-f0-9-]{36}\.mp3$'),
  expected_size int NOT NULL CHECK (expected_size > 0),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','uploaded','validating','ready','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
  staged_removed boolean NOT NULL DEFAULT false,
  delivery_removed boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX one_active_upload ON audio_uploads(episode_id) WHERE state IN ('pending','uploaded','validating');
CREATE INDEX audio_attempts ON audio_uploads(episode_id, created_at DESC);
CREATE INDEX audio_expiry ON audio_uploads(expires_at) WHERE NOT staged_removed;
