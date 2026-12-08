# Relayer (R1)

Carries a closed Midnight milestone vote to the Cardano escrow:

```
vote closed on Midnight ──► claim the milestone in Supabase (once)
                        ──► Cardano: ReleaseTranche (passed) or Refund (failed)
                        ──► record the Cardano tx; the app shows "Milestone N approved" / "refunds open"
```

The Midnight transaction that closed the vote (`closeTxHash` from the vote service) goes into the
escrow's `ReleaseTranche { midnight_tx_id }` redeemer, so anyone can match the release to the vote.

## Run

```sh
cp .env.example .env        # fill in the Supabase service key and the vote service admin token
pnpm install
pnpm start watch            # settle every closed vote, checking every 15 s
pnpm start close compsoc-hackathon-2027 m1   # close the vote now, then settle it (demo)
pnpm test
```

## How it is built

| File | What |
|---|---|
| `src/relayer.ts` | The logic: `settle` one milestone, `tick` over all open ones. No I/O of its own. |
| `src/types.ts` | The interfaces: `Votes` (Midnight), `EscrowChain` (Cardano), `AppData` (Supabase). |
| `src/adapters.ts` | Real connections: vote service client, Supabase, and `dryRunChain`. |
| `supabase/migrations/…_relayer_settlement.sql` | `begin_settlement` / `finish_settlement`, service key only. |

### Never paying twice

Settlement is two steps. `begin_settlement` claims the milestone before any Cardano transaction is
sent, and only one caller can claim it. If the relayer stops after sending but before
`finish_settlement`, the milestone stays `pending` and is **not** retried automatically: check the
escrow on Cardano, then finish it by hand.

## Cardano: what is still to plug in

`RELAYER_CHAIN=dry-run` logs the transaction it would send and returns a `dryrun-…` hash, so the whole
flow works in the app today. The real escrow transactions come from the Mesh builders (C3). They only
need to implement:

```ts
interface EscrowChain {
  readonly name: string;
  releaseTranche(req: { campaignId: string; milestoneId: string; midnightTxId: string }): Promise<{ txHash: string }>;
  refund(req: { campaignId: string; milestoneId: string; midnightTxId: string }): Promise<{ txHash: string }>;
}
```

Signing: `ReleaseTranche` needs the relayer key plus the club **or** advisor key. Until the advisor
co-signs in Lace (A4), the relayer signs with the relayer and club keys.
