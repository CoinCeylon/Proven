// Jobs for the admin console. Each pass (opsTick):
//
//   1. heartbeat: the relayer wallet, the vote service and campaigns due for a deadline refund
//   2. wallet proofs: check the signatures advisors and admins sent, and admin sign-ins
//   3. registry: copy the on-chain advisor registry into Supabase
//   4. registry changes: build them, send them once every admin has signed, give up when they expire
//   5. requests: re-check a settlement, refund after a missed deadline, open or close a vote
//
// One failing step does not stop the others; the errors go into the heartbeat.
import { settle, type Deps } from './relayer.ts';
import type { OpsData, OpsRequest, RegistryChange, RegistryView } from './types.ts';

export interface OpsDeps extends Deps {
  ops: OpsData;
  now?: () => number;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const NO_CHAIN = 'The relayer runs without Cardano (RELAYER_CHAIN=dry-run).';
/** A sent registry change that the chain still does not show after this long has failed. */
const SUBMIT_TIMEOUT_MS = 20 * 60 * 1000;
const REQUESTS_PER_PASS = 5;
/** A backing's transaction that Cardano still does not show after this long never happened. */
const PAYMENT_WAIT_MS = 30 * 60 * 1000;

/** Opens the vote on a milestone, once the escrow could settle it. */
export async function openVote(d: Deps, campaignId: string, milestoneId: string) {
  const m = await d.data.milestone(campaignId, milestoneId);
  if (!m) throw new Error(`No milestone ${milestoneId} in campaign ${campaignId}`);
  const problem = await d.chain.openVoteProblem?.(campaignId, m.number);
  if (problem) throw new Error(`Not opening the vote: ${problem}`);
  const status = await d.votes.open(campaignId, milestoneId);
  return { backerCount: status.backerCount };
}

/** Closes the vote now and settles the milestone. */
export async function closeVote(d: Deps, campaignId: string, milestoneId: string) {
  const m = await d.data.milestone(campaignId, milestoneId);
  if (!m) throw new Error(`No milestone ${milestoneId} in campaign ${campaignId}`);
  const status = await d.votes.close(campaignId);
  const outcome = await settle(d, m);
  return { yesVotes: status.yesVotes, noVotes: status.noVotes, passed: status.passed, outcome };
}

export async function opsTick(d: OpsDeps): Promise<string[]> {
  const { chain, votes, ops, log = () => {} } = d;
  const now = d.now ?? Date.now;
  const errors: string[] = [];
  const step = async (name: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (e) {
      errors.push(`${name}: ${message(e)}`);
      log(`ops ${name}: ${message(e)}`);
    }
  };

  let health: Awaited<ReturnType<NonNullable<typeof chain.health>>> | undefined;
  let voteServiceOk: boolean | undefined;
  let due: Awaited<ReturnType<NonNullable<typeof chain.dueForRefund>>> = [];
  await step('wallet', async () => {
    health = await chain.health?.();
  });
  await step('vote service', async () => {
    voteServiceOk = votes.health ? await votes.health() : undefined;
  });
  await step('deadlines', async () => {
    due = (await chain.dueForRefund?.()) ?? [];
  });

  await step('wallet proofs', async () => {
    if (!chain.verifyProof) return;
    for (const proof of await ops.uncheckedProofs()) {
      const result = await chain.verifyProof(proof);
      await ops.recordProofCheck(proof.profileId, proof.challenge, result.ok, result.ok ? null : result.reason);
      log(`wallet proof for ${proof.profileId}: ${result.ok ? `valid (${result.keyHash})` : result.reason}`);
    }
  });

  // An admin signs in with the wallet saved on their profile; a good signature opens a session.
  await step('admin sign-ins', async () => {
    if (!chain.verifyProof) return;
    for (const login of await ops.pendingLogins()) {
      const result = await chain.verifyProof(login, login.expectedAddress);
      await ops.recordLogin(login.id, result.ok, result.ok ? null : result.reason);
      log(`admin sign-in for ${login.profileId}: ${result.ok ? 'valid' : result.reason}`);
    }
  });

  let registry: RegistryView | undefined;
  await step('registry', async () => {
    if (!chain.registry) return;
    registry = await chain.registry();
    await ops.recordRegistry(registry);
  });

  await step('registry changes', async () => {
    for (const change of await ops.openRegistryChanges()) {
      await advanceChange(d, change, registry, now());
    }
  });

  // A campaign the app put on Cardano gets its Midnight vote contract, once the escrow is on chain.
  await step('vote contracts', async () => {
    if (!votes.deploy || !ops.campaignsWithoutVoteContract || !ops.recordVoteContract) return;
    for (const campaignId of await ops.campaignsWithoutVoteContract()) {
      if (chain.hasEscrow && !(await chain.hasEscrow(campaignId))) continue; // not on chain yet
      const address = await votes.deploy(campaignId);
      await ops.recordVoteContract(campaignId, address);
      log(`${campaignId}: Midnight vote contract ${address}`);
    }
  });

  // A wallet backing counts only once Cardano shows its payment into the campaign's escrow.
  await step('payments', async () => {
    if (!chain.checkContribution || !ops.checkingBackings || !ops.recordBackingCheck) return;
    for (const b of await ops.checkingBackings()) {
      const result = b.walletAddress ? await chain.checkContribution(b.txHash, b.campaignId, b.walletAddress) : { ok: false as const, reason: 'The backer has no wallet address.' };
      if (!result) {
        if (now() - b.createdAt < PAYMENT_WAIT_MS) continue; // not on chain yet
        await ops.recordBackingCheck(b.txHash, false, 'The transaction never reached Cardano Preprod.');
        log(`payment ${b.txHash.slice(0, 8)} for ${b.campaignId}: not on chain, reversed`);
        continue;
      }
      await ops.recordBackingCheck(b.txHash, result.ok, result.ok ? `${Number(result.lovelace) / 1_000_000} tADA in the escrow` : result.reason);
      log(`payment ${b.txHash.slice(0, 8)} for ${b.campaignId}: ${result.ok ? 'confirmed' : `reversed (${result.reason})`}`);
    }
  });

  await step('requests', async () => {
    for (let i = 0; i < REQUESTS_PER_PASS; i++) {
      const request = await ops.claimRequest();
      if (!request) break;
      try {
        const result = await runRequest(d, request);
        await ops.finishRequest(request.id, true, result);
        log(`request ${request.kind} ${request.campaignId}: done`);
      } catch (e) {
        await ops.finishRequest(request.id, false, { error: message(e) });
        log(`request ${request.kind} ${request.campaignId}: ${message(e)}`);
      }
    }
  });

  await ops
    .recordStatus({
      chain: chain.name,
      address: health?.address,
      lovelace: health ? Number(health.lovelace) : undefined,
      collateral: health?.collateral,
      voteServiceOk,
      dueForRefund: due.map((r) => ({ ...r, lovelace: Number(r.lovelace) })),
      lastError: errors.length ? errors.join('; ').slice(0, 500) : null,
    })
    .catch((e) => log(`ops heartbeat: ${message(e)}`));
  return errors;
}

async function advanceChange(d: OpsDeps, change: RegistryChange, registry: RegistryView | undefined, now: number) {
  const { chain, ops, log = () => {} } = d;
  const fail = (error: string) => ops.finishChange(change.id, 'failed', null, error);

  if (change.state === 'queued') {
    if (!chain.prepareRegistryChange) return fail(NO_CHAIN);
    try {
      const { unsignedTx, validUntil } = await chain.prepareRegistryChange(change);
      await ops.setChangeTx(change.id, unsignedTx, validUntil);
      log(`registry ${change.kind} ${change.keyHash}: built, waiting for ${change.signers.length} admin signature(s)`);
    } catch (e) {
      await fail(message(e));
    }
    return;
  }

  if (change.state === 'signing') {
    if (change.validUntil !== null && change.validUntil < now) return fail('It expired before every admin signed. Propose it again.');
    const witnesses = change.signers.map((key) => change.witnesses[key]);
    if (witnesses.some((w) => !w)) return;
    if (!chain.submitWithWitnesses || !change.unsignedTx) return fail(NO_CHAIN);
    try {
      const { txHash } = await chain.submitWithWitnesses(change.unsignedTx, witnesses as string[]);
      await ops.finishChange(change.id, 'submitted', txHash, null);
      log(`registry ${change.kind} ${change.keyHash}: sent ${txHash}`);
    } catch (e) {
      await fail(`Sending failed: ${message(e)}`);
    }
    return;
  }

  // Submitted: the registry mirror marks it done once the chain shows it.
  const shown =
    registry &&
    (change.kind === 'add'
      ? registry.datum.advisors.includes(change.keyHash)
      : !registry.datum.advisors.includes(change.keyHash));
  if (shown) return ops.finishChange(change.id, 'done', null, null);
  if (now - change.updatedAt > SUBMIT_TIMEOUT_MS) return fail('The transaction did not reach the chain. Propose it again.');
}

async function runRequest(d: OpsDeps, request: OpsRequest): Promise<Record<string, unknown>> {
  const { chain, data, ops } = d;
  const { campaignId, milestoneId } = request;
  const milestone = async () => {
    const m = milestoneId ? await data.milestone(campaignId, milestoneId) : null;
    if (!m) throw new Error(`No milestone ${milestoneId} in campaign ${campaignId}`);
    return m;
  };

  switch (request.kind) {
    case 'recheck_settlement': {
      if (!chain.recheck) throw new Error(NO_CHAIN);
      return chain.recheck(campaignId, (await milestone()).number);
    }
    case 'refund_missed_deadline': {
      if (!chain.refundMissedDeadline) throw new Error(NO_CHAIN);
      const { txHash, milestoneNumber } = await chain.refundMissedDeadline(campaignId);
      await ops.recordDeadlineRefund(campaignId, milestoneNumber, txHash);
      return { txHash, milestoneNumber };
    }
    case 'open_vote':
      return openVote(d, campaignId, (await milestone()).milestoneId);
    case 'close_vote':
      return closeVote(d, campaignId, (await milestone()).milestoneId);
  }
}
