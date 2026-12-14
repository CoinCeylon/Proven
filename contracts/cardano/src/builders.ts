import {
  MeshTxBuilder,
  SLOT_CONFIG_NETWORK,
  deserializeAddress,
  unixTimeToEnclosingSlot,
  type IEvaluator,
  type IFetcher,
  type UTxO,
} from "@meshsdk/core";
import { ESCROW_POLICY_ID, ESCROW_SCRIPT_CBOR, escrowAddress } from "./blueprint.ts";
import {
  afterContribution,
  afterRelease,
  burnTokenRedeemer,
  campaignProblem,
  contributeRedeemer,
  contributionProblem,
  createCampaignRedeemer,
  datumToData,
  isFinalTranche,
  leftToGoal,
  refundAmounts,
  refundRedeemer,
  releaseAmount,
  releaseRedeemer,
  tokenNameFor,
  totalRaised,
  type EscrowDatum,
  type Payout,
} from "./datum.ts";
import { keyAddress } from "./keys.ts";
import { campaignUnit, withLovelace, type CampaignUtxo } from "./query.ts";
import type { RegistryUtxo } from "./registry.ts";

/** Creation deposit, covers the minimum UTxO. */
export const DEFAULT_DEPOSIT = 3_000_000n;

/** CIP-20 message label. */
export const MESSAGE_LABEL = 674;

type ProvenNetwork = "preprod" | "preview";

/** Wallet and chain access for the builders. */
export interface TxContext {
  fetcher: IFetcher;
  /** Defaults to Mesh's local evaluator. */
  evaluator?: IEvaluator;
  /** UTxOs of the paying wallet. */
  walletUtxos: UTxO[];
  changeAddress: string;
  /** Picked from walletUtxos when left out. */
  collateral?: UTxO;
  network?: ProvenNetwork;
  /** Defaults to Date.now(). */
  now?: number;
}

export interface BuiltTx {
  /** Unsigned tx CBOR. */
  unsignedTx: string;
  /** Datum of the new escrow output, if any. */
  datum?: EscrowDatum;
  /** Campaign token name. Set by create: store it to find the campaign later. */
  tokenName?: string;
  /** What the tx pays out of the escrow, after any top-up to the ledger minimum. */
  payouts?: Payout[];
  /** Lovelace left in the escrow, if it stays open. */
  escrowLovelace?: bigint;
  /** Key hashes that must sign besides the building wallet. */
  requiredSigners?: string[];
}

export function newBuilder(ctx: TxContext): MeshTxBuilder {
  return new MeshTxBuilder({
    fetcher: ctx.fetcher,
    evaluator: ctx.evaluator,
    network: ctx.network ?? "preprod",
  });
}

export function slotOf(ctx: TxContext, timeMs: number): number {
  return unixTimeToEnclosingSlot(timeMs, SLOT_CONFIG_NETWORK[ctx.network ?? "preprod"]);
}

const isCollateralCandidate = (utxo: UTxO) =>
  utxo.output.amount.length === 1 &&
  utxo.output.amount[0].unit === "lovelace" &&
  BigInt(utxo.output.amount[0].quantity) >= 5_000_000n;

/** First pure-ADA UTxO of 5 tADA or more. */
export function pickCollateral(utxos: UTxO[]): UTxO {
  const collateral = utxos.find(isCollateralCandidate);
  if (!collateral) {
    throw new Error("The wallet needs a UTxO with only ADA (5 tADA or more) for collateral.");
  }
  return collateral;
}

/** Wallet UTxOs minus the collateral, so the collateral is not spent. */
export function fundingUtxos(ctx: TxContext): UTxO[] {
  const collateral = ctx.collateral ?? ctx.walletUtxos.find(isCollateralCandidate);
  if (!collateral) return ctx.walletUtxos;
  const others = ctx.walletUtxos.filter(
    (utxo) =>
      utxo.input.txHash !== collateral.input.txHash || utxo.input.outputIndex !== collateral.input.outputIndex
  );
  return others.length > 0 ? others : ctx.walletUtxos;
}

function paymentKeyHash(address: string): string {
  const { pubKeyHash } = deserializeAddress(address);
  if (!pubKeyHash) {
    throw new Error(`${address} is not a key address.`);
  }
  return pubKeyHash;
}

/**
 * Pays at least the ledger's minimum for the output. A tiny release or refund
 * is topped up from the building wallet; the validator accepts paying more.
 * Adds the payout to `payouts`.
 */
