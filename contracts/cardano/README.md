# Proven escrow (Cardano)

The escrow holds backers' test ADA for a campaign and pays it out one milestone at a time. It is an Aiken validator (`validators/escrow.ak`) with TypeScript transaction builders on Mesh (`src/`).

## How the escrow works

Each campaign is one UTxO at the script address. It holds the money, the rules (the datum) and a campaign token. The same validator mints the token, so its policy id is the script hash. A UTxO without a token is not a campaign and can never be spent.

| Action | Who signs | What the validator checks |
|---|---|---|
| Create (mint `CreateCampaign { seed }`) | Club **and** advisor | The seed UTxO is spent, so the token name `blake2b_256(cbor(seed))` is unique. Exactly one token goes to the escrow with exactly the deposit and a fresh datum: milestone 1, no backers, milestone percents add up to 100, one deadline per milestone, all after the funding deadline and rising. The tx ends before the funding deadline. |
| `Contribute { backer, amount }` | The backer | `amount` is at least 10 tADA and does not take the total past the goal; the last backer may give less to fill the goal exactly. The tx ends before the funding deadline. `amount` is added to the backer's entry (or a new entry is appended) and nothing else in the datum changes. The escrow keeps its token and its value plus `amount`. |
| `ReleaseTranche { midnight_ref }` | Relayer **and** advisor | `midnight_ref` is not empty, someone backed the campaign, and funding is closed: the goal is reached, or the tx starts after the funding deadline. The club receives the milestone's percent of what was raised (`raised × percent / 100`). The rest stays locked with `current_tranche + 1`. The last milestone pays everything and burns the token. |
| `Refund { midnight_ref }` | Relayer and advisor after a failed vote, or anyone once the current milestone deadline has passed | Every backer receives at least `given × locked / raised` at their own address, and the token is burned. With no backers, the club signs and takes the deposit back. |

Every action allows only one escrow input per transaction, so two campaigns cannot share one payout.

### Funding

- Contributions are open from creation until the goal is reached or the funding deadline passes, whichever comes first. The total never goes past the goal.
- Milestones are released only after funding closes, so every backer is in before any money moves.
- Missing the goal never refunds anyone. The campaign goes on, and each milestone pays its percent of what was raised.
- A refund splits everything locked by the amount each backer gave. The club's deposit is part of what is locked.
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

### Trust notes

- The relayer carries the Midnight vote result to Cardano. It cannot release money alone: the staff advisor must co-sign.
- Deposits are public on Cardano, like any payment. Midnight hides who voted and how.
- Only the club and advisor together can create a campaign with their keys. Store the token name from `buildCreateCampaignTx` and look the campaign up with `findCampaignByToken`.
- A ledger output needs about 1 tADA. When a release or a backer's refund is smaller, the builder pays the minimum and the wallet building the tx covers the difference. The validator only checks that nobody gets less than their part.

## TypeScript API (`src/index.ts`)

Builders return **unsigned** transaction CBOR. They work with a CIP-30 browser wallet (Mesh `BrowserWallet`) and with Node's `MeshWallet`.

```ts
import { BlockfrostProvider } from "@meshsdk/core";
import { buildContributeTx, findCampaignByToken } from "./src/index.js";

const provider = new BlockfrostProvider(BLOCKFROST_PREPROD_KEY);
const campaign = await findCampaignByToken(provider, tokenName);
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
| `buildCreateCampaignTx` (returns `tokenName`) | Club wallet | Club (partial), then advisor |
| `buildContributeTx` | Backer wallet | Backer |
| `buildSettlementTx` (release or refund from a `VoteResult`) | Relayer | Relayer (partial), then advisor, who submits |
| `buildReleaseTx`, `buildRefundTx` | Relayer, or anyone for deadline refunds | As in the table above |

Helpers for the app: `contributionProblem` (why backing is closed or the amount is wrong), `leftToGoal`, `fundingClosed`, `totalRaised`, `releaseAmount`, `refundAmounts`, `campaignProblem`.

Multi-signature flow: the first signer calls `signTx(tx, true)` and passes the result on; the advisor calls `signTx(tx, true)` on that and submits.

`buildSettlementTx` takes the vote service result (`GET /campaigns/:cid/result`). It maps the milestone id `m1…mN` to milestone index `0…N-1` and refuses a vote for a milestone other than the one the escrow waits on. Without a Midnight close tx id, it records `proofRef:milestoneId` as `midnight_ref`. Release and refund transactions also carry a CIP-20 message (metadata label 674) with the campaign, the Midnight reference and the evidence fingerprint, so they read plainly in an explorer.

## Commands

```bash
aiken check          # validator tests, including must-fail cases and CBOR fixtures
aiken build          # regenerates plutus.json
npm install
npm test             # offline: encoding fixtures + full lifecycle through the real validator
npm run typecheck
npm run e2e          # full lifecycle on Preprod
```

`npm run e2e` reads `contracts/.env`:

```
blockfrost_api_key=preprod...
cardano_mnemonic="24 words"
```

Account 0 of the mnemonic pays for the top-ups (about 70 tADA the first time, from the [Preprod faucet](https://docs.cardano.org/cardano-testnets/tools/faucet/)). Accounts 1–5 act as club, advisor, relayer and two backers; the script tops them up. Testnet only: never commit `.env`.

### Last Preprod run (9 Dec 2026, `npm run e2e`)

Escrow address: `addr_test1wz9ckehh24qt3qn6emzhudfl0u4gpxe8my0umaxmc6w7cygk9ss6k` (policy id `8b8b66f75540b8827acec57e353f7f2a809b27d91fcdf4dbc69dec11`). Campaign `e2e-1796825345846`: goal 20 tADA, milestones 30 / 40 / 30, token `1c2572e2…7aef9`.

| Step | Result | Transaction |
|---|---|---|
| Create (club + advisor) | Token minted, 3 tADA deposit locked | [31aeb16e…](https://preprod.cardanoscan.io/transaction/31aeb16e00bd22cab44a54fcdc6b7f2039702a02ee40f0d65016f08c74ebe2b4) |
| Backer A gives 10 tADA | 10 of 20 raised | [b44d2ad0…](https://preprod.cardanoscan.io/transaction/b44d2ad092cf9deddc31f1e2bb6e1ab746421cee6b50af53cf1fb2bd44137c98) |
| Backer B gives 10 tADA | Goal reached, funding closed. Another 10 tADA is refused | [e2388f0e…](https://preprod.cardanoscan.io/transaction/e2388f0e92a221960bb44628c858cddf508e93019b909e96d270e14a9442980e) |
| Milestone 1 passed (relayer + advisor) | Club receives 6 tADA (30% of 20), before the funding deadline because the goal was met | [5be6673a…](https://preprod.cardanoscan.io/transaction/5be6673a9244642cafed98c3b048109b956705b3b3fbc1b57a69a2dfc8665025) |
| Milestone 2 failed (relayer + advisor) | 17 tADA locked split 10 : 10, A 8.5 and B 8.5. Token burned | [6a096818…](https://preprod.cardanoscan.io/transaction/6a096818cfbe1d94588e42adfa03561f8e3c6ee7151af0e568e3f7f7d2d949f7) |

## Versions

Aiken v1.1.24, aiken-lang/stdlib v3.0.0, Plutus V3, @meshsdk/core 1.9.2.
