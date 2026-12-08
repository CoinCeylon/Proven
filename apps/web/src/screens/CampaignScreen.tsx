import { Link, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { CopyButton } from '@/components/CopyButton';
import { CheckIcon, ChevronLeftIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import { StickyActionBar } from '@/components/StickyActionBar';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

export function CampaignScreen() {
  const { id } = useParams();
  const { campaigns, clubs, role, toggleAdvisorApproval } = useAppState();

  const campaign = campaigns.find((c) => c.id === id) ?? campaigns[0];
  const club = clubs[campaign.clubId];
  const fundedPercent = Math.min(
    100,
    Math.round((campaign.raisedLkr / campaign.goalLkr) * 100),
  );
  const votingMilestone = campaign.milestones.find((m) => m.status === 'voting');
  const nextSubmittableMilestone =
    campaign.milestones.find((m) => m.status === 'locked') ??
    campaign.milestones[0];

  return (
    <AppShell
      title={campaign.title}
      hideMobileBrandHeader
      hasMobileActionBar
    >
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/"
          aria-label="Back"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97] md:w-auto md:gap-2 md:px-4"
        >
          <ChevronLeftIcon />
          <span className="hidden text-[14px] font-bold md:inline">
            All campaigns
          </span>
        </Link>

        {role === 'officer' ? (
          <Link
            to={`/campaigns/${campaign.id}/milestones/${nextSubmittableMilestone.id}/submit`}
            className="inline-flex min-h-[44px] items-center rounded-full bg-[var(--surface-2)] px-4 text-[13px] font-bold text-[var(--lime)]"
          >
            Submit milestone ›
          </Link>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-y-5 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start lg:gap-x-8 lg:gap-y-6">
        <div className="lg:col-start-1 lg:row-start-1">
          <h1 className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.035em] lg:text-[38px]">
            {campaign.title}
          </h1>

          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <Link
              to={`/clubs/${campaign.clubId}`}
              className="-my-2 inline-flex min-h-[44px] items-center text-[15px] font-bold text-[var(--muted)] hover:text-[var(--text)]"
            >
              by {club ? club.name : campaign.clubName} ›
            </Link>
            {club && club.deliveredCount > 0 ? (
              <span className="inline-flex h-7 items-center gap-1.5 rounded-[14px] bg-[var(--lime-tint)] px-3 text-[13px] font-bold text-[var(--lime)]">
                <CheckIcon />
                {club.deliveredCount} of {club.totalProjectsCount} delivered
              </span>
            ) : null}
            <span className="inline-flex h-7 items-center rounded-[14px] bg-[var(--surface-2)] px-3 text-[13px] font-bold text-[var(--muted)]">
              {campaign.closesLabel}
            </span>
          </div>

          <p className="mt-3 text-[15px] leading-[1.5] text-[var(--muted)]">
            {campaign.description}
          </p>
        </div>

        <section
          aria-label="Funding progress"
          className="proven-surface rounded-[28px] p-5 lg:col-start-2 lg:row-start-1 lg:p-6"
        >
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-[38px] font-extrabold leading-none tracking-[-0.035em]">
              {formatRs(campaign.raisedLkr)}
            </div>
            <span className="rounded-full bg-[var(--lime-tint)] px-2.5 py-1 text-[12px] font-extrabold text-[var(--lime)]">
              {fundedPercent}%
            </span>
          </div>
          <div className="mt-1.5 text-[14px] text-[var(--muted)]">
            raised of {formatRs(campaign.goalLkr)} · {campaign.backersCount}{' '}
            backers
          </div>
          <progress
            className="proven-progress mt-3.5"
            value={fundedPercent}
            max={100}
            aria-label={`Funded ${fundedPercent} percent`}
          />

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5 text-[12px]">
            <span className="text-[var(--muted)]">Escrow script</span>
            <span className="flex items-center gap-1.5">
              <code className="font-mono-code text-[var(--text)]">
                {campaign.escrowAddress.slice(0, 14)}…
                {campaign.escrowAddress.slice(-4)}
              </code>
              <CopyButton
                value={campaign.escrowAddress}
                label="Copy escrow script address"
              />
            </span>
          </div>
        </section>

        <section className="lg:col-start-1 lg:row-start-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
              Milestones
            </h2>
            <span className="text-[13px] font-semibold text-[var(--muted)]">
              Released only after a vote
            </span>
          </div>

          <MilestoneBar
            milestones={campaign.milestones}
            ariaLabel={
              votingMilestone
                ? `Milestones: ${campaign.milestones.map((m) => `${m.sharePercent}%`).join(', ')}. Milestone ${votingMilestone.number} is open for voting.`
                : `Milestones: ${campaign.milestones.map((m) => `${m.sharePercent}%`).join(', ')}.`
            }
            className="mt-3"
          />

          <ul className="mt-3 flex flex-col gap-2.5">
            {campaign.milestones.map((milestone) => {
              const isVoting = milestone.status === 'voting';
              const isReleased = milestone.status === 'released';
              const rowContent = (
                <>
                  <span
                    className={`flex h-9 w-9 flex-none items-center justify-center rounded-full text-[15px] font-extrabold ${
                      isVoting
                        ? 'bg-[var(--amber)] text-[var(--lime-ink)]'
                        : isReleased
                          ? 'bg-[var(--lime)] text-[var(--lime-ink)]'
                          : 'bg-[var(--surface-3)] text-[var(--muted)]'
                    }`}
                  >
                    {milestone.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-extrabold">
                      {milestone.title}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[var(--muted)]">
                      {milestone.sharePercent}% · {formatRs(milestone.amountLkr)}
                      {milestone.deadlineLabel
                        ? ` · ${milestone.deadlineLabel}`
                        : ''}
                    </span>
                  </span>
                  {isVoting ? (
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-[14px] bg-[var(--amber-tint)] px-3 text-[13px] font-bold text-[var(--amber)]">
                      <i
                        aria-hidden="true"
                        className="pulse-vote h-[7px] w-[7px] rounded-full bg-[var(--amber)]"
                      />
                      Voting
                    </span>
                  ) : isReleased ? (
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-[14px] bg-[var(--lime-tint)] px-3 text-[13px] font-bold text-[var(--lime)]">
                      <CheckIcon />
                      Released
                    </span>
                  ) : (
                    <span className="inline-flex h-7 items-center rounded-[14px] bg-[var(--surface-2)] px-3 text-[13px] font-bold text-[var(--muted)]">
                      Locked
                    </span>
                  )}
                </>
              );

              return (
                <li key={milestone.id}>
                  <div className="proven-surface rounded-[24px]">
                    {isVoting ? (
                      <Link
                        to={`/campaigns/${campaign.id}/milestones/${milestone.id}/vote`}
                        className="flex min-h-[70px] items-center gap-3 rounded-[24px] px-4 py-2.5 transition-colors hover:bg-[rgba(255,255,255,0.03)] active:scale-[0.99]"
                      >
                        {rowContent}
                      </Link>
                    ) : (
                      <div className="flex min-h-[70px] items-center gap-3 px-4 py-2.5">
                        {rowContent}
                      </div>
                    )}

                    {role === 'advisor' && milestone.evidenceFiles.length > 0 ? (
                      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-2.5 text-[13px]">
                        <span className="text-[var(--muted)]">
                          {milestone.evidenceFiles.length} evidence files
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            toggleAdvisorApproval(campaign.id, milestone.id)
                          }
                          className="min-h-[34px] cursor-pointer rounded-full bg-[var(--lime-tint)] px-3 font-bold text-[var(--lime)]"
                        >
                          {milestone.advisorSigned
                            ? '✓ Advisor signed'
                            : 'Co-sign evidence'}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="lg:col-start-2 lg:row-start-2 lg:rounded-[28px] lg:border lg:border-[var(--border-subtle)] lg:bg-[var(--surface)] lg:p-6">
          <div className="mb-3 flex items-center justify-between text-[13px]">
            <span className="text-[var(--muted)]">Staff advisor</span>
            <span className="font-bold text-[var(--text)]">
              {campaign.advisorName}
            </span>
          </div>

          <CalloutCard variant="cardano" icon="lock">
            Money is locked on Cardano. If a milestone fails, backers are
            refunded automatically.
          </CalloutCard>

          <StickyActionBar>
            <Link
              to={`/campaigns/${campaign.id}/back`}
              className="flex h-[58px] w-full items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
            >
              Back this project
            </Link>
          </StickyActionBar>

          {role === 'officer' || role === 'auditor' || role === 'advisor' ? (
            <div className="mt-3 flex items-center justify-between px-1">
              {role === 'officer' ? (
                <Link
                  to={`/campaigns/${campaign.id}/milestones/${nextSubmittableMilestone.id}/submit`}
                  className="inline-flex min-h-[44px] items-center text-[13px] font-bold text-[var(--muted)] hover:text-[var(--text)]"
                >
                  Submit milestone proof ›
                </Link>
              ) : (
                <span />
              )}
              {role === 'auditor' || role === 'advisor' ? (
                <Link
                  to="/auditor"
                  className="inline-flex min-h-[44px] items-center text-[13px] font-bold text-[var(--muted)] hover:text-[var(--text)]"
                >
                  Audit ledger ›
                </Link>
              ) : null}
            </div>
          ) : null}
        </aside>
      </div>
    </AppShell>
  );
}
