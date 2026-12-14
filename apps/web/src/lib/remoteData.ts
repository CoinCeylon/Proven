// Supabase data for the screens. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to turn it on;
// without them the app runs on src/data/mockData.ts as before.
//
// The browser key can only read tables. Every change goes through a database function
// (supabase/migrations), which checks its inputs.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { closesInLabel, DAY_MS } from './format';
import type {
  AuditRecord,
  Campaign,
  Club,
  EscrowDraft,
  EvidenceFile,
  Milestone,
  PastProject,
  UpdateItem,
  UserAccount,
  VoteChoice,
} from '@/data/types';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const remoteEnabled = Boolean(URL_ && KEY);

// ---- Wallet session -------------------------------------------------------------------------------
// The wallet-sign-in Edge Function opens a session after checking the wallet's signature. Its token
// goes with every request as x-user-token, and the database checks it before acting for a user.
const SESSION_KEY = 'proven.session';

interface StoredUserSession {
  token: string;
  profileId: string;
  expiresAt: number;
}

export function readUserSession(): StoredUserSession | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? 'null') as StoredUserSession | null;
    return s && s.expiresAt > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export function clearUserSession() {
  window.localStorage.removeItem(SESSION_KEY);
}

const requestUrl = (input: RequestInfo | URL) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

let client: SupabaseClient | null = null;
function db(): SupabaseClient {
  if (!URL_ || !KEY) throw new Error('Supabase is not configured');
  client ??= createClient(URL_, KEY, {
    auth: { persistSession: false },
    global: {
      // Read the token on every request, so signing in or out takes effect at once. Only database
      // calls carry it: the wallet-sign-in function does not need it, and its CORS check refuses it.
      fetch: (input, init) => {
        const token = readUserSession()?.token;
        if (!token || !requestUrl(input).includes('/rest/v1/')) return fetch(input, init);
        const headers = new Headers(init?.headers);
        headers.set('x-user-token', token);
        return fetch(input, { ...init, headers });
      },
    },
  });
  return client;
}

/** The campaign the auditor screen shows. */
export const AUDIT_CAMPAIGN_ID = 'compsoc-hackathon-2027';

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
};

/** The Storage file extension, from the type or else the name. */
function evidenceExtension(f: EvidenceFile): string {
  const byType = f.file?.type ? EXTENSIONS[f.file.type] : undefined;
  const byName = f.name.toLowerCase().split('.').pop() ?? '';
  return byType ?? (Object.values(EXTENSIONS).includes(byName) ? byName : f.kind === 'pdf' ? 'pdf' : 'jpg');
}

/** A stored evidence row, as save_evidence keeps it, shown with a link to the file. */
function toEvidenceFile(f: EvidenceFile & { hash?: string }): EvidenceFile {
  if (!f.path) return f;
  const url = db().storage.from('evidence').getPublicUrl(f.path).data.publicUrl;
  return { id: f.id, name: f.name, kind: f.kind, sizeLabel: f.sizeLabel, fingerprint: f.hash ?? f.fingerprint, path: f.path, url };
}

/** Profile columns anyone may read. Emails are not public (only admins get them, through admin_people). */
const PROFILE_COLUMNS =
  'id, name, initials, role, affiliation, club_id, wallet_provider, wallet_address, balance_ada, midnight_commitment_ready, nullifiers_used';

/** The database records only that someone voted. Their choice stays in this browser, for their own view. */
const voteKey = (userId: string, campaignId: string, milestoneId: string) =>
  `proven.vote.${userId}.${campaignId}.${milestoneId}`;

function savedChoice(userId: string, campaignId: string, milestoneId: string): VoteChoice | null {
  try {
    const v = window.localStorage.getItem(voteKey(userId, campaignId, milestoneId));
    return v === 'approve' || v === 'reject' ? v : null;
  } catch {
    return null;
  }
}

// ---- Row shapes (as stored) ----------------------------------------------

