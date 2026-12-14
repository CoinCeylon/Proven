// Real connections behind the relayer's interfaces.
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { AppData, EscrowChain, OpenMilestone, OpsData, OpsRequest, RegistryChange, VoteStatus, Votes } from './types.ts';

/** The Midnight vote service (contracts/midnight, `yarn serve`). */
export function voteServiceClient(baseUrl: string, adminToken?: string): Votes {
  const url = baseUrl.replace(/\/$/, '');
  async function call(method: string, path: string, admin = false): Promise<VoteStatus> {
    if (admin && !adminToken) throw new Error('VOTE_ADMIN_TOKEN is needed to open or close a vote');
    const res = await fetch(`${url}${path}`, {
      method,
      headers: admin && adminToken ? { 'x-admin-token': adminToken } : {},
    });
    const body = (await res.json().catch(() => ({}))) as VoteStatus & { error?: string };
    if (!res.ok) throw new Error(`vote service ${res.status}: ${body.error ?? 'no details'}`);
    return body;
  }
  const cid = (campaignId: string) => `/campaigns/${encodeURIComponent(campaignId)}`;
  return {
    result: (campaignId) => call('GET', `${cid(campaignId)}/result`),
    health: async () => {
      const res = await fetch(`${url}/health`).catch(() => null);
      return Boolean(res?.ok);
    },
    open: (campaignId, milestoneId) =>
      call('POST', `${cid(campaignId)}/milestones/${encodeURIComponent(milestoneId)}/open`, true),
    close: (campaignId) => call('POST', `${cid(campaignId)}/close`, true),
    deploy: async (campaignId) => {
      const body = (await call('POST', `${cid(campaignId)}/deploy`, true)) as unknown as { contractAddress: string };
      return body.contractAddress;
    },
  };
}

/**
 * Sends nothing: logs the transaction it would build and returns a recognisable fake hash.
 * It does not read the escrow, so a passed vote is always a release here.
 */
export function dryRunChain(log: (msg: string) => void = console.log): EscrowChain {
  return {
    name: 'dry-run',
    verifyProof: verifyWalletSignature,
    async prepare(req) {
      const kind = req.vote.passed ? 'release' : 'refund';
      return {
        kind,
        summary: `${kind} (dry run)`,
        async submit() {
          log(`[dry-run] would submit escrow ${kind === 'release' ? 'ReleaseTranche' : 'Refund'} { midnight_ref: ${req.vote.closeTxHash} } for ${req.campaignId} milestone ${req.milestoneNumber}`);
          const hash = createHash('sha256')
            .update(`${kind}:${req.campaignId}:${req.milestoneNumber}:${req.vote.closeTxHash}`)
            .digest('hex');
          return { txHash: `dryrun-${hash.slice(0, 56)}` };
        },
      };
    },
  };
}

export interface CardanoEnv {
  blockfrostKey: string;
  relayerMnemonic: string;
  relayerAccount?: number;
  advisorMnemonic?: string;
  advisorAccount?: number;
}

/**
 * The real escrow on Preprod, through the Mesh builders in contracts/cardano.
 * Loaded on demand so the dry run does not need them installed.
 */
/**
 * Checks a wallet signature (CIP-30 signData). Pure cryptography, so it works without a Cardano
 * connection. With `expectedAddress`, the signing key must also be that address's key.
 */
const verifyWalletSignature: NonNullable<EscrowChain['verifyProof']> = async (proof, expectedAddress) => {
  const { verifyWalletProof, keyHashFromAddress } = await import('../../../contracts/cardano/src/index.ts');
  const result = await verifyWalletProof(proof);
  if (!result.ok || !expectedAddress) return result;
  try {
    if (keyHashFromAddress(expectedAddress) !== result.keyHash) {
      return { ok: false, reason: 'The signing wallet is not the one saved on this admin profile.' };
    }
  } catch (e) {
    return { ok: false, reason: `The admin profile wallet is not usable: ${e instanceof Error ? e.message : e}` };
  }
  return result;
};

export async function cardanoChain(env: CardanoEnv): Promise<EscrowChain> {
  const { blockfrostChain } = await import('../../../contracts/cardano/src/index.ts');
  return { ...(await blockfrostChain(env)), verifyProof: verifyWalletSignature };
}

