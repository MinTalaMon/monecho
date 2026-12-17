# MonEcho

**The Voice of Mon People**

MonEcho is a Mon-language podcast platform. This Next.js application includes a PostgreSQL catalog, Creator Studio with private analytics, private artwork and MP3 storage, a persistent podcast player with private listening history, verified email/password accounts, private profiles, a private administration and moderation workspace, a database readiness endpoint and SQL migrations.

## Phase 11 release checks

Read the [readiness report](docs/PRODUCTION_READINESS.md), [testing guide](docs/TESTING.md), [security review](docs/SECURITY.md), [measurements](docs/PERFORMANCE.md) and [backup drill](docs/BACKUP_RECOVERY.md). Run `npm run check:env` locally after migration. Before staging, use separate owner and restricted runtime credentials and require `npm run check:env -- --release` to pass. No hosting, scheduled backup or deployment has been configured.

## Administration

Follow [first administrator setup and verification](docs/ADMINISTRATION.md). After migrating and verifying an account, a trusted local operator can run `npm run admin:bootstrap -- operator@example.org --confirm` with the actual verified email. Sign in again and visit [Administration](http://localhost:3000/admin). Only the first admin can be established by this command. Subsequent changes go through Users. Review reports, notifications, visibility, aggregate analytics and the append-only audit log in separate test sessions.

## Run locally

Use Node.js 24 LTS, npm and local PostgreSQL. From the project root:

```powershell
npm ci
# Configure .env.local and the local database as described below.
npm run db:migrate
npm run dev
```

Open [the local app](http://localhost:3000). To serve the production build locally, run `npm run build` followed by `npm start`.

## Try the catalog and Creator Studio

1. Visit [Explore](http://localhost:3000/explore), choose a category, switch themes and try a Mon search such as `ဘာသာမန်`. A new database shows empty collections. Play a published episode to activate the shared player.
2. Sign in with a verified account. Open **Become a creator** from your profile, choose a unique creator username, and save. Edit the biography or optional public HTTPS image URL in **Studio → Creator profile**. Listener access stays available.
3. Create a show at `/studio/podcasts/create`. Enter a Mon title, select multiple categories and save a draft. Check the totals in `/studio`, then search, filter and edit at `/studio/podcasts`. Incomplete drafts stay private. The podcast URL is generated automatically and remains stable across title edits.
4. With storage configured, add a description, at least one active category and a square cover. Save, publish and open **View public page** in a private window. Check the creator, category, homepage, Explore, search and episode section. Replace the cover and check the new image.
5. Unpublish or archive, confirm, then reload the public page and image in the private window. Both should return 404. Restore returns the show to draft. Verify another creator cannot open the owner's Studio edit URL.

## Try creator analytics

Use `npm run db:migrate`, then `npm run dev`. A new installation has no listening statistics. Publish an episode in Studio and use a separate listener account for playback. Keep the private bucket and account setup described below.

1. Play at least 30 active seconds. For a shorter episode, play at least 90% of its audio. Pause, seek, change speed and resume. Seeking straight to the end should not qualify. Playback checkpoints usually arrive every 15 seconds or on pause.
2. Open [Creator Studio](http://localhost:3000/studio) and [Analytics](http://localhost:3000/studio/analytics). Select a podcast and period, inspect the UTC dates, sort episode performance and open the episode. Try keyboard navigation and the chart's View values disclosure. Five distinct qualified listeners are required before retention appears.
3. Follow and unfollow the show. Check current followers, new follows, losses and net growth. Download Export CSV and compare the totals against the selection. Another creator should receive no data at the same resource-specific URL.
4. As a guest, expand the player to enable or disable sharing playback for statistics. Collection starts only after consent. To disable the option, set NEXT_PUBLIC_GUEST_ANALYTICS=off and rebuild. The listener can still play, queue and resume.
5. Review [metric definitions and limitations](docs/ARCHITECTURE.md#creator-analytics). Preview [retention maintenance](docs/DATABASE.md#creator-analytics) with `npm run analytics:cleanup`. No scheduler runs automatically.

## Try community features

Run `npm run db:migrate` and `npm run dev`. Use two verified accounts in separate browser profiles, a creator with a published show and a listener. The database starts without artificial engagement. Use [Studio setup](#try-the-catalog-and-creator-studio) and [episode setup](#try-episode-management) first if needed.

1. Follow a show in Explore. Open [Following](http://localhost:3000/library/following), search by title or creator, change sorting and inspect the latest episode. Publish another episode from the creator account. Check the listener's Home feed and notifications. Editing or republishing the same release should produce no second alert.
2. Like and save an episode. Check [Liked Episodes](http://localhost:3000/library/liked), [Saved Episodes](http://localhost:3000/library/saved) and the expanded player. Remove a save and verify that the liked state is independent.
3. Post a plain text comment such as `ယေန်သၞာၚ်မန်`. Edit it and reply from the other account. Reply again to check thread depth. In [Studio comments](http://localhost:3000/studio/comments), filter by show and episode, hide and restore a comment. Delete a parent as the author and check its replies remain. Use Report on a comment, creator, show or episode. Repeating an open report should show an error.
4. Use Add to playlist on a published episode. Create a private playlist, add another episode and open [Playlists](http://localhost:3000/library/playlists). Rename it, move entries with the arrows and try Play all and Add to queue. The limit is 50 entries, matching the global queue. A second account should see no playlist at the private URL. Unpublish a track to check that the list shows an unavailable entry without its title. Remove the entry or delete the playlist with confirmation.
5. Open the bell or [Notifications](http://localhost:3000/notifications). Check unread counts, individual read, mark all and deletion. The default visible-tab check interval is 60 seconds. Hidden tabs suspend checking. A new release reaches up to 100 followers immediately and remaining eligible listeners collect alerts on inbox checks.
6. Optional build-time settings in `.env.example` are `NEXT_PUBLIC_COMMENT_LIMIT` (default and maximum 2,000) and `NEXT_PUBLIC_NOTIFICATION_SECONDS` (default 60, range 30–3,600). Rebuild after changing these settings. The [community API and permissions](docs/ARCHITECTURE.md#community) and [schema](docs/DATABASE.md#community) describe limits and privacy.

## Try search and discovery

Run `npm run db:migrate` on UTF-8 PostgreSQL and start `npm run dev`. No search extension or external service is required. The optional server setting `SEARCH_PAGE_SIZE` accepts 1–50 and defaults to 20.

1. Open [Search](http://localhost:3000/search) and type `Mon Cult`. Wait for suggestions. Use arrows and Enter to open Mon Culture, or Escape to dismiss. Search `ဘာသာမန်` or a mixed phrase from a published title. Marks and literal punctuation are preserved. New databases contain categories but no shows.
2. Switch tabs, select a category and sort, then Apply. Copy the URL or use Back. Clear the query, repeat a recent term and remove individual entries or clear the list. Recent searches stay in this browser profile.
3. Open [Explore](http://localhost:3000/explore) and [Categories](http://localhost:3000/categories). Check descriptions and counts, filter shows, sort episodes and queue or play one. Move to another page and verify playback continues. Unpublish the parent in Studio and refresh the guest view. Its shows, episodes and suggestions should disappear.
4. To check an editorial selection use the [administrator procedure](docs/DATABASE.md#editorial-maintenance). Two distinct listeners with qualified plays in the last seven days can qualify a show for trending. Home recommends additional published shows in recently heard categories when available. The [architecture](docs/ARCHITECTURE.md#discovery) describes eligibility and privacy.
5. For repeatable query measurements in an isolated cluster, set `$env:MEASURE_DISCOVERY="1"` and run `npm run test:isolated -- db`. See [performance](docs/PERFORMANCE.md).

## Private Cloudflare R2 storage

Create a private R2 bucket in the default jurisdiction. Keep the public development URL and custom domains disabled. Create an R2 API token with **Object Read & Write** scoped to this bucket. Set the following server-only values in `.env.local` and restart Next.js.

| Setting | Value |
| --- | --- |
| `R2_ACCOUNT_ID` | 32 lowercase hexadecimal characters from the Cloudflare account |
| `R2_ACCESS_KEY_ID` | R2 S3 access key ID |
| `R2_SECRET_ACCESS_KEY` | Matching S3 secret access key |
| `R2_BUCKET_NAME` | Exact private bucket name |

Use the exact browser origin configured in `BETTER_AUTH_URL`. The browser sends artwork and metadata to MonEcho. Audio uploads go directly to R2 and need the CORS policy below. Artwork progress measures the transfer to Next.js. Audio progress measures the transfer to R2. The server then validates and re-encodes a static JPEG, PNG or WebP (square, 300–4096 px, maximum 5 MiB, ideally 1400 × 1400) and stores a unique WebP. Only the owner or visitors to published shows can retrieve it through `/api/artwork/[id]`. When storage is unconfigured, save drafts without covers. Publication needs a validated cover.

See the [Cloudflare R2 AWS SDK v3 example](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/), [Sharp input limits](https://sharp.pixelplumbing.com/api-constructor/) and [Sharp output options](https://sharp.pixelplumbing.com/api-output/).

### Audio setup

1. Use the same private default-jurisdiction bucket for `incoming/`, `audio/` and `covers/`. Keep public bucket access off. Give the server token permission to read, write and remove objects. Set the bucket CORS policy below, replacing the loopback origin with your exact `BETTER_AUTH_URL` origin when needed. Never put secret keys in browser settings.
2. Set `MAX_AUDIO_FILE_SIZE_MB=100` (MiB, integer from 1 to 1024). The default is 100. Leave `FFPROBE_PATH` blank for the local Windows `.tools/ffprobe.exe` or the system PATH. To override, set it to the absolute path of a trusted executable, without arguments. Restart Next.js after changes.
3. Install FFprobe from a trusted [FFmpeg distribution](https://ffmpeg.org/download.html). On Windows, extract `bin/ffprobe.exe` from the checksum-verified Gyan essentials archive to the project's ignored `.tools` directory. Run `.\.tools\ffprobe.exe -version` in PowerShell. On other systems, check `ffprobe -version`. Version 9.0.2 was tested locally. The app never transcodes audio.
4. Use a Node.js host with permission to launch FFprobe, private writable temporary disk, outbound HTTPS and enough time for a bounded download, validation and conditional storage copy. Budget disk for two simultaneous files per process. Keep FFprobe patched and use a low-privilege runtime. Without FFprobe the server refuses validation.

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Range", "If-None-Match"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Range", "Accept-Ranges"],
    "MaxAgeSeconds": 300
  }
]
```

See [R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/), [presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [S3 operation support](https://developers.cloudflare.com/r2/api/s3/api/) and [FFprobe options](https://ffmpeg.org/ffprobe.html).

### Try episode management

1. Open a podcast in Studio, choose **Episodes → Create episode**, enter a Mon title, description and optional numbers. Save a draft with no uploads to verify the podcast artwork fallback.
2. Edit the draft and choose a static square image and an MP3 with one audio stream. 64 kbps is recommended for speech. Embedded images or video streams are rejected. Save and check the browser Network panel for an OPTIONS preflight and a direct PUT to the R2 host. Keep signed URLs private. Cancel during a longer transfer and retry.
3. Check the preview duration and seek in the native control. Try an invalid MP3 replacement. The previous verified audio stays attached. Publish the parent podcast, then publish the episode. Check the homepage, Explore, search, the podcast sort controls and the episode in a signed-out window. Seeking should support a 206 response with an audio/mpeg body.
4. Unpublish the episode before replacing audio. Try archive and restore, then hide the parent podcast. Check fresh guest requests to the detail, artwork and playback routes. Previously issued playback URLs remain usable for up to five minutes. Bytes a listener already downloaded cannot be revoked.
5. Run `npm run media:cleanup` periodically with the same database and bucket credentials. It expires stale attempts after a five-minute grace period, removes unreferenced delivery objects, and removes staging objects one hour after the upload URL expires. Each run checks up to 100 of each audio category and four due artwork keys. Repeat for a backlog or after a storage failure. A bucket lifecycle rule scoped only to `incoming/` can also expire old staging files after one day.

## Try the global player

Run `npm run db:migrate` and `npm run dev`. Use a published podcast with at least two validated episodes. The working database is never seeded with listening history. Follow [audio setup](#audio-setup) for a private bucket, FFprobe and browser origins.

1. Start an episode from Explore, a podcast or episode detail. Navigate with the in-app links while it plays. The dock and selected episode persist. On a phone the mini player is above the navigation bar. Expand it for seeking, speed, timer and queue controls.
2. Skip back 15 seconds, forward 30, seek, adjust speed, mute and change volume. Use device volume if the browser locks it. Add an episode to the queue, choose Play next on another and try moving and removing upcoming episodes. Clear queue keeps the selected item. End of episode sleep stops automatic advance. Timed sleep checks the absolute deadline after the browser resumes.
3. Pause before 95 percent, then reload. The queue and preferences should return silently. Select Resume from Continue listening. Restart begins at zero. Natural completion or reaching the threshold offers Replay. Change `saveInterval` and `completionRatio` in `lib/listening.ts` to tune the defaults. Completion here is a convenience for the listener.
4. Guests can continue from local history in the same browser. Signed-in listeners can open [Listening History](http://localhost:3000/library/history), resume in another browser, remove individual records or confirm a full clear. Queue IDs stay local to the account and browser. Guest progress and queue length are each limited to 50 episodes. Clearing site data removes local preferences, queues and guest history.
5. Verify range responses and seek again after five minutes. A failed media request triggers a bounded retry through the authorized URL. If service remains unavailable, reconnect and press Retry playback. Already issued signed addresses can outlive a visibility change by up to five minutes. Never share or log these URLs. No listener audio is proxied by the app.
6. On physical devices, test headset controls, lock-screen actions, an interrupted connection, background throttling and a return from sleep. Browser and OS support varies. Background playback and a precise wake-up time while a page is suspended cannot be guaranteed.

The implementation follows the browser documentation for [play and autoplay restrictions](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play), [volume](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/volume), [page visibility](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event), [Media Session actions](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession/setActionHandler) and [position state](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession/setPositionState).

## Connect the pgAdmin-managed database

1. Open your local PostgreSQL server in pgAdmin 4. Check the host and port in the server's connection properties. This machine accepted connections on `127.0.0.1:5432`.
2. Under **Databases**, look for `monecho`. If it is missing, create a database named `monecho` with UTF8 encoding. Set its owner to the local login role you intend to use for development. The migration role needs CONNECT on the database and USAGE and CREATE on the public schema.
3. If `.env.local` is missing, run `Copy-Item .env.example .env.local`. Edit its active `DATABASE_URL=` line using the following format. Replace the placeholders with the actual PostgreSQL role and its password. Percent-encode reserved characters in both fields, including a dollar sign as `%24`. The pgAdmin application master password is separate from the database role password.

   ```dotenv
   DATABASE_URL=postgresql://ROLE:ENCODED_PASSWORD@127.0.0.1:5432/monecho
   ```

4. Run `npm run db:migrate`. On a fresh database this applies the ledger, Better Auth schema, profiles, podcasts, episodes and listening history, discovery, community, creator analytics and administration through migration 0010. Run it again to confirm `Database is up to date.` In pgAdmin, refresh **Schemas → public → Tables** and inspect `schema_migrations`.
5. Restart the app and open [the database health endpoint](http://localhost:3000/api/health/db). A successful query returns HTTP 200 and `{"database":"available"}`. Missing configuration, authentication failure or an unreachable database returns HTTP 503 and `{"database":"unavailable"}`. Both responses use `Cache-Control: no-store`.

Keep the real URL in the ignored `.env.local` or in a server environment variable. The application initializes its pool on first use. Migrations run explicitly and are independent of build and startup.

## Accounts and email

Set the following server-only values in the ignored `.env.local` and restart the app.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Local PostgreSQL connection string for monecho |
| `BETTER_AUTH_SECRET` | Stable random secret of at least 32 characters. The local workspace already has one. For a fresh installation, use a password manager to generate a 48-character or longer random value. |
| `BETTER_AUTH_URL` | The exact origin you open in the browser, normally `http://localhost:3000`. HTTPS is required for non-loopback origins. |
| `RESEND_API_KEY` | Resend sending key permitted to send from the configured domain |
| `EMAIL_FROM` | A bare sender address on that verified domain, such as `accounts@your-domain.example` |

1. Start the app and open `/register`. Enter a display name, email and a 12–128-character password. Open the verification email within one hour, then log in at `/login`. Use `/verify-email` to request another link.
2. At `/profile/edit`, save a display name, optional unique username, biography, HTTPS avatar URL and language preference. Open `/profile` to see the result. The language choice is saved as a preference.
3. Open `/settings` to see the verified email, account role and logout control. Standard users visiting `/studio` or `/admin` return to their profile with an access message. Creators may open the studio. Administrators may open both areas. Creator enrollment updates the listener role transactionally. See [Administration](#administration) for the verified-account bootstrap and subsequent grants.
4. Request a link at `/forgot-password`. Open it within 30 minutes, choose a new password and log in again. A successful reset consumes the link and revokes prior sessions.

With email credentials missing, email-producing requests return HTTP 503. Registration keeps verification mandatory. Existing verified users can continue to log in. See the official [Better Auth PostgreSQL guide](https://better-auth.com/docs/adapters/postgresql), [Next.js integration](https://better-auth.com/docs/integrations/next) and [Resend Node.js guide](https://resend.com/docs/send-with-nodejs).

## Verification

| Command | What it checks |
| --- | --- |
| `npm run lint` | Next.js and TypeScript ESLint rules |
| `npm run typecheck` | Generated route types and strict TypeScript |
| `npm test` | Connection URL validation, health route contract, profile validation, image decoding, FFprobe, completion rules, search validation, community commands, playback analytics, UTC comparisons, CSV safety and request limits |
| `npm run test:isolated -- db` | Concurrent migrations, repeat runs, health, ownership, pagination, history ordering, deletion, privacy, category validation, Mon search, discovery visibility, ranking, recommendations, concurrent community writes, notification batching, moderation, playback ingestion, reporting, follow events, upload limits, administration permissions, session revocation, report conflicts and audit integrity against a fresh test database |
| `npm run build` | Production compilation and static rendering |
| `npm run test:isolated -- full` | Responsive discovery, delayed suggestions, recent terms, search playback, Mon font rendering in Chromium, theme and keyboard controls, health, guest guards and accounts, podcast management, playback, mobile touch emulation, queue, resume, sleep timers, community journeys, guest consent, analytics and chart rendering with a dedicated database |
| `npm audit` | Published dependency advisories |

On Windows, install PostgreSQL 18 tools, Edge and FFprobe. With Node 24, run `npm run build` then `npm run test:isolated -- full`. This starts temporary PostgreSQL, runs integration and browser tests and verifies restore and upgrade. The harness supplies test credentials, mail and media. Never use the application database for tests. See [testing](docs/TESTING.md) for browser installation, the matrix, Lighthouse and optional service checks.

## Project references

- [Product requirements](docs/REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md) and [database ERD](docs/DATABASE.md)
- [Roadmap](docs/ROADMAP.md) and [verified progress](docs/PROGRESS.md)
- [Agent workflow](AGENTS.md), [engineering guidance](SKILLS.md) and [design system](DESIGN_SYSTEM.md)

The setup follows the official [Next.js installation guide](https://nextjs.org/docs/app/getting-started/installation), [Tailwind Next.js guide](https://tailwindcss.com/docs/installation/framework-guides/nextjs), [shadcn/ui Tailwind v4 guide](https://ui.shadcn.com/docs/tailwind-v4) and [node-postgres documentation](https://node-postgres.com/). Tests use [Vitest](https://vitest.dev/guide/) and [Playwright](https://playwright.dev/docs/intro).
