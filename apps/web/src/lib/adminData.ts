// Data and actions for the admin console (/admin), the advisor wallet card and /advisors.
//
// With Supabase configured, an admin signs a message with their wallet; the relayer checks it and the
// browser then sends a session secret with every call (see adminDb). Each change goes through an admin
// database function that checks that session. Without Supabase, the console runs on
// src/data/adminMockData.ts and changes stay in this browser tab.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { mockAdminSnapshot } from '@/data/adminMockData';
import type { Campaign, MilestoneStatus, UserRole } from '@/data/types';
import { useAppState } from '@/state/useAppState';
import { connectWallet, signChallenge, signPartially } from './cip30';
import { readUserSession, remoteEnabled } from './remoteData';

// ---- Shapes -----------------------------------------------------------------

export interface RegistryState {
  utxoRef: string;
  admins: string[];
  threshold: number;
  relayer: string;
  advisors: string[];
  syncedAt: string;
}

export type ProofState = 'waiting' | 'unchecked' | 'valid' | 'invalid';

export interface WalletProofView {
  profileId: string;
  checkState: ProofState;
  note: string | null;
  keyHash: string | null;
  /** The key the relayer checked. Kept while a newer attempt is checked. */
  provenKeyHash: string | null;
  submittedAt: string | null;
  provenAt: string | null;
}

export type ChangeState = 'queued' | 'signing' | 'submitted' | 'done' | 'failed' | 'cancelled';

export interface RegistryChangeView {
  id: string;
  kind: 'add' | 'remove';
  profileId: string | null;
  keyHash: string;
  signers: string[];
  state: ChangeState;
  unsignedTx: string | null;
  validUntil: string | null;
  witnesses: Record<string, string>;
  txHash: string | null;
  error: string | null;
  requestedBy: string;
  createdAt: string;
}

export type RequestKind = 'recheck_settlement' | 'refund_missed_deadline' | 'open_vote' | 'close_vote';

export interface OpsRequestView {
  id: string;
  kind: RequestKind;
  campaignId: string;
  milestoneId: string | null;
  state: 'queued' | 'running' | 'done' | 'failed';
  result: Record<string, unknown> | null;
  requestedBy: string;
  createdAt: string;
  finishedAt: string | null;
}

export interface RelayerStatusView {
  seenAt: string;
  chain: string;
  address: string | null;
  lovelace: number | null;
  collateral: boolean | null;
  voteServiceOk: boolean | null;
  dueForRefund: { campaignId: string; milestoneNumber: number; lovelace: number; backerCount: number }[];
  lastError: string | null;
}

export interface AdminActionView {
  id: number;
  adminId: string;
  action: string;
  target: string | null;
  detail: Record<string, unknown> | null;
  createdAt: string;
}

export interface PersonView {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  clubId: string | null;
  isDemo: boolean;
}

