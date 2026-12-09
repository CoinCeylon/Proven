// Live Midnight voting through the Proven vote service (contracts/midnight, `yarn serve`).
// Set VITE_VOTE_SERVICE_URL to turn it on; without it the app keeps its mock voting.
//
// Each backer gets a random 32-byte key per campaign, kept only in this browser.
// The vote service needs it once per vote to build the zero-knowledge proof.
import type { VoteChoice } from '@/data/types';

const SERVICE_URL = (import.meta.env.VITE_VOTE_SERVICE_URL as string | undefined)?.replace(/\/$/, '');

export const liveVotingEnabled = Boolean(SERVICE_URL);

/** What the service returns: the agreed VoteResult plus the live tally. */
export interface LiveVoteStatus {
  campaignId: string;
  milestoneId: string;
  yesVotes: number;
  noVotes: number;
  passed: boolean;
  proofRef: string;
  state: 'setup' | 'open' | 'closed';
  backerCount: number;
  contractAddress: string;
}

const keyName = (campaignId: string) => `proven.backerKey.${campaignId}`;

function readKey(campaignId: string): string | null {
  try {
    return window.localStorage.getItem(keyName(campaignId));
  } catch {
    return null;
  }
}

function newKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The backer key for this campaign, created on first use. */
export function backerKey(campaignId: string): string {
  const existing = readKey(campaignId);
  if (existing) return existing;
  const key = newKey();
  try {
    window.localStorage.setItem(keyName(campaignId), key);
  } catch {
    // Private mode: the key lives for this page only, so this browser can vote once per load.
  }
  return key;
}

export function hasBackerKey(campaignId: string): boolean {
  return readKey(campaignId) !== null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!SERVICE_URL) throw new Error('Live voting is not configured');
  let res: Response;
  try {
    res = await fetch(`${SERVICE_URL}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new Error('Could not reach the Midnight vote service. Is the laptop on the same Wi-Fi?');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? `The vote service answered ${res.status}`);
  return data as T;
}

/** Adds this browser's commitment to the campaign's backer tree (after backing). */
export function registerAsBacker(campaignId: string) {
  return request<LiveVoteStatus>(`/campaigns/${encodeURIComponent(campaignId)}/backers`, {
    method: 'POST',
    body: JSON.stringify({ secretKey: backerKey(campaignId) }),
  });
}

/** Casts a private vote. Takes about 20–30 s: the proof is made on the laptop. */
export function castLiveVote(campaignId: string, milestoneId: string, choice: VoteChoice) {
  return request<LiveVoteStatus>(
    `/campaigns/${encodeURIComponent(campaignId)}/milestones/${encodeURIComponent(milestoneId)}/vote`,
    { method: 'POST', body: JSON.stringify({ secretKey: backerKey(campaignId), choice }) },
  );
}

export function fetchLiveResult(campaignId: string) {
  return request<LiveVoteStatus>(`/campaigns/${encodeURIComponent(campaignId)}/result`);
}

/** Percentages for the Live result bar, from the real tally. */
export function tallyPercents(s: Pick<LiveVoteStatus, 'yesVotes' | 'noVotes' | 'backerCount'>) {
  const total = Math.max(s.backerCount, s.yesVotes + s.noVotes, 1);
  const approvePercent = Math.round((s.yesVotes / total) * 100);
  const rejectPercent = Math.round((s.noVotes / total) * 100);
  return { approvePercent, rejectPercent, notVotedPercent: Math.max(0, 100 - approvePercent - rejectPercent) };
}
