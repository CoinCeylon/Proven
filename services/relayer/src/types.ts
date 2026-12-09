// Shapes the relayer works with. Kept small on purpose: each side (Midnight, Cardano, app data)
// is behind an interface, so it can be tested with fakes and swapped without touching the logic.

/** What the Midnight vote service reports for a campaign (GET /campaigns/:cid/result). */
export interface VoteStatus {
  campaignId: string;
  milestoneId: string;
  yesVotes: number;
  noVotes: number;
  passed: boolean;
  state: 'setup' | 'open' | 'closed';
  backerCount: number;
  /** Hash of the Midnight transaction that closed the vote; null until closed. */
  closeTxHash: string | null;
}

export interface Votes {
  result(campaignId: string): Promise<VoteStatus>;
  /** Closes the open vote (organizer action) and returns the final status. */
  close(campaignId: string): Promise<VoteStatus>;
}

export interface ReleaseRequest {
  campaignId: string;
  milestoneId: string;
  /** Goes into the escrow's ReleaseTranche redeemer as `midnight_tx_id`. */
  midnightTxId: string;
}

export interface RefundRequest {
  campaignId: string;
  milestoneId: string;
  midnightTxId: string;
}

/**
 * The Cardano escrow. This is the interface Anjana's Mesh builders (C3) implement.
 * Each call builds, signs (relayer key + club or advisor) and submits one transaction.
 */
export interface EscrowChain {
  readonly name: string;
  releaseTranche(req: ReleaseRequest): Promise<{ txHash: string }>;
  refund(req: RefundRequest): Promise<{ txHash: string }>;
}

/** A milestone that is open for voting and not yet settled. */
export interface OpenMilestone {
  campaignId: string;
  milestoneId: string;
  number: number;
}

/** The app's data (Supabase). Settlement is two steps so a crash can never pay twice. */
export interface AppData {
  openMilestones(): Promise<OpenMilestone[]>;
  /** Claims the milestone for settlement. False if it was already claimed or is not open. */
  beginSettlement(m: OpenMilestone, passed: boolean, midnightTxId: string): Promise<boolean>;
  finishSettlement(m: OpenMilestone, cardanoTxHash: string): Promise<void>;
}

export type SettleOutcome =
  | { kind: 'released' | 'refunded'; midnightTxId: string; cardanoTxHash: string }
  | { kind: 'skipped'; reason: string };
