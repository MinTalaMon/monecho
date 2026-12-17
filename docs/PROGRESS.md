# MonEcho development progress

## Phase 11 — Testing, security and production preparation

December 16, 2026. See the [completion report](PRODUCTION_READINESS.md), [test instructions](TESTING.md), [security findings](SECURITY.md), [performance evidence](PERFORMANCE.md) and [backup and recovery drill](BACKUP_RECOVERY.md). The current release configuration fails four checks. HTTPS, an unprivileged runtime login, R2 and Resend must be addressed before staging. No deployment or Phase 12 activity.

### Phase 11 file inventory

Grouped paths below describe this phase only. Administration work already present at the start is listed in Phase 10.

- Created `proxy.ts`, `app/[policy]/page.tsx`, `app/{global-error,not-found}.tsx`, `app/{robots,sitemap}.ts`, `components/catalog/structured-data.tsx`, `lib/{form-options,json-body,log,metadata,site}.ts`. Updated `next.config.ts`, `app/{layout,error,page}.tsx`, `app/globals.css` and `app/{(auth)/register,explore,categories,categories/[slug],creators/[username],episodes/[id],podcasts/[slug]}/page.tsx`.
- Updated `app/api/{auth/[...all],analytics/events,community,admin,studio/analytics/export}/route.ts`, `lib/{auth,db,email,artwork,storage,audio-storage,audio-uploads,episode-media,episode-request,podcast-request,history-request}.ts`, `lib/admin/access.ts`, `lib/analytics/filters.ts` and `lib/validations/{profile,podcast}.ts`.
- Updated `components/account/{auth-form,profile-form}.tsx`, `components/admin/decision.tsx`, `components/catalog/featured.tsx`, `components/community/{comments,controls,playlists}.tsx`, `components/episodes/form.tsx` and `components/studio/{creator-form,podcast-form,analytics-dates}.tsx`. Moved `public/art/{2,3}.webp` to `tests/fixtures`. Removed unused numbered covers 0, 1 and 4 through 8 from public/art. Kept the river image.
- Created `database/runtime-grants.sql`, `scripts/{check-env.ts,test-isolated.ps1}`, `tests/database.ts`, `tests/{lab,recovery,runtime-role,services,upgrade}.mjs`, `tests/unit/{isolation,json-body,security}.test.ts` and `tests/e2e/readiness.spec.ts`. Updated `.env.example`, `package.json`, `playwright.config.ts`, `tests/integration/migrations.test.ts`, `tests/e2e/{accounts.spec.ts,memory-storage.mjs}` and `tests/e2e/{admin,community,episode,player,studio}-journey.ts`.
- Created the five linked reports above. Updated `AGENTS.md`, `SKILLS.md`, `DESIGN_SYSTEM.md`, `README.md` and `docs/{ARCHITECTURE,DATABASE,PROGRESS,ROADMAP}.md`.

### Checks and operational impact

Clean install, lint, strict types, production build, local startup, 45 unit tests, one integrated PostgreSQL scenario and 13 Edge tests passed. Chromium, Firefox and WebKit passed 273 layout and console checks across 13 routes and seven widths. Lighthouse scored 98–100 for performance and 100 for accessibility in six local samples. API p95 was 13.77 ms for database health and 10.54 ms for suggestions. No npm advisories. The isolated restore matched 35 tables and all 16 episode ownership chains. No new dependency, feature migration or write to the existing database. The restricted role and upgrade were tested only in disposable clusters. No external delivery, live provider, production traffic or physical-device results are claimed. Two external connectivity checks skipped for missing credentials. See the report for commands, exit codes and open requirements.

## Phase 10 — Administration and content moderation

December 15, 2026. Added the administrator dashboard and protected directories for Users, Creators, Podcasts, Episodes, Categories, Comments and Reports. Details provide record links and confirmed actions. Category creation and editing, private report assignment and notes, Moderation, Featured Content, platform Analytics, Audit Logs and System Settings share a dedicated layout. The dashboard uses real database counts. No new dependencies, environment configuration or infrastructure were introduced.

### Files and components

- Added `database/migrations/0010_administration.sql`, `scripts/admin-bootstrap.ts` and `lib/admin/{access,analytics,bootstrap,mutations,records,schema}.ts`. Added the bootstrap script to `package.json`. Updated `lib/{auth,session}.ts`.
- Added `app/admin/{layout,loading,[...section]/page}.tsx`, `app/admin/admin.css` and `app/api/admin/{route,analytics/export/route,media/[kind]/[id]/route}.ts`. Updated `app/admin/page.tsx`, `app/layout.tsx`, `app/api/artwork/[id]/route.ts`, `app/api/studio/analytics/export/route.ts`, `app/become-creator/page.tsx` and `app/studio/{actions.ts,layout.tsx}`.
- Added `components/admin/{shell,overview,records,decision}.tsx` with AdminShell, Overview, Recent, Directory, Search, Pager, Portrait, Status, Summary, Detail, ReportDetails, Category, Feature, Enforcement and Decision. Added Surface in `components/layout/surface.tsx`. Updated layout/navigation, community/comments, community/notifications, episodes/form, episodes/list and studio/shows under components.
- Updated `lib/{catalog,discovery,search,episodes,episode-management,episode-media,episode-request,manage,podcast-request}.ts`, `lib/analytics/{csv,report}.ts` and `lib/community/{access,comments,library,notifications,service}.ts`. The public catalog checks publication, moderation, validation and parent eligibility. Studio shows restrictions separately.
- Added `tests/unit/admin.test.ts`, `tests/integration/admin.ts` and `tests/e2e/admin-journey.ts`. Updated integration/analytics, integration/history, e2e/accounts.spec and e2e/episode-journey. Updated AGENTS, DESIGN_SYSTEM, README, ARCHITECTURE, DATABASE, PROGRESS and ROADMAP. Added [Administration](ADMINISTRATION.md).

