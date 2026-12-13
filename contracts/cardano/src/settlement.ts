import { buildRefundTx, buildReleaseTx, type BuiltTx, type RefundReason, type TxContext } from "./builders.ts";
import { milestoneDeadlinePassed } from "./datum.ts";
import type { CampaignUtxo } from "./query.ts";

/** GET /campaigns/:cid/result from the Midnight vote service. */
export interface VoteResult {
  campaignId: string;
  /** The app's milestone id. Only checked by the relayer, not here. */
  milestoneId: string;
  yesVotes: number;
  noVotes: number;
  passed: boolean;
  /** The close tx hash once closed, the contract address before. Not used here. */
  proofRef?: string;
  state?: "setup" | "open" | "closed";
  /** Backers registered on Midnight. 60% of them must approve. */
  backerCount: number;
  /** Hash of the Midnight transaction that closed the vote. Null while it is open. */
  closeTxHash: string | null;
}

export interface SettlementParams {
  campaign: CampaignUtxo;
  vote: VoteResult;
  /** 1-based, as the app numbers milestones. */
  milestoneNumber: number;
  /** Club wallet address. Defaults to the club key's address with no stake part. */
  clubAddress?: string;
  /** Evidence fingerprint, written to the release metadata. */
  evidenceHash?: string;
}

export interface Settlement extends BuiltTx {
  kind: "release" | "refund";
  /** Set for a refund. */
  reason?: RefundReason;
  /** The Midnight close tx hash, as put in the redeemer. */
  midnightRef: string;
  /** 1-based. */
  milestone: number;
}

/**
 * Turns a closed Midnight vote into a Cardano tx.
 * Passed: release (relayer and advisor sign). Failed: refund (relayer signs).
 * Past the milestone deadline: refund, even if the vote passed.
 */
export async function buildSettlementTx(ctx: TxContext, params: SettlementParams): Promise<Settlement> {
  const { campaign, vote, milestoneNumber, clubAddress, evidenceHash } = params;
  const { datum } = campaign;
  const now = ctx.now ?? Date.now();

  if (vote.state && vote.state !== "closed") {
    throw new Error(`The vote is still ${vote.state}.`);
  }
  if (!vote.closeTxHash) {
    throw new Error("The vote service has no close transaction for this vote yet.");
  }
  if (vote.campaignId !== datum.campaignId) {
    throw new Error(`Vote is for "${vote.campaignId}", escrow is for "${datum.campaignId}".`);
  }
  if (milestoneNumber !== datum.currentTranche + 1) {
    throw new Error(
      `Vote is for milestone ${milestoneNumber}, but the escrow is waiting on milestone ${datum.currentTranche + 1}.`
    );
  }
  // With nobody registered, 0 yes votes count as 60% of 0.
  if (vote.backerCount === 0) {
    throw new Error("Nobody was registered to vote on Midnight, so the result does not count.");
  }

  const midnightRef = vote.closeTxHash;
  const base = { midnightRef, milestone: milestoneNumber };

  if (milestoneDeadlinePassed(datum, now)) {
    const built = await buildRefundTx(ctx, { campaign, reason: "milestone-missed", midnightRef });
    return { ...built, ...base, kind: "refund", reason: "milestone-missed" };
  }
  if (vote.passed) {
    const built = await buildReleaseTx(ctx, { campaign, clubAddress, midnightRef, evidenceHash });
    return { ...built, ...base, kind: "release" };
  }
  const built = await buildRefundTx(ctx, { campaign, reason: "vote-failed", midnightRef });
  return { ...built, ...base, kind: "refund", reason: "vote-failed" };
}
