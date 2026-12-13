/**
 * Puts the advisor registry on Preprod, once. The escrow address depends on
 * the registry, so this runs before any campaign is created.
 *
 *   npm run deploy-registry
 *
 * First list: admin = account 6, threshold 1, relayer = account 3,
 * advisors = [account 2]. The relayer pays. Writes deployments/preprod.json;
 * commit that file so every app and service uses the same escrow.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REGISTRY_DEPLOYED, buildRegistryDeployTx, explorerTxUrl, type Deployment } from "../src/index.ts";
import { ACCOUNTS, context, mnemonic, role, signAndSubmit, waitForOutput } from "./wallets.ts";

const deploymentPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "deployments", "preprod.json");

async function main(): Promise<void> {
  if (REGISTRY_DEPLOYED) {
    throw new Error("deployments/preprod.json already names a registry. Clear registrySeed to deploy a new one.");
  }
  if (!mnemonic) throw new Error("Set cardano_mnemonic in contracts/.env.");

  const words = mnemonic.split(/\s+/);
  const admin = await role("admin", ACCOUNTS.admin, words);
  const advisor = await role("advisor", ACCOUNTS.advisor, words);
  const relayer = await role("relayer", ACCOUNTS.relayer, words);

  const datum = { admins: [admin.pkh], threshold: 1, relayer: relayer.pkh, advisors: [advisor.pkh] };
  console.log("Deploying the advisor registry");
  console.log(`  admin:    ${admin.pkh} (${admin.address})`);
  console.log(`  relayer:  ${relayer.pkh}`);
  console.log(`  advisor:  ${advisor.pkh}`);

  const built = await buildRegistryDeployTx(await context(relayer), datum);
  const txHash = await signAndSubmit("deploy (relayer pays)", built.unsignedTx, [relayer]);
  await waitForOutput(built.registryAddress, txHash);

  const deployment: Deployment = {
    network: "preprod",
    registrySeed: built.seed,
    registryPolicyId: built.registryPolicyId,
    registryAddress: built.registryAddress,
    escrowHash: built.escrowHash,
    escrowAddress: built.escrowAddress,
    deployTx: txHash,
    deployedAt: new Date().toISOString(),
  };
  writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2) + "\n");

  console.log("\nWrote deployments/preprod.json");
  console.log(`  registry:        ${built.registryAddress}`);
  console.log(`  registry policy: ${built.registryPolicyId}`);
  console.log(`  escrow:          ${built.escrowAddress}`);
  console.log(`  escrow hash:     ${built.escrowHash}`);
  console.log(`  tx:              ${explorerTxUrl(txHash)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
