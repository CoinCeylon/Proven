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
