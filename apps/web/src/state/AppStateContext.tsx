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
import { shortFingerprint } from '@/lib/format';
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

  const signInWithEmail = useCallback((email: string, nextRole: UserRole = 'backer') => {
    const existing = DEMO_USERS.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase(),
    );
    if (existing) {
      setCurrentUser(existing);
      return;
    }

    const handle = email.split('@')[0] || 'Member';
    const displayName = handle
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join(' ');
    const initials = displayName
      .split(' ')
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');

    setCurrentUser({
      id: `user-${Date.now()}`,
      name: displayName || 'Campus Member',
      initials: initials || 'CM',
      email: email.trim(),
      role: nextRole,
      affiliation: 'University of Moratuwa · Campus Wallet',
      clubId: nextRole === 'officer' ? 'compsoc' : undefined,
      walletProvider: 'Campus Wallet',
      walletAddress: 'addr_test1qcampus8wallet9proven3demo5k',
      balanceAda: 500,
      midnightCommitmentReady: true,
      nullifiersUsed: 0,
    });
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
          subtitle: `Locked via ${method === 'lace' ? 'Lace wallet' : 'Campus wallet'} · commitment registered`,
          unread: true,
          href: `/campaigns/${campaignId}`,
        },
        ...prev,
      ]);
    },
    [audit.campaignId],
  );

  const castVote = useCallback(
    (
      campaignId: string,
      milestoneId: string,
      choice: VoteChoice,
      live?: { approvePercent: number; rejectPercent: number; notVotedPercent: number; proofRef: string },
    ) => {
      const proofId = live ? live.proofRef : `zk_${Math.random().toString(16).slice(2, 10)}`;

      setCampaigns((prev) =>
        prev.map((c) => {
          if (c.id !== campaignId) return c;
          return {
            ...c,
            milestones: c.milestones.map((m) => {
              if (m.id !== milestoneId || !m.voteSummary) return m;
              if (live) {
                return {
                  ...m,
                  voteSummary: {
                    ...m.voteSummary,
                    approvePercent: live.approvePercent,
                    rejectPercent: live.rejectPercent,
                    notVotedPercent: live.notVotedPercent,
                    userVote: choice,
                    proofId,
                  },
                };
              }
              if (m.voteSummary.userVote === choice) return m;

              const current = m.voteSummary;
              const delta = 2;
              let approve = current.approvePercent;
              let reject = current.rejectPercent;
              let notVoted = current.notVotedPercent;

              if (current.userVote === null) {
                notVoted = Math.max(0, notVoted - delta);
              } else if (current.userVote === 'approve') {
                approve = Math.max(0, approve - delta);
              } else {
                reject = Math.max(0, reject - delta);
              }

              if (choice === 'approve') approve += delta;
              else reject += delta;

              return {
                ...m,
                voteSummary: {
                  ...current,
                  approvePercent: approve,
                  rejectPercent: reject,
                  notVotedPercent: notVoted,
                  userVote: choice,
                  proofId,
                },
              };
            }),
          };
        }),
      );

      setCurrentUser((prev) =>
        prev ? { ...prev, nullifiersUsed: prev.nullifiersUsed + 1 } : prev,
      );
    },
    [],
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
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id !== campaignId
            ? c
            : {
                ...c,
                milestones: c.milestones.map((m) =>
                  m.id === milestoneId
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
    [],
  );

  const submitMilestoneProof = useCallback(
    ({
      campaignId,
      milestoneId,
      files,
      advisorSigned,
      votingDays,
    }: SubmitMilestonePayload) => {
      const combinedFingerprint =
        files.length > 0
          ? shortFingerprint(files[0].fingerprint)
          : '9f3a…7c21';

      setCampaigns((prev) =>
        prev.map((c) =>
          c.id !== campaignId
            ? c
            : {
                ...c,
                milestones: c.milestones.map((m) =>
                  m.id !== milestoneId
                    ? m
                    : {
                        ...m,
                        status: 'voting',
                        evidenceFiles: files,
                        evidenceFingerprint: combinedFingerprint,
                        advisorSigned,
                        advisorSignedAt: advisorSigned
                          ? m.advisorSignedAt ?? 'Signed just now'
                          : undefined,
                        votingDays,
                        voteSummary: m.voteSummary ?? {
                          approvePercent: 0,
                          rejectPercent: 0,
                          notVotedPercent: 100,
                          thresholdPercent: 60,
                          closesInLabel: `Closes in ${votingDays} days`,
                          userVote: null,
                        },
                      },
                ),
              },
        ),
      );
    },
    [],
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
          amountLkr: Math.round((payload.goalLkr * m.sharePercent) / 100),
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
      signInWithEmail,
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
      signInWithEmail,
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
