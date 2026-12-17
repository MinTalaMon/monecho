-- Run as migration owner after 0010, separately from versioned schema migrations.
-- Pre-create a dedicated unprivileged login named monecho_runtime.
BEGIN;
GRANT USAGE ON SCHEMA public TO monecho_runtime;

GRANT SELECT, INSERT, UPDATE ON
  "user", profiles, creators, podcasts, categories, episodes, audio_uploads,
  listening_state, community_limits, comments, reports, notifications, listening_sessions
TO monecho_runtime;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  "session", account, verification, "rateLimit", artwork_cleanup,
  listening_history, playlists, playlist_episodes
TO monecho_runtime;

GRANT SELECT, INSERT, DELETE ON
  podcast_categories, podcast_follows, episode_likes, bookmarks
TO monecho_runtime;

GRANT SELECT, INSERT ON
  comment_moderation, listening_events, podcast_follow_events, sign_in_days,
  report_notes, moderation_actions, moderation_notices, audit_logs
TO monecho_runtime;

GRANT UPDATE (read_at, dismissed_at) ON moderation_notices TO monecho_runtime;
GRANT SELECT, UPDATE ON platform_settings TO monecho_runtime;
-- The creator report reads the first eligible analytics day from migration 0009.
GRANT SELECT (filename, applied_at) ON schema_migrations TO monecho_runtime;
GRANT SELECT ON public_podcasts TO monecho_runtime;
COMMIT;
