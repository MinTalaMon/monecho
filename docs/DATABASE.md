# Database

Use a UTF-8 PostgreSQL database named `monecho` in the local server registered in pgAdmin 4. See README.md for connection setup.

## Implemented schema

`public.schema_migrations` records each applied filename (text primary key), SHA-256 checksum (64 lowercase hex characters) and application time (timestamptz). The first SQL file creates this ledger. There are no feature tables or product seed rows in Phase 1.

Run `npm run db:migrate` from the project root. The CLI reads the same Next.js environment files as the app. Name files with an increasing four-digit prefix and a descriptive snake_case suffix. The runner acquires a transaction-scoped advisory lock, checks the recorded prefix against the local sorted files, then runs pending files and records their checksums in one transaction. Concurrent runs serialize. Failed batches roll back. A second run with identical files has no pending work. Use SQL that can run inside a transaction and leave transaction control to the runner. Append a new migration to change applied SQL.

## Authentication and profiles

Better Auth manages its user, account, verification and session records through the pg adapter. Its database-backed limiter requires a rate-limit table. The auth user owns a role constrained to user, creator or admin. A guest has no user row. A profile belongs to exactly one user and uses the same ID as its primary key. An insert trigger creates it atomically, and the migration backfills any existing users. A username can be chosen later and must be unique. Display name and avatar stay aligned with the auth identity.

`0002_better_auth.sql` was generated with Better Auth 1.7.30's getMigrations/compileMigrations and reviewed. It adds the database role default and check constraint and enforces provider/account uniqueness. The case-sensitive Better Auth names, types, foreign keys and indexes match its PostgreSQL adapter. Session and account lookups by user, verification lookups by identifier and limiter lookups by key are indexed. The adapter hashes stored verification identifiers.

`0003_profiles.sql` creates profiles, the conflict-safe insert trigger and backfill. The nullable lowercase username is unique. Display names allow 1–80 characters, biographies up to 500, and HTTPS avatar URLs up to 2048. Preferred language defaults to Mon (`mnw`), with English and Burmese also supported. Each profile has timezone-aware creation and update times. Profile edits update the session owner's auth identity and profile in one transaction.

## Planned relationship diagram

The identity, session, account and profile relationships are implemented. The other product relationships guide later feature migrations.

```mermaid
erDiagram
    USER ||--o{ SESSION : has
    USER ||--o{ ACCOUNT : authenticates
    USER ||--|| PROFILES : describes
    USER ||--o| CREATORS : becomes
    CREATORS ||--o{ PODCASTS : owns
    PODCASTS ||--o{ EPISODES : contains
    PODCASTS ||--o{ PODCAST_CATEGORIES : categorized
    CATEGORIES ||--o{ PODCAST_CATEGORIES : groups
    USER ||--o{ PODCAST_FOLLOWS : follows
    PODCASTS ||--o{ PODCAST_FOLLOWS : followed
    USER ||--o{ EPISODE_LIKES : likes
    EPISODES ||--o{ EPISODE_LIKES : liked
    USER ||--o{ COMMENTS : writes
    EPISODES ||--o{ COMMENTS : receives
    USER ||--o{ BOOKMARKS : saves
    EPISODES ||--o{ BOOKMARKS : saved
    USER ||--o{ PLAYLISTS : owns
    PLAYLISTS ||--o{ PLAYLIST_EPISODES : orders
    EPISODES ||--o{ PLAYLIST_EPISODES : included
    USER ||--o{ LISTENING_HISTORY : resumes
    EPISODES ||--o{ LISTENING_HISTORY : tracked
    EPISODES ||--o{ LISTENING_EVENTS : played
    USER o|--o{ LISTENING_EVENTS : listens
    USER ||--o{ NOTIFICATIONS : receives
    USER ||--o{ REPORTS : submits
    USER ||--o{ AUDIT_LOGS : administers
```

Better Auth also requires verification records keyed by identifier. Profiles and creators will reference unique auth users. Follows, likes, bookmarks, category membership and listening history will each enforce uniqueness on their entity pair. Playlist membership needs a stable position. Use foreign keys for moderation targets and record actors and actions in the audit log. Define target types and deletion policy with the moderation migration.

Store media keys and verified size, content type and duration in PostgreSQL. Keep binaries in R2. Use timezone-aware timestamps, checks for nonnegative durations and sizes, normalized Unicode text and indexes for publication state, recency, ownership and foreign-key lookups. Each future migration should document its constraints and query paths.
