# Architecture

MonEcho uses one Next.js App Router project. The foundation page is a static Server Component. Its CSS and artwork ship with the app. No external font or image request is required.

```mermaid
flowchart LR
    Browser -->|GET /| Page[Static foundation page]
    Browser -->|GET /api/health/db| Route[Node.js Route Handler]
    Route --> Pool[Lazy pg pool]
    Pool --> DB[(Local PostgreSQL)]
    CLI[Migration command] -->|Dedicated transaction| DB
```

The database module reads a server-only URL on first use. A process shares up to five pooled connections, including through development reloads. Acquisition, SQL execution and query waits have time limits. The health route executes SELECT 1 and returns a small uncached JSON response. A database outage leaves the foundation page available.

## Authentication and authorization

The browser submits account forms to the Node.js handler at `/api/auth/[...all]`. It exposes the account endpoints used by MonEcho and delegates passwords, origins, token generation, expiration, cookies and session invalidation to Better Auth. Browser form responses contain a generic result while preserving the library's Set-Cookie and Retry-After headers. Sensitive responses use no-store. Email callbacks and the reset page suppress referrers.

The adapter uses the existing PostgreSQL pool. Sessions last seven days, use HttpOnly SameSite=Lax cookies and use Secure on HTTPS. The local HTTP exception is limited to loopback. Protected Server Components and the profile Server Action verify the current session against the database. The profile edit accepts only profile fields and derives its ownership key from the session. Admins can access both role-protected workspaces. Creator access remains independently guarded.

Better Auth's rate limiter uses PostgreSQL. For this directly accessed development server, requests share per-path counters. Sign-in allows eight requests per minute, signup five, and reset and verification email requests three each. Revisit a trusted proxy's overwritten client-IP header when deployment is selected. [Better Auth rate limiting](https://better-auth.com/docs/concepts/rate-limit)

The Resend SDK sends plain-text verification and recovery messages. The local integration suite captures the SDK's HTTP request on loopback using a test-only provider URL. Development request logging excludes token-bearing paths. Private profile data is fetched dynamically.

Future feature services will own queries, transactions and ownership checks. Creators will upload media to private R2 keys through short-lived presigned URLs. Only verified, published media will be delivered to listeners. The persistent browser player will live in the shared layout.
