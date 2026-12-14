import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { opsTick, type OpsDeps } from './ops.ts';
import type { AppData, EscrowChain, OpsData, OpsRequest, RegistryChange, RelayerStatus, VoteStatus, Votes } from './types.ts';

const ADMIN = 'a'.repeat(56);
const ADVISOR = 'e'.repeat(56);
const NOW = 1_800_000_000_000;

const closedVote: VoteStatus = {
  campaignId: 'compsoc',
  milestoneId: 'compsoc-m1',
  yesVotes: 2,
  noVotes: 0,
  passed: true,
  state: 'closed',
  backerCount: 2,
  closeTxHash: 'c'.repeat(64),
};

function change(over: Partial<RegistryChange> = {}): RegistryChange {
  return {
    id: 'ch1',
    kind: 'add',
    keyHash: ADVISOR,
    signers: [ADMIN],
    state: 'queued',
    unsignedTx: null,
    validUntil: null,
    witnesses: {},
    updatedAt: NOW,
    ...over,
  };
}

function setup(opts: { changes?: RegistryChange[]; requests?: OpsRequest[]; chain?: Partial<EscrowChain>; advisors?: string[] } = {}) {
  const calls: string[] = [];
  const statuses: RelayerStatus[] = [];
  const requests = [...(opts.requests ?? [])];
  const finished: Record<string, { ok: boolean; result: Record<string, unknown> }> = {};

  const chain: EscrowChain = {
    name: 'fake-cardano',
    prepare: async () => {
      calls.push('prepare');
      return { kind: 'release', summary: 'release', submit: async () => ({ txHash: 'f'.repeat(64) }) };
    },
    health: async () => ({ address: 'addr_test1relayer', lovelace: 42_000_000n, collateral: true }),
    dueForRefund: async () => [{ campaignId: 'late', milestoneNumber: 2, lovelace: 9_000_000n, backerCount: 3 }],
    registry: async () => ({
      ref: 'd'.repeat(64) + '#0',
      datum: { admins: [ADMIN], threshold: 1, relayer: '3'.repeat(56), advisors: opts.advisors ?? [] },
    }),
    prepareRegistryChange: async (c) => {
      calls.push(`build ${c.kind} ${c.keyHash.slice(0, 4)} for ${c.signers.length}`);
      return { unsignedTx: 'unsigned', validUntil: NOW + 25 * 60_000 };
    },
    submitWithWitnesses: async (tx, witnesses) => {
      calls.push(`send ${tx} with ${witnesses.join(',')}`);
      return { txHash: 'b'.repeat(64) };
    },
    verifyProof: async (proof) => (proof.signature === 'good' ? { ok: true, keyHash: ADVISOR } : { ok: false, reason: 'bad signature' }),
    recheck: async (campaignId, n) => ({ settled: false, detail: `${campaignId} still waits on ${n}` }),
    refundMissedDeadline: async () => ({ txHash: '9'.repeat(64), milestoneNumber: 2 }),
    openVoteProblem: async () => null,
    ...opts.chain,
  };
  const votes: Votes = {
    result: async () => closedVote,
    open: async () => {
      calls.push('vote open');
      return { ...closedVote, state: 'open' };
    },
    close: async () => {
      calls.push('vote close');
      return closedVote;
    },
    health: async () => true,
  };
  const data: AppData = {
    openMilestones: async () => [],
    milestone: async (campaignId, milestoneId) => ({ campaignId, milestoneId, number: 1 }),
    beginSettlement: async () => true,
    finishSettlement: async () => {
      calls.push('finish settlement');
    },
  };
  const ops: OpsData = {
    recordStatus: async (s) => void statuses.push(s),
    uncheckedProofs: async () => [
      { profileId: 'user-eve', challenge: 'c1', addressHex: '60' + ADVISOR, signature: 'good', key: 'k' },
      { profileId: 'user-mal', challenge: 'c2', addressHex: '60' + ADVISOR, signature: 'forged', key: 'k' },
    ],
    recordProofCheck: async (profile, _challenge, valid, note) => void calls.push(`proof ${profile} ${valid ? 'valid' : `invalid: ${note}`}`),
    pendingLogins: async () => [
      { id: 'l1', profileId: 'user-admin', challenge: 'c', addressHex: '60' + ADVISOR, signature: 'good', key: 'k', expectedAddress: 'addr_test1admin' },
      { id: 'l2', profileId: 'user-admin', challenge: 'c', addressHex: '60' + ADVISOR, signature: 'forged', key: 'k', expectedAddress: 'addr_test1admin' },
    ],
    recordLogin: async (id, valid, note) => void calls.push(`login ${id} ${valid ? 'valid' : `invalid: ${note}`}`),
    recordRegistry: async (view) => void calls.push(`mirror ${view.datum.advisors.length} advisor(s)`),
    openRegistryChanges: async () => opts.changes ?? [],
    setChangeTx: async (id) => void calls.push(`signing ${id}`),
    finishChange: async (id, state, _tx, error) => void calls.push(`change ${id} ${state}${error ? `: ${error}` : ''}`),
    claimRequest: async () => {
      const next = requests.shift();
      if (next) calls.push(`claim ${next.kind}`);
      return next ?? null;
    },
    finishRequest: async (id, ok, result) => void (finished[id] = { ok, result }),
    recordDeadlineRefund: async (c, n, tx) => void calls.push(`deadline refund ${c} #${n} ${tx.slice(0, 4)}`),
  };
  const deps: OpsDeps = { votes, chain, data, ops, now: () => NOW };
  return { deps, calls, statuses, finished };
}

