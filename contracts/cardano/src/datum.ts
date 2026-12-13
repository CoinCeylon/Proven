import {
  byteString,
  conStr0,
  conStr1,
  conStr2,
  deserializeAddress,
  deserializeDatum,
  hexToString,
  integer,
  list,
  pubKeyAddress,
  resolveDataHash,
  scriptAddress,
  serializeAddressObj,
  serializeData,
  stringToHex,
  type PlutusData,
} from "@meshsdk/core";
import { NETWORK_ID } from "./blueprint.ts";

/** Same as min_contribution in escrow.ak. */
export const MIN_CONTRIBUTION = 10_000_000n;

/** Same as max_backers in escrow.ak: a refund pays them all in one transaction. */
export const MAX_BACKERS = 40;

/** Builders treat a time as passed one second after it, so the tx can start after it. */
const SLOT_MARGIN_MS = 1_000;

export interface Backer {
  /** Refund address. */
  address: string;
  /** Lovelace given. */
  lovelace: bigint;
}

/** EscrowDatum from escrow.ak. */
export interface EscrowDatum {
  /** Web app slug, stored as UTF-8 bytes. */
  campaignId: string;
  clubPkh: string;
  advisorPkh: string;
  relayerPkh: string;
  /** Lovelace. Contributions stop once it is reached. */
  goal: bigint;
  /** Contributions close at this time (POSIX ms) if the goal is not reached first. */
  fundingDeadline: number;
  /** Percent per milestone, sums to 100. */
  tranches: number[];
  /** One per milestone (POSIX ms). */
  deadlines: number[];
  /** Lovelace the club locked at creation. */
  deposit: bigint;
  /** Next milestone, 0-based. */
  currentTranche: number;
  backers: Backer[];
}

export interface OutRef {
  txHash: string;
  outputIndex: number;
}

export interface Payout {
  address: string;
  lovelace: bigint;
}

// Encoding (Mesh JSON)

/** Bech32 to Plutus Address. */
export function addressToData(address: string): PlutusData {
  const parts = deserializeAddress(address);
  const stakeHash = parts.stakeCredentialHash || parts.stakeScriptCredentialHash;
  const stakeIsScript = !parts.stakeCredentialHash && Boolean(parts.stakeScriptCredentialHash);
  const stake = stakeHash ? stakeHash : undefined;

  if (parts.pubKeyHash) {
    return pubKeyAddress(parts.pubKeyHash, stake, stakeIsScript);
  }
  if (parts.scriptHash) {
    return scriptAddress(parts.scriptHash, stake, stakeIsScript);
  }
  throw new Error(`Unsupported address: ${address}`);
}

export function datumToData(datum: EscrowDatum): PlutusData {
  return conStr0([
    byteString(stringToHex(datum.campaignId)),
    byteString(datum.clubPkh),
    byteString(datum.advisorPkh),
    byteString(datum.relayerPkh),
    integer(datum.goal),
    integer(datum.fundingDeadline),
    list(datum.tranches.map((percent) => integer(percent))),
    list(datum.deadlines.map((deadline) => integer(deadline))),
    integer(datum.deposit),
    integer(datum.currentTranche),
    // Aiken encodes a 2-tuple as a Plutus list.
    list(datum.backers.map((backer) => list([addressToData(backer.address), integer(backer.lovelace)]))),
  ]);
}

/** Decodes an escrow inline datum. */
export function datumFromCbor(cbor: string, networkId: number = NETWORK_ID): EscrowDatum {
  const data = deserializeDatum<any>(cbor);
  if (Number(data.constructor) !== 0 || data.fields?.length !== 11) {
    throw new Error("Not an EscrowDatum");
  }
  const f = data.fields;
  return {
    campaignId: hexToString(f[0].bytes),
    clubPkh: f[1].bytes,
    advisorPkh: f[2].bytes,
    relayerPkh: f[3].bytes,
    goal: BigInt(f[4].int),
    fundingDeadline: Number(f[5].int),
    tranches: f[6].list.map((percent: any) => Number(percent.int)),
    deadlines: f[7].list.map((deadline: any) => Number(deadline.int)),
    deposit: BigInt(f[8].int),
    currentTranche: Number(f[9].int),
    backers: f[10].list.map((entry: any) => ({
      address: serializeAddressObj(entry.list[0], networkId),
      lovelace: BigInt(entry.list[1].int),
    })),
  };
}

