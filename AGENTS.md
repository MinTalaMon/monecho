# MonEcho engineering workflow

MonEcho is an audio-only publishing and listening platform for Mon communities. Read SKILLS.md and the relevant documents in docs/ before implementing a feature. Use DESIGN_SYSTEM.md when changing the interface.

## Architecture and dependencies

Keep one Next.js App Router application with React, strict TypeScript, Tailwind CSS, shadcn/ui, Lucide and React Context. Use Server Components and Route Handlers. PostgreSQL stores application data through pg, raw SQL and versioned migrations. Better Auth manages credentials and sessions, Zod validates profile inputs, and Resend delivers account mail. Use requireUser inside protected pages and mutations. Scope writes to the session owner's ID. Podcast covers use Sharp and the AWS SDK S3 client with private Cloudflare R2. Keep delivery permission-checked and uncached. Use the shared catalog and management services for PostgreSQL reads and transactional writes. Episode uploads use signed R2 PUTs, a private staging prefix and server-side FFprobe validation. Never grant playback to a staging key. Use the authorized playback route and shared AudioProvider for listeners. Studio owns creator previews. Administration uses its own permission-checked and audited review route. Keep history private, owner-scoped and separate from analytics. Queue IDs and preferences stay local. Preserve feature detection for Media Session and device volume. Use lib/community for session-scoped interactions. Keep reports and playlists private. Preserve publication checks, the one-level reply constraint, notification deduplication and moderation audit records. Keep creator reports and exports owner-scoped through lib/analytics. Preserve the guest opt-in, playback validation, qualification thresholds and small-sample retention suppression. Never use resume history as evidence of a qualified play. Use Recharts for Studio and administration charts.

Read docs/ADMINISTRATION.md for moderation. Protect each admin page and operation on the server. Use lib/admin for validated decisions, recheck the current admin inside the write transaction, preserve recent authentication, row versions, append-only audit records and private notices. Keep publishing separate from moderation. Apply publicPodcast and publicEpisode everywhere public content is read. Never infer a role from client input or grant admin access through registration. Install dependencies as their phase requires them. Check official compatibility guidance first.

Use local PostgreSQL with pgAdmin 4 and npm. Exclude Docker, VPS setup, Supabase, Neon, Prisma, Drizzle, Firebase, Redis, BullMQ, NestJS, Express, Zustand, TanStack Query, Kubernetes, Nginx, Caddy, microservices and deployment pipelines. Obtain approval for additional technology.

## Working agreement

1. Inspect existing code and the phase boundary. Plan the smallest complete change and define observable acceptance criteria.
2. Preserve existing behavior and use descriptive names. Keep SQL, domain decisions and presentation separate. Validate inputs at the server boundary.
3. Document relationships before adding feature migrations. Use foreign keys, constraints, indexes, parameter binding and transactions. Obtain explicit approval before destructive database operations.
4. Enforce authentication, roles and ownership server-side. Keep credentials in local environment settings. Return safe errors and keep private responses out of shared caches.
5. Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:isolated -- full` on Windows. Consult docs/TESTING.md for other modes. Never supply a real application database, bucket or mailbox to tests. Keep test assets outside public. Check docs/SECURITY.md before altering CSP, credentials, grants or logs. Use `npm run db:migrate` for local migrations and `npm run dev` for development.
6. Record results in docs/PROGRESS.md. Report changed files, dependencies, commands, database effects, verified behavior, remaining issues and reproduction steps. Stop at the phase boundary.

A feature is done when acceptance criteria pass, database integrity and server-side permissions hold, errors and loading states are handled where applicable, checks pass and documentation matches the implementation.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
