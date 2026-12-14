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
  /** True when the vote service answers. */
  health?(): Promise<boolean>;
  /** Opens the vote on a milestone (organizer action). */
  open(campaignId: string, milestoneId: string): Promise<VoteStatus>;
  /** Closes the open vote (organizer action) and returns the final status. */
  close(campaignId: string): Promise<VoteStatus>;
  /** Deploys the campaign's vote contract, or returns the one already deployed. */
  deploy?(campaignId: string): Promise<string>;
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
  /** True when the campaign has an open escrow on chain. */
  hasEscrow?(campaignId: string): Promise<boolean>;

  // For the admin console (contracts/cardano escrowChain). The dry run has none of these.
  health?(): Promise<{ address: string; lovelace: bigint; collateral: boolean }>;
  dueForRefund?(): Promise<DueRefund[]>;
  refundMissedDeadline?(campaignId: string): Promise<{ txHash: string; milestoneNumber: number }>;
  /** Whether a pending settlement reached the chain. */
  recheck?(campaignId: string, milestoneNumber: number): Promise<{ settled: boolean; detail: string }>;
  registry?(): Promise<RegistryView>;
  prepareRegistryChange?(change: { kind: 'add' | 'remove'; keyHash: string; signers: string[] }): Promise<{
    unsignedTx: string;
    validUntil: number;
  }>;
  submitWithWitnesses?(unsignedTx: string, witnessSets: string[]): Promise<{ txHash: string }>;
  /** `expectedAddress` (bech32): the signature must also come from that address's key. */
  verifyProof?(proof: WalletProof, expectedAddress?: string): Promise<{ ok: true; keyHash: string } | { ok: false; reason: string }>;
  /** Whether a backing's transaction paid this campaign's escrow from that wallet. Null: not on chain yet. */
  checkContribution?(txHash: string, campaignId: string, backerAddress: string): Promise<{ ok: true; lovelace: bigint } | { ok: false; reason: string } | null>;
}

export interface DueRefund {
  campaignId: string;
  milestoneNumber: number;
  lovelace: bigint;
  backerCount: number;
}

/** The advisor registry on chain. */
export interface RegistryView {
  ref: string;
  datum: { admins: string[]; threshold: number; relayer: string; advisors: string[] };
}

/** A signed wallet challenge (CIP-30 signData) waiting to be checked. */
export interface WalletProof {
  addressHex: string;
  challenge: string;
  signature: string;
  key: string;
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

// Admin console (supabase/migrations/…_admin_console.sql). Service key only.

export interface RelayerStatus {
  chain: string;
  address?: string;
  lovelace?: number;
  collateral?: boolean;
  voteServiceOk?: boolean;
  dueForRefund: { campaignId: string; milestoneNumber: number; lovelace: number; backerCount: number }[];
  lastError: string | null;
}

export interface PendingProof extends WalletProof {
  profileId: string;
}

/** An admin's signed sign-in, waiting for the relayer to open a session. */
export interface PendingLogin extends WalletProof {
  id: string;
  profileId: string;
  /** The wallet saved on the admin profile (bech32). */
  expectedAddress: string;
}

export interface RegistryChange {
  id: string;
  kind: 'add' | 'remove';
  keyHash: string;
  signers: string[];
  state: 'queued' | 'signing' | 'submitted';
  unsignedTx: string | null;
  validUntil: number | null;
  /** Signer key hash -> witness set. */
  witnesses: Record<string, string>;
  updatedAt: number;
}

export interface OpsRequest {
  id: string;
  kind: 'recheck_settlement' | 'refund_missed_deadline' | 'open_vote' | 'close_vote';
  campaignId: string;
  milestoneId: string | null;
}

export interface OpsData {
  recordStatus(status: RelayerStatus): Promise<void>;
  uncheckedProofs(): Promise<PendingProof[]>;
  recordProofCheck(profileId: string, challenge: string, valid: boolean, note: string | null): Promise<void>;
  pendingLogins(): Promise<PendingLogin[]>;
  recordLogin(id: string, valid: boolean, note: string | null): Promise<void>;
  recordRegistry(view: RegistryView): Promise<void>;
  openRegistryChanges(): Promise<RegistryChange[]>;
  setChangeTx(id: string, unsignedTx: string, validUntil: number): Promise<void>;
  finishChange(id: string, state: 'submitted' | 'done' | 'failed', txHash: string | null, error: string | null): Promise<void>;
  /** The oldest queued request, now marked running. Null when there is none. */
  claimRequest(): Promise<OpsRequest | null>;
  finishRequest(id: string, ok: boolean, result: Record<string, unknown>): Promise<void>;
  recordDeadlineRefund(campaignId: string, milestoneNumber: number, cardanoTxHash: string): Promise<void>;
  /** Campaigns the app put on Cardano that have no Midnight vote contract yet. */
  campaignsWithoutVoteContract?(): Promise<string[]>;
  recordVoteContract?(campaignId: string, address: string): Promise<void>;
  /** Wallet backings whose payment the relayer has not checked on chain yet. */
  checkingBackings?(): Promise<{ txHash: string; campaignId: string; walletAddress: string | null; createdAt: number }[]>;
  recordBackingCheck?(txHash: string, ok: boolean, note: string): Promise<void>;
}