export function datumToCbor(datum: EscrowDatum): string {
  return serializeData(datumToData(datum), "JSON");
}

function outRefToData(seed: OutRef): PlutusData {
  return conStr0([byteString(seed.txHash), integer(seed.outputIndex)]);
}

/** Same as token_name in escrow.ak: blake2b_256 of the seed's CBOR. */
export function tokenNameFor(seed: OutRef): string {
  return resolveDataHash(outRefToData(seed), "JSON");
}

// Redeemers

export function contributeRedeemer(backerAddress: string, lovelace: bigint): PlutusData {
  return conStr0([addressToData(backerAddress), integer(lovelace)]);
}

/** Stored as UTF-8 so explorers show it. */
export function releaseRedeemer(midnightRef: string): PlutusData {
  return conStr1([byteString(stringToHex(midnightRef))]);
}

export function refundRedeemer(midnightRef: string = ""): PlutusData {
  return conStr2([byteString(stringToHex(midnightRef))]);
}

export function createCampaignRedeemer(seed: OutRef): PlutusData {
  return conStr0([outRefToData(seed)]);
}

export function burnTokenRedeemer(): PlutusData {
  return conStr1([]);
}

// Rules, same as the validator

const sum = (xs: number[]) => xs.reduce((total, x) => total + x, 0);

export function isFinalTranche(datum: EscrowDatum): boolean {
  return datum.currentTranche + 1 === datum.tranches.length;
}

/** Lovelace given by all backers. */
export function totalRaised(datum: EscrowDatum): bigint {
  return datum.backers.reduce((total, backer) => total + backer.lovelace, 0n);
}

/** Lovelace still needed to reach the goal. */
export function leftToGoal(datum: EscrowDatum): bigint {
  const left = datum.goal - totalRaised(datum);
  return left > 0n ? left : 0n;
}

/** Funding ends when the goal is reached or the funding deadline passes. */
export function fundingClosed(datum: EscrowDatum, now: number = Date.now()): boolean {
  return leftToGoal(datum) === 0n || now >= datum.fundingDeadline;
}

/**
 * Why a contribution is not possible now, or null. Pass the backer's address
 * to allow a repeat backer once the backer list is full.
 */
export function contributionProblem(
  datum: EscrowDatum,
  lovelace: bigint,
  now: number = Date.now(),
  backerAddress?: string
): string | null {
  const left = leftToGoal(datum);
  if (left === 0n) return "The campaign has reached its goal.";
  if (now >= datum.fundingDeadline) return "The funding period has ended.";
  const isRepeat = backerAddress !== undefined && datum.backers.some((backer) => backer.address === backerAddress);
  if (datum.backers.length >= MAX_BACKERS && !isRepeat) {
    return `This campaign already has ${MAX_BACKERS} backers, the most one escrow can refund. Only they can add more.`;
  }
  if (lovelace <= 0n) return "Give a positive amount.";
  if (lovelace > left) return `Only ${tadaText(left)} tADA is left to reach the goal.`;
  // The last backer may give less than the minimum to fill the goal.
  if (lovelace < MIN_CONTRIBUTION && lovelace !== left) {
    return `The minimum contribution is ${tadaText(MIN_CONTRIBUTION)} tADA, or exactly the ${tadaText(left)} tADA left.`;
  }
  return null;
}

const tadaText = (lovelace: bigint) => (Number(lovelace) / 1_000_000).toString();

/** True once the current milestone's deadline has passed. Anyone may then refund. */
export function milestoneDeadlinePassed(datum: EscrowDatum, now: number = Date.now()): boolean {
  const deadline = datum.deadlines[datum.currentTranche];
  return deadline !== undefined && now >= deadline + SLOT_MARGIN_MS;
}