interface MilestoneRow {
  campaign_id: string;
  id: string;
  number: number;
  evidence_fingerprint: string | null;
  campaigns: { club_id: string } | null;
}

/** The app's Supabase project. Needs the service key: the settlement functions refuse the browser key. */
export function supabaseData(url: string, serviceKey: string): AppData {
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await db.rpc(fn, args);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data as T;
  };
  const columns = 'campaign_id, id, number, evidence_fingerprint, campaigns(club_id)';

  /** Officer wallets per club, to pay a release to the club's own wallet. */
  async function officerWallets(clubIds: string[]): Promise<Map<string, string[]>> {
    const wallets = new Map<string, string[]>();
    if (clubIds.length === 0) return wallets;
    const { data, error } = await db
      .from('profiles')
      .select('club_id, wallet_address')
      .eq('role', 'officer')
      .in('club_id', clubIds);
    if (error) throw new Error(`officer wallets: ${error.message}`);
    for (const row of data as { club_id: string; wallet_address: string | null }[]) {
      if (row.wallet_address) wallets.set(row.club_id, [...(wallets.get(row.club_id) ?? []), row.wallet_address]);
    }
    return wallets;
  }

  async function toMilestones(rows: MilestoneRow[]): Promise<OpenMilestone[]> {
    const clubIds = [...new Set(rows.flatMap((r) => (r.campaigns ? [r.campaigns.club_id] : [])))];
    const wallets = await officerWallets(clubIds);
    return rows.map((r) => ({
      campaignId: r.campaign_id,
      milestoneId: r.id,
      number: r.number,
      evidenceHash: r.evidence_fingerprint,
      clubAddresses: r.campaigns ? wallets.get(r.campaigns.club_id) ?? [] : [],
    }));
  }

  return {
    async openMilestones() {
      const { data, error } = await db
        .from('milestones')
        .select(columns)
        .eq('status', 'voting')
        .is('settlement_state', null);
      if (error) throw new Error(`open milestones: ${error.message}`);
      return toMilestones(data as unknown as MilestoneRow[]);
    },
    async milestone(campaignId, milestoneId) {
      const { data, error } = await db
        .from('milestones')
        .select(columns)
        .eq('campaign_id', campaignId)
        .eq('id', milestoneId)
        .maybeSingle();
      if (error) throw new Error(`milestone: ${error.message}`);
      return data ? (await toMilestones([data as unknown as MilestoneRow]))[0] : null;
    },
    beginSettlement: (m, released, midnightTxId) =>
      rpc<boolean>('begin_settlement', {
        p_campaign: m.campaignId,
        p_milestone: m.milestoneId,
        p_passed: released,
        p_midnight_tx: midnightTxId,
      }),
    finishSettlement: (m, cardanoTxHash) =>
      rpc<void>('finish_settlement', { p_campaign: m.campaignId, p_milestone: m.milestoneId, p_cardano_tx: cardanoTxHash }),
  };
}

interface ChangeRow {
  id: string;
  kind: 'add' | 'remove';
  key_hash: string;
  signers: string[];
  state: 'queued' | 'signing' | 'submitted';
  unsigned_tx: string | null;
  valid_until: string | null;
  witnesses: Record<string, string>;
  updated_at: string;
}