export interface ProfileRow {
  id: string;
  name: string;
  initials: string;
  email?: string;
  role: UserAccount['role'];
  affiliation: string;
  club_id: string | null;
  wallet_provider: UserAccount['walletProvider'];
  wallet_address: string;
  balance_ada: number | string;
  midnight_commitment_ready: boolean;
  nullifiers_used: number;
}

export interface ClubRow {
  id: string;
  initials: string;
  name: string;
  faculty_line: string;
  committee_term: string;
  delivered_count: number;
  total_projects_count: number;
  total_raised_label: string;
  refunds_count: number;
  committee_line: string;
  policy_id: string;
  past_projects: PastProject[];
}

export interface MilestoneRow {
  campaign_id: string;
  id: string;
  number: number;
  title: string;
  share_percent: number;
  amount_lkr: number;
  status: Milestone['status'];
  deadline_label: string | null;
  deadline_at?: string | null;
  evidence_fingerprint: string | null;
  evidence_files: EvidenceFile[];
  advisor_signed: boolean;
  advisor_signed_at: string | null;
  voting_days: 3 | 5 | 7;
  has_vote: boolean;
  approve_percent: number;
  reject_percent: number;
  not_voted_percent: number;
  threshold_percent: number;
  closes_in_label: string | null;
  voting_opened_at?: string | null;
}

export interface CampaignRow {
  id: string;
  title: string;
  description: string;
  club_id: string;
  club_name: string;
  category: Campaign['category'];
  subtitle: string | null;
  closes_label: string;
  escrow_address: string;
  advisor_name: string;
  raised_lkr: number;
  goal_lkr: number;
  backers_count: number;
  released_lkr: number;
  audit_office: string;
  status_banner: string | null;
  approval?: Campaign['approval'];
  advisor_id?: string | null;
  review_note?: string | null;
  funding_deadline?: string | null;
  escrow_tx_hash?: string | null;
  vote_contract?: string | null;
  /** One-to-one embed: PostgREST returns an object, or null. */
  escrow_drafts?: EscrowDraftRow | EscrowDraftRow[] | null;
  milestones: MilestoneRow[];
}

export interface EscrowDraftRow {
  club_pkh: string;
  advisor_pkh: string;
  goal_lovelace: number | string;
  token_name: string;
  unsigned_tx: string;
  club_witness: string;
  valid_until: string;
}

const timeOf = (iso: string | null | undefined) => (iso ? Date.parse(iso) : undefined);

function toEscrowDraft(embed: CampaignRow['escrow_drafts']): EscrowDraft | undefined {
  const d = Array.isArray(embed) ? embed[0] : embed;
  if (!d) return undefined;
  return {
    clubPkh: d.club_pkh,
    advisorPkh: d.advisor_pkh,
    goalLovelace: BigInt(d.goal_lovelace),
    tokenName: d.token_name,
    unsignedTx: d.unsigned_tx,
    clubWitness: d.club_witness,
    validUntil: Date.parse(d.valid_until),
  };
}

export interface BackingRow {
  id: string;
  campaign_id: string;
  user_id: string | null;
  label: string;
  is_address: boolean;
  amount_lkr: number;
  tx_hash?: string | null;
  chain_state?: 'none' | 'checking' | 'confirmed' | 'rejected';
}

export interface VoteRow {
  campaign_id: string;
  milestone_id: string;
  choice: VoteChoice | null;
  proof_id: string | null;
}

export interface UpdateRow {
  id: string;
  kind: UpdateItem['kind'];
  title: string;
  subtitle: string;
  href: string | null;
  claim_amount_lkr: number | null;
  seed_unread: boolean;
  created_at: string;
}

export interface UpdateStateRow {
  update_id: string;
  read: boolean;
  claimed: boolean;
}

// ---- Mapping (pure, tested) -----------------------------------------------

