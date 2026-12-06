export type CampaignCategory = 'Events' | 'Research' | 'Final-year';

export type MilestoneStatus = 'released' | 'voting' | 'locked' | 'failed';

export type WalletMethod = 'lace' | 'campus';

export type VoteChoice = 'approve' | 'reject';

export type UpdateKind = 'Released' | 'Vote' | 'Refund' | 'New';

export type DemoRole = 'backer' | 'officer' | 'auditor';

export interface EvidenceFile {
  id: string;
  name: string;
  fingerprint: string;
  kind: 'pdf' | 'image';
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
  evidenceFingerprint?: string;
  evidenceFiles: EvidenceFile[];
  advisorSigned: boolean;
  votingDays: 3 | 5 | 7;
  voteSummary?: VoteSummary;
}

export interface Campaign {
  id: string;
  title: string;
  clubId: string;
  clubName: string;
  category: CampaignCategory;
  subtitle?: string;
  closesLabel: string;
  raisedLkr: number;
  goalLkr: number;
  backersCount: number;
  userBackedLkr: number;
  milestones: Milestone[];
  statusBanner?: string;
}

export interface PastProject {
  id: string;
  title: string;
  status: 'Delivered' | 'Refunded';
}

export interface Club {
  id: string;
  initials: string;
  name: string;
  facultyLine: string;
  deliveredCount: number;
  totalProjectsCount: number;
  totalRaisedLabel: string;
  refundsCount: number;
  committeeLine: string;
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
