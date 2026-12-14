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

## Admin accounts

Admins sign in with their wallet, with no email or password. The wallet is saved on a profile with the
`admin` role. Nobody can give themselves that role from the app: new profiles always start as backers,
and only these scripts make admins. The email is only kept for reference.

```sh
# Hosted project (service key from Project Settings → API; keep it off the browser and out of git)
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service key> \
  node supabase/add-admin.mjs <addr_test1... wallet address> "Full Name" ops@example.com

# Local database
node supabase/local/dev.mjs admin <addr_test1... wallet address> "Full Name" ops@example.com
```

To change anything in `/admin`, the admin signs in with that wallet and then chooses "Sign with wallet":

1. The browser makes a random secret and signs `Proven admin sign-in. Profile: <id>. Session: <sha256 of the secret>`
   with the wallet (CIP-30 `signData`). It sends the signature with `request_admin_login`.
2. The relayer checks the signature and that it comes from the wallet saved on the admin profile
   (`record_admin_login`). A good one opens a session for that hash for 8 hours.
3. The browser sends the secret in the `x-admin-token` header. `current_admin()` hashes it and looks the session up.

The secret never leaves the browser tab; only its hash is stored. The relayer has to be running for this
to work, and unlocking takes up to one relayer pass (about 20 seconds). Admin database functions refuse
everyone without a session. Every admin change is written to `admin_actions`, which anyone can read.
Admins cannot move money, approve campaigns or see votes. The advisor list itself lives on Cardano (the
advisor registry); the `registry_state` table is the relayer's copy of it, for display.

## Advisor requests

Anyone signed in can ask to become a staff advisor from their profile page (`request_advisor`: name, email,
and position and faculty; the wallet comes from the profile). One request per person stays open at a time.
In the admin console, **Advisors** lists the requests with those details. An admin approves with a club or
rejects with a note (`admin_review_advisor_request`). Approving gives the profile the advisor role and copies
the name and email onto it (the email only if no one else uses it). Getting into the on-chain advisor registry
is a separate step with admin wallet signatures. Like the other app functions, `request_advisor` trusts the
profile id the app sends, so a request only asks; the decision needs an admin session.
Migration: `20261214130000_advisor_requests.sql`.

## Backings paid from a wallet

`back_campaign` takes an optional `p_tx_hash`, and `backings.tx_hash` keeps it. The web app sends it when
a backing was paid from Lace (`VITE_CARDANO_PROVIDER=koios` or `VITE_BLOCKFROST_KEY` in `apps/web/.env.local`).
The database only checks that it looks like a transaction hash (64 hex characters). It does not look it up
on Cardano, so treat it as a link to the payment, not proof of it.

## Security note

Sign-in for backers, officers and advisors is a wallet check in the browser only. The browser key can
read every table but cannot write any of them directly. The write functions check their inputs, but
they trust the user id the app sends. Before real users, add Supabase Auth for everyone and use the
signed-in user in those functions instead of a user id parameter, as the admin functions already do with their wallet session.
