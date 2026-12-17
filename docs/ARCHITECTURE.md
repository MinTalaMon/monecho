# Architecture

MonEcho uses one Next.js App Router project. The root layout reads the theme cookie and verified viewer per request. Discovery pages use Server Components with a PostgreSQL catalog and locally served fonts.

```mermaid
flowchart LR
    Browser --> Player[AudioProvider and one listener audio element]
    Browser -->|Community actions and status| Community[Community Route Handler]
    Community --> Session
    Community --> Pool
    Player -->|Progress and history| History[Private history routes]
    History --> Session
    History --> Pool
    Player -->|Playback samples| Analytics[Analytics Route Handler]
    Analytics --> Session
    Analytics --> Pool
    Page --> Reports[Creator reports and CSV]
    Reports --> Pool
    Player -->|Playback request| Episodes
    Browser -->|Navigation| Page[Shared layout and discovery pages]
    Page --> Catalog[Published or owner-scoped queries]
    Browser -->|Debounced query| Suggestions[GET /api/search/suggestions]
    Suggestions --> Pool
    Catalog --> Pool
    Browser -->|Profile and publication actions| Management[Creator and podcast service]
    Browser -->|Multipart POST or PATCH| Management
    Management --> Session
    Management --> Pool
    Management -->|Validated WebP| R2[(Private R2)]
    Browser -->|Signed PUT and range GET| R2
    Browser --> Episodes[Episode Route Handlers]
    Episodes --> Session
    Episodes --> Pool
    Episodes -->|Bounded read and conditional copy| R2
    Episodes --> Probe[Local FFprobe]
    Browser --> Cover[Artwork Route Handler]
    Cover --> Pool
    Cover --> R2
    Page --> Session[Verified viewer]
    Session --> Pool
    Browser -->|GET /api/health/db| Route[Node.js Route Handler]
    Route --> Pool[Lazy pg pool]
    Pool --> DB[(Local PostgreSQL)]
    CLI[Migration command] -->|Dedicated transaction| DB
```

The database module reads a server-only URL on first use. A process shares up to five pooled connections, including through development reloads. Acquisition, SQL execution and query waits have time limits. The health route executes SELECT 1 and returns a small uncached JSON response. Guest catalog requests skip the session lookup. Content queries still use PostgreSQL.

## Discovery and player

The root layout shares the sidebar, header, mobile dock and listener player across routes. React request memoization shares a verified user lookup between the layout and protected pages. Only the display name, avatar and role enter the navigation client. Each private page and mutation still authorizes independently through requireUser.

`lib/catalog.ts` and `lib/episodes.ts` separate public reads from Studio queries. Public shows must be published. Public episodes require ready audio and both publication flags. Creators need a published show. Only active categories contribute to public labels, filters and counts. A category association cannot multiply a search result. There is no suspension model in the current schema. Future restrictions must also gate the ranking and suggestion statements. Private account fields and storage keys never enter the results.

### Search

- The dynamic Server Component at `/search` parses q, tab, category, sort and page through Zod and calls `lib/search.ts` directly. Reject repeated parameters, control characters, malformed Unicode, over 100 UTF-16 units, unknown sorts and tabs and pages outside 1–1000. All user values are bound. Order fragments come from a fixed allowlist. Blank All opens the category browser. Specific tabs also support browsing without a term.
- PostgreSQL ranks a union of public IDs before counting and paginating. Ranking goes from exact name or title, to prefix, substring, relationship and finally description or biography. Creator slugs count as names, and episode relationships include the parent title. Ties use publication time descending with undated items last, normalized label, kind and ID. Newest and oldest also place undated rows last. Creator and category tabs offer relevance and alphabetical order. Search fetches the selected IDs in at most four batches, rechecks visibility and restores global order.
- `GET /api/search/suggestions?q=…` returns `{items: [{kind, label, href}]}` with up to two matches per kind. Suggestions match names, titles and creator usernames across the catalog. Selecting one opens its public page. A plain submission searches with the form filters. The browser starts at two Unicode code points (see `lib/search-options.ts`), waits 300 ms and aborts superseded requests. Invalid terms return 400, exhausted capacity returns 429 with Retry-After, and service failure returns 503. Responses are private and uncached.
- The single-server process allows 240 result requests and 600 suggestion requests per minute across users in separate windows. There is no trusted client IP source. The page renders a retry message on exhaustion. Budgets reset on restart and are local to the running instance. Revisit per-client fairness with hosting. Recent terms are deduplicated, limited to six and stored in browser localStorage. They are shared by people using the same browser profile. Removal and clearing stay local.
- Public lists, suggestions, artwork and personalized reads rely on current database visibility. There is no shared result cache to purge. An already rendered page or browser back navigation may show older metadata until refresh. Playback always needs a grant. The persistent AudioProvider handles play, resume and queue actions without loading audio during browsing.

