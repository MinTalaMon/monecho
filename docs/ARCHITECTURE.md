# Architecture

MonEcho uses one Next.js App Router project. The root layout reads the theme cookie and verified viewer per request. Discovery pages use Server Components with a PostgreSQL catalog and locally served fonts.

```mermaid
flowchart LR
    Browser -->|Navigation| Page[Shared layout and discovery pages]
    Page --> Catalog[Published or owner-scoped queries]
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

The root layout shares the sidebar, header, mobile dock and preview player across routes. React request memoization shares a verified user lookup between the layout and protected pages. Only the display name, avatar and role enter the navigation client. Each private page and mutation still authorizes independently through requireUser.

`lib/catalog.ts` separates publication-filtered lists from owner-scoped reads. Lists use bound query values, deterministic ordering and ten results per page with an eleventh row indicating more. Category, creator and search parameters remain in the URL. A creator appears publicly with their first published show. Public queries omit account details and storage keys. The browser keeps up to five recent searches in session storage. Native episode playback is page-local. The persistent player remains a preview until Phase 6.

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
- Publication locks the parent and episode, checks the description, ready state and storage object. Playback GETs issue uncached 307 redirects to five-minute signed GETs. R2 handles range requests and returns audio/mpeg. The native player retries the permission-checked URL on a media error and restores its position. Unpublishing blocks new grants immediately. Already-issued URLs and locally buffered bytes can outlive the visibility change. Keep signed query strings out of logs.

## Authentication and authorization

The browser submits account forms to the Node.js handler at `/api/auth/[...all]`. It exposes the account endpoints used by MonEcho and delegates passwords, origins, token generation, expiration, cookies and session invalidation to Better Auth. Browser form responses contain a generic result while preserving the library's Set-Cookie and Retry-After headers. Sensitive responses use no-store. Email callbacks and the reset page suppress referrers.

The adapter uses the existing PostgreSQL pool. Sessions last seven days, use HttpOnly SameSite=Lax cookies and use Secure on HTTPS. The local HTTP exception is limited to loopback. Protected Server Components and the profile Server Action verify the current session against the database. The profile edit accepts only profile fields and derives its ownership key from the session. Admins can access both role-protected workspaces. Creator access remains independently guarded.

Better Auth's rate limiter uses PostgreSQL. For this directly accessed development server, requests share per-path counters. Sign-in allows eight requests per minute, signup five, and reset and verification email requests three each. Revisit a trusted proxy's overwritten client-IP header when deployment is selected. [Better Auth rate limiting](https://better-auth.com/docs/concepts/rate-limit)

The Resend SDK sends plain-text verification and recovery messages. The local integration suite captures the SDK's HTTP request on loopback using a test-only provider URL. Development request logging excludes token-bearing paths. Private profile data is fetched dynamically.
