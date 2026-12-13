# Supabase

The app's data: clubs, campaigns, milestones, backings, the user's own ballots and the updates feed.
Money and votes are settled on Cardano and Midnight; these tables are the app's view of them.

- `migrations/` — tables, read-only access for the browser key, and the database functions the app uses to write.
- `seed.sql` — demo data, generated from `apps/web/src/data/mockData.ts`. Rebuild it with `pnpm db:seed-file` in `apps/web`; do not edit it by hand.

## Set up a project

```sh
supabase login
supabase link --project-ref <your-project-ref>   # asks for the database password
supabase db push --include-seed
```

Then copy the project URL and anon key (Project Settings → API) into `apps/web/.env.local`:

```sh
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
```

Without these the app runs on the mock data, as before.

## Local database (no cloud project, no Docker)

`local/dev.mjs` runs Postgres and PostgREST behind the same `/rest/v1` path the app uses, with the
same tables, seed and security. It needs `brew install postgresql postgrest`.

```sh
node supabase/local/dev.mjs setup                         # once: database + apps/web/.env.local
node supabase/local/dev.mjs start                         # run it (Ctrl+C stops)
LOCAL_DB_HOST=0.0.0.0 node supabase/local/dev.mjs start   # phones on the same Wi-Fi
node supabase/local/dev.mjs reset                         # back to clean demo data
```

There is no Realtime locally, so reload to see changes made on another phone.

## Backings paid from a wallet

`back_campaign` takes an optional `p_tx_hash`, and `backings.tx_hash` keeps it. The web app sends it when
a backing was paid from Lace (`VITE_CARDANO_PROVIDER=koios` or `VITE_BLOCKFROST_KEY` in `apps/web/.env.local`).
The database only checks that it looks like a transaction hash (64 hex characters). It does not look it up
on Cardano, so treat it as a link to the payment, not proof of it.

## Security note

Sign-in is still the demo persona picker, so there is no Supabase Auth yet. The browser key can
read every table but cannot write any of them directly. The write functions check their inputs, but
they trust the user id the app sends. Before real users, add Supabase Auth and use `auth.uid()` in
those functions instead of a user id parameter.
