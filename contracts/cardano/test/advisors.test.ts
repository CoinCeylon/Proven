// Wallet proofs: an advisor or admin signs a challenge with CIP-30 signData
// (MeshWallet here) and the relayer checks it before admins trust the key.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MeshWallet, deserializeAddress } from "@meshsdk/core";
import { Address } from "@meshsdk/core-cst";
import { keyHashFromAddress, keyHashFromAddressHex, verifyWalletProof, walletChallenge } from "../src/index.ts";

async function newWallet() {
  const wallet = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words: MeshWallet.brew() as string[] } });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  return { wallet, address, addressHex: Address.fromBech32(address).toBytes(), pkh: deserializeAddress(address).pubKeyHash };
}

describe("wallet proofs", () => {
  it("accepts a signature from the address's own key", async () => {
    const { wallet, address, addressHex, pkh } = await newWallet();
    const challenge = walletChallenge("user-advisor", "4f9a1c");
    const { signature, key } = await wallet.signData(challenge, address);
    assert.deepEqual(await verifyWalletProof({ addressHex, challenge, signature, key }), { ok: true, keyHash: pkh, address });
  });

  it("refuses a signature over another message", async () => {
    const { wallet, address, addressHex } = await newWallet();
    const { signature, key } = await wallet.signData(walletChallenge("user-advisor", "1111"), address);
    const result = await verifyWalletProof({ addressHex, challenge: walletChallenge("user-advisor", "2222"), signature, key });
    assert.equal(result.ok, false);
  });

  it("refuses a signature from a different wallet than the address", async () => {
    const signer = await newWallet();
    const claimed = await newWallet();
    const challenge = walletChallenge("user-advisor", "abcd");
    const { signature, key } = await signer.wallet.signData(challenge, signer.address);
    const result = await verifyWalletProof({ addressHex: claimed.addressHex, challenge, signature, key });
    assert.equal(result.ok, false);
  });

  it("reads the key hash from Preprod key addresses only", () => {
    const keyHash = "ab".repeat(28);
    assert.equal(keyHashFromAddressHex(`60${keyHash}`), keyHash, "enterprise");
    assert.equal(keyHashFromAddressHex(`00${keyHash}${"cd".repeat(28)}`), keyHash, "base");
    assert.throws(() => keyHashFromAddressHex(`61${keyHash}`), /Preprod/);
    assert.throws(() => keyHashFromAddressHex(`70${keyHash}`), /script/);
    assert.throws(() => keyHashFromAddressHex("e0abcd"), /base or enterprise/);
    assert.throws(() => keyHashFromAddress("addr1vx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzers66hrl8"), /Preprod/);
  });
});
