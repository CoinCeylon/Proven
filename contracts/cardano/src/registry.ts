// The advisor registry: one UTxO at the registry script, holding the registry
// token and the list of admins, the relayer and the staff advisors. The escrow
// reads it when a campaign is created (validators/registry.ak).
import {
  byteString,
  conStr0,
  deserializeDatum,
  integer,
  list,
  serializeData,
  type Asset,
  type IFetcher,
  type PlutusData,
  type UTxO,
} from "@meshsdk/core";
import { addVKeyWitnessSetToTransaction } from "@meshsdk/core-cst";
import {
  ESCROW_SCRIPT_CBOR,
  REGISTRY_POLICY_ID,
  REGISTRY_SCRIPT_CBOR,
  REGISTRY_TOKEN_NAME,
  escrowScriptFor,
  registryAddress,
  registryScriptFor,
  scriptAddressOf,
  scriptHashOf,
} from "./blueprint.ts";
import { MESSAGE_LABEL, fundingUtxos, message, newBuilder, pickCollateral, slotOf, type TxContext } from "./builders.ts";

export interface RegistryDatum {
  /** Key hashes that may change the registry. */
  admins: string[];
  /** How many admins must sign a change. */
  threshold: number;
  /** Key hash of the team relayer. */
  relayer: string;
  /** Key hashes of the staff advisors. */
  advisors: string[];
}

export interface RegistryUtxo {
  utxo: UTxO;
  datum: RegistryDatum;
}

export function registryToData(datum: RegistryDatum): PlutusData {
  return conStr0([
    list(datum.admins.map((key) => byteString(key))),
    integer(datum.threshold),
    byteString(datum.relayer),
    list(datum.advisors.map((key) => byteString(key))),
  ]);
}

export function registryToCbor(datum: RegistryDatum): string {
  return serializeData(registryToData(datum), "JSON");
}

export function registryFromCbor(cbor: string): RegistryDatum {
  const data = deserializeDatum<any>(cbor);
  if (Number(data.constructor) !== 0 || data.fields?.length !== 4) {
    throw new Error("Not a RegistryDatum");
  }
  const [admins, threshold, relayer, advisors] = data.fields;
  return {
    admins: admins.list.map((key: any) => key.bytes),
    threshold: Number(threshold.int),
    relayer: relayer.bytes,
    advisors: advisors.list.map((key: any) => key.bytes),
  };
}

const isKeyHash = (key: string) => /^[0-9a-f]{56}$/.test(key);

/** Same rules as valid_registry in lib/proven/registry_datum.ak. */
export function registryProblem(datum: RegistryDatum): string | null {
  if (datum.threshold < 1) return "At least one admin must sign a change.";
  if (datum.threshold > datum.admins.length) return "The threshold is higher than the number of admins.";
  if (!isKeyHash(datum.relayer)) return "The relayer is not a key hash.";
  if (![...datum.admins, ...datum.advisors].every(isKeyHash)) return "Every admin and advisor must be a key hash.";
  if (new Set(datum.admins).size !== datum.admins.length) return "An admin is listed twice.";
  if (new Set(datum.advisors).size !== datum.advisors.length) return "An advisor is listed twice.";
  return null;
}

export function withAdvisor(datum: RegistryDatum, keyHash: string): RegistryDatum {
  if (datum.advisors.includes(keyHash)) throw new Error("This advisor is already in the registry.");
  return { ...datum, advisors: [...datum.advisors, keyHash] };
}

export function withoutAdvisor(datum: RegistryDatum, keyHash: string): RegistryDatum {
  if (!datum.advisors.includes(keyHash)) throw new Error("This advisor is not in the registry.");
  return { ...datum, advisors: datum.advisors.filter((key) => key !== keyHash) };
}

const registryUnit = () => REGISTRY_POLICY_ID + REGISTRY_TOKEN_NAME;

/** The registry UTxO. Throws if it is missing or has no readable datum. */
export async function findRegistry(fetcher: IFetcher): Promise<RegistryUtxo> {
  const utxos = await fetcher.fetchAddressUTxOs(registryAddress());
  const found = utxos.filter((utxo) => utxo.output.amount.some((asset) => asset.unit === registryUnit()));
  if (found.length !== 1 || !found[0].output.plutusData) {
    throw new Error("The advisor registry was not found. Run `npm run deploy-registry` first.");
  }
  return { utxo: found[0], datum: registryFromCbor(found[0].output.plutusData) };
}

// Deploy

export interface RegistryDeployment {
  unsignedTx: string;
  seed: { txHash: string; outputIndex: number };
  registryPolicyId: string;
  registryAddress: string;
  escrowHash: string;
  escrowAddress: string;
}

/**
 * Mints the registry token once and locks it with the first list. The
 * building wallet pays and its first UTxO is the seed.
 */
