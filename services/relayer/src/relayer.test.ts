import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { settle, tick } from './relayer.ts';
import type { AppData, EscrowChain, OpenMilestone, VoteStatus, Votes } from './types.ts';

const HASH = 'a'.repeat(64);
const m1: OpenMilestone = { campaignId: 'compsoc', milestoneId: 'compsoc-m1', number: 1, evidenceHash: 'ev' };

function vote(over: Partial<VoteStatus> = {}): VoteStatus {
  return {
    campaignId: 'compsoc',
    milestoneId: 'compsoc-m1',
    yesVotes: 2,
    noVotes: 1,
    passed: true,
    state: 'closed',
    backerCount: 3,
    closeTxHash: HASH,
    ...over,
  };
}

interface FakeOptions {
  /** Sending the Cardano tx fails. */
  submitFails?: boolean;
  /** Building the Cardano tx fails (e.g. funding still open). */
  prepareFails?: boolean;
  /** The escrow refunds whatever the vote says (e.g. the milestone deadline passed). */
  alwaysRefund?: boolean;
}

function fakes(status: VoteStatus, opts: FakeOptions = {}) {
  const calls: string[] = [];
  const claimed = new Set<string>();
  const votes: Votes = {
    result: async () => status,
    open: async () => status,
    close: async () => status,
  };
  const chain: EscrowChain = {
    name: 'fake',
    prepare: async (req) => {
      calls.push(`prepare ${req.campaignId} #${req.milestoneNumber} evidence=${req.evidenceHash}`);
      if (opts.prepareFails) throw new Error('Funding is still open');
      const kind = req.vote.passed && !opts.alwaysRefund ? 'release' : 'refund';
      return {
        kind,
        summary: kind,
        submit: async () => {
          calls.push(`${kind} ${req.campaignId} ${req.vote.closeTxHash}`);
          if (opts.submitFails) throw new Error('Cardano node unreachable');
          return { txHash: `cardano-${kind}` };
        },
      };
    },
  };
  const data: AppData = {
    openMilestones: async () => [m1],
    milestone: async () => m1,
    beginSettlement: async (m, released, tx) => {
      const key = `${m.campaignId}/${m.milestoneId}`;
      if (claimed.has(key)) return false;
      claimed.add(key);
      calls.push(`begin ${key} released=${released} ${tx}`);
      return true;
    },
    finishSettlement: async (m, tx) => {
      calls.push(`finish ${m.campaignId}/${m.milestoneId} ${tx}`);
    },
  };
  return { deps: { votes, chain, data }, calls };
}

describe('relayer', () => {
  it('builds first, then claims, then releases the tranche when the vote passed', async () => {
    const { deps, calls } = fakes(vote());
    const out = await settle(deps, m1);
    assert.deepEqual(out, { kind: 'released', midnightTxId: HASH, cardanoTxHash: 'cardano-release' });
    assert.deepEqual(calls, [
      'prepare compsoc #1 evidence=ev',
      `begin compsoc/compsoc-m1 released=true ${HASH}`,
      `release compsoc ${HASH}`,
      'finish compsoc/compsoc-m1 cardano-release',
    ]);
  });

  it('refunds when the vote failed', async () => {
    const { deps, calls } = fakes(vote({ passed: false, yesVotes: 1, noVotes: 2 }));
    const out = await settle(deps, m1);
    assert.equal(out.kind, 'refunded');
    assert.ok(calls.includes(`begin compsoc/compsoc-m1 released=false ${HASH}`));
  });

  it('records what the escrow does when it refunds a passed vote', async () => {
    const { deps, calls } = fakes(vote(), { alwaysRefund: true });
    assert.equal((await settle(deps, m1)).kind, 'refunded');
    assert.ok(calls.includes(`begin compsoc/compsoc-m1 released=false ${HASH}`));
  });

  it('claims nothing when the Cardano transaction cannot be built', async () => {
    const { deps, calls } = fakes(vote(), { prepareFails: true });
    await assert.rejects(settle(deps, m1), /Funding is still open/);
    assert.ok(!calls.some((c) => c.startsWith('begin')));
  });

  it('waits while the vote is still open', async () => {
    const { deps, calls } = fakes(vote({ state: 'open', closeTxHash: null }));
    assert.deepEqual(await settle(deps, m1), { kind: 'skipped', reason: 'vote is open' });
    assert.deepEqual(calls, []);
  });

  it('ignores a closed vote that belongs to a different milestone', async () => {
    const { deps, calls } = fakes(vote({ milestoneId: 'compsoc-m2' }));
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

  it('leaves the milestone claimed (pending) when sending fails, so it is not retried blindly', async () => {
    const { deps, calls } = fakes(vote(), { submitFails: true });
    await assert.rejects(settle(deps, m1), /Cardano node unreachable/);
    assert.equal((await settle(deps, m1)).kind, 'skipped');
    assert.ok(!calls.some((c) => c.startsWith('finish')));
  });

  it('tick reports each milestone and keeps going after an error', async () => {
    const { deps } = fakes(vote(), { submitFails: true });
    const logs: string[] = [];
    const results = await tick({ ...deps, log: (s) => logs.push(s) });
    assert.ok(results.get('compsoc/compsoc-m1') instanceof Error);
    assert.match(logs.join('\n'), /Cardano node unreachable/);
  });
});
