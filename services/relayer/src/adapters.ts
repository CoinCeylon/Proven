// Real connections behind the relayer's interfaces.
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { AppData, EscrowChain, OpenMilestone, RefundRequest, ReleaseRequest, VoteStatus, Votes } from './types.ts';

/** The Midnight vote service (contracts/midnight, `yarn serve`). */
export function voteServiceClient(baseUrl: string, adminToken?: string): Votes {
  const url = baseUrl.replace(/\/$/, '');
  async function call(method: string, path: string, admin = false): Promise<VoteStatus> {
    const res = await fetch(`${url}${path}`, {
      method,
      headers: admin && adminToken ? { 'x-admin-token': adminToken } : {},
    });
    const body = (await res.json().catch(() => ({}))) as VoteStatus & { error?: string };
    if (!res.ok) throw new Error(`vote service ${res.status}: ${body.error ?? 'no details'}`);
    return body;
  }
  return {
    result: (cid) => call('GET', `/campaigns/${encodeURIComponent(cid)}/result`),
    close: (cid) => {
      if (!adminToken) throw new Error('VOTE_ADMIN_TOKEN is needed to close a vote');
      return call('POST', `/campaigns/${encodeURIComponent(cid)}/close`, true);
    },
  };
}

/**
 * Stand-in for the Cardano escrow until Anjana's Mesh builders (C3) are plugged in.
 * Sends nothing; logs the transaction it would build and returns a recognisable fake hash.
 */
export function dryRunChain(log: (msg: string) => void = console.log): EscrowChain {
  const fakeHash = (kind: string, req: ReleaseRequest | RefundRequest) =>
    `dryrun-${createHash('sha256').update(`${kind}:${req.campaignId}:${req.milestoneId}:${req.midnightTxId}`).digest('hex').slice(0, 56)}`;
  return {
    name: 'dry-run',
    async releaseTranche(req) {
      log(`[dry-run] would submit escrow ReleaseTranche { midnight_tx_id: ${req.midnightTxId} } for ${req.campaignId}`);
      return { txHash: fakeHash('release', req) };
    },
    async refund(req) {
      log(`[dry-run] would submit escrow Refund for ${req.campaignId}`);
      return { txHash: fakeHash('refund', req) };
    },
  };
}

interface MilestoneRow {
  campaign_id: string;
  id: string;
  number: number;
}

/** The app's Supabase project. Needs the service key: the settlement functions refuse the browser key. */
export function supabaseData(url: string, serviceKey: string): AppData {
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await db.rpc(fn, args);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data as T;
  };
  return {
    async openMilestones(): Promise<OpenMilestone[]> {
      const { data, error } = await db
        .from('milestones')
        .select('campaign_id, id, number')
        .eq('status', 'voting')
        .is('settlement_state', null);
      if (error) throw new Error(`open milestones: ${error.message}`);
      return (data as MilestoneRow[]).map((r) => ({ campaignId: r.campaign_id, milestoneId: r.id, number: r.number }));
    },
    beginSettlement: (m, passed, midnightTxId) =>
      rpc<boolean>('begin_settlement', {
        p_campaign: m.campaignId,
        p_milestone: m.milestoneId,
        p_passed: passed,
        p_midnight_tx: midnightTxId,
      }),
    finishSettlement: (m, cardanoTxHash) =>
      rpc<void>('finish_settlement', { p_campaign: m.campaignId, p_milestone: m.milestoneId, p_cardano_tx: cardanoTxHash }),
  };
}