function payAtLeast(builder: MeshTxBuilder, address: string, lovelace: bigint, payouts: Payout[]): MeshTxBuilder {
  const minimum = builder.calculateMinLovelaceForOutput({
    address,
    amount: [{ unit: "lovelace", quantity: lovelace.toString() }],
  });
  const paid = lovelace > minimum ? lovelace : minimum;
  payouts.push({ address, lovelace: paid });
  return builder.txOut(address, [{ unit: "lovelace", quantity: paid.toString() }]);
}

/** CIP-20 lines are at most 64 bytes. */
export function message(lines: string[]): { msg: string[] } {
  const chunks: string[] = [];
  for (const line of lines) {
    for (let i = 0; i < line.length; i += 64) {
      chunks.push(line.slice(i, i + 64));
    }
  }
  return { msg: chunks };
}

/** Spends the escrow UTxO with `redeemer`. */
function spendEscrow(ctx: TxContext, campaign: CampaignUtxo, redeemer: ReturnType<typeof releaseRedeemer>) {
  const collateral = ctx.collateral ?? pickCollateral(ctx.walletUtxos);
  const { utxo } = campaign;
  return newBuilder(ctx)
    .spendingPlutusScriptV3()
    .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
    .txInInlineDatumPresent()
    .txInRedeemerValue(redeemer, "JSON")
    .txInScript(ESCROW_SCRIPT_CBOR)
    .txInCollateral(
      collateral.input.txHash,
      collateral.input.outputIndex,
      collateral.output.amount,
      collateral.output.address
    );
}

// Create

export interface CreateCampaignParams {
  campaignId: string;
  clubPkh: string;
  advisorPkh: string;
  relayerPkh: string;
  /** Lovelace. */
  goal: bigint;
  /** Contributions close at this time (POSIX ms). */
  fundingDeadline: number;
  /** Percent per milestone, sums to 100. */
  tranches: number[];
  /** One per milestone (POSIX ms), after the funding deadline. */
  deadlines: number[];
  depositLovelace?: bigint;
  /** The advisor registry (findRegistry). The tx reads it; the escrow checks the advisor and relayer in it. */
  registry: RegistryUtxo;
  /** How long the club and advisor have to sign (ms). Defaults to 30 minutes; never past the funding deadline. */
  validForMs?: number;
}

/** Mints the campaign token and locks the deposit with it. Club and advisor sign. */
export async function buildCreateCampaignTx(ctx: TxContext, params: CreateCampaignParams): Promise<BuiltTx> {
  const { depositLovelace = DEFAULT_DEPOSIT, registry, validForMs = 30 * 60 * 1000, ...campaign } = params;
  const datum: EscrowDatum = {
    ...campaign,
    deposit: depositLovelace,
    currentTranche: 0,
    backers: [],
  };
  const problem = campaignProblem(datum);
  if (problem) {
    throw new Error(problem);
  }
  const now = ctx.now ?? Date.now();
  if (datum.fundingDeadline <= now) {
    throw new Error("The funding deadline is already in the past.");
  }
  if (!registry.datum.advisors.includes(datum.advisorPkh)) {
    throw new Error("The advisor is not in the advisor registry. Ask a Proven admin to add them.");
  }
  if (registry.datum.relayer !== datum.relayerPkh) {
    throw new Error("The campaign must name the relayer from the advisor registry.");
  }

  // Spending the seed makes the token name unique.
  const funding = fundingUtxos(ctx);
  const seed = funding[0];
  if (!seed) {
    throw new Error("The club wallet has no UTxOs.");
  }
  const seedRef = { txHash: seed.input.txHash, outputIndex: seed.input.outputIndex };
  const tokenName = tokenNameFor(seedRef);
  const collateral = ctx.collateral ?? pickCollateral(ctx.walletUtxos);
  // Must end before the funding deadline.
  const validUntil = Math.min(datum.fundingDeadline, now + validForMs);

  const unsignedTx = await newBuilder(ctx)
    .txIn(seed.input.txHash, seed.input.outputIndex, seed.output.amount, seed.output.address)
    .mintPlutusScriptV3()
    .mint("1", ESCROW_POLICY_ID, tokenName)
    .mintingScript(ESCROW_SCRIPT_CBOR)
    .mintRedeemerValue(createCampaignRedeemer(seedRef), "JSON")
    .readOnlyTxInReference(registry.utxo.input.txHash, registry.utxo.input.outputIndex)
    .txOut(escrowAddress(), [
      { unit: "lovelace", quantity: depositLovelace.toString() },
      { unit: campaignUnit(tokenName), quantity: "1" },
    ])
    .txOutInlineDatumValue(datumToData(datum), "JSON")
    .txInCollateral(collateral.input.txHash, collateral.input.outputIndex, collateral.output.amount, collateral.output.address)
    .requiredSignerHash(datum.clubPkh)
    .requiredSignerHash(datum.advisorPkh)
    .invalidHereafter(slotOf(ctx, validUntil))
    .metadataValue(MESSAGE_LABEL, message(["Proven: campaign created", `campaign: ${datum.campaignId}`]))
    .changeAddress(ctx.changeAddress)
    .selectUtxosFrom(funding.slice(1))
    .complete();

  return { unsignedTx, datum, tokenName };
}

