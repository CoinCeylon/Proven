import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { loadSnapshot, remote, remoteEnabled, subscribeToChanges } from '@/lib/remoteData';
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
import { nextVoteSummary } from '@/lib/voteSummary';
import { shortFingerprint } from '@/lib/format';
import {
  AppStateContext,
  type AppStateContextValue,
  type BackPayload,
  type CreateCampaignPayload,
  type SubmitMilestonePayload,
} from './useAppState';

const USER_KEY = 'proven.userId';

function initialUser(): UserAccount | null {
  if (!remoteEnabled) return DEMO_USERS[0];
  const saved = window.localStorage.getItem(USER_KEY);
  if (saved === '') return null;
  return DEMO_USERS.find((u) => u.id === saved) ?? DEMO_USERS[0];
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>(INITIAL_CAMPAIGNS);
  const [clubs, setClubs] = useState<Record<string, Club>>(INITIAL_CLUBS);
  const [updates, setUpdates] = useState<UpdateItem[]>(INITIAL_UPDATES);
  const [audit, setAudit] = useState<AuditRecord>(INITIAL_AUDIT);
  const [users, setUsers] = useState<UserAccount[]>(DEMO_USERS);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(initialUser);

  // Supabase: load for the signed-in user, and reload when another phone changes data.
  const userId = currentUser?.id ?? null;
  const userIdRef = useRef(userId);
  const campaignsRef = useRef(campaigns);
  // Declared before the effects below, so they see the new user id.
  useLayoutEffect(() => {
    userIdRef.current = userId;
    campaignsRef.current = campaigns;
  }, [userId, campaigns]);

  const refresh = useCallback(async () => {
    if (!remoteEnabled) return;
    const id = userIdRef.current;
    try {
      const snap = await loadSnapshot(id);
      if (userIdRef.current !== id) return; // signed in as someone else meanwhile
      setCampaigns(snap.campaigns);
      setClubs(snap.clubs);
      setUpdates(snap.updates);
      if (snap.audit) setAudit(snap.audit);
      if (snap.users.length) setUsers(snap.users);
      if (snap.me) setCurrentUser(snap.me);
    } catch (e) {
      console.error('[proven] could not load data', e);
    }
  }, []);

  /** Save to Supabase, then reload so counts match what the database decided. */
  const sync = useCallback(
    (write: (uid: string) => Promise<unknown>) => {
      const uid = userIdRef.current;
      if (!remoteEnabled || !uid) return;
      write(uid)
        .catch((e) => console.error('[proven] could not save', e))
        .finally(() => void refresh());
    },
    [refresh],
  );

  useEffect(() => {
    if (!remoteEnabled) return;
    window.localStorage.setItem(USER_KEY, userId ?? '');
    void refresh();
  }, [userId, refresh]);

  useEffect(() => (remoteEnabled ? subscribeToChanges(() => void refresh()) : undefined), [refresh]);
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

  const signInAsPersona = useCallback(
    (id: string) => {
      const match = users.find((u) => u.id === id) ?? users[0];
      setCurrentUser(match);
    },
    [users],
  );

  const signInWithEmail = useCallback((email: string, nextRole: UserRole = 'backer') => {
    const existing = users.find(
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

    const newUser: UserAccount = {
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
    };
    setCurrentUser(newUser);

    if (remoteEnabled) {
      remote
        .upsertProfile(newUser)
        .then((savedId) => {
          if (savedId !== newUser.id) setCurrentUser({ ...newUser, id: savedId });
          else void refresh();
        })
        .catch((e) => console.error('[proven] could not save profile', e));
    }
  }, [users, refresh]);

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
          ...users[0],
          walletProvider: provider,
        };
      });
      const address =
        provider === 'Eternl'
          ? 'addr_test1qeternl84f9a2c7k1m3p5v9x2w6q'
          : provider === 'Campus Wallet'
            ? 'addr_test1qcampus8wallet9proven3demo5k'
            : 'addr_test1qzkv83m9x7u4f0n2w8c5p3t9a1f';
      sync((uid) => remote.setWallet(uid, provider, address));
    },
    [users, sync],
  );

  const signOut = useCallback(() => {
    setCurrentUser(null);
  }, []);

  const setRole = useCallback(
    (nextRole: UserRole) => {
      const match = users.find((u) => u.role === nextRole) ?? users[0];
      setCurrentUser(match);
    },
    [users],
  );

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

      sync((uid) => remote.backCampaign(campaignId, uid, amountLkr, method));
    },
    [audit.campaignId, sync],
  );

  const castVote = useCallback(
    (campaignId: string, milestoneId: string, choice: VoteChoice) => {
      const proofId = `zk_${Math.random().toString(16).slice(2, 10)}`;

      const current = campaignsRef.current
        .find((c) => c.id === campaignId)
        ?.milestones.find((m) => m.id === milestoneId)?.voteSummary;
      if (current && current.userVote !== choice) {
        const next = nextVoteSummary(current, choice);
        sync((uid) => remote.castVote(campaignId, milestoneId, uid, choice, next, proofId));
      }

      setCampaigns((prev) =>
        prev.map((c) => {
          if (c.id !== campaignId) return c;
          return {
            ...c,
            milestones: c.milestones.map((m) => {
              if (m.id !== milestoneId || !m.voteSummary) return m;
              if (m.voteSummary.userVote === choice) return m;

              return {
                ...m,
                voteSummary: { ...nextVoteSummary(m.voteSummary, choice), proofId },
              };
            }),
          };
        }),
      );

      setCurrentUser((prev) =>
        prev ? { ...prev, nullifiersUsed: prev.nullifiersUsed + 1 } : prev,
      );
    },
    [sync],
  );

  const claimRefund = useCallback(
    (updateId: string) => {
      setUpdates((prev) =>
        prev.map((u) =>
          u.id === updateId ? { ...u, claimed: true, unread: false } : u,
        ),
      );
      sync((uid) => remote.setUpdateState(updateId, uid, true, true));
    },
    [sync],
  );

  const markUpdateRead = useCallback(
    (updateId: string) => {
      setUpdates((prev) =>
        prev.map((u) => (u.id === updateId ? { ...u, unread: false } : u)),
      );
      sync((uid) => remote.setUpdateState(updateId, uid, true, false));
    },
    [sync],
  );

  const markAllUpdatesRead = useCallback(() => {
    setUpdates((prev) => prev.map((u) => ({ ...u, unread: false })));
    sync((uid) => remote.markAllRead(uid));
  }, [sync]);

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
      sync(() => remote.toggleAdvisor(campaignId, milestoneId));
    },
    [sync],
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
      sync(() =>
        remote.submitMilestoneProof(
          campaignId,
          milestoneId,
          files,
          combinedFingerprint,
          advisorSigned,
          votingDays,
        ),
      );
    },
    [sync],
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
      sync(() => remote.createCampaign({ ...payload, id, clubId: club.id }));
      return id;
    },
    [clubs, currentUser?.clubId, sync],
  );

  const value = useMemo<AppStateContextValue>(
    () => ({
      campaigns,
      clubs,
      updates,
      audit,
      currentUser,
      availableUsers: users,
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
      users,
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
