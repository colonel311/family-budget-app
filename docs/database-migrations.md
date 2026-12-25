# Database schema & migrations

## Single source of truth

| Role | Location |
|------|----------|
| TypeScript table definitions | `src/db/schema.ts` |
| Versioned DDL applied to SQLite | `drizzle/*.sql` + `drizzle/meta/_journal.json` |
| Runtime apply | `src/db/migrate-runner.ts` (called from `getSqlite()` and `npm run db:migrate`) |

After changing columns or tables in `src/db/schema.ts`, run `npm run db:generate` to produce a new numbered migration, commit the generated files under `drizzle/`, and ship with the app release.

## Fresh installs

`npm run db:migrate` (or any code path that opens the DB) runs Drizzle’s migrator against `drizzle/`. The initial migration `0000_initial_schema.sql` creates all tables and indexes.

## Existing installs (pre–FBA-20)

Older copies of the app used duplicated `CREATE TABLE` strings in `client.ts` / `migrate.ts` plus ad-hoc patches in `schema-upgrades.ts`. Those paths are removed.

When `master_transactions` exists but `__drizzle_migrations` does not:

1. **Legacy patches** (`src/db/legacy-schema-patches.ts`) add any columns/tables that very old databases might still lack (`spend_class`, `classification_dismissals`, `accounts`).
2. **Baseline** stamps the journal with hashes for migrations already reflected in the file.
3. **Drizzle migrate** runs only newer migrations added after this consolidation.

Account seeding (`src/db/accounts-backfill.ts`) still runs after migrations when the `accounts` table is empty.

## Verify locally

```bash
rm -f data/budget.db data/budget.db-wal data/budget.db-shm
npm run db:migrate    # empty DB → full schema + legacy account defaults
npm run db:seed       # optional demo data
npm test              # includes legacy-baseline and backfill tests
```

To simulate an old database, see `src/db/migrate-runner.test.ts`.