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
  /** Opens the vote on a milestone (organizer action). */
  open(campaignId: string, milestoneId: string): Promise<VoteStatus>;
  /** Closes the open vote (organizer action) and returns the final status. */
  close(campaignId: string): Promise<VoteStatus>;
}

/** What the Cardano side needs to settle one milestone. */
export interface SettleRequest {
  campaignId: string;
  /** 1-based, as the app numbers milestones. */
  milestoneNumber: number;
  vote: VoteStatus;
  /** Evidence fingerprint, written to the release metadata. */
  evidenceHash?: string | null;
  /** Wallet addresses of the club's officers. The one holding the club key gets paid. */
  clubAddresses?: string[];
}

/** A Cardano transaction that is built and checked but not sent. */
export interface PreparedSettlement {
  /** A passed vote past its milestone deadline is refunded, so this can differ from the vote. */
  kind: 'release' | 'refund';
  summary: string;
  submit(): Promise<{ txHash: string }>;
}

/**
 * The Cardano escrow (contracts/cardano, `escrowChain`). `prepare` sends nothing and throws when
 * the escrow cannot settle now. A release is signed by the relayer and the advisor, a refund by
 * the relayer alone.
 */
export interface EscrowChain {
  readonly name: string;
  prepare(req: SettleRequest): Promise<PreparedSettlement>;
  /** Why a vote on this milestone should not open now, or null. */
  openVoteProblem?(campaignId: string, milestoneNumber: number): Promise<string | null>;
  /** Where the escrow stands, in words. */
  status?(campaignId: string): Promise<string>;
}

/** A milestone that is open for voting and not yet settled. */
export interface OpenMilestone {
  campaignId: string;
  milestoneId: string;
  number: number;
  evidenceHash?: string | null;
  clubAddresses?: string[];
}

/** The app's data (Supabase). Settlement is two steps so a crash can never pay twice. */
export interface AppData {
  openMilestones(): Promise<OpenMilestone[]>;
  /** A milestone by id, whatever its status. Null if there is none. */
  milestone(campaignId: string, milestoneId: string): Promise<OpenMilestone | null>;
  /**
   * Claims the milestone for settlement. False if it was already claimed or is not open.
   * `released` is what the escrow will do: true releases the tranche, false refunds.
   */
  beginSettlement(m: OpenMilestone, released: boolean, midnightTxId: string): Promise<boolean>;
  finishSettlement(m: OpenMilestone, cardanoTxHash: string): Promise<void>;
}

export type SettleOutcome =
  | { kind: 'released' | 'refunded'; midnightTxId: string; cardanoTxHash: string }
  | { kind: 'skipped'; reason: string };
