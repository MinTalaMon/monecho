# MonEcho

**The Voice of Mon People**

MonEcho is a Mon-language podcast platform. This Next.js application includes a PostgreSQL catalog, Creator Studio, private cover storage, verified email/password accounts, private profiles, role-protected pages, a database readiness endpoint and SQL migrations.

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

1. Visit [Explore](http://localhost:3000/explore), choose a category, switch themes and try a Mon search such as `ဘာသာမန်`. A new database shows empty collections. The player is an inactive preview.
2. Sign in with a verified account. Open **Become a creator** from your profile, choose a unique creator username, and save. Edit the biography or optional public HTTPS image URL in **Studio → Creator profile**. Listener access stays available.
3. Create a show at `/studio/podcasts/create`. Enter a Mon title, select multiple categories and save a draft. Check the totals in `/studio`, then search, filter and edit at `/studio/podcasts`. Incomplete drafts stay private. The podcast URL is generated automatically and remains stable across title edits.
4. With storage configured, add a description, at least one active category and a square cover. Save, publish and open **View public page** in a private window. Check the creator, category, homepage, Explore, search and empty episode section. Replace the cover and check the new image.
5. Unpublish or archive, confirm, then reload the public page and image in the private window. Both should return 404. Restore returns the show to draft. Verify another creator cannot open the owner's Studio edit URL.

## Private Cloudflare R2 covers

Create a private R2 bucket in the default jurisdiction. Keep the public development URL and custom domains disabled. Create an R2 API token with **Object Read & Write** scoped to this bucket. Set the following server-only values in `.env.local` and restart Next.js.

| Setting | Value |
| --- | --- |
| `R2_ACCOUNT_ID` | 32 lowercase hexadecimal characters from the Cloudflare account |
| `R2_ACCESS_KEY_ID` | R2 S3 access key ID |
| `R2_SECRET_ACCESS_KEY` | Matching S3 secret access key |
| `R2_BUCKET_NAME` | Exact private bucket name |
| `R2_PUBLIC_URL` | Leave empty. Reserved for future use. |

Use the exact browser origin configured in `BETTER_AUTH_URL`. The browser sends multipart data only to MonEcho. No bucket CORS configuration is needed. Progress measures the transfer to Next.js. The server then validates and re-encodes a static JPEG, PNG or WebP (square, 300–4096 px, maximum 5 MiB, ideally 1400 × 1400) and stores a unique WebP. Only the owner or visitors to published shows can retrieve it through `/api/artwork/[id]`. When storage is unconfigured, save drafts without covers. Publication needs a validated cover.

See the [Cloudflare R2 AWS SDK v3 example](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/), [Sharp input limits](https://sharp.pixelplumbing.com/api-constructor/) and [Sharp output options](https://sharp.pixelplumbing.com/api-output/).

## Connect the pgAdmin-managed database

1. Open your local PostgreSQL server in pgAdmin 4. Check the host and port in the server's connection properties. This machine accepted connections on `127.0.0.1:5432`.
2. Under **Databases**, look for `monecho`. If it is missing, create a database named `monecho` with UTF8 encoding. Set its owner to the local login role you intend to use for development. The migration role needs CONNECT on the database and USAGE and CREATE on the public schema.
3. If `.env.local` is missing, run `Copy-Item .env.example .env.local`. Edit its active `DATABASE_URL=` line using the following format. Replace the placeholders with the actual PostgreSQL role and its password. Percent-encode reserved characters in both fields, including a dollar sign as `%24`. The pgAdmin application master password is separate from the database role password.

   ```dotenv
   DATABASE_URL=postgresql://ROLE:ENCODED_PASSWORD@127.0.0.1:5432/monecho
   ```

4. Run `npm run db:migrate`. On a fresh database this applies the ledger, Better Auth schema, profiles and podcast management migrations. Run it again to confirm `Database is up to date.` In pgAdmin, refresh **Schemas → public → Tables** and inspect `schema_migrations`.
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
3. Open `/settings` to see the verified email, account role and logout control. Standard users visiting `/studio` or `/admin` return to their profile with an access message. Creators may open the studio. Administrators may open both areas. Creator enrollment updates the listener role transactionally. Administrator provisioning remains a trusted database operation.
4. Request a link at `/forgot-password`. Open it within 30 minutes, choose a new password and log in again. A successful reset consumes the link and revokes prior sessions.

With email credentials missing, email-producing requests return HTTP 503. Registration keeps verification mandatory. Existing verified users can continue to log in. See the official [Better Auth PostgreSQL guide](https://better-auth.com/docs/adapters/postgresql), [Next.js integration](https://better-auth.com/docs/integrations/next) and [Resend Node.js guide](https://resend.com/docs/send-with-nodejs).

## Verification

| Command | What it checks |
| --- | --- |
| `npm run lint` | Next.js and TypeScript ESLint rules |
| `npm run typecheck` | Generated route types and strict TypeScript |
| `npm test` | Connection URL validation, health route contract profile validation and image decoding |
| `npm run test:db` | Concurrent migrations, repeat runs, health, ownership, pagination, category validation and upload limits against a fresh test database |
| `npm run build` | Production compilation and static rendering |
| `npm run test:e2e` | Responsive discovery, Mon font rendering in Chromium, theme and keyboard controls, health, guest guards and the account and podcast lifecycle with a dedicated database |
| `npm audit` | Published dependency advisories |

For the database integration test, point the process variable `TEST_DATABASE_URL` at a **fresh, dedicated test database**. The test applies the migration ledger and leaves it in place. The test does not read this variable from `.env.local`.

Build before the browser suite. Use `npx playwright install chromium` once, or select installed Edge in PowerShell with `$env:PLAYWRIGHT_CHANNEL = "msedge"`. For the full run, use the same dedicated test database after `npm run test:db`. Playwright starts a production server on loopback port 3179 and the account test receives the Resend SDK's HTTP messages on loopback port 3180. The suites create test accounts, creators and shows. Only the Playwright server preloads an in-memory S3 adapter. No real R2 or mail credentials are used. Use a fresh test database per full run so rate-limit state is isolated. Without TEST_DATABASE_URL only the shell, theme, health and guest checks run.

## Project references

- [Product requirements](docs/REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md) and [database ERD](docs/DATABASE.md)
- [Roadmap](docs/ROADMAP.md) and [verified progress](docs/PROGRESS.md)
- [Agent workflow](AGENTS.md), [engineering guidance](SKILLS.md) and [design system](DESIGN_SYSTEM.md)

The setup follows the official [Next.js installation guide](https://nextjs.org/docs/app/getting-started/installation), [Tailwind Next.js guide](https://tailwindcss.com/docs/installation/framework-guides/nextjs), [shadcn/ui Tailwind v4 guide](https://ui.shadcn.com/docs/tailwind-v4) and [node-postgres documentation](https://node-postgres.com/). Tests use [Vitest](https://vitest.dev/guide/) and [Playwright](https://playwright.dev/docs/intro).
