import { describe, expect, it } from 'vitest';
import { advisedBy, advisorEvidenceQueue, voteOpenProblem } from '@/lib/advisorQueue';
import { closesInLabel, DAY_MS } from '@/lib/format';
import type { Campaign } from '@/data/types';

describe('closesInLabel', () => {
  const now = Date.UTC(2026, 11, 14, 6);
  it('counts down from the real closing time', () => {
    expect(closesInLabel(now + 5 * DAY_MS, now)).toBe('Closes in 5 days');
    expect(closesInLabel(now + 1.5 * DAY_MS, now)).toBe('Closes in 1 day');
    expect(closesInLabel(now + 5.2 * 60 * 60 * 1000, now)).toBe('Closes in 6 hours');
    expect(closesInLabel(now + 10 * 60 * 1000, now)).toBe('Closes within the hour');
    expect(closesInLabel(now - 1, now)).toBe('Voting time is up');
  });
});

describe('voteOpenProblem', () => {
  const now = Date.UTC(2026, 11, 14, 6);
  const ms = (number: number, status: string, deadlineAt?: number) => ({ id: `m${number}`, number, status, deadlineAt });
  const campaign = (over: object = {}) =>
    ({ raisedLkr: 100, goalLkr: 100, milestones: [ms(1, 'released'), ms(2, 'locked', now + DAY_MS), ms(3, 'locked')], ...over }) as unknown as Campaign;
  it('lets the current milestone open once funding closed and before its deadline', () => {
    const c = campaign();
    expect(voteOpenProblem(c, c.milestones[1], now)).toBeNull();
  });
  it('refuses while funding is open, for a later milestone, and after the deadline', () => {
    const open = campaign({ raisedLkr: 50, fundingDeadlineAt: now + DAY_MS });
    expect(voteOpenProblem(open, open.milestones[1], now)).toMatch(/Funding is still open/);
    const c = campaign();
    expect(voteOpenProblem(c, c.milestones[2], now)).toMatch(/earlier milestones/);
    expect(voteOpenProblem(c, c.milestones[1], now + 2 * DAY_MS)).toMatch(/deadline has passed/);
  });
});

describe('advisedBy', () => {
  const campaign = (id: string, advisorId?: string) =>
    ({ id, advisorId, approval: 'pending', milestones: [] }) as unknown as Campaign;
  it("shows an advisor their own campaigns and ones without an advisor, not another advisor's", () => {
    const list = [campaign('mine', 'user-a'), campaign('theirs', 'user-b'), campaign('legacy')];
    expect(advisedBy(list, 'user-a').map((c) => c.id)).toEqual(['mine', 'legacy']);
    expect(advisorEvidenceQueue(list, 'user-a')).toEqual([]);
  });
});
