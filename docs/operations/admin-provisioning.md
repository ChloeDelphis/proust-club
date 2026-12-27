# Administrator setup and MFA recovery

Use `provisionAdmin` for the first administrator. If an administrator already exists and has lost both the authenticator and recovery codes, use `resetAdminMfa`. Neither command changes the password.

## Prerequisites

- Use a private PowerShell 7 terminal. Both tasks print a setup URI and one-time recovery codes. Do not record the session or share its output.
- Confirm the account email is verified. For the first administrator, register and verify a reader account before stopping the server.
- Stop all backend instances. Keep PostgreSQL running. Verify `DB_URL` targets the intended database and `JOOQ_DB_URL` targets the local build database. Compilation can apply migrations. Check [CLI permissions](../features/database-schemas.md#additional-permissions-for-cli-tasks) if the roles are separate.

## Configure the MFA encryption key

Use the same `ADMIN_MFA_ENCRYPTION_KEY` for the CLI and the web application. For a new installation, generate 32 random bytes with a secure generator, encode them in Base64 and save the value in your secret manager. Back it up separately from the database.

> **Warning** — For an existing installation, retrieve its original key. Replacing it without re-encrypting stored secrets makes them unreadable.

If the key is not already supplied by your environment, load it in the current terminal without displaying it.

```powershell
$env:ADMIN_MFA_ENCRYPTION_KEY = Read-Host 'MFA encryption key (Base64)' -MaskInput
```

## Provision the first administrator

In `proust-club/apps/backend/`, with the server stopped and the key configured.

```powershell
$env:ADMIN_BOOTSTRAP_EMAIL = Read-Host 'Verified reader email'
./gradlew provisionAdmin
```

The command promotes the verified reader only if no administrator exists. Continue with [sign-in verification](#verify-sign-in).

## Reset an administrator’s MFA

> **Warning** — This replaces the existing authenticator secret and all recovery codes. Check the account and database before confirming.

In `proust-club/apps/backend/`, with all instances stopped and the key configured.

```powershell
$env:ADMIN_BOOTSTRAP_EMAIL = Read-Host 'Verified administrator email'
$env:ADMIN_CONFIRM_MFA_RESET = 'RESET'
try {
    ./gradlew resetAdminMfa
} finally {
    Remove-Item Env:ADMIN_CONFIRM_MFA_RESET
}
```

## Verify sign-in

1. After a successful command, import the printed URI into the authenticator and store the recovery codes offline. They appear only once.
2. Restart the backend with the same key. For local development, run `./gradlew bootRun` in `proust-club/apps/backend/` in the same terminal.
3. Open `/admin/login` in the frontend and use the account password and a fresh code. Confirm the dashboard opens.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| An administrator already exists | The first-admin command cannot add a second administrator. Use recovery only for the existing account. |
| No matching verified account | Check the database, email confirmation and role. Provisioning expects `USER`. Recovery expects `ADMIN`. |
| Both temporary and recovery codes fail | Check the server’s key first. Both methods require a readable MFA secret. |
| A temporary code is rejected | Check the authenticator clock and try a fresh code. An accepted time step cannot be reused. |
