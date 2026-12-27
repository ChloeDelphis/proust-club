# Upgrade local PostgreSQL from 16 to 18

Use this procedure only for an existing PostgreSQL 16 development database. A fresh checkout already targets PostgreSQL 18. Run Compose commands from the repository root. Stop application writes and keep the original volume until you have verified the restore.

The local PostgreSQL 18 service uses the `pgdata-pg18` named volume mounted at `/var/lib/postgresql`, the data path used by the official PostgreSQL 18 image. PostgreSQL 16 used a different data directory and volume. Do not mount a PostgreSQL 16 data directory into PostgreSQL 18. Major-version changes require a logical dump and restore or another supported upgrade method.

To preserve an existing local database during an upgrade, create a custom-format dump before replacing the PostgreSQL 16 container, keep that dump outside the repository, start PostgreSQL 18 on its separate volume, and restore into an empty `proustclub` database. Stop at the first failed command.

```bash
docker compose exec -T postgres pg_dump -U proustclub -d proustclub -Fc -f /tmp/proustclub.dump
docker compose cp postgres:/tmp/proustclub.dump "$HOME/proustclub.dump"
docker compose stop postgres
# Update the compose service to PostgreSQL 18 and its separate pgdata-pg18 volume.
docker compose up -d --wait postgres
docker compose cp "$HOME/proustclub.dump" postgres:/tmp/proustclub.dump
docker compose exec -T postgres pg_restore -U proustclub --no-owner --exit-on-error -d proustclub /tmp/proustclub.dump
```

Verify the restored data and the application before removing the old PostgreSQL 16 volume or the temporary dump. Delete the dump from `$HOME` only after verification. Do not use `docker compose down -v` as part of the upgrade. The corpus import command only imports the literary corpus. It does not restore user accounts, saved quotes, or tags.

[Backend setup](../../apps/backend/README.md) · [Database schemas](../features/database-schemas.md)
