# Proven

**Fund the progress, not the promise.**

Proven is a crowdfunding app for university clubs and student projects. A club splits its project into milestones. Backers' money is locked in an escrow on **Cardano** and released one milestone at a time, only when the backers vote yes. The votes are private: they run on **Midnight** with zero-knowledge proofs, so anyone can check the count but nobody can see who voted what.

Built by team Genesis Block (University of Moratuwa) for **UniHack 2026** by CoinCeylon.

> The code is on the [`dev`](https://github.com/CoinCeylon/Proven/tree/dev) branch until submission (14 Dec 2026), then it is merged into `main`.

## How it works

1. **Create:** the club and its staff advisor create a campaign. The escrow mints a one-off campaign token and records the goal, the milestones (percent of the money each) and their deadlines.
2. **Back:** backers send tADA to the escrow until the goal is reached or the funding deadline passes.
3. **Prove:** when a milestone is done, the club uploads evidence and the advisor signs it. That opens a vote.
4. **Vote:** each backer votes approve or reject on Midnight. The vote proves they are a backer without revealing which one, and a nullifier stops anyone voting twice.
5. **Settle:** the relayer reads the closed vote. If at least 60% of backers approved, it releases that milestone's share to the club. If not, every backer is refunded their share of what is left.

```
 backers ──tADA──► Cardano escrow (Aiken) ──tranche──► club
                         ▲
                         │ ReleaseTranche / Refund
                         │
                      relayer ◄──── vote result ──── Midnight vote (Compact, zk)
                         │                                  ▲
                         ▼                                  │ private votes
                  Supabase (app data) ◄────────► web app (PWA) ◄── backers
```

## What is in this repo

| Folder | What | Stack |
|---|---|---|
| [`apps/web`](https://github.com/CoinCeylon/Proven/tree/dev/apps/web) | The app: discover campaigns, back, follow milestones, vote, club and advisor screens | React, Vite, PWA |
| [`contracts/cardano`](https://github.com/CoinCeylon/Proven/blob/dev/contracts/cardano/README.md) | Escrow validator and transaction builders | Aiken (Plutus V3), Mesh SDK |
| [`contracts/midnight`](https://github.com/CoinCeylon/Proven/blob/dev/contracts/midnight/README.md) | Private milestone vote contract and its HTTP vote service | Compact, Midnight.js |
| [`services/relayer`](https://github.com/CoinCeylon/Proven/blob/dev/services/relayer/README.md) | Carries a closed Midnight vote to the Cardano escrow, never paying twice | Node.js, TypeScript |
| [`supabase`](https://github.com/CoinCeylon/Proven/blob/dev/supabase/README.md) | Database schema, row-level security, settlement functions, demo seed | Postgres (Supabase) |

## Status (10 Dec 2026)

| Part | Status |
|---|---|
| Cardano escrow | ✅ Works on Preprod: create, back, release and refund, with real transactions ([last run](https://github.com/CoinCeylon/Proven/blob/dev/contracts/cardano/README.md#last-preprod-run-9-dec-2026-npm-run-e2e)) |
| Midnight vote | ✅ Works with real zero-knowledge proofs on a local Midnight network |
| Web app | ✅ 8 screens, saves to Supabase, live Midnight voting when the vote service is set |
| Relayer | ✅ Settles closed votes; Cardano side is a dry run until it is wired to the escrow builders |
| Lace wallet | 🚧 In review ([#20](https://github.com/CoinCeylon/Proven/pull/20)) |
| End-to-end on testnets | 🚧 In progress |

Testnet only. Not audited.

## Run it

Each part has its own README with full details. The quickest way to see the app:

```sh
cd apps/web
pnpm install
pnpm dev            # http://localhost:5173, runs on built-in demo data
```

To use real data and real votes, fill in `apps/web/.env.local` (see [`.env.example`](https://github.com/CoinCeylon/Proven/blob/dev/apps/web/.env.example)):

| Variable | What |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | A Supabase project, or the local database: `node supabase/local/dev.mjs setup` |
| `VITE_VOTE_SERVICE_URL` | The Midnight vote service: `cd contracts/midnight && yarn serve` |

Other parts:

```sh
# Cardano escrow: tests, and the full lifecycle on Preprod (needs contracts/.env)
cd contracts/cardano && npm install && npm test && npm run e2e

# Midnight vote: local network, compile, tests
cd contracts/midnight && yarn install && yarn compile && yarn env:up && yarn test:local && yarn env:down

# Relayer: settle every closed vote
cd services/relayer && pnpm install && pnpm start watch
```

## Trust and limits

- **Who can move money:** a release needs the relayer and the staff advisor to sign. Refunds after a failed vote need both too; after a missed milestone deadline anyone can trigger a refund, and the money can only go to the backers.
- **Missing the goal is not a refund:** the club still receives its percentage of what was raised.
- **Backers per campaign:** a refund pays every backer in one transaction, so a campaign can only hold as many backers as fit in one transaction.
- **The organizer key on Midnight** can register backers and open or close votes. It cannot see or change votes.

## Team

Genesis Block, University of Moratuwa: Nimsara (Midnight, relayer, app data), Anjana (Cardano escrow), Trishan (web app).
