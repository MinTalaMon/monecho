# Database

Use a UTF-8 PostgreSQL database named `monecho` in the local server registered in pgAdmin 4. See README.md for connection setup.

## Implemented schema

`public.schema_migrations` records each applied filename (text primary key), SHA-256 checksum (64 lowercase hex characters) and application time (timestamptz). The first SQL file creates this ledger. There are no feature tables or product seed rows in Phase 1.

Run `npm run db:migrate` from the project root. The CLI reads the same Next.js environment files as the app. Name files with an increasing four-digit prefix and a descriptive snake_case suffix. The runner acquires a transaction-scoped advisory lock, checks the recorded prefix against the local sorted files, then runs pending files and records their checksums in one transaction. Concurrent runs serialize. Failed batches roll back. A second run with identical files has no pending work. Use SQL that can run inside a transaction and leave transaction control to the runner. Append a new migration to change applied SQL.

## Authentication and profiles

Better Auth manages its user, account, verification and session records through the pg adapter. Its database-backed limiter requires a rate-limit table. The auth user owns a role constrained to user, creator or admin. A guest has no user row. A profile belongs to exactly one user and uses the same ID as its primary key. An insert trigger creates it atomically, and the migration backfills any existing users. A username can be chosen later and must be unique. Display name and avatar stay aligned with the auth identity.

`0002_better_auth.sql` was generated with Better Auth 1.7.30's getMigrations/compileMigrations and reviewed. It adds the database role default and check constraint and enforces provider/account uniqueness. The case-sensitive Better Auth names, types, foreign keys and indexes match its PostgreSQL adapter. Session and account lookups by user, verification lookups by identifier and limiter lookups by key are indexed. The adapter hashes stored verification identifiers.

`0003_profiles.sql` creates profiles, the conflict-safe insert trigger and backfill. The nullable lowercase username is unique. Display names allow 1–80 characters, biographies up to 500, and HTTPS avatar URLs up to 2048. Preferred language defaults to Mon (`mnw`), with English and Burmese also supported. Each profile has timezone-aware creation and update times. Profile edits update the session owner's auth identity and profile in one transaction.

## Creator and podcast schema

`0004_podcast_management.sql` adds creators, podcasts, categories and podcast_categories with text identifiers. Each creator has exactly one unique user_id. Each podcast references its owner and can have many active categories through a composite primary key. Public reads select published rows only. Creator and podcast slugs have independent unique constraints. An optional HTTPS avatar_url is separate from the reserved avatar_key. Phase 5 reuses the cover workflow for optional episode artwork.

The private artwork_cleanup ledger tracks a new upload until attachment, or a replaced cover until deletion succeeds. The application removes the new pending key and adds the old one in the same transaction as the podcast edit. Upload throttling uses an atomic per-creator minute window. The limit is ten cover attempts per creator per clock minute. A key reserved before an upload becomes eligible for cleanup after an hour if the process exits before attachment. No listening data is required.

- Generated UUIDs use text columns matching the authentication identifier type. PostgreSQL generates creator and category IDs. Podcast URLs include the generated podcast ID, with a short ASCII title prefix or `podcast` for Mon-only titles. Edits keep the slug.
- All shows start in draft with language `mnw`. Publishing locks the owned podcast and checks the description, stored cover and at least one active category. Updating a published show keeps those rules. Unpublish returns to draft. Archive hides a draft or published show, and restore returns it to draft. Status checks enforce the matching publication and archive timestamps.
- Cover key and byte count must appear together. The app stores a static WebP file of at most 5 MiB. Only the generated key and byte count enter PostgreSQL. Ownership, publication date, category membership and pending cleanup have dedicated indexes.
- Twelve categories are seeded with unique slugs and names using `ON CONFLICT DO NOTHING`. Active category IDs are locked and checked when replacing assignments. The composite primary key prevents duplicate assignments.

## Episode and audio schema

Migration 0005 links each episode to a single podcast. Ownership follows the podcast's creator and verified account. A per-podcast unique slug and text primary key identify the episode. Episode and season numbers are optional positive integers. An optional artwork key uses the existing cover lifecycle. An absent key inherits the show cover.

The episode holds the current verified audio key, byte count, MIME type, duration, bitrate, sample rate and channel count. Publication state and upload state are independent. Only a draft with ready audio, a description and a published parent can be published. A parent visibility change hides its children without rewriting them. Archive is reversible to draft.

Each episode can have many audio_uploads over time with at most one active attempt. A server-generated attempt ID identifies an expiring staging key and a separate immutable delivery key. A failed replacement keeps the previously verified key and metadata. The upload ledger tracks cleanup of abandoned staging files and unreferenced delivery files. Binary media stays in private object storage.

- Episode statuses are draft, published and archived. Audio states are pending, uploaded, validating, ready and failed. A new attempt blocks publication during a replacement. The prior validated metadata remains on the row until a successful swap. A failed replacement restores ready for that prior object. A failed initial attempt leaves the episode in draft with failed audio.
- Publication and archive timestamps match the corresponding states. The seven audio columns must be present together or all absent. The status constraints require ready audio for a published episode. The service also checks the parent under a shared lock and verifies the delivery object with HEAD.
- Episode indexes support scoped creation order, per-podcast publication order and the recent public feed. The upload table has unique staging and delivery keys, a partial unique index on active attempts per episode, an attempt history index and a staging expiry index. Completion and cleanup lock the episode before changing upload state. Terminal attempts retain their IDs for idempotency and track cleanup with staged_removed and delivery_removed.

