import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The module reads VITE_VOTE_SERVICE_URL at import time, so import it fresh per test.
async function load(url: string | undefined) {
  vi.resetModules();
  vi.stubEnv('VITE_VOTE_SERVICE_URL', url ?? '');
  return import('@/lib/midnightVote');
}

const status = {
  campaignId: 'c1',
  milestoneId: 'm1',
  yesVotes: 2,
  noVotes: 1,
  passed: false,
  proofRef: 'abc',
  state: 'open',
  backerCount: 4,
  contractAddress: 'abc',
};

describe('midnightVote client', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is off without a service URL', async () => {
    const m = await load(undefined);
    expect(m.liveVotingEnabled).toBe(false);
    await expect(m.fetchLiveResult('c1')).rejects.toThrow(/not configured/);
  });

  it('keeps one 32-byte key per campaign in this browser', async () => {
    const m = await load('http://laptop:8787');
    const k = m.backerKey('c1');
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(m.backerKey('c1')).toBe(k);
    expect(m.backerKey('c2')).not.toBe(k);
    expect(m.hasBackerKey('c1')).toBe(true);
  });

  it('sends the vote with this browser key and returns the tally', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(status), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const m = await load('http://laptop:8787/');
    const res = await m.castLiveVote('c1', 'm1', 'approve');

    expect(res.yesVotes).toBe(2);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://laptop:8787/campaigns/c1/milestones/m1/vote');
    expect(JSON.parse(init.body)).toEqual({ secretKey: m.backerKey('c1'), choice: 'approve' });
  });

  it('shows the service error message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'You have already voted on this milestone.' }), { status: 409 }),
      ),
    );
    const m = await load('http://laptop:8787');
    await expect(m.castLiveVote('c1', 'm1', 'reject')).rejects.toThrow('You have already voted on this milestone.');
  });

  it('explains when the laptop cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const m = await load('http://laptop:8787');
    await expect(m.registerAsBacker('c1')).rejects.toThrow(/Could not reach the Midnight vote service/);
  });

  it('turns the tally into bar percentages', async () => {
    const m = await load('http://laptop:8787');
    expect(m.tallyPercents({ yesVotes: 2, noVotes: 1, backerCount: 4 })).toEqual({
      approvePercent: 50,
      rejectPercent: 25,
      notVotedPercent: 25,
    });
    expect(m.tallyPercents({ yesVotes: 0, noVotes: 0, backerCount: 0 })).toEqual({
      approvePercent: 0,
      rejectPercent: 0,
      notVotedPercent: 100,
    });
  });
});
