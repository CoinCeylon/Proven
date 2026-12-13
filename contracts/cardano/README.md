# Proven escrow (Cardano)

The escrow holds backers' test ADA for a campaign and pays it out one milestone at a time. It is an Aiken validator (`validators/escrow.ak`) with TypeScript transaction builders on Mesh (`src/`). A second validator, the advisor registry (`validators/registry.ak`), lists the staff advisors who may co-sign a new campaign.

## How the escrow works

Each campaign is one UTxO at the script address. It holds the money, the rules (the datum) and a campaign token. The same validator mints the token, so its policy id is the script hash. A UTxO without a token is not a campaign and can never be spent.

| Action | Who signs | What the validator checks |
|---|---|---|
| Create (mint `CreateCampaign { seed }`) | Club **and** advisor | The advisor registry is a reference input, the advisor is in its list and the relayer is its relayer. The seed UTxO is spent, so the token name `blake2b_256(cbor(seed))` is unique. Exactly one token goes to the escrow with exactly the deposit and a fresh datum: milestone 1, no backers, milestone percents add up to 100, one deadline per milestone, all after the funding deadline and rising. The tx ends before the funding deadline. |
| `Contribute { backer, amount }` | The backer | `amount` is at least 10 tADA and does not take the total past the goal; the last backer may give less to fill the goal exactly. The tx ends before the funding deadline. At most 40 backers: once the list is full, only backers already on it may add more. `amount` is added to the backer's entry (or a new entry is appended) and nothing else in the datum changes. The escrow keeps its token and its value plus `amount`. |
| `ReleaseTranche { midnight_ref }` | Relayer **and** advisor | `midnight_ref` is not empty, someone backed the campaign, and funding is closed: the goal is reached, or the tx starts after the funding deadline. The club receives the milestone's percent of what was raised (`raised × percent / 100`). The rest stays locked with `current_tranche + 1`. The last milestone pays everything and burns the token. |
| `Refund { midnight_ref }` | The relayer after a failed vote, or anyone once the current milestone deadline has passed | Every backer receives at least `given × locked / raised` at their own address, and the token is burned. With no backers, the club signs and takes the deposit back. |

Every action allows only one escrow input per transaction, so two campaigns cannot share one payout.

### Funding

