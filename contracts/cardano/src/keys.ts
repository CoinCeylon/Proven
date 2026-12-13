import { pubKeyAddress, serializeAddressObj } from "@meshsdk/core";
import { NETWORK_ID } from "./blueprint.ts";
import type { EscrowDatum } from "./datum.ts";

// The escrow only mints a campaign whose advisor and relayer are in the advisor
// registry (validators/registry.ak), so every campaign token at the escrow
// address was checked when it was created. Lookups can still ask for more keys,
// for example the relayer asks for its own key.

/** Keys a campaign must name. A missing field is not checked. */
export interface CampaignKeys {
  clubPkh?: string;
  advisorPkh?: string;
  /** Any one of these. */
  advisorPkhs?: readonly string[];
  relayerPkh?: string;
}

/** Default for lookups: the registry already checked the keys at creation. */
export const PROVEN_KEYS: CampaignKeys = {};

export function matchesKeys(datum: EscrowDatum, keys: CampaignKeys): boolean {
  return (
    (!keys.clubPkh || datum.clubPkh === keys.clubPkh) &&
    (!keys.advisorPkh || datum.advisorPkh === keys.advisorPkh) &&
    (!keys.advisorPkhs || keys.advisorPkhs.includes(datum.advisorPkh)) &&
    (!keys.relayerPkh || datum.relayerPkh === keys.relayerPkh)
  );
}

/** Address of a key with no stake part. The validator only checks the key. */
export function keyAddress(pkh: string, networkId: number = NETWORK_ID): string {
  return serializeAddressObj(pubKeyAddress(pkh), networkId);
}
