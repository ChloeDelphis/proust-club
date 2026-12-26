# Backend — Proust Club

Spring Boot 4.1.0 (Java 21, jOOQ, PostgreSQL 18, Flyway). Requires a running PostgreSQL instance (see `docker-compose.yml` at the repo root).

## Commands

```bash
./gradlew bootRun                                      # start dev server (port 8080)
./gradlew build                                        # compile + test + build jar
./gradlew test                                         # run all tests
./gradlew test --tests "com.proustclub.SomeTest"       # run a single test class
./gradlew jooqCodegen                                  # apply Flyway migrations and regenerate jOOQ references
./gradlew importProust                                 # import the Proust corpus into the database (one-shot)
```

Code generation and compilation require PostgreSQL to be running. Start the local database from the repository root with `docker compose up -d postgres`. Generated sources live under `build/generated-src/jooq/main` and are recreated automatically before Java compilation. Set `JOOQ_DB_URL`, `JOOQ_DB_USERNAME`, and `JOOQ_DB_PASSWORD` to override the code generation connection; these are separate from the application's `DB_*` connection settings. The codegen migration task only accepts a loopback database URL.

The application connects with `DB_URL`, `DB_USERNAME` and `DB_PASSWORD`. Flyway uses those same credentials by default; set `DB_MIGRATION_USERNAME` and `DB_MIGRATION_PASSWORD` to use a separate migration role. A separate role must own (or assume the owner of) existing Flyway objects and have `CREATE` on target schemas. Provision PostgreSQL grants outside the application: schema names do not create access boundaries. jOOQ's local migration/code-generation connection uses `JOOQ_DB_*` and is independent of both roles.

## Maintenance grants

For V18 the migration role needs database CREATE for schema creation and CREATE on the maintenance schema if provisioned separately. It also needs USAGE on identity and REFERENCES on identity.users(uuid). When runtime and migration roles differ, provision the following after migration with psql, setting the runtime_role variable to the runtime database role.

```sql
GRANT USAGE ON SCHEMA maintenance TO :"runtime_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON maintenance.job_executions TO :"runtime_role";
```

The local shared owner already has these privileges. UUID generation requires no sequence grants.

## Local database data and PostgreSQL 18

The local PostgreSQL 18 service uses the `pgdata-pg18` named volume mounted at `/var/lib/postgresql`, the data path used by the official PostgreSQL 18 image. PostgreSQL 16 used a different data directory and volume. Do not mount a PostgreSQL 16 data directory into PostgreSQL 18; major-version changes require a logical dump and restore or another supported upgrade method.

To preserve an existing local database during an upgrade, create a custom-format dump before replacing the PostgreSQL 16 container, keep that dump outside the repository, start PostgreSQL 18 on its separate volume, and restore into the initialized `proustclub` database:

```bash
docker compose exec -T postgres pg_dump -U proustclub -d proustclub -Fc -f /tmp/proustclub.dump
docker compose cp postgres:/tmp/proustclub.dump "$HOME/proustclub.dump"
docker compose stop postgres
# Update the compose service to PostgreSQL 18 and its separate pgdata-pg18 volume.
docker compose up -d postgres
docker compose cp "$HOME/proustclub.dump" postgres:/tmp/proustclub.dump
docker compose exec -T postgres pg_restore -U proustclub --no-owner --exit-on-error -d proustclub /tmp/proustclub.dump
```

Verify the restored data and the application before removing the old PostgreSQL 16 volume or the temporary dump. Delete the dump from `$HOME` only after verification. Do not use `docker compose down -v` as part of the upgrade. The corpus import command only imports the literary corpus; it does not restore user accounts, saved quotes, or tags.

## Checking token cleanup locally

Cleanup sweeps both token tables across all accounts. Use a fresh PowerShell session with the local Compose credentials. From the repository root, create a dedicated database.

~~~powershell
docker compose up -d --wait postgres
docker compose exec postgres createdb -U proustclub token_cleanup_check
~~~

If that database name already exists, choose a fresh name and use it throughout. From `apps/backend`, point both the server and jOOQ code generation at the dedicated database.

~~~powershell
$env:DB_URL = 'jdbc:postgresql://localhost:5432/token_cleanup_check'
$env:JOOQ_DB_URL = $env:DB_URL
.\gradlew.bat jooqCodegen
~~~

