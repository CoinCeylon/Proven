import { createContext, useContext } from 'react';
import type {
  AuditRecord,
  Campaign,
  CampaignCategory,
  Club,
  EvidenceFile,
  NotificationPrefs,
  UpdateItem,
  UserAccount,
  UserRole,
  VoteChoice,
  WalletMethod,
} from '@/data/types';
import type { LiveTally } from '@/lib/voteSummary';

export interface BackPayload {
  campaignId: string;
  amountLkr: number;
  method: WalletMethod;
  /** Preprod transaction hash, when the backing was paid from a real wallet. */
  txHash?: string;
}

export interface SubmitMilestonePayload {
  campaignId: string;
  milestoneId: string;
  files: EvidenceFile[];
  openVote: boolean;
  votingDays: 3 | 5 | 7;
}

export interface CreateCampaignPayload {
  title: string;
  description: string;
  category: CampaignCategory;
  goalLkr: number;
  closesLabel: string;
  /** Display name; the advisor profile below decides. */
  advisorName: string;
  /** Profile id of a user with the advisor role. */
  advisorId: string;
  /** When contributions close (POSIX ms). The escrow on Cardano uses it. */
  fundingDeadline?: number;
  /** `deadline` is POSIX ms, after the funding deadline and after the milestone before. */
  milestones: { title: string; sharePercent: number; deadlineLabel: string; deadline?: number }[];
}

export interface AppStateContextValue {
  campaigns: Campaign[];
  clubs: Record<string, Club>;
  updates: UpdateItem[];
  audit: AuditRecord;
  currentUser: UserAccount | null;
  availableUsers: UserAccount[];
  notificationPrefs: NotificationPrefs;
  role: UserRole;
  unreadCount: number;
  signInAsPersona: (userId: string) => void;
  /** Connects Lace or Eternl and signs in as the profile for that wallet (a new backer if unknown). */
  signInWithWallet: (provider: 'Lace' | 'Eternl') => Promise<void>;
  /** The wallet picker. Every sign-in button opens it. */
  signInOpen: boolean;
  openSignIn: () => void;
  closeSignIn: () => void;
  /** With a Blockfrost key, Lace and Eternl connect for real and reject with a readable message. */
  connectWallet: (provider: 'Lace' | 'Eternl' | 'Campus Wallet') => Promise<void>;
  signOut: () => void;
  setRole: (role: UserRole) => void;
  toggleNotificationPref: (key: keyof NotificationPrefs) => void;
  backCampaign: (payload: BackPayload) => void;
  /** `live` is the vote service's answer; when given, the tally and receipt are real. */
  castVote: (
    campaignId: string,
    milestoneId: string,
    choice: VoteChoice,
    live?: LiveTally,
  ) => void;
  claimRefund: (updateId: string) => void;
  markUpdateRead: (updateId: string) => void;
  markAllUpdatesRead: () => void;
  /** Saves the evidence (uploading new files), or opens the vote on co-signed evidence. Throws with a message. */
  submitMilestoneProof: (payload: SubmitMilestonePayload) => Promise<void>;
  toggleAdvisorApproval: (campaignId: string, milestoneId: string) => void;
  /** The campaign's advisor approves it (it goes live) or rejects it; a reason is required to reject. */
  reviewCampaign: (campaignId: string, approve: boolean, note: string) => void;
  createCampaign: (payload: CreateCampaignPayload) => string;
}

export const AppStateContext = createContext<AppStateContextValue | null>(null);

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
