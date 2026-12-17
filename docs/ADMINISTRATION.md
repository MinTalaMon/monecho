# MonEcho administration

## Establish the first administrator

1. Check the local database name in pgAdmin and confirm that the application points at it. Run `npm run db:migrate`. Use the existing registration and email verification flow for an individually controlled account.
2. From a trusted terminal in the repository root, replace the example email with the verified address.

```powershell
npm run admin:bootstrap -- operator@example.org --confirm
```

3. Sign in again and open [Administration](http://localhost:3000/admin). The command revokes prior sessions and writes a bootstrap audit record with the promoted account as actor. Restrict access to the host and database credentials. There is no HTTP bootstrap route or default password.
4. The command refuses an unknown, unverified or suspended account and refuses to run if any admin already exists. Use Users → Details → Change role for subsequent grants. Check identity separately before granting access. If all existing administrators lose access, use verified account recovery or a separately authorized database recovery procedure. Never bypass the check by removing accounts.

## Permissions

Every page checks the verified account, current role, suspension and live Better Auth session. API calls use the same session. An administrator needs a session created within **30 minutes** for mutations, aggregate exports and private audio review. Sign out and back in to renew. Confirm each decision and supply a 3–500 character audit reason. Use factual policy grounds. Keep links, credentials, names, reporter details and private review text out of reasons. The server rejects common secret formats. No pattern check can recognize every sensitive string.

| Change | Effect |
| --- | --- |
| Account suspension | Revokes all sessions, denies new sessions and protected requests, and hides owned shows and episodes. Public pages remain available as a guest. Restoration permits a new sign-in. |
| Role change | Requires verification and an active account. Creator access requires a creator profile. Revokes sessions. Existing work and publication state survive role changes. Use content controls for visibility. |
| Restrict publishing | Allows listening, draft work and taking live material down. Blocks publishing, creator profile edits and edits to published content. Existing public work stays visible. |
| Suspend creator | Blocks Studio and creator operations and hides the creator’s catalog. Listener access and the account role remain. |
| Restrict podcast | Hides the show and its episodes, clears its featured selection and blocks new public audio links. |
| Restrict episode | Hides that episode, including its public artwork and new playback grants. Other eligible episodes remain accessible. |
| Restore | Removes the selected restriction only. Drafts, archives, parent restrictions, suspended accounts and unvalidated audio still prevent publication. |
| Hide comment | Uses the administrator removal state. Valid replies retain a placeholder parent. Restoring preserves any earlier creator hide. Author deletion clears text and cannot be undone here. |

Admins cannot change their own role, suspend themselves or remove the last active verified admin. Losing admin access releases assigned open reviews back to pending. Studio remains scoped to the owner's content. Moderation previews use a separate authenticated route with an audit entry and a validated final audio key. Newly issued signed GET URLs expire after **300 seconds**. Already issued URLs, buffered data and open transfers may remain usable. Keep the bucket private.

## Review a report

1. In Reports, filter pending submissions by reason or content type. Open the report, check the reporter, target, owner, dates, context and related submissions. Report volume alone never triggers enforcement.
2. Choose Assign review. Leave the field blank to claim it or enter another active admin's account ID from Users. An assigned report becomes `under_review`. Reassignment is explicit and logged.
3. Only the current assignee can add internal notes, attach decisions or close the review. Use the actions on the report to associate enforcement with it. Direct decisions from a record page stand alone. Use the least restrictive adequate action. A warning goes to the affected account. You may close a report without enforcement.
4. Choose Resolve report or Dismiss report and record why. Each decision is independently committed, allowing follow-up before closure. A stale decision returns a conflict. Refresh, reread the record and its history, then decide again.
5. Check Moderation for enforcement and closure history and Audit Logs for all administrative changes. Private in-app notices give outcomes without reporter identity, notes or internal reasons. A suspended user sees notices only after restoration. No push or external mail is sent.

### Catalog and settings

Categories → New category accepts Mon Unicode, a lowercase ASCII word slug with optional internal hyphens, a description and a position from 0 to 99999. Names are unique after NFC normalization, case folding via PostgreSQL lower, trimming and collapsing whitespace. Slugs are unique after lowercasing. Archiving preserves assignments, excludes the category from discovery and prevents new assignments. Activate it to restore visibility. Smaller positions come first.

Featured Content lists eligible podcasts in editorial order. Choose Feature podcast, Change order or Unfeature. Preview the show and check Home for the first three selections. Ties use newest feature time then ID. Drafting, archiving or directly restricting a show clears its selection. Creator or account suspension suppresses it while ineligible. There is no separate featured episode model.

System Settings controls new creator registration, open by default. Both the enrollment form and transaction read this value. Existing creators keep their access. Environment secrets and operational security settings stay outside the interface.

## Reading analytics

- Platform totals describe current records. Public counts require full eligibility. Comment totals include retained placeholders. The pending count includes only pending submissions. Targets awaiting review counts distinct targets with pending or under-review submissions.
- Dashboard activity covers the last 30 UTC calendar days including today. An active user is a distinct account with at least one new authenticated session during the selected period. The last activity date is the most recent such UTC day. Older activity is incomplete because only sessions still present at migration can be backfilled. No playback or profile activity is substituted.
- Analytics compares UTC periods of equal length, including partial today. All time begins with the oldest registration and has no comparison. New accounts, creators and content use creation dates. Podcast publication trends use current publication timestamps, which can change after republication. Episode trends use first release. Category distributions count current assignments for shows created in the period. Multi-category shows contribute to each assigned category.
- Listening uses the [Studio definitions](ARCHITECTURE.md#creator-analytics), grouped by session start. Qualified plays require 30 active seconds or 90% coverage for audio shorter than 30 seconds. Unique listeners count distinct account IDs or consenting guest digests with qualified plays. Hours include all accepted active time. Mean duration uses qualified sessions. Completion requires qualification and 95% coverage. Rankings use qualified plays, including historical sessions for now-private material. No listener identifiers, session details or resume history are displayed or exported.
- Follows use follow events. Likes, saves and playlists count surviving records created in the period. Comments include retained rows. Report outcomes describe the cohort submitted in the period. Mean close time includes resolved and dismissed reports with timestamps. Suspensions and moderation decisions use decision dates. The top charts show at most eight groups. A dash indicates an undefined average or percentage.
- CSV includes only predefined numeric measures, dates and snapshot totals. It omits titles, account details, notes, reasons and identifiers. Protect downloaded files as internal data.

## Accountability and privacy

Only verified admins should have application access to audit records, private previews and reports. Keep database and backup access limited to designated operators. Audit rows include an actor, request UUID, action, target, limited before and after values, reason and UTC time. Preview and export requests are logged. Decisions, notes and audit records are retained without automatic expiry. Database triggers reject updates and deletes to decisions and audit records. This does not protect against a privileged database operator. Review access and retention needs periodically and establish a retention schedule before public use.

There is no routine account or content purge. For a data-removal request, verify the requester through the account recovery process, document authorization and scope, review dependent reports and required evidence, and separately approve any database, object storage and backup changes. Prepare a recovery plan and check foreign keys and residual access afterwards. Suspension is reversible and leaves records in place.

## Verification

Run the [verification commands](../README.md#verification) on a fresh dedicated test database. The integration suite seeds its own first administrator and checks session revocation, stale claims, visibility, protected audit records and actual aggregate values. Set `$env:MEASURE_ADMIN="1"` before `npm run test:db -- --reporter=verbose` for isolated EXPLAIN ANALYZE measurements. Browser tests use local mail and storage substitutes.

For a manual check use separate admin, creator and listener sessions with disposable test records. Submit an episode report, claim it in one tab and attempt the same stale decision in another. Restrict the episode and confirm a fresh guest playback request and public detail return 404. Verify that the owner still sees the Studio record, then unpublish, lift the restriction and check that the draft remains private. Close the report, inspect both notification inboxes and verify the audit and analytics export. Try the mobile menu, Escape in dialogs, keyboard focus, dark mode and a Mon category such as ဘာသာမန်.
