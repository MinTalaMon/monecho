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

Migration 0006 links each verified account to many episodes through listening_history. A unique user and episode pair holds one current position, duration, completion flag and listening timestamp. Membership is private to the session owner. Reads join the published podcast and ready, published episode. The service checks position against the trusted episode duration before each upsert. A per-account listening_state row serializes mutations, limits requests and remembers the deletion cutoff so delayed writes cannot recreate removed progress. The history service records no playback events. Analytics use separate records.

- `0006_listening_history.sql` uses text IDs, cascading foreign keys, a positive trusted duration, a position in the inclusive range from zero to duration, a boolean completion flag and timezone-aware timestamps. The composite recent-history index includes the episode ID to break ties. A second index supports episode references.
- The server locks a visible episode and parent during progress validation. Saving uses a conditional upsert with a strictly newer listening timestamp. The client estimates server time from API responses. Requests more than 30 seconds ahead or a day old are rejected. The per-account cutoff protects removals against late writes. A simultaneous older write on another episode can be discarded by that cutoff. This rule favors removal over restoring stale data.
- History pages return up to ten records ordered by most recent activity. Continue Listening selects unfinished records with positive progress. A changed duration makes the old position ineligible for resume. Each account is limited to 120 history changes per minute. Queue order, preferences and guest progress require no database tables.

## Discovery

Migration 0007 reuses creators → podcasts → episodes, podcast_categories and listening_history. No search history or recommendation table is needed. Podcast feature settings belong to the podcast and require a publication timestamp, a feature timestamp and a nonnegative position when enabled. Leaving publication clears the selection. Only an authorized MonEcho administrator can change editorial selections through the application. The migration fills blank descriptions for the twelve original categories.

Generated search keys retain separate title and description fields for podcasts and episodes. The original display fields are unchanged. Partial GIN indexes over adjacent Unicode character pairs narrow published title suggestions before literal verification. A time-leading history index supports the seven-day window across accounts. The existing user-leading index remains appropriate for personal history. Existing publication, creator ownership, creator slug, per-show episode and bidirectional category indexes serve browsing.

### Search normalization and indexes

