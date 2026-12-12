# MonEcho

**The Voice of Mon People**

MonEcho is a Mon-language podcast platform. This Next.js application includes verified email/password accounts, private profiles, role-protected pages, a database readiness endpoint and SQL migrations.

## Run locally

Use Node.js 24 LTS, npm and local PostgreSQL. From the project root:

```powershell
npm ci
npm run dev
```

Open [the local app](http://localhost:3000). The page works before database configuration. To serve the production build locally, run `npm run build` followed by `npm start`.

## Connect the pgAdmin-managed database

1. Open your local PostgreSQL server in pgAdmin 4. Check the host and port in the server's connection properties. This machine accepted connections on `127.0.0.1:5432`.
2. Under **Databases**, look for `monecho`. If it is missing, create a database named `monecho` with UTF8 encoding. Set its owner to the local login role you intend to use for development. The migration role needs CONNECT on the database and USAGE and CREATE on the public schema.
3. If `.env.local` is missing, run `Copy-Item .env.example .env.local`. Edit its active `DATABASE_URL=` line using the following format. Replace the placeholders with the actual PostgreSQL role and its password. Percent-encode reserved characters in both fields, including a dollar sign as `%24`. The pgAdmin application master password is separate from the database role password.

   ```dotenv
   DATABASE_URL=postgresql://ROLE:ENCODED_PASSWORD@127.0.0.1:5432/monecho
   ```

4. Run `npm run db:migrate`. On a fresh database this applies the ledger, Better Auth schema and profiles migration. Run it again to confirm `Database is up to date.` In pgAdmin, refresh **Schemas → public → Tables** and inspect `schema_migrations`.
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
3. Open `/settings` to see the verified email, account role and logout control. Standard users visiting `/studio` or `/admin` return to their profile with an access message. Creators may open the studio. Administrators may open both areas. Role provisioning is a trusted database operation in this phase.
4. Request a link at `/forgot-password`. Open it within 30 minutes, choose a new password and log in again. A successful reset consumes the link and revokes prior sessions.

With email credentials missing, email-producing requests return HTTP 503. Registration keeps verification mandatory. Existing verified users can continue to log in. See the official [Better Auth PostgreSQL guide](https://better-auth.com/docs/adapters/postgresql), [Next.js integration](https://better-auth.com/docs/integrations/next) and [Resend Node.js guide](https://resend.com/docs/send-with-nodejs).

## Verification

| Command | What it checks |
| --- | --- |
| `npm run lint` | Next.js and TypeScript ESLint rules |
| `npm run typecheck` | Generated route types and strict TypeScript |
| `npm test` | Connection URL validation, health route contract and profile validation |
| `npm run test:db` | Concurrent migrations, repeat runs and a real health query against a fresh test database |
| `npm run build` | Production compilation and static rendering |
| `npm run test:e2e` | Production page, health, guest guards and the account lifecycle when a dedicated test database is supplied |
| `npm audit` | Published dependency advisories |

For the database integration test, point the process variable `TEST_DATABASE_URL` at a **fresh, dedicated test database**. The test applies the migration ledger and leaves it in place. The test does not read this variable from `.env.local`.

Build before the browser suite. Use `npx playwright install chromium` once, or select installed Edge in PowerShell with `$env:PLAYWRIGHT_CHANNEL = "msedge"`. For the full run, use the same dedicated test database after `npm run test:db`. Playwright starts a production server on loopback port 3179 and the account test receives the Resend SDK's HTTP messages on loopback port 3180. It creates disposable accounts and changes only fixture roles. Use a fresh test database per full run so rate-limit state is isolated. Without TEST_DATABASE_URL the public and guest tests still run.

## Project references

- [Product requirements](docs/REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md) and [database ERD](docs/DATABASE.md)
- [Roadmap](docs/ROADMAP.md) and [verified progress](docs/PROGRESS.md)
- [Agent workflow](AGENTS.md), [engineering guidance](SKILLS.md) and [design system](DESIGN_SYSTEM.md)

The setup follows the official [Next.js installation guide](https://nextjs.org/docs/app/getting-started/installation), [Tailwind Next.js guide](https://tailwindcss.com/docs/installation/framework-guides/nextjs), [shadcn/ui Tailwind v4 guide](https://ui.shadcn.com/docs/tailwind-v4) and [node-postgres documentation](https://node-postgres.com/). Tests use [Vitest](https://vitest.dev/guide/) and [Playwright](https://playwright.dev/docs/intro).