export interface AdvisorRequestView {
  id: string;
  profileId: string;
  name: string;
  email: string;
  affiliation: string;
  walletAddress: string;
  state: 'pending' | 'approved' | 'rejected';
  note: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface ClubRequestView {
  id: string;
  profileId: string;
  /** Who asked. */
  requester: string;
  walletAddress: string;
  name: string;
  facultyLine: string;
  committeeTerm: string;
  contactEmail: string;
  state: 'pending' | 'approved' | 'rejected';
  note: string | null;
  /** The club made when the request was approved. */
  clubId: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface PipelineMilestone {
  campaignId: string;
  campaignTitle: string;
  /** When the campaign was made, for its last-update date. */
  campaignCreatedAt: string | null;
  approval: NonNullable<Campaign['approval']>;
  milestoneId: string;
  number: number;
  title: string;
  status: MilestoneStatus;
  votingDays: number;
  votingOpenedAt: string | null;
  settlementState: 'pending' | 'done' | null;
  settlementPassed: boolean | null;
  settlementStartedAt: string | null;
  midnightTxId: string | null;
  cardanoTxHash: string | null;
  settledAt: string | null;
}

export interface AdminSnapshot {
  people: PersonView[];
  clubs: { id: string; name: string }[];
  registry: RegistryState | null;
  proofs: WalletProofView[];
  changes: RegistryChangeView[];
  requests: OpsRequestView[];
  relayer: RelayerStatusView | null;
  actions: AdminActionView[];
  advisorRequests: AdvisorRequestView[];
  clubRequests: ClubRequestView[];
  pipeline: PipelineMilestone[];
}

// ---- Derived views ----------------------------------------------------------

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const STUCK_AFTER_MS = 10 * MINUTE;
export const RELAYER_OFFLINE_AFTER_MS = 2 * MINUTE;

export type Stage = 'Awaiting approval' | 'Rejected' | 'Locked' | 'Voting' | 'Settling' | 'Released' | 'Refunded';

export function stageOf(m: PipelineMilestone): Stage {
  if (m.approval === 'pending') return 'Awaiting approval';
  if (m.approval === 'rejected') return 'Rejected';
  if (m.settlementState === 'pending') return 'Settling';
  if (m.status === 'released') return 'Released';
  if (m.status === 'failed') return 'Refunded';
  if (m.status === 'voting') return 'Voting';
  return 'Locked';
}

export const isStuck = (m: PipelineMilestone, now: number) =>
  m.settlementState === 'pending' && (!m.settlementStartedAt || now - Date.parse(m.settlementStartedAt) > STUCK_AFTER_MS);

export const voteOverdue = (m: PipelineMilestone, now: number) =>
  m.status === 'voting' &&
  m.settlementState === null &&
  m.votingOpenedAt !== null &&
  now - Date.parse(m.votingOpenedAt) > m.votingDays * DAY;

export const proofOf = (data: AdminSnapshot, profileId: string) => data.proofs.find((p) => p.profileId === profileId);

export const openChangeFor = (data: AdminSnapshot, keyHash: string | null | undefined) =>
  keyHash ? data.changes.find((c) => c.keyHash === keyHash && ['queued', 'signing', 'submitted'].includes(c.state)) : undefined;

export function inRegistry(data: AdminSnapshot, keyHash: string | null | undefined): boolean {
  return Boolean(keyHash && data.registry?.advisors.includes(keyHash));
}

/** Result of the latest re-check of a milestone in the last 30 minutes, like recent_recheck in SQL. */
export function recentRecheck(data: AdminSnapshot, campaignId: string, milestoneId: string, now = Date.now()) {
  const latest = data.requests
    .filter(
      (r) =>
        r.kind === 'recheck_settlement' &&
        r.campaignId === campaignId &&
        r.milestoneId === milestoneId &&
        r.state === 'done' &&
        r.finishedAt &&
        now - Date.parse(r.finishedAt) < 30 * MINUTE,
    )
    .sort((a, b) => Date.parse(b.finishedAt!) - Date.parse(a.finishedAt!))[0];
  return latest?.result as { settled: boolean; detail: string } | undefined;
}

export const explorerTx = (hash: string) => `https://preprod.cardanoscan.io/transaction/${hash}`;

// ---- Supabase ---------------------------------------------------------------

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// The admin session: a random secret kept in this tab. Only its hash is stored in the database,
// and the relayer opens the session once the admin's wallet has signed that hash.
const SESSION_KEY = 'proven-admin-session';
const SESSION_MS = 8 * 60 * 60 * 1000;

interface StoredSession {
  token: string;
  adminId: string;
  name: string;
  expiresAt: number;
}

function readSession(): StoredSession | null {
  try {
    const s = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) ?? 'null') as StoredSession | null;
    return s && s.expiresAt > Date.now() ? s : null;
  } catch {
    return null;
  }
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const adminSignInMessage = (profileId: string, tokenHash: string) =>
  `Proven admin sign-in. Profile: ${profileId}. Session: ${tokenHash}`;

let adminClient: SupabaseClient | null = null;
/** Sends the admin secret with every call, so the database knows which admin is asking. */
function adminDb(): SupabaseClient {
  if (!URL_ || !KEY) throw new Error('Supabase is not configured');
  adminClient ??= createClient(URL_, KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        const token = readSession()?.token;
        if (token) headers.set('x-admin-token', token);
        // The person's own wallet session too: advisor requests and wallet proofs act for them.
        const userToken = readUserSession()?.token;
        if (userToken) headers.set('x-user-token', userToken);
        return fetch(input, { ...init, headers });
      },
    },
  });
  return adminClient;
}

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function rpc<T = void>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await adminDb().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- rows are mapped field by field below */
const toAdvisorRequest = (a: any): AdvisorRequestView => ({
  id: a.id,
  profileId: a.profile_id,
  name: a.name,
  email: a.email,
  affiliation: a.affiliation ?? '',
  walletAddress: a.wallet_address,
  state: a.state,
  note: a.note,
  createdAt: a.created_at,
  decidedAt: a.decided_at,
});

const toClubRequest = (a: any): ClubRequestView => ({
  id: a.id,
  profileId: a.profile_id,
  requester: a.requester ?? '',
  walletAddress: a.wallet_address ?? '',
  name: a.name,
  facultyLine: a.faculty_line ?? '',
  committeeTerm: a.committee_term ?? '',
  contactEmail: a.contact_email ?? '',
  state: a.state,
  note: a.note ?? null,
  clubId: a.club_id ?? null,
  createdAt: a.created_at,
  decidedAt: a.decided_at,
});

