import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  DEMO_USERS,
  INITIAL_AUDIT,
  INITIAL_CAMPAIGNS,
  INITIAL_CLUBS,
  INITIAL_UPDATES,
} from '@/data/mockData';
import type {
  AuditRecord,
  Campaign,
  Club,
  NotificationPrefs,
  UpdateItem,
  UserAccount,
  UserRole,
  VoteChoice,
} from '@/data/types';
import { allocateMilestoneFunds, formatRs, shortFingerprint } from '@/lib/format';
import {
  AppStateContext,
  type AppStateContextValue,
  type BackPayload,
  type CreateCampaignPayload,
  type SubmitMilestonePayload,
} from './useAppState';

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>(INITIAL_CAMPAIGNS);
  const [clubs] = useState<Record<string, Club>>(INITIAL_CLUBS);
  const [updates, setUpdates] = useState<UpdateItem[]>(INITIAL_UPDATES);
  const [audit, setAudit] = useState<AuditRecord>(INITIAL_AUDIT);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(
    DEMO_USERS[0],
  );
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>({
    milestoneVotes: true,
    trancheReleases: true,
    refundAlerts: true,
  });

  const role: UserRole = currentUser?.role ?? 'backer';

  const unreadCount = useMemo(
    () => updates.filter((u) => u.unread).length,
    [updates],
  );

  const signInAsPersona = useCallback((userId: string) => {
    const match = DEMO_USERS.find((u) => u.id === userId) ?? DEMO_USERS[0];
    setCurrentUser(match);
  }, []);

  const connectWallet = useCallback(
    (provider: 'Lace' | 'Eternl' | 'Campus Wallet') => {
      setCurrentUser((prev) => {
        if (prev) {
          return {
            ...prev,
            walletProvider: provider,
            walletAddress:
              provider === 'Eternl'
                ? 'addr_test1qeternl84f9a2c7k1m3p5v9x2w6q'
                : provider === 'Campus Wallet'
                  ? 'addr_test1qcampus8wallet9proven3demo5k'
                  : 'addr_test1qzkv83m9x7u4f0n2w8c5p3t9a1f',
          };
        }
        return {
          ...DEMO_USERS[0],
          walletProvider: provider,
        };
      });
    },
    [],
  );

  const signOut = useCallback(() => {
    setCurrentUser(null);
  }, []);

  const setRole = useCallback((nextRole: UserRole) => {
    const match = DEMO_USERS.find((u) => u.role === nextRole) ?? DEMO_USERS[0];
    setCurrentUser(match);
  }, []);

  const toggleNotificationPref = useCallback((key: keyof NotificationPrefs) => {
    setNotificationPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const backCampaign = useCallback(
    ({ campaignId, amountLkr, method }: BackPayload) => {
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id !== campaignId
            ? c
            : {
                ...c,
                raisedLkr: c.raisedLkr + amountLkr,
                backersCount: c.backersCount + 1,
                userBackedLkr: c.userBackedLkr + amountLkr,
              },
        ),
      );

      if (campaignId === audit.campaignId) {
        setAudit((prev) => ({
          ...prev,
          raisedLkr: prev.raisedLkr + amountLkr,
          lockedLkr: prev.lockedLkr + amountLkr,
          backers: [
            {
              id: `back-${Date.now()}`,
              label: method === 'lace' ? 'addr…you' : 'Campus wallet',
              isAddress: method === 'lace',
              amountLkr,
            },
            ...prev.backers,
          ],
        }));
      }

      setUpdates((prev) => [
        {
          id: `u-back-${Date.now()}`,
          kind: 'New',
          timeAgo: 'Just now',
          title: `Backed Rs ${amountLkr.toLocaleString('en-US')}`,
          subtitle: `Demo backing via ${method === 'lace' ? 'Lace wallet' : 'Campus wallet'}`,
          unread: true,
          href: `/campaigns/${campaignId}`,
        },
        ...prev,
      ]);
    },
    [audit.campaignId],
  );

  const castVote = useCallback(
    (campaignId: string, milestoneId: string, choice: VoteChoice) => {
      if (role !== 'backer' || !currentUser) return;
      const campaign = campaigns.find((item) => item.id === campaignId);
      const ballot = campaign?.milestones.find((item) => item.id === milestoneId);
      if (!campaign || campaign.userBackedLkr <= 0 || ballot?.status !== 'voting' ||
        !ballot.voteSummary || ballot.voteSummary.userVote) return;

      const receiptId = `demo_${Math.random().toString(16).slice(2, 10)}`;
      setCampaigns((previous) => previous.map((item) => item.id === campaignId ? {
        ...item,
        milestones: item.milestones.map((milestone) => {
          const summary = milestone.voteSummary;
          if (milestone.id !== milestoneId || !summary || summary.userVote) return milestone;

          const weight = Math.min(2, summary.notVotedPercent);
          return {
            ...milestone,
            voteSummary: {
              ...summary,
              approvePercent: summary.approvePercent + (choice === 'approve' ? weight : 0),
              rejectPercent: summary.rejectPercent + (choice === 'reject' ? weight : 0),
              notVotedPercent: summary.notVotedPercent - weight,
              userVote: choice,
              proofId: receiptId,
            },
          };
        }),
      } : item));

      setCurrentUser((previous) => previous ? { ...previous, nullifiersUsed: previous.nullifiersUsed + 1 } : previous);
    },
    [campaigns, currentUser, role],
  );

  const claimRefund = useCallback((updateId: string) => {
    setUpdates((prev) =>
      prev.map((u) =>
        u.id === updateId ? { ...u, claimed: true, unread: false } : u,
      ),
    );
  }, []);

  const markUpdateRead = useCallback((updateId: string) => {
    setUpdates((prev) =>
      prev.map((u) => (u.id === updateId ? { ...u, unread: false } : u)),
    );
  }, []);

  const markAllUpdatesRead = useCallback(() => {
    setUpdates((prev) => prev.map((u) => ({ ...u, unread: false })));
  }, []);

  const toggleAdvisorApproval = useCallback(
    (campaignId: string, milestoneId: string) => {
      if (role !== 'advisor') return;
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id !== campaignId
            ? c
            : {
                ...c,
                milestones: c.milestones.map((m) =>
                  m.id === milestoneId && m.status === 'locked' && m.evidenceFiles.length > 0
                    ? {
                        ...m,
                        advisorSigned: !m.advisorSigned,
                        advisorSignedAt: !m.advisorSigned
                          ? 'Signed just now'
                          : undefined,
                      }
                    : m,
                ),
              },
        ),
      );
    },
    [role],
  );

  const submitMilestoneProof = useCallback(
    ({ campaignId, milestoneId, files, openVote, votingDays }: SubmitMilestonePayload) => {
      const campaign = campaigns.find((item) => item.id === campaignId);
      const milestone = campaign?.milestones.find((item) => item.id === milestoneId);
      if (!campaign || !milestone || role !== 'officer' || campaign.clubId !== currentUser?.clubId ||
        milestone.status !== 'locked' || files.length === 0) return false;

      const signed = files === milestone.evidenceFiles && milestone.advisorSigned;
      if (openVote && !signed) return false;

      setCampaigns((previous) => previous.map((item) => item.id === campaignId ? {
        ...item,
        milestones: item.milestones.map((entry) => entry.id === milestoneId ? {
          ...entry,
          status: openVote ? 'voting' : 'locked',
          evidenceFiles: files,
          evidenceFingerprint: shortFingerprint(files[0].fingerprint),
          advisorSigned: signed,
          advisorSignedAt: signed ? entry.advisorSignedAt : undefined,
          votingDays,
          voteSummary: openVote ? {
            approvePercent: 0,
            rejectPercent: 0,
            notVotedPercent: 100,
            thresholdPercent: 60,
            closesInLabel: `Closes in ${votingDays} days`,
            userVote: null,
          } : undefined,
        } : entry),
      } : item));

      if (openVote) {
        const updateId = `vote-${campaignId}-${milestoneId}`;
        setUpdates((previous) => previous.some((item) => item.id === updateId) ? previous : [{
          id: updateId,
          kind: 'Vote',
          timeAgo: 'Just now',
          title: `Vote open: Milestone ${milestone.number}`,
          subtitle: `${milestone.title} · ${formatRs(milestone.amountLkr)} at stake`,
          unread: true,
          href: `/campaigns/${campaignId}/milestones/${milestoneId}/vote`,
        }, ...previous]);
      }

      return true;
    },
    [campaigns, currentUser?.clubId, role],
  );

  const createCampaign = useCallback(
    (payload: CreateCampaignPayload) => {
      const slug = payload.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const id = `${slug || 'campaign'}-${Date.now().toString(36)}`;
      const clubId = currentUser?.clubId ?? 'compsoc';
      const club = clubs[clubId] ?? clubs.compsoc;

      const milestoneAmounts = allocateMilestoneFunds(payload.goalLkr, payload.milestones);
      const newCampaign: Campaign = {
        id,
        title: payload.title,
        description: payload.description,
        clubId: club.id,
        clubName: club.name,
        category: payload.category,
        closesLabel: payload.closesLabel,
        escrowAddress: `addr_test1wqproven8${id.slice(0, 12)}`,
        advisorName: payload.advisorName,
        raisedLkr: 0,
        goalLkr: payload.goalLkr,
        backersCount: 0,
        userBackedLkr: 0,
        milestones: payload.milestones.map((m, idx) => ({
          id: `${id}-m${idx + 1}`,
          number: idx + 1,
          title: m.title,
          sharePercent: m.sharePercent,
          amountLkr: milestoneAmounts[idx],
          status: 'locked',
          deadlineLabel: m.deadlineLabel,
          evidenceFiles: [],
          advisorSigned: false,
          votingDays: 5,
        })),
      };

      setCampaigns((prev) => [newCampaign, ...prev]);
      setUpdates((prev) => [
        {
          id: `u-create-${Date.now()}`,
          kind: 'New',
          timeAgo: 'Just now',
          title: `New ${club.name} project`,
          subtitle: `${payload.title} · Rs ${payload.goalLkr.toLocaleString('en-US')}`,
          unread: true,
          href: `/campaigns/${id}`,
        },
        ...prev,
      ]);
      return id;
    },
    [clubs, currentUser?.clubId],
  );

  const value = useMemo<AppStateContextValue>(
    () => ({
      campaigns,
      clubs,
      updates,
      audit,
      currentUser,
      availableUsers: DEMO_USERS,
      notificationPrefs,
      role,
      unreadCount,
      signInAsPersona,
      connectWallet,
      signOut,
      setRole,
      toggleNotificationPref,
      backCampaign,
      castVote,
      claimRefund,
      markUpdateRead,
      markAllUpdatesRead,
      submitMilestoneProof,
      toggleAdvisorApproval,
      createCampaign,
    }),
    [
      campaigns,
      clubs,
      updates,
      audit,
      currentUser,
      notificationPrefs,
      role,
      unreadCount,
      signInAsPersona,
      connectWallet,
      signOut,
      setRole,
      toggleNotificationPref,
      backCampaign,
      castVote,
      claimRefund,
      markUpdateRead,
      markAllUpdatesRead,
      submitMilestoneProof,
      toggleAdvisorApproval,
      createCampaign,
    ],
  );

  return (
    <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
  );
}
