# Proven

**Fund the progress, not the promise.**

Crowdfunding for university clubs where backers' money waits in a Cardano escrow and is paid out one milestone at a time, only after the backers vote yes, in private.

> Built by team Genesis Block (University of Moratuwa) for **UniHack 2026** by CoinCeylon. Runs on Cardano **Preprod** and a standalone **Midnight** network on our server. Testnet only.

## For judges

| | |
|---|---|
| 🎬 **Demo video (4 min)** | https://drive.google.com/file/d/1UUyt_Z6KWPNv-oKOeS0-4qDIEzhZDIK2/view?usp=sharing (backup copy in the repo: [`docs/demo-video.mp4`](docs/demo-video.mp4)) |
| 🌐 **Live app** | https://proven-mauve.vercel.app |
| 🔒 **Midnight vote service** | https://89-167-36-214.sslip.io/health (our server; also runs the relayer) |
| 📄 **Adoption brief** | [`docs/adoption-brief.md`](docs/adoption-brief.md) |
| ⛓️ **Preprod proof** | [release tx](https://preprod.cardanoscan.io/transaction/933a513e0bdb84829552c1fb3d6205b68c19c0af66099d6d742b718a87fa8667) · [refund tx](https://preprod.cardanoscan.io/transaction/4cd73883990de88e84fe476b73d0aeda16c1c036dd6e6190f82fe6033e6fe19b) · [all transactions](#end-to-end-run-on-preprod) |

![Proven](docs/cover.png)

**Live app:** https://proven-mauve.vercel.app. Sign in with a Lace or Eternl wallet on **Preprod** (no email, no password). It is a PWA: on a phone, add it to the home screen.

**Proof it works:** a full campaign ran end to end on Preprod: created, backed by two wallets, milestone 1 voted through on Midnight and [released to the club](https://preprod.cardanoscan.io/transaction/933a513e0bdb84829552c1fb3d6205b68c19c0af66099d6d742b718a87fa8667), milestone 2 voted down and [refunded to the backers](https://preprod.cardanoscan.io/transaction/4cd73883990de88e84fe476b73d0aeda16c1c036dd6e6190f82fe6033e6fe19b). [All transactions below](#end-to-end-run-on-preprod).

| Landing | Discover | Campaign | Private vote |
|---|---|---|---|
| ![](docs/screens/1-landing.png) | ![](docs/screens/2-discover.png) | ![](docs/screens/3-campaign.png) | ![](docs/screens/4-vote.png) |

The app screens show the seeded demo campaigns.

---

## The problem

Student clubs raise money from students, staff and alumni for hackathons, competitions and research. The money usually goes to one person's account up front, and backers find out how it was spent, if at all, after the event.

So backers give less, and good clubs pay for the few that misuse funds. The usual fixes are a staff member signing every expense or a spreadsheet after the fact, which are slow and easy to skip. Neither lets the people who paid decide whether the club delivered.

## What Proven does

A club splits its project into milestones, each worth a share of the money. Backers' tADA sits in an escrow on Cardano. When a milestone is done, the club uploads evidence, its staff advisor co-signs it, and the backers vote. Only a yes vote releases that milestone's share; a no vote refunds what is left.

| Role | Who | What they do |
|---|---|---|
| Backer | Anyone with a Preprod wallet | Backs campaigns, reviews evidence, votes in private |
| Club treasurer | A club officer | Creates campaigns, uploads milestone evidence, opens votes |
| Staff advisor | A university staff member on the advisor registry | Approves campaigns, co-signs the escrow and each milestone's evidence |
| Admin | The Proven team | Keeps the advisor registry, watches the relayer; cannot move money or see votes |
| Auditor | Read-only | Follows the money trail and contributor ledger |

1. **Create:** the treasurer drafts a campaign. The staff advisor approves it, and both sign the escrow's creation in their wallets. It mints a one-off campaign token and records the goal, the milestones and their deadlines.
2. **Back:** backers pay tADA (at least 10) into the escrow until the goal or the funding deadline.
3. **Prove:** the treasurer uploads receipts and photos. Each file is stored under its own SHA-256, the milestone's evidence hash covers the whole set, and the advisor co-signs that exact hash.
4. **Vote:** backers vote approve or reject on Midnight with a zero-knowledge proof. It proves they are a backer without showing which one, and a nullifier stops a second vote.
5. **Settle:** the relayer reads the closed vote. At least 60% of registered backers approving releases the milestone's share to the club, with the evidence hash in the transaction. Otherwise every backer gets their share of what is left.

### Why backers can trust it

- **No one can take the money.** A release needs both the relayer's and the staff advisor's signatures, and the escrow only pays the club's address. A refund can only go to the backers. After a missed deadline, anyone can trigger the refund.
- **Advisors are on-chain.** The list of staff advisors is a Cardano registry the escrow reads. A campaign with an advisor who is not on it cannot be created. Changes need the admins' wallet signatures and are public transactions.
- **Evidence cannot be swapped.** Files are named by their hash and cannot be overwritten. The advisor signs the set's hash, a changed set needs a new signature, and the vote opens only on the signed set.
- **Votes are private.** Each vote is a zero-knowledge proof on Midnight. The count is public, but not who voted how. The app's database stores only *that* someone voted, never their choice.
- **A backing counts only once Cardano shows it.** Wallet users must send the transaction that paid, each transaction counts once, and the relayer checks it on Preprod: an escrow output with the campaign's token and id that lists the backer's key. Anything else, or a transaction that never appears, is taken back out.
- **The wallet is the account.** Signing in is a wallet signature, checked on the server by an Edge Function (COSE_Sign1, Ed25519, and the key must be the address's payment key). It opens a session, and every database function checks the user it acts for against that session.
- **Personal data stays private.** Emails and advisor requests are readable only through admin-only functions, not with the app's public key.

---

## How it works

```
                 Lace / Eternl (CIP-30)
                        │ sign in, pay, co-sign
                        ▼
   backers ──► web app (React PWA, Vercel) ──────────────► Supabase
                 │            │                             Postgres: campaigns, sessions,
                 │ tADA       │ private vote                 evidence drafts, settlement state
                 ▼            ▼                             Storage: evidence files (by hash)
   Cardano escrow (Aiken)   Midnight vote (Compact, zk)     Edge Function: wallet-sign-in
     ▲   advisor registry          │
     │                             │ closed vote
     └──── release / refund ◄── relayer (Node) ◄────────────┘
```

| Step | Where | What happens |
|---|---|---|
| Sign in | `apps/web`, `supabase/functions/wallet-sign-in` | The wallet signs a message naming a fresh session token; the Edge Function checks it and opens a 7-day session |
| Create | `contracts/cardano/src/builders.ts` | Club and advisor sign; the escrow mints the campaign token, checking the advisor against the registry |
| Back | `apps/web/src/lib/cardano` | The backer's wallet pays into the escrow and the campaign datum records the backing |
| Evidence | `supabase/migrations/…evidence_storage.sql` | Files go to Storage under their hash; the database computes the evidence hash; the advisor co-signs it |
| Vote | `contracts/midnight` | Each backer's vote is a zk proof on the vote contract; nullifiers stop double votes |
| Settle | `services/relayer` | Reads the closed vote, builds the release or refund, never pays a milestone twice |

## Status (14 Dec 2026)

| Part | Status |
|---|---|
| Cardano escrow (v6, with the advisor registry) | ✅ Deployed on Preprod: [registry deploy](https://preprod.cardanoscan.io/transaction/8d47400e056cd0b2c3509629ea6087362e0e4b00a1fb1edc1a65f8f6d5fa9ff5), escrow `addr_test1wzm896sx6zxa44a9chgqadxld2trfvu423f723vdr3fyvsqekadc0` |
| Midnight vote | ✅ Real zero-knowledge proofs on a standalone Midnight network; the live app votes through the vote service on our server |
| Relayer | ✅ Settles closed votes on Preprod: releases and refunds, never paying twice |
| Web app | ✅ Live on Vercel: landing page, light and dark themes, wallet sign-in, campaigns, evidence upload, voting, dashboards |
| Wallet sessions | ✅ Server-checked wallet signature; the database acts only for the signed-in wallet |
| Evidence storage | ✅ Files in Supabase Storage by SHA-256; advisor co-signs the set's hash |
| Admin console | ✅ `/admin`: wallet sign-in, advisor requests, advisor registry changes, relayer health, activity log |
| End-to-end | ✅ App → Midnight vote → relayer → Cardano, run on 13 Dec 2026 with escrow v5 ([below](#end-to-end-run-on-preprod)) |

### End-to-end run on Preprod

One campaign, "Code Camp for Rural Schools": goal 20 tADA, two milestones (40% and 60%), two backers. Every Cardano step is a real Preprod transaction (escrow v5, the version before the advisor registry). The votes ran on a local Midnight network with real zero-knowledge proofs, about 20 s per vote.

| Step | What happened | Transaction |
|---|---|---|
| Approve | The staff advisor approved the campaign in the app | (Supabase) |
| Create | Campaign token minted and escrow opened, signed by the club and the advisor | [a4a45871…](https://preprod.cardanoscan.io/transaction/a4a45871ee860429d00482742587bcbb33d06431bf7856001132f9e16644a953) |
| Back | Backer A locked 10 tADA and registered privately on Midnight | [de8cff6e…](https://preprod.cardanoscan.io/transaction/de8cff6ee00d62d54b8eca2e27474d2f7dfa713b3893dce77e442a2edd491ec8) |
| Back | Backer B locked 10 tADA: goal reached, funding closed | [b7bc8e9e…](https://preprod.cardanoscan.io/transaction/b7bc8e9eb4eac530509aff473887e80335abd1ee918fccb3bc0c0fb3da2399c3) |
| Vote 1 | Evidence co-signed; 2 approve, 0 reject, each with a zk proof | Midnight `8e5c2147…` |
| Release | Milestone 1 (40%, 8 tADA) paid to the club, signed by the relayer and the advisor | [933a513e…](https://preprod.cardanoscan.io/transaction/933a513e0bdb84829552c1fb3d6205b68c19c0af66099d6d742b718a87fa8667) |
| Vote 2 | 0 approve, 2 reject | Midnight `07e21e05…` |
| Refund | Both backers refunded and the escrow closed | [4cd73883…](https://preprod.cardanoscan.io/transaction/4cd73883990de88e84fe476b73d0aeda16c1c036dd6e6190f82fe6033e6fe19b) |

The database recorded each settlement with its Midnight and Cardano hashes. The relayer would not open the second vote until Cardano had confirmed the first release.

---

## Repository layout

```
apps/web/            React + Vite PWA: landing, discover, campaigns, evidence, voting, dashboards, /admin
contracts/cardano/   Aiken escrow and advisor registry (Plutus V3), Mesh transaction builders
contracts/midnight/  Compact vote contract and its HTTP vote service
services/relayer/    Carries closed Midnight votes to the Cardano escrow; checks admin sign-ins
supabase/            Migrations (schema, row-level security, sessions, evidence), Edge Function, seed
docs/                Cover and screenshots
```

## Running it

**Requirements:** Node 22, pnpm, a Preprod wallet (Lace or Eternl) with test ADA from the [Cardano faucet](https://docs.cardano.org/cardano-testnets/tools/faucet).

```sh
# 1. The web app on built-in demo data (no accounts needed)
cd apps/web && pnpm install && pnpm dev     # http://localhost:5173

# 2. Real data: fill apps/web/.env.local from .env.example
#    VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY   a Supabase project (supabase db push; functions deploy wallet-sign-in)
#    VITE_CARDANO_PROVIDER=koios                 read Preprod through Koios (or set a Blockfrost key)
#    VITE_VOTE_SERVICE_URL                       the Midnight vote service (step 3)
#    VITE_TEST_ACCOUNTS=on                       local only: demo accounts without a wallet

# 3. Midnight vote: local network, compile, serve
cd contracts/midnight && yarn install && yarn compile && yarn env:up && yarn serve

# 4. Relayer: settle every closed vote (needs services/relayer/.env)
cd services/relayer && pnpm install && pnpm start watch
```

### Tests

```sh
cd apps/web && pnpm test              # 76 tests: screens, sign-in, roles, evidence, voting
cd contracts/cardano && pnpm test     # 57 tests: escrow, registry, lifecycle
cd services/relayer && pnpm test      # 21 tests: settlement, never paying twice
cd contracts/midnight && yarn test:local
```

The full Preprod lifecycle: `cd contracts/cardano && npm run e2e` (needs `contracts/.env` with a funded test wallet).

## Honest limitations

- **Testnet only, not audited.**
- **Midnight is a standalone network, not Midnight's public testnet.** It runs in Docker on our server with the vote service in front of it. Moving to the public testnet is a configuration change (`MIDNIGHT_NETWORK`).
- **The relayer runs on one team server.** Settlement, payment checks and admin sign-in need it running; there is no fallback if that server is down.
- **The payment check reads outputs only.** A wallet already listed as a backer could claim a later escrow transaction it did not pay for. Next: also check the transaction's inputs and redeemer.
- **The relayer holds the advisor's key** so it can sign releases. Next: the advisor signs each release in their own wallet, as they already do for campaign creation.
- **The vote service sees each voter's secret key** to build the proof. Votes are anonymous on-chain, but whoever runs the service could link them. Next: build the proof on the voter's device.
- **Some numbers come from the app, not the chain:** campaign totals, contributor counts and the vote percentages shown are what the app recorded. The escrow and the Midnight count are what actually decide payments. Next: the relayer writes totals from the escrow datum and the vote service's count.
- **Votes are opened and closed by hand,** and deadline refunds need someone to trigger them.
- **Evidence files are public** to anyone with the link, by design (backers review them), so they must not hold personal details.
- **Test accounts** (four made-up people) can act without a wallet, for local demos. They are off on the live app.
- **Amounts are shown in rupees** at today's rate while the chain holds lovelace.

## Roadmap

- Advisor signs releases in their wallet; the relayer holds no advisor key
- The relayer opens and closes votes and registers backers from confirmed deposits
- Totals and vote counts read from Cardano and Midnight
- Hosted relayer and vote service on HTTPS, Midnight testnet
- Proofs built on the voter's device

## License

Apache 2.0. See [LICENSE](LICENSE).

Illustrations: [Notionists](https://www.dicebear.com/styles/notionists/) by Zoish (CC0 1.0), via DiceBear. Demo video music: "Inspired" by Kevin MacLeod (incompetech.com), licensed under [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/).

## Team

Genesis Block, University of Moratuwa: Nimsara (Midnight, relayer, app data), Anjana (Cardano escrow, admin console), Trishan (web app).