async function loadRemote(): Promise<AdminSnapshot> {
  const s = adminDb();
  const [people, clubs, registry, proofs, changes, requests, relayer, actions, asks, clubAsks, campaigns] = await Promise.all([
    // Emails are admin-only: without an admin session, the list comes without them.
    rpc<any[]>('admin_people', {}).catch(() =>
      rows<any>(s.from('profiles').select('id, name, role, club_id, is_demo').order('sort').order('created_at')),
    ),
    rows<any>(s.from('clubs').select('id, name').order('name')),
    rows<any>(s.from('registry_state').select('*')),
    rows<any>(s.from('wallet_proofs').select('profile_id, check_state, note, key_hash, proven_key_hash, submitted_at, proven_at')),
    rows<any>(s.from('registry_changes').select('*').order('created_at', { ascending: false }).limit(50)),
    rows<any>(s.from('ops_requests').select('*').order('created_at', { ascending: false }).limit(50)),
    rows<any>(s.from('relayer_status').select('*')),
    rows<any>(s.from('admin_actions').select('*').order('created_at', { ascending: false }).limit(100)),
    // Older databases have no requests table yet; the rest of the console still works.
    // Requests hold names and emails, so only an admin session can read them.
    rpc<any[]>('admin_advisor_requests', {}).catch(() => []),
    rpc<any[]>('admin_club_requests', {}).catch(() => []),
    rows<any>(
      s
        .from('campaigns')
        .select(
          'id, title, approval, created_at, milestones(id, number, title, status, voting_days, voting_opened_at, settlement_state, settlement_passed, settlement_started_at, midnight_tx_id, cardano_tx_hash, settled_at)',
        )
        .order('created_at', { ascending: false }),
    ),
  ]);
  const r = registry[0];
  const st = relayer[0];
  return {
    people: people.map((p) => ({ id: p.id, name: p.name, email: p.email, role: p.role, clubId: p.club_id, isDemo: p.is_demo })),
    clubs,
    registry: r
      ? { utxoRef: r.utxo_ref, admins: r.admins, threshold: r.threshold, relayer: r.relayer, advisors: r.advisors, syncedAt: r.synced_at }
      : null,
    proofs: proofs.map((p) => ({
      profileId: p.profile_id,
      checkState: p.check_state,
      note: p.note,
      keyHash: p.key_hash,
      provenKeyHash: p.proven_key_hash,
      submittedAt: p.submitted_at,
      provenAt: p.proven_at,
    })),
    changes: changes.map((c) => ({
      id: c.id,
      kind: c.kind,
      profileId: c.profile_id,
      keyHash: c.key_hash,
      signers: c.signers,
      state: c.state,
      unsignedTx: c.unsigned_tx,
      validUntil: c.valid_until,
      witnesses: c.witnesses ?? {},
      txHash: c.tx_hash,
      error: c.error,
      requestedBy: c.requested_by,
      createdAt: c.created_at,
    })),
    requests: requests.map((q) => ({
      id: q.id,
      kind: q.kind,
      campaignId: q.campaign_id,
      milestoneId: q.milestone_id,
      state: q.state,
      result: q.result,
      requestedBy: q.requested_by,
      createdAt: q.created_at,
      finishedAt: q.finished_at,
    })),
    relayer: st
      ? {
          seenAt: st.seen_at,
          chain: st.chain,
          address: st.address,
          lovelace: st.lovelace === null ? null : Number(st.lovelace),
          collateral: st.collateral,
          voteServiceOk: st.vote_service_ok,
          dueForRefund: st.due_for_refund ?? [],
          lastError: st.last_error,
        }
      : null,
    actions: actions.map((a) => ({
      id: a.id,
      adminId: a.admin_id,
      action: a.action,
      target: a.target,
      detail: a.detail,
      createdAt: a.created_at,
    })),
    advisorRequests: asks.map(toAdvisorRequest),
    clubRequests: clubAsks.map(toClubRequest),
    pipeline: campaigns.flatMap((c) =>
      [...(c.milestones ?? [])]
        .sort((a: any, b: any) => a.number - b.number)
        .map((m: any) => ({
          campaignId: c.id,
          campaignTitle: c.title,
          campaignCreatedAt: c.created_at ?? null,
          approval: c.approval ?? 'live',
          milestoneId: m.id,
          number: m.number,
          title: m.title,
          status: m.status,
          votingDays: m.voting_days,
          votingOpenedAt: m.voting_opened_at,
          settlementState: m.settlement_state,
          settlementPassed: m.settlement_passed,
          settlementStartedAt: m.settlement_started_at,
          midnightTxId: m.midnight_tx_id,
          cardanoTxHash: m.cardano_tx_hash,
          settledAt: m.settled_at,
        })),
    ),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---- Preview store (no Supabase) ----------------------------------------------

let mockState: AdminSnapshot = mockAdminSnapshot();
const mockListeners = new Set<() => void>();
let mockActionId = 100;

function setMock(update: (s: AdminSnapshot) => AdminSnapshot) {
  mockState = update(mockState);
  mockListeners.forEach((l) => l());
}

/** Starts the preview data again (tests). */
export function resetAdminMock() {
  mockState = mockAdminSnapshot();
  mockListeners.forEach((l) => l());
}

function subscribeMock(listener: () => void) {
  mockListeners.add(listener);
  return () => mockListeners.delete(listener);
}

function logMock(adminId: string, action: string, target: string | null, detail: Record<string, unknown> | null = null) {
  setMock((s) => ({
    ...s,
    actions: [{ id: ++mockActionId, adminId, action, target, detail, createdAt: new Date().toISOString() }, ...s.actions],
  }));
}

const newId = () => Math.random().toString(36).slice(2, 10);

// ---- Wallet proofs (an advisor links their own wallet, so these need no admin session) ----

/** Signs a fresh challenge with the browser wallet and sends it for the relayer to check. */
export async function linkWallet(profileId: string): Promise<void> {
  if (!remoteEnabled) {
    // Without Supabase, pretend the wallet signed and the relayer checked it.
    const key = Array.from(profileId.padEnd(28, '0').slice(0, 28), (c) => c.charCodeAt(0).toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 56);
    setMock((s) => ({
      ...s,
      proofs: [
        ...s.proofs.filter((p) => p.profileId !== profileId),
        {
          profileId,
          checkState: 'valid',
          note: null,
          keyHash: key,
          provenKeyHash: key,
          submittedAt: new Date().toISOString(),
          provenAt: new Date().toISOString(),
        },
      ],
    }));
    return;
  }
  const api = await connectWallet();
  const challenge = await rpc<string>('wallet_challenge', { p_user: profileId });
  const signed = await signChallenge(api, challenge);
  await rpc('submit_wallet_proof', {
    p_user: profileId,
    p_address_hex: signed.addressHex,
    p_signature: signed.signature,
    p_key: signed.key,
  });
}

// ---- Advisor requests (from the profile page) ----

export interface AdvisorRequestForm {
  name: string;
  email: string;
  affiliation: string;
}

/** Asks the admins to make this profile a staff advisor. */
export async function requestAdvisor(profileId: string, walletAddress: string, form: AdvisorRequestForm): Promise<void> {
  const name = form.name.trim();
  const email = form.email.trim().toLowerCase();
  if (name.length < 2) throw new Error('Give your name');
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('Give a valid email');
  if (remoteEnabled) {
    await rpc('request_advisor', { p_user: profileId, p_name: name, p_email: email, p_affiliation: form.affiliation.trim() });
    return;
  }
  const request: AdvisorRequestView = {
    id: `ask-${newId()}`,
    profileId,
    name,
    email,
    affiliation: form.affiliation.trim(),
    walletAddress,
    state: 'pending',
    note: null,
    createdAt: new Date().toISOString(),
    decidedAt: null,
  };
  setMock((s) => ({
    ...s,
    advisorRequests: [request, ...s.advisorRequests.filter((r) => !(r.profileId === profileId && r.state === 'pending'))],
  }));
}

/** The latest advisor request of one profile, for the profile page. */
export function useAdvisorRequest(profileId: string | null | undefined) {
  const mock = useSyncExternalStore(subscribeMock, () => mockState);
  const [remote, setRemote] = useState<AdvisorRequestView | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!remoteEnabled || !profileId) return;
    let live = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rpc<any[]>('my_advisor_request', { p_profile: profileId })
      .then((r) => live && setRemote(r[0] ? toAdvisorRequest(r[0]) : null))
      .catch((e) => console.error('[proven] could not load the advisor request', e));
    return () => {
      live = false;
    };
  }, [profileId, tick]);

  const latest = remoteEnabled ? remote : (mock.advisorRequests.find((r) => r.profileId === profileId) ?? null);
  return { request: profileId ? latest : null, refresh };
}

// ---- Club requests (from the profile page) ----

export interface ClubRequestForm {
  name: string;
  facultyLine: string;
  committeeTerm: string;
  email: string;
}

/** Asks the admins to add a club. Approving makes the person its treasurer. */
export async function requestClub(profile: { id: string; name: string; walletAddress: string }, form: ClubRequestForm): Promise<void> {
  const name = form.name.trim();
  const email = form.email.trim().toLowerCase();
  if (name.length < 2) throw new Error('Give the club a name');
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('Give a valid email');
  if (remoteEnabled) {
    await rpc('request_club', {
      p_user: profile.id,
      p_name: name,
      p_faculty_line: form.facultyLine.trim(),
      p_committee_term: form.committeeTerm.trim(),
      p_email: email,
    });
    return;
  }
  if (mockState.clubs.some((c) => c.name.toLowerCase() === name.toLowerCase())) throw new Error('A club with this name exists');
  const request: ClubRequestView = {
    id: `club-ask-${newId()}`,
    profileId: profile.id,
    requester: profile.name,
    walletAddress: profile.walletAddress,
    name,
    facultyLine: form.facultyLine.trim(),
    committeeTerm: form.committeeTerm.trim(),
    contactEmail: email,
    state: 'pending',
    note: null,
    clubId: null,
    createdAt: new Date().toISOString(),
    decidedAt: null,
  };
  setMock((s) => ({
    ...s,
    clubRequests: [request, ...s.clubRequests.filter((r) => !(r.profileId === profile.id && r.state === 'pending'))],
  }));
}

/** The latest club request of one profile, for the profile page. */
export function useClubRequest(profileId: string | null | undefined) {
  const mock = useSyncExternalStore(subscribeMock, () => mockState);
  const [remote, setRemote] = useState<ClubRequestView | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!remoteEnabled || !profileId) return;
    let live = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rpc<any[]>('my_club_request', { p_profile: profileId })
      .then((r) => live && setRemote(r[0] ? toClubRequest(r[0]) : null))
      .catch((e) => console.error('[proven] could not load the club request', e));
    return () => {
      live = false;
    };
  }, [profileId, tick]);

  const latest = remoteEnabled ? remote : (mock.clubRequests.find((r) => r.profileId === profileId) ?? null);
  return { request: profileId ? latest : null, refresh };
}