// Contribute

export interface ContributeParams {
  campaign: CampaignUtxo;
  /** Refunds go to this address. */
  backerAddress: string;
  lovelace: bigint;
}

/** Adds the backer's lovelace while funding is open, up to the goal. Backer signs. */
export async function buildContributeTx(ctx: TxContext, params: ContributeParams): Promise<BuiltTx> {
  const { campaign, backerAddress, lovelace } = params;
  const { datum } = campaign;
  const now = ctx.now ?? Date.now();

  const problem = contributionProblem(datum, lovelace, now, backerAddress);
  if (problem) {
    throw new Error(problem);
  }

  const next = afterContribution(datum, backerAddress, lovelace);
  // Must end before the funding deadline.
  const validUntil = Math.min(datum.fundingDeadline, now + 30 * 60 * 1000);

  const unsignedTx = await spendEscrow(ctx, campaign, contributeRedeemer(backerAddress, lovelace))
    .txOut(escrowAddress(), withLovelace(campaign.utxo.output.amount, campaign.lovelace + lovelace))
    .txOutInlineDatumValue(datumToData(next), "JSON")
    .requiredSignerHash(paymentKeyHash(backerAddress))
    .invalidHereafter(slotOf(ctx, validUntil))
    .changeAddress(ctx.changeAddress)
    .selectUtxosFrom(fundingUtxos(ctx))
    .complete();

  return { unsignedTx, datum: next, escrowLovelace: campaign.lovelace + lovelace };
}

// Release

export interface ReleaseParams {
  campaign: CampaignUtxo;
  /**
   * Club wallet address; its key must be clubPkh. Defaults to the club key's
   * address with no stake part, which some wallets do not show.
   */
  clubAddress?: string;
  /** Hash of the Midnight transaction that closed the vote. */
  midnightRef: string;
  /** Evidence hash, written to metadata. */
  evidenceHash?: string;
}

/**
 * Pays the current milestone to the club once funding has closed (goal reached
 * or deadline passed). The last one closes the escrow. Relayer and advisor sign.
 */
export async function buildReleaseTx(ctx: TxContext, params: ReleaseParams): Promise<BuiltTx> {
  const { campaign, midnightRef, evidenceHash } = params;
  const { datum } = campaign;
  const now = ctx.now ?? Date.now();
  const clubAddress = params.clubAddress ?? keyAddress(datum.clubPkh);

  if (!midnightRef) {
    throw new Error("A release needs the Midnight vote reference.");
  }
  if (paymentKeyHash(clubAddress) !== datum.clubPkh) {
    throw new Error("The club address does not belong to this campaign's club.");
  }

  if (totalRaised(datum) === 0n) {
    throw new Error("Nobody backed this campaign, so there is nothing to release.");
  }
  const goalMet = leftToGoal(datum) === 0n;
  if (!goalMet && now < datum.fundingDeadline + 1_000) {
    throw new Error("Funding is still open. Release after the goal is reached or the funding deadline passes.");
  }

  const amount = releaseAmount(datum, campaign.lovelace);
  const milestone = datum.currentTranche + 1;
  let builder = spendEscrow(ctx, campaign, releaseRedeemer(midnightRef));
  if (!goalMet) {
    // Must start after the funding deadline.
    builder = builder.invalidBefore(slotOf(ctx, datum.fundingDeadline) + 1);
  }
  const payouts: Payout[] = [];
  builder = payAtLeast(builder, clubAddress, amount, payouts);

  let next: EscrowDatum | undefined;
  let escrowLovelace: bigint | undefined;
  if (isFinalTranche(datum)) {
    builder = burnToken(builder, campaign);
  } else {
    next = afterRelease(datum);
    // The escrow output grows with the backer list. If what is left is below
    // the ledger minimum, the building wallet tops it up.
    const rest = withLovelace(campaign.utxo.output.amount, campaign.lovelace - amount);
    const minimum = builder.calculateMinLovelaceForOutput({
      address: escrowAddress(),
      amount: rest,
      datum: { type: "Inline", data: { type: "JSON", content: datumToData(next) } },
    });
    escrowLovelace = campaign.lovelace - amount > minimum ? campaign.lovelace - amount : minimum;
    builder = builder
      .txOut(escrowAddress(), withLovelace(campaign.utxo.output.amount, escrowLovelace))
      .txOutInlineDatumValue(datumToData(next), "JSON");
  }

  const unsignedTx = await builder
    .requiredSignerHash(datum.relayerPkh)
    .requiredSignerHash(datum.advisorPkh)
    .metadataValue(
      MESSAGE_LABEL,
      message([
        `Proven: milestone ${milestone} released`,
        `campaign: ${datum.campaignId}`,
        `midnight: ${midnightRef}`,
        // The hash gets its own line, so a 64-hex SHA-256 fits one metadata string whole.
        ...(evidenceHash ? ['evidence sha-256:', evidenceHash] : []),
      ])
    )
    .changeAddress(ctx.changeAddress)
    .selectUtxosFrom(fundingUtxos(ctx))
    .complete();

  return {
    unsignedTx,
    datum: next,
    payouts,
    escrowLovelace,
    requiredSigners: [datum.relayerPkh, datum.advisorPkh],
  };
}

