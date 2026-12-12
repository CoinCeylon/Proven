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

Node 22.18 or newer runs the TypeScript directly. On older Node 22, add `--experimental-strip-types`.

## How it is built

| File | What |
|---|---|
| `src/relayer.ts` | The logic: `settle` one milestone, `tick` over all open ones. No I/O of its own. |
| `src/types.ts` | The interfaces: `Votes` (Midnight), `EscrowChain` (Cardano), `AppData` (Supabase). |
| `src/adapters.ts` | Real connections: vote service client, Supabase, `dryRunChain` and `cardanoChain`. |
| `contracts/cardano/src/chain.ts` | The Cardano side: finds the escrow, builds, signs and submits. |
| `supabase/migrations/…_relayer_settlement.sql` | `begin_settlement` / `finish_settlement`, service key only. |

Milestones are matched by the app's id (`<campaign>-m<n>`) on Midnight and by number on Cardano
(milestone `n` is escrow tranche `n - 1`).

### Never paying twice

1. `prepare` builds and checks the Cardano transaction. It sends nothing. If the escrow cannot settle
   now (funding still open, no escrow, relayer wallet empty), it throws and nothing is claimed; the
   next pass tries again.
2. `begin_settlement` claims the milestone. Only one caller can claim it.
3. The transaction is signed and sent, then `finish_settlement` records it.

If the relayer stops after step 2, the milestone stays `pending` and is **not** retried
automatically. Run `pnpm start check <campaign>`: if the escrow is waiting on a later milestone or
is closed, the transaction went through, so finish it by hand with its hash.

## Cardano

`RELAYER_CHAIN=dry-run` logs the transaction it would send and returns a `dryrun-…` hash.
`RELAYER_CHAIN=cardano` settles on Preprod with the Mesh builders in `contracts/cardano`.

| Vote | Escrow | Signs |
|---|---|---|
| Passed, before the milestone deadline | `ReleaseTranche`: the club gets the milestone's percent of what was raised | relayer and advisor |
| Failed | `Refund`: every backer gets their part back, the campaign closes | relayer |
| Any, after the milestone deadline | `Refund` | relayer (as fee payer only) |

- Only campaigns that name this relayer's key and an approved advisor (`PROVEN_ADVISOR_PKHS` in
  `contracts/cardano/src/keys.ts`) are settled. A look-alike campaign with other keys is ignored.
- The club is paid at the officer wallet in Supabase that holds the club key. If none does, it is
  paid at the club key's address with no stake part.
- **Demo shortcut:** a release needs the advisor's signature. With `CARDANO_ADVISOR_MNEMONIC` set,
  the relayer signs for the advisor too. Without it, the relayer refuses releases and still refunds.
  Signing in the app (the advisor approves a pending transaction in Lace) is not built yet.
- `open` checks the escrow first: a vote only opens once funding has closed (goal reached or funding
  deadline passed) and before the milestone deadline, because the escrow could not settle it otherwise.