export async function buildRegistryDeployTx(ctx: TxContext, datum: RegistryDatum): Promise<RegistryDeployment> {
  const problem = registryProblem(datum);
  if (problem) throw new Error(problem);

  const funding = fundingUtxos(ctx);
  const seed = funding[0];
  if (!seed) throw new Error("The wallet has no UTxOs.");
  const seedRef = { txHash: seed.input.txHash, outputIndex: seed.input.outputIndex };
  const script = registryScriptFor(seedRef);
  const policyId = scriptHashOf(script);
  const address = scriptAddressOf(script);
  const escrow = escrowScriptFor(policyId);

  const unsignedTx = await newBuilder(ctx)
    .txIn(seed.input.txHash, seed.input.outputIndex, seed.output.amount, seed.output.address)
    .mintPlutusScriptV3()
    .mint("1", policyId, REGISTRY_TOKEN_NAME)
    .mintingScript(script)
    .mintRedeemerValue(conStr0([]), "JSON")
    .txOut(address, [{ unit: policyId + REGISTRY_TOKEN_NAME, quantity: "1" }])
    .txOutInlineDatumValue(registryToData(datum), "JSON")
    .txInCollateral(...collateralArgs(ctx))
    .metadataValue(MESSAGE_LABEL, message(["Proven: advisor registry created"]))
    .changeAddress(ctx.changeAddress)
    .selectUtxosFrom(funding.slice(1))
    .complete();

  return {
    unsignedTx,
    seed: seedRef,
    registryPolicyId: policyId,
    registryAddress: address,
    escrowHash: scriptHashOf(escrow),
    escrowAddress: scriptAddressOf(escrow),
  };
}

function collateralArgs(ctx: TxContext): [string, number, Asset[], string] {
  const collateral = ctx.collateral ?? pickCollateral(ctx.walletUtxos);
  return [collateral.input.txHash, collateral.input.outputIndex, collateral.output.amount, collateral.output.address];
}

// Update

export interface RegistryUpdateParams {
  registry: RegistryUtxo;
  next: RegistryDatum;
  /** Admin key hashes that will sign. At least `threshold` of the current admins. */
  signers: string[];
  /** One line for the CIP-20 message. */
  note?: string;
  /** The tx can't be sent after this (POSIX ms). Defaults to 30 minutes from now. */
  validUntil?: number;
}

/**
 * Changes the registry. The building wallet pays the fee; the admins in
 * `signers` add their signatures before it is sent.
 */
export async function buildRegistryUpdateTx(ctx: TxContext, params: RegistryUpdateParams): Promise<{ unsignedTx: string }> {
  const { registry, next, signers, note } = params;
  const validUntil = params.validUntil ?? (ctx.now ?? Date.now()) + 30 * 60 * 1000;
  const problem = registryProblem(next);
  if (problem) throw new Error(problem);
  const admins = signers.filter((key) => registry.datum.admins.includes(key));
  if (admins.length !== signers.length) throw new Error("Only registry admins can sign a change.");
  if (new Set(admins).size < registry.datum.threshold) {
    throw new Error(`A change needs ${registry.datum.threshold} admin signature(s).`);
  }

  const { utxo } = registry;
  let builder = newBuilder(ctx)
    .spendingPlutusScriptV3()
    .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
    .txInInlineDatumPresent()
    .txInRedeemerValue(conStr0([]), "JSON")
    .txInScript(REGISTRY_SCRIPT_CBOR)
    .txInCollateral(...collateralArgs(ctx));

  // A longer list needs more lovelace in the output; the building wallet tops it up.
  const value = utxo.output.amount;
  const datum = { type: "Inline" as const, data: { type: "JSON" as const, content: registryToData(next) } };
  const minimum = builder.calculateMinLovelaceForOutput({ address: utxo.output.address, amount: value, datum });
  const lovelace = BigInt(value.find((asset) => asset.unit === "lovelace")?.quantity ?? "0");
  const amount: Asset[] = [
    { unit: "lovelace", quantity: (lovelace > minimum ? lovelace : minimum).toString() },
    ...value.filter((asset) => asset.unit !== "lovelace"),
  ];
  builder = builder.txOut(utxo.output.address, amount).txOutInlineDatumValue(registryToData(next), "JSON");
  for (const key of new Set(admins)) builder = builder.requiredSignerHash(key);

  const unsignedTx = await builder
    .invalidHereafter(slotOf(ctx, validUntil))
    .metadataValue(MESSAGE_LABEL, message(["Proven: advisor registry updated", ...(note ? [note] : [])]))
    .changeAddress(ctx.changeAddress)
    .selectUtxosFrom(fundingUtxos(ctx))
    .complete();
  return { unsignedTx };
}

/** Adds witness sets (CIP-30 signTx results) to a transaction. */
export function addWitnesses(tx: string, witnessSets: string[]): string {
  return witnessSets.reduce((signed, witnessSet) => addVKeyWitnessSetToTransaction(signed, witnessSet), tx);
}

/** True when the escrow in use reads this registry. Guards against a stale plutus.json. */
export function escrowReadsRegistry(): boolean {
  return ESCROW_SCRIPT_CBOR === escrowScriptFor(REGISTRY_POLICY_ID);
}
