CREATE TABLE creators (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL UNIQUE REFERENCES "user"(id),
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 80),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9_-]{2,31}$'),
  biography text NOT NULL DEFAULT '' CHECK (char_length(biography) <= 500),
  avatar_key text,
  avatar_url text CHECK (avatar_url ~ '^https://' AND char_length(avatar_url) <= 2048),
  upload_window timestamptz,
  upload_count int NOT NULL DEFAULT 0 CHECK (upload_count BETWEEN 0 AND 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE podcasts (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  creator_id text NOT NULL REFERENCES creators(id),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 150),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  cover_image_key text UNIQUE CHECK (cover_image_key ~ '^covers/[a-f0-9-]{36}\.webp$'),
  cover_bytes int,
  language text NOT NULL DEFAULT 'mnw' CHECK (language = 'mnw'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  archived_at timestamptz,
  CHECK ((cover_image_key IS NULL) = (cover_bytes IS NULL)),
  CHECK (cover_bytes BETWEEN 1 AND 5242880),
  CHECK ((status = 'published') = (published_at IS NOT NULL)),
  CHECK ((status = 'archived') = (archived_at IS NOT NULL)),
  CHECK (status <> 'published' OR (cover_image_key IS NOT NULL AND trim(description) <> ''))
);
CREATE INDEX podcasts_by_owner ON podcasts (creator_id, updated_at DESC, id);
CREATE INDEX podcasts_recent ON podcasts (published_at DESC, id) WHERE status = 'published';

CREATE TABLE categories (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name text NOT NULL UNIQUE CHECK (trim(name) <> ''),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE podcast_categories (
  podcast_id text REFERENCES podcasts(id),
  category_id text REFERENCES categories(id),
  PRIMARY KEY (podcast_id, category_id)
);
CREATE INDEX podcasts_by_category ON podcast_categories (category_id, podcast_id);

CREATE TABLE artwork_cleanup (
  object_key text PRIMARY KEY CHECK (object_key ~ '^covers/[a-f0-9-]{36}\.webp$'),
  retry_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX artwork_cleanup_due ON artwork_cleanup (retry_at);

INSERT INTO categories (name, slug) VALUES
  ('Mon History','mon-history'), ('Mon Culture','mon-culture'),
  ('Mon Literature','mon-literature'), ('Mon Language','mon-language'),
  ('Education','education'), ('Technology','technology'), ('Business','business'),
  ('News and Society','news-and-society'), ('Interviews','interviews'),
  ('Storytelling','storytelling'), ('Health and Lifestyle','health-and-lifestyle'),
  ('Personal Development','personal-development')
ON CONFLICT DO NOTHING;
