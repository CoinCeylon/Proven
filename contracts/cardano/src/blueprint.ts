import { applyCborEncoding, resolvePlutusScriptAddress } from "@meshsdk/core";
import blueprint from "../plutus.json" with { type: "json" };

/** 0 = testnet (Preprod). */
export const NETWORK_ID = 0;

const escrowValidator = blueprint.validators.find(
  (validator) => validator.title === "escrow.escrow.spend"
);

if (!escrowValidator) {
  throw new Error("plutus.json has no 'escrow.escrow.spend' validator. Run `aiken build`.");
}

/** Compiled validator, for txInScript. */
export const ESCROW_SCRIPT_CBOR = applyCborEncoding(escrowValidator.compiledCode);

/** Validator hash. */
export const ESCROW_SCRIPT_HASH = escrowValidator.hash;

/** The same script mints campaign tokens, so the policy id is the script hash. */
export const ESCROW_POLICY_ID = escrowValidator.hash;

/** Escrow address, no stake credential. */
export function escrowAddress(networkId: number = NETWORK_ID): string {
  return resolvePlutusScriptAddress({ code: ESCROW_SCRIPT_CBOR, version: "V3" }, networkId);
}