export interface AdvisorRegistryStatus {
  loading: boolean;
  /** False until the relayer has read the registry from Cardano. */
  registryKnown: boolean;
  proof: WalletProofView | null;
  inRegistry: boolean;
  /** A registry change for this advisor is in progress. */
  pending: boolean;
  refresh: () => void;
}

/** The registry state for one advisor, for the Approvals screen. */
export function useAdvisorRegistry(profileId: string | null | undefined): AdvisorRegistryStatus {
  const mock = useSyncExternalStore(subscribeMock, () => mockState);
  const [remote, setRemote] = useState<{ registry: RegistryState | null; proof: WalletProofView | null; pending: boolean } | null>(
    null,
  );
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!remoteEnabled || !profileId) return;
    let live = true;
    const load = async () => {
      const s = adminDb();
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const [registry, proof] = await Promise.all([
        rows<any>(s.from('registry_state').select('*')),
        rows<any>(s.from('wallet_proofs').select('*').eq('profile_id', profileId)),
      ]);
      const key = proof[0]?.proven_key_hash;
      const changes = key
        ? await rows<any>(s.from('registry_changes').select('id').eq('key_hash', key).in('state', ['queued', 'signing', 'submitted']))
        : [];
      /* eslint-enable @typescript-eslint/no-explicit-any */
      if (!live) return;
      setRemote({
        registry: registry[0]
          ? {
              utxoRef: registry[0].utxo_ref,
              admins: registry[0].admins,
              threshold: registry[0].threshold,
              relayer: registry[0].relayer,
              advisors: registry[0].advisors,
              syncedAt: registry[0].synced_at,
            }
          : null,
        proof: proof[0]
          ? {
              profileId,
              checkState: proof[0].check_state,
              note: proof[0].note,
              keyHash: proof[0].key_hash,
              provenKeyHash: proof[0].proven_key_hash,
              submittedAt: proof[0].submitted_at,
              provenAt: proof[0].proven_at,
            }
          : null,
        pending: changes.length > 0,
      });
    };
    load().catch((e) => console.error('[proven] could not load the advisor registry', e));
    // The relayer checks a proof within a pass; look again while one is waiting.
    const timer = window.setInterval(() => void load().catch(() => {}), 10_000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [profileId, tick]);

  if (!remoteEnabled) {
    const proof = (profileId && proofOf(mock, profileId)) || null;
    return {
      loading: false,
      registryKnown: Boolean(mock.registry),
      proof,
      inRegistry: inRegistry(mock, proof?.provenKeyHash),
      pending: Boolean(openChangeFor(mock, proof?.provenKeyHash)),
      refresh,
    };
  }
  return {
    loading: remote === null,
    registryKnown: Boolean(remote?.registry),
    proof: remote?.proof ?? null,
    inRegistry: Boolean(remote?.proof?.provenKeyHash && remote.registry?.advisors.includes(remote.proof.provenKeyHash)),
    pending: Boolean(remote?.pending),
    refresh,
  };
}

/** The registry and who is in it, for the public /advisors page. */
export function usePublicRegistry() {
  const mock = useSyncExternalStore(subscribeMock, () => mockState);
  const [remote, setRemote] = useState<Pick<AdminSnapshot, 'registry' | 'people' | 'proofs'> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!remoteEnabled) return;
    let live = true;
    loadRemote()
      .then((s) => live && setRemote({ registry: s.registry, people: s.people, proofs: s.proofs }))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, []);

  return remoteEnabled ? { data: remote, error } : { data: mock, error: null };
}

// ---- The console ------------------------------------------------------------

export interface Notice {
  tone: 'ok' | 'error';
  text: string;
}