/**
 * Why a Midnight vote on milestone `milestoneNumber` (1-based) should not open
 * now, or null. A vote only counts once funding has closed, because a release
 * is refused before that.
 */
export function openVoteProblem(datum: EscrowDatum, milestoneNumber: number, now: number = Date.now()): string | null {
  if (milestoneNumber !== datum.currentTranche + 1) {
    return `The escrow is waiting on milestone ${datum.currentTranche + 1}, not ${milestoneNumber}.`;
  }
  if (totalRaised(datum) === 0n) return "Nobody backed this campaign.";
  if (!fundingClosed(datum, now)) {
    return "Funding is still open. Open the vote once the goal is reached or the funding deadline passes.";
  }
  if (milestoneDeadlinePassed(datum, now)) {
    return `Milestone ${milestoneNumber}'s deadline has passed. The backers are refunded instead.`;
  }
  return null;
}

/** Merge into the backer's entry or append. */
export function addBacker(backers: Backer[], address: string, lovelace: bigint): Backer[] {
  const index = backers.findIndex((backer) => backer.address === address);
  if (index === -1) {
    return [...backers, { address, lovelace }];
  }
  return backers.map((backer, i) => (i === index ? { ...backer, lovelace: backer.lovelace + lovelace } : backer));
}

/** Datum after a contribution. */
export function afterContribution(datum: EscrowDatum, address: string, lovelace: bigint): EscrowDatum {
  return { ...datum, backers: addBacker(datum.backers, address, lovelace) };
}

/** What the club gets for the current milestone: its percent of what was raised. The last one gets everything. */
export function releaseAmount(datum: EscrowDatum, lockedLovelace: bigint): bigint {
  if (isFinalTranche(datum)) return lockedLovelace;
  const percent = datum.tranches[datum.currentTranche];
  if (percent === undefined) {
    throw new Error(`Campaign ${datum.campaignId} has no milestone ${datum.currentTranche + 1}`);
  }
  return (totalRaised(datum) * BigInt(percent)) / 100n;
}

/** Datum after a non-final release. */
export function afterRelease(datum: EscrowDatum): EscrowDatum {
  return { ...datum, currentTranche: datum.currentTranche + 1 };
}

/** Each backer's part of what is locked: given × locked / raised, rounded down. */
export function refundAmounts(datum: EscrowDatum, lockedLovelace: bigint): Payout[] {
  const raised = totalRaised(datum);
  if (raised === 0n) return [];
  return datum.backers.map((backer) => ({
    address: backer.address,
    lovelace: (backer.lovelace * lockedLovelace) / raised,
  }));
}

/** Why a new campaign is invalid, or null. */
export function campaignProblem(datum: EscrowDatum): string | null {
  const percent = sum(datum.tranches);
  if (!datum.campaignId) return "Campaign id is empty.";
  for (const pkh of [datum.clubPkh, datum.advisorPkh, datum.relayerPkh]) {
    if (!/^[0-9a-f]{56}$/i.test(pkh)) return `Not a key hash: ${pkh}`;
  }
  if (datum.goal < MIN_CONTRIBUTION) return "Goal is below the minimum contribution.";
  if (datum.deposit <= 0n) return "The deposit must be positive.";
  if (datum.tranches.length === 0) return "A campaign needs at least one milestone.";
  if (datum.tranches.some((percent) => !Number.isInteger(percent) || percent <= 0)) {
    return "Every milestone needs a whole positive percent.";
  }
  if (percent !== 100) return `Milestone percentages add up to ${percent}%, not 100%.`;
  if (datum.deadlines.length !== datum.tranches.length) return "Give one deadline per milestone.";
  if (datum.fundingDeadline >= datum.deadlines[0]) {
    return "Funding must close before the first milestone deadline.";
  }
  if (datum.deadlines.some((time, i) => i > 0 && time <= datum.deadlines[i - 1])) {
    return "Each milestone deadline must come after the one before.";
  }
  if (datum.currentTranche !== 0 || datum.backers.length > 0) {
    return "A new campaign starts at milestone 1 with no backers.";
  }
  return null;
}