describe('opsTick', () => {
  it('records a heartbeat with the wallet, the vote service and deadlines due', async () => {
    const { deps, statuses } = setup();
    assert.deepEqual(await opsTick(deps), []);
    assert.deepEqual(statuses[0], {
      chain: 'fake-cardano',
      address: 'addr_test1relayer',
      lovelace: 42_000_000,
      collateral: true,
      voteServiceOk: true,
      dueForRefund: [{ campaignId: 'late', milestoneNumber: 2, lovelace: 9_000_000, backerCount: 3 }],
      lastError: null,
    });
  });

  it('checks wallet proofs and mirrors the registry', async () => {
    const { deps, calls } = setup({ advisors: [ADVISOR] });
    await opsTick(deps);
    assert.ok(calls.includes('proof user-eve valid'));
    assert.ok(calls.includes('proof user-mal invalid: bad signature'));
    assert.ok(calls.includes('mirror 1 advisor(s)'));
  });

  it('deploys a vote contract only for a campaign whose escrow is on chain', async () => {
    const { deps, calls } = setup({ chain: { hasEscrow: async (id) => id === 'on-chain' } });
    deps.votes.deploy = async (id) => {
      calls.push(`deploy ${id}`);
      return `contract-${id}`;
    };
    deps.ops.campaignsWithoutVoteContract = async () => ['on-chain', 'still-pending'];
    deps.ops.recordVoteContract = async (id, address) => void calls.push(`record ${id} ${address}`);
    assert.deepEqual(await opsTick(deps), []);
    assert.deepEqual(
      calls.filter((c) => c.startsWith('deploy') || c.startsWith('record')),
      ['deploy on-chain', 'record on-chain contract-on-chain'],
    );
  });

  it('confirms a paid backing, reverses a bad one, waits for a new one and gives up on an old one', async () => {
    const { deps, calls } = setup({
      chain: {
        checkContribution: async (tx) =>
          tx.startsWith('1') ? { ok: true, lovelace: 10_000_000n } : tx.startsWith('2') ? { ok: false, reason: 'wrong escrow' } : null,
      },
    });
    deps.ops.checkingBackings = async () => [
      { txHash: '1'.repeat(64), campaignId: 'c', walletAddress: 'addr_test1a', createdAt: NOW },
      { txHash: '2'.repeat(64), campaignId: 'c', walletAddress: 'addr_test1b', createdAt: NOW },
      { txHash: '3'.repeat(64), campaignId: 'c', walletAddress: 'addr_test1c', createdAt: NOW - 60_000 },
      { txHash: '4'.repeat(64), campaignId: 'c', walletAddress: 'addr_test1d', createdAt: NOW - 60 * 60_000 },
    ];
    deps.ops.recordBackingCheck = async (tx, ok, note) => void calls.push(`payment ${tx[0]} ${ok ? 'ok' : 'reversed'}: ${note}`);
    assert.deepEqual(await opsTick(deps), []);
    assert.deepEqual(
      calls.filter((c) => c.startsWith('payment')),
      ['payment 1 ok: 10 tADA in the escrow', 'payment 2 reversed: wrong escrow', 'payment 4 reversed: The transaction never reached Cardano Preprod.'],
    );
  });

  it('builds a queued registry change for the admins to sign', async () => {
    const { deps, calls } = setup({ changes: [change()] });
    await opsTick(deps);
    assert.ok(calls.includes('build add eeee for 1'));
    assert.ok(calls.includes('signing ch1'));
  });

  it('waits until every signer has signed, then sends with their witnesses in order', async () => {
    const two = [ADMIN, 'b'.repeat(56)];
    const waiting = setup({ changes: [change({ state: 'signing', signers: two, unsignedTx: 'tx', validUntil: NOW + 1, witnesses: { [ADMIN]: 'w1' } })] });
    await opsTick(waiting.deps);
    assert.ok(!waiting.calls.some((c) => c.startsWith('send')));

    const ready = setup({
      changes: [change({ state: 'signing', signers: two, unsignedTx: 'tx', validUntil: NOW + 1, witnesses: { [two[1]]: 'w2', [ADMIN]: 'w1' } })],
    });
    await opsTick(ready.deps);
    assert.ok(ready.calls.includes('send tx with w1,w2'));
    assert.ok(ready.calls.includes('change ch1 submitted'));
  });

  it('fails a change that expired before it was signed', async () => {
    const { deps, calls } = setup({ changes: [change({ state: 'signing', unsignedTx: 'tx', validUntil: NOW - 1 })] });
    await opsTick(deps);
    assert.ok(calls.some((c) => c.startsWith('change ch1 failed: It expired')));
  });

  it('marks a sent change done once the chain shows it, and fails one the chain never shows', async () => {
    const shown = setup({ advisors: [ADVISOR], changes: [change({ state: 'submitted' })] });
    await opsTick(shown.deps);
    assert.ok(shown.calls.includes('change ch1 done'));

    const lost = setup({ changes: [change({ state: 'submitted', updatedAt: NOW - 21 * 60_000 })] });
    await opsTick(lost.deps);
    assert.ok(lost.calls.some((c) => c.startsWith('change ch1 failed: The transaction did not reach')));
  });

  it('runs requests: re-check, deadline refund, open and close a vote', async () => {
    const { deps, calls, finished } = setup({
      requests: [
        { id: 'r1', kind: 'recheck_settlement', campaignId: 'compsoc', milestoneId: 'compsoc-m1' },
        { id: 'r2', kind: 'refund_missed_deadline', campaignId: 'late', milestoneId: null },
        { id: 'r3', kind: 'open_vote', campaignId: 'compsoc', milestoneId: 'compsoc-m1' },
        { id: 'r4', kind: 'close_vote', campaignId: 'compsoc', milestoneId: 'compsoc-m1' },
      ],
    });
    await opsTick(deps);
    assert.deepEqual(finished.r1, { ok: true, result: { settled: false, detail: 'compsoc still waits on 1' } });
    assert.deepEqual(finished.r2, { ok: true, result: { txHash: '9'.repeat(64), milestoneNumber: 2 } });
    assert.ok(calls.includes(`deadline refund late #2 9999`));
    assert.deepEqual(finished.r3, { ok: true, result: { backerCount: 2 } });
    assert.equal(finished.r4.ok, true);
    assert.ok(calls.includes('vote close') && calls.includes('finish settlement'));
  });

  it('fails a request the escrow refuses, and keeps going', async () => {
    const { deps, finished } = setup({
      chain: { openVoteProblem: async () => 'Funding is still open' },
      requests: [
        { id: 'r1', kind: 'open_vote', campaignId: 'compsoc', milestoneId: 'compsoc-m1' },
        { id: 'r2', kind: 'recheck_settlement', campaignId: 'compsoc', milestoneId: 'compsoc-m1' },
      ],
    });
    await opsTick(deps);
    assert.deepEqual(finished.r1, { ok: false, result: { error: 'Not opening the vote: Funding is still open' } });
    assert.equal(finished.r2.ok, true);
  });

  it('in a dry run, skips chain steps and fails chain requests with a clear reason', async () => {
    const { deps, statuses, finished, calls } = setup({
      chain: {
        health: undefined,
        dueForRefund: undefined,
        registry: undefined,
        prepareRegistryChange: undefined,
        submitWithWitnesses: undefined,
        verifyProof: undefined,
        recheck: undefined,
        refundMissedDeadline: undefined,
      },
      changes: [change()],
      requests: [{ id: 'r1', kind: 'recheck_settlement', campaignId: 'compsoc', milestoneId: 'compsoc-m1' }],
    });
    await opsTick(deps);
    assert.equal(statuses[0].address, undefined);
    assert.match(String(finished.r1.result.error), /dry-run/);
    assert.ok(calls.some((c) => c.startsWith('change ch1 failed: The relayer runs without Cardano')));
    assert.ok(!calls.some((c) => c.startsWith('proof')));
  });

  it('puts a failing step in the heartbeat and still runs the rest', async () => {
    const { deps, statuses, calls } = setup({ chain: { health: async () => Promise.reject(new Error('Blockfrost 403')) } });
    const errors = await opsTick(deps);
    assert.deepEqual(errors, ['wallet: Blockfrost 403']);
    assert.equal(statuses[0].lastError, 'wallet: Blockfrost 403');
    assert.ok(calls.includes('mirror 0 advisor(s)'));
  });
});
