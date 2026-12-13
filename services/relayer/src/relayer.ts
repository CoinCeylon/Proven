// R1: carries a closed Midnight vote to the Cardano escrow.
//
//   vote closed on Midnight ─► build and check the Cardano transaction (sends nothing)
//                           ─► claim the milestone in the app data (once)
//                           ─► send the release or refund, record the Cardano tx
import type { AppData, EscrowChain, OpenMilestone, SettleOutcome, Votes } from './types.ts';

export interface Deps {
  votes: Votes;
  chain: EscrowChain;
  data: AppData;
  log?: (msg: string) => void;
}

/** Settles one milestone if its vote is closed. Safe to call repeatedly. */
export async function settle(deps: Deps, m: OpenMilestone): Promise<SettleOutcome> {
  const { votes, chain, data, log = () => {} } = deps;
  const where = `${m.campaignId}/${m.milestoneId}`;

  const vote = await votes.result(m.campaignId);
  if (vote.milestoneId !== m.milestoneId) {
    return { kind: 'skipped', reason: `the vote on Midnight is for milestone ${vote.milestoneId}` };
  }
  if (vote.state !== 'closed') return { kind: 'skipped', reason: `vote is ${vote.state}` };
  if (!vote.closeTxHash) {
    return { kind: 'skipped', reason: 'vote is closed but the service has no close transaction hash' };
  }

  // Build first: if the escrow cannot settle now, this throws and nothing is claimed.
  const plan = await chain.prepare({
    campaignId: m.campaignId,
    milestoneNumber: m.number,
    vote,
    evidenceHash: m.evidenceHash,
    clubAddresses: m.clubAddresses,
  });
  const released = plan.kind === 'release';

  const claimed = await data.beginSettlement(m, released, vote.closeTxHash);
  if (!claimed) return { kind: 'skipped', reason: 'already settled or being settled' };

  log(`${where}: vote ${vote.passed ? 'passed' : 'failed'} (${vote.yesVotes} yes / ${vote.noVotes} no of ${vote.backerCount}); ${chain.name} ${plan.summary}…`);
  // If sending fails, the milestone stays 'pending' on purpose: a human checks Cardano before retrying.
  const { txHash } = await plan.submit();

  await data.finishSettlement(m, txHash);
  log(`${where}: done, Cardano tx ${txHash}`);
  return { kind: released ? 'released' : 'refunded', midnightTxId: vote.closeTxHash, cardanoTxHash: txHash };
}

/** One pass over every milestone that is open for voting. Errors on one milestone do not stop the others. */
export async function tick(deps: Deps): Promise<Map<string, SettleOutcome | Error>> {
  const results = new Map<string, SettleOutcome | Error>();
  for (const m of await deps.data.openMilestones()) {
    try {
      results.set(`${m.campaignId}/${m.milestoneId}`, await settle(deps, m));
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      deps.log?.(`${m.campaignId}/${m.milestoneId}: ${err.message}`);
      results.set(`${m.campaignId}/${m.milestoneId}`, err);
    }
  }
  return results;
}
