import { createContext, useContext } from 'react';
import type {
  AuditRecord,
  Campaign,
  Club,
  DemoRole,
  EvidenceFile,
  UpdateItem,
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

export interface AppStateContextValue {
  campaigns: Campaign[];
  clubs: Record<string, Club>;
  updates: UpdateItem[];
  audit: AuditRecord;
  role: DemoRole;
  unreadCount: number;
  setRole: (role: DemoRole) => void;
  backCampaign: (payload: BackPayload) => void;
  castVote: (campaignId: string, milestoneId: string, choice: VoteChoice) => void;
  claimRefund: (updateId: string) => void;
  markUpdateRead: (updateId: string) => void;
  submitMilestoneProof: (payload: SubmitMilestonePayload) => void;
  toggleAdvisorApproval: (campaignId: string, milestoneId: string) => void;
}

export const AppStateContext = createContext<AppStateContextValue | null>(null);

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
