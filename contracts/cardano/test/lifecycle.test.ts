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
  REGISTRY_POLICY_ID,
  REGISTRY_TOKEN_NAME,
  addBacker,
  buildContributeTx,
  buildCreateCampaignTx,
  buildRefundTx,
  buildReleaseTx,
  buildSettlementTx,
  campaignUnit,
  contributeRedeemer,
  contributionCheck,
  createCampaignRedeemer,
  datumToCbor,
  datumToData,
  escrowAddress,
  escrowChain,
  keyAddress,
  refundAmounts,
  registryAddress,
  registryToCbor,
  releaseAmount,
  toCampaignUtxo,
  tokenNameFor,
  type CampaignUtxo,
  type EscrowDatum,
  type RegistryDatum,
  type RegistryUtxo,
  type Signer,
  type TxContext,
  type VoteResult,
} from "../src/index.ts";

const pkh = (digit: string) => digit.repeat(56);
const addressOf = (keyHash: string) => serializeAddressObj(pubKeyAddress(keyHash), 0);

const club = { pkh: pkh("1"), address: addressOf(pkh("1")) };
const advisor = { pkh: pkh("2"), address: addressOf(pkh("2")) };
const relayer = { pkh: pkh("3"), address: addressOf(pkh("3")) };
const backerA = { pkh: pkh("4"), address: addressOf(pkh("4")) };
const backerB = { pkh: pkh("5"), address: addressOf(pkh("5")) };
const admin = { pkh: pkh("6"), address: addressOf(pkh("6")) };
const outsider = { pkh: pkh("7"), address: addressOf(pkh("7")) };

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

/** A registry UTxO holding the real registry token. */
function registryUtxo(datum: RegistryDatum, txHash: string, unit = REGISTRY_POLICY_ID + REGISTRY_TOKEN_NAME): RegistryUtxo {
  const utxo: UTxO = {
    input: { txHash, outputIndex: 0 },
    output: {
      address: registryAddress(),
      amount: [
        { unit: "lovelace", quantity: "2000000" },
        { unit, quantity: "1" },
      ],
      plutusData: registryToCbor(datum),
    },
  };
  offline.addUTxOs([utxo]);
  return { utxo, datum };
}

const registryDatum: RegistryDatum = { admins: [admin.pkh], threshold: 1, relayer: relayer.pkh, advisors: [advisor.pkh] };
const registry = registryUtxo(registryDatum, "d".repeat(64));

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
  registry,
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
  assert.equal(built.payouts![0].lovelace, releaseAmount(campaign.datum, campaign.lovelace));
  // Output 0 pays the club, output 1 is the escrow.
  return escrowOutput(built.unsignedTx, 1, built.datum, built.escrowLovelace!, campaign.tokenName);
}

/** Campaign with A 30 and B 20 tADA: the 50 tADA goal is met. */
async function createAndFund(): Promise<CampaignUtxo> {
  let campaign = await create();
  campaign = await contribute(campaign, backerA, 30n * TADA);
  return contribute(campaign, backerB, 20n * TADA);
}

const CLOSE_TX = "c".repeat(64);

const failedVote = (milestoneId: string): VoteResult => ({
  campaignId: campaignParams.campaignId,
  milestoneId,
  yesVotes: 0,
  noVotes: 2,
  passed: false,
  state: "closed",
  backerCount: 2,
  closeTxHash: CLOSE_TX,
});

