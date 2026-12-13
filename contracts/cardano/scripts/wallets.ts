// Preprod wallets and helpers shared by the scripts.
// Reads contracts/.env: blockfrost_api_key, cardano_mnemonic.
// Accounts of cardano_mnemonic: 0 funder, 1 club, 2 advisor, 3 relayer, 4 backer A, 5 backer B, 6 admin.
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { BlockfrostProvider, MeshWallet, deserializeAddress } from "@meshsdk/core";
import { REGISTRY_DEPLOYED, explorerTxUrl, waitForTx, type TxContext } from "../src/index.ts";

export const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", ".env");
dotenv.config({ path: envPath });

const blockfrostKey = process.env.blockfrost_api_key || process.env.BLOCKFROST_API_KEY;
if (!blockfrostKey) {
  throw new Error(`Set blockfrost_api_key (Preprod) in ${envPath}.`);
}

export const provider = new BlockfrostProvider(blockfrostKey);
export const mnemonic = (process.env.cardano_mnemonic || process.env.CARDANO_MNEMONIC || "").trim();
export const ADA = 1_000_000n;
export const MINUTE = 60 * 1000;

export const ACCOUNTS = { funder: 0, club: 1, advisor: 2, relayer: 3, backerA: 4, backerB: 5, admin: 6 } as const;

/** The escrow address depends on the registry, so nothing can run before it is deployed. */
export function requireRegistry(): void {
  if (!REGISTRY_DEPLOYED) {
    throw new Error("The advisor registry is not deployed yet. Run `npm run deploy-registry` first.");
  }
}

export interface Role {
  name: string;
  wallet: MeshWallet;
  address: string;
  pkh: string;
}

export async function role(name: string, accountIndex: number, words: string[]): Promise<Role> {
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

export async function context(who: Role): Promise<TxContext> {
  return {
    fetcher: provider,
    evaluator: provider,
    walletUtxos: await who.wallet.getUtxos(),
    changeAddress: who.address,
    network: "preprod",
  };
}

/** Signs with each role, submits, waits. */
export async function signAndSubmit(step: string, unsignedTx: string, signers: Role[]): Promise<string> {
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
export async function waitForOutput(address: string, txHash: string, attempts = 60): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    const utxos = await provider.fetchAddressUTxOs(address);
    if (utxos.some((utxo) => utxo.input.txHash === txHash)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }
  throw new Error(`Timed out waiting for an output of ${txHash} at ${address}.`);
}
