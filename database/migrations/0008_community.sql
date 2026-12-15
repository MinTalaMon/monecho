CREATE TABLE podcast_follows (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  podcast_id text NOT NULL REFERENCES podcasts(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(user_id,podcast_id)
);
CREATE INDEX podcast_follows_recent ON podcast_follows(user_id,created_at DESC,id);
CREATE INDEX podcast_follows_target ON podcast_follows(podcast_id,user_id);

CREATE TABLE episode_likes (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  episode_id text NOT NULL REFERENCES episodes(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(user_id,episode_id)
);
CREATE INDEX episode_likes_recent ON episode_likes(user_id,created_at DESC,id);
CREATE INDEX episode_likes_target ON episode_likes(episode_id,user_id);

CREATE TABLE bookmarks (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  episode_id text NOT NULL REFERENCES episodes(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(user_id,episode_id)
);
CREATE INDEX bookmarks_recent ON bookmarks(user_id,created_at DESC,id);
CREATE INDEX bookmarks_target ON bookmarks(episode_id,user_id);

CREATE TABLE community_limits (
  user_id text REFERENCES "user"(id) ON DELETE CASCADE,
  family text NOT NULL,
  started timestamptz NOT NULL DEFAULT now(),
  requests int NOT NULL DEFAULT 1 CHECK (requests>0),
  PRIMARY KEY(user_id,family)
);

CREATE TABLE comments (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL REFERENCES "user"(id),
  episode_id text NOT NULL REFERENCES episodes(id),
  request_id text NOT NULL,
  parent_id text,
  is_root boolean GENERATED ALWAYS AS (parent_id IS NULL) STORED,
  require_root boolean GENERATED ALWAYS AS (true) STORED,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'visible' CHECK(status IN ('visible','hidden','removed','deleted')),
  hidden_by text REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  edited_at timestamptz,
  deleted_at timestamptz,
  UNIQUE(user_id,request_id),
  UNIQUE(id,episode_id,is_root),
  FOREIGN KEY(parent_id,episode_id,require_root) REFERENCES comments(id,episode_id,is_root),
  CHECK ((status='hidden')=(hidden_by IS NOT NULL)),
  CHECK ((status='deleted')=(deleted_at IS NOT NULL)),
  CHECK (CASE WHEN status='deleted' THEN content='' ELSE char_length(btrim(content)) BETWEEN 1 AND 2000 END)
);
CREATE INDEX comments_episode ON comments(episode_id,created_at DESC,id);
CREATE INDEX comments_thread ON comments(episode_id,parent_id,created_at,id);
CREATE INDEX comments_parent ON comments(parent_id) WHERE parent_id IS NOT NULL;
CREATE TABLE comment_moderation (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  comment_id text NOT NULL REFERENCES comments(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  action text NOT NULL CHECK(action IN ('hide','restore')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX moderation_history ON comment_moderation(comment_id,created_at);

CREATE TABLE playlists (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK(char_length(description)<=500),
  visibility text NOT NULL DEFAULT 'private' CHECK(visibility='private'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX playlists_recent ON playlists(user_id,updated_at DESC,id);
CREATE TABLE playlist_episodes (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  playlist_id text NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  episode_id text NOT NULL REFERENCES episodes(id),
  position int NOT NULL CHECK(position BETWEEN 1 AND 50),
  added_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(playlist_id,episode_id),
  UNIQUE(playlist_id,position) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX playlist_episode_target ON playlist_episodes(episode_id);

CREATE TABLE reports (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  reporter_id text NOT NULL REFERENCES "user"(id),
  target_type text NOT NULL CHECK(target_type IN ('podcast','episode','creator','comment')),
  podcast_id text REFERENCES podcasts(id),
  episode_id text REFERENCES episodes(id),
  creator_id text REFERENCES creators(id),
  comment_id text REFERENCES comments(id),
  reason text NOT NULL CHECK(reason IN ('Spam','Harassment or bullying','Hate speech','Copyright infringement','Explicit or inappropriate content','Misleading information','Content outside platform guidelines','Other')),
  description text NOT NULL DEFAULT '' CHECK(char_length(description)<=1000),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','under_review','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(num_nonnulls(podcast_id,episode_id,creator_id,comment_id)=1),
  CHECK(CASE target_type WHEN 'podcast' THEN podcast_id WHEN 'episode' THEN episode_id
    WHEN 'creator' THEN creator_id ELSE comment_id END IS NOT NULL)
);
CREATE UNIQUE INDEX reports_active ON reports(reporter_id,target_type,coalesce(podcast_id,episode_id,creator_id,comment_id))
  WHERE status IN ('pending','under_review');
CREATE INDEX reports_review ON reports(status,created_at,id);

CREATE TABLE notifications (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  recipient_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  actor_id text NOT NULL REFERENCES "user"(id),
  type text NOT NULL CHECK(type IN ('follow','episode','comment','reply','hide','restore')),
  podcast_id text NOT NULL REFERENCES podcasts(id),
  episode_id text REFERENCES episodes(id),
  comment_id text REFERENCES comments(id),
  event_key text NOT NULL,
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(recipient_id,event_key),
  CHECK(recipient_id<>actor_id),
  CHECK ((type='follow')=(episode_id IS NULL)),
  CHECK ((type IN ('comment','reply','hide','restore'))=(comment_id IS NOT NULL))
);
CREATE INDEX inbox ON notifications(recipient_id,created_at DESC,id) WHERE dismissed_at IS NULL;
CREATE INDEX unread ON notifications(recipient_id) WHERE dismissed_at IS NULL AND read_at IS NULL;
CREATE INDEX notification_episode ON notifications(episode_id);
CREATE INDEX notification_comment ON notifications(comment_id) WHERE comment_id IS NOT NULL;

ALTER TABLE episodes ADD COLUMN first_published_at timestamptz;
UPDATE episodes SET first_published_at=published_at WHERE status='published';
CREATE INDEX first_releases ON episodes(podcast_id,first_published_at DESC,id) WHERE status='published';

CREATE FUNCTION remember_release() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status='published' AND NEW.first_published_at IS NULL THEN
    NEW.first_published_at := clock_timestamp();
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER remember_release BEFORE INSERT OR UPDATE OF status ON episodes
  FOR EACH ROW EXECUTE FUNCTION remember_release();

-- Cap synchronous work. Other followers collect missing releases when they open their inbox.
CREATE FUNCTION announce_release() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.first_published_at IS NOT NULL AND (TG_OP='INSERT' OR OLD.first_published_at IS NULL) THEN
    INSERT INTO notifications(recipient_id,actor_id,type,podcast_id,episode_id,event_key,created_at)
    SELECT f.user_id,c.user_id,'episode',p.id,NEW.id,'episode:'||NEW.id,NEW.first_published_at
    FROM podcasts p JOIN creators c ON c.id=p.creator_id JOIN podcast_follows f ON f.podcast_id=p.id
    WHERE p.id=NEW.podcast_id AND p.status='published' AND f.user_id<>c.user_id
      AND f.created_at<=NEW.first_published_at ORDER BY f.user_id LIMIT 100
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER announce_release AFTER INSERT OR UPDATE OF status ON episodes
  FOR EACH ROW EXECUTE FUNCTION announce_release();
