# Relayer (R1)

Carries a closed Midnight milestone vote to the Cardano escrow:

```
vote closed on Midnight ──► build and check the Cardano transaction (sends nothing)
                        ──► claim the milestone in Supabase (once)
                        ──► Cardano: ReleaseTranche (passed) or Refund (failed or late)
                        ──► record the Cardano tx; the app shows "Milestone N approved" / "rejected"
```

The Midnight transaction that closed the vote (`closeTxHash` from the vote service) goes into the
escrow's `ReleaseTranche { midnight_ref }` or `Refund { midnight_ref }` redeemer, so anyone can match
the Cardano transaction to the vote.

## Run

```sh
cp .env.example .env        # fill in the Supabase service key and the vote service admin token
pnpm install
(cd ../../contracts/cardano && npm install)   # only for RELAYER_CHAIN=cardano
pnpm start watch            # settle every closed vote, checking every 15 s
pnpm start open compsoc-hackathon-2027 compsoc-hackathon-2027-m1    # open the vote (refused while funding is open)
pnpm start close compsoc-hackathon-2027 compsoc-hackathon-2027-m1   # close the vote now, then settle it (demo)
pnpm start check compsoc-hackathon-2027      # where the escrow stands
pnpm test
```

`watch` and `once` also run the admin console jobs on every pass (see below).

Node 22.18 or newer runs the TypeScript directly. On older Node 22, add `--experimental-strip-types`.

## How it is built

| File | What |
|---|---|
| `src/relayer.ts` | The logic: `settle` one milestone, `tick` over all open ones. No I/O of its own. |
| `src/types.ts` | The interfaces: `Votes` (Midnight), `EscrowChain` (Cardano), `AppData` (Supabase). |
| `src/ops.ts` | The admin console jobs: heartbeat, wallet checks, the registry mirror, registry changes and admin requests. |
| `src/adapters.ts` | Real connections: vote service client, Supabase, `supabaseOps`, `dryRunChain` and `cardanoChain`. |
| `contracts/cardano/src/chain.ts` | The Cardano side: finds the escrow, builds, signs and submits. |
| `supabase/migrations/…_relayer_settlement.sql` | `begin_settlement` / `finish_settlement`, service key only. |
| `supabase/migrations/…_admin_console.sql`, `…_admin_wallet_login.sql` | The admin console tables, wallet sign-in sessions and the relayer's functions for them, service key only. |

Milestones are matched by the app's id (`<campaign>-m<n>`) on Midnight and by number on Cardano
(milestone `n` is escrow tranche `n - 1`).

### Never paying twice

1. `prepare` builds and checks the Cardano transaction. It sends nothing. If the escrow cannot settle
   now (funding still open, no escrow, relayer wallet empty), it throws and nothing is claimed; the
   next pass tries again.
2. `begin_settlement` claims the milestone. Only one caller can claim it.
3. The transaction is signed and sent, then `finish_settlement` records it.

If the relayer stops after step 2, the milestone stays `pending` and is **not** retried
automatically. The admin console flags it after 10 minutes. An admin asks the relayer to re-check
the escrow: if the escrow is waiting on a later milestone or is closed, the transaction went through,
and the admin records its hash; if not, the admin reopens the milestone and the next pass settles it.
`pnpm start check <campaign>` shows the same from the command line.

## Cardano

`RELAYER_CHAIN=dry-run` logs the transaction it would send and returns a `dryrun-…` hash.
`RELAYER_CHAIN=cardano` settles on Preprod with the Mesh builders in `contracts/cardano`.

| Vote | Escrow | Signs |
|---|---|---|
| Passed, before the milestone deadline | `ReleaseTranche`: the club gets the milestone's percent of what was raised | relayer and advisor |
| Failed | `Refund`: every backer gets their part back, the campaign closes | relayer |
| Any, after the milestone deadline | `Refund` | relayer (as fee payer only) |

- Only campaigns that name this relayer's key are settled. The escrow only creates campaigns whose
  advisor is in the advisor registry and whose relayer is the registry's relayer, so the relayer key
  must be the one in the registry.
- The club is paid at the officer wallet in Supabase that holds the club key. If none does, it is
  paid at the club key's address with no stake part.
- **Demo shortcut:** a release needs the advisor's signature. With `CARDANO_ADVISOR_MNEMONIC` set,
  the relayer signs for the advisor too. Without it, the relayer refuses releases and still refunds.
  Signing in the app (the advisor approves a pending transaction in Lace) is not built yet.
- `open` checks the escrow first: a vote only opens once funding has closed (goal reached or funding
  deadline passed) and before the milestone deadline, because the escrow could not settle it otherwise.

## Admin console jobs (`src/ops.ts`)

Each pass of `watch` or `once` runs these steps after settling. One failing step does not stop the
others, and the heartbeat is always written, with the last error, so the console shows it.

| Step | What |
|---|---|
| Heartbeat | Relayer wallet balance and collateral, the vote service `/health`, campaigns past a milestone deadline (`relayer_status`). |
| Wallet checks | Checks each advisor's or admin's signed challenge (CIP-30 `signData`) and that the key matches the address. Only then is the key linked to the profile. |
| Admin sign-ins | Checks the wallet signature an admin sends to unlock the console and that it comes from the wallet saved on the admin profile, then opens an 8-hour session. |
| Registry mirror | Reads the registry UTxO from Cardano into `registry_state`, for display and for the approval guard. |
| Registry changes | Builds the transaction for a proposed change, waits for the admins' Lace signatures, signs as fee payer and sends it, then marks it done once the registry shows it. Unsigned changes expire after 25 minutes. |
| Admin requests | Re-check a pending settlement, refund a campaign past a milestone deadline, open a vote, close a vote and settle it. |

With `RELAYER_CHAIN=dry-run` the Cardano steps are skipped, and requests that need Cardano fail
with a message saying so. The vote service admin token never leaves the relayer: the console only
writes requests to Supabase.