/** The admin console's tables in Supabase. Needs the service key. */
export function supabaseOps(url: string, serviceKey: string): OpsData {
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await db.rpc(fn, args);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data as T;
  };

  return {
    recordStatus: (status) => rpc('record_relayer_status', { p: status }),
    async uncheckedProofs() {
      const { data, error } = await db
        .from('wallet_proofs')
        .select('profile_id, challenge, address_hex, signature, cose_key')
        .eq('check_state', 'unchecked');
      if (error) throw new Error(`wallet proofs: ${error.message}`);
      return (data as { profile_id: string; challenge: string; address_hex: string; signature: string; cose_key: string }[]).map((r) => ({
        profileId: r.profile_id,
        challenge: r.challenge,
        addressHex: r.address_hex,
        signature: r.signature,
        key: r.cose_key,
      }));
    },
    recordProofCheck: (profileId, challenge, valid, note) =>
      rpc('record_wallet_check', { p_profile: profileId, p_challenge: challenge, p_valid: valid, p_note: note }),
    async pendingLogins() {
      const { data, error } = await db
        .from('admin_logins')
        .select('id, profile_id, token_hash, address_hex, signature, cose_key, profiles(wallet_address)')
        .eq('state', 'unchecked')
        .order('created_at')
        .limit(10);
      if (error) throw new Error(`admin sign-ins: ${error.message}`);
      type Row = { id: string; profile_id: string; token_hash: string; address_hex: string; signature: string; cose_key: string; profiles: { wallet_address: string } | null };
      return (data as unknown as Row[]).map((r) => ({
        id: r.id,
        profileId: r.profile_id,
        challenge: `Proven admin sign-in. Profile: ${r.profile_id}. Session: ${r.token_hash}`,
        addressHex: r.address_hex,
        signature: r.signature,
        key: r.cose_key,
        expectedAddress: r.profiles?.wallet_address ?? '',
      }));
    },
    recordLogin: (id, valid, note) => rpc('record_admin_login', { p_id: id, p_valid: valid, p_note: note }),
    recordRegistry: (view) => rpc('record_registry_state', { p: { ref: view.ref, ...view.datum } }),
    async openRegistryChanges() {
      const { data, error } = await db
        .from('registry_changes')
        .select('id, kind, key_hash, signers, state, unsigned_tx, valid_until, witnesses, updated_at')
        .in('state', ['queued', 'signing', 'submitted'])
        .order('created_at');
      if (error) throw new Error(`registry changes: ${error.message}`);
      return (data as ChangeRow[]).map(
        (r): RegistryChange => ({
          id: r.id,
          kind: r.kind,
          keyHash: r.key_hash,
          signers: r.signers,
          state: r.state,
          unsignedTx: r.unsigned_tx,
          validUntil: r.valid_until ? Date.parse(r.valid_until) : null,
          witnesses: r.witnesses ?? {},
          updatedAt: Date.parse(r.updated_at),
        }),
      );
    },
    setChangeTx: (id, unsignedTx, validUntil) =>
      rpc('set_registry_change_tx', { p_id: id, p_unsigned_tx: unsignedTx, p_valid_until: new Date(validUntil).toISOString() }),
    finishChange: (id, state, txHash, error) =>
      rpc('finish_registry_change', { p_id: id, p_state: state, p_tx_hash: txHash, p_error: error }),
    async claimRequest() {
      const rows = await rpc<{ id: string; kind: OpsRequest['kind']; campaign_id: string; milestone_id: string | null }[]>(
        'claim_ops_request',
        {},
      );
      const row = rows?.[0];
      return row ? { id: row.id, kind: row.kind, campaignId: row.campaign_id, milestoneId: row.milestone_id } : null;
    },
    finishRequest: (id, ok, result) => rpc('finish_ops_request', { p_id: id, p_ok: ok, p_result: result }),
    recordDeadlineRefund: (campaignId, milestoneNumber, cardanoTxHash) =>
      rpc('record_deadline_refund', { p_campaign: campaignId, p_number: milestoneNumber, p_cardano_tx: cardanoTxHash }),
    async campaignsWithoutVoteContract() {
      const { data, error } = await db
        .from('campaigns')
        .select('id')
        .not('escrow_tx_hash', 'is', null)
        .is('vote_contract', null);
      if (error) throw new Error(`campaigns: ${error.message}`);
      return (data ?? []).map((r: { id: string }) => r.id);
    },
    recordVoteContract: (campaignId, address) =>
      rpc('record_vote_contract', { p_campaign: campaignId, p_address: address }),
    async checkingBackings() {
      const { data, error } = await db
        .from('backings')
        .select('tx_hash, campaign_id, created_at, profiles(wallet_address)')
        .eq('chain_state', 'checking')
        .order('created_at')
        .limit(20);
      if (error) throw new Error(`backings: ${error.message}`);
      type Row = { tx_hash: string; campaign_id: string; created_at: string; profiles: { wallet_address: string | null } | null };
      return (data as unknown as Row[]).map((r) => ({
        txHash: r.tx_hash,
        campaignId: r.campaign_id,
        walletAddress: r.profiles?.wallet_address ?? null,
        createdAt: Date.parse(r.created_at),
      }));
    },
    recordBackingCheck: (txHash, ok, note) => rpc('record_backing_check', { p_tx_hash: txHash, p_ok: ok, p_note: note }),
  };
}
