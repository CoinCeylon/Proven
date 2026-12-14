import type { Campaign, Milestone } from '@/data/types';

/** Campaigns this advisor oversees: the ones naming them, plus older ones that name no advisor. */
export function advisedBy(campaigns: Campaign[], advisorId: string | undefined): Campaign[] {
  return campaigns.filter((c) => !c.advisorId || c.advisorId === advisorId);
}

/** Why a vote on this milestone cannot open now, or null. Same rules as vote_open_problem in the database. */
export function voteOpenProblem(campaign: Campaign, milestone: Milestone, now: number = Date.now()): string | null {
  if (campaign.raisedLkr < campaign.goalLkr && campaign.fundingDeadlineAt && campaign.fundingDeadlineAt > now) {
    return 'Funding is still open. Votes start once the goal is reached or funding closes.';
  }
  if (campaign.milestones.some((m) => m.number < milestone.number && (m.status === 'locked' || m.status === 'voting'))) {
    return 'Finish the earlier milestones first. Votes run one milestone at a time.';
  }
  if (milestone.deadlineAt && milestone.deadlineAt < now) {
    return "This milestone's deadline has passed, so its money goes back to the backers.";
  }
  return null;
}

/** Milestones with evidence that the advisor has not released yet. */
export function advisorEvidenceQueue(campaigns: Campaign[], advisorId?: string): { campaign: Campaign; milestone: Milestone }[] {
  return advisedBy(campaigns, advisorId).flatMap((c) =>
    c.milestones
      .filter((m) => m.status === 'locked' && m.evidenceFiles.length > 0)
      .map((m) => ({ campaign: c, milestone: m })),
  );
}
