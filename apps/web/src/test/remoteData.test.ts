import { describe, expect, it } from 'vitest';
import { DEMO_USERS, INITIAL_AUDIT, INITIAL_CAMPAIGNS, INITIAL_CLUBS } from '@/data/mockData';
import type { Campaign } from '@/data/types';
import {
  timeAgo,
  toAudit,
  toCampaign,
  toClub,
  toUpdate,
  toUser,
  type BackingRow,
  type CampaignRow,
} from '@/lib/remoteData';
import { nextVoteSummary, summaryAfterVote } from '@/lib/voteSummary';

// Rows shaped like supabase/seed.sql (see scripts/gen-seed.ts).
function rowFor(c: Campaign): CampaignRow {
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    club_id: c.clubId,
    club_name: c.clubName,
    category: c.category,
    subtitle: c.subtitle ?? null,
    closes_label: c.closesLabel,
    escrow_address: c.escrowAddress,
    advisor_name: c.advisorName,
    raised_lkr: c.raisedLkr,
    goal_lkr: c.goalLkr,
    backers_count: c.backersCount,
    released_lkr: INITIAL_AUDIT.releasedLkr,
    audit_office: INITIAL_AUDIT.officeName,
    status_banner: c.statusBanner ?? null,
    approval: c.approval,
    advisor_id: c.advisorId ?? null,
    review_note: c.reviewNote ?? null,
    milestones: [...c.milestones].reverse().map((m) => ({
      campaign_id: c.id,
      id: m.id,
      number: m.number,
      title: m.title,
      share_percent: m.sharePercent,
      amount_lkr: m.amountLkr,
      status: m.status,
      deadline_label: m.deadlineLabel ?? null,
      evidence_fingerprint: m.evidenceFingerprint ?? null,
      evidence_files: m.evidenceFiles,
      advisor_signed: m.advisorSigned,
      advisor_signed_at: m.advisorSignedAt ?? null,
      voting_days: m.votingDays,
      has_vote: Boolean(m.voteSummary),
      approve_percent: m.voteSummary?.approvePercent ?? 0,
      reject_percent: m.voteSummary?.rejectPercent ?? 0,
      not_voted_percent: m.voteSummary?.notVotedPercent ?? 100,
      threshold_percent: m.voteSummary?.thresholdPercent ?? 60,
      closes_in_label: m.voteSummary?.closesInLabel ?? null,
    })),
  };
}

const mine = (campaignId: string, amount: number): BackingRow => ({
  id: `b-${campaignId}`,
  campaign_id: campaignId,
  user_id: 'user-backer',
  label: 'addr…a1f',
  is_address: true,
  amount_lkr: amount,
});

