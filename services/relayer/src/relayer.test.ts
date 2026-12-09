import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { settle, tick } from './relayer.ts';
import type { AppData, EscrowChain, OpenMilestone, VoteStatus, Votes } from './types.ts';

const HASH = 'a'.repeat(64);
const m1: OpenMilestone = { campaignId: 'compsoc', milestoneId: 'm1', number: 1 };

function vote(over: Partial<VoteStatus> = {}): VoteStatus {
  return {
    campaignId: 'compsoc',
    milestoneId: 'm1',
    yesVotes: 2,
    noVotes: 1,
    passed: true,
    state: 'closed',
    backerCount: 3,
    closeTxHash: HASH,
    ...over,
  };
}

function fakes(status: VoteStatus, opts: { chainFails?: boolean } = {}) {
  const calls: string[] = [];
  const claimed = new Set<string>();
  const votes: Votes = {
    result: async () => status,
    close: async () => status,
  };
  const chain: EscrowChain = {
    name: 'fake',
    releaseTranche: async (r) => {
      calls.push(`release ${r.campaignId}/${r.milestoneId} ${r.midnightTxId}`);
      if (opts.chainFails) throw new Error('Cardano node unreachable');
      return { txHash: 'cardano-release' };
    },
    refund: async (r) => {
      calls.push(`refund ${r.campaignId}/${r.milestoneId}`);
      return { txHash: 'cardano-refund' };
    },
  };
  const data: AppData = {
    openMilestones: async () => [m1],
    beginSettlement: async (m, passed, tx) => {
      const key = `${m.campaignId}/${m.milestoneId}`;
      if (claimed.has(key)) return false;
      claimed.add(key);
      calls.push(`begin ${key} passed=${passed} ${tx}`);
      return true;
    },
    finishSettlement: async (m, tx) => {
      calls.push(`finish ${m.campaignId}/${m.milestoneId} ${tx}`);
    },
  };
  return { deps: { votes, chain, data }, calls };
}

describe('relayer', () => {
  it('releases the tranche when the vote passed, carrying the Midnight tx hash', async () => {
    const { deps, calls } = fakes(vote());
    const out = await settle(deps, m1);
    assert.deepEqual(out, { kind: 'released', midnightTxId: HASH, cardanoTxHash: 'cardano-release' });
    assert.deepEqual(calls, [`begin compsoc/m1 passed=true ${HASH}`, `release compsoc/m1 ${HASH}`, 'finish compsoc/m1 cardano-release']);
  });

  it('refunds when the vote failed', async () => {
    const { deps, calls } = fakes(vote({ passed: false, yesVotes: 1, noVotes: 2 }));
    const out = await settle(deps, m1);
    assert.equal(out.kind, 'refunded');
    assert.deepEqual(calls, [`begin compsoc/m1 passed=false ${HASH}`, 'refund compsoc/m1', 'finish compsoc/m1 cardano-refund']);
  });

  it('waits while the vote is still open', async () => {
    const { deps, calls } = fakes(vote({ state: 'open', closeTxHash: null }));
    assert.deepEqual(await settle(deps, m1), { kind: 'skipped', reason: 'vote is open' });
    assert.deepEqual(calls, []);
  });

  it('ignores a closed vote that belongs to a different milestone', async () => {
    const { deps, calls } = fakes(vote({ milestoneId: 'm2' }));
    const out = await settle(deps, m1);
    assert.equal(out.kind, 'skipped');
    assert.deepEqual(calls, []);
  });

  it('does not settle without the Midnight close transaction', async () => {
    const { deps, calls } = fakes(vote({ closeTxHash: null }));
    assert.equal((await settle(deps, m1)).kind, 'skipped');
    assert.deepEqual(calls, []);
  });

  it('never pays twice: a second run finds the milestone already claimed', async () => {
    const { deps, calls } = fakes(vote());
    await settle(deps, m1);
    const again = await settle(deps, m1);
    assert.deepEqual(again, { kind: 'skipped', reason: 'already settled or being settled' });
    assert.equal(calls.filter((c) => c.startsWith('release')).length, 1);
  });

  it('leaves the milestone claimed (pending) when Cardano fails, so it is not retried blindly', async () => {
    const { deps, calls } = fakes(vote(), { chainFails: true });
    await assert.rejects(settle(deps, m1), /Cardano node unreachable/);
    assert.equal((await settle(deps, m1)).kind, 'skipped');
    assert.ok(!calls.some((c) => c.startsWith('finish')));
  });

  it('tick reports each milestone and keeps going after an error', async () => {
    const { deps } = fakes(vote(), { chainFails: true });
    const logs: string[] = [];
    const results = await tick({ ...deps, log: (s) => logs.push(s) });
    assert.ok(results.get('compsoc/m1') instanceof Error);
    assert.match(logs.join('\n'), /Cardano node unreachable/);
  });
});
