import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { loadSnapshot, newSignInMessage, readUserSession, remote, remoteEnabled, subscribeToChanges } from '@/lib/remoteData';
import { cardanoEnabled } from '@/lib/cardano/config';
import { testAccountsEnabled } from '@/lib/accounts';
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
import { allocateMilestoneFunds, formatRs } from '@/lib/format';
import { evidenceHash, sameEvidence } from '@/lib/hash';
import { summaryAfterVote, type LiveTally } from '@/lib/voteSummary';
import {
  AppStateContext,
  type AppStateContextValue,
  type BackPayload,
  type CreateCampaignPayload,
  type SubmitMilestonePayload,
} from './useAppState';

const USER_KEY = 'proven.userId';
const PREFS_KEY = 'proven.notificationPrefs';

function initialUser(): UserAccount | null {
  // The wallet is the account. Test accounts only start signed in when they are switched on.
  if (!remoteEnabled) return testAccountsEnabled() ? DEMO_USERS[0] : null;
  const saved = window.localStorage.getItem(USER_KEY);
  if (!saved) return testAccountsEnabled() && saved === null ? DEMO_USERS[0] : null;
  const known = DEMO_USERS.find((u) => u.id === saved);
  if (known) return testAccountsEnabled() ? known : null;
  // A wallet account needs its session; without one (expired, or never opened) sign in again.
  if (readUserSession()?.profileId !== saved) return null;
  // Keep its id and last known name and role, the first load fills in the rest.
  const cached = readCachedUser(saved);
  return { ...DEMO_USERS[0], id: saved, name: 'Wallet account', initials: 'W', ...cached };
}

const USER_CACHE_KEY = 'proven.userCache';

/** Name, role and wallet from the last load, so a reload doesn't show the wrong role for a moment. */
function readCachedUser(id: string): Partial<UserAccount> {
  try {
    const c = JSON.parse(window.localStorage.getItem(USER_CACHE_KEY) ?? 'null') as Partial<UserAccount> | null;
    if (!c || c.id !== id) return {};
    const { name, initials, role, affiliation, walletProvider, walletAddress } = c;
    return { name, initials, role, affiliation, walletProvider, walletAddress };
  } catch {
    return {};
  }
}

function writeCachedUser(u: UserAccount) {
  const { id, name, initials, role, affiliation, walletProvider, walletAddress } = u;
  window.localStorage.setItem(USER_CACHE_KEY, JSON.stringify({ id, name, initials, role, affiliation, walletProvider, walletAddress }));
}

/** Test wallets for builds without a Cardano provider. Same wallet, same account. */
const BUILT_IN_WALLETS = {
  Lace: { address: 'addr_test1qlace0wallet7proven4a8c2k9m3x', balanceAda: 500 },
  Eternl: { address: 'addr_test1qeternl0wallet7proven5d9b3j8n2', balanceAda: 500 },
} as const;