### Data and security verification

- Documented the [schema and ERD](DATABASE.md#administration). Ran `npm run db:migrate` twice against local PostgreSQL. The first applied 0010 and the second confirmed the database was current. A read-only check found ten migrations and zero episodes. No real account was promoted or suspended. No destructive maintenance was performed on the application database.
- Tested the actual `npm run admin:bootstrap -- bootstrap@example.test --confirm` command on a separate fresh PostgreSQL 18 cluster with a synthetic verified account. One promotion and exactly one audit row succeeded. A repeated command was refused.
- Ran `npm run test:db -- --reporter=verbose` against disposable PostgreSQL 18. Checked fresh and concurrent migrations, role escalation, stale sessions, self and last-admin protection, revocation on demotion and suspension, creator restrictions, catalog and playback exclusion, preservation of draft state, comment reply visibility, creator restoration denial, Mon category uniqueness, settings, editorial order, duplicate warnings, simultaneous claims, target mismatch, private notes, closure, notices and immutable audit history.
- Compared six qualified plays, five distinct listeners, one previous-period play and the chart sum to known session data. With `MEASURE_ADMIN=1`, 55,000 temporary session facts in a rolled-back transaction and one warm-up, the 30-day platform statement took 216, 292 and 237 ms in EXPLAIN ANALYZE. A repeat during the final suite took 508, 388 and 277 ms. Measurements exclude the browser and network.

### Verification and follow-up

- `npm run lint`, `npm run typecheck`, `npm test` (38 tests) and `npm run build` passed. The production build includes dynamic administration pages and private mutation, media and export handlers.
- One browser rerun exposed a race editing Mon text before hydration in Studio. The episode form now waits for hydration before accepting input. Playwright checks the exact replacement text before upload and the stored value afterwards.
- The final `npm run test:e2e` run passed all 11 tests in Edge against the production build in 2.1 minutes. Verified guest, listener and creator denials on admin pages and APIs, suspended login refusal, admin access, invalid origins and actor fields, private audio redirect with public denial, date validation, CSV privacy, report assignment and dismissal, and creation and archival of a Mon category. Checked all directories, the absence of the listener player, and dashboard, report, user and analytics layouts at 375, 768, 1024 and 1440px. Inspected both phone and desktop dashboard screenshots with test data. The account journey also passed signup, Studio, upload, playback, community, analytics, password recovery and sign-out. `git diff --check` passed.
- See [manual verification and limits](ADMINISTRATION.md#verification). Tests use local mail and S3 substitutes, real MP3 validation and desktop browser emulation. No live R2, outbound email or physical-device checks. Existing playback grants can last five minutes. Sign-in history before migration is partial. Retention policy and operator access need review before public use. Phase 11 remains unstarted.

## Phase 9 — Creator Studio analytics

December 15, 2026. Studio shows private listening and follower metrics, a filtered dashboard, podcast and episode drill-downs, previous-period comparisons when enough history exists, charts, sortable episode results and CSV downloads. Playback samples are independent of resume data. Public discovery uses seven days of qualified activity and preserves the existing recent-release fallback.

### Files and dependencies

- Added `database/migrations/0009_creator_analytics.sql`, `scripts/analytics-cleanup.ts`, `lib/analytics/{playback,events,filters,report,csv}.ts`, `app/api/analytics/events/route.ts` and `app/api/studio/analytics/export/route.ts`. Updated `lib/discovery.ts`.
- Added `components/player/analytics.ts`. Updated `components/player/{controller,history}.ts` and `components/player/{player,provider}.tsx`. PlaybackAnalytics handles samples, GuestConsent handles opt-in and history fetches have an eight-second timeout. The player provider uses a stable initial snapshot during hydration.
- Added the Analytics, Summary, Episodes, EpisodeLinks, Pager, Chart and DateFields components in `components/studio/{analytics,analytics-charts,analytics-dates}.tsx`. Added `app/studio/analytics/page.tsx` and the `podcasts/[id]` and `episodes/[id]` pages there. Updated `app/studio/{layout,page}.tsx` and `app/globals.css`. Reports inherit the Studio loading skeleton.
- Added `tests/unit/analytics.test.ts`, `tests/integration/analytics.ts` and `tests/e2e/analytics-journey.ts`. Updated `tests/integration/{history,discovery,community}.ts` and `tests/e2e/{accounts.spec,episode-journey,player-journey,community-journey}.ts`. Updated AGENTS, README, DESIGN_SYSTEM, ARCHITECTURE, DATABASE, PROGRESS, ROADMAP and `.env.example`.
- No chart library was installed previously. Checked the [Recharts installation guidance](https://github.com/recharts/recharts#installation) and installed `recharts@3.11.3` and the React-matched `react-is@19.3.1` with `npm install recharts react-is@19.3.1`. Updated package.json and package-lock.json. npm reported no vulnerabilities.

### Database effects and measurements

- Documented the [schema and ERD](DATABASE.md#creator-analytics) before adding migration 0009. Two local `npm run db:migrate` runs applied the three new tables and transactional follower trigger once. The local database had nine migrations and zero episodes, listening sessions, samples and follower events. No historical data was fabricated. `npm run analytics:cleanup` previewed zero eligible rows. No destructive cleanup was run.
- Disposable PostgreSQL 18 tests applied migrations concurrently, checked the ledger and ran the existing integration workflow. The deterministic report included six qualified sessions across five listeners, 250 active seconds including an unqualified five-second session, 245 qualified seconds, one completion and one prior-period play. Verified an average of 245/6 seconds, 250/3600 hours, 1/6 completion and 1/6 final-segment retention. Checked idempotent writes, sequence gaps, implausible time and positions, other owners, follow transitions, seven-day visibility and exact CSV totals.
- Set `MEASURE_ANALYTICS=1` for `npm run test:db -- --reporter=verbose`. Inserted 55,000 temporary session facts over 11 episodes in a rolled-back transaction and ran ANALYZE. With one warm-up and three timed EXPLAIN ANALYZE executions, the 30-day overview took 265–273 ms, the episode query 29–31 ms and trending 38–39 ms. Replacing composite distinct keys with disjoint account and guest prefixes reduced overview time from roughly 390 ms. These local measurements exclude rendering and network time. No daily summary table was introduced.

### Verification

- Passed `npm run lint` (zero warnings), `npm run typecheck`, `npm test` (35 tests in nine files), `npm run build` (Next.js 16.5.1 with 33 generated entries), `npm run test:db` (one combined PostgreSQL integration scenario), `npm run test:e2e` (11 Edge tests) and `git diff --check`.
- The account journey used an actual MP3 and the global audio element. At 2×, a short episode with a stored duration of ten seconds recorded approximately five seconds of listening, one qualified play and one completion. Checked the long-episode heartbeat, seeking, reloads, queue, private history, discovery, authentication, community and creator workflows. A trace showed that a browser assertion matched a hidden queued title while the player was skipping a newly unpublished episode. The test then paused and cleared the queue prematurely. The regression check now waits for the visible now-playing title and active media, then verifies the restored track on the playlist page.
- Verified aggregate CSV and private response headers, denied guest and listener exports, rejection of other creators' resources, guest consent defaults, Global Privacy Control, hashed guest ownership and uninterrupted audio during simulated reporting failures. Checked line and bar charts, date and podcast selection, small-sample suppression, a five-listener retention chart and keyboard access to values. Tested widths of 375, 768, 1024 and 1440 CSS pixels, including dark mode at 768. Browser data stayed in temporary clusters with loopback mail and in-memory storage.

### Reproduction and limits

Follow [Try creator analytics](../README.md#try-creator-analytics) for manual checks. The [architecture](ARCHITECTURE.md#creator-analytics) describes UTC grouping, thresholds, rate limits, permission checks, exports and retention. Browser events are estimates. Guest reporting requires opt-in. Browser changes can split one person into several listeners. Network failures and rounded episode durations can affect measurements. Five distinct qualified listeners are required for retention. CSV downloads are capped at 5,000 rows per resource type. Detailed event retention is 30 days and session facts and follow changes are kept for 24 months with manual maintenance. Live R2, live Resend and physical phones remain outside local test coverage. Phase 10 has not started.

## Phase 8 — Community features

December 14, 2026. Listeners can follow shows, find new releases, like and save episodes, discuss them in Mon or other languages, organise private playlists and report content. Creators see engagement totals and recent comments and can filter, reply, hide and restore on their own shows. The header and inbox show actual PostgreSQL notifications. The existing history, resume and audio services remain in use.

### Files and database effects

- Added `database/migrations/0008_community.sql` after documenting relationships. It adds follows, likes, bookmarks, playlists and entries, comments, moderation records, reports, notifications and rate limits. The first-publication timestamp and trigger keep release alerts independent of episode edits. Two local `npm run db:migrate` runs applied 0008 once and then confirmed the database was current. Read-only checks found eight migration records and no sample catalog or community data in the local UTF8 database. No destructive migration, new package or external service was needed.
- Added `lib/community/{access,comments,library,notifications,options,playlists,schema,service}.ts` and `app/api/community/route.ts`. Updated `lib/{catalog,episodes,history-request}.ts` and `.env.example`. The [community API](ARCHITECTURE.md#community) and [schema and ERD](DATABASE.md#community) cover visibility, permissions, limits and deduplication.
- Added `components/community/{provider,controls,comments,discussion,notifications,playlists}.tsx` for shared status, engagement controls, reporting, comment forms and threads, the bell and inbox, playlist picker, editor and ordering controls. Updated `components/{catalog/cards,episodes/list,layout/navigation,studio/shows,player/buttons,player/player}.tsx` and `components/player/controller.ts`.
- Added `app/library/loading.tsx`, `app/notifications/{page,loading}.tsx` and `app/studio/comments/page.tsx`. Updated `app/{layout,page,studio/layout,studio/page}.tsx`, `app/globals.css` and pages under `app/creators/[username]`, `app/episodes/[id]`, `app/podcasts/[slug]` and `app/library/[[...section]]`. The library route covers Following, Liked, Saved, History and Playlists, including create, detail and edit views. Shared cards bring community controls to discovery and search.
- Added `tests/unit/community.test.ts`, `tests/integration/community.ts` and `tests/e2e/community-journey.ts`. Extended `tests/integration/history.ts` and `tests/e2e/{accounts.spec,episode-journey}.ts`. Updated AGENTS, README, DESIGN_SYSTEM, ARCHITECTURE, DATABASE, PROGRESS and ROADMAP.

### Verification and scope

- Passed `npm run lint` with zero warnings, `npm run typecheck`, `npm test` (28 tests across eight files), `npm run build` (Next.js 16.5.1), `npm run test:db` (one combined integration scenario) and `npm run test:e2e` (11 of 11 in Edge). The final browser run also moved two playlist entries in both directions, skipped an already queued track, played the ordered playlist and checked the saved state in the expanded player.
- PostgreSQL checks use disposable clusters. They cover concurrent follows, likes and saves, counts, publication checks, thread integrity, deletion with surviving replies, ownership and role checks, private playlist ordering, active report uniqueness and rate limits. Notification tests include 102 followers, concurrent catch-up, republishing, self-interactions, moderation, read counts, dismissal and recipient isolation.
- An earlier browser run exposed a queue restoration race after reload. Queue additions now wait for restoration. Browser coverage includes account and Studio workflows, discovery, search, listening history, playback, Mon comments, inert script text, origin and session checks, reporting, library changes and inbox actions. Episode discussion overflow checks use 375, 768, 1024 and 1440 CSS pixels.
- [Manual verification](../README.md#try-community-features) uses separate listener and creator accounts. Tests use local mail and object storage substitutes, real audio bytes and Edge on Windows. Live R2, live Resend and physical mobile devices remain unverified. Private playlists hold up to 50 entries to match the playback queue. The first 100 eligible followers receive release notifications at publication. Other recipients collect up to 100 missing releases per inbox check. Visible tabs check every 60 seconds by default. Reports await future administrator review and have no automatic takedown effect. Phase 9 has not started.

## Phase 7 — Discovery, search and categories

December 14, 2026. Added public PostgreSQL search and suggestions for podcasts, episodes, creators and active categories. Home now uses editorial selections, private recommendations and seven-day activity. Explore and category details share filters, separate podcast and episode pagination, sort options and the existing player. The category listing includes descriptions and public counts. Creator previews include the latest published title. There is no public fixture catalog.

### Files and database effects

- Added `database/migrations/0007_discovery.sql`, `lib/{search,search-options,search-limit,discovery}.ts`, `lib/validations/search.ts`, `app/api/search/suggestions/route.ts` and `components/catalog/browse.tsx`. Updated `lib/catalog.ts`, `lib/episodes.ts` and `.env.example`.
- Updated the pages for `/`, `/search`, `/explore`, `/categories` and `/categories/[slug]`, plus `app/globals.css`, `components/catalog/{cards,featured,search-input}.tsx` and `components/layout/navigation.tsx`. Added Browse, Result, CategoryCard, CreatorCard and RecentSearches. The existing creator profile uses the updated public service.
- Added `tests/unit/search.test.ts` and `tests/integration/discovery.ts`. Extended `tests/integration/history.ts` and `tests/e2e/{discovery.spec,episode-journey,player-journey}.ts`. Updated README, DESIGN_SYSTEM, ARCHITECTURE, DATABASE, PROGRESS and ROADMAP. Existing AGENTS instructions still apply.
- No dependency changes. Two local `npm run db:migrate` runs applied 0007 once. Confirmed UTF8, seven migration records, twelve described active categories and zero podcasts, episodes or history rows in monecho. All sample publication, editorial and listening data stayed in temporary clusters. No production services were contacted for tests.

### Performance measurements

PostgreSQL 18 on loopback, UTF-8 with C locale, using EXPLAIN ANALYZE. A controlled 20,000-title sample included 40 titles containing `ဘာသာမန်`. ILIKE took 30.211 ms. With a pg_trgm GIN index the planner still scanned the table in 29.028 ms. show_trgm produced zero entries for that term and its self-similarity was zero. The mixed `မန် café` query used that index in 0.784 ms. Literal strpos took 4.679 ms for the Mon term and native adjacent-pair GIN with substring verification took 0.851 ms. The application requires no extension. The working database uses a Windows English collation. Token classification and ordering can vary by locale.

The opt-in integration measurement adds 1,000 shows, 10,000 episodes, 2,000 associations and 2,000 recent positions to the test scenario inside a rolled-back transaction. These are SQL execution times after ANALYZE and one warm-up, excluding planning, subsequent card queries, network and rendering. These samples are local observations.

| Query | Three runs in ms | Median in ms |
| --- | --- | --- |
| Ranked All for လိက်မန် | 36.143, 33.681, 25.512 | 33.681 |
| Suggestions for လိက်မန် | 12.617, 11.541, 15.432 | 12.617 |
| Broad All for မန် | 67.181, 47.489, 70.632 | 67.181 |
| Seven-day activity | 59.079, 55.119, 53.687 | 55.119 |

Both suggestion indexes appeared in the plan. Broad ranked terms still scan normalized text and count matching IDs. The history sample was almost entirely recent, favoring a scan. Recheck these choices as the data distribution changes. See [search and indexing notes](DATABASE.md#search-normalization-and-indexes) and [manual checks and measurement commands](../README.md#try-search-and-discovery).

### Verification and limitations

- Passed `npm run lint`, `npm run typecheck`, `npm test` (27 tests), `npm run build` (27 generated entries), `npm run test:db` (one integration scenario), `npm run test:e2e` (11 Edge tests) and `git diff --check`. The database suite ran concurrent migrations and checked repeat execution. The production browser run used loopback mail and storage with FFprobe and actual MP3 playback.
- Tested `ဘာသာမန် Café` against decomposed input with repeated spaces, `လိက်မန် Radio`, the description fragment `သၞာၚ်`, creator names, usernames and category matches. Read-only checks on the actual Windows database also confirmed mixed-language NFC equivalence, pair containment and substring matching. Covered literal wildcard characters, malformed terms, injection-shaped text, ranking, order, page boundaries and duplicate prevention.
- Verified two-account isolation, activity eligibility and expiry, inactive categories, unpublished parents, featured selections and automatic feature removal. Existing guest guards, ownership checks, verified registration, password recovery, Studio publishing, media validation, Continue Listening and queue tests passed. Playback started from Search, continued through episode detail and Explore and retained one audio element.
- Verified 375, 768, 1024 and 1440 px layouts, light and dark themes, Mon font rendering, keyboard and touch selection, stale response handling, filter persistence, local history repeat and removal. Fixed duplicate input rendering after navigation by using distinct React keys for the search controls and filters. The same form submits the typed term and active filters together.
- Real R2 and Resend credentials were unavailable. Physical mobile devices remain untested. Limits are process-wide and local search terms are shared within the browser profile. The empty working catalog needs actual published material before showing content and activity sections. No Phase 8 work was started.

## Phase 6 — Audio streaming and global player

December 13, 2026. Implemented one persistent listener audio element, cross-page playback, a local queue, 0.5×–2× speeds, seeking, mute, volume, sleep timer, Media Session, Continue Listening, private history and resume. The queue and preferences restore without autoplay. Studio previews remain separate and pause listener playback. The public route requires both the podcast and episode to be published with ready audio.

### Files and data

- Added `database/migrations/0006_listening_history.sql` after documenting relationships. Added `lib/listening.ts`, `lib/history.ts`, `lib/history-request.ts`, the collection and episode routes under `app/api/listening-history` and `app/api/episodes/lookup/route.ts`. Updated `lib/catalog.ts`, `lib/episodes.ts`, `lib/episode-media.ts` and the episode playback route.
- New files in `components/player` are `provider.tsx`, `controller.ts`, `history.ts`, `history-list.tsx`, `buttons.tsx` and `media-session.ts`. Updated `player.tsx`, the root layout, global CSS, home, library, podcast and episode pages. Updated catalog cards, featured podcasts, episode lists and Studio previews. Explore, search, creator and category lists inherit the shared controls.
- Added `tests/e2e/player-journey.ts`, `tests/integration/history.ts` and `tests/unit/listening.test.ts`. Updated the discovery, episode journey and episode integration tests. Updated AGENTS, DESIGN_SYSTEM, README and the architecture, database, progress and roadmap documents.
- No new dependencies or credentials. Ran `npm run db:migrate` twice on monecho. The first applied migration 0006 and the second had no pending work. Read-only checks confirmed six migrations and zero rows in both listening_history and listening_state. The test data stayed in temporary PostgreSQL 18 clusters.

### Verification

- Passed `npm run lint`, `npm run typecheck`, `npm test` (24 unit tests), `npm run build` (26 generated entries), `npm run test:db` (one integration scenario) and `npm run test:e2e` (nine Edge tests). Existing authentication, creator management, episode validation and artwork checks passed.
- Browser playback used real, silent MP3 frames, FFprobe and the loopback object store. Verified HTTP 206 with exact range bytes, the same audio node across client navigation, synchronized play and pause controls, seeking, skip buttons, preference restoration, a local queue, skipped unpublished items and automatic advance. Verified end-of-episode sleep and a five-minute deadline using an accelerated browser clock. The browser advanced the audio itself.
- Confirmed the active save interval, continued playback during a forced HTTP 503, manual sync retry, signed-in resume from a second isolated browser context sharing the verified session, guest resume after reload, clear and removal. SQL tests covered pagination, two separate accounts, stale writes, duration bounds and hidden parents. Completion at 95 percent or natural end is a resume rule only.
- Checked 375, 768, 1024 and 1440 px layouts. Edge touch emulation at 375 px exercised the mini and expanded controls with Media Session absent. Desktop Edge exposed the expected Media Session title and the registered pause action worked. Tested a first-request 403, bounded network retries and manual playback recovery. A real five-minute R2 signature expiry was not exercised.

### Limitations and reproduction

Use the [global player walkthrough](../README.md#try-the-global-player). Cloudflare R2 and Resend credentials were unavailable. Direct storage requests were tested on a local HTTP server and mail was captured locally. Real R2, device lock screens, hardware media buttons, iOS, Android and background suspension still need physical or external checks. A previously granted playback URL can remain valid for five minutes. Final progress writes are best effort. Guest history and queue IDs are local to the browser. Phase 7 awaits explicit instruction.

## Phase 5 — Episode management and audio uploads

December 13, 2026. Added server-authorized episode drafts, editing, validation, publication, archive and restore for each creator's own podcasts. Studio includes real counts, drafts needing validation, recently updated items, search, filters, date sorting and pagination. Public lists use published episodes with ready audio and a published parent. Native page-local previews leave the persistent player, queues and history for Phase 6.

### Files and database effects

- Added `database/migrations/0005_episodes.sql` with episodes, audio_uploads, constraints and indexes. The ERD and ownership relationship were documented before migration. Two local `npm run db:migrate` runs applied 0005 once and confirmed an up-to-date ledger. Read-only checks found five migrations, 12 categories, zero episodes and zero upload attempts in monecho. Test data stayed on disposable PostgreSQL 18 clusters.
- Added pages under `app/studio/episodes` and `app/studio/podcasts/[id]/episodes` for all episodes, per-podcast lists, creation, owner preview and editing. Updated the Studio dashboard, layout, podcast shortcuts, homepage, Explore, search, podcast and public episode routes. Adjusted `app/globals.css`, catalog pagination, search input and navigation.
- Added `components/episodes/{actions,form,list,manage,preview}.tsx` for EpisodeActions, EpisodeForm, EpisodeList, EpisodeInfo, StudioEpisodes, ManageEpisodes and AudioPreview. The form supports Mon text, optional artwork, file information, browser transfer progress, cancellation and unsaved-change warnings.
- Added `app/api/episodes` handlers for create, edit, publication and upload actions, artwork and playback. Added `lib/{episodes,episode-management,episode-media,episode-request,audio-probe,audio-storage,audio-uploads,input-error,media-cleanup}.ts` and `scripts/cleanup.ts`. Updated shared storage, artwork, multipart parsing and podcast validation. Updated package manifests, .gitignore, .env.example, AGENTS, DESIGN_SYSTEM, README, ARCHITECTURE, DATABASE, ROADMAP and PROGRESS.
- Tests added in `tests/mp3.ts`, `tests/unit/audio.test.ts`, `tests/integration/episodes.ts` and `tests/e2e/episode-journey.ts`. Updated the integration podcast helper, Studio journey and Playwright-only loopback storage server.

### Runtime and verification

- Passed `npm run lint`, `npm run typecheck`, `npm test` (22 tests), `npm run build` (24 generated entries), `npm run test:db` (one integration scenario) and `npm run test:e2e` (nine Edge tests). The browser cancelled a transfer, retried it and verified the saved episode. A repeated create-only PUT returned HTTP 412. The range check returned HTTP 206, audio/mpeg and exactly bytes 208–415. The native player advanced beyond a seek to six seconds.
- Installed `@aws-sdk/s3-request-presigner@3.1189.0` to match the existing SDK. Verified the Windows archive checksum against WinGet and extracted only FFprobe 9.0.2 to ignored `.tools/ffprobe.exe`. No transcoding or extra infrastructure. `npm audit` reported zero known vulnerabilities.
- A silent 83,200-byte MP3 fixture decoded to 400 frames, 44.1 kHz, mono, 64 kbps and ten seconds rounded. Invalid media, size mismatches, unavailable FFprobe, forged readiness, expired attempts, foreign ownership and invalid status changes are rejected. Artwork falls back to the podcast cover. Only an unpublished episode can replace audio. Failed replacements retain the previous verified audio.
- Browser checks run against the production build with real PostgreSQL, local mail capture and an in-memory HTTP object store. They exercise direct browser uploads, replay protection, replacement, guest visibility, owner preview, public playback, byte ranges, seeking, filtering, counts and parent visibility. Layout checks cover 375, 768, 1024 and 1440 px.

### Configuration and handoff

See [audio setup and manual verification](../README.md#audio-setup). The private bucket uses incoming, audio and covers prefixes. Signed uploads last ten minutes. Playback redirects last five minutes, and copies already downloaded can persist. New requests recheck access. Run `npm run media:cleanup` periodically. The working environment lacks R2 credentials, so the command stopped at its configuration check without changing storage. Live R2 operations, CORS and external inbox delivery remain unverified. No local secrets were changed. Phase 6 requires explicit instruction.

## Phase 4 — Podcast management

December 12, 2026. Implemented creator enrollment and profile editing on existing verified accounts. Added Creator Studio and connected public discovery to PostgreSQL. The studio reports actual show counts and allows search, status filters, update sorting and pagination. Published shows display an empty episode section. No episode, streaming, community or analytics work has started.

### Pages and files

- Added `app/become-creator/page.tsx`, Studio layout, loading state, actions and pages under `app/studio/profile` and `app/studio/podcasts` for listing, creating, managing and editing. Updated `app/studio/page.tsx`, the listener profile, shared layout, navigation, library copy, player preview and `app/globals.css`.
- Replaced sample data in the home, Explore, category index and detail, podcast, creator and search pages. The episode route returns not found until real episodes exist. Scoped loading boundaries to Studio, Explore and search so unavailable public podcasts return HTTP 404.
- Created CreatorForm, PodcastForm, StudioShows and StatusActions in `components/studio`. Updated catalog cards, featured shows, search controls and pagination in `components/catalog`. Cards use permission-checked cover URLs. Creator images use optional public HTTPS URLs with initials as fallback.
- Added `app/api/podcasts/route.ts`, `app/api/podcasts/[id]/route.ts`, `app/api/artwork/[id]/route.ts`, `lib/validations/podcast.ts`, `lib/manage.ts`, `lib/podcast-request.ts`, `lib/artwork.ts` and `lib/storage.ts`. Updated `lib/catalog.ts` and `lib/db.ts` for bounded reads and transactions.
- Added `database/migrations/0004_podcast_management.sql`. Updated `.env.example`, `next.config.ts`, `package.json`, lockfile, `playwright.config.ts`, README, AGENTS, DESIGN_SYSTEM and the architecture, database, roadmap and progress documents.
- Added artwork unit tests, `tests/integration/podcasts.ts`, `tests/e2e/studio-journey.ts` and the Playwright-only `tests/e2e/memory-storage.mjs`. Extended the migration, account and discovery suites.

### Database and security

Ran `npm run db:migrate` twice against the local monecho database. The first run added creators, podcasts, categories, podcast_categories and artwork_cleanup. The second had no pending migrations. Read-only checks through PostgreSQL confirmed four migration records, twelve active categories with distinct slugs, successful pool connectivity and zero test creators or shows in the working database. The existing account and profile tables were preserved.

Session-derived ownership applies to reads and edits, including administrators. Creator registration and promotion are atomic. Only an existing listener role changes to creator. Publication requires a description, an active category and a validated cover. Archive and unpublish require confirmation. Restore returns to draft. The cover route checks visibility on every request. A failed replacement preserves the prior database reference. Failed object deletes retry on later cover uploads.

### Verification

- Installed `@aws-sdk/client-s3` 3.1189.0 and made Sharp 0.35.6 a direct dependency for server-side image decoding. `npm audit` reported zero known vulnerabilities.
- `npm run lint`, `npm run typecheck`, `npm test` (21 unit tests), `npm run test:db` (one integration scenario), `npm run build` and `npm run test:e2e` (nine Edge tests) all passed. The integration and browser runs used a disposable local PostgreSQL 18 cluster.
- Covered concurrent migrations, duplicate accounts and usernames, rollback, inactive categories, pagination, isolated upload limits, Mon text, draft creation, category changes, invalid image bytes, cover replacement and cleanup, private reads, cross-owner denial, wrong origin, publish, unpublish, archive, restore, dashboard totals, public listings and account recovery. Checked discovery, creation, dashboard, management list and published detail widths at 375, 768, 1024 and 1440 px. Theme, keyboard and Mon font checks use the production build.

### Environment and handoff

Follow [README setup and manual verification](../README.md#try-the-catalog-and-creator-studio). Live Cloudflare R2 and Resend credentials were unavailable. Tests used an in-memory S3 transport and local mail capture. Real bucket operations and inbox delivery remain unverified. A private bucket is required for new covers. Keep `R2_PUBLIC_URL` empty. No changes were made to local secrets. Phase 5 awaits explicit instruction.

## Phase 3 — Design system and UI layout

December 12, 2026. Completed the listener interface with a development catalog, responsive navigation, three theme preferences and a persistent player preview. The shared layout renders per request. It uses the existing verified session and keeps protected routes guarded on the server.

### Deliverables and files

| Area | Implementation |
| --- | --- |
| Layout | Updated `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `components/account/shell.tsx` and `lib/session.ts`. Added `components/layout/navigation.tsx`, `app/loading.tsx`, `app/error.tsx` and `app/icon.png`. |
| Catalog | Added `lib/catalog.ts` and cards, featured carousel, search input and share action in `components/catalog/`. Added pages under `app/explore`, `app/search`, `app/categories`, `app/podcasts`, `app/episodes`, `app/creators` and `app/library`. One guarded optional catch-all covers the library root, following, history and saved episodes. |
| Player | Added `components/player/player.tsx`. React Context shares the selected preview. Native dialog controls provide expansion and queue information. |
| Assets and dependencies | Added ten locally optimized WebP assets in `public/art/` and licensed DM Sans and Noto Sans Myanmar subsets in `public/fonts/`. Added lucide-react 1.91.0 to package.json and package-lock.json. |
| Tests and guidance | Extended `tests/e2e/accounts.spec.ts`, added `tests/e2e/discovery.spec.ts` and updated DESIGN_SYSTEM.md, README.md, docs/ARCHITECTURE.md and this progress log. |

### Verification

- Confirmed the local monecho connection, guest session and HTTP health. The existing account journey passed before implementation. The application schema stayed at migration 0003. Integration and account tests used a disposable PostgreSQL 18 cluster and loopback email receiver.
- Ran `npm install lucide-react`, `npm ls lucide-react --depth=0`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:db`, `npm run test:e2e` and `git diff --check`. The build, lint and type checks passed. All 16 unit tests, one SQL integration test and nine Playwright tests passed.
- Checked 375, 768, 1024 and 1440 px in headless Edge. Confirmed responsive navigation, no horizontal overflow in the discovery journeys, dock positioning, player selection across client navigation, carousel, sorting, category filtering, recent searches, light/dark/system themes, keyboard disclosure and Escape behavior. Chromium's rendered-font inspection confirmed Noto Sans Myanmar glyphs for real Mon text. Reviewed screenshots and corrected a wrapped sidebar label and missing site icon. Final discovery runs reported zero unexpected page or console errors.
- Additional browser checks covered category-to-creator navigation, empty search results, registration controls, theme menus and bottom form clearance at all four widths. Verified guest redirects, signed-in menus and library access alongside the existing registration, recovery, profile, role and logout journey. Accessibility checks covered keyboard and browser behavior. Screen-reader and physical-device testing remain unverified.

### Scope and handoff

Use the README listener walkthrough to reproduce the checks. Sample categories, dates, durations, creators, ordering and art are development fixtures. Real listening history is unavailable, so Continue Listening stays hidden. Streaming, queue operations, community actions, notification delivery and database search await their respective phases. Live account mail still requires Resend credentials. Phase 4 requires explicit instruction.

## Phase 2 — Authentication and user profiles

December 11, 2026. All ten requested routes are implemented. The configured local monecho development database is reachable, migrated and healthy over HTTP. Live email delivery awaits a Resend sending key and verified sender.

### Implementation and database

Better Auth 1.7.30 handles passwords, verification, recovery and database-backed sessions. Resend 6.43.2 sends the account messages. Zod 4.6.7 validates configuration and profile fields. The server enforces the verified session, role and profile ownership. The app accepts user, creator and admin roles and treats anonymous visitors as guests. Registration always creates a standard user. Admins also have access to the minimal studio page.

Generated the Better Auth SQL with its installed PostgreSQL migration API and reviewed the output. Applied `0002_better_auth.sql` and `0003_profiles.sql` to the development database. A repeat run reported up to date. Adapter inspection found zero missing tables, columns or indexes and zero schema problems. The HTTP health probe returned 200. A probe of an email-producing endpoint with missing credentials returned 503.

### Files

| Change | Paths |
| --- | --- |
| Created account pages | `app/(auth)/{login,register,verify-email,forgot-password,reset-password}/page.tsx`, `app/profile/page.tsx`, `app/profile/edit/page.tsx`, `app/settings/page.tsx`, `app/studio/page.tsx`, `app/admin/page.tsx` |
| Created account logic | `app/api/auth/[...all]/route.ts`, `app/profile/edit/actions.ts`, `lib/auth.ts`, `lib/session.ts`, `lib/email.ts`, `lib/profiles.ts`, `lib/validations/profile.ts` |
| Created UI components | `components/account/auth-form.tsx`, `profile-form.tsx` and `shell.tsx` in the same folder, `components/ui/button.tsx`, `components/ui/field.tsx` |
| Created migrations and tests | `database/migrations/0002_better_auth.sql`, `database/migrations/0003_profiles.sql`, `tests/unit/profile.test.ts`, `tests/e2e/accounts.spec.ts` |
| Modified application and configuration | `app/page.tsx`, `app/globals.css`, `next.config.ts`, `package.json`, `package-lock.json`, `.env.example`, git-ignored `.env.local`, `playwright.config.ts`, `tests/e2e/foundation.spec.ts` |
| Modified guidance | `README.md`, `AGENTS.md`, `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/PROGRESS.md` |

### Verification

| Check | Verified result |
| --- | --- |
| Static checks and build | ESLint, strict TypeScript and the production Next.js build passed. |
| Unit tests | 16 passed, including URL validation, health response contracts, Unicode display names, handles, avatar URLs and field limits. |
| SQL integration | 1 passed on a fresh PostgreSQL 18 cluster. Concurrent migration runs serialized and a third run had nothing pending. |
| Browser suite | 4 passed against the production build in Edge. Covered responsive homepage, health, all guest guards, registration, duplicate email, rejected role input, pre-verification and invalid login rejection, verification callback, persistent login, profile editing, ownership isolation, conflicting username rollback, role-specific access, recovery, single-use reset link, session revocation, logout and HTTP 429 throttling. |
| Email transport | The real Resend SDK delivered the verification and reset payloads to a local test receiver. The browser opened the generated links. No external inbox was used. |
| Dependencies and credentials | npm audit reported zero known vulnerabilities. Git ignores .env.local. The development secret was generated locally and the existing database URL was preserved. |

Commands included `npm install better-auth zod resend`, `npm ls`, `npm run db:migrate`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run build`, `npm run test:e2e`, `npm audit` and `git check-ignore .env.local`. Verification also used Better Auth's compileMigrations, a brief loopback Next.js production server and a disposable PostgreSQL 18 cluster.

### Remaining configuration

Set RESEND_API_KEY and EMAIL_FROM in .env.local, restart the app, and perform the registration and password reset inbox checks described in README.md. Local HTTP cookies are HttpOnly and SameSite=Lax. HTTPS origins enable Secure. Direct local requests share rate-limit counters per path. The existing ESLint 9 compatibility limitation remains. The next planned phase is Design system and layout, pending explicit instruction.

## Phase 1 — Project foundation

December 11, 2026. The workspace began empty. The Next.js application and verification suites are implemented. Connecting the intended development database requires the local role credentials.

## Delivered

- Next.js App Router, strict TypeScript, ESLint flat configuration, Tailwind v4, shadcn/ui aliases, class helper and semantic theme tokens.
- Static branded foundation page, metadata, device light/dark themes and Mon script font fallbacks.
- Lazy pg pool, bounded database readiness query, explicit environment configuration and safe public failure response.
- Numbered SQL migration ledger, checksums, atomic application and concurrent-run serialization.
- Engineering instructions, design system, requirements, roadmap, architectural boundaries, database ERD and local setup.

## Files created

| Area | Files |
| --- | --- |
| App | `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `app/api/health/db/route.ts` |
| Libraries | `lib/db.ts`, `lib/database-url.ts`, `lib/utils.ts` |
| Database | `scripts/migrate.ts`, `database/migrations/0001_schema_migrations.sql` |
| Configuration | `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `components.json`, `playwright.config.ts`, `.gitignore`, `.env.example`, ignored `.env.local` |
| Tests | `tests/unit/database-url.test.ts`, `tests/unit/health.test.ts`, `tests/integration/migrations.test.ts`, `tests/e2e/foundation.spec.ts` |
| Documentation | `README.md`, `AGENTS.md`, `SKILLS.md`, `DESIGN_SYSTEM.md`, `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/ROADMAP.md`, `docs/PROGRESS.md` |

There were no pre-existing project files to modify. Next.js generates the ignored next-env.d.ts and build outputs.

## Verification record

| Check | Result |
| --- | --- |
| Install and compatibility | Installed with Node 24.14.0 and npm 11.12.1. package-lock.json records resolved versions. |
| ESLint and TypeScript | Passed. |
| Unit tests | Eight passed, covering URL validation and available/unavailable route responses. |
| Database integration | One passed using a temporary PostgreSQL 18 cluster with password authentication. Two concurrent runs applied the baseline once, the next run found nothing pending, and the health handler returned 200 after a real query. The temporary cluster was stopped and removed. |
| Production build | Passed. The foundation page prerendered and the database route remained dynamic. The Windows filesystem sandbox blocked a Turbopack junction on the first attempt. The build succeeded with normal filesystem access. |
| Browser tests | Two passed in headless Edge against the production server. Verified 375 px/light and 1280 px/dark layouts, page title, heading and no horizontal overflow. Verified the uncached JSON 503 response over HTTP with DATABASE_URL empty. |
| Dependency audit | npm reported zero known vulnerabilities at verification time. ESLint 9 is past upstream support. Installed React/import lint plugins declare support through ESLint 9. Revisit when the Next.js lint stack supports a newer major. |
| Local development database | PostgreSQL 18 accepted connections on 127.0.0.1:5432. Password authentication requires credentials. Development database existence, schema and authenticated health are unverified. No migrations were applied to this server. |
| Secret exclusion | Git ignores .env.local. The example contains an empty value and a commented URL template. |

## Commands and handoff

Used Node/npm/Git version checks, pg_isready, noninteractive psql, git init, npm install, npm ls, npm run lint, npm run typecheck, npm test, npm run db:migrate, npm run test:db, npm run build, npm run test:e2e, npm audit and git check-ignore. The isolated SQL test used the installed initdb, pg_ctl and createdb tools. The migration command without credentials returned an actionable configuration error.

Follow README.md to connect the development database and verify the first migration, second run and HTTP 200. The next planned phase is Authentication, pending explicit instruction.