## Listening history

Migration 0006 links each verified account to many episodes through listening_history. A unique user and episode pair holds one current position, duration, completion flag and listening timestamp. Membership is private to the session owner. Reads join the published podcast and ready, published episode. The service checks position against the trusted episode duration before each upsert. A per-account listening_state row serializes mutations, limits requests and remembers the deletion cutoff so delayed writes cannot recreate removed progress. No playback events or creator analytics are recorded.

- `0006_listening_history.sql` uses text IDs, cascading foreign keys, a positive trusted duration, a position in the inclusive range from zero to duration, a boolean completion flag and timezone-aware timestamps. The composite recent-history index includes the episode ID to break ties. A second index supports episode references.
- The server locks a visible episode and parent during progress validation. Saving uses a conditional upsert with a strictly newer listening timestamp. The client estimates server time from API responses. Requests more than 30 seconds ahead or a day old are rejected. The per-account cutoff protects removals against late writes. A simultaneous older write on another episode can be discarded by that cutoff. This rule favors removal over restoring stale data.
- History pages return up to ten records ordered by most recent activity. Continue Listening selects unfinished records with positive progress. A changed duration makes the old position ineligible for resume. Each account is limited to 120 history changes per minute. Queue order, preferences and guest progress require no database tables.

## Discovery

Migration 0007 reuses creators → podcasts → episodes, podcast_categories and listening_history. No search history or recommendation table is needed. Podcast feature settings belong to the podcast and require a publication timestamp, a feature timestamp and a nonnegative position when enabled. Leaving publication clears the selection. Only a database administrator sets these fields. The migration fills blank descriptions for the twelve original categories.

Generated search keys retain separate title and description fields for podcasts and episodes. The original display fields are unchanged. Partial GIN indexes over adjacent Unicode character pairs narrow published title suggestions before literal verification. A time-leading history index supports the seven-day window across accounts. The existing user-leading index remains appropriate for personal history. Existing publication, creator ownership, creator slug, per-show episode and bidirectional category indexes serve browsing.

### Search normalization and indexes

`catalog_key` applies [PostgreSQL NFC normalization](https://www.postgresql.org/docs/18/functions-string.html), space folding, trimming and locale-aware lowercase. The browser and server validate query text without stripping Mon marks. `strpos` treats percent, underscore and backslash literally. A query is one contiguous phrase. There is no stemming, transliteration, non-Unicode conversion or typo correction. Alternate spellings and noncanonical mark sequences may differ. Alphabetical order follows the database collation.

`search_pairs` extracts overlapping two-code-point substrings. The GIN indexes podcast_suggestions and episode_suggestions filter title candidates. A final substring check discards pairs in the wrong order. Short one-character searches still work on the full results page. Full ranked search scans normalized keys to include descriptions and related fields. The stored columns trade disk and write work for fewer normalization calls on reads. Adding them rewrites the two tables under a migration lock. Schedule migration accordingly on populated installations.

The partial podcasts_featured index follows the carousel order. listening_activity supports the positive-position date window across users. A scan can be cheaper when most history is recent. See [performance measurements](PROGRESS.md#phase-7--discovery-search-and-categories).

### Editorial maintenance

Use a trusted database administrator session in pgAdmin. Substitute the approved published show's actual slug and a nonnegative position. Inspect the returned row. No Studio input or application endpoint accepts these fields.

```sql
UPDATE podcasts
SET is_featured = true, featured_at = now(), featured_order = 10
WHERE slug = 'approved-show-slug' AND status = 'published'
RETURNING slug, featured_at, featured_order;
```

To remove the selection, set is_featured to false and both other fields to NULL for the chosen slug. Unpublishing or archiving clears all three automatically. Republishing needs a new editorial decision.

## Relationship diagram

Identity, creator, show, category, episode, upload and listening history relationships are implemented. Community relationships guide later feature migrations.

```mermaid
erDiagram
    USER ||--o{ SESSION : has
    USER ||--o{ ACCOUNT : authenticates
    USER ||--|| PROFILES : describes
    USER ||--o| CREATORS : becomes
    CREATORS ||--o{ PODCASTS : owns
    PODCASTS ||--o{ EPISODES : contains
    EPISODES ||--o{ AUDIO_UPLOADS : tracks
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
    USER ||--o| LISTENING_STATE : controls
    EPISODES ||--o{ LISTENING_HISTORY : tracked
    EPISODES ||--o{ LISTENING_EVENTS : played
    USER o|--o{ LISTENING_EVENTS : listens
    USER ||--o{ NOTIFICATIONS : receives
    USER ||--o{ REPORTS : submits
    USER ||--o{ AUDIT_LOGS : administers
```

Better Auth also requires verification records keyed by identifier. Profiles and creators reference unique auth users. Listening history enforces uniqueness per account and episode. Future follow, like and bookmark records should enforce unique pairs. Playlist membership needs a stable position. Use foreign keys for moderation targets and record actors and actions in the audit log. Define target types and deletion policy with the moderation migration.

Store media keys and verified size, content type and duration in PostgreSQL. Keep binaries in R2. Use timezone-aware timestamps, checks for nonnegative durations and sizes, normalized Unicode text and indexes for publication state, recency, ownership and foreign-key lookups. Each future migration should document its constraints and query paths.