`catalog_key` applies [PostgreSQL NFC normalization](https://www.postgresql.org/docs/18/functions-string.html), space folding, trimming and locale-aware lowercase. The browser and server validate query text without stripping Mon marks. `strpos` treats percent, underscore and backslash literally. A query is one contiguous phrase. There is no stemming, transliteration, non-Unicode conversion or typo correction. Alternate spellings and noncanonical mark sequences may differ. Alphabetical order follows the database collation.

`search_pairs` extracts overlapping two-code-point substrings. The GIN indexes podcast_suggestions and episode_suggestions filter title candidates. A final substring check discards pairs in the wrong order. Short one-character searches still work on the full results page. Full ranked search scans normalized keys to include descriptions and related fields. The stored columns trade disk and write work for fewer normalization calls on reads. Adding them rewrites the two tables under a migration lock. Schedule migration accordingly on populated installations.

The partial podcasts_featured index follows the carousel order. listening_activity supports the positive-position date window across users. A scan can be cheaper when most history is recent. See [performance measurements](PROGRESS.md#phase-7--discovery-search-and-categories).

### Editorial maintenance

Use [Featured Content](ADMINISTRATION.md#catalog-and-settings) to manage public shows. Editorial operations require a recent admin session, confirmation and an audited reason. Removing a selection clears its position and timestamp. Unpublishing, archiving and direct podcast restriction also clear it.

## Community

Migration 0008 links verified account IDs to podcast_follows, episode_likes and bookmarks with unique owner and target pairs. Playlists belong to one account, are private and have unique episode and deferred unique position constraints on playlist_episodes. Comments reference one account and episode. A composite self-reference requires a root in that episode. Deleting a comment clears the text while retaining its key for replies and reports. Creator hiding and restoration are recorded in comment_moderation with the acting user. Administrator removal has an independent status.

Notifications belong to a recipient, refer to the acting account and relevant podcast, episode and comment, and retain a deduplication key after dismissal. Episode first publication is tracked independently of edits. Reports have exactly one matching foreign key to a creator, podcast, episode or comment. An active report is unique per reporter and target. Community limits are per user and operation family.

## Creator analytics

Migration 0009 adds listening_sessions for a published episode and exactly one verified account or consented guest digest. Each session owns listening_events keyed by session and sequence. Events cascade with sessions and user removal. Session rows retain trusted duration, cumulative active milliseconds, qualification and completion timestamps, a temporary union of played millisecond intervals and ten retention flags. Reporting uses these session facts. Raw events are never queried by Studio.

An insert or delete on podcast_follows appends one podcast_follow_events record in the same transaction. Changes are linked to the podcast and account. Account removal can anonymise the change by clearing its user reference. No historical rows are inferred from history or existing follows. An episode and start-time index supports scoped reporting. A partial qualification-time index serves the seven-day public ranking. Receipt-time indexes support bounded maintenance.

`npm run analytics:cleanup` previews a batch without changing records. After explicit approval for deletion, `npm run analytics:cleanup -- --apply` processes at most 5,000 per task in one transaction. Expire detailed events after 30 days. Clear played intervals at natural or explicit end and after one idle day for abandoned sessions. Retain session measurements and follower changes for 24 months. Repeat approved maintenance until no eligible rows remain. There is no automatic job or daily summary. All-time figures cover retained records and will change after removal. Account-level deletion cascades to listening sessions and samples. Follow changes permit removing their user reference. Private history deletion affects only resume data. No account-deletion UI is added here.

## Administration

Migration 0010 adds an account suspension flag, a creator publishing policy, separate podcast and episode moderation states, category order and a singleton creator onboarding policy. Public eligibility includes parent and owner status. Sessions cannot be created for suspended users. Administrator review uses the existing removed comment state, with the previous creator hide preserved separately.

Each report can have one assigned administrator, a resolution time and multiple private notes. Moderation decisions reference an administrator and exactly one typed target, plus an optional originating report. Audit records reference the actor and optionally the moderation record. A unique request UUID, status transition, reason and timestamp support investigation. Recipient-specific notices reference the decision and join the same private inbox as community alerts. No personal playback history enters the administration tables.

Account activity uses sign_in_days, one UTC date per account with a successful session creation, seeded from surviving sessions. A cascading foreign key connects each day to its account. No device, session or listening details are copied. Category ordering uses display_order with a default of 100. A unique catalog_key index matches normalized names. Read [Administration](ADMINISTRATION.md) for activity definitions, retention, private data handling and conflict behavior.

## Relationship diagram

Identity, creator, show, category, episode, upload and listening history relationships are implemented. Community relationships are implemented in 0008. Analytics relationships are implemented in 0009. Administration relationships are implemented in 0010.

```mermaid
erDiagram
    USER o|--o{ REPORTS : assigned
    REPORTS ||--o{ REPORT_NOTES : contains
    USER ||--o{ REPORT_NOTES : writes
    USER ||--o{ MODERATION_ACTIONS : decides
    USER o|--o{ MODERATION_ACTIONS : affected
    CREATORS o|--o{ MODERATION_ACTIONS : affected
    PODCASTS o|--o{ MODERATION_ACTIONS : affected
    EPISODES o|--o{ MODERATION_ACTIONS : affected
    COMMENTS o|--o{ MODERATION_ACTIONS : affected
    REPORTS o|--o{ MODERATION_ACTIONS : related
    USER ||--o{ AUDIT_LOGS : performs
    MODERATION_ACTIONS o|--|| AUDIT_LOGS : records
    MODERATION_ACTIONS ||--o{ MODERATION_NOTICES : generates
    USER ||--o{ MODERATION_NOTICES : receives
    USER ||--o{ SIGN_IN_DAYS : signs_in
    PLATFORM_SETTINGS {
        boolean singleton PK
        boolean creator_onboarding
    }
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
    EPISODES ||--o{ LISTENING_SESSIONS : played
    USER o|--o{ LISTENING_SESSIONS : listens
    LISTENING_SESSIONS ||--o{ LISTENING_EVENTS : records
    PODCASTS ||--o{ PODCAST_FOLLOW_EVENTS : changes
    USER o|--o{ PODCAST_FOLLOW_EVENTS : initiates
    USER ||--o{ NOTIFICATIONS : receives
    USER ||--o{ COMMUNITY_LIMITS : limited
    COMMENTS o|--o{ COMMENTS : replies
    COMMENTS ||--o{ COMMENT_MODERATION : decisions
    USER ||--o{ COMMENT_MODERATION : moderates
    USER ||--o{ NOTIFICATIONS : acts
    PODCASTS ||--o{ NOTIFICATIONS : concerns
    EPISODES o|--o{ NOTIFICATIONS : concerns
    COMMENTS o|--o{ NOTIFICATIONS : concerns
    USER ||--o{ REPORTS : submits
    PODCASTS o|--o{ REPORTS : target
    EPISODES o|--o{ REPORTS : target
    CREATORS o|--o{ REPORTS : target
    COMMENTS o|--o{ REPORTS : target
```

Better Auth also requires verification records keyed by identifier. Profiles and creators reference unique auth users. Listening history enforces uniqueness per account and episode. Playlist updates serialize on the owned playlist row.

Store media keys and verified size, content type and duration in PostgreSQL. Keep binaries in R2. Use timezone-aware timestamps, checks for nonnegative durations and sizes, normalized Unicode text and indexes for publication state, recency, ownership and foreign-key lookups. Each future migration should document its constraints and query paths.

## Phase 11 access model

No table or relationship changes. The migration owner owns the schema and ledger. The separate, non-owner login `monecho_runtime` handles web requests. Apply [runtime grants](../database/runtime-grants.sql) as owner **in the intended database** after migrations. The grants assume a new role with no inherited privileges and a dedicated database with no PUBLIC schema creation rights. They do not revoke pre-existing grants. Use separate maintenance credentials for migrations, cleanup and backups. Creator reports need read access to migration filenames and dates. Keep checksums and all ledger writes inaccessible to the web role. Review grants on every new migration. See [security](SECURITY.md) and [recovery](BACKUP_RECOVERY.md).
