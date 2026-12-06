import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  INITIAL_AUDIT,
  INITIAL_CAMPAIGNS,
  INITIAL_CLUBS,
  INITIAL_UPDATES,
} from '@/data/mockData';
import type {
  AuditRecord,
  Campaign,
  Club,
  DemoRole,
  UpdateItem,
  VoteChoice,
} from '@/data/types';
import { shortFingerprint } from '@/lib/format';
import {
  AppStateContext,
  type AppStateContextValue,
  type BackPayload,
  type SubmitMilestonePayload,
} from './useAppState';

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>(INITIAL_CAMPAIGNS);
  const [clubs] = useState<Record<string, Club>>(INITIAL_CLUBS);
  const [updates, setUpdates] = useState<UpdateItem[]>(INITIAL_UPDATES);
  const [audit, setAudit] = useState<AuditRecord>(INITIAL_AUDIT);
  const [role, setRole] = useState<DemoRole>('backer');

  const unreadCount = useMemo(
    () => updates.filter((u) => u.unread).length,
    [updates],
  );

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
    (campaignId: string, milestoneId: string, choice: VoteChoice) => {
      const proofId = `zk_${Math.random().toString(16).slice(2, 10)}`;

      setCampaigns((prev) =>
        prev.map((c) => {
          if (c.id !== campaignId) return c;
          return {
            ...c,
            milestones: c.milestones.map((m) => {
              if (m.id !== milestoneId || !m.voteSummary) return m;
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
                    ? { ...m, advisorSigned: !m.advisorSigned }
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

  const value = useMemo<AppStateContextValue>(
    () => ({
      campaigns,
      clubs,
      updates,
      audit,
      role,
      unreadCount,
      setRole,
      backCampaign,
      castVote,
      claimRefund,
      markUpdateRead,
      submitMilestoneProof,
      toggleAdvisorApproval,
    }),
    [
      campaigns,
      clubs,
      updates,
      audit,
      role,
      unreadCount,
      backCampaign,
      castVote,
      claimRefund,
      markUpdateRead,
      submitMilestoneProof,
      toggleAdvisorApproval,
    ],
  );

  return (
    <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
  );
}
