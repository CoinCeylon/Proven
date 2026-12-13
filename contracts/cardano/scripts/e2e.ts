/**
 * Escrow lifecycle on Preprod: create (mints the campaign token), backers A
 * and B give 10 each and reach the 20 tADA goal, funding closes, milestone 1
 * releases (relayer and advisor sign), milestone 2 fails and both are refunded
 * (relayer signs alone).
 *
 * Needs contracts/.env: blockfrost_api_key, cardano_mnemonic, and the advisor
 * registry on Preprod (npm run deploy-registry) listing account 2 and 3.
 * Account 0 funds the others (about 70 tADA the first time).
 * Accounts 1-5: club, advisor, relayer, backer A, backer B.
 *
 * Run: npm run e2e
 */
import { MeshTxBuilder, MeshWallet, type UTxO } from "@meshsdk/core";
import {
  buildContributeTx,
  contributionProblem,
  buildCreateCampaignTx,
  buildSettlementTx,
  escrowAddress,
  findCampaignByToken,
  findRegistry,
  lovelaceOf,
  refundAmounts,
  releaseAmount,
  totalRaised,
  type CampaignUtxo,
  type VoteResult,
} from "../src/index.ts";
import {
  ACCOUNTS,
  ADA,
  MINUTE,
  context,
  mnemonic,
  provider,
  requireRegistry,
  role,
  signAndSubmit,
  waitForOutput,
  type Role,
} from "./wallets.ts";

const balance = (utxos: UTxO[]) => utxos.reduce((sum, utxo) => sum + lovelaceOf(utxo.output.amount), 0n);
const hasCollateral = (utxos: UTxO[]) =>
  utxos.some((utxo) => utxo.output.amount.length === 1 && lovelaceOf(utxo.output.amount) >= 5n * ADA);

/** Sends each role only what it is missing, plus a collateral UTxO if it has none. */
async function topUp(funder: Role, needs: Array<[Role, bigint]>): Promise<void> {
  let builder = new MeshTxBuilder({ fetcher: provider, evaluator: provider, network: "preprod" });
  const funded: Role[] = [];
  let total = 0n;
  const send = (to: string, lovelace: bigint) => {
    builder = builder.txOut(to, [{ unit: "lovelace", quantity: lovelace.toString() }]);
    total += lovelace;
  };
  for (const [who, need] of needs) {
    const utxos = await who.wallet.getUtxos();
    const collateralOk = hasCollateral(utxos);
    // Collateral is not spendable.
    const spendable = balance(utxos) - (collateralOk ? 5n * ADA : 0n);
    const missing = need - spendable;
    if (collateralOk && missing <= 0n) continue;
    if (!collateralOk) send(who.address, 5n * ADA);
    if (missing > 0n) send(who.address, missing > 2n * ADA ? missing : 2n * ADA);
    funded.push(who);
  }
  if (funded.length === 0) {
    console.log("  every role already has enough tADA");
    return;
  }
  const funderUtxos = await funder.wallet.getUtxos();
  if (balance(funderUtxos) < total + 2n * ADA) {
    throw new Error(`The funder needs about ${(total + 2n * ADA) / ADA} tADA for top-ups. Use the Preprod faucet.`);
  }
  const unsignedTx = await builder.changeAddress(funder.address).selectUtxosFrom(funderUtxos).complete();
  const txHash = await signAndSubmit("top-up", unsignedTx, [funder]);
  for (const who of funded) {
    await waitForOutput(who.address, txHash);
  }
}