export function useAdminConsole() {
  const { currentUser } = useAppState();
  const mock = useSyncExternalStore(subscribeMock, () => mockState);
  const [remote, setRemote] = useState<AdminSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // A session kept from earlier in this tab counts at once, so admin pages open without a flash of the
  // sign-in card. The database checks the token on every change, and the check below drops a stale one.
  const [session, setSession] = useState<{ adminId: string; name: string } | null>(() => {
    const kept = remoteEnabled ? readSession() : null;
    return kept ? { adminId: kept.adminId, name: kept.name } : null;
  });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The clock the alerts and stuck checks use; it ticks with each refresh.
  const [now, setNow] = useState(() => Date.now());
  const liveRef = useRef(true);

  const reload = useCallback(async () => {
    if (!remoteEnabled) return;
    try {
      const snap = await loadRemote();
      if (liveRef.current) {
        setNow(Date.now());
        setRemote(snap);
        setLoadError(null);
      }
    } catch (e) {
      if (liveRef.current) setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  // Load, refresh every 15 s (the local database has no Realtime), and follow the admin session.
  useEffect(() => {
    liveRef.current = true;
    if (!remoteEnabled) {
      const timer = window.setInterval(() => setNow(Date.now()), 15_000);
      return () => window.clearInterval(timer);
    }
    const first = window.setTimeout(() => void reload(), 0);
    const timer = window.setInterval(() => void reload(), 15_000);
    const db = adminDb();
    // A session kept from earlier in this tab: check that the database still accepts it.
    if (readSession()) {
      void rpc<{ id: string; name: string }>('admin_whoami', {})
        .then((me) => liveRef.current && setSession({ adminId: me.id, name: me.name }))
        .catch(() => {
          window.sessionStorage.removeItem(SESSION_KEY);
          if (liveRef.current) setSession(null);
        });
    }
    let channel: ReturnType<SupabaseClient['channel']> | null = null;
    if (import.meta.env.VITE_SUPABASE_REALTIME !== 'off') {
      channel = db.channel('proven-admin');
      for (const table of ['milestones', 'registry_state', 'registry_changes', 'ops_requests', 'relayer_status', 'wallet_proofs', 'advisor_requests']) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => void reload());
      }
      channel.subscribe();
    }
    return () => {
      liveRef.current = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
      if (channel) void db.removeChannel(channel);
    };
  }, [reload]);

  const data = remoteEnabled ? remote : mock;
  const demoAdmin = !remoteEnabled && currentUser?.role === 'admin';
  // A kept session only counts while its own wallet is the one signed in.
  const sessionIsMine = session && currentUser?.role === 'admin' && currentUser.id === session.adminId;
  const meId = remoteEnabled ? (sessionIsMine ? session.adminId : null) : demoAdmin ? (currentUser?.id ?? null) : null;
  const meName = remoteEnabled ? (sessionIsMine ? session.name : null) : demoAdmin ? (currentUser?.name ?? null) : null;
  const me = useMemo(() => (meId ? { id: meId, name: meName ?? '' } : null), [meId, meName]);
  const meKey = (me && data && proofOf(data, me.id)?.provenKeyHash) || null;

  /** Runs an action, shows how it went, and reloads. */
  const run = useCallback(
    async (label: string, action: () => Promise<unknown> | unknown, done: string) => {
      setBusy(label);
      setNotice(null);
      try {
        await action();
        setNotice({ tone: 'ok', text: done });
      } catch (e) {
        setNotice({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
      } finally {
        setBusy(null);
        void reload();
      }
    },
    [reload],
  );

  const actions = useMemo(() => {
    const needMe = () => {
      if (!me) throw new Error(remoteEnabled ? 'Sign in as an administrator first.' : 'Sign in as an administrator first.');
      return me;
    };
    const mockState_ = () => mockState;

    return {
      // The admin signs a message with their wallet. The relayer checks it and opens the session.
      unlock: () =>
        run(
          'sign-in',
          async () => {
            const id = currentUser?.id;
            if (!id || currentUser?.role !== 'admin') throw new Error('Sign in with an admin wallet first.');
            const api = await connectWallet();
            const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
            const tokenHash = await sha256Hex(secret);
            const signed = await signChallenge(api, adminSignInMessage(id, tokenHash));
            await rpc('request_admin_login', {
              p_profile: id,
              p_token_hash: tokenHash,
              p_address_hex: signed.addressHex,
              p_signature: signed.signature,
              p_key: signed.key,
            });
            // The relayer answers on its next pass.
            const until = Date.now() + 90_000;
            for (;;) {
              await new Promise((r) => setTimeout(r, 2000));
              const login = await rpc<{ state: string; note?: string }>('admin_login_state', { p_token_hash: tokenHash });
              if (login.state === 'valid') break;
              if (login.state === 'invalid') throw new Error(login.note || 'The wallet signature was not accepted.');
              if (Date.now() > until) throw new Error('The relayer did not answer. Check that it is running, then try again.');
            }
            window.sessionStorage.setItem(
              SESSION_KEY,
              JSON.stringify({ token: secret, adminId: id, name: currentUser.name, expiresAt: Date.now() + SESSION_MS } satisfies StoredSession),
            );
            const me = await rpc<{ id: string; name: string }>('admin_whoami', {});
            setSession({ adminId: me.id, name: me.name });
          },
          'Signed in as admin for 8 hours.',
        ),
      lock: () =>
        run(
          'sign-out',
          async () => {
            await rpc('admin_sign_out', {}).catch(() => {});
            window.sessionStorage.removeItem(SESSION_KEY);
            setSession(null);
          },
          'Signed out of the admin panel.',
        ),

      linkOwnWallet: () => run('link-wallet', async () => linkWallet(needMe().id), 'Wallet signed. The relayer checks it on its next pass.'),

      setRole: (profileId: string, role: UserRole, clubId: string | null) =>
        run(
          `role-${profileId}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) return rpc('admin_set_role', { p_profile: profileId, p_role: role, p_club: clubId });
            if (role === 'admin') throw new Error('Admin accounts are managed with the add-admin script');
            const person = mockState_().people.find((p) => p.id === profileId);
            if (!person) throw new Error('Unknown profile');
            if (person.role === 'admin') throw new Error('Admin accounts are managed with the add-admin script');
            if (role === 'officer' && !clubId) throw new Error('An officer needs a club');
            setMock((s) => ({
              ...s,
              people: s.people.map((p) =>
                p.id === profileId ? { ...p, role, clubId: role === 'officer' || role === 'advisor' ? clubId : null } : p,
              ),
            }));
            logMock(admin.id, 'set_role', profileId, { from: person.role, to: role, club: clubId });
          },
          'Role saved.',
        ),

      reviewClubRequest: (request: ClubRequestView, approve: boolean, note: string) =>
        run(
          `review-${request.id}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) {
              return rpc('admin_review_club_request', { p_id: request.id, p_approve: approve, p_note: note.trim() || null });
            }
            const s = mockState_();
            const current = s.clubRequests.find((r) => r.id === request.id);
            if (!current || current.state !== 'pending') throw new Error('This request was already decided');
            let clubId: string | null = null;
            if (approve) {
              if (s.clubs.some((c) => c.name.toLowerCase() === request.name.toLowerCase())) throw new Error('A club with this name exists');
              const base = request.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'club';
              clubId = base;
              for (let n = 2; s.clubs.some((c) => c.id === clubId); n++) clubId = `${base.slice(0, 37)}-${n}`;
            }
            setMock((st) => ({
              ...st,
              clubs: clubId ? [...st.clubs, { id: clubId, name: request.name }] : st.clubs,
              clubRequests: st.clubRequests.map((r) =>
                r.id === request.id
                  ? { ...r, state: approve ? 'approved' : 'rejected', note: note.trim() || null, clubId, decidedAt: new Date().toISOString() }
                  : r,
              ),
              people: clubId
                ? st.people.map((p) =>
                    p.id === request.profileId && (p.role === 'backer' || (p.role === 'advisor' && !p.clubId))
                      ? { ...p, role: p.role === 'backer' ? ('officer' as const) : p.role, clubId }
                      : p,
                  )
                : st.people,
            }));
            logMock(admin.id, approve ? 'approve_club' : 'reject_club', request.profileId, { club: clubId, name: request.name });
          },
          approve ? `${request.name} was added.` : `${request.name} was rejected.`,
        ),

      reviewAdvisorRequest: (request: AdvisorRequestView, approve: boolean, clubId: string | null, note: string) =>
        run(
          `review-${request.id}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) {
              return rpc('admin_review_advisor_request', {
                p_id: request.id,
                p_approve: approve,
                p_club: approve ? clubId : null,
                p_note: note.trim() || null,
              });
            }
            const s = mockState_();
            const current = s.advisorRequests.find((r) => r.id === request.id);
            if (!current || current.state !== 'pending') throw new Error('This request was already decided');
            setMock((st) => ({
              ...st,
              advisorRequests: st.advisorRequests.map((r) =>
                r.id === request.id
                  ? { ...r, state: approve ? 'approved' : 'rejected', note: note.trim() || null, decidedAt: new Date().toISOString() }
                  : r,
              ),
              people: approve
                ? st.people.map((p) =>
                    p.id === request.profileId ? { ...p, role: 'advisor' as const, clubId, name: request.name, email: request.email } : p,
                  )
                : st.people,
            }));
            logMock(admin.id, approve ? 'approve_advisor' : 'reject_advisor', request.profileId, { club: clubId });
          },
          approve ? `${request.name} is now an advisor.` : `${request.name}'s request was rejected.`,
        ),

      proposeChange: (kind: 'add' | 'remove', profileId: string | null, keyHash?: string) =>
        run(
          `propose-${profileId ?? keyHash}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) {
              return rpc('admin_propose_registry_change', { p_kind: kind, p_profile: profileId, p_key_hash: keyHash ?? null });
            }
            const s = mockState_();
            if (!s.registry) throw new Error('The advisor registry has not been read from Cardano yet');
            const adminKey = proofOf(s, admin.id)?.provenKeyHash;
            if (!adminKey || !s.registry.admins.includes(adminKey)) throw new Error('Link a wallet that is a registry admin first');
            const person = profileId ? s.people.find((p) => p.id === profileId) : undefined;
            const key = keyHash ?? (profileId ? proofOf(s, profileId)?.provenKeyHash : null);
            if (kind === 'add') {
              if (person?.role !== 'advisor') throw new Error('Only a profile with the advisor role can be added');
              if (!key) throw new Error('This advisor has not linked a wallet yet');
              if (inRegistry(s, key)) throw new Error('This advisor is already in the registry');
            } else if (!key || !inRegistry(s, key)) {
              throw new Error('This key is not in the registry');
            }
            if (openChangeFor(s, key)) throw new Error('A change for this key is already in progress');
            const id = `change-${newId()}`;
            setMock((st) => ({
              ...st,
              changes: [
                {
                  id,
                  kind,
                  profileId,
                  keyHash: key!,
                  signers: [adminKey],
                  // The relayer builds the transaction on its next pass; the preview skips that wait.
                  state: 'signing',
                  unsignedTx: 'demo',
                  validUntil: new Date(Date.now() + 25 * MINUTE).toISOString(),
                  witnesses: {},
                  txHash: null,
                  error: null,
                  requestedBy: admin.id,
                  createdAt: new Date().toISOString(),
                },
                ...st.changes,
              ],
            }));
            logMock(admin.id, `registry_${kind}`, profileId, { key_hash: key, change: id });
          },
          kind === 'add'
            ? 'Proposed. Sign it with your wallet once the relayer has built the transaction.'
            : 'Removal proposed. Sign it with your wallet once the relayer has built the transaction.',
        ),

      signChange: (change: RegistryChangeView) =>
        run(
          `sign-${change.id}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) {
              if (!change.unsignedTx) throw new Error('The relayer has not built this transaction yet.');
              const witness = await signPartially(await connectWallet(), change.unsignedTx);
              return rpc('admin_sign_registry_change', { p_id: change.id, p_witness: witness });
            }
            const key = proofOf(mockState_(), admin.id)?.provenKeyHash;
            if (!key || !change.signers.includes(key)) throw new Error('Your wallet is not a signer of this change');
            // Preview: the relayer sends it and the chain shows it at once.
            setMock((s) => ({
              ...s,
              changes: s.changes.map((c) =>
                c.id === change.id ? { ...c, witnesses: { ...c.witnesses, [key]: 'demo' }, state: 'done', txHash: 'demo' } : c,
              ),
              registry: s.registry && {
                ...s.registry,
                advisors:
                  change.kind === 'add'
                    ? [...s.registry.advisors, change.keyHash]
                    : s.registry.advisors.filter((k) => k !== change.keyHash),
                syncedAt: new Date().toISOString(),
              },
            }));
            logMock(admin.id, 'registry_sign', change.profileId, { change: change.id });
          },
          remoteEnabled ? 'Signed. The relayer sends it once every admin has signed.' : 'Signed. The registry is updated (preview).',
        ),

      cancelChange: (id: string) =>
        run(
          `cancel-${id}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) return rpc('admin_cancel_registry_change', { p_id: id });
            setMock((s) => ({ ...s, changes: s.changes.map((c) => (c.id === id ? { ...c, state: 'cancelled' } : c)) }));
            logMock(admin.id, 'registry_cancel', null, { change: id });
          },
          'Change cancelled.',
        ),

      request: (kind: RequestKind, campaignId: string, milestoneId: string | null) =>
        run(
          `${kind}-${campaignId}-${milestoneId ?? ''}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) return rpc('admin_request', { p_kind: kind, p_campaign: campaignId, p_milestone: milestoneId });
            const s = mockState_();
            if (s.requests.some((r) => r.kind === kind && r.campaignId === campaignId && r.milestoneId === milestoneId && ['queued', 'running'].includes(r.state))) {
              throw new Error('The same request is already waiting for the relayer');
            }
            const m = s.pipeline.find((p) => p.campaignId === campaignId && p.milestoneId === milestoneId);
            // Preview: the relayer answers at once.
            const result: Record<string, unknown> =
              kind === 'recheck_settlement'
                ? { settled: false, detail: `Preview data: the escrow still waits on milestone ${m?.number ?? 1}.` }
                : kind === 'refund_missed_deadline'
                  ? { txHash: 'demo', milestoneNumber: m?.number ?? 1 }
                  : { demo: true };
            const now = new Date().toISOString();
            setMock((st) => ({
              ...st,
              requests: [
                { id: `req-${newId()}`, kind, campaignId, milestoneId, state: 'done', result, requestedBy: admin.id, createdAt: now, finishedAt: now },
                ...st.requests,
              ],
            }));
            logMock(admin.id, kind, `${campaignId}${milestoneId ? `/${milestoneId}` : ''}`);
          },
          remoteEnabled ? 'Sent to the relayer. The result shows here after its next pass.' : 'Done (preview data).',
        ),

      finishSettlement: (campaignId: string, milestoneId: string, txHash: string) =>
        run(
          `finish-${campaignId}-${milestoneId}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) return rpc('admin_finish_settlement', { p_campaign: campaignId, p_milestone: milestoneId, p_cardano_tx: txHash });
            if (!recentRecheck(mockState_(), campaignId, milestoneId)?.settled) {
              throw new Error('Re-check the escrow first: it must show the milestone as settled');
            }
            logMock(admin.id, 'finish_settlement', `${campaignId}/${milestoneId}`, { cardano_tx: txHash });
          },
          'Settlement recorded.',
        ),

      reopenSettlement: (campaignId: string, milestoneId: string) =>
        run(
          `reopen-${campaignId}-${milestoneId}`,
          async () => {
            const admin = needMe();
            if (remoteEnabled) return rpc('admin_reopen_settlement', { p_campaign: campaignId, p_milestone: milestoneId });
            if (recentRecheck(mockState_(), campaignId, milestoneId)?.settled !== false) {
              throw new Error('Re-check the escrow first: it must show the milestone as not settled');
            }
            setMock((s) => ({
              ...s,
              pipeline: s.pipeline.map((m) =>
                m.campaignId === campaignId && m.milestoneId === milestoneId
                  ? { ...m, settlementState: null, settlementPassed: null, midnightTxId: null, settlementStartedAt: null }
                  : m,
              ),
            }));
            logMock(admin.id, 'reopen_settlement', `${campaignId}/${milestoneId}`);
          },
          'Reopened. The relayer settles it again on its next pass.',
        ),
    };
  }, [me, run, currentUser]);

  return {
    mode: remoteEnabled ? ('remote' as const) : ('mock' as const),
    data,
    now,
    loading: remoteEnabled && remote === null && !loadError,
    loadError,
    me,
    meKey,
    canAct: Boolean(me),
    notice,
    dismissNotice: () => setNotice(null),
    busy,
    ...actions,
  };
}

export type AdminConsole = ReturnType<typeof useAdminConsole>;
