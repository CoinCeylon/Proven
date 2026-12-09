// Builds every tx offline. Mesh's evaluator runs the real validator.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MeshTxBuilder,
  OfflineFetcher,
  SLOT_CONFIG_NETWORK,
  pubKeyAddress,
  resolveTxHash,
  serializeAddressObj,
  unixTimeToEnclosingSlot,
  type IFetcher,
  type UTxO,
} from "@meshsdk/core";
import {
  ESCROW_POLICY_ID,
  ESCROW_SCRIPT_CBOR,
  addBacker,
  buildContributeTx,
  buildCreateCampaignTx,
  buildRefundTx,
  buildReleaseTx,
  buildSettlementTx,
  campaignUnit,
  contributeRedeemer,
  createCampaignRedeemer,
  datumToCbor,
  datumToData,
  escrowAddress,
  refundAmounts,
  releaseAmount,
  toCampaignUtxo,
  tokenNameFor,
  type CampaignUtxo,
  type EscrowDatum,
  type TxContext,
} from "../src/index.js";

const pkh = (digit: string) => digit.repeat(56);
const addressOf = (keyHash: string) => serializeAddressObj(pubKeyAddress(keyHash), 0);

const club = { pkh: pkh("1"), address: addressOf(pkh("1")) };
const advisor = { pkh: pkh("2"), address: addressOf(pkh("2")) };
const relayer = { pkh: pkh("3"), address: addressOf(pkh("3")) };
const backerA = { pkh: pkh("4"), address: addressOf(pkh("4")) };
const backerB = { pkh: pkh("5"), address: addressOf(pkh("5")) };

const offline = new OfflineFetcher("preprod");
// Cast: Mesh 1.9 types OfflineFetcher.network as private.
const fetcher = offline as unknown as IFetcher;
const TADA = 1_000_000n;
const HOUR = 60 * 60 * 1000;
const start = Date.now();

let fakeTx = 0;
/** One big UTxO plus a 5 tADA collateral UTxO. */
function fundedWallet(address: string): { utxos: UTxO[]; collateral: UTxO } {
  const utxo = (lovelace: string): UTxO => {
    fakeTx += 1;
    return {
      input: { txHash: fakeTx.toString(16).padStart(64, "0"), outputIndex: 0 },
      output: { address, amount: [{ unit: "lovelace", quantity: lovelace }] },
    };
  };
  const spend = utxo("1000000000");
  const collateral = utxo("5000000");
  offline.addUTxOs([spend, collateral]);
  return { utxos: [spend], collateral };
}

function contextFor(address: string, now = start): TxContext {
  const wallet = fundedWallet(address);
  return {
    fetcher,
    walletUtxos: wallet.utxos,
    collateral: wallet.collateral,
    changeAddress: address,
    network: "preprod",
    now,
  };
}

/** Escrow output of a built tx. */
function escrowOutput(
  unsignedTx: string,
  outputIndex: number,
  datum: EscrowDatum,
  lovelace: bigint,
  tokenName: string
): CampaignUtxo {
  const utxo: UTxO = {
    input: { txHash: resolveTxHash(unsignedTx), outputIndex },
    output: {
      address: escrowAddress(),
      amount: [
        { unit: "lovelace", quantity: lovelace.toString() },
        { unit: campaignUnit(tokenName), quantity: "1" },
      ],
      plutusData: datumToCbor(datum),
    },
  };
  offline.addUTxOs([utxo]);
  return { utxo, datum, lovelace, tokenName };
}

const fundingDeadline = start + HOUR;
const afterFunding = fundingDeadline + 60_000;

const campaignParams = {
  campaignId: "compsoc-hackathon-2027",
  clubPkh: club.pkh,
  advisorPkh: advisor.pkh,
  relayerPkh: relayer.pkh,
  goal: 50n * TADA,
  fundingDeadline,
  tranches: [30, 40, 30],
  deadlines: [start + 2 * HOUR, start + 3 * HOUR, start + 4 * HOUR],
};

