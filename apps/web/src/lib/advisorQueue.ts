import type { Campaign, Milestone } from '@/data/types';

/** Milestones with evidence that the advisor has not released yet. */
export function advisorEvidenceQueue(campaigns: Campaign[]): { campaign: Campaign; milestone: Milestone }[] {
  return campaigns.flatMap((c) =>
    c.milestones
      .filter((m) => m.status === 'locked' && m.evidenceFiles.length > 0)
      .map((m) => ({ campaign: c, milestone: m })),
  );
}