// Refund

export type RefundReason =
  /** The relayer signs. */
  | "vote-failed"
  /** Anyone, after the deadline. */
  | "milestone-missed";

export interface RefundParams {
  campaign: CampaignUtxo;
  reason: RefundReason;
  midnightRef?: string;
  /** Needed when there are no backers. */
  clubAddress?: string;
}

/** Pays every backer their part of what is locked, burns the token, closes the escrow. */
export async function buildRefundTx(ctx: TxContext, params: RefundParams): Promise<BuiltTx> {
  const { campaign, reason, midnightRef = "", clubAddress } = params;
  const { datum } = campaign;
  const now = ctx.now ?? Date.now();

  let builder = burnToken(spendEscrow(ctx, campaign, refundRedeemer(midnightRef)), campaign);
  const payouts: Payout[] = [];
  const requiredSigners: string[] = [];

  if (totalRaised(datum) === 0n) {
    if (!clubAddress || paymentKeyHash(clubAddress) !== datum.clubPkh) {
      throw new Error("Nobody backed this campaign: pass the club address to return its deposit.");
    }
    payouts.push({ address: clubAddress, lovelace: campaign.lovelace });
    requiredSigners.push(datum.clubPkh);
    builder = builder
      .txOut(clubAddress, [{ unit: "lovelace", quantity: campaign.lovelace.toString() }])
      .requiredSignerHash(datum.clubPkh);
  } else {
    for (const payout of refundAmounts(datum, campaign.lovelace)) {
      builder = payAtLeast(builder, payout.address, payout.lovelace, payouts);
    }

    if (reason === "vote-failed") {
      requiredSigners.push(datum.relayerPkh);
      builder = builder.requiredSignerHash(datum.relayerPkh);
    } else {
      const deadline = datum.deadlines[datum.currentTranche];
      if (deadline === undefined) {
        throw new Error(`Milestone ${datum.currentTranche + 1} has no deadline.`);
      }
      if (now < deadline + 1_000) {
        throw new Error("The deadline has not passed yet.");
      }
      // Must start after the deadline.
      builder = builder.invalidBefore(slotOf(ctx, deadline) + 1);
    }
  }

  const unsignedTx = await builder
    .metadataValue(
      MESSAGE_LABEL,
      message([
        `Proven: refund (${reason})`,
        `campaign: ${datum.campaignId}`,
        ...(midnightRef ? [`midnight: ${midnightRef}`] : []),
      ])
    )
    .changeAddress(ctx.changeAddress)
    .selectUtxosFrom(fundingUtxos(ctx))
    .complete();

  return { unsignedTx, payouts, requiredSigners };
}

function burnToken(builder: MeshTxBuilder, campaign: CampaignUtxo): MeshTxBuilder {
  return builder
    .mintPlutusScriptV3()
    .mint("-1", ESCROW_POLICY_ID, campaign.tokenName)
    .mintingScript(ESCROW_SCRIPT_CBOR)
    .mintRedeemerValue(burnTokenRedeemer(), "JSON");
}