export function toUser(r: ProfileRow): UserAccount {
  return {
    id: r.id,
    name: r.name,
    initials: r.initials,
    email: r.email ?? '',
    role: r.role,
    affiliation: r.affiliation,
    clubId: r.club_id ?? undefined,
    walletProvider: r.wallet_provider,
    walletAddress: r.wallet_address,
    balanceAda: Number(r.balance_ada),
    midnightCommitmentReady: r.midnight_commitment_ready,
    nullifiersUsed: r.nullifiers_used,
  };
}

export function toClub(r: ClubRow): Club {
  return {
    id: r.id,
    initials: r.initials,
    name: r.name,
    facultyLine: r.faculty_line,
    committeeTerm: r.committee_term,
    deliveredCount: r.delivered_count,
    totalProjectsCount: r.total_projects_count,
    totalRaisedLabel: r.total_raised_label,
    refundsCount: r.refunds_count,
    committeeLine: r.committee_line,
    policyId: r.policy_id,
    pastProjects: r.past_projects ?? [],
  };
}

export function toCampaign(r: CampaignRow, myBackings: BackingRow[], myVotes: VoteRow[]): Campaign {
  const userBackedLkr = myBackings
    .filter((b) => b.campaign_id === r.id)
    .reduce((sum, b) => sum + Number(b.amount_lkr), 0);
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    clubId: r.club_id,
    clubName: r.club_name,
    category: r.category,
    subtitle: r.subtitle ?? undefined,
    closesLabel: r.closes_label,
    escrowAddress: r.escrow_address,
    advisorName: r.advisor_name,
    raisedLkr: Number(r.raised_lkr),
    goalLkr: Number(r.goal_lkr),
    backersCount: r.backers_count,
    userBackedLkr,
    statusBanner: r.status_banner ?? undefined,
    approval: r.approval ?? 'live',
    advisorId: r.advisor_id ?? undefined,
    reviewNote: r.review_note ?? undefined,
    fundingDeadlineAt: timeOf(r.funding_deadline),
    escrowTxHash: r.escrow_tx_hash ?? undefined,
    escrowDraft: toEscrowDraft(r.escrow_drafts),
    voteContract: r.vote_contract ?? undefined,
    milestones: [...r.milestones]
      .sort((a, b) => a.number - b.number)
      .map((m) => toMilestone(m, myVotes.find((v) => v.campaign_id === r.id && v.milestone_id === m.id))),
  };
}

export function toMilestone(m: MilestoneRow, myVote?: VoteRow): Milestone {
  return {
    id: m.id,
    number: m.number,
    title: m.title,
    sharePercent: m.share_percent,
    amountLkr: Number(m.amount_lkr),
    status: m.status,
    deadlineLabel: m.deadline_label ?? undefined,
    deadlineAt: timeOf(m.deadline_at),
    evidenceFingerprint: m.evidence_fingerprint ?? undefined,
    evidenceFiles: (m.evidence_files ?? []).map(toEvidenceFile),
    advisorSigned: m.advisor_signed,
    advisorSignedAt: m.advisor_signed_at ?? undefined,
    votingDays: m.voting_days,
    voteSummary: m.has_vote
      ? {
          approvePercent: m.approve_percent,
          rejectPercent: m.reject_percent,
          notVotedPercent: m.not_voted_percent,
          thresholdPercent: m.threshold_percent,
          closesInLabel:
            m.status === 'voting' && m.voting_opened_at
              ? closesInLabel(Date.parse(m.voting_opened_at) + m.voting_days * DAY_MS)
              : (m.closes_in_label ?? `Closes in ${m.voting_days} days`),
          userVote: myVote?.choice ?? null,
          proofId: myVote?.proof_id ?? undefined,
        }
      : undefined,
  };
}

export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'Yesterday' : `${d} days ago`;
}

export function toUpdate(u: UpdateRow, state?: UpdateStateRow, now = Date.now()): UpdateItem {
  return {
    id: u.id,
    kind: u.kind,
    timeAgo: timeAgo(u.created_at, now),
    title: u.title,
    subtitle: u.subtitle,
    unread: state ? !state.read : u.seed_unread,
    href: u.href ?? undefined,
    claimAmountLkr: u.claim_amount_lkr ?? undefined,
    claimed: u.claim_amount_lkr != null ? (state?.claimed ?? false) : undefined,
  };
}

