import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import {
  BlockfrostProvider,
  MeshTxBuilder,
  MeshWallet,
  applyParamsToScript,
  deserializeAddress,
  mConStr0,
  mConStr1,
  resolvePlutusScriptAddress,
  stringToHex,
  type UTxO,
} from "@meshsdk/core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cardanoDir = path.resolve(__dirname, "..");
const envPath = path.resolve(cardanoDir, "..", ".env");

dotenv.config({ path: envPath });

const rawBlockfrostKey =
  process.env.blockfrost_api_key || process.env.BLOCKFROST_API_KEY;

if (!rawBlockfrostKey) {
  throw new Error(
    `Missing blockfrost_api_key in ${envPath}. Please set it before running.`
  );
}
const BLOCKFROST_API_KEY: string = rawBlockfrostKey;

interface Blueprint {
  validators: Array<{
    title: string;
    compiledCode: string;
    hash: string;
  }>;
}

const blueprintPath = path.join(cardanoDir, "plutus.json");
const blueprint: Blueprint = JSON.parse(
  fs.readFileSync(blueprintPath, "utf8")
);

const foundValidator = blueprint.validators.find(
  (v) => v.title === "escrow.escrow.spend"
);

if (!foundValidator) {
  throw new Error("Could not find 'escrow.escrow.spend' in plutus.json");
}
const spendValidator = foundValidator;

function getTxBuilder(provider: BlockfrostProvider): MeshTxBuilder {
  return new MeshTxBuilder({
    fetcher: provider,
    evaluator: provider,
    submitter: provider,
    verbose: true,
  });
}

async function waitForUtxoAtScript(
  provider: BlockfrostProvider,
  scriptAddress: string,
  txHash: string,
  maxAttempts = 30
): Promise<UTxO> {
  for (let i = 1; i <= maxAttempts; i++) {
    const utxos = await provider.fetchAddressUTxOs(scriptAddress);
    const match = utxos.find((u) => u.input.txHash === txHash);
    if (match) {
      return match;
    }
    console.log(
      `Waiting for lock tx ${txHash} to confirm on Preprod (${i}/${maxAttempts})...`
    );
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`Timed out waiting for UTxO from tx ${txHash}`);
}

async function waitForTxConfirmation(
  provider: BlockfrostProvider,
  txHash: string,
  maxAttempts = 30
): Promise<void> {
  for (let i = 1; i <= maxAttempts; i++) {
    try {
      const info = await provider.fetchTxInfo(txHash);
      if (info) {
        return;
      }
    } catch {
      // Not yet indexed by Blockfrost
    }
    console.log(
      `Waiting for unlock tx ${txHash} to confirm on Preprod (${i}/${maxAttempts})...`
    );
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`Timed out waiting for tx ${txHash} confirmation`);
}

