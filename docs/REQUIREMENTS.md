# Product requirements

MonEcho, The Voice of Mon People, is a responsive audio podcast platform for Mon communities worldwide. Podcast content is in Mon. Preserve language, oral history, literature, education and culture through accessible publishing and playback.

## Phase 1 acceptance

- A fresh npm install works with the declared Node version. The App Router serves a branded page with local assets.
- Strict type checking, ESLint, Tailwind and shadcn/ui configuration work together. Production build and browser checks pass.
- A validated server-side environment variable configures pooled pg access. The database health route returns 200 after a successful query or a sanitized, uncached 503.
- Numbered SQL migrations apply atomically and repeat safely. Document the local setup whenever access to the intended database is unavailable.
- Architecture, design, schema, commands, constraints and phase status are documented. Stop before authentication.

## Planned product

| Audience | Capabilities |
| --- | --- |
| Guests | Explore categories, featured and popular shows, trending and latest episodes. Search shows, episodes and creators with Mon Unicode. Stream published episodes and view creator profiles. |
| Listeners | Register, verify email, log in, recover passwords, manage profiles, follow, like, comment, save, organize playlists, resume history, receive notifications and report content. |
| Creators | Onboard, manage multiple shows, artwork, categories and owned episodes. Upload MP3, save drafts, publish, unpublish, moderate comments and view analytics. |
| Administrators | Manage users, suspension, creators, shows, episodes, archived categories, reports, moderation and featured content. Review platform metrics and audit logs. |

Build public discovery, detail and creator pages, authentication flows, listener library and settings, Creator Studio and administration as their phases arrive. Keep server-side permission and ownership checks at every protected boundary.

The persistent player supports queue navigation, seeking, volume, speed, 30-second forward and 15-second backward jumps, mini and expanded modes, resume and Media Session controls. Serve byte-range audio from published media. Validate private uploads with size limits, short expiry, bounded FFprobe execution, content inspection, progress reporting and cleanup.

Aggregate listening events in PostgreSQL. Define qualified plays, deduplication, unique listeners, time listened, average duration, completions, follower counts and top episodes before exposing day, week and month reports.

Seed categories during podcast management: Mon History, Mon Culture, Mon Literature, Mon Language, Education, Technology, Business, News and Society, Interviews, Storytelling, Health and Lifestyle, and Personal Development.

Use responsive layouts, readable Mon typography, accessible keyboard controls, mobile-efficient images and audio, paginated queries and private cache policies. Exclude music, video, messaging, live streaming, payments, ads, mobile apps, AI features and transcoding from the initial product.
