import { pubKeyAddress, serializeAddressObj } from "@meshsdk/core";
import { NETWORK_ID } from "./blueprint.ts";
import type { EscrowDatum } from "./datum.ts";

// The validator accepts any club, advisor and relayer key a campaign names.
// The app and the relayer only trust campaigns that name the team's relayer
// and an approved staff advisor, so a look-alike campaign is ignored.

/** Team relayer on Preprod (account 3 of the demo mnemonic). A key hash, not a secret. */
export const PROVEN_RELAYER_PKH = "03499d70ea3f35f223d6e645241c9b60c79ac74c20b2877adef265cb";

/** Approved staff advisors on Preprod (account 2 of the demo mnemonic). */
export const PROVEN_ADVISOR_PKHS: readonly string[] = ["4d9ea6479b0774524958319ddd2bd8b67f2a0f4d0d64faeffb94d80a"];

/** Keys a campaign must name. A missing field is not checked. */
export interface CampaignKeys {
  clubPkh?: string;
  advisorPkh?: string;
  /** Any one of these. */
  advisorPkhs?: readonly string[];
  relayerPkh?: string;
}

export const PROVEN_KEYS: CampaignKeys = {
  relayerPkh: PROVEN_RELAYER_PKH,
  advisorPkhs: PROVEN_ADVISOR_PKHS,
};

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
