import { Link } from 'react-router-dom';
import { AdvisorEvidenceQueue } from '@/components/AdvisorEvidenceQueue';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { PlusIcon, ShieldCheckIcon } from '@/components/Icons';
import { ContributedProjects } from '@/components/ContributedProjects';
import { MilestoneBar } from '@/components/MilestoneBar';
import type { Campaign } from '@/data/types';
import { advisedBy, advisorEvidenceQueue } from '@/lib/advisorQueue';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

function formatGreetingName(name: string): string {
  if (name.startsWith('Dr. ') || name.startsWith('Prof. ')) {
    return name.split(' ').slice(0, 2).join(' ');
  }
  return name.split(' ')[0];
}

/** What is going on across the platform, for an admin: campaigns waiting for approval, votes open, and the live ones. */
function AdminCampaignLists({ campaigns }: { campaigns: Campaign[] }) {
  const waiting = campaigns.filter((c) => c.approval === 'pending');
  const voting = campaigns.filter((c) => (c.approval ?? 'live') === 'live' && c.milestones.some((m) => m.status === 'voting'));
  const live = campaigns.filter((c) => (c.approval ?? 'live') === 'live');

  const groups = [
    { id: 'admin-waiting', title: 'Waiting for an advisor', empty: 'No campaigns are waiting for approval.', items: waiting },
    { id: 'admin-voting', title: 'Voting now', empty: 'No milestone is open for a vote.', items: voting },
    { id: 'admin-live', title: 'Live campaigns', empty: 'No campaign is live yet.', items: live.slice(0, 5) },
  ];

  return (
    <>
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={g.id}>
          <h2 id={g.id} className="text-[20px] font-extrabold tracking-[-0.02em]">
            {g.title}
          </h2>
          {g.items.length === 0 ? (
            <p className="proven-surface mt-3 rounded-[24px] p-5 text-[14px] text-[var(--muted)]">{g.empty}</p>
          ) : (
            <ul className="proven-surface mt-3 divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[24px]">
              {g.items.map((c) => {
                const open = c.milestones.find((m) => m.status === 'voting');
                return (
                  <li key={c.id}>
                    <Link to={`/campaigns/${c.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-[var(--surface-hover)]">
                      <span className="min-w-0">
                        <b className="block truncate text-[15px]">{c.title}</b>
                        <span className="block truncate text-[13px] text-[var(--muted)]">{c.clubName}</span>
                      </span>
                      <span className="text-[13px] text-[var(--muted)]">
                        {g.id === 'admin-voting' && open
                          ? `Milestone ${open.number} vote`
                          : g.id === 'admin-waiting'
                            ? `Goal ${formatRs(c.goalLkr)}`
                            : `${formatRs(c.raisedLkr)} of ${formatRs(c.goalLkr)}`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

export function DashboardScreen() {
  const {
    campaigns,
    clubs,
    updates,
    audit,
    currentUser,
    role,
    claimRefund,
  } = useAppState();

  // The route wraps this screen in SignInRequired, so a signed-in user is always here.
  if (!currentUser) return null;

  const backedCampaigns = campaigns.filter((c) => c.userBackedLkr > 0);
  const totalBackedLkr = backedCampaigns.reduce(
    (sum, c) => sum + c.userBackedLkr,
    0,
  );
  const openVotes = backedCampaigns.flatMap((c) =>
    c.milestones
      .filter((m) => m.status === 'voting' && m.voteSummary)
      .map((m) => ({ campaign: c, milestone: m })),
  );
  const pendingRefund = updates.find((u) => u.kind === 'Refund' && !u.claimed);

  const societyClub = clubs[currentUser.clubId ?? 'compsoc'] ?? clubs.compsoc ?? Object.values(clubs)[0];
  const officerCampaigns = campaigns.filter(
    (c) => c.clubId === societyClub?.id,
  );
  const advisorQueue = advisorEvidenceQueue(campaigns, currentUser.id);
  const pendingReviews = advisedBy(campaigns, currentUser.id).filter((c) => c.approval === 'pending').length;

  const summaryRows: { label: string; value: string; tone?: string }[] =
    role === 'backer'
      ? [
          {
            label: 'Locked in escrow',
            value: formatRs(totalBackedLkr),
            tone: 'text-[var(--lime)]',
          },
          {
            label: 'Open votes',
            value: String(openVotes.length),
            tone: 'text-[var(--amber)]',
          },
          {
            label: 'Wallet balance',
            value: `${currentUser.balanceAda} tADA`,
          },
          {
            label: 'Private votes cast',
            value: String(currentUser.nullifiersUsed),
            tone: 'text-[var(--periwinkle)]',
          },
        ]
      : role === 'officer'
        ? [
            {
              label: 'Club track record',
              value: `${societyClub?.deliveredCount ?? 0} of ${societyClub?.totalProjectsCount ?? 0}`,
              tone: 'text-[var(--lime)]',
            },
            {
              label: 'Active campaigns',
              value: String(officerCampaigns.length),
            },
            {
              label: 'Total raised',
              value: societyClub?.totalRaisedLabel ?? 'Rs 0',
            },
            {
              label: 'Refunds',
              value: String(societyClub?.refundsCount ?? 0),
            },
          ]
        : role === 'advisor'
          ? [
              {
                label: 'Evidence packages',
                value: String(advisorQueue.length),
              },
              {
                label: 'Signed by you',
                value: String(
                  advisorQueue.filter((q) => q.milestone.advisorSigned).length,
                ),
                tone: 'text-[var(--lime)]',
              },
              {
                label: 'Supervised societies',
                value: String(Object.keys(clubs).length),
              },
              {
                label: 'Release guard',
                value: 'Advisor + relayer',
                tone: 'text-[var(--periwinkle)]',
              },
            ]
          : role === 'admin'
            ? [
                {
                  label: 'Live campaigns',
                  value: String(campaigns.filter((c) => (c.approval ?? 'live') === 'live').length),
                },
                {
                  label: 'Awaiting approval',
                  value: String(campaigns.filter((c) => c.approval === 'pending').length),
                  tone: 'text-[var(--periwinkle)]',
                },
                {
                  label: 'Votes open',
                  value: String(campaigns.flatMap((c) => c.milestones).filter((m) => m.status === 'voting').length),
                  tone: 'text-[var(--amber)]',
                },
                {
                  label: 'Societies',
                  value: String(Object.keys(clubs).length),
                },
              ]
          : [
              {
                label: 'Escrow raised',
                value: formatRs(audit.raisedLkr),
              },
              {
                label: 'Released tranches',
                value: formatRs(audit.releasedLkr),
                tone: 'text-[var(--lime)]',
              },
              {
                label: 'Still locked',
                value: formatRs(audit.lockedLkr),
              },
              {
                label: 'Tracked societies',
                value: String(Object.keys(clubs).length),
                tone: 'text-[var(--periwinkle)]',
              },
            ];

  return (
    <AppShell title="Dashboard" showBottomNav>
      <header className="desktop-dashboard-heading flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[32px] font-extrabold leading-[1.06] tracking-[-0.035em] lg:text-[38px]">
            Welcome back, {formatGreetingName(currentUser.name)}
          </h1>
          <p className="mt-1 text-[15px] text-[var(--muted)]">
            {currentUser.affiliation}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {role === 'officer' ? (
            <Link
              to="/campaigns/new"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[var(--lime)] px-5 text-[14px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
            >
              <PlusIcon width={18} height={18} />
              <span>Create campaign</span>
            </Link>
          ) : null}
          {role === 'auditor' ? (
            <Link
              to="/auditor"
              className="inline-flex min-h-[46px] items-center rounded-full bg-[var(--lime)] px-5 text-[14px] font-extrabold text-[var(--lime-ink)]"
            >
              Open audit ledger ›
            </Link>
          ) : null}
        </div>
      </header>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_360px] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-6">
          {role === 'backer' ? (
            <>
              {pendingRefund && pendingRefund.claimAmountLkr ? (
                <section className="desktop-refund proven-surface rounded-[28px] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[var(--coral-tint)] px-3 py-1 text-[13px] font-bold text-[var(--coral)]">
                      Refund ready
                    </span>
                    <span className="text-[14px] text-[var(--muted)]">
                      Missed milestone deadline
                    </span>
                  </div>
                  <h2 className="mt-3 text-[20px] font-extrabold">
                    {pendingRefund.subtitle}
                  </h2>
                  <button
                    type="button"
                    onClick={() => claimRefund(pendingRefund.id)}
                    className="mt-4 flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[15px] font-extrabold text-[var(--lime-ink)]"
                  >
                    Claim {formatRs(pendingRefund.claimAmountLkr)}
                  </button>
                </section>
              ) : null}

              <section>
                <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                  Your open votes
                </h2>
                {openVotes.length === 0 ? (
                  <p className="mt-2 text-[14px] text-[var(--muted)]">
                    None of the projects you contributed to have an open vote.
                  </p>
                ) : (
                  <ul className="mt-3 flex flex-col gap-2.5">
                    {openVotes.map(({ campaign, milestone }) => (
                      <li key={`${campaign.id}-${milestone.id}`}>
                        <Link
                          to={`/campaigns/${campaign.id}/milestones/${milestone.id}/vote`}
                          className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 hover:bg-[var(--surface-hover)]"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[16px] font-extrabold">
                              {milestone.title}
                            </div>
                            <div className="truncate text-[14px] text-[var(--muted)]">
                              {campaign.title}
                            </div>
                          </div>
                          <span className="flex-none rounded-full bg-[var(--amber-tint)] px-3 py-1 text-[14px] font-bold text-[var(--amber)]">
                            {milestone.voteSummary?.userVote ? 'Voted' : 'Vote ›'}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <ContributedProjects campaigns={backedCampaigns} />
            </>
          ) : null}

          {role === 'officer' && societyClub ? (
            <section>
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                  {societyClub.name} campaigns
                </h2>
                <Link
                  to={`/clubs/${societyClub.id}`}
                  className="text-[14px] font-bold text-[var(--lime)] hover:underline"
                >
                  Public record ›
                </Link>
              </div>
              <ul className="mt-3 flex flex-col gap-3">
                {officerCampaigns.map((campaign) => {
                  const nextMilestone =
                    campaign.milestones.find((m) => m.status === 'locked');
                  return (
                    <li
                      key={campaign.id}
                      className="proven-surface rounded-[24px] p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <Link
                            to={`/campaigns/${campaign.id}`}
                            className="text-[19px] font-extrabold hover:text-[var(--lime)]"
                          >
                            {campaign.title}
                          </Link>
                          <div className="mt-1 text-[14px] text-[var(--muted)]">
                            {formatRs(campaign.raisedLkr)} raised of{' '}
                            {formatRs(campaign.goalLkr)} · {campaign.backersCount}{' '}
                            contributors
                          </div>
                        </div>
                        {nextMilestone ? (
                          <Link
                            to={`/campaigns/${campaign.id}/milestones/${nextMilestone.id}/submit`}
                            className="inline-flex min-h-[40px] items-center rounded-full bg-[var(--lime)] px-4 text-[14px] font-extrabold text-[var(--lime-ink)]"
                          >
                            Submit M{nextMilestone.number} proof ›
                          </Link>
                        ) : null}
                      </div>
                      <MilestoneBar
                        milestones={campaign.milestones}
                        ariaLabel={`Milestones for ${campaign.title}`}
                        className="mt-4"
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {role === 'advisor' ? (
            <>
              {pendingReviews > 0 ? (
                <Link
                  to="/approvals"
                  className="proven-surface block rounded-[24px] p-5 hover:shadow-[inset_0_0_0_1px_var(--lime)]"
                >
                  <b className="block text-[18px] font-extrabold">{pendingReviews} {pendingReviews === 1 ? 'campaign' : 'campaigns'} waiting for your approval</b>
                  <span className="mt-1 block text-[14px] text-[var(--muted)]">Check the goal, milestones and deadlines in Approvals before contributors can see them.</span>
                </Link>
              ) : null}
              <AdvisorEvidenceQueue />
            </>
          ) : null}

          {role === 'admin' ? (
            <Link
              to="/admin"
              aria-label="Access admin panel"
              className="proven-surface flex flex-col gap-4 rounded-[24px] p-5 hover:shadow-[inset_0_0_0_1px_var(--lime)] sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex items-start gap-3.5">
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[var(--lime-tint)] text-[var(--lime)]"
                >
                  <ShieldCheckIcon />
                </span>
                <span>
                  <b className="block text-[18px] font-extrabold">Admin panel</b>
                  <span className="mt-1 block text-[14px] text-[var(--muted)]">
                    Relayer health, advisor requests, the advisor registry on Cardano and the admin log.
                  </span>
                </span>
              </span>
              <span className="inline-flex min-h-[44px] flex-none items-center justify-center rounded-full bg-[var(--lime)] px-5 text-[14px] font-extrabold text-[var(--lime-ink)]">
                Access admin panel ›
              </span>
            </Link>
          ) : null}

          {role === 'admin' ? <AdminCampaignLists campaigns={campaigns} /> : null}

          {role === 'auditor' ? (
            <section className="proven-surface rounded-[28px] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                    University society ledger
                  </h2>
                  <p className="mt-1 text-[14px] text-[var(--muted)]">
                    Encrypted contributor totals and milestone payouts by society.
                  </p>
                </div>
                <Link
                  to="/auditor"
                  className="inline-flex min-h-[44px] flex-none items-center rounded-full bg-[var(--lime)] px-4 text-[14px] font-extrabold text-[var(--lime-ink)]"
                >
                  Open report ›
                </Link>
              </div>
              <ul className="mt-4 overflow-hidden rounded-[20px] bg-[var(--surface-2)]">
                {Object.values(clubs).map((club, index) => (
                  <li
                    key={club.id}
                    className={`flex min-h-[56px] items-center justify-between px-4 ${
                      index > 0 ? 'border-t border-[var(--border-subtle)]' : ''
                    }`}
                  >
                    <div>
                      <div className="text-[15px] font-extrabold">
                        {club.name}
                      </div>
                      <div className="text-[13px] text-[var(--muted)]">
                        {club.deliveredCount} of {club.totalProjectsCount}{' '}
                        delivered · {club.refundsCount} refunds
                      </div>
                    </div>
                    <div className="text-[15px] font-extrabold">
                      {club.totalRaisedLabel}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}


        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <section className="proven-surface rounded-[28px] p-5">
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">
              Account summary
            </h2>
            <dl className="mt-3 overflow-hidden rounded-[20px] bg-[var(--surface-2)]">
              {summaryRows.map((row, index) => (
                <div
                  key={row.label}
                  className={`flex min-h-[46px] items-center justify-between px-4 text-[14px] ${
                    index > 0 ? 'border-t border-[var(--border-subtle)]' : ''
                  }`}
                >
                  <dt className="text-[var(--muted)]">{row.label}</dt>
                  <dd
                    className={`m-0 font-extrabold ${
                      row.tone ?? 'text-[var(--text)]'
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <CalloutCard
            variant="midnight"
            icon="shield"
            title="Test activity"
          >
            Contributions, votes and refunds run on test networks, so no real money moves.
          </CalloutCard>
        </aside>
      </div>
    </AppShell>
  );
}
