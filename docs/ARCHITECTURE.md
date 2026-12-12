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

`lib/catalog.ts` separates publication-filtered lists from owner-scoped reads. Lists use bound query values, deterministic ordering and ten results per page with an eleventh row indicating more. Category, creator and search parameters remain in the URL. A creator appears publicly with their first published show. Public queries omit account details and storage keys. The browser keeps up to five recent searches in session storage. The shared player remains idle until real episodes and playback are available.

## Creator Studio and artwork

- Verified users submit creator details through `app/studio/actions.ts`. A unique user constraint and a single transaction bind the creator to the account and change only the user role to creator. Admins retain their role. Studio guards and publication actions require creator or admin permission. Both roles can manage only shows linked to their own creator record.
- `POST /api/podcasts` and `PATCH /api/podcasts/[id]` share an origin, session, role and size check in `lib/podcast-request.ts`. Multipart bodies are capped at 5 MiB plus 64 KiB for metadata and framing. Zod selects editable fields. `lib/manage.ts` derives ownership from the verified user, locks the owned row and updates show data and category links in one transaction. Publication and archive changes use the same lock. See [database invariants](DATABASE.md).
- The client previews a local file and displays transfer progress. The server checks ownership, limits attempts per creator and uses Sharp to verify type, dimensions and complete decoding. It strips metadata and writes a bounded WebP under a fresh random key through `lib/storage.ts`. Originals never reach R2.
- Before upload, a cleanup reservation protects against interrupted writes. The database transaction claims the pending key and queues any replaced key. After commit the app removes unreferenced objects. Failed writes trigger immediate cleanup. Unfinished deletes and expired reservations are retried in batches of four on subsequent cover writes. Cleanup requires further traffic if a delete fails.
- `GET /api/artwork/[id]` authorizes each request by publication state or verified ownership, returns 404 on denied reads and sends WebP with private no-store headers. The Next.js optimizer is restricted to static art. Keep the bucket private. Public HTTPS creator images load directly in the browser with the referrer suppressed.

## Authentication and authorization

The browser submits account forms to the Node.js handler at `/api/auth/[...all]`. It exposes the account endpoints used by MonEcho and delegates passwords, origins, token generation, expiration, cookies and session invalidation to Better Auth. Browser form responses contain a generic result while preserving the library's Set-Cookie and Retry-After headers. Sensitive responses use no-store. Email callbacks and the reset page suppress referrers.

The adapter uses the existing PostgreSQL pool. Sessions last seven days, use HttpOnly SameSite=Lax cookies and use Secure on HTTPS. The local HTTP exception is limited to loopback. Protected Server Components and the profile Server Action verify the current session against the database. The profile edit accepts only profile fields and derives its ownership key from the session. Admins can access both role-protected workspaces. Creator access remains independently guarded.

Better Auth's rate limiter uses PostgreSQL. For this directly accessed development server, requests share per-path counters. Sign-in allows eight requests per minute, signup five, and reset and verification email requests three each. Revisit a trusted proxy's overwritten client-IP header when deployment is selected. [Better Auth rate limiting](https://better-auth.com/docs/concepts/rate-limit)

The Resend SDK sends plain-text verification and recovery messages. The local integration suite captures the SDK's HTTP request on loopback using a test-only provider URL. Development request logging excludes token-bearing paths. Private profile data is fetched dynamically.