async function create(params: Partial<typeof campaignParams> = {}): Promise<CampaignUtxo> {
  const created = await buildCreateCampaignTx(contextFor(club.address), { ...campaignParams, ...params });
  assert.ok(created.tokenName);
  return escrowOutput(created.unsignedTx, 0, created.datum!, 3n * TADA, created.tokenName!);
}

async function contribute(campaign: CampaignUtxo, who: { address: string }, lovelace: bigint): Promise<CampaignUtxo> {
  const built = await buildContributeTx(contextFor(who.address), { campaign, backerAddress: who.address, lovelace });
  return escrowOutput(built.unsignedTx, 0, built.datum!, campaign.lovelace + lovelace, campaign.tokenName);
}

async function release(campaign: CampaignUtxo, ref: string): Promise<CampaignUtxo | undefined> {
  const built = await buildReleaseTx(contextFor(relayer.address, afterFunding), {
    campaign,
    clubAddress: club.address,
    midnightRef: ref,
  });
  if (!built.datum) return undefined;
  const paid = releaseAmount(campaign.datum, campaign.lovelace);
  // Output 0 pays the club, output 1 is the escrow.
  return escrowOutput(built.unsignedTx, 1, built.datum, campaign.lovelace - paid, campaign.tokenName);
}

/** Campaign with A 30 and B 20 tADA: the 50 tADA goal is met. */
async function createAndFund(): Promise<CampaignUtxo> {
  let campaign = await create();
  campaign = await contribute(campaign, backerA, 30n * TADA);
  return contribute(campaign, backerB, 20n * TADA);
}

const failedVote = (milestoneId: string) => ({
  campaignId: campaignParams.campaignId,
  milestoneId,
  yesVotes: 0,
  noVotes: 2,
  passed: false,
  proofRef: "0200abcd",
});

