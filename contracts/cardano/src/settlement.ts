import { buildRefundTx, buildReleaseTx, type BuiltTx, type TxContext } from "./builders.js";
import type { CampaignUtxo } from "./query.js";

/** GET /campaigns/:cid/result from the vote service. */
export interface VoteResult {
  campaignId: string;
  milestoneId: string;
  yesVotes: number;
  noVotes: number;
  passed: boolean;
  /** Midnight contract address. */
  proofRef: string;
  state?: "setup" | "open" | "closed";
}

export interface SettlementParams {
  campaign: CampaignUtxo;
  vote: VoteResult;
  clubAddress: string;
  /** closeVote tx id, if the vote service returns it. */
  closeTxId?: string;
  evidenceHash?: string;
  /** 0-based. Defaults to m<n> as n - 1. */
  milestoneIndex?: number;
}

export interface Settlement extends BuiltTx {
  kind: "release" | "refund";
  midnightRef: string;
  /** 1-based. */
  milestone: number;
}

/** "m1" -> 0. */
export function milestoneIndexFromId(milestoneId: string): number {
  const match = /^m(\d+)$/.exec(milestoneId);
  if (!match || Number(match[1]) < 1) {
    throw new Error(`Cannot map milestone id "${milestoneId}" to a milestone number. Pass milestoneIndex.`);
  }
  return Number(match[1]) - 1;
}

/** Vote passed: release. Failed: refund. Relayer signs, then advisor signs and submits. */
export async function buildSettlementTx(ctx: TxContext, params: SettlementParams): Promise<Settlement> {
  const { campaign, vote, clubAddress, closeTxId, evidenceHash } = params;
  const { datum } = campaign;

  if (vote.state && vote.state !== "closed") {
    throw new Error(`The vote is still ${vote.state}.`);
  }
  if (vote.campaignId !== datum.campaignId) {
    throw new Error(`Vote is for "${vote.campaignId}", escrow is for "${datum.campaignId}".`);
  }
  const index = params.milestoneIndex ?? milestoneIndexFromId(vote.milestoneId);
  if (index !== datum.currentTranche) {
    throw new Error(
      `Vote is for milestone ${index + 1}, but the escrow is waiting on milestone ${datum.currentTranche + 1}.`
    );
  }

  const midnightRef = closeTxId ?? `${vote.proofRef}:${vote.milestoneId}`;
  const milestone = index + 1;

  if (vote.passed) {
    const built = await buildReleaseTx(ctx, { campaign, clubAddress, midnightRef, evidenceHash });
    return { ...built, kind: "release", midnightRef, milestone };
  }
  const built = await buildRefundTx(ctx, { campaign, reason: "vote-failed", midnightRef, clubAddress });
  return { ...built, kind: "refund", midnightRef, milestone };
}
