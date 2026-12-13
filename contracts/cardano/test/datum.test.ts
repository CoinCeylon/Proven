import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pubKeyAddress, serializeAddressObj, serializeData } from "@meshsdk/core";
import {
  addBacker,
  afterContribution,
  afterRelease,
  burnTokenRedeemer,
  campaignProblem,
  contributeRedeemer,
  contributionProblem,
  createCampaignRedeemer,
  datumFromCbor,
  datumToCbor,
  fundingClosed,
  keyAddress,
  leftToGoal,
  matchesKeys,
  MAX_BACKERS,
  milestoneDeadlinePassed,
  openVoteProblem,
  PROVEN_KEYS,
  refundAmounts,
  refundRedeemer,
  releaseAmount,
  releaseRedeemer,
  tokenNameFor,
  totalRaised,
  type EscrowDatum,
} from "../src/index.ts";

const pkh = (digit: string) => digit.repeat(56);
const enterprise = (keyHash: string) => serializeAddressObj(pubKeyAddress(keyHash), 0);
const staked = (keyHash: string, stakeHash: string) => serializeAddressObj(pubKeyAddress(keyHash, stakeHash), 0);

const backerA = enterprise(pkh("4"));
const backerB = staked(pkh("5"), pkh("6"));
const TADA = 1_000_000n;
const deposit = 2n * TADA;
const seed = { txHash: "9".repeat(64), outputIndex: 1 };

/** Same as campaign(1, ...) in escrow.ak. */
const fixture: EscrowDatum = {
  campaignId: "compsoc-hackathon-2027",
  clubPkh: pkh("1"),
  advisorPkh: pkh("2"),
  relayerPkh: pkh("3"),
  goal: 100n * TADA,
  fundingDeadline: 1_500_000,
  tranches: [30, 40, 30],
  deadlines: [2_000_000, 3_000_000, 4_000_000],
  deposit,
  currentTranche: 1,
  backers: [
    { address: backerA, lovelace: 60n * TADA },
    { address: backerB, lovelace: 40n * TADA },
  ],
};

const fresh: EscrowDatum = { ...fixture, currentTranche: 0, backers: [] };

describe("encoding matches the Aiken fixtures", () => {
  // From the fixture tests in escrow.ak.
  it("encodes the datum byte for byte", () => {
    assert.equal(
      datumToCbor(fixture),
      "d8799f56636f6d70736f632d6861636b6174686f6e2d32303237581c11111111111111111111111111111111111111111111111111111111581c22222222222222222222222222222222222222222222222222222222581c333333333333333333333333333333333333333333333333333333331a05f5e1001a0016e3609f181e1828181eff9f1a001e84801a002dc6c01a003d0900ff1a001e8480019f9fd8799fd8799f581c44444444444444444444444444444444444444444444444444444444ffd87a80ff1a03938700ff9fd8799fd8799f581c55555555555555555555555555555555555555555555555555555555ffd8799fd8799fd8799f581c66666666666666666666666666666666666666666666666666666666ffffffff1a02625a00ffffff"
    );
  });

  it("encodes the spend redeemers byte for byte", () => {
    assert.equal(
      serializeData(contributeRedeemer(backerB, 15n * TADA), "JSON"),
      "d8799fd8799fd8799f581c55555555555555555555555555555555555555555555555555555555ffd8799fd8799fd8799f581c66666666666666666666666666666666666666666666666666666666ffffffff1a00e4e1c0ff"
    );
    assert.equal(serializeData(releaseRedeemer("midnight-close-tx"), "JSON"), "d87a9f516d69646e696768742d636c6f73652d7478ff");
    assert.equal(serializeData(refundRedeemer(""), "JSON"), "d87b9f40ff");
  });

  it("encodes the mint redeemers and token name byte for byte", () => {
    assert.equal(
      serializeData(createCampaignRedeemer(seed), "JSON"),
      "d8799fd8799f5820999999999999999999999999999999999999999999999999999999999999999901ffff"
    );
    assert.equal(serializeData(burnTokenRedeemer(), "JSON"), "d87a80");
    assert.equal(tokenNameFor(seed), "79a38c6f8c143b632f0d43e00f09bd545d08ff3463f0541531b141df902b67c8");
  });

  it("decodes what it encodes", () => {
    assert.deepEqual(datumFromCbor(datumToCbor(fixture)), fixture);
  });
});

