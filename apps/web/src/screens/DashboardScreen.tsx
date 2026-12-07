import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { EvidenceDownload } from '@/components/EvidenceDownload';
import { CalloutCard } from '@/components/CalloutCard';
import { CheckIcon, PlusIcon, WalletIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

function formatGreetingName(name: string): string {
  if (name.startsWith('Dr. ') || name.startsWith('Prof. ')) {
    return name.split(' ').slice(0, 2).join(' ');
  }
  return name.split(' ')[0];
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
    toggleAdvisorApproval,
  } = useAppState();

  if (!currentUser) {
    return (
      <AppShell title="Dashboard" showBottomNav>
        <section className="proven-surface mx-auto mt-6 max-w-[540px] rounded-[28px] p-7 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--lime-tint)] text-[var(--lime)]">
            <WalletIcon width={26} height={26} />
          </div>
          <h1 className="mt-4 text-[28px] font-extrabold tracking-[-0.03em]">
            Sign in to open your dashboard
          </h1>
          <p className="mt-2 text-[15px] text-[var(--muted)]">
            Track projects you backed, review ballots, submit milestone
            receipts, or review advisor and auditor records.
          </p>
          <Link
            to="/signin"
            className="mt-6 inline-flex h-[54px] items-center justify-center rounded-full bg-[var(--lime)] px-8 text-[16px] font-extrabold text-[var(--lime-ink)]"
          >
            Sign in or connect wallet
          </Link>
        </section>
      </AppShell>
    );
  }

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

  const societyClub = clubs[currentUser.clubId ?? 'compsoc'] ?? clubs.compsoc;
  const officerCampaigns = campaigns.filter(
    (c) => c.clubId === societyClub.id,
  );
  const advisorQueue = campaigns.flatMap((c) =>
    c.milestones
      .filter((m) => m.status === 'locked' && m.evidenceFiles.length > 0)
      .map((m) => ({ campaign: c, milestone: m })),
  );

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
              value: `${societyClub.deliveredCount} of ${societyClub.totalProjectsCount}`,
              tone: 'text-[var(--lime)]',
            },
            {
              label: 'Active campaigns',
              value: String(officerCampaigns.length),
            },
            {
              label: 'Total raised',
              value: societyClub.totalRaisedLabel,
            },
            {
              label: 'Refunds',
              value: String(societyClub.refundsCount),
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
          <Link
            to="/profile"
            className="inline-flex min-h-[46px] items-center rounded-full bg-[var(--surface-2)] px-4 text-[14px] font-bold text-[var(--text)] hover:bg-[var(--surface-3)]"
          >
            Profile &amp; wallet
          </Link>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_360px] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-6">
          {role === 'backer' ? (
            <>
              {pendingRefund && pendingRefund.claimAmountLkr ? (
                <section className="desktop-refund proven-surface rounded-[28px] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[var(--coral-tint)] px-3 py-1 text-[12px] font-bold text-[var(--coral)]">
                      Refund ready
                    </span>
                    <span className="text-[13px] text-[var(--muted)]">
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
                    None of your backed projects have an open vote.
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
                            <div className="truncate text-[13px] text-[var(--muted)]">
                              {campaign.title}
                            </div>
                          </div>
                          <span className="flex-none rounded-full bg-[var(--amber-tint)] px-3 py-1 text-[13px] font-bold text-[var(--amber)]">
                            {milestone.voteSummary?.userVote ? 'Voted' : 'Vote ›'}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <div className="flex items-center justify-between">
                  <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                    Your backed projects
                  </h2>
                  <Link
                    to="/backed"
                    className="inline-flex min-h-11 items-center text-sm font-bold text-[var(--lime)] hover:underline"
                  >
                    View backed projects
                  </Link>
                </div>
                <ul className="mt-3 flex flex-col gap-3">
                  {backedCampaigns.map((campaign) => (
                    <li key={campaign.id}>
                      <article className="proven-surface proven-card-host rounded-[24px] p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-[18px] font-extrabold">
                              <Link
                                to={`/campaigns/${campaign.id}`}
                                className="proven-card-link"
                              >
                                {campaign.title}
                              </Link>
                            </h3>
                            <p className="mt-0.5 text-[14px] text-[var(--muted)]">
                              {campaign.clubName} · Your deposit{' '}
                              <b className="text-[var(--text)]">
                                {formatRs(campaign.userBackedLkr)}
                              </b>
                            </p>
                          </div>
                          <span className="rounded-full bg-[var(--lime-tint)] px-3 py-1 text-[12px] font-bold text-[var(--lime)]">
                            Active
                          </span>
                        </div>
                        <MilestoneBar
                          milestones={campaign.milestones}
                          ariaLabel={`Milestones for ${campaign.title}`}
                          className="mt-3.5"
                        />
                      </article>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : null}

          {role === 'officer' ? (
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
                            backers
                          </div>
                        </div>
                        {nextMilestone ? (
                          <Link
                            to={`/campaigns/${campaign.id}/milestones/${nextMilestone.id}/submit`}
                            className="inline-flex min-h-[40px] items-center rounded-full bg-[var(--lime)] px-4 text-[13px] font-extrabold text-[var(--lime-ink)]"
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
            <section>
              <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                Advisor signature queue
              </h2>
              <p className="mt-1 text-[14px] text-[var(--muted)]">
                Co-sign verified receipts before backers vote on releasing funds.
              </p>
              <ul className="mt-3.5 flex flex-col gap-3">
                {advisorQueue.map(({ campaign, milestone }) => (
                  <li
                    key={`${campaign.id}-${milestone.id}`}
                    className="proven-surface rounded-[24px] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-[13px] font-semibold text-[var(--muted)]">
                          {campaign.title}
                        </div>
                        <div className="mt-1 text-[18px] font-extrabold">
                          Milestone {milestone.number}: {milestone.title}
                        </div>
                        <div className="mt-1 text-[13px] text-[var(--muted)]">
                          Fingerprint{' '}
                          <code className="font-mono-code text-[var(--text)]">
                            {milestone.evidenceFingerprint ?? 'Unavailable'}
                          </code>{' '}
                          · {milestone.evidenceFiles.length}{' '}
                          {milestone.evidenceFiles.length === 1
                            ? 'file'
                            : 'files'}{' '}
                          · {formatRs(milestone.amountLkr)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          toggleAdvisorApproval(campaign.id, milestone.id)
                        }
                        className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-extrabold transition-colors ${
                          milestone.advisorSigned
                            ? 'bg-[var(--lime-tint)] text-[var(--lime)]'
                            : 'bg-[var(--lime)] text-[var(--lime-ink)]'
                        }`}
                      >
                        {milestone.advisorSigned ? (
                          <>
                            <CheckIcon />
                            <span>Signed</span>
                          </>
                        ) : (
                          <span>Co-sign evidence</span>
                        )}
                      </button>
                    </div>
                    <details className="mt-2 border-t border-[var(--border-subtle)]">
                      <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold text-[var(--text)]">Review evidence files</summary>
                      <ul className="divide-y divide-[var(--border-subtle)]">
                        {milestone.evidenceFiles.map((file) => (
                          <li key={file.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1 text-sm">
                            <span className="min-w-0 break-words font-semibold">{file.name}</span>
                            <EvidenceDownload evidence={file} />
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {role === 'auditor' ? (
            <section className="proven-surface rounded-[28px] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                    University society ledger
                  </h2>
                  <p className="mt-1 text-[14px] text-[var(--muted)]">
                    Encrypted backer totals and milestone payouts by society.
                  </p>
                </div>
                <Link
                  to="/auditor"
                  className="inline-flex min-h-[44px] flex-none items-center rounded-full bg-[var(--lime)] px-4 text-[13px] font-extrabold text-[var(--lime-ink)]"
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
                      <div className="text-[12px] text-[var(--muted)]">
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
            title="Demo activity"
          >
            Backing, votes, and refunds use sample data for this session.
          </CalloutCard>
        </aside>
      </div>
    </AppShell>
  );
}
