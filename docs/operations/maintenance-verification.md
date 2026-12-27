# Verify scheduled jobs locally

> **Warning** — Cleanup permanently deletes eligible tokens across all accounts. Use test users and a disposable database only. Verify both `DB_URL` and `JOOQ_DB_URL` before starting the server or running Gradle. Stop if either points at the usual development database.

Choose one independent procedure. Run commands in PowerShell 7 from the repository root unless indicated. Use [the schedule guide](../features/scheduled-jobs.md) to interpret results.

| Scenario | Database port | Backend port | Requirements |
| --- | --- | --- | --- |
| [Scheduled token cleanup](#scheduled-token-cleanup) | 5432 | 8080 | Compose and Gradle |
| [Manual API check](#manual-cleanup-with-postman) | 5432 | 18081 | Compose, Gradle and private Postman files |
| [Admin UI and history](#end-to-end-check-with-the-admin-ui) | 15473 | 18083 | Docker, Gradle and the frontend. Postman is optional. |

## Scheduled token cleanup

Use a fresh shell with the local Compose credentials. Create a dedicated database.

~~~powershell
docker compose up -d --wait postgres
docker compose exec postgres createdb -U proustclub token_cleanup_check
~~~

If that database name already exists, choose a fresh name and use it throughout. From `apps/backend`, point both the server and jOOQ code generation at the dedicated database.

~~~powershell
$env:DB_URL = 'jdbc:postgresql://localhost:5432/token_cleanup_check'
$env:JOOQ_DB_URL = $env:DB_URL
./gradlew jooqCodegen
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
   ./gradlew bootRun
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

See [token eligibility](../features/scheduled-jobs.md#token-cleanup) and [scheduling options](../features/scheduled-jobs.md#configuration).

## Manual cleanup with Postman

This optional procedure requires the operator’s private Postman collection and environment, which are outside the repository. For a checkout-only alternative, use the [admin UI](#end-to-end-check-with-the-admin-ui).

Create `token_cleanup_check` and follow the [scheduled setup](#scheduled-token-cleanup) through fixture creation only. Reserve this exact name for the Postman checks. Start MailHog locally with `docker compose up -d mailhog`. From the backend terminal with `DB_URL` and `JOOQ_DB_URL` set as above, bind the test server to its own loopback port and disable the cron.

~~~powershell
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SERVER_PORT = '18081'
$env:ADMIN_MFA_ENCRYPTION_KEY = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$env:TOKEN_CLEANUP_ENABLED = 'false'
./gradlew bootRun
~~~

1. Against that server, create and verify `cleanup-admin@example.test` with a test-only password. Delete the consumed registration token for that test account in the disposable database before counting the fixture rows. Stop the server, [provision the administrator](#provision-a-test-administrator) in the same shell and restart it without changing the MFA key.
2. In Postman Desktop, import `private/postman/admin-maintenance.postman_collection.json` and `private/postman/admin-maintenance-disposable.postman_environment.json`. Select **Admin maintenance - disposable PostgreSQL** and use a direct localhost connection. Set the test password and a fresh TOTP or unused recovery code in the local values of `maintenanceAdminPassword` and `maintenanceAdminCode`. Keep secrets out of shared values and exports.
3. Run **Get CSRF cookie**, then **Admin login with MFA**. Before sending **Run token cleanup**, set `maintenanceConfirmation` to `RUN TOKEN CLEANUP ON token_cleanup_check`. The collection checks the dedicated origin and clears the confirmation before sending the purge. Expect HTTP 200 with two deletions per table, then verify the fixture query above. Set the confirmation again for a repeat request and check for zero deletions.
4. In the dedicated database, check the two most recent rows in `maintenance.job_executions` for `token-cleanup`. Both should show `MANUAL`, the session administrator's UUID and `SUCCESS`. Compare the two JSON counters with each HTTP response. The stored duration ends before commit.
5. Clear the local credentials and cookies, then stop the server and remove the dedicated database as above.

**Troubleshooting.** The synchronous `POST /api/admin/maintenance/token-cleanup` takes no body. A 401 means the session is missing or expired. For a 403, check the admin role and the `X-XSRF-TOKEN` header against the current CSRF cookie after MFA sign-in. For a 500 or a lost response, inspect the execution history and server logs before retrying.

The Postman scripts can check the HTTP destination and local confirmation. Verify `DB_URL` in the server terminal because Postman cannot inspect the database behind that URL.

## End-to-end check with the admin UI

Use fresh terminals, test accounts and unused loopback ports. Start disposable services independently of Compose. Stop if a command fails or the database name or port differs from the values below.

~~~powershell
docker run --rm -d --name jobs-check -p 127.0.0.1:15473:5432 -e POSTGRES_USER=proustclub -e POSTGRES_DB=token_cleanup_check -e POSTGRES_PASSWORD=proustclub_dev postgres:18-alpine
docker run --rm -d --name jobs-mail -p 127.0.0.1:19999:1025 -p 127.0.0.1:18025:8025 mailhog/mailhog:v1.0.1
~~~

Wait for PostgreSQL to finish initialization. Repeat the readiness check until it reports that the server accepts TCP connections, then verify the database name.

~~~powershell
docker exec jobs-check pg_isready -h 127.0.0.1 -U proustclub -d token_cleanup_check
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
./gradlew bootRun
~~~

From `apps/frontend` in a second terminal, install dependencies and serve the production build with a dedicated API proxy.

~~~powershell
pnpm safe:install
pnpm build
node --input-type=module -e "import { preview } from 'vite'; await preview({configFile:false,preview:{host:'127.0.0.1',port:15177,strictPort:true,proxy:{'/api':'http://127.0.0.1:18083'}}})"
~~~

1. Use a fresh browser profile at `http://127.0.0.1:15177`. Register two test accounts and verify them with MailHog at `http://127.0.0.1:18025`. Open verification links on the test UI origin only. Stop the server and [provision one test administrator](#provision-a-test-administrator) in the backend terminal. Restart with the same environment. Check the Flyway URL again.
2. Check that the ordinary account cannot open `/admin/jobs`. The five job reads should return 401 without a session and 403 with the ordinary session. Sign in as admin with a fresh TOTP. Open the jobs page from the dashboard and check that the token schedule is disabled. On a fresh database the history cleanup card should show zero stored and eligible runs and no oldest completed run.
3. Use `docker exec -it jobs-check psql -U proustclub -d token_cleanup_check` for all SQL. Clear any registration tokens in this disposable database before inserting the three fixtures from [the scheduled cleanup procedure](#scheduled-token-cleanup). Confirm cleanup in the UI. Compare the returned counts (two per table) with the card, the surviving fixture and the query below. Check that the stored count has increased by one. Reload history and open the manual run.

   ~~~sql
   SELECT id, trigger_type, status, started_at, finished_at, duration_ms, result
   FROM maintenance.job_executions WHERE job_name = 'token-cleanup'
   ORDER BY started_at DESC, id DESC;
   ~~~

4. Stop the backend. Set `$env:TOKEN_CLEANUP_ENABLED = 'true'` and `$env:TOKEN_CLEANUP_CRON = '0 * * * * *'`, then run `./gradlew bootRun` again. After the next minute boundary, sign in again and check both MANUAL and CRON entries. With only the valid fixture left, expect zero deletions. History should open on all jobs. Filter by manual trigger and verify that switching tabs preserves the filter.
5. **Optional, private collection only.** In a private Postman environment set `baseUrl` to `http://127.0.0.1:18083` and supply local `adminEmail`, `adminPassword` and a fresh `adminCode`. Run folders 0, 1 and 3 of `private/postman/admin.postman_collection.json`. Compare the history IDs with SQL. The separate manual collection targets a different server.
6. Clear cookies and local secrets, stop both servers, run `docker stop jobs-mail jobs-check` and close the test terminals.

## Provision a test administrator

Use the stopped server’s PowerShell session in `apps/backend`. Check the disposable database URL, the code-generation URL and the temporary MFA key again. Keep the key unchanged across restarts.

~~~powershell
$env:ADMIN_BOOTSTRAP_EMAIL = Read-Host 'Verified test email'
./gradlew provisionAdmin
~~~

Configure an authenticator from the URI printed once. Keep recovery codes private and discard the test credentials at teardown. Restart with `./gradlew bootRun`. See [admin provisioning](admin-provisioning.md#provision-the-first-administrator) for the first-admin restriction.