export function toAudit(c: CampaignRow, backers: BackingRow[]): AuditRecord {
  const raised = Number(c.raised_lkr);
  const released = Number(c.released_lkr);
  return {
    campaignId: c.id,
    campaignTitle: c.title,
    officeName: c.audit_office,
    backers: backers.filter((b) => b.chain_state !== 'rejected').map((b) => ({
      id: b.id,
      label: b.label,
      isAddress: b.is_address,
      amountLkr: Number(b.amount_lkr),
      txHash: b.tx_hash ?? undefined,
    })),
    raisedLkr: raised,
    releasedLkr: released,
    lockedLkr: Math.max(0, raised - released),
  };
}

// ---- Loading ----------------------------------------------------------------

export interface Snapshot {
  users: UserAccount[];
  clubs: Record<string, Club>;
  campaigns: Campaign[];
  updates: UpdateItem[];
  audit: AuditRecord | null;
  me: UserAccount | null;
}

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function loadSnapshot(userId: string | null): Promise<Snapshot> {
  const s = db();
  const uid = userId ?? '__nobody__';
  const [users, me, clubs, campaigns, myBackings, myVotes, updates, states] = await Promise.all([
    // Test accounts, plus every staff advisor: a wallet account given the advisor role must be choosable.
    rows<ProfileRow>(s.from('profiles').select(PROFILE_COLUMNS).or('is_demo.eq.true,role.eq.advisor').order('sort')),
    rows<ProfileRow>(s.from('profiles').select(PROFILE_COLUMNS).eq('id', uid)),
    rows<ClubRow>(s.from('clubs').select('*')),
    rows<CampaignRow>(
      s.from('campaigns').select('*, milestones(*), escrow_drafts(*)').order('created_at', { ascending: false }),
    ),
    rows<BackingRow>(s.from('backings').select('*').eq('user_id', uid)),
    // Refused without a live session (signed out, or the session expired): no votes to show, not a failed load.
    rows<Omit<VoteRow, 'choice'>>(s.rpc('my_votes', { p_user: uid })).then(
      (votes) => votes.map((v) => ({ ...v, choice: savedChoice(uid, v.campaign_id, v.milestone_id) })),
      () => [],
    ),
    rows<UpdateRow>(
      s.from('updates').select('*').or(`user_id.is.null,user_id.eq.${uid}`).order('created_at', { ascending: false }),
    ),
    rows<UpdateStateRow>(s.from('update_state').select('*').eq('user_id', uid)),
  ]);

  // The auditor follows the newest campaign that is really on Cardano; the seed campaign only until one is.
  const auditCampaign =
    campaigns.find((c) => c.escrow_tx_hash && c.approval === 'live') ?? campaigns.find((c) => c.id === AUDIT_CAMPAIGN_ID);
  const auditBackings = auditCampaign
    ? await rows<BackingRow>(
        s.from('backings').select('*').eq('campaign_id', auditCampaign.id).order('sort').order('created_at'),
      )
    : [];
  const now = Date.now();
  return {
    users: users.map(toUser),
    me: me[0] ? toUser(me[0]) : null,
    clubs: Object.fromEntries(clubs.map((c) => [c.id, toClub(c)])),
    campaigns: campaigns.map((c) => toCampaign(c, myBackings, myVotes)),
    updates: updates.map((u) => toUpdate(u, states.find((st) => st.update_id === u.id), now)),
    audit: auditCampaign ? toAudit(auditCampaign, auditBackings) : null,
  };
}