1. From the repository root, open `docker compose exec postgres psql -U proustclub -d token_cleanup_check` in a separate terminal. Create three fixture accounts. Each gets one reset token and one confirmation token. The fixtures cover expired, consumed with a future expiry, and unused with a future expiry. The UUID text is a placeholder for the hash field.

   ~~~sql
   INSERT INTO identity.users (email, password_hash)
   VALUES ('cleanup-expired@example.test', 'fixture'),
          ('cleanup-consumed@example.test', 'fixture'),
          ('cleanup-future@example.test', 'fixture');

   INSERT INTO identity.password_reset_tokens (user_id, token_hash, expires_at, used_at)
   SELECT uuid, uuid::text, CASE WHEN email = 'cleanup-expired@example.test'
       THEN now() - interval '1 minute' ELSE now() + interval '1 hour' END,
       CASE WHEN email = 'cleanup-consumed@example.test' THEN now() END
   FROM identity.users
   WHERE email IN ('cleanup-expired@example.test', 'cleanup-consumed@example.test', 'cleanup-future@example.test');

   INSERT INTO identity.email_verification_tokens (user_id, token_hash, expires_at, used_at)
   SELECT user_id, token_hash, expires_at, used_at
   FROM identity.password_reset_tokens
   WHERE user_id IN (SELECT uuid FROM identity.users
       WHERE email IN ('cleanup-expired@example.test', 'cleanup-consumed@example.test', 'cleanup-future@example.test'));
   ~~~

2. In the backend terminal from setup, start the server with a cron that fires once per minute.

   ~~~powershell
   $env:TOKEN_CLEANUP_ENABLED = 'true'
   $env:TOKEN_CLEANUP_CRON = '0 * * * * *'
   .\gradlew.bat bootRun
   ~~~

3. After the first minute boundary reached by the running scheduler, check for a `Token cleanup committed` log with two deletions per type. Run this query in the dedicated database and confirm that only `cleanup-future@example.test` still has a row in each token table. A further run should report zero deletions.

   ~~~sql
   SELECT u.email, r.expires_at AS reset_expires_at, v.expires_at AS verification_expires_at
   FROM identity.users u
   LEFT JOIN identity.password_reset_tokens r ON r.user_id = u.uuid
   LEFT JOIN identity.email_verification_tokens v ON v.user_id = u.uuid
   WHERE u.email IN ('cleanup-expired@example.test', 'cleanup-consumed@example.test', 'cleanup-future@example.test');
   ~~~

4. Stop the backend, exit `psql` and close the backend terminal to discard the environment overrides. From the repository root, remove the database created for this check with `docker compose exec postgres dropdb -U proustclub token_cleanup_check`.

