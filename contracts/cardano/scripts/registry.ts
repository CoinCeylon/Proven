/**
 * Shows or changes the advisor registry on Preprod. A fallback to the admin
 * console: the admin (account 6) signs, the relayer (account 3) pays.
 *
 *   npm run registry -- show
 *   npm run registry -- add <advisor address>
 *   npm run registry -- remove <key hash or address>
 */
import {
  buildRegistryUpdateTx,
  explorerTxUrl,
  findRegistry,
  keyHashFromAddress,
  registryAddress,
  withAdvisor,
  withoutAdvisor,
} from "../src/index.ts";
import { ACCOUNTS, context, mnemonic, provider, requireRegistry, role, signAndSubmit, waitForOutput } from "./wallets.ts";

const keyHashOf = (text: string) => (/^[0-9a-f]{56}$/.test(text) ? text : keyHashFromAddress(text));

async function main(): Promise<void> {
  requireRegistry();
  const [command, target] = process.argv.slice(2);
  const registry = await findRegistry(provider);
  const { datum } = registry;

  if (command === "show" || !command) {
    console.log(`Registry ${registry.utxo.input.txHash}#${registry.utxo.input.outputIndex}`);
    console.log(`  admins (${datum.threshold} must sign): ${datum.admins.join(", ")}`);
    console.log(`  relayer: ${datum.relayer}`);
    console.log(`  advisors: ${datum.advisors.length ? datum.advisors.join(", ") : "none"}`);
    return;
  }
  if ((command !== "add" && command !== "remove") || !target) {
    throw new Error("Usage: npm run registry -- show | add <advisor address> | remove <key hash or address>");
  }
  if (!mnemonic) throw new Error("Set cardano_mnemonic in contracts/.env.");

  const keyHash = keyHashOf(target);
  const next = command === "add" ? withAdvisor(datum, keyHash) : withoutAdvisor(datum, keyHash);
  const words = mnemonic.split(/\s+/);
  const admin = await role("admin", ACCOUNTS.admin, words);
  const relayer = await role("relayer", ACCOUNTS.relayer, words);
  if (!datum.admins.includes(admin.pkh)) throw new Error("Account 6 is not an admin of this registry.");
  if (datum.threshold > 1) throw new Error(`This registry needs ${datum.threshold} admins. Use the admin console.`);

  const { unsignedTx } = await buildRegistryUpdateTx(await context(relayer), {
    registry,
    next,
    signers: [admin.pkh],
    note: `${command} advisor ${keyHash}`,
  });
  const txHash = await signAndSubmit(`${command} ${keyHash}`, unsignedTx, [relayer, admin]);
  await waitForOutput(registryAddress(), txHash);
  console.log(`Done: ${explorerTxUrl(txHash)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
