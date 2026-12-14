# Architecture

MonEcho uses one Next.js App Router project. The root layout reads the theme cookie and verified viewer per request. Discovery pages use Server Components with a PostgreSQL catalog and locally served fonts.

```mermaid
flowchart LR
    Browser --> Player[AudioProvider and one listener audio element]
    Player -->|Progress and history| History[Private history routes]
    History --> Session
    History --> Pool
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
- `lib/discovery.ts` aggregates seven days of positive progress with a matching duration using grouping sets for podcasts, episodes and creators. Each needs at least two distinct authenticated accounts. Order by distinct accounts, most recent update, then ID. Return at most five per group. No user IDs or listener counts are displayed. A history row can move or disappear. It establishes neither a play count nor time spent listening. With insufficient activity the interface keeps recent releases and lists creators by latest publication.
- Home obtains the verified account from currentUser. Up to 20 recent positive, duration-matched, public history records supply categories. Candidates omit those shows and the IDs already presented. Only matching candidates receive the personalized heading. Rank by the strongest category weight, diversity within the first active category by slug, feature status, latest podcast or episode publication and ID. Without a match, use the same diversity and freshness ordering under Discover more podcasts. Empty sections are omitted. No listener features or history are persisted by discovery.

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
