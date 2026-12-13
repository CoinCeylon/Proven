# Proven

**Fund the progress, not the promise.**

Proven is a crowdfunding app for university clubs and student projects. A club splits its project into milestones. Backers' money is locked in an escrow on **Cardano** and released one milestone at a time, only when the backers vote yes. The votes are private: they run on **Midnight** with zero-knowledge proofs, so anyone can check the count but nobody can see who voted what.

Built by team Genesis Block (University of Moratuwa) for **UniHack 2026** by CoinCeylon.

> The code is on the [`dev`](https://github.com/CoinCeylon/Proven/tree/dev) branch until submission (14 Dec 2026), then it is merged into `main`.

**Live app:** https://proven-mauve.vercel.app. Pick a demo account (backer, club treasurer, staff advisor, auditor) on the sign-in screen. The live app saves to Supabase; its voting is the demo version, because the Midnight vote service runs on a local Midnight network (see [Status](#status-13-dec-2026)).

## How it works

1. **Create:** the club sends the campaign to its staff advisor, who approves it in the app before backers can see it. The club and the advisor both sign the escrow's creation: it mints a one-off campaign token and records the goal, the milestones (percent of the money each) and their deadlines.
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

## Status (13 Dec 2026)

| Part | Status |
|---|---|
| Cardano escrow | ✅ Works on Preprod: create, back, release and refund, with real transactions |
| Midnight vote | ✅ Works with real zero-knowledge proofs on a local Midnight network |
| Relayer | ✅ Settles closed votes on Cardano Preprod: releases and refunds, never paying twice |
| Web app | ✅ Live on Vercel, saves to Supabase; advisors approve new campaigns in an Approvals tab; live Midnight voting when the vote service is set |
| End-to-end | ✅ App → Midnight vote → relayer → Cardano, run on 13 Dec 2026 ([transactions below](#end-to-end-run-on-preprod-13-dec-2026)) |
| Lace wallet | 🚧 Built, waiting for a test with a real wallet ([#20](https://github.com/CoinCeylon/Proven/pull/20)) |

Testnet only. Not audited.

### End-to-end run on Preprod (13 Dec 2026)

One app campaign, "Code Camp for Rural Schools": goal 20 tADA, two milestones (40% and 60%), two backers. Milestone 1 passed and was paid to the club; milestone 2 failed and the rest went back to the backers. Every Cardano step below is a real Preprod transaction; the votes ran on a local Midnight network with real zero-knowledge proofs (about 20 s per vote).

| Step | What happened | Transaction |
|---|---|---|
| Approve | The staff advisor approved the campaign in the app | (Supabase) |
| Create | Campaign token minted and escrow opened, signed by the club and the advisor | [a4a45871…](https://preprod.cardanoscan.io/transaction/a4a45871ee860429d00482742587bcbb33d06431bf7856001132f9e16644a953) |
| Back | Backer A locked 10 tADA and registered privately on Midnight | [de8cff6e…](https://preprod.cardanoscan.io/transaction/de8cff6ee00d62d54b8eca2e27474d2f7dfa713b3893dce77e442a2edd491ec8) |
| Back | Backer B locked 10 tADA: goal reached, funding closed | [b7bc8e9e…](https://preprod.cardanoscan.io/transaction/b7bc8e9eb4eac530509aff473887e80335abd1ee918fccb3bc0c0fb3da2399c3) |
| Vote 1 | Evidence submitted and co-signed; 2 approve, 0 reject, each with a zk proof | Midnight `8e5c2147…` |
| Release | The relayer paid milestone 1 (40%, 8 tADA) to the club, signed by the relayer and the advisor | [933a513e…](https://preprod.cardanoscan.io/transaction/933a513e0bdb84829552c1fb3d6205b68c19c0af66099d6d742b718a87fa8667) |
| Vote 2 | 0 approve, 2 reject | Midnight `07e21e05…` |
| Refund | The relayer refunded both backers and closed the escrow | [4cd73883…](https://preprod.cardanoscan.io/transaction/4cd73883990de88e84fe476b73d0aeda16c1c036dd6e6190f82fe6033e6fe19b) |

The app's database recorded each settlement with its Midnight and Cardano transaction hashes. The relayer refused to open the second vote until Cardano had confirmed the first release.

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

- **Who can move money:** a release needs the relayer and the staff advisor to sign. A refund after a failed vote needs the relayer; after a missed milestone deadline anyone can trigger a refund. Either way the money can only go to the backers.
- **Missing the goal is not a refund:** the club still receives its percentage of what was raised.
- **Backers per campaign:** at most 40, so a refund always pays every backer in one transaction.
- **One backer, one vote:** a milestone passes when at least 60% of all registered backers approve, whatever each one gave. Not voting counts against.
- **The organizer key on Midnight** can register backers and open or close votes. It cannot see or change votes.
- **The vote service sees the backer's key:** today the browser sends it to the vote service, which builds the proof. The votes are anonymous on-chain, but whoever runs the service could link a vote to a backer. Building the proof on the backer's own device is the next step.
- **Demo shortcuts:** the relayer also holds the advisor's key so it can sign releases; the advisor approves campaigns in the app, not yet in Lace.

## Team

Genesis Block, University of Moratuwa: Nimsara (Midnight, relayer, app data), Anjana (Cardano escrow), Trishan (web app).
