/**
 * Escrow lifecycle on Preprod: create (mints the campaign token), backers A
 * and B give 10 each and reach the 20 tADA goal, funding closes, milestone 1
 * releases, milestone 2 fails and both are refunded.
 *
 * Needs contracts/.env: blockfrost_api_key, cardano_mnemonic.
 * Account 0 funds the others (about 70 tADA the first time).
 * Accounts 1-5: club, advisor, relayer, backer A, backer B.
 *
 * Run: npm run e2e
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { BlockfrostProvider, MeshTxBuilder, MeshWallet, deserializeAddress, type UTxO } from "@meshsdk/core";
import {
  buildContributeTx,
  contributionProblem,
  buildCreateCampaignTx,
  buildSettlementTx,
  escrowAddress,
  explorerTxUrl,
  findCampaignByToken,
  lovelaceOf,
  refundAmounts,
  releaseAmount,
  totalRaised,
  waitForTx,
  type CampaignUtxo,
  type TxContext,
} from "../src/index.js";

const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", ".env");
dotenv.config({ path: envPath });

const blockfrostKey = process.env.blockfrost_api_key || process.env.BLOCKFROST_API_KEY;
const mnemonic = (process.env.cardano_mnemonic || process.env.CARDANO_MNEMONIC || "").trim();
if (!blockfrostKey) {
  throw new Error(`Set blockfrost_api_key (Preprod) in ${envPath}.`);
}

const provider = new BlockfrostProvider(blockfrostKey);
const ADA = 1_000_000n;
const MINUTE = 60 * 1000;

interface Role {
  name: string;
  wallet: MeshWallet;
  address: string;
  pkh: string;
}

async function role(name: string, accountIndex: number, words: string[]): Promise<Role> {
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: "mnemonic", words },
    accountIndex,
  });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  return { name, wallet, address, pkh: deserializeAddress(address).pubKeyHash };
}

async function context(who: Role): Promise<TxContext> {
  return {
    fetcher: provider,
    evaluator: provider,
    walletUtxos: await who.wallet.getUtxos(),
    changeAddress: who.address,
    network: "preprod",
  };
}

/** Signs with each role, submits, waits. */
async function signAndSubmit(step: string, unsignedTx: string, signers: Role[]): Promise<string> {
  let tx = unsignedTx;
  for (const signer of signers) {
    tx = await signer.wallet.signTx(tx, true);
  }
  const txHash = await provider.submitTx(tx);
  console.log(`  ${step}: ${explorerTxUrl(txHash)}`);
  await waitForTx(provider, txHash);
  return txHash;
}

/** Blockfrost lists outputs by address a bit after the tx confirms. */
async function waitForOutput(address: string, txHash: string, attempts = 60): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    const utxos = await provider.fetchAddressUTxOs(address);
    if (utxos.some((utxo) => utxo.input.txHash === txHash)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }
  throw new Error(`Timed out waiting for an output of ${txHash} at ${address}.`);
}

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
    const funder = await role("funder", 0, words);
    console.log("No cardano_mnemonic in contracts/.env. A new Preprod wallet was generated:");
    console.log(`  address:  ${funder.address}`);
    console.log(`  mnemonic: "${words.join(" ")}"`);
    console.log("Add cardano_mnemonic=\"...\" to contracts/.env, fund the address from");
    console.log("https://docs.cardano.org/cardano-testnets/tools/faucet/ (Preprod), and run again.");
    return;
  }

  const words = mnemonic.split(/\s+/);
  const funder = await role("funder", 0, words);
  const club = await role("club", 1, words);
  const advisor = await role("advisor", 2, words);
  const relayer = await role("relayer", 3, words);
  const backerA = await role("backer A", 4, words);
  const backerB = await role("backer B", 5, words);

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
  });
  const tokenName = created.tokenName!;
  console.log(`  campaign token: ${tokenName}`);
  const live = async (): Promise<CampaignUtxo> => findCampaignByToken(provider, tokenName);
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
  const release = await buildSettlementTx(await context(relayer), {
    campaign: full,
    clubAddress: club.address,
    evidenceHash: "e2e-evidence-fingerprint",
    vote: { campaignId, milestoneId: "m1", yesVotes: 2, noVotes: 0, passed: true, proofRef: "e2e-midnight-contract", state: "closed" },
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
    clubAddress: club.address,
    vote: { campaignId, milestoneId: "m2", yesVotes: 0, noVotes: 2, passed: false, proofRef: "e2e-midnight-contract", state: "closed" },
  });
  await signAndSubmit(`refund backers (${refund.kind})`, refund.unsignedTx, [relayer, advisor]);

  console.log("\nDone. Every step above is on Preprod.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
