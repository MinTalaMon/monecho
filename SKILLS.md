# Engineering practices

## Application

Use async Server Components for reads and Route Handlers for HTTP contracts. Introduce client components for browser state or interaction. Use strict TypeScript and narrow unknown values at boundaries. Keep React Context scoped to persistent browser state such as the player. Group components by feature once they exist.

## Interface

Use Tailwind semantic tokens and project-owned shadcn/ui components. Keep shared variants in components/ui as needed. Prefer native controls and explicit form labels. Test mobile widths, keyboard focus, reduced motion and Mon Unicode line height. Load lightweight artwork on demand and reserve image dimensions.

## PostgreSQL

Use the shared pg pool for individual queries. Check out one client for the lifetime of a transaction and release it in finally. Pass user values as SQL parameters and allow-list dynamic identifiers. Add indexes for measured query paths, paginate lists with stable ordering and fetch related data in sets. Keep applied migrations immutable. Store normalized Unicode text and test search with native Mon text.

## Authentication and REST

Before changing Better Auth versions, compare generated SQL with the applied schema. Let Better Auth handle sessions, credentials and verification. Verify roles and ownership for each protected resource. Validate request shapes with Zod, enforce appropriate rate limits and CSRF protection, and document response status codes. Send reset and verification mail through Resend. Keep server errors and secrets out of responses.

## Audio and media

Keep unverified R2 objects private. Use unique keys, bounded presigned uploads and server-side checks of actual bytes, limits and FFprobe metadata. Publish verified MP3 objects only. Test byte ranges, accurate content types and privacy after unpublishing. Use a persistent HTMLAudioElement, React Context and Media Session for playback. Record progress idempotently.

## Verification and performance

Follow docs/TESTING.md. Keep browser and database runs inside the disposable loopback cluster. Use Vitest for pure logic and route contracts, PostgreSQL for SQL integration and Playwright for browser journeys. Exercise success, failures, duplicate requests and ownership boundaries as each becomes relevant. Keep private data out of shared caches. Measure performance using representative data before adding indexes or infrastructure.