describe('remoteData mapping', () => {
  it('turns seed rows back into the same campaigns the mock shows', () => {
    for (const c of INITIAL_CAMPAIGNS) {
      const backings = c.userBackedLkr > 0 ? [mine(c.id, c.userBackedLkr)] : [];
      expect(toCampaign(rowFor(c), backings, [])).toEqual(c);
    }
  });

  it('shows this user’s own ballot and receipt on the vote screen', () => {
    const c = INITIAL_CAMPAIGNS[0];
    const out = toCampaign(rowFor(c), [], [
      { campaign_id: c.id, milestone_id: 'm1', choice: 'reject', proof_id: 'zk_1234' },
    ]);
    expect(out.milestones[0].voteSummary).toMatchObject({ userVote: 'reject', proofId: 'zk_1234' });
    expect(out.userBackedLkr).toBe(0);
  });

  it('maps users and clubs unchanged', () => {
    const u = DEMO_USERS[1];
    expect(
      toUser({
        id: u.id,
        name: u.name,
        initials: u.initials,
        email: u.email,
        role: u.role,
        affiliation: u.affiliation,
        club_id: u.clubId ?? null,
        wallet_provider: u.walletProvider,
        wallet_address: u.walletAddress,
        balance_ada: String(u.balanceAda), // Postgres numeric arrives as a string
        midnight_commitment_ready: u.midnightCommitmentReady,
        nullifiers_used: u.nullifiersUsed,
      }),
    ).toEqual(u);

    const club = INITIAL_CLUBS.compsoc;
    expect(
      toClub({
        id: club.id,
        initials: club.initials,
        name: club.name,
        faculty_line: club.facultyLine,
        committee_term: club.committeeTerm,
        delivered_count: club.deliveredCount,
        total_projects_count: club.totalProjectsCount,
        total_raised_label: club.totalRaisedLabel,
        refunds_count: club.refundsCount,
        committee_line: club.committeeLine,
        policy_id: club.policyId,
        past_projects: club.pastProjects,
      }),
    ).toEqual(club);
  });

  it('builds the audit view with locked = raised − released', () => {
    const c = INITIAL_CAMPAIGNS[0];
    const audit = toAudit(
      rowFor(c),
      INITIAL_AUDIT.backers.map((b) => ({
        id: b.id,
        campaign_id: c.id,
        user_id: null,
        label: b.label,
        is_address: b.isAddress,
        amount_lkr: b.amountLkr,
      })),
    );
    expect(audit).toEqual(INITIAL_AUDIT);
  });

  it('uses the per-user read and claim state for feed items', () => {
    const row = {
      id: 'u3',
      kind: 'Refund' as const,
      title: 'Refund ready',
      subtitle: 'Solar Boat missed its deadline',
      href: null,
      claim_amount_lkr: 2500,
      seed_unread: true,
      created_at: new Date(Date.now() - 24 * 3_600_000).toISOString(),
    };
    expect(toUpdate(row)).toMatchObject({ unread: true, claimed: false, timeAgo: 'Yesterday' });
    expect(toUpdate(row, { update_id: 'u3', read: true, claimed: true })).toMatchObject({
      unread: false,
      claimed: true,
    });
    expect(toUpdate({ ...row, claim_amount_lkr: null }).claimed).toBeUndefined();
  });

  it('writes "time ago" the way the mock feed does', () => {
    const now = Date.parse('2026-12-08T12:00:00Z');
    const ago = (min: number) => new Date(now - min * 60_000).toISOString();
    expect(timeAgo(ago(0), now)).toBe('Just now');
    expect(timeAgo(ago(2), now)).toBe('2 min ago');
    expect(timeAgo(ago(60), now)).toBe('1 h ago');
    expect(timeAgo(ago(24 * 60), now)).toBe('Yesterday');
    expect(timeAgo(ago(2 * 24 * 60), now)).toBe('2 days ago');
  });

  it('keeps the mock vote step', () => {
    const s = INITIAL_CAMPAIGNS[0].milestones[0].voteSummary!;
    expect(nextVoteSummary(s, 'approve')).toMatchObject({ approvePercent: 66, notVotedPercent: 23, userVote: 'approve' });
    const switched = nextVoteSummary(nextVoteSummary(s, 'approve'), 'reject');
    expect(switched).toMatchObject({ approvePercent: 64, rejectPercent: 13, notVotedPercent: 23 });
  });

  it('saves the real Midnight tally for live votes, not the mock step', () => {
    const s = INITIAL_CAMPAIGNS[0].milestones[0].voteSummary!;
    const live = { approvePercent: 50, rejectPercent: 25, notVotedPercent: 25, proofRef: 'contract-addr' };
    expect(summaryAfterVote(s, 'approve', live)).toMatchObject({
      approvePercent: 50,
      rejectPercent: 25,
      notVotedPercent: 25,
      proofId: 'contract-addr',
      userVote: 'approve',
    });
    expect(summaryAfterVote({ ...s, userVote: 'approve' }, 'approve')).toBeNull();
    expect(summaryAfterVote(s, 'reject')?.proofId).toMatch(/^zk_/);
  });
});
