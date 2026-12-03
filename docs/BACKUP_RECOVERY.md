# Backup and recovery

The database operator owns the Supabase Free backup. Take an export before every migration and on a schedule matched to the beta’s acceptable data loss. Record the backup time, app commit, migration status, checksum and restore drill time in a restricted operations log. Supabase recommends regular off-site exports for Free projects. [Supabase backups](https://supabase.com/docs/guides/platform/backups)

## Export and verify

Use the provider’s TLS PostgreSQL URI with a direct or session-pooler connection. Set `BACKUP_DATABASE_URL` in a private shell. Use the standard PostgreSQL URI without Prisma parameters such as `schema` or `connection_limit`. Use PostgreSQL tools at least as recent as the remote server.

~~~sh
umask 077
pg_dump --format=custom --schema=quiz --no-owner --no-privileges --file=quiz.dump "$BACKUP_DATABASE_URL"
pg_restore --list quiz.dump
sha256sum quiz.dump
~~~

On Windows, use a restricted directory and `Get-FileHash -Algorithm SHA256 -LiteralPath quiz.dump`. Encrypt the dump before transferring it to restricted off-site storage. The dump contains internal identities, learner activity, profile photos, private diagrams, payment metadata, and cursor-signing material. Keep backups outside the repository and apply the approved retention period. Photos removed from the live database may remain in earlier backups until those backups expire.

The `quiz` export covers application records and Prisma migration history. Firebase identities and Supabase Storage object payloads have separate recovery paths. Track the Firebase project and account mapping and maintain a restricted evidence inventory or export as permitted by retention policy. A database-only restore leaves evidence references without bytes if the objects have been lost.

## Restore on a disposable target

Provision an empty disposable PostgreSQL database on an isolated server or loopback with the required extensions. Confirm the host and database name independently before running restore. Set `RESTORE_TEST_DATABASE_URL` to that target only.

~~~sh
pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --dbname="$RESTORE_TEST_DATABASE_URL" quiz.dump
psql "$RESTORE_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -c 'SELECT count(*) FROM quiz."_prisma_migrations" WHERE finished_at IS NOT NULL;'
~~~

Compare counts and a sample of known internal UUID mappings, published revisions, attempts, competition entries, tickets and entitlements to the source snapshot. Start the same API revision with the disposable database, verify readiness and run the regression fixture or smoke test. Validate storage recovery separately without copying test files into the live evidence bucket.

## Migration failure

Check `npx prisma migrate status` and the failed migration detail. For a transactional failure, verify that schema and rows rolled back before marking the migration rolled back with `prisma migrate resolve --rolled-back MIGRATION_NAME`. After a successful migration, use an additive forward fix where possible. Restore a verified backup to a new target first. An approved live restore requires a write pause, reconciliation of newer writes, and a database-writer and application rollback plan.
