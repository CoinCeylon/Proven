import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { CheckIcon, PlusIcon, WalletIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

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
            Track backed campaigns, cast private Midnight votes, manage society
            milestones, or review advisor &amp; auditor records.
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
  const openVotes = campaigns.flatMap((c) =>
    c.milestones
      .filter((m) => m.status === 'voting')
      .map((m) => ({ campaign: c, milestone: m })),
  );
  const pendingRefund = updates.find((u) => u.kind === 'Refund' && !u.claimed);

  const societyClub = clubs[currentUser.clubId ?? 'compsoc'] ?? clubs.compsoc;
  const officerCampaigns = campaigns.filter(
    (c) => c.clubId === societyClub.id,
  );
  const advisorQueue = campaigns.flatMap((c) =>
    c.milestones
      .filter((m) => m.evidenceFiles.length > 0)
      .map((m) => ({ campaign: c, milestone: m })),
  );

  return (
    <AppShell title="Dashboard" showBottomNav>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1 text-[12px] font-bold text-[var(--muted)]">
            <span className="h-2 w-2 rounded-full bg-[var(--lime)]" />
            <span>{currentUser.affiliation}</span>
          </div>
          <h1 className="mt-2.5 text-[32px] font-extrabold leading-[1.06] tracking-[-0.035em] lg:text-[38px]">
            Welcome back,{' '}
            {currentUser.name.startsWith('Dr. ') ||
            currentUser.name.startsWith('Prof. ')
              ? currentUser.name.split(' ').slice(0, 2).join(' ')
              : currentUser.name.split(' ')[0]}
          </h1>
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
            className="inline-flex min-h-[46px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 text-[14px] font-bold text-[var(--text)] hover:border-[var(--border-hover)]"
          >
            Profile &amp; wallet
          </Link>
        </div>
      </div>

      {/* Role KPI strip */}
      <section
        aria-label="Account metrics"
        className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        {role === 'backer' ? (
          <>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Locked in escrow
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {formatRs(totalBackedLkr)}
              </div>
              <div className="mt-1 text-[12px] text-[var(--lime)]">
                {backedCampaigns.length} active campaigns
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Votes open
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {openVotes.length}
              </div>
              <div className="mt-1 text-[12px] text-[var(--amber)]">
                Secret on Midnight
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Wallet balance
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {currentUser.balanceAda} tADA
              </div>
              <div className="mt-1 text-[12px] text-[var(--muted)]">
                {currentUser.walletProvider} · Preprod
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                ZK Nullifiers
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {currentUser.nullifiersUsed}
              </div>
              <div className="mt-1 text-[12px] text-[var(--periwinkle)]">
                1 backer = 1 vote
              </div>
            </div>
          </>
        ) : role === 'officer' ? (
          <>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Club track record
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {societyClub.deliveredCount} / {societyClub.totalProjectsCount}
              </div>
              <div className="mt-1 text-[12px] text-[var(--lime)]">
                Inherited on Cardano
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Live campaigns
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {officerCampaigns.length}
              </div>
              <div className="mt-1 text-[12px] text-[var(--muted)]">
                {societyClub.name}
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Total raised
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {societyClub.totalRaisedLabel}
              </div>
              <div className="mt-1 text-[12px] text-[var(--muted)]">
                0 refunds
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Open votes
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {openVotes.length}
              </div>
              <div className="mt-1 text-[12px] text-[var(--amber)]">
                Awaiting 60% quorum
              </div>
            </div>
          </>
        ) : role === 'advisor' ? (
          <>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Evidence reviews
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {advisorQueue.length}
              </div>
              <div className="mt-1 text-[12px] text-[var(--amber)]">
                Advisor co-sign
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Signed milestones
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {advisorQueue.filter((q) => q.milestone.advisorSigned).length}
              </div>
              <div className="mt-1 text-[12px] text-[var(--lime)]">
                Verified on-chain
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Active societies
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {Object.keys(clubs).length}
              </div>
              <div className="mt-1 text-[12px] text-[var(--muted)]">
                Faculty oversight
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Relayer guard
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                2-of-2
              </div>
              <div className="mt-1 text-[12px] text-[var(--periwinkle)]">
                Advisor + Relayer
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Escrow raised
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {formatRs(audit.raisedLkr)}
              </div>
              <div className="mt-1 text-[12px] text-[var(--muted)]">
                Encrypted to auditor key
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Released tranches
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {formatRs(audit.releasedLkr)}
              </div>
              <div className="mt-1 text-[12px] text-[var(--lime)]">
                Approved by vote
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Still locked
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {formatRs(audit.lockedLkr)}
              </div>
              <div className="mt-1 text-[12px] text-[var(--muted)]">
                Cardano Preprod
              </div>
            </div>
            <div className="proven-surface rounded-[24px] p-4">
              <div className="text-[12px] font-bold text-[var(--muted)]">
                Tracked clubs
              </div>
              <div className="mt-1 text-[26px] font-extrabold tracking-[-0.03em]">
                {Object.keys(clubs).length}
              </div>
              <div className="mt-1 text-[12px] text-[var(--periwinkle)]">
                Student Affairs
              </div>
            </div>
          </>
        )}
      </section>

      {/* Role-specific workspace */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_380px] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-5">
          {role === 'backer' ? (
            <>
              <section>
                <div className="flex items-center justify-between">
                  <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                    Your backed projects
                  </h2>
                  <Link
                    to="/"
                    className="text-[13px] font-bold text-[var(--lime)] hover:underline"
                  >
                    Browse all ›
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
                            <p className="mt-0.5 text-[13px] text-[var(--muted)]">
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

              {pendingRefund && pendingRefund.claimAmountLkr ? (
                <section className="proven-surface rounded-[24px] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[var(--coral-tint)] px-3 py-1 text-[12px] font-bold text-[var(--coral)]">
                      Refund available
                    </span>
                    <span className="text-[13px] text-[var(--muted)]">
                      Automatic escrow rule
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-[18px] font-extrabold">
                    {pendingRefund.title}
                  </h3>
                  <p className="mt-0.5 text-[14px] text-[var(--muted)]">
                    {pendingRefund.subtitle}
                  </p>
                  <button
                    type="button"
                    onClick={() => claimRefund(pendingRefund.id)}
                    className="mt-3.5 flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[15px] font-extrabold text-[var(--lime-ink)]"
                  >
                    Claim {formatRs(pendingRefund.claimAmountLkr)}
                  </button>
                </section>
              ) : null}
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
                  className="text-[13px] font-bold text-[var(--lime)] hover:underline"
                >
                  Public record ›
                </Link>
              </div>
              <ul className="mt-3 flex flex-col gap-3">
                {officerCampaigns.map((campaign) => {
                  const nextMilestone =
                    campaign.milestones.find((m) => m.status !== 'released') ??
                    campaign.milestones[0];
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
                          <div className="mt-1 text-[13px] text-[var(--muted)]">
                            {formatRs(campaign.raisedLkr)} of{' '}
                            {formatRs(campaign.goalLkr)} · {campaign.backersCount}{' '}
                            backers
                          </div>
                        </div>
                        <Link
                          to={`/campaigns/${campaign.id}/milestones/${nextMilestone.id}/submit`}
                          className="inline-flex min-h-[40px] items-center rounded-full bg-[var(--lime)] px-4 text-[13px] font-extrabold text-[var(--lime-ink)]"
                        >
                          Submit M{nextMilestone.number} proof ›
                        </Link>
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
                Verify milestone receipts before backers vote and before
                relayers release funds on Cardano.
              </p>
              <ul className="mt-3.5 flex flex-col gap-3">
                {advisorQueue.map(({ campaign, milestone }) => (
                  <li
                    key={`${campaign.id}-${milestone.id}`}
                    className="proven-surface rounded-[24px] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-[12px] font-bold text-[var(--muted)]">
                          {campaign.clubName} · {campaign.title}
                        </div>
                        <div className="mt-1 text-[18px] font-extrabold">
                          Milestone {milestone.number}: {milestone.title}
                        </div>
                        <div className="font-mono-code mt-1 text-[13px] text-[var(--muted)]">
                          Fingerprint {milestone.evidenceFingerprint ?? '9f3a…7c21'} ·{' '}
                          {milestone.evidenceFiles.length}{' '}
                          {milestone.evidenceFiles.length === 1 ? 'file' : 'files'} ·{' '}
                          {formatRs(milestone.amountLkr)}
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
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {role === 'auditor' ? (
            <section className="proven-surface rounded-[24px] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                    University society ledger
                  </h2>
                  <p className="mt-1 text-[14px] text-[var(--muted)]">
                    View decrypted backer totals and milestone releases across
                    all registered societies.
                  </p>
                </div>
                <Link
                  to="/auditor"
                  className="inline-flex min-h-[44px] flex-none items-center rounded-full bg-[var(--lime)] px-4 text-[13px] font-extrabold text-[var(--lime-ink)]"
                >
                  Open report ›
                </Link>
              </div>
              <ul className="mt-4 flex flex-col gap-2.5">
                {Object.values(clubs).map((club) => (
                  <li
                    key={club.id}
                    className="flex min-h-[56px] items-center justify-between rounded-[18px] bg-[var(--surface-2)] px-4"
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

        {/* Right summary rail */}
        <aside className="flex flex-col gap-4">
          <section className="proven-surface rounded-[24px] p-5">
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">
              Open milestone votes
            </h2>
            {openVotes.length === 0 ? (
              <p className="mt-2 text-[14px] text-[var(--muted)]">
                No active votes right now.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2.5">
                {openVotes.map(({ campaign, milestone }) => (
                  <li key={`${campaign.id}-${milestone.id}`}>
                    <Link
                      to={`/campaigns/${campaign.id}/milestones/${milestone.id}/vote`}
                      className="flex items-center justify-between gap-3 rounded-[18px] bg-[var(--surface-2)] p-3.5 transition-colors hover:bg-[var(--surface-3)]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-extrabold">
                          {milestone.title}
                        </div>
                        <div className="truncate text-[12px] text-[var(--muted)]">
                          {campaign.title}
                        </div>
                      </div>
                      <span className="flex-none rounded-full bg-[var(--amber-tint)] px-2.5 py-1 text-[12px] font-bold text-[var(--amber)]">
                        {milestone.voteSummary?.userVote ? 'Voted' : 'Vote ›'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <CalloutCard
            variant="midnight"
            icon="shield"
            title="Midnight privacy active"
          >
            Your voting commitment is isolated from your public Cardano
            transactions. Only aggregate counts are revealed.
          </CalloutCard>
        </aside>
      </div>
    </AppShell>
  );
}