const passedVote = (milestoneId: string): VoteResult => ({ ...failedVote(milestoneId), yesVotes: 2, noVotes: 0, passed: true });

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
      vote: failedVote("compsoc-hackathon-2027-m2"),
      milestoneNumber: 2,
    });
    assert.equal(settlement.kind, "refund");
    assert.equal(settlement.reason, "vote-failed");
    assert.equal(settlement.midnightRef, CLOSE_TX);
    // The evaluator ran the validator with only the relayer's signature.
    assert.deepEqual(settlement.requiredSigners, [relayer.pkh]);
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
      vote: failedVote("m2"),
      milestoneNumber: 2,
    });
    assert.equal(settlement.kind, "refund");
    assert.ok(settlement.payouts![1].lovelace > refundAmounts(campaign.datum, campaign.lovelace)[1].lovelace);
  });

  it("tops up the escrow left after a release to the minimum output", async () => {
    // Milestone 1 takes 99%. Six staked backers make the datum, and so the minimum output, large.
    let campaign = await create({ goal: 60n * TADA, tranches: [99, 1], deadlines: [start + 2 * HOUR, start + 3 * HOUR] });
    for (let i = 0; i < 6; i++) {
      const backer = serializeAddressObj(pubKeyAddress(pkh((6 + i).toString(16)), pkh("f")), 0);
      campaign = await contribute(campaign, { address: backer }, 10n * TADA);
    }
    const left = campaign.lovelace - releaseAmount(campaign.datum, campaign.lovelace);
    const next = await release(campaign, "midnight-close-1");
    assert.ok(next!.lovelace > left, "the escrow output was topped up");
  });

  it("pays the club key's own address when no club wallet is given", async () => {
    const campaign = await createAndFund();
    const built = await buildReleaseTx(contextFor(relayer.address, afterFunding), { campaign, midnightRef: CLOSE_TX });
    assert.equal(built.payouts![0].address, keyAddress(club.pkh));
    assert.deepEqual(built.requiredSigners, [relayer.pkh, advisor.pkh]);
  });

  it("refunds instead of releasing once the milestone deadline has passed", async () => {
    const campaign = await createAndFund();
    const late = campaignParams.deadlines[0] + 60_000;
    const settlement = await buildSettlementTx(contextFor(relayer.address, late), {
      campaign,
      vote: passedVote("m1"),
      milestoneNumber: 1,
    });
    assert.equal(settlement.kind, "refund");
    assert.equal(settlement.reason, "milestone-missed");
    assert.deepEqual(settlement.requiredSigners, []);
  });

  it("refuses a vote nobody was registered for", async () => {
    const campaign = await createAndFund();
    await assert.rejects(
      buildSettlementTx(contextFor(relayer.address, afterFunding), {
        campaign,
        vote: { ...passedVote("m1"), yesVotes: 0, backerCount: 0 },
        milestoneNumber: 1,
      }),
      /Nobody was registered/
    );
  });

  it("refuses a vote that is not closed", async () => {
    const campaign = await createAndFund();
    await assert.rejects(
      buildSettlementTx(contextFor(relayer.address, afterFunding), {
        campaign,
        vote: { ...passedVote("m1"), state: "open", closeTxHash: null },
        milestoneNumber: 1,
      }),
      /still open/
    );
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

  /** A create tx built by hand, so the builder's own checks are skipped and only the validator decides. */
  function handMint(options: { advisorPkh: string; signers: string[]; registryRef?: RegistryUtxo }) {
    const ctx = contextFor(club.address);
    const seed = ctx.walletUtxos[0];
    const seedRef = { txHash: seed.input.txHash, outputIndex: seed.input.outputIndex };
    const tokenName = tokenNameFor(seedRef);
    const { registry: _registry, ...params } = campaignParams;
    const datum: EscrowDatum = { ...params, advisorPkh: options.advisorPkh, deposit: 3n * TADA, currentTranche: 0, backers: [] };
    let builder = new MeshTxBuilder({ fetcher, network: "preprod" })
      .txIn(seed.input.txHash, seed.input.outputIndex, seed.output.amount, seed.output.address)
      .mintPlutusScriptV3()
      .mint("1", ESCROW_POLICY_ID, tokenName)
      .mintingScript(ESCROW_SCRIPT_CBOR)
      .mintRedeemerValue(createCampaignRedeemer(seedRef), "JSON");
    if (options.registryRef) {
      builder = builder.readOnlyTxInReference(options.registryRef.utxo.input.txHash, options.registryRef.utxo.input.outputIndex);
    }
    builder = builder
      .txOut(escrowAddress(), [
        { unit: "lovelace", quantity: "3000000" },
        { unit: campaignUnit(tokenName), quantity: "1" },
      ])
      .txOutInlineDatumValue(datumToData(datum), "JSON")
      .txInCollateral(ctx.collateral!.input.txHash, 0, ctx.collateral!.output.amount, ctx.collateral!.output.address);
    for (const signer of options.signers) builder = builder.requiredSignerHash(signer);
    return builder
      .invalidHereafter(unixTimeToEnclosingSlot(fundingDeadline, SLOT_CONFIG_NETWORK.preprod))
      .changeAddress(club.address)
      .complete();
  }

  it("mints a hand-built campaign that reads the registry", async () => {
    await handMint({ advisorPkh: advisor.pkh, signers: [club.pkh, advisor.pkh], registryRef: registry });
  });

  it("refuses to mint a campaign token without the advisor", async () => {
    await assert.rejects(
      handMint({ advisorPkh: advisor.pkh, signers: [club.pkh], registryRef: registry }),
      /script evaluation failed/
    );
  });

  it("refuses to mint for an advisor who is not in the registry", async () => {
    await assert.rejects(
      handMint({ advisorPkh: outsider.pkh, signers: [club.pkh, outsider.pkh], registryRef: registry }),
      /script evaluation failed/
    );
  });

  it("refuses to mint without reading the registry", async () => {
    await assert.rejects(handMint({ advisorPkh: advisor.pkh, signers: [club.pkh, advisor.pkh] }), /script evaluation failed/);
  });

  it("refuses a look-alike registry under another policy", async () => {
    const fake = registryUtxo(
      { ...registryDatum, advisors: [outsider.pkh] },
      "a".repeat(63) + "1",
      "ab".repeat(28) + REGISTRY_TOKEN_NAME
    );
    await assert.rejects(
      handMint({ advisorPkh: outsider.pkh, signers: [club.pkh, outsider.pkh], registryRef: fake }),
      /script evaluation failed/
    );
  });

  it("builder explains an advisor outside the registry before building", async () => {
    await assert.rejects(
      buildCreateCampaignTx(contextFor(club.address), { ...campaignParams, advisorPkh: outsider.pkh }),
      /not in the advisor registry/
    );
    await assert.rejects(
      buildCreateCampaignTx(contextFor(club.address), { ...campaignParams, relayerPkh: outsider.pkh }),
      /relayer from the advisor registry/
    );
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
        vote: passedVote("m2"),
        milestoneNumber: 2,
      }),
      /waiting on milestone 1/
    );
  });
});