### Discovery

- Explore and category detail share `Browse`. Their independent page and ep parameters preserve sort and category. Search, Explore and category detail default to 20 per list, configurable with SEARCH_PAGE_SIZE from 1 to 50. Studio, creator profiles and history retain ten. The twelve active topics fit on one listing. The homepage prioritizes topics with more public shows.
- The carousel selects up to three published editorial choices in ascending featured order, then newest feature timestamp and stable ID. See [database maintenance](DATABASE.md#discovery). Recent shows omit featured and trending IDs on Home.
- `lib/discovery.ts` ranks published shows, ready episodes and creators with at least two distinct qualified listeners in the last seven rolling days. Group by each entity and sort by distinct listeners, qualified plays, most recent qualification and ID. At most five appear per type. The current duration must match. Follower growth stays in Studio so a follow alone cannot push an episode into trending. With insufficient evidence, discovery keeps recent releases and lists creators by latest publication.
- Home obtains the verified account from currentUser. Up to 20 recent positive, duration-matched, public history records supply categories. Candidates omit those shows and the IDs already presented. Only matching candidates receive the personalized heading. Rank by the strongest category weight, diversity within the first active category by slug, feature status, latest podcast or episode publication and ID. Without a match, use the same diversity and freshness ordering under Discover more podcasts. Empty sections are omitted. No listener features or history are persisted by discovery.

## Creator analytics

### Collection

The listener controller observes its one native audio element. Studio previews never submit events. The first playing signal opens a random UUID session. A pause preserves it. A restart, new selection or natural end finishes it. Progress arrives roughly every 15 seconds while audio advances. Waiting, pause, rate change, seeking, resumption, switching, visibility changes, pagehide and teardown also provide checkpoints. A seek breaks continuity. Short samples queue in memory, up to 24 per request. Keepalive fetch retries a transient failure once with the same sequence numbers. Losing analytics can undercount a session. Playback, history and queue operation are independent.

`POST /api/analytics/events` accepts a strict JSON body with session UUID, episode UUID and consecutive events carrying sequence, kind, position and elapsed milliseconds and playback rate. An 8 KiB cap, origin check, listener scope and verified account or guest proof precede writes. The single-server process limits total requests to 6,000 per minute with 120 per identity. The export budget is 60 requests per minute. Restarts reset budgets. No IP is recorded. Returns 204 on success or retry, 400 for malformed input, 403 for origin or guest denial, 404 for unavailable content, 409 for stale identities or sequence gaps, 413/415 for invalid bodies, 422 for impossible playback, 429 for throttling and 503 on service failure.

PostgreSQL locks the public episode and parent, then the matching session. An existing sequence is ignored. A gap fails transactionally. Session state and raw samples commit together. Playback accepts only monotonic elapsed time within server session age plus 1.5 seconds of clock and network tolerance. The media clock can drift up to 350 ms beyond the rate-adjusted interval. Accepted active time is capped by both elapsed time and media movement divided by the prior playback rate. Paused or buffering intervals and seek jumps contribute zero. A union of half-open played intervals avoids double-counting repeated coverage. The first event crossing completion is flagged once. Rate changes use the previous rate for the interval they close.

### Metrics and dates

- A qualified play is one session with 30 active seconds, or 90% distinct coverage for audio shorter than 30 seconds. Completed sessions also require 95% distinct coverage. Completion rate divides completed by qualified sessions. No qualified sessions gives an unavailable rate and average.
- Listening hours include all accepted active milliseconds divided by 3,600,000. Average duration divides qualified-session active seconds by qualified plays. Unique listeners count distinct qualified accounts and opted-in guest digests over the whole selection, separately for every chart bucket. Summing daily unique counts is invalid.
- Each of ten segment bits marks actual overlap with a tenth of the media timeline. Estimated playback retention is the percentage of qualified sessions touching each segment once or more. The SQL returns no breakdown below five distinct qualified listeners for that episode and period. Playback does not establish attention.
- Current follower totals count show memberships. New follows and unfollows count real state changes. Net growth is their difference. Existing follows have no invented history. Current published shows, publicly available episodes, likes, visible comments including replies, and saves are snapshots. Reports include the creator's own historical sessions even after unpublishing. Retention refers to relative segments across versions of an episode.
- Use UTC calendar dates inclusive through the selected day, implemented with an exclusive next midnight. Sessions are attributed to their start date and follow events to their change date. Today is partial. The last 30 days are the default. Today, 7, 90, all retained time since installation and custom spans up to 1,830 days are supported. Group daily through 90 days, by Monday-based weeks through 365, then by month. The first bucket may be partial. The previous equal calendar span is omitted for all time or incomplete tracking. Zero baselines show new activity or no change. A negative baseline has no percentage comparison.

### Access, reporting and privacy

`/studio`, `/studio/analytics`, `/studio/analytics/podcasts/[id]` and `/studio/analytics/episodes/[id]` use the same server-side report and creator guard. Each query binds the verified user ID through the creator relationship, including for admins. Studio only receives aggregates. Indexed session facts and grouped follower changes support the report without reading the raw stream. Episode and podcast lists paginate by ten. The dropdown lists up to 100 podcasts, including the selected one. Additional shows are accessible through paginated podcast links.

`GET /api/studio/analytics/export` takes the same range, from, to, podcast, episode and sort filters. It returns a UTF-8 CSV of the selection with overview, podcast and episode rows independent of table pagination. Invalid input returns 400, missing or insufficient roles 401/403, inaccessible resources 404 and more than 5,000 entries per type 422. Text fields are quoted, embedded quotes doubled and formula-leading text prefixed with an apostrophe. Only named aggregate columns are emitted. Responses are private and uncached.

Guest listening works without analytics. An explicit opt-in in the expanded player stores a random UUID locally. The server derives a separate HMAC digest with BETTER_AUTH_SECRET. Clearing consent forgets the browser ID and stops future collection. It does not erase prior records. Set NEXT_PUBLIC_GUEST_ANALYTICS=off and rebuild to disable the option. Guest Global Privacy Control and Do Not Track signals suppress reporting. Distinct browsers, clearing storage, sign-in transitions and key rotation can overcount people. No fingerprint, precise location or advertising identifier is collected. Browser reports cannot prove human attention or fully prevent deliberate falsification. Blocked requests, connectivity, rounded media duration and background throttling can affect estimates.

See [maintenance and retention](DATABASE.md#creator-analytics) and [verification](../README.md#try-creator-analytics).

## Community

Public pages use the existing catalog and player. A CommunityProvider scoped to the current verified account batches visible card IDs, shares counts and states among duplicate cards and the expanded player, updates only after successful writes and rechecks the changed item. Guests see counts and are directed to login for actions. Server-rendered lists refresh after changes without reloading the document. All API replies are private and no-store.

### HTTP contract

- `GET /api/community?view=status&show=…&episode=…` accepts repeated UUIDs (100 per kind maximum). Public counts come from indexed follow and like rows. Active and saved flags are scoped to the verified viewer. Only published shows and ready public episodes qualify.
- `GET /api/community?view=lists&page=1` returns private picker IDs and titles. The inbox and unread views return the current recipient's notifications or just the count. Pages are 1–10,000 with ten items and an extra row for the next link.
- `POST /api/community` consumes a strict JSON command, capped at 16 KiB. The handler checks the configured origin and verified session. An optional X-Listener header detects stale tabs. User IDs and roles come exclusively from the session. Invalid commands return 400, missing sessions 401, disallowed origins or roles 403, inaccessible resources 404, state conflicts 409, oversized or unsupported bodies 413 or 415, exhausted limits 429 and service failures 503. Database errors are kept out of responses.
- `follow`, `like` and `save` accept id and active. The desired boolean makes retries safe. The following feed includes first releases since the current follow. Library reads always bind the account ID and check current publication. Listening progress remains in the separate history service.
- `comment` takes the episode id, content, a requestId UUID and optional parent. A reply to a reply is stored against the same root and the direct recipient gets the alert. Top-level pages show ten threads and preview three chronological replies per thread. The thread link opens ten replies per page. Newest and oldest order roots, with IDs breaking ties. Plain text is rendered through React. Public author data comprises the display name and avatar. `editComment` and `deleteComment` require authorship. A deleted root remains only while visible replies exist.
- `hide` and `restore` require creator or admin role and ownership of the parent show. Only the creator who hid a comment can restore it. Hidden threads are excluded from public counts and results. Studio shows the owner's published episode comments and community totals. Reports do not change visibility. `report` accepts a target type, id, one of eight reasons and optional details. Reporter identity and private review details are available only through Administration.
- `createList` accepts title, description and optionally the first episode. `editList`, `deleteList`, `addEntry`, `removeEntry` and `moveEntry` use the owned playlist ID. Addition uses an episode ID. Removal and movement use the private entry ID. A move accepts direction −1 or 1. Only available tracks contribute to duration or playback. Play all starts the ordered selection on the existing audio element. Add to queue skips existing IDs and declines the entire addition if it would overflow. Queue additions wait until local restoration finishes.
- `read`, `readAll` and `dismiss` update only the session's inbox. The header checks on navigation and visibility changes and polls while visible. The notification page uses the same interval. A missing publication, hidden discussion or deleted comment prevents its ordinary notification from appearing. A hide decision remains visible to the affected author without comment text. A notification link opens the published show, episode or thread. No email or push delivery is involved.

### Transactions and limits

The service uses one checked-out PostgreSQL connection per mutation. A per-user counter row serializes requests with limits of 120 successful community actions, 12 new or edited comments and five reports per minute. Failed transactions roll back counters and writes together. Visibility locks protect publication transitions. Comment and playlist row locks serialize moderation and ordering. The release trigger and recipient catch-up use the same event key. Follow notifications use one key per actor and podcast to avoid repeated unfollow and refollow alerts. Comments and moderation decisions use their record IDs. Self-notifications are skipped. See [community data](DATABASE.md#community).

## Shared audio lifecycle

- The root layout mounts one `AudioProvider` keyed by a hash of the verified account ID or guest scope. Its single HTMLAudioElement uses preload none. A stable React Context shares the controller. Separate useSyncExternalStore subscriptions for transport, playback time, sleep countdown and saved progress keep frequent time changes local to the timelines. Unmounting releases event listeners, timers, media handlers and the source.
- Play calls the native play method in response to a user gesture. The controller applies a pending seek after loadedmetadata and reads duration, buffered ranges, position and playback events directly from the element. A rejected play promise leaves a manual retry. Pausing, switching sources, end, visibility changes and pagehide trigger best-effort progress writes. Native timeupdate events check a 15-second active save interval. Paused seeking is debounced. Progress and completion settings live in `lib/listening.ts`.
- `GET /api/episodes/[id]/playback` accepts only ready published episodes on published podcasts. Studio explicitly opts into owner preview with `?preview=1`. Starting either player pauses the other. After a media failure the listener retries the authorization route once with the previous position and intent. A later renewal is possible after a minute of successful recovery. Persistent failures retain the selected item and expose manual retry. Auto-advance skips unavailable entries after a visibility check.
- The browser stores up to 50 queue IDs and the current selection per scope. Speed, mute and volume are device preferences. Metadata restoration uses `POST /api/episodes/lookup` with at most 100 IDs, including batched visible-card requests. Only public metadata and the authenticated listener's own progress are returned. Signed URLs and session credentials are never put in local storage. Restoration does not request audio or start playback.
- When available, Media Session receives artwork, creator, episode, podcast, position and transport state. The browser determines supported actions. Sleep uses an absolute local expiry checked by timer, visibility and playback events. End-of-episode sleep suppresses automatic advance. Mobile browsers may restrict volume changes and suspend background activity.
- `GET /api/listening-history` supports page and unfinished filters. PUT and DELETE on the episode-specific path save or remove progress. DELETE on the collection clears the current account. Requests use the verified server session, same-origin mutation checks and private no-store responses. A scope header helps detect an account change in another tab. No client user ID determines ownership. Failed saves retain the newest unsynced position per episode in memory until retry or reload.
- Guest progress is limited to the 50 most recent episodes in this browser. Signed-in history is stored in PostgreSQL and can be resumed from another browser. Natural end or reaching 95 percent marks completion. This is a resume preference and provides no evidence of actual listening time.

## Creator Studio and artwork

- Verified users submit creator details through `app/studio/actions.ts`. A unique user constraint and a single transaction bind the creator to the account and change only the user role to creator. Admins retain their role. Studio guards and publication actions require creator or admin permission. Both roles can manage only shows linked to their own creator record.
- `POST /api/podcasts` and `PATCH /api/podcasts/[id]` share an origin, session, role and size check in `lib/podcast-request.ts`. Multipart bodies are capped at 5 MiB plus 64 KiB for metadata and framing. Zod selects editable fields. `lib/manage.ts` derives ownership from the verified user, locks the owned row and updates show data and category links in one transaction. Publication and archive changes use the same lock. See [database invariants](DATABASE.md).
- The client previews a local file and displays transfer progress. The server checks ownership, limits attempts per creator and uses Sharp to verify type, dimensions and complete decoding. It strips metadata and writes a bounded WebP under a fresh random key through `lib/storage.ts`. Originals never reach R2.
- Before upload, a cleanup reservation protects against interrupted writes. The database transaction claims the pending key and queues any replaced key. After commit the app removes unreferenced objects. Failed writes trigger immediate cleanup. Unfinished deletes and expired reservations are retried in batches of four on subsequent cover writes. Cleanup requires further traffic if a delete fails.
- `GET /api/artwork/[id]` authorizes each request by publication state or verified ownership, returns 404 on denied reads and sends WebP with private no-store headers. The Next.js optimizer is restricted to static art. Keep the bucket private. Public HTTPS creator images load directly in the browser with the referrer suppressed.

## Episode management and delivery

- `lib/episodes.ts` joins episodes to their podcast and creator. Owner queries use the verified account ID. Public queries require both publication flags and ready audio. The same predicate guards private artwork and playback, with a creator-owner exception for previews. Episode pages expose application routes and omit storage keys.
- `POST /api/episodes` creates drafts. `POST /api/episodes/[id]` accepts a bounded multipart form for edits or an action of upload, complete, cancel, publish, unpublish, archive or restore. The server checks origin, account, creator role, IDs and ownership. It accepts no browser assertion of duration, storage key or validation state. Invalid requests return 400, 413 or 415, absent sessions 401, denied roles or origins 403, hidden resources 404, conflicts 409, inactive uploads 410, validation errors 422, rate limits 429 and unavailable media services 503.
- The upload action locks the owner and draft, limits creators to ten attempts per rolling minute and signs a size- and MIME-bound create-only PUT for ten minutes. Only the browser sends the original file to storage. XMLHttpRequest reports actual transfer progress. The server records a distinct attempt with a fresh staging key. A new attempt supersedes pending uploads. Completion binds the attempt ID to its episode. Replays return the completed result or HTTP 202 during concurrent validation.
- HEAD verifies content length, type and ETag. A conditional GET streams the bounded object to a unique temporary directory. Two simultaneous validations per process are allowed. FFprobe runs without a shell, with a file-only protocol list, MP3 demuxer, one thread, allocation and output limits, and a 30-second deadline. Decoded frame count, sample rate, stream count, codec, duration, bitrate, channel count and size are checked. The storage download has a 90-second timeout and the object copy has a 30-second timeout. Temporary files are removed in a finally block.
- A conditional R2 CopyObject checks the source ETag and copies the inspected bytes unchanged to a new private delivery key. HEAD confirms the result. A replay of a staging PUT cannot overwrite this object. A transaction rechecks ownership and attempt state before attaching metadata. The prior audio survives failed validation. Successful replacements retire old keys after commit. See the [maintenance procedure](../README.md#try-episode-management).
- Publication locks the parent and episode, checks the description, ready state and storage object. Playback GETs issue uncached 307 redirects to five-minute signed GETs. R2 handles range requests and returns audio/mpeg. The player obtains renewed access through the same application route. Unpublishing blocks new grants immediately. Already-issued URLs and locally buffered bytes can outlive the visibility change. Keep signed query strings out of logs.

## Authentication and authorization

The browser submits account forms to the Node.js handler at `/api/auth/[...all]`. It exposes the account endpoints used by MonEcho and delegates passwords, origins, token generation, expiration, cookies and session invalidation to Better Auth. Browser form responses contain a generic result while preserving the library's Set-Cookie and Retry-After headers. Sensitive responses use no-store. Email callbacks and the reset page suppress referrers.

The adapter uses the existing PostgreSQL pool. Sessions last seven days, use HttpOnly SameSite=Lax cookies and use Secure on HTTPS. The local HTTP exception is limited to loopback. Protected Server Components and the profile Server Action verify the current session against the database. The profile edit accepts only profile fields and derives its ownership key from the session. Admins can access both role-protected workspaces. Creator access remains independently guarded.

Better Auth's rate limiter uses PostgreSQL. For this directly accessed development server, requests share per-path counters. Sign-in allows eight requests per minute, signup five, and reset and verification email requests three each. Revisit a trusted proxy's overwritten client-IP header when deployment is selected. [Better Auth rate limiting](https://better-auth.com/docs/concepts/rate-limit)

The Resend SDK sends plain-text verification and recovery messages. The local integration suite captures the SDK's HTTP request on loopback using a test-only provider URL. Development request logging excludes token-bearing paths. Private profile data is fetched dynamically.

## Administration

The root Surface selects the listener providers or the separate admin layout. Both the layout and each page require a verified, active admin. A fixed section allowlist handles directory, detail, report, category and settings URLs under /admin. Server Components call lib/admin/records and lib/admin/analytics directly. Directory filters bind values, use stable ordering and request eleven rows for pages of ten. Analytics combines grouped PostgreSQL queries in one statement, shares Studio measures and date handling, and returns aggregates only. See [operator procedures](ADMINISTRATION.md).

- POST /api/admin accepts same-origin JSON up to 16 KiB. A strict discriminated union rejects actor fields, unsupported operations and missing confirmations. Session identity comes from Better Auth. A transaction advisory lock serializes rare decisions and bootstrap. Shared locks recheck session, role and verification. Target row locks and PostgreSQL xmin versions detect stale edits. Each change, related enforcement record, recipient notice and sanitized audit transition commit together. A stale decision returns 409. The route invalidates the root layout on success.
- GET /api/admin/media/[kind]/[id] reads private thumbnails or audits a moderator's validated episode access before returning a short-lived audio redirect. GET /api/admin/analytics/export checks dates, requires recent sign-in and logs the requested range. API responses are private and uncached. Per-process minute budgets are 120 decisions, 180 media requests and 15 exports. These budgets are shared on the single server.
- Public discovery, community, listening and media use publicPodcast and publicEpisode from lib/episodes. The public_podcasts view checks owners, creator policy, publication and moderation. Episodes additionally require ready audio, publication and clearance. Studio keeps publication state and displays independent moderation labels. The private inbox unions decision notices with community alerts for counts, reading and dismissal.
- Role and suspension changes invalidate sessions. Session creation checks suspension both in Better Auth and under a PostgreSQL user lock. Daily sign-in counts use a separate minimal activity table. Administrator visibility excludes listener histories, private playlists, credential material and raw playback events.

## Phase 11 boundaries and delivery

The tested web process uses [restricted PostgreSQL permissions](DATABASE.md#phase-11-access-model). The owner runs migrations separately. No schema version changed. Serialize creator upload quotas before acquiring episode locks. The pool also bounds idle transactions to 15 seconds. Long media operations run outside these transactions.

`lib/site.ts` validates the configured origin for Better Auth, canonical URLs, social metadata and crawler endpoints. `proxy.ts` supplies a per-request script nonce and CSP. Client forms import plain data from `lib/form-options.ts` to keep Zod's dynamic compilation probe out of browser bundles. The API has a separate deny-by-default resource policy and private no-store responses. `lib/log.ts` records bounded diagnostic codes. Global and route error boundaries render safe recovery actions. See [security](SECURITY.md).

Public detail metadata uses React request-level memoization and the same published, allowed records as the page. PodcastSeries and PodcastEpisode JSON-LD includes no direct signed media. Dynamic sitemap generation uses active categories, public creators and the shared publication predicates. Split the sitemap before reaching its cap of 49,990 catalog entries plus three fixed pages. Exclude account, search, admin, Studio, library and draft policy pages from indexing. `robots.txt` is a crawler hint. Server checks still enforce access. Review public social previews after a real HTTPS origin is configured.

Test-only mail and media adapters run inside the [isolated harness](TESTING.md). Its server starts the production build on loopback with generated credentials. No test fixtures are part of public discovery.
