// Real connections behind the relayer's interfaces.
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { AppData, EscrowChain, OpenMilestone, VoteStatus, Votes } from './types.ts';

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
    open: (campaignId, milestoneId) =>
      call('POST', `${cid(campaignId)}/milestones/${encodeURIComponent(milestoneId)}/open`, true),
    close: (campaignId) => call('POST', `${cid(campaignId)}/close`, true),
  };
}

/**
 * Sends nothing: logs the transaction it would build and returns a recognisable fake hash.
 * It does not read the escrow, so a passed vote is always a release here.
 */
export function dryRunChain(log: (msg: string) => void = console.log): EscrowChain {
  return {
    name: 'dry-run',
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
export async function cardanoChain(env: CardanoEnv): Promise<EscrowChain> {
  const { blockfrostChain } = await import('../../../contracts/cardano/src/index.ts');
  return blockfrostChain(env);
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