See [Authentication](../../docs/features/auth.md#token-cleanup) for the behavior and configuration.

### Manual cleanup with Postman

Use a fresh dedicated database named `token_cleanup_check` and seed the fixtures above. Start Mailhog locally with `docker compose up -d mailhog`. From the backend terminal with `DB_URL` and `JOOQ_DB_URL` set as above, bind the test server to its own loopback port and disable the cron.

~~~powershell
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SERVER_PORT = '18081'
$env:TOKEN_CLEANUP_ENABLED = 'false'
.\gradlew.bat bootRun
~~~

1. Against that server, create and verify `cleanup-admin@example.test` with a test-only password. Provision MFA using the private admin bootstrap runbook and the dedicated `DB_URL`.
2. In Postman Desktop, import `private/postman/admin-maintenance.postman_collection.json` and `private/postman/admin-maintenance-disposable.postman_environment.json`. Select **Admin maintenance - disposable PostgreSQL** and use a direct localhost connection. Set the test password and a fresh TOTP or unused recovery code in the local values of `maintenanceAdminPassword` and `maintenanceAdminCode`. Keep secrets out of shared values and exports.
3. Run **Get CSRF cookie**, then **Admin login with MFA**. Before sending **Run token cleanup**, set `maintenanceConfirmation` to `RUN TOKEN CLEANUP ON token_cleanup_check`. The collection checks the dedicated origin and clears the confirmation before sending the purge. Expect HTTP 200 with two deletions per table, then verify the fixture query above. Set the confirmation again for a repeat request and check for zero deletions.
4. In the dedicated database, check the two most recent rows in `maintenance.job_executions` for `token-cleanup`. Both should show `MANUAL`, the session administrator's UUID and `SUCCESS`. Compare the two JSON counters with each HTTP response. The stored duration ends before commit.
5. Clear the local credentials and cookies, then stop the server and remove the dedicated database as above.

The Postman scripts can check the HTTP destination and local confirmation. Verify `DB_URL` in the server terminal because Postman cannot inspect the database behind that URL.

### End-to-end check with the admin UI

Use fresh terminals, test accounts and unused loopback ports. Start disposable services independently of Compose. Stop if a command fails or the database name or port differs from the values below.

~~~powershell
docker run --rm -d --name jobs-check -p 127.0.0.1:15473:5432 -e POSTGRES_USER=proustclub -e POSTGRES_DB=token_cleanup_check -e POSTGRES_PASSWORD=proustclub_dev postgres:18-alpine
docker run --rm -d --name jobs-mail -p 127.0.0.1:19999:1025 -p 127.0.0.1:18025:8025 mailhog/mailhog:v1.0.1
docker exec jobs-check psql -U proustclub -d token_cleanup_check -c 'SELECT current_database()'
~~~

From `apps/backend` in PowerShell 7, keep these settings for provisioning and both server starts. Keep the same temporary MFA key until teardown.

~~~powershell
$env:DB_URL = 'jdbc:postgresql://127.0.0.1:15473/token_cleanup_check'
$env:JOOQ_DB_URL = $env:DB_URL
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SERVER_PORT = '18083'
$env:FRONTEND_BASE_URL = 'http://127.0.0.1:15177'
$env:MAIL_PORT = '19999'
$env:ADMIN_MFA_ENCRYPTION_KEY = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$env:TOKEN_CLEANUP_ENABLED = 'false'
.\gradlew.bat bootRun
~~~

From `apps/frontend`, serve the production build with a dedicated API proxy.

~~~powershell
pnpm build
node --input-type=module -e "import { preview } from 'vite'; await preview({configFile:false,preview:{host:'127.0.0.1',port:15177,strictPort:true,proxy:{'/api':'http://127.0.0.1:18083'}}})"
~~~

1. Use a fresh browser profile at `http://127.0.0.1:15177`. Register two test accounts and verify them with MailHog at `http://127.0.0.1:18025`. Open verification links on the test UI origin only. Provision one admin using the private bootstrap procedure in the backend terminal with the server stopped. Restart with the same environment. Check the Flyway URL again.
2. Check that the ordinary account cannot open `/admin/jobs`. The five job reads should return 401 without a session and 403 with the ordinary session. Sign in as admin with a fresh TOTP. Open the jobs page from the dashboard and check that the token schedule is disabled. On a fresh database the history cleanup card should show zero stored and eligible runs and no oldest closure.
3. Use `docker exec -it jobs-check psql -U proustclub -d token_cleanup_check` for all SQL. Clear any registration tokens in this disposable database before inserting the three fixtures from step 1 above. Confirm cleanup in the UI. Compare the returned counts (two per table) with the card, the surviving fixture and the query below. Check that the stored count has increased by one. Reload history and open the manual run.

   ~~~sql
   SELECT id, trigger_type, status, started_at, finished_at, duration_ms, result
   FROM maintenance.job_executions WHERE job_name = 'token-cleanup'
   ORDER BY started_at DESC, id DESC;
   ~~~

4. Stop the backend. Set `$env:TOKEN_CLEANUP_ENABLED = 'true'` and `$env:TOKEN_CLEANUP_CRON = '0 * * * * *'`, then run `.\gradlew.bat bootRun` again. After the next minute boundary, sign in again and check both MANUAL and CRON entries. With only the valid fixture left, expect zero deletions. History should open on all jobs. Filter by manual trigger and verify that switching tabs preserves the filter.
5. In a private Postman environment set `baseUrl` to `http://127.0.0.1:18083` and supply local `adminEmail`, `adminPassword` and a fresh `adminCode`. Run folders 0, 1 and 3 of `private/postman/admin.postman_collection.json`. Compare the history IDs with SQL. The separate manual collection targets a different server.
6. Clear cookies and local secrets, stop both servers, run `docker stop jobs-mail jobs-check` and close the test terminals.

## API

The private Admin console Postman collection includes a Scheduled jobs folder. Run it after MFA login. It selects a job with retained history when available and skips the detail request when the first page is empty. The separate Admin maintenance collection contains the manual purge.

Swagger UI available at `http://localhost:8080/swagger-ui.html` when the server is running.

OpenAPI spec at `http://localhost:8080/v3/api-docs` (used by the frontend to generate TypeScript types).
