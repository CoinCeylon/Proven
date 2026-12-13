// Proof that a wallet belongs to an advisor or admin, before admins put its key
// in the registry. The person signs a one-time message with CIP-30 signData.
import { Address, HexBlob, blake2b, checkSignature, getPublicKeyFromCoseKey } from "@meshsdk/core-cst";
import { deserializeAddress } from "@meshsdk/core";

/** The text a person signs. It has spaces, so Mesh does not read it as hex. */
export function walletChallenge(profileId: string, nonce: string): string {
  return `Proven wallet check. Profile: ${profileId}. Nonce: ${nonce}`;
}

/**
 * Payment key hash of a Preprod key address (base or enterprise), given as
 * CIP-30 hex. Same rules as submit_wallet_proof in Supabase.
 */
export function keyHashFromAddressHex(addressHex: string): string {
  if (!/^[0-9a-f]{58}([0-9a-f]{56})?$/i.test(addressHex)) {
    throw new Error("Not a Cardano base or enterprise address.");
  }
  const header = parseInt(addressHex.slice(0, 2), 16);
  if ((header & 0x0f) !== 0) throw new Error("Use a Preprod (testnet) wallet.");
  // Types 0, 2, 4 and 6 have a key payment part; odd types are scripts.
  if (![0, 2, 4, 6].includes(header >> 4)) throw new Error("The address must belong to a key, not a script.");
  return addressHex.slice(2, 58).toLowerCase();
}

export function addressFromHex(addressHex: string): string {
  return Address.fromBytes(HexBlob(addressHex)).toBech32();
}

/** Payment key hash of a Preprod key address in bech32. */
export function keyHashFromAddress(address: string): string {
  if (!address.startsWith("addr_test1")) throw new Error("Use a Preprod (testnet) address.");
  const { pubKeyHash } = deserializeAddress(address);
  if (!pubKeyHash) throw new Error("The address must belong to a key, not a script.");
  return pubKeyHash;
}

export interface WalletProof {
  /** CIP-30 hex of the address that signed. */
  addressHex: string;
  challenge: string;
  /** COSE_Sign1 and COSE_Key, as CIP-30 signData returns them. */
  signature: string;
  key: string;
}

export type ProofCheck = { ok: true; keyHash: string; address: string } | { ok: false; reason: string };

export async function verifyWalletProof(proof: WalletProof): Promise<ProofCheck> {
  let keyHash: string;
  let address: string;
  try {
    keyHash = keyHashFromAddressHex(proof.addressHex);
    address = addressFromHex(proof.addressHex);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
  try {
    // checkSignature also loads the crypto library that blake2b needs.
    const valid = await checkSignature(proof.challenge, { signature: proof.signature, key: proof.key }, address);
    const publicKey = getPublicKeyFromCoseKey(proof.key).toString("hex");
    if (blake2b.hash(HexBlob(publicKey), 28) !== keyHash) {
      return { ok: false, reason: "The signing key is not the address's payment key." };
    }
    return valid ? { ok: true, keyHash, address } : { ok: false, reason: "The signature does not match the message." };
  } catch (error) {
    return { ok: false, reason: `Could not read the signature: ${error instanceof Error ? error.message : error}` };
  }
}
