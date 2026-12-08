import type { VoteChoice, VoteSummary } from '@/data/types';

/** The tally after this user's ballot, using the mock's simple 2-point step. */
export function nextVoteSummary(current: VoteSummary, choice: VoteChoice): VoteSummary {
  const delta = 2;
  let approve = current.approvePercent;
  let reject = current.rejectPercent;
  let notVoted = current.notVotedPercent;

  if (current.userVote === null) {
    notVoted = Math.max(0, notVoted - delta);
  } else if (current.userVote === 'approve') {
    approve = Math.max(0, approve - delta);
  } else {
    reject = Math.max(0, reject - delta);
  }

  if (choice === 'approve') approve += delta;
  else reject += delta;

  return { ...current, approvePercent: approve, rejectPercent: reject, notVotedPercent: notVoted, userVote: choice };
}

/** The real tally from the Midnight vote service, and the receipt for this ballot. */
export interface LiveTally {
  approvePercent: number;
  rejectPercent: number;
  notVotedPercent: number;
  proofRef: string;
}

/**
 * The summary to show and save after this user votes, or null when nothing changes.
 * Live votes take Midnight's real tally. Mock votes use the simple step and ignore a repeat of the same choice.
 */
export function summaryAfterVote(current: VoteSummary, choice: VoteChoice, live?: LiveTally): VoteSummary | null {
  if (live) {
    return {
      ...current,
      approvePercent: live.approvePercent,
      rejectPercent: live.rejectPercent,
      notVotedPercent: live.notVotedPercent,
      userVote: choice,
      proofId: live.proofRef,
    };
  }
  if (current.userVote === choice) return null;
  return { ...nextVoteSummary(current, choice), proofId: `zk_${Math.random().toString(16).slice(2, 10)}` };
}
