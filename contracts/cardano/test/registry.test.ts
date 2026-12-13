// Advisor registry: datum encoding, deploy and update through the real
// validator (Mesh's offline evaluator), witness merging and the relayer's
// registry jobs.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MeshWallet, OfflineFetcher, pubKeyAddress, resolveTxHash, serializeAddressObj, type IFetcher, type UTxO } from "@meshsdk/core";
import { Transaction } from "@meshsdk/core-cst";
import {
  REGISTRY_POLICY_ID,
  REGISTRY_TOKEN_NAME,
  addWitnesses,
  buildRegistryDeployTx,
  buildRegistryUpdateTx,
  escrowChain,
  escrowScriptFor,
  findRegistry,
  registryAddress,
  registryFromCbor,
  registryProblem,
  registryScriptFor,
  registryToCbor,
  scriptHashOf,
  withAdvisor,
  withoutAdvisor,
  type RegistryDatum,
  type RegistryUtxo,
  type Signer,
  type TxContext,
} from "../src/index.ts";

const pkh = (digit: string) => digit.repeat(56);
const addressOf = (keyHash: string) => serializeAddressObj(pubKeyAddress(keyHash), 0);
const relayer = { pkh: pkh("3"), address: addressOf(pkh("3")) };
const advisor = pkh("2");
const newAdvisor = pkh("8");

/** Same datum as fixture_registry_cbor in validators/registry.ak. */
const FIXTURE: RegistryDatum = {
  admins: ["a1".repeat(28), "b2".repeat(28), "c3".repeat(28)],
  threshold: 2,
  relayer: pkh("3"),
  advisors: [pkh("2")],
};
const FIXTURE_CBOR =
  "d8799f9f581ca1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1581cb2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2581cc3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3ff02581c333333333333333333333333333333333333333333333333333333339f581c22222222222222222222222222222222222222222222222222222222ffff";

let fakeTx = 100;
function walletUtxos(fetcher: OfflineFetcher, address: string): { utxos: UTxO[]; collateral: UTxO } {
  const utxo = (lovelace: string): UTxO => {
    fakeTx += 1;
    return {
      input: { txHash: fakeTx.toString(16).padStart(64, "0"), outputIndex: 0 },
      output: { address, amount: [{ unit: "lovelace", quantity: lovelace }] },
    };
  };
  const spend = utxo("1000000000");
  const collateral = utxo("5000000");
  fetcher.addUTxOs([spend, collateral]);
  return { utxos: [spend, collateral], collateral };
}

function contextFor(fetcher: OfflineFetcher, address: string): TxContext {
  const wallet = walletUtxos(fetcher, address);
  return {
    fetcher: fetcher as unknown as IFetcher,
    walletUtxos: wallet.utxos,
    collateral: wallet.collateral,
    changeAddress: address,
    network: "preprod",
  };
}

function registryAt(fetcher: OfflineFetcher, datum: RegistryDatum): RegistryUtxo {
  const utxo: UTxO = {
    input: { txHash: "d".repeat(64), outputIndex: 0 },
    output: {
      address: registryAddress(),
      amount: [
        { unit: "lovelace", quantity: "2000000" },
        { unit: REGISTRY_POLICY_ID + REGISTRY_TOKEN_NAME, quantity: "1" },
      ],
      plutusData: registryToCbor(datum),
    },
  };
  fetcher.addUTxOs([utxo]);
  return { utxo, datum };
}

async function adminWallet(): Promise<{ wallet: MeshWallet; pkh: string }> {
  const wallet = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words: MeshWallet.brew() as string[] } });
  await wallet.init();
  const { pubKeyHash } = (await import("@meshsdk/core")).deserializeAddress(await wallet.getChangeAddress());
  return { wallet, pkh: pubKeyHash };
}

const vkeyCount = (tx: string) => Transaction.fromCbor(tx as never).witnessSet().vkeys()?.size() ?? 0;

describe("registry datum", () => {
  it("encodes like Aiken", () => {
    assert.equal(registryToCbor(FIXTURE), FIXTURE_CBOR);
    assert.deepEqual(registryFromCbor(FIXTURE_CBOR), FIXTURE);
  });

  it("checks the same rules as the validator", () => {
    assert.equal(registryProblem(FIXTURE), null);
    assert.match(registryProblem({ ...FIXTURE, threshold: 0 })!, /At least one/);
    assert.match(registryProblem({ ...FIXTURE, threshold: 4 })!, /higher than/);
    assert.match(registryProblem({ ...FIXTURE, advisors: [advisor, advisor] })!, /listed twice/);
    assert.match(registryProblem({ ...FIXTURE, relayer: "01" })!, /relayer/);
  });

  it("adds and removes an advisor", () => {
    assert.deepEqual(withAdvisor(FIXTURE, newAdvisor).advisors, [advisor, newAdvisor]);
    assert.deepEqual(withoutAdvisor(FIXTURE, advisor).advisors, []);
    assert.throws(() => withAdvisor(FIXTURE, advisor), /already/);
    assert.throws(() => withoutAdvisor(FIXTURE, newAdvisor), /not in the registry/);
  });
});