/** Calls `onChange` (debounced) when another phone changes shared data. Returns an unsubscribe. */
export function subscribeToChanges(onChange: () => void): () => void {
  // The light local database (supabase/local) has no Realtime server.
  if (import.meta.env.VITE_SUPABASE_REALTIME === 'off') return () => {};
  const s = db();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 300);
  };
  const channel = s.channel('proven-app');
  for (const table of ['campaigns', 'milestones', 'backings', 'updates']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, fire);
  }
  channel.subscribe();
  return () => {
    clearTimeout(timer);
    void s.removeChannel(channel);
  };
}

// ---- Writes (database functions) -------------------------------------------

async function call(fn: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await db().rpc(fn, args);
  if (error) throw new Error(error.message);
}

/** SHA-256 hex of a string. */
async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A fresh session token and the sign-in message the wallet signs for it. */
export async function newSignInMessage(address: string): Promise<{ token: string; message: string }> {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  const message = `Proven sign-in. Address: ${address}. Session: ${await sha256Hex(token)}. Issued: ${new Date().toISOString()}`;
  return { token, message };
}

export const remote = {
  /** Sends the signed sign-in message; the server checks it and opens a session. Returns the profile. */
  walletSignIn: async (
    signed: { token: string; message: string; signature: string; key: string },
    provider: 'Lace' | 'Eternl',
  ): Promise<UserAccount> => {
    const { data, error } = await db().functions.invoke('wallet-sign-in', {
      body: { message: signed.message, signature: signed.signature, key: signed.key, provider },
    });
    if (error) {
      // The function's own message (bad signature, expired request) is in the response body.
      const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
      throw new Error(detail?.error ?? 'Could not sign in. Try again.');
    }
    const { profile, expiresAt } = data as { profile: ProfileRow; expiresAt: number };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: signed.token, profileId: profile.id, expiresAt }));
    return toUser(profile);
  },
  /** Ends this browser's session on the server, then forgets it here. */
  endSession: async () => {
    if (readUserSession()) await db().rpc('end_user_session').then(() => undefined, () => undefined);
    clearUserSession();
  },
  backCampaign: (campaignId: string, userId: string, amountLkr: number, method: string, txHash?: string) =>
    call('back_campaign', {
      p_campaign: campaignId,
      p_user: userId,
      p_amount: amountLkr,
      p_method: method,
      // Sent only for a real payment, so simulated backing also works on a database without the column.
      ...(txHash ? { p_tx_hash: txHash } : {}),
    }),
  castVote: (
    campaignId: string,
    milestoneId: string,
    userId: string,
    choice: VoteChoice,
    tally: { approvePercent: number; rejectPercent: number; notVotedPercent: number },
    proofId: string,
  ) => {
    try {
      window.localStorage.setItem(voteKey(userId, campaignId, milestoneId), choice);
    } catch {
      // Private mode: the choice just isn't remembered here.
    }
    return call('cast_vote', {
      p_campaign: campaignId,
      p_milestone: milestoneId,
      p_user: userId,
      p_choice: choice,
      p_approve: tally.approvePercent,
      p_reject: tally.rejectPercent,
      p_not_voted: tally.notVotedPercent,
      p_proof: proofId,
    });
  },
  setUpdateState: (updateId: string, userId: string, read: boolean, claimed: boolean) =>
    call('set_update_state', { p_update: updateId, p_user: userId, p_read: read, p_claimed: claimed }),
  markAllRead: (userId: string) => call('mark_all_updates_read', { p_user: userId }),
  /** The advisor co-signs (or withdraws from) the evidence set with this hash. */
  cosignEvidence: (campaignId: string, milestoneId: string, advisorId: string, hash: string, signed: boolean) =>
    call('cosign_evidence', { p_campaign: campaignId, p_milestone: milestoneId, p_advisor: advisorId, p_hash: hash, p_signed: signed }),
  /**
   * Uploads each file to Storage under its own hash, then saves the list as the milestone's evidence.
   * Returns the evidence hash the database computed.
   */
  saveEvidence: async (campaignId: string, milestoneId: string, userId: string, files: EvidenceFile[]): Promise<string> => {
    const stored = await Promise.all(
      files.map(async (f) => {
        const path = f.path ?? `${campaignId}/${milestoneId}/${f.fingerprint}.${evidenceExtension(f)}`;
        if (!f.path) {
          if (!f.file) throw new Error(`${f.name} is no longer on this device. Add it again.`);
          const { error } = await db().storage.from('evidence').upload(path, f.file, { upsert: false, contentType: f.file.type || undefined });
          // The same file (same hash) is already stored: nothing to do.
          if (error && !/exists|duplicate/i.test(error.message)) throw new Error(`Could not upload ${f.name}: ${error.message}`);
        }
        return { id: f.id, name: f.name, hash: f.fingerprint, path, kind: f.kind, sizeLabel: f.sizeLabel };
      }),
    );
    const { data, error } = await db().rpc('save_evidence', {
      p_campaign: campaignId,
      p_milestone: milestoneId,
      p_user: userId,
      p_files: stored,
    });
    if (error) throw new Error(error.message);
    return data as string;
  },
  submitMilestoneProof: (
    campaignId: string,
    milestoneId: string,
    files: EvidenceFile[],
    fingerprint: string,
    advisorSigned: boolean,
    votingDays: number,
    userId: string,
  ) =>
    call('submit_milestone_proof', {
      p_campaign: campaignId,
      p_milestone: milestoneId,
      // The database opens the vote on its stored, co-signed files; this list is only for the record.
      p_files: files.map((f) => ({ name: f.name, hash: f.fingerprint })),
      p_fingerprint: fingerprint,
      p_advisor_signed: advisorSigned,
      p_voting_days: votingDays,
      p_user: userId,
    }),
  createCampaign: (p: Record<string, unknown>) => call('create_campaign', { p }),
  reviewCampaign: (campaignId: string, advisorId: string, approve: boolean, note: string) =>
    call('review_campaign', { p_campaign: campaignId, p_advisor: advisorId, p_approve: approve, p_note: note }),
  /** Returns the profile id to use (an existing one if the email is known). */
  upsertProfile: async (u: UserAccount): Promise<string> => {
    const { data, error } = await db().rpc('upsert_profile', { p: u });
    if (error) throw new Error(error.message);
    return data as string;
  },
  setWallet: (userId: string, provider: string, address: string) =>
    call('set_wallet', { p_user: userId, p_provider: provider, p_address: address }),
  /** The profile that already uses this wallet address, if any. */
  profileByWallet: async (address: string): Promise<UserAccount | null> => {
    const found = await rows<ProfileRow>(
      db().from('profiles').select(PROFILE_COLUMNS).eq('wallet_address', address).order('sort').order('created_at').limit(1),
    );
    return found[0] ? toUser(found[0]) : null;
  },
  /** The advisor's wallet key the relayer checked (wallet_proofs), or null. */
  advisorKey: async (advisorId: string): Promise<string | null> => {
    const found = await rows<{ proven_key_hash: string | null }>(
      db().from('wallet_proofs').select('proven_key_hash').eq('profile_id', advisorId),
    );
    return found[0]?.proven_key_hash ?? null;
  },
  saveEscrowDraft: (campaignId: string, userId: string, d: EscrowDraft) =>
    call('save_escrow_draft', {
      p_campaign: campaignId,
      p_user: userId,
      p_club_pkh: d.clubPkh,
      p_advisor_pkh: d.advisorPkh,
      p_goal_lovelace: d.goalLovelace.toString(),
      p_token: d.tokenName,
      p_unsigned_tx: d.unsignedTx,
      p_club_witness: d.clubWitness,
      p_valid_until: new Date(d.validUntil).toISOString(),
    }),
  recordEscrow: (campaignId: string, advisorId: string, txHash: string, escrowAddress: string) =>
    call('record_escrow', { p_campaign: campaignId, p_advisor: advisorId, p_tx_hash: txHash, p_escrow_address: escrowAddress }),
};
