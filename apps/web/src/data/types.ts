export type CampaignCategory = 'Events' | 'Research' | 'Final-year';

export type MilestoneStatus = 'released' | 'voting' | 'locked' | 'failed';

export type WalletMethod = 'lace' | 'campus';

export type VoteChoice = 'approve' | 'reject';

export type UpdateKind = 'Released' | 'Vote' | 'Refund' | 'New';

export type UserRole = 'backer' | 'officer' | 'advisor' | 'auditor' | 'admin';

export interface UserAccount {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: UserRole;
  affiliation: string;
  clubId?: string;
  walletProvider: 'Lace' | 'Eternl' | 'Campus Wallet';
  walletAddress: string;
  balanceAda: number;
  midnightCommitmentReady: boolean;
  nullifiersUsed: number;
}

export interface NotificationPrefs {
  milestoneVotes: boolean;
  trancheReleases: boolean;
  refundAlerts: boolean;
}

export interface EvidenceFile {
  id: string;
  name: string;
  fingerprint: string;
  sizeLabel?: string;
  file?: File;
  kind: 'pdf' | 'image';
  /** Storage path, once uploaded: <campaign>/<milestone>/<sha256>.<ext>. */
  path?: string;
  /** Public link to the stored file. */
  url?: string;
}

export interface VoteSummary {
  approvePercent: number;
  rejectPercent: number;
  notVotedPercent: number;
  thresholdPercent: number;
  closesInLabel: string;
  userVote: VoteChoice | null;
  proofId?: string;
}

export interface Milestone {
  id: string;
  number: number;
  title: string;
  sharePercent: number;
  amountLkr: number;
  status: MilestoneStatus;
  deadlineLabel?: string;
  /** POSIX ms. Set for campaigns that go on Cardano. */
  deadlineAt?: number;
  evidenceFingerprint?: string;
  evidenceFiles: EvidenceFile[];
  advisorSigned: boolean;
  advisorSignedAt?: string;
  votingDays: 3 | 5 | 7;
  voteSummary?: VoteSummary;
}

export interface Campaign {
  id: string;
  title: string;
  description: string;
  clubId: string;
  clubName: string;
  category: CampaignCategory;
  subtitle?: string;
  closesLabel: string;
  escrowAddress: string;
  advisorName: string;
  raisedLkr: number;
  goalLkr: number;
  backersCount: number;
  userBackedLkr: number;
  milestones: Milestone[];
  statusBanner?: string;
  /** A new campaign waits for its advisor. Missing means live. */
  approval?: CampaignApproval;
  /** Profile id of the staff advisor who approves the campaign. */
  advisorId?: string;
  /** The advisor's note, required when rejecting. */
  reviewNote?: string;
  /** When contributions close (POSIX ms). Set for campaigns that go on Cardano. */
  fundingDeadlineAt?: number;
  /** The create transaction, once the advisor co-signed and it was sent. */
  escrowTxHash?: string;
  /** The club's signed create transaction, waiting for the advisor. */
  escrowDraft?: EscrowDraft;
  /** Midnight vote contract, deployed by the relayer once the escrow is on chain. */
  voteContract?: string;
}

/** The escrow's create transaction, signed by the club and waiting for the advisor's signature. */
export interface EscrowDraft {
  clubPkh: string;
  advisorPkh: string;
  goalLovelace: bigint;
  tokenName: string;
  unsignedTx: string;
  clubWitness: string;
  /** POSIX ms. The advisor must co-sign before this. */
  validUntil: number;
}

export type CampaignApproval = 'pending' | 'live' | 'rejected';

export interface PastProject {
  id: string;
  title: string;
  year: string;
  raisedLabel: string;
  status: 'Delivered' | 'Refunded';
}

export interface Club {
  id: string;
  initials: string;
  name: string;
  facultyLine: string;
  committeeTerm: string;
  deliveredCount: number;
  totalProjectsCount: number;
  totalRaisedLabel: string;
  refundsCount: number;
  committeeLine: string;
  policyId: string;
  pastProjects: PastProject[];
}

export interface UpdateItem {
  id: string;
  kind: UpdateKind;
  timeAgo: string;
  title: string;
  subtitle: string;
  unread: boolean;
  href?: string;
  claimAmountLkr?: number;
  claimed?: boolean;
}

export interface BackerAuditRow {
  id: string;
  label: string;
  isAddress: boolean;
  amountLkr: number;
  /** Preprod transaction that paid this backing, when it came from a real wallet. */
  txHash?: string;
}

export interface AuditRecord {
  campaignId: string;
  campaignTitle: string;
  officeName: string;
  backers: BackerAuditRow[];
  raisedLkr: number;
  releasedLkr: number;
  lockedLkr: number;
}