async function main(): Promise<void> {
  if (!mnemonic) {
    const words = MeshWallet.brew() as string[];
    const funder = await role("funder", ACCOUNTS.funder, words);
    console.log("No cardano_mnemonic in contracts/.env. A new Preprod wallet was generated:");
    console.log(`  address:  ${funder.address}`);
    console.log(`  mnemonic: "${words.join(" ")}"`);
    console.log("Add cardano_mnemonic=\"...\" to contracts/.env, fund the address from");
    console.log("https://docs.cardano.org/cardano-testnets/tools/faucet/ (Preprod), and run again.");
    return;
  }

  requireRegistry();
  const words = mnemonic.split(/\s+/);
  const funder = await role("funder", ACCOUNTS.funder, words);
  const club = await role("club", ACCOUNTS.club, words);
  const advisor = await role("advisor", ACCOUNTS.advisor, words);
  const relayer = await role("relayer", ACCOUNTS.relayer, words);
  const backerA = await role("backer A", ACCOUNTS.backerA, words);
  const backerB = await role("backer B", ACCOUNTS.backerB, words);

  const funderBalance = balance(await funder.wallet.getUtxos());
  console.log(`Funder ${funder.address} holds ${funderBalance / ADA} tADA.`);

  console.log("\n0. Top up role wallets");
  await topUp(funder, [
    [club, 5n * ADA],
    [relayer, 5n * ADA],
    // 10 tADA plus Mesh's fee estimate.
    [backerA, 17n * ADA],
    [backerB, 17n * ADA],
  ]);

  const now = Date.now();
  const campaignId = `e2e-${now}`;
  const keys = { clubPkh: club.pkh, advisorPkh: advisor.pkh, relayerPkh: relayer.pkh };
  const tada = (lovelace: bigint) => (Number(lovelace) / 1e6).toFixed(6);
  const fundingDeadline = now + 20 * MINUTE;

  console.log(`\n1. Create campaign ${campaignId}: goal 20 tADA, funding open up to 20 minutes, milestones 30/40/30 (club builds, advisor co-signs)`);
  const created = await buildCreateCampaignTx(await context(club), {
    campaignId,
    ...keys,
    goal: 20n * ADA,
    fundingDeadline,
    tranches: [30, 40, 30],
    deadlines: [now + 30 * MINUTE, now + 60 * MINUTE, now + 90 * MINUTE],
    registry: await findRegistry(provider),
  });
  const tokenName = created.tokenName!;
  console.log(`  campaign token: ${tokenName}`);
  const live = async (): Promise<CampaignUtxo> => findCampaignByToken(provider, tokenName, keys);
  const createHash = await signAndSubmit("create", created.unsignedTx, [club, advisor]);
  await waitForOutput(escrowAddress(), createHash);

  for (const [label, backer] of [["A", backerA], ["B", backerB]] as const) {
    console.log(`\n${label === "A" ? 2 : 3}. Backer ${label} gives 10 tADA`);
    const built = await buildContributeTx(await context(backer), {
      campaign: await live(),
      backerAddress: backer.address,
      lovelace: 10n * ADA,
    });
    const hash = await signAndSubmit(`backer ${label} 10 tADA`, built.unsignedTx, [backer]);
    await waitForOutput(escrowAddress(), hash);
  }

  const full = await live();
  console.log(`\n4. Goal reached: ${tada(totalRaised(full.datum))} of ${tada(full.datum.goal)} tADA. Funding is closed.`);
  console.log(`  another 10 tADA would be refused: "${contributionProblem(full.datum, 10n * ADA)}"`);

  console.log(`\n5. Milestone 1 vote passed: club gets ${tada(releaseAmount(full.datum, full.lovelace))} tADA (30% of what was raised)`);
  // Stand-ins for the vote service's answer; the close tx hashes are made up.
  const vote = (milestone: number, passed: boolean): VoteResult => ({
    campaignId,
    milestoneId: `${campaignId}-m${milestone}`,
    yesVotes: passed ? 2 : 0,
    noVotes: passed ? 0 : 2,
    passed,
    state: "closed",
    backerCount: 2,
    closeTxHash: `${milestone}`.repeat(64),
  });
  const release = await buildSettlementTx(await context(relayer), {
    campaign: full,
    vote: vote(1, true),
    milestoneNumber: 1,
    clubAddress: club.address,
    evidenceHash: "e2e-evidence-fingerprint",
  });
  const releaseHash = await signAndSubmit(`release milestone 1 (${release.kind})`, release.unsignedTx, [relayer, advisor]);
  await waitForOutput(escrowAddress(), releaseHash);
  await waitForOutput(relayer.address, releaseHash);

  console.log("\n6. Milestone 2 vote failed: everything locked goes back by amount given, token burned");
  const campaign = await live();
  for (const payout of refundAmounts(campaign.datum, campaign.lovelace)) {
    const who = payout.address === backerA.address ? "A" : "B";
    console.log(`  backer ${who} gets ${tada(payout.lovelace)} tADA`);
  }
  const refund = await buildSettlementTx(await context(relayer), {
    campaign,
    vote: vote(2, false),
    milestoneNumber: 2,
  });
  await signAndSubmit(`refund backers (${refund.kind}, relayer only)`, refund.unsignedTx, [relayer]);

  console.log("\nDone. Every step above is on Preprod.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