describe("escrow lifecycle (offline, real validator)", () => {
  it("creates, funds, releases every milestone", async () => {
    let campaign: CampaignUtxo | undefined = await createAndFund();
    assert.equal(campaign.datum.backers.length, 2);

    campaign = await release(campaign, "midnight-close-1"); // 15 tADA
    assert.equal(campaign!.lovelace, 38n * TADA);
    campaign = await release(campaign!, "midnight-close-2"); // 20 tADA
    assert.equal(campaign!.lovelace, 18n * TADA);
    // Milestone 3 takes everything and burns the token.
    assert.equal(await release(campaign!, "midnight-close-3"), undefined);
  });

  it("closes contributions once the goal is met", async () => {
    const campaign = await createAndFund();
    await assert.rejects(contribute(campaign, backerA, 10n * TADA), /reached its goal/);
  });

  it("lets the last backer fill the goal with less than the minimum", async () => {
    let campaign = await create();
    campaign = await contribute(campaign, backerA, 45n * TADA);
    await assert.rejects(contribute(campaign, backerB, 10n * TADA), /Only 5 tADA/);
    campaign = await contribute(campaign, backerB, 5n * TADA);
    assert.equal(campaign.lovelace, 53n * TADA);
  });

  it("closes contributions at the funding deadline", async () => {
    let campaign = await create();
    campaign = await contribute(campaign, backerA, 20n * TADA);
    const late = contextFor(backerA.address, fundingDeadline);
    await assert.rejects(
      buildContributeTx(late, { campaign, backerAddress: backerA.address, lovelace: 10n * TADA }),
      /funding period/
    );
  });

  it("releases before the funding deadline once the goal is met", async () => {
    const campaign = await createAndFund();
    await buildReleaseTx(contextFor(relayer.address), { campaign, clubAddress: club.address, midnightRef: "midnight-close-1" });
  });

  it("refuses to release below the goal while funding is open", async () => {
    let campaign = await create();
    campaign = await contribute(campaign, backerA, 20n * TADA);
    await assert.rejects(
      buildReleaseTx(contextFor(relayer.address), { campaign, clubAddress: club.address, midnightRef: "midnight-close-1" }),
      /still open/
    );
  });

  it("goes on below the goal with milestone percents of what was raised", async () => {
    let campaign = await create();
    campaign = await contribute(campaign, backerA, 20n * TADA);
    campaign = (await release(campaign, "midnight-close-1"))!; // 30% of 20
    assert.equal(campaign.lovelace, 17n * TADA);
  });

  it("refunds every backer after a failed vote", async () => {
    const campaign = (await release(await createAndFund(), "midnight-close-1"))!;
    const settlement = await buildSettlementTx(contextFor(relayer.address), {
      campaign,
      clubAddress: club.address,
      vote: { ...failedVote("m2"), state: "closed" },
    });
    assert.equal(settlement.kind, "refund");
    assert.equal(settlement.midnightRef, "0200abcd:m2");
    // 38 tADA locked, split 30 : 20.
    assert.deepEqual(
      refundAmounts(campaign.datum, campaign.lovelace).map((payout) => payout.lovelace),
      [22_800_000n, 15_200_000n]
    );
  });

  it("tops up a refund below the minimum output", async () => {
    // Milestone 1 takes 95%. B's part of what is left is under 1 tADA.
    let campaign = await create({ goal: 110n * TADA, tranches: [95, 5], deadlines: [start + 2 * HOUR, start + 3 * HOUR] });
    campaign = await contribute(campaign, backerA, 100n * TADA);
    campaign = await contribute(campaign, backerB, 10n * TADA);
    campaign = (await release(campaign, "midnight-close-1"))!;
    assert.ok(refundAmounts(campaign.datum, campaign.lovelace)[1].lovelace < TADA);

    const settlement = await buildSettlementTx(contextFor(relayer.address), {
      campaign,
      clubAddress: club.address,
      vote: failedVote("m2"),
    });
    assert.equal(settlement.kind, "refund");
  });

  it("lets the club close a campaign nobody backed", async () => {
    const campaign = await create();
    await buildRefundTx(contextFor(club.address), { campaign, reason: "vote-failed", clubAddress: club.address });
  });

  it("lets anyone refund after a missed milestone deadline", async () => {
    const campaign = await createAndFund();
    const later = campaignParams.deadlines[0] + 60_000;
    await buildRefundTx(contextFor(backerB.address, later), { campaign, reason: "milestone-missed" });
  });

  it("ignores and cannot spend a look-alike without a token", async () => {
    const real = await createAndFund();
    const fake: UTxO = {
      input: { txHash: "f".repeat(64), outputIndex: 0 },
      output: {
        address: escrowAddress(),
        amount: [{ unit: "lovelace", quantity: real.lovelace.toString() }],
        plutusData: datumToCbor(real.datum),
      },
    };
    offline.addUTxOs([fake]);
    assert.equal(toCampaignUtxo(fake), null);

    const ctx = contextFor(backerA.address);
    const next = { ...real.datum, backers: addBacker(real.datum.backers, backerA.address, 10n * TADA) };
    const builder = new MeshTxBuilder({ fetcher, network: "preprod" })
      .spendingPlutusScriptV3()
      .txIn(fake.input.txHash, 0, fake.output.amount, fake.output.address)
      .txInInlineDatumPresent()
      .txInRedeemerValue(contributeRedeemer(backerA.address, 10n * TADA), "JSON")
      .txInScript(ESCROW_SCRIPT_CBOR)
      .txInCollateral(ctx.collateral!.input.txHash, 0, ctx.collateral!.output.amount, ctx.collateral!.output.address)
      .txOut(escrowAddress(), [{ unit: "lovelace", quantity: (real.lovelace + 10n * TADA).toString() }])
      .txOutInlineDatumValue(datumToData(next), "JSON")
      .requiredSignerHash(backerA.pkh)
      .invalidHereafter(unixTimeToEnclosingSlot(fundingDeadline, SLOT_CONFIG_NETWORK.preprod))
      .changeAddress(backerA.address)
      .selectUtxosFrom(ctx.walletUtxos);
    await assert.rejects(builder.complete(), /script evaluation failed/);
  });

  it("refuses to mint a campaign token without the advisor", async () => {
    const ctx = contextFor(club.address);
    const seed = ctx.walletUtxos[0];
    const seedRef = { txHash: seed.input.txHash, outputIndex: seed.input.outputIndex };
    const tokenName = tokenNameFor(seedRef);
    const datum: EscrowDatum = { ...campaignParams, deposit: 3n * TADA, currentTranche: 0, backers: [] };
    const builder = new MeshTxBuilder({ fetcher, network: "preprod" })
      .txIn(seed.input.txHash, seed.input.outputIndex, seed.output.amount, seed.output.address)
      .mintPlutusScriptV3()
      .mint("1", ESCROW_POLICY_ID, tokenName)
      .mintingScript(ESCROW_SCRIPT_CBOR)
      .mintRedeemerValue(createCampaignRedeemer(seedRef), "JSON")
      .txOut(escrowAddress(), [
        { unit: "lovelace", quantity: "3000000" },
        { unit: campaignUnit(tokenName), quantity: "1" },
      ])
      .txOutInlineDatumValue(datumToData(datum), "JSON")
      .txInCollateral(ctx.collateral!.input.txHash, 0, ctx.collateral!.output.amount, ctx.collateral!.output.address)
      .requiredSignerHash(club.pkh)
      .invalidHereafter(unixTimeToEnclosingSlot(fundingDeadline, SLOT_CONFIG_NETWORK.preprod))
      .changeAddress(club.address);
    await assert.rejects(builder.complete(), /script evaluation failed/);
  });

  it("evaluator rejects a contribution that inflates the backer's amount", async () => {
    // Hand-built bad tx: the evaluator must reject it.
    let campaign = await create();
    campaign = await contribute(campaign, backerB, 10n * TADA);
    const ctx = contextFor(backerA.address);
    const lying = { ...campaign.datum, backers: addBacker(campaign.datum.backers, backerA.address, 90n * TADA) };
    const builder = new MeshTxBuilder({ fetcher, network: "preprod" })
      .spendingPlutusScriptV3()
      .txIn(campaign.utxo.input.txHash, campaign.utxo.input.outputIndex, campaign.utxo.output.amount, campaign.utxo.output.address)
      .txInInlineDatumPresent()
      .txInRedeemerValue(contributeRedeemer(backerA.address, 10n * TADA), "JSON")
      .txInScript(ESCROW_SCRIPT_CBOR)
      .txInCollateral(ctx.collateral!.input.txHash, 0, ctx.collateral!.output.amount, ctx.collateral!.output.address)
      .txOut(escrowAddress(), [
        { unit: "lovelace", quantity: (campaign.lovelace + 10n * TADA).toString() },
        { unit: campaignUnit(campaign.tokenName), quantity: "1" },
      ])
      .txOutInlineDatumValue(datumToData(lying), "JSON")
      .requiredSignerHash(backerA.pkh)
      .invalidHereafter(unixTimeToEnclosingSlot(fundingDeadline, SLOT_CONFIG_NETWORK.preprod))
      .changeAddress(backerA.address)
      .selectUtxosFrom(ctx.walletUtxos);
    await assert.rejects(builder.complete(), /script evaluation failed/);
  });

  it("refuses a settlement for the wrong milestone", async () => {
    const campaign = await createAndFund();
    await assert.rejects(
      buildSettlementTx(contextFor(relayer.address, afterFunding), {
        campaign,
        clubAddress: club.address,
        vote: { ...failedVote("m2"), yesVotes: 2, noVotes: 0, passed: true },
      }),
      /milestone 1/
    );
  });
});