- Contributions are open from creation until the goal is reached or the funding deadline passes, whichever comes first. The total never goes past the goal.
- Milestones are released only after funding closes, so every backer is in before any money moves.
- Missing the goal never refunds anyone. The campaign goes on, and each milestone pays its percent of what was raised.
- A refund splits everything locked by the amount each backer gave. The club's deposit is part of what is locked.
- A campaign takes at most 40 backers, so one refund transaction can pay them all (about half of a transaction's memory and step limits).
- Example: goal 100, milestones 30/40/30. A gives 30 and B gives 20, and the deadline passes, so funding closes at 50. Milestone 1 pays 15. If milestone 2 fails, 35 plus the deposit is split 30 : 20. Had they reached 100, funding would have closed at once and milestone 1 would pay 30.

### Datum

```
EscrowDatum {
  campaign_id: ByteArray          -- the web app slug, as UTF-8 bytes
  club_pkh, advisor_pkh, relayer_pkh: VerificationKeyHash
  goal: Int                       -- lovelace, contributions stop here
  funding_deadline: Int           -- POSIX ms, contributions close if the goal is not reached first
  tranches: List<Int>             -- percent per milestone, adding up to 100
  deadlines: List<Int>            -- POSIX ms, one per milestone
  deposit: Int                    -- lovelace locked by the club at creation
  current_tranche: Int            -- next milestone to release, 0-based
  backers: List<(Address, Int)>   -- refund address and lovelace given
}
```

### Advisor registry

The registry is one UTxO at its own script address, holding a one-time token named `registry`. Its policy id is the registry script hash, and the escrow is compiled with that policy id as its parameter (escrow v6). So the escrow address depends on which registry was deployed: `deployments/preprod.json` records the registry seed, and `src/blueprint.ts` applies the parameters.

```
RegistryDatum {
  admins: List<VerificationKeyHash>    -- who may change the list
  threshold: Int                       -- how many admins must sign a change
  relayer: VerificationKeyHash         -- the team relayer every campaign must name
  advisors: List<VerificationKeyHash>  -- staff advisors who may co-sign a new campaign
}
```

| Action | Who signs | What the validator checks |
|---|---|---|
| Deploy (mint) | Whoever spends the seed | The seed UTxO is spent and exactly one `registry` token is minted. It goes to the registry address with nothing else but ADA and a valid datum: `1 <= threshold <= admins`, 28-byte keys, no duplicates. The token can never be burned. |
| Update (spend) | `threshold` of the current admins | The only registry input holds the token, and exactly one output goes back to the same address with the token and a valid new datum. Nothing is minted under the registry policy. |

The escrow only reads the registry when a campaign is created. Removing an advisor stops new campaigns with them; campaigns already created still release and refund as before.

The web app's admin console proposes changes, the admins sign them in Lace, and the relayer builds and sends the transaction (`prepareRegistryChange` and `submitWithWitnesses` in `src/chain.ts`). `npm run registry` does the same from the command line with the demo admin key.

### Trust notes

- The relayer carries the Midnight vote result to Cardano. It cannot release money alone: the staff advisor must co-sign. It can refund alone, but a refund only pays the backers.
- Deposits are public on Cardano, like any payment. Midnight hides who voted and how.
- A campaign can only be minted with an advisor from the registry and the registry's relayer, so a look-alike campaign with someone else's keys cannot exist at the escrow address. Only the registry admins' wallets can change the list, and every change is a public transaction. The database keeps a copy for display only. Store the token name from `buildCreateCampaignTx` too.
- A ledger output needs about 1 tADA. When a release or a backer's refund is smaller, the builder pays the minimum and the wallet building the tx covers the difference. The validator only checks that nobody gets less than their part.

## TypeScript API (`src/index.ts`)

Builders return **unsigned** transaction CBOR. They work with a CIP-30 browser wallet (Mesh `BrowserWallet`) and with Node's `MeshWallet`. The sources import each other with `.ts` extensions, so Vite, `tsx` and plain Node (type stripping) can all load them.

```ts
import { BlockfrostProvider } from "@meshsdk/core";
import { buildContributeTx, findCampaign } from "../../contracts/cardano/src/index.ts";

const provider = new BlockfrostProvider(BLOCKFROST_PREPROD_KEY);
const campaign = await findCampaign(provider, "compsoc-hackathon-2027"); // trusted keys only
const { unsignedTx } = await buildContributeTx(
  {
    fetcher: provider,
    evaluator: provider,
    walletUtxos: await wallet.getUtxos(),
    changeAddress: await wallet.getChangeAddress(),
  },
  { campaign, backerAddress: await wallet.getChangeAddress(), lovelace: 10_000_000n }
);
const txHash = await wallet.submitTx(await wallet.signTx(unsignedTx, true));
```

| Function | Built by | Signed by |
|---|---|---|
| `buildCreateCampaignTx` (takes `registry` from `findRegistry`, returns `tokenName`) | Club wallet | Club (partial), then advisor |
| `buildContributeTx` | Backer wallet | Backer |
| `buildSettlementTx` (release or refund from a closed vote) | Relayer | Release: relayer, then advisor. Refund: relayer |
| `buildReleaseTx`, `buildRefundTx` | Relayer, or anyone for deadline refunds | As in the table above |

| `buildRegistryDeployTx`, `buildRegistryUpdateTx` | Relayer | Registry update: `threshold` admins, then the relayer |

Built transactions also return `payouts` (what each address gets, after any top-up), `escrowLovelace` (what stays locked) and `requiredSigners`.

Registry helpers: `findRegistry`, `registryProblem`, `withAdvisor`, `withoutAdvisor`, `addWitnesses`. Wallet proofs (`src/advisors.ts`): `walletChallenge`, `verifyWalletProof` (checks a CIP-30 `signData` result and that the key matches the address), `keyHashFromAddress`.

Helpers for the app: `contributionProblem` (why backing is closed or the amount is wrong; pass the backer's address so a repeat backer can add to a full list), `leftToGoal`, `fundingClosed`, `totalRaised`, `releaseAmount`, `refundAmounts`, `campaignProblem`, `openVoteProblem` (why a Midnight vote should not open yet), `milestoneDeadlinePassed`, `escrowStatus`.

Multi-signature flow: the first signer calls `signTx(tx, true)` and passes the result on; the advisor calls `signTx(tx, true)` on that and submits.

### Settlement (`buildSettlementTx`)

It takes the vote service result (`GET /campaigns/:cid/result`) and the app's 1-based milestone number:

- It refuses a vote that is not closed, has no `closeTxHash`, is for another campaign, is for a milestone other than the one the escrow waits on, or had nobody registered (`backerCount` 0, which Midnight would count as passed).
- Passed: release. Failed: refund signed by the relayer. Past the milestone deadline: refund, even if the vote passed.
- `midnight_ref` is the Midnight close tx hash. The CIP-20 message (metadata label 674) carries the campaign, that hash and the evidence fingerprint, so the transaction reads plainly in an explorer.
- The club is paid at `clubAddress` if given (its key must be the club key), else at the club key's address with no stake part.

### Relayer side (`src/chain.ts`)

`escrowChain` (or `blockfrostChain` with mnemonics) is what `services/relayer` calls. `prepare` finds the trusted escrow, builds and checks the settlement and sends nothing; `submit` signs with the relayer (and the advisor for a release) and sends it. Without an advisor key, `prepare` refuses a release, so the relayer never claims a milestone it cannot pay. It also offers `openVoteProblem` and `status` for the relayer's `open` and `check` commands, and the jobs behind the admin console: `health`, `dueForRefund`, `refundMissedDeadline`, `recheck`, `registry`, `prepareRegistryChange` and `submitWithWitnesses`.

## Commands

```bash
aiken check          # validator tests, including must-fail cases and CBOR fixtures
aiken build          # regenerates plutus.json
npm install
npm test             # offline: encoding fixtures + full lifecycle through the real validator
npm run typecheck
npm run deploy-registry   # once: puts the advisor registry on Preprod, writes deployments/preprod.json
npm run registry -- show  # or: add <advisor address>, remove <key hash or address>
npm run e2e          # full lifecycle on Preprod
npm run create-campaign -- <slug> --goal 100 --percents 30,40,30 --funding +2h --deadlines +1d,+2d,+3d
```

`deploy-registry` runs once, before any campaign. The first list has account 6 as the only admin (threshold 1), account 3 as the relayer and account 2 as the only advisor; the relayer pays. Commit the `deployments/preprod.json` it writes, because the escrow address depends on it. Until then `e2e` and `create-campaign` refuse to run.

`create-campaign` puts an app campaign on Preprod: it mints the escrow with the club (account 1) and advisor (account 2) keys, deploys the Midnight vote contract when `VOTE_SERVICE_URL` and `VOTE_ADMIN_TOKEN` are set, and prints the escrow address and token name to store in Supabase.

`npm run e2e` reads `contracts/.env`:

```
blockfrost_api_key=preprod...
cardano_mnemonic="24 words"
```

Account 0 of the mnemonic pays for the top-ups (about 70 tADA the first time, from the [Preprod faucet](https://docs.cardano.org/cardano-testnets/tools/faucet/)). Accounts 1–5 act as club, advisor, relayer and two backers; the script tops them up. Account 6 is the registry admin. Testnet only: never commit `.env`.

### Last Preprod run (10 Dec 2026, `npm run e2e`, escrow v5)

This run used escrow v5, before the advisor registry. The transactions stay valid as history; v6 has a new address.

Escrow address: `addr_test1wpgangr75qgdqx7pjtjm60hjl5jv7fzmq60zsk9g0m9skxg5tagtr` (policy id `51d9a07ea010d01bc192e5bd3ef2fd24cf245b069e2858a87ecb0b19`). Campaign `e2e-1796922174779`: goal 20 tADA, milestones 30 / 40 / 30, token `502be6bd…ae7ccc`.

| Step | Result | Transaction |
|---|---|---|
| Create (club + advisor) | Token minted, 3 tADA deposit locked | [f683a273…](https://preprod.cardanoscan.io/transaction/f683a2730d72dbe9fe1f53a0f919ba131d806ba92da99818d2dd1f4c2c892927) |
| Backer A gives 10 tADA | 10 of 20 raised | [c9717089…](https://preprod.cardanoscan.io/transaction/c9717089df80207424e587661881993a432f2ed45506ada53264fe11e09ee51a) |
| Backer B gives 10 tADA | Goal reached, funding closed. Another 10 tADA is refused | [c4578601…](https://preprod.cardanoscan.io/transaction/c45786017276b39c1438ea38de9a071f1edc6f0f30905517d3d46e186cb447f6) |
| Milestone 1 passed (relayer + advisor) | Club receives 6 tADA (30% of 20), before the funding deadline because the goal was met | [74f22992…](https://preprod.cardanoscan.io/transaction/74f2299231a46ddeb34235b02e726683e9a15f4070b47addf30f12b45f1827b4) |
| Milestone 2 failed (relayer only) | 17 tADA locked split 10 : 10, A 8.5 and B 8.5. Token burned | [348aeef8…](https://preprod.cardanoscan.io/transaction/348aeef80c1487b46759e066dd4d70de64f6d7ae80f26ab4de51c01587c93262) |

## Versions

Aiken v1.1.24, aiken-lang/stdlib v3.0.0, Plutus V3, @meshsdk/core 1.9.2, @meshsdk/core-cst 1.9.2.