async function main() {
  const provider = new BlockfrostProvider(BLOCKFROST_API_KEY);

  // Use mnemonic from .env if provided, otherwise generate a fresh one and
  // prompt the user to fund it via the Preprod faucet.
  const mnemonicEnv =
    process.env.cardano_mnemonic || process.env.CARDANO_MNEMONIC;

  let words: string[];
  if (mnemonicEnv && mnemonicEnv.trim().length > 0) {
    words = mnemonicEnv.trim().split(/\s+/);
  } else {
    const generated = MeshWallet.brew() as string[];
    const wallet = new MeshWallet({
      networkId: 0,
      fetcher: provider,
      submitter: provider,
      key: {
        type: "mnemonic",
        words: generated,
      },
    });
    const addr = await wallet.getChangeAddress();
    console.log("No cardano_mnemonic found in contracts/.env.");
    console.log("Generated a new Preprod wallet:");
    console.log(`  Address:  ${addr}`);
    console.log(`  Mnemonic: "${generated.join(" ")}"`);
    console.log(
      "\nAdd cardano_mnemonic=\"...\" to contracts/.env, fund this address at https://docs.cardano.org/cardano-testnets/tools/faucet/, and re-run."
    );
    return;
  }

  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: {
      type: "mnemonic",
      words,
    },
  });

  const walletAddress = await wallet.getChangeAddress();
  const { pubKeyHash: walletPkh } = deserializeAddress(walletAddress);
  const walletUtxos = await wallet.getUtxos();

  if (walletUtxos.length === 0) {
    console.log(`Wallet ${walletAddress} has no UTxOs on Preprod.`);
    console.log(
      "Fund it with tADA from https://docs.cardano.org/cardano-testnets/tools/faucet/ and re-run."
    );
    return;
  }

  const scriptCbor = applyParamsToScript(spendValidator.compiledCode, []);
  const scriptAddress = resolvePlutusScriptAddress(
    { code: scriptCbor, version: "V3" },
    0
  );

  console.log("Wallet Address:", walletAddress);
  console.log("Wallet PKH:    ", walletPkh);
  console.log("Script Address:", scriptAddress);

  // Build EscrowDatum matching validators/escrow.ak:
  //   campaign_id, club_pkh, advisor_pkh, relayer_pkh, goal,
  //   tranches, deadlines, current_tranche, backers, status
  const lockAmountLovelace = "5000000"; // 5 tADA
  const deadlineMs = Date.now() + 60 * 60 * 1000;

  const escrowDatum = mConStr0([
    stringToHex("proven-campaign-001"),
    walletPkh, // club_pkh
    walletPkh, // advisor_pkh
    walletPkh, // relayer_pkh
    5_000_000, // goal
    [100], // tranches (single 100% tranche for lock/unlock test)
    [deadlineMs], // deadlines
    0, // current_tranche
    [[walletPkh, 5_000_000]], // backers: List<(VerificationKeyHash, Int)>
    mConStr1([]), // status: Active (index 1)
  ]);

  // 1. Lock tADA at the script address
  console.log("\n--- Step 1: Locking 5 tADA at escrow script ---");
  const lockTxBuilder = getTxBuilder(provider);
  const unsignedLockTx = await lockTxBuilder
    .txOut(scriptAddress, [{ unit: "lovelace", quantity: lockAmountLovelace }])
    .txOutInlineDatumValue(escrowDatum)
    .changeAddress(walletAddress)
    .selectUtxosFrom(walletUtxos)
    .complete();

  const signedLockTx = await wallet.signTx(unsignedLockTx);
  const lockTxHash = await wallet.submitTx(signedLockTx);
  console.log("Lock Tx submitted:", lockTxHash);

  const scriptUtxo = await waitForUtxoAtScript(
    provider,
    scriptAddress,
    lockTxHash
  );
  console.log(
    `Confirmed script UTxO: ${scriptUtxo.input.txHash}#${scriptUtxo.input.outputIndex}`
  );

  // 2. Unlock tADA back to wallet via ReleaseTranche { midnight_tx_id }
  console.log("\n--- Step 2: Unlocking tADA back to wallet ---");
  const freshWalletUtxos = await wallet.getUtxos();
  const collateralUtxo = freshWalletUtxos.find(
    (u) =>
      u.output.amount.length === 1 &&
      u.output.amount[0].unit === "lovelace" &&
      BigInt(u.output.amount[0].quantity) >= 5_000_000n
  );

  if (!collateralUtxo) {
    throw new Error(
      "No pure-ADA UTxO (>= 5 tADA) available for collateral."
    );
  }

  // ReleaseTranche { midnight_tx_id } is constructor index 1
  const releaseRedeemer = mConStr1([stringToHex("midnight-demo-tx-001")]);

  const unlockTxBuilder = getTxBuilder(provider);
  const unsignedUnlockTx = await unlockTxBuilder
    .spendingPlutusScriptV3()
    .txIn(
      scriptUtxo.input.txHash,
      scriptUtxo.input.outputIndex,
      scriptUtxo.output.amount,
      scriptUtxo.output.address
    )
    .txInInlineDatumPresent()
    .txInRedeemerValue(releaseRedeemer)
    .txInScript(scriptCbor)
    .txOut(walletAddress, [{ unit: "lovelace", quantity: "4000000" }])
    .txInCollateral(
      collateralUtxo.input.txHash,
      collateralUtxo.input.outputIndex,
      collateralUtxo.output.amount,
      collateralUtxo.output.address
    )
    .requiredSignerHash(walletPkh)
    .changeAddress(walletAddress)
    .selectUtxosFrom(freshWalletUtxos)
    .complete();

  const signedUnlockTx = await wallet.signTx(unsignedUnlockTx, true);
  const unlockTxHash = await wallet.submitTx(signedUnlockTx);
  console.log("Unlock Tx submitted:", unlockTxHash);

  await waitForTxConfirmation(provider, unlockTxHash);
  console.log("Unlock Tx confirmed on Preprod!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