describe("escrow rules", () => {
  it("accepts contributions until the goal or the funding deadline", () => {
    assert.equal(contributionProblem(fresh, 10n * TADA, 0), null);
    assert.match(contributionProblem(fresh, 5n * TADA, 0) ?? "", /minimum/);
    assert.match(contributionProblem(fresh, 10n * TADA, 1_500_000) ?? "", /funding period/);
    assert.equal(fundingClosed(fresh, 0), false);
    assert.equal(fundingClosed(fresh, 1_500_000), true);

    // 100 of 100 tADA raised.
    assert.match(contributionProblem({ ...fresh, backers: fixture.backers }, 10n * TADA, 0) ?? "", /reached its goal/);
    assert.equal(fundingClosed({ ...fresh, backers: fixture.backers }, 0), true);

    // 95 of 100 tADA raised: only 5 fits, and 5 is allowed because it fills the goal.
    const almost = { ...fresh, backers: [{ address: backerA, lovelace: 95n * TADA }] };
    assert.equal(leftToGoal(almost), 5n * TADA);
    assert.match(contributionProblem(almost, 10n * TADA, 0) ?? "", /Only 5 tADA/);
    assert.equal(contributionProblem(almost, 5n * TADA, 0), null);
    assert.match(contributionProblem(almost, 4n * TADA, 0) ?? "", /minimum/);
  });

  it("adds contributions to the backer list", () => {
    const next = afterContribution(fresh, backerA, 10n * TADA);
    assert.deepEqual(next.backers, [{ address: backerA, lovelace: 10n * TADA }]);
    assert.equal(totalRaised(fixture), 100n * TADA);
  });

  it("releases each milestone's percent of what was raised", () => {
    const first = { ...fixture, currentTranche: 0 };
    assert.equal(releaseAmount(first, deposit + 100n * TADA), 30n * TADA);
    // Funding closed below the goal at 50 tADA.
    const half = { ...first, backers: [{ address: backerA, lovelace: 50n * TADA }] };
    assert.equal(releaseAmount(half, deposit + 50n * TADA), 15n * TADA);
    assert.equal(afterRelease(first).currentTranche, 1);
    assert.deepEqual(afterRelease(first).backers, first.backers);
    assert.equal(releaseAmount({ ...fixture, currentTranche: 2 }, deposit + 32n * TADA), deposit + 32n * TADA);
  });

  it("refunds by amount given, rounding down", () => {
    assert.deepEqual(
      refundAmounts(fixture, deposit + 70n * TADA).map((payout) => payout.lovelace),
      [43_200_000n, 28_800_000n]
    );
    const odd = refundAmounts(fixture, 10_000_001n);
    assert.ok(odd.reduce((sum, payout) => sum + payout.lovelace, 0n) <= 10_000_001n);
    assert.deepEqual(refundAmounts(fresh, deposit), []);
  });

  it("merges repeat backers", () => {
    const backers = addBacker(fixture.backers, backerA, 10n * TADA);
    assert.equal(backers.length, 2);
    assert.equal(backers[0].lovelace, 70n * TADA);
    assert.equal(addBacker(backers, enterprise(pkh("7")), 10n * TADA).length, 3);
  });

  it("checks new campaigns like the minting policy", () => {
    assert.equal(campaignProblem(fresh), null);
    assert.match(campaignProblem({ ...fresh, tranches: [30, 40, 20] }) ?? "", /90%/);
    assert.match(campaignProblem({ ...fresh, deadlines: [2_000_000, 1_800_000, 4_000_000] }) ?? "", /after/);
    assert.match(campaignProblem({ ...fresh, fundingDeadline: 2_000_000 }) ?? "", /before the first milestone/);
    assert.match(campaignProblem(fixture) ?? "", /no backers/);
  });

  it("stops new backers once the backer list is full", () => {
    const many = Array.from({ length: MAX_BACKERS }, (_, i) => ({
      address: enterprise((i + 1).toString(16).padStart(56, "0")),
      lovelace: 2n * TADA,
    }));
    const full = { ...fresh, backers: many };
    assert.match(contributionProblem(full, 10n * TADA, 0) ?? "", /already has 40 backers/);
    assert.match(contributionProblem(full, 10n * TADA, 0, backerA) ?? "", /already has 40 backers/);
    // A backer already on the list may add more.
    assert.equal(contributionProblem(full, 10n * TADA, 0, many[0].address), null);
    assert.equal(contributionProblem({ ...full, backers: many.slice(1) }, 10n * TADA, 0, backerA), null);
  });

  it("opens a vote only when the escrow can settle it", () => {
    // fixture: milestone 2, goal met, deadline 3_000_000.
    assert.equal(openVoteProblem(fixture, 2, 2_500_000), null);
    assert.match(openVoteProblem(fixture, 1, 2_500_000) ?? "", /waiting on milestone 2/);
    assert.match(openVoteProblem(fixture, 2, 3_001_000) ?? "", /deadline has passed/);
    assert.equal(milestoneDeadlinePassed(fixture, 3_001_000), true);
    assert.equal(milestoneDeadlinePassed(fixture, 3_000_000), false);
    const halfFunded = { ...fixture, currentTranche: 0, backers: [{ address: backerA, lovelace: 50n * TADA }] };
    assert.match(openVoteProblem(halfFunded, 1, 1_000_000) ?? "", /Funding is still open/);
    assert.equal(openVoteProblem(halfFunded, 1, 1_600_000), null);
    assert.match(openVoteProblem({ ...fixture, currentTranche: 0, backers: [] }, 1, 1_600_000) ?? "", /Nobody/);
  });

  it("matches only the keys asked for", () => {
    // The registry checks advisor and relayer at creation, so the default asks for nothing more.
    assert.equal(matchesKeys(fixture, PROVEN_KEYS), true);
    assert.equal(matchesKeys(fixture, { relayerPkh: fixture.relayerPkh }), true);
    assert.equal(matchesKeys(fixture, { relayerPkh: pkh("9") }), false);
    assert.equal(matchesKeys(fixture, { advisorPkhs: [pkh("9"), fixture.advisorPkh] }), true);
    assert.equal(matchesKeys(fixture, { advisorPkhs: [pkh("9")] }), false);
    assert.equal(keyAddress(pkh("4")), backerA);
  });
});