describe("registry transactions (offline, real validator)", () => {
  it("deploys: mints the token once, from the seed, to the registry script", async () => {
    const fetcher = new OfflineFetcher("preprod");
    const ctx = contextFor(fetcher, relayer.address);
    const datum = { admins: [pkh("6")], threshold: 1, relayer: relayer.pkh, advisors: [advisor] };
    const built = await buildRegistryDeployTx(ctx, datum);
    assert.deepEqual(built.seed, { txHash: ctx.walletUtxos[0].input.txHash, outputIndex: 0 });
    assert.equal(built.registryPolicyId, scriptHashOf(registryScriptFor(built.seed)));
    assert.equal(built.escrowHash, scriptHashOf(escrowScriptFor(built.registryPolicyId)));
    assert.ok(built.escrowAddress.startsWith("addr_test1w"));
  });

  it("refuses to deploy an invalid list", async () => {
    const fetcher = new OfflineFetcher("preprod");
    await assert.rejects(
      buildRegistryDeployTx(contextFor(fetcher, relayer.address), { admins: [], threshold: 1, relayer: relayer.pkh, advisors: [] }),
      /higher than/
    );
  });

  it("adds an advisor when the admin signs, and the witness set merges into the tx", async () => {
    const fetcher = new OfflineFetcher("preprod");
    const admin = await adminWallet();
    const registry = registryAt(fetcher, { admins: [admin.pkh], threshold: 1, relayer: relayer.pkh, advisors: [advisor] });
    const { unsignedTx } = await buildRegistryUpdateTx(contextFor(fetcher, relayer.address), {
      registry,
      next: withAdvisor(registry.datum, newAdvisor),
      signers: [admin.pkh],
    });

    // A CIP-30 wallet returns only its witness set.
    const witnessSet = await admin.wallet.signTx(unsignedTx, true, false);
    const merged = addWitnesses(unsignedTx, [witnessSet]);
    assert.equal(vkeyCount(merged), 1);
    assert.equal(resolveTxHash(merged), resolveTxHash(unsignedTx), "witnesses don't change the tx id");
  });

  it("removes an advisor", async () => {
    const fetcher = new OfflineFetcher("preprod");
    const registry = registryAt(fetcher, { ...FIXTURE, advisors: [advisor, newAdvisor] });
    await buildRegistryUpdateTx(contextFor(fetcher, relayer.address), {
      registry,
      next: withoutAdvisor(registry.datum, advisor),
      signers: [FIXTURE.admins[0], FIXTURE.admins[2]],
    });
  });

  it("refuses too few admins or a signer who is not an admin", async () => {
    const fetcher = new OfflineFetcher("preprod");
    const registry = registryAt(fetcher, FIXTURE);
    const ctx = contextFor(fetcher, relayer.address);
    const next = withAdvisor(FIXTURE, newAdvisor);
    await assert.rejects(buildRegistryUpdateTx(ctx, { registry, next, signers: [FIXTURE.admins[0]] }), /needs 2/);
    await assert.rejects(
      buildRegistryUpdateTx(ctx, { registry, next, signers: [FIXTURE.admins[0], pkh("9")] }),
      /Only registry admins/
    );
  });

  it("finds the registry by its token", async () => {
    const fetcher = new OfflineFetcher("preprod");
    registryAt(fetcher, FIXTURE);
    const found = await findRegistry(fetcher as unknown as IFetcher);
    assert.deepEqual(found.datum, FIXTURE);
  });
});

describe("relayer registry jobs (offline)", () => {
  it("builds a change, adds the admin's witnesses, signs last and sends", async () => {
    const fetcher = new OfflineFetcher("preprod");
    const admin = await adminWallet();
    registryAt(fetcher, { admins: [admin.pkh], threshold: 1, relayer: relayer.pkh, advisors: [advisor] });
    const wallet = walletUtxos(fetcher, relayer.address).utxos;
    const signed: string[] = [];
    const relayerSigner: Signer = {
      getChangeAddress: async () => relayer.address,
      getUtxos: async () => wallet,
      signTx: async (tx) => {
        signed.push(`relayer saw ${vkeyCount(tx)} witness(es)`);
        return tx;
      },
    };
    const sent: string[] = [];
    const chain = escrowChain({
      fetcher: fetcher as unknown as IFetcher,
      submitter: { submitTx: async (tx: string) => (sent.push(tx), resolveTxHash(tx)) },
      relayer: relayerSigner,
    });

    const view = await chain.registry();
    assert.equal(view.ref, `${"d".repeat(64)}#0`);

    const { unsignedTx, validUntil } = await chain.prepareRegistryChange({ kind: "add", keyHash: newAdvisor, signers: [admin.pkh] });
    assert.ok(validUntil > Date.now());
    const witnessSet = await admin.wallet.signTx(unsignedTx, true, false);
    const { txHash } = await chain.submitWithWitnesses(unsignedTx, [witnessSet]);
    assert.equal(txHash, resolveTxHash(unsignedTx));
    assert.deepEqual(signed, ["relayer saw 1 witness(es)"]);
    assert.equal(vkeyCount(sent[0]), 1);
  });

  it("reports the relayer wallet's health", async () => {
    const fetcher = new OfflineFetcher("preprod");
    const wallet = walletUtxos(fetcher, relayer.address).utxos;
    const chain = escrowChain({
      fetcher: fetcher as unknown as IFetcher,
      submitter: { submitTx: async () => "" },
      relayer: { getChangeAddress: async () => relayer.address, getUtxos: async () => wallet, signTx: async (tx) => tx },
    });
    assert.deepEqual(await chain.health(), { address: relayer.address, lovelace: 1_005_000_000n, collateral: true });
  });
});