/** Profile for a wallet that signs in for the first time. Same wallet, same id and email. */
function walletUser(provider: 'Lace' | 'Eternl', address: string, balanceAda: number): UserAccount {
  const tail = address.slice(-10).toLowerCase();
  return {
    id: `user-w-${tail}`,
    name: `Wallet …${address.slice(-6)}`,
    initials: 'W',
    email: `${tail}@wallet`,
    role: 'backer',
    affiliation: `${provider} wallet · Preprod`,
    walletProvider: provider,
    walletAddress: address,
    balanceAda,
    midnightCommitmentReady: true,
    nullifiersUsed: 0,
  };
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
      if (snap.me) {
        setCurrentUser(snap.me);
        writeCachedUser(snap.me);
      }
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
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() => {
    const defaults: NotificationPrefs = { milestoneVotes: true, trancheReleases: true, refundAlerts: true };
    try {
      return { ...defaults, ...JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? '{}') };
    } catch {
      return defaults;
    }
  });

  const role: UserRole = currentUser?.role ?? 'backer';

  // The badge counts only the kinds of update the user asked to be alerted about; the feed keeps them all.
  const unreadCount = useMemo(() => {
    const muted: Partial<Record<string, boolean>> = {
      Vote: !notificationPrefs.milestoneVotes,
      Released: !notificationPrefs.trancheReleases,
      Refund: !notificationPrefs.refundAlerts,
    };
    return updates.filter((u) => u.unread && !muted[u.kind]).length;
  }, [updates, notificationPrefs]);

  const signInAsPersona = useCallback(
    (id: string) => {
      const match = users.find((u) => u.id === id) ?? users[0];
      setCurrentUser(match);
    },
    [users],
  );

  // The wallet is the account: a known address opens its profile, a new one becomes a backer.
  const signInWithWallet = useCallback(
    async (provider: 'Lace' | 'Eternl') => {
      let wallet: { address: string; balanceAda: number };
      if (cardanoEnabled) {
        const { connectCardanoWallet, confirmWalletOwnership } = await import('@/lib/cardano/wallet');
        wallet = await connectCardanoWallet(provider === 'Lace' ? 'lace' : 'eternl');
        if (remoteEnabled) {
          // The server checks the signature and opens a session; the database only acts for that wallet.
          const signed = await confirmWalletOwnership(newSignInMessage);
          const user = await remote.walletSignIn(signed, provider);
          setCurrentUser({ ...user, walletProvider: provider, balanceAda: wallet.balanceAda });
          return;
        }
        await confirmWalletOwnership();
      } else {
        wallet = BUILT_IN_WALLETS[provider];
      }
      const known = remoteEnabled
        ? await remote.profileByWallet(wallet.address)
        : users.find((u) => u.walletAddress === wallet.address) ?? null;
      if (known) {
        setCurrentUser({ ...known, walletProvider: provider, balanceAda: wallet.balanceAda });
        if (remoteEnabled && known.walletProvider !== provider) {
          void remote.setWallet(known.id, provider, wallet.address).catch(() => {});
        }
        return;
      }
      const user = walletUser(provider, wallet.address, wallet.balanceAda);
      if (remoteEnabled) user.id = await remote.upsertProfile(user);
      setCurrentUser(user);
    },
    [users],
  );

  const [signInOpen, setSignInOpen] = useState(false);
  const openSignIn = useCallback(() => setSignInOpen(true), []);
  const closeSignIn = useCallback(() => setSignInOpen(false), []);

  const connectWallet = useCallback(
    async (provider: 'Lace' | 'Eternl' | 'Campus Wallet') => {
      // With a Blockfrost key, Lace and Eternl are real CIP-30 wallets on Preprod.
      if (cardanoEnabled && provider !== 'Campus Wallet') {
        const { connectCardanoWallet } = await import('@/lib/cardano/wallet');
        const wallet = await connectCardanoWallet(provider === 'Lace' ? 'lace' : 'eternl');
        setCurrentUser((prev) => ({
          ...(prev ?? users[0]),
          walletProvider: provider,
          walletAddress: wallet.address,
          balanceAda: wallet.balanceAda,
        }));
        sync((uid) => remote.setWallet(uid, provider, wallet.address));
        return;
      }

      const address =
        provider === 'Eternl'
          ? 'addr_test1qeternl84f9a2c7k1m3p5v9x2w6q'
          : provider === 'Campus Wallet'
            ? 'addr_test1qcampus8wallet9proven3demo5k'
            : 'addr_test1qzkv83m9x7u4f0n2w8c5p3t9a1f';
      setCurrentUser((prev) => ({
        ...(prev ?? users[0]),
        walletProvider: provider,
        ...(prev ? { walletAddress: address } : {}),
      }));
      sync((uid) => remote.setWallet(uid, provider, address));
    },
    [users, sync],
  );

  const signOut = useCallback(() => {
    setCurrentUser(null);
    if (remoteEnabled) void remote.endSession();
    if (cardanoEnabled) void import('@/lib/cardano/wallet').then((w) => w.disconnectWallet()).catch(() => {});
  }, []);

  const setRole = useCallback(
    (nextRole: UserRole) => {
      const match = users.find((u) => u.role === nextRole) ?? users[0];
      setCurrentUser(match);
    },
    [users],
  );

  const toggleNotificationPref = useCallback((key: keyof NotificationPrefs) => {
    setNotificationPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const backCampaign = useCallback(
    ({ campaignId, amountLkr, method, txHash }: BackPayload) => {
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
              txHash,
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
          title: `Contributed Rs ${amountLkr.toLocaleString('en-US')}`,
          subtitle: txHash
            ? 'Paid on Cardano Preprod from your Lace wallet'
            : `Contributed via ${method === 'lace' ? 'Lace wallet' : 'Campus wallet'}`,
          unread: true,
          href: `/campaigns/${campaignId}`,
        },
        ...prev,
      ]);

      sync((uid) => remote.backCampaign(campaignId, uid, amountLkr, method, txHash));
    },
    [audit.campaignId, sync],
  );

  const castVote = useCallback(
    (
      campaignId: string,
      milestoneId: string,
      choice: VoteChoice,
      live?: LiveTally,
    ) => {
      if (role !== 'backer' || !currentUser) return;
      const campaign = campaignsRef.current.find((item) => item.id === campaignId);
      const ballot = campaign?.milestones.find((item) => item.id === milestoneId);
      if (!campaign || campaign.userBackedLkr <= 0 || ballot?.status !== 'voting' ||
        !ballot.voteSummary || ballot.voteSummary.userVote) return;

      const next = summaryAfterVote(ballot.voteSummary, choice, live);
      if (!next) return;

      sync((uid) => remote.castVote(campaignId, milestoneId, uid, choice, next, next.proofId ?? ''));
      setCampaigns((previous) => previous.map((item) => item.id === campaignId ? {
        ...item,
        milestones: item.milestones.map((milestone) =>
          milestone.id === milestoneId ? { ...milestone, voteSummary: next } : milestone),
      } : item));


      setCurrentUser((previous) => previous ? { ...previous, nullifiersUsed: previous.nullifiersUsed + 1 } : previous);
    },
    [currentUser, role, sync],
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

  const reviewCampaign = useCallback(
    (campaignId: string, approve: boolean, note: string) => {
      const advisorId = currentUser?.id;
      const target = campaignsRef.current.find((c) => c.id === campaignId);
      if (role !== 'advisor' || !advisorId || !target || target.approval !== 'pending') return;
      if (target.advisorId && target.advisorId !== advisorId) return;
      const reviewNote = note.trim() || undefined;
      if (!approve && !reviewNote) return;
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === campaignId ? { ...c, approval: approve ? 'live' : 'rejected', reviewNote } : c,
        ),
      );
      if (approve) {
        setUpdates((prev) => [
          {
            id: `u-live-${Date.now()}`,
            kind: 'New',
            timeAgo: 'Just now',
            title: `New ${target.clubName} project`,
            subtitle: `${target.title} · Rs ${target.goalLkr.toLocaleString('en-US')}`,
            unread: true,
            href: `/campaigns/${campaignId}`,
          },
          ...prev,
        ]);
      }
      sync((uid) => remote.reviewCampaign(campaignId, uid, approve, reviewNote ?? ''));
    },
    [currentUser?.id, role, sync],
  );

  const toggleAdvisorApproval = useCallback(
    (campaignId: string, milestoneId: string) => {
      if (role !== 'advisor') return;
      const target = campaignsRef.current.find((c) => c.id === campaignId)?.milestones.find((m) => m.id === milestoneId);
      // The co-signature names the exact evidence set, by its hash.
      const hash = target?.evidenceFingerprint;
      if (!target || !hash || target.status !== 'locked' || target.evidenceFiles.length === 0) return;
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
      sync((uid) => remote.cosignEvidence(campaignId, milestoneId, uid, hash, !target.advisorSigned));
    },
    [role, sync],
  );

  const submitMilestoneProof = useCallback(
    async ({ campaignId, milestoneId, files, openVote, votingDays }: SubmitMilestonePayload) => {
      const campaign = campaigns.find((item) => item.id === campaignId);
      const milestone = campaign?.milestones.find((item) => item.id === milestoneId);
      if (!campaign || !milestone || role !== 'officer' || campaign.clubId !== currentUser?.clubId ||
        milestone.status !== 'locked' || files.length === 0) {
        throw new Error('This milestone has changed. Return to the campaign and try again.');
      }

      const unchanged = sameEvidence(files, milestone.evidenceFiles);
      const signed = unchanged && milestone.advisorSigned;
      if (openVote && !signed) throw new Error('The advisor has to co-sign this evidence before the vote opens.');

      // New or changed files: upload them and save the draft, so the advisor sees it on any device.
      let hash = milestone.evidenceFingerprint;
      let saved = files;
      if (!unchanged || !hash) {
        const uid = userIdRef.current;
        hash = remoteEnabled && uid
          ? await remote.saveEvidence(campaignId, milestoneId, uid, files)
          : await evidenceHash(files.map((f) => f.fingerprint));
      } else {
        saved = milestone.evidenceFiles;
      }

      setCampaigns((previous) => previous.map((item) => item.id === campaignId ? {
        ...item,
        milestones: item.milestones.map((entry) => entry.id === milestoneId ? {
          ...entry,
          status: openVote ? 'voting' : 'locked',
          evidenceFiles: saved,
          evidenceFingerprint: hash,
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

      // The database opens the vote only for the stored evidence the advisor co-signed (by hash).
      if (remoteEnabled) {
        const uid = userIdRef.current;
        if (openVote && hash && uid) await remote.submitMilestoneProof(campaignId, milestoneId, saved, hash, true, votingDays, uid);
        void refresh();
      }
    },
    [campaigns, currentUser?.clubId, role, refresh],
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
      const advisor = users.find((u) => u.id === payload.advisorId && u.role === 'advisor');
      const newCampaign: Campaign = {
        id,
        title: payload.title,
        description: payload.description,
        clubId: club.id,
        clubName: club.name,
        category: payload.category,
        closesLabel: payload.closesLabel,
        escrowAddress: `addr_test1wqproven8${id.slice(0, 12)}`,
        advisorName: advisor?.name ?? payload.advisorName,
        advisorId: advisor?.id,
        approval: 'pending',
        fundingDeadlineAt: payload.fundingDeadline,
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
          deadlineAt: m.deadline,
          evidenceFiles: [],
          advisorSigned: false,
          votingDays: 5,
        })),
      };

      // Backers see it (and the "new project" update) once the advisor approves it.
      setCampaigns((prev) => [newCampaign, ...prev]);
      sync((uid) => remote.createCampaign({ ...payload, id, clubId: club.id, userId: uid }));
      return id;
    },
    [clubs, currentUser?.clubId, sync, users],
  );

  // A campaign that is not live is only shown to its club's officers, its advisor and the admins.
  const visibleCampaigns = useMemo(
    () =>
      campaigns.filter(
        (c) =>
          !c.approval ||
          c.approval === 'live' ||
          role === 'admin' ||
          (role === 'officer' && c.clubId === (currentUser?.clubId ?? 'compsoc')) ||
          (role === 'advisor' && (!c.advisorId || c.advisorId === currentUser?.id)),
      ),
    [campaigns, currentUser?.clubId, currentUser?.id, role],
  );

  const value = useMemo<AppStateContextValue>(
    () => ({
      campaigns: visibleCampaigns,
      clubs,
      updates,
      audit,
      currentUser,
      availableUsers: users,
      notificationPrefs,
      role,
      unreadCount,
      signInAsPersona,
      signInWithWallet,
      signInOpen,
      openSignIn,
      closeSignIn,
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
      reviewCampaign,
      createCampaign,
    }),
    [
      visibleCampaigns,
      clubs,
      updates,
      audit,
      currentUser,
      users,
      notificationPrefs,
      role,
      unreadCount,
      signInAsPersona,
      signInWithWallet,
      signInOpen,
      openSignIn,
      closeSignIn,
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
      reviewCampaign,
      createCampaign,
    ],
  );

  return (
    <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
  );
}
