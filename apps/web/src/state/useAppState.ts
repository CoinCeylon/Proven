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

export interface BackPayload {
  campaignId: string;
  amountLkr: number;
  method: WalletMethod;
}

export interface SubmitMilestonePayload {
  campaignId: string;
  milestoneId: string;
  files: EvidenceFile[];
  advisorSigned: boolean;
  votingDays: 3 | 5 | 7;
}

export interface CreateCampaignPayload {
  title: string;
  description: string;
  category: CampaignCategory;
  goalLkr: number;
  closesLabel: string;
  advisorName: string;
  milestones: { title: string; sharePercent: number; deadlineLabel: string }[];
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
  signInWithEmail: (email: string, role?: UserRole) => void;
  connectWallet: (provider: 'Lace' | 'Eternl' | 'Campus Wallet') => void;
  signOut: () => void;
  setRole: (role: UserRole) => void;
  toggleNotificationPref: (key: keyof NotificationPrefs) => void;
  backCampaign: (payload: BackPayload) => void;
  /** `live` is the vote service's answer; when given, the tally and receipt are real. */
  castVote: (
    campaignId: string,
    milestoneId: string,
    choice: VoteChoice,
    live?: { approvePercent: number; rejectPercent: number; notVotedPercent: number; proofRef: string },
  ) => void;
  claimRefund: (updateId: string) => void;
  markUpdateRead: (updateId: string) => void;
  markAllUpdatesRead: () => void;
  submitMilestoneProof: (payload: SubmitMilestonePayload) => void;
  toggleAdvisorApproval: (campaignId: string, milestoneId: string) => void;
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
