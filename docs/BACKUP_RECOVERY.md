# Backup and recovery

## Scope and objectives

This is a procedure and an isolated rehearsal. No production backups or schedules exist. Proposed initial objectives for review are a maximum loss window of 24 hours and a return to service within 4 hours for the database **and referenced media**. Neither objective was measured on production volumes. Consider shorter intervals or point-in-time recovery if losing a day of uploads, moderation or account changes is unacceptable.

Keep daily copies for 14 days, weekly copies for 8 weeks and monthly copies for 6 months as provisional targets. Review retention, deletion obligations and geographic risks with the operator before activation. Encrypt in transit and at rest. Keep an independent, access-controlled copy outside the application account and separate recovery keys. Restrict and audit access, including to manifests, identity data and password hashes. Record the timestamp, application revision, PostgreSQL version, migration checksums, object manifest and archive hash. Protect the original Better Auth secret separately. Do not commit dumps or store plaintext backups in the project.

## PostgreSQL procedure

Use matching PostgreSQL client tools and a trusted source. Review [PostgreSQL logical backups](https://www.postgresql.org/docs/current/backup-dump.html). The following PowerShell example uses separately configured libpq services `monecho_backup` and `monecho_drill`, a password file protected by OS permissions, and an existing encrypted directory in `BACKUP_DIR`. Verify host, role and database for both services. The drill service must connect to a **separate isolated server**, initially to its maintenance database. Do not put passwords in command arguments. Stop at any error.

```powershell
$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$archive = Join-Path $env:BACKUP_DIR "monecho_$stamp.dump"
if (Test-Path -LiteralPath $archive) { throw "Choose a new archive name" }
$env:PGSERVICE = "monecho_backup"
pg_dump --format=custom --file=$archive --dbname=monecho
if ($LASTEXITCODE -ne 0) { throw "Backup failed" }
pg_restore --list $archive | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Invalid archive" }
Get-FileHash -Algorithm SHA256 -LiteralPath $archive
```

Compare the hash with a separately protected manifest after transfer. Restore into a **new** database with outbound mail, media writes and cleanup disabled. Keep role provisioning and grant scripts with the release. Logical database dumps omit cluster roles and media bytes.

```powershell
$env:PGSERVICE = "monecho_drill"
$target = "monecho_restore_$stamp"
createdb --template=template0 --encoding=UTF8 $target
if ($LASTEXITCODE -ne 0) { throw "Fresh recovery database required" }
pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --dbname=$target $archive
if ($LASTEXITCODE -ne 0) { throw "Recovery failed" }
psql -X --set=ON_ERROR_STOP=1 --dbname=$target --file=database/runtime-grants.sql
if ($LASTEXITCODE -ne 0) { throw "Check the isolated runtime login and grants" }
```

1. Compare the migration ledger and schema objects with the source snapshot. Check every table count, primary keys, validated constraints, indexes, triggers and ownership chains. Coordinate a consistent snapshot or quiesce writes when exact count comparisons matter. Check existing roles, grants, default privileges and database encoding separately.
2. Point an isolated app at the restored database using its restricted login. Verify readiness, a synthetic sign-in, owner isolation, moderation and public visibility. Prevent reuse of revoked sessions or deleted data from an older backup. Review any security decisions since the snapshot and require fresh authentication before reopening.
3. On migration failure the transactional runner rolls back. Check the checksum ledger against the original immutable SQL. Rehearse a forward correction on a copy. If an already committed migration cannot be corrected safely, restore the preceding backup to another database and use its matching application version. Reconcile later writes and obtain approval for cutover. Never erase migrations, reset a database or restore over the source.
4. Record actual recovery time, discrepancies, authorization and rollback point. Rehearse at least quarterly and after major schema or media changes. Phase 12 must establish responsibility, schedules, alerting, storage and independent restore drills.

## Media inventory

Capture this manifest privately at the same recovery point, including drafts and restricted content.

```sql
SELECT 'podcast-cover' AS kind, id, cover_image_key AS object_key, cover_bytes AS bytes
FROM podcasts WHERE cover_image_key IS NOT NULL
UNION ALL
SELECT 'episode-cover', id, artwork_object_key, NULL
FROM episodes WHERE artwork_object_key IS NOT NULL
UNION ALL
SELECT 'audio', id, audio_object_key, audio_file_size
FROM episodes WHERE audio_object_key IS NOT NULL
ORDER BY 1, 2
```

Compare with a private listing of `covers/`, `audio/` and `incoming/` using object sizes, content type, dates and independent checksums. Preserve separate encrypted media copies by immutable key for the lifetime of matching snapshots. ETags alone are insufficient for backup integrity. Review `audio_uploads` staging and delivery keys, removal flags and `artwork_cleanup` before classifying unreferenced objects. Never promote staging bytes or treat an unmatched key as permission to delete it. Keep cleanup paused during recovery. Restore exact verified files to private storage, recheck object metadata, decode artwork, probe audio and exercise authorized byte ranges. Withhold access where media is missing or uncertain. Reconcile later takedowns before serving. The local drill verifies media metadata only.

## Automated rehearsal

`npm run test:isolated -- full` dumps synthetic data, inspects the archive, restores it into a second disposable database and compares every public table count, constraint/index/trigger totals, account and media row hashes, relationships and Better Auth adapter lookup via the app pool. A third database rehearses 0001–0009 with existing user, creator, draft and session data before applying 0010. See [results](PRODUCTION_READINESS.md). The shorter `recovery` mode seeds one lab account and episode. No destructive recovery command targets an existing application database.