describe("relayer chain adapter (offline)", () => {
  /** A fetcher that holds only this campaign and the relayer's wallet, so the slug lookup finds one escrow. */
  async function setup(campaignId: string) {
    let campaign = await create({ campaignId });
    campaign = await contribute(campaign, backerA, 30n * TADA);
    campaign = await contribute(campaign, backerB, 20n * TADA);

    const own = new OfflineFetcher("preprod");
    const wallet: UTxO[] = [
      { input: { txHash: "e".repeat(63) + "1", outputIndex: 0 }, output: { address: relayer.address, amount: [{ unit: "lovelace", quantity: "5000000" }] } },
      { input: { txHash: "e".repeat(63) + "2", outputIndex: 0 }, output: { address: relayer.address, amount: [{ unit: "lovelace", quantity: "1000000000" }] } },
    ];
    own.addUTxOs([campaign.utxo, ...wallet]);
    const signed: string[] = [];
    const signer = (name: string, address: string): Signer => ({
      getChangeAddress: async () => address,
      getUtxos: async () => wallet,
      signTx: async (tx) => {
        signed.push(name);
        return tx;
      },
    });
    const options = {
      fetcher: own as unknown as IFetcher,
      submitter: { submitTx: async (tx: string) => resolveTxHash(tx) },
      relayer: signer("relayer", relayer.address),
      advisorPkhs: [advisor.pkh],
      now: () => afterFunding,
    };
    return { options, signed, signer };
  }

  it("refunds with only the relayer key", async () => {
    const { options, signed } = await setup("chain-refund");
    const chain = escrowChain(options);
    const plan = await chain.prepare({ campaignId: "chain-refund", milestoneNumber: 1, vote: { ...failedVote("m1"), campaignId: "chain-refund" } });
    assert.equal(plan.kind, "refund");
    assert.deepEqual(signed, [], "prepare signs nothing");
    await plan.submit();
    assert.deepEqual(signed, ["relayer"]);
  });

  it("refuses a release before anything is claimed when no advisor key is set", async () => {
    const { options } = await setup("chain-no-advisor");
    const chain = escrowChain(options);
    await assert.rejects(
      chain.prepare({ campaignId: "chain-no-advisor", milestoneNumber: 1, vote: { ...passedVote("m1"), campaignId: "chain-no-advisor" } }),
      /advisor's signature/
    );
  });

  it("releases with the advisor key and pays the officer wallet that holds the club key", async () => {
    const { options, signed, signer } = await setup("chain-release");
    const chain = escrowChain({ ...options, advisor: signer("advisor", advisor.address) });
    const plan = await chain.prepare({
      campaignId: "chain-release",
      milestoneNumber: 1,
      vote: { ...passedVote("m1"), campaignId: "chain-release" },
      evidenceHash: "ab".repeat(32),
      clubAddresses: ["addr_test1qfake", backerA.address, club.address],
    });
    assert.equal(plan.kind, "release");
    assert.equal(plan.payouts[0].address, club.address);
    await plan.submit();
    assert.deepEqual(signed, ["relayer", "advisor"]);
  });

  it("ignores a campaign that names another relayer", async () => {
    const { options, signer } = await setup("chain-other-relayer");
    const chain = escrowChain({ ...options, relayer: signer("relayer", backerB.address) });
    await assert.rejects(
      chain.prepare({ campaignId: "chain-other-relayer", milestoneNumber: 1, vote: { ...failedVote("m1"), campaignId: "chain-other-relayer" } }),
      /No escrow found/
    );
  });
});

describe("contribution check", () => {
  it("accepts a payment into the campaign escrow from a listed backer", async () => {
    const campaign = await createAndFund();
    const result = contributionCheck([campaign.utxo], campaignParams.campaignId, backerA.address);
    assert.deepEqual(result, { ok: true, lovelace: 30n * TADA });
  });

  it("refuses another campaign, an unlisted wallet and a look-alike without a token", async () => {
    const campaign = await createAndFund();
    assert.equal(contributionCheck([campaign.utxo], "other-campaign", backerA.address).ok, false);
    assert.equal(contributionCheck([campaign.utxo], campaignParams.campaignId, outsider.address).ok, false);
    const fake: UTxO = { ...campaign.utxo, output: { ...campaign.utxo.output, amount: [{ unit: "lovelace", quantity: "50000000" }] } };
    assert.equal(contributionCheck([fake], campaignParams.campaignId, backerA.address).ok, false);
  });
});
