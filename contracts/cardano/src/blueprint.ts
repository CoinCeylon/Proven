import { applyParamsToScript, resolvePlutusScriptAddress, resolveScriptHash, stringToHex } from "@meshsdk/core";
import blueprint from "../plutus.json" with { type: "json" };
import deployment from "../deployments/preprod.json" with { type: "json" };

/** 0 = testnet (Preprod). */
export const NETWORK_ID = 0;

export interface Deployment {
  network: string;
  /** The UTxO spent to mint the registry token. Null until deployed. */
  registrySeed: { txHash: string; outputIndex: number } | null;
  registryPolicyId?: string;
  registryAddress?: string;
  escrowHash?: string;
  escrowAddress?: string;
  deployTx?: string;
  deployedAt?: string;
}

function compiledCode(title: string): string {
  const validator = blueprint.validators.find((v) => v.title === title);
  if (!validator) {
    throw new Error(`plutus.json has no '${title}' validator. Run \`aiken build\`.`);
  }
  return validator.compiledCode;
}

/** The registry script for a seed. */
export function registryScriptFor(seed: { txHash: string; outputIndex: number }): string {
  return applyParamsToScript(
    compiledCode("registry.registry.spend"),
    [{ constructor: 0, fields: [{ bytes: seed.txHash }, { int: seed.outputIndex }] }],
    "JSON"
  );
}

/** The escrow script that reads the registry with this policy id. */
export function escrowScriptFor(registryPolicyId: string): string {
  return applyParamsToScript(compiledCode("escrow.escrow.spend"), [{ bytes: registryPolicyId }], "JSON");
}

export function scriptHashOf(script: string): string {
  return resolveScriptHash(script, "V3");
}

export function scriptAddressOf(script: string, networkId: number = NETWORK_ID): string {
  return resolvePlutusScriptAddress({ code: script, version: "V3" }, networkId);
}

/** Stands in for the seed before the registry is deployed, so the code and tests still load. */
const UNDEPLOYED_SEED = { txHash: "00".repeat(32), outputIndex: 0 };

export const DEPLOYMENT: Deployment = deployment as Deployment;

/** False until `npm run deploy-registry` has run. Scripts that use Preprod refuse to run before. */
export const REGISTRY_DEPLOYED = DEPLOYMENT.registrySeed !== null;

/** Registry script. It also mints the registry token, so its hash is the policy id. */
export const REGISTRY_SCRIPT_CBOR = registryScriptFor(DEPLOYMENT.registrySeed ?? UNDEPLOYED_SEED);
export const REGISTRY_POLICY_ID = scriptHashOf(REGISTRY_SCRIPT_CBOR);
/** Hex of "registry", as in lib/proven/registry_datum.ak. */
export const REGISTRY_TOKEN_NAME = stringToHex("registry");

/** Compiled escrow validator, for txInScript. */
export const ESCROW_SCRIPT_CBOR = escrowScriptFor(REGISTRY_POLICY_ID);

/** Validator hash. */
export const ESCROW_SCRIPT_HASH = scriptHashOf(ESCROW_SCRIPT_CBOR);

/** The same script mints campaign tokens, so the policy id is the script hash. */
export const ESCROW_POLICY_ID = ESCROW_SCRIPT_HASH;

if (REGISTRY_DEPLOYED && (DEPLOYMENT.registryPolicyId !== REGISTRY_POLICY_ID || DEPLOYMENT.escrowHash !== ESCROW_SCRIPT_HASH)) {
  throw new Error(
    "plutus.json does not match deployments/preprod.json. Build the validators that were deployed, or deploy again."
  );
}

/** Escrow address, no stake credential. */
export function escrowAddress(networkId: number = NETWORK_ID): string {
  return scriptAddressOf(ESCROW_SCRIPT_CBOR, networkId);
}

/** Registry address, no stake credential. */
export function registryAddress(networkId: number = NETWORK_ID): string {
  return scriptAddressOf(REGISTRY_SCRIPT_CBOR, networkId);
}
