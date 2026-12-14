import { Link, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CopyButton } from '@/components/CopyButton';
import { EscrowSignCard } from '@/components/EscrowSignCard';
import { FundingProgress } from '@/components/FundingProgress';
import { ChevronLeftIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import { RouteMessage } from '@/components/RouteMessage';
import { StickyActionBar } from '@/components/StickyActionBar';
import type { MilestoneStatus } from '@/data/types';
import { explorerTxUrl } from '@/lib/cardano/escrow';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

const milestoneLabels: Record<MilestoneStatus, { label: string; color: string }> = {
  voting: { label: 'Vote open', color: 'text-[var(--amber)]' },
  released: { label: 'Funds released', color: 'text-[var(--lime)]' },
  locked: { label: 'Funds locked', color: 'text-[var(--muted)]' },
  failed: { label: 'Milestone failed', color: 'text-[var(--coral)]' },
};

export function CampaignScreen() {
  const { id } = useParams();
  const { campaigns, clubs, currentUser, role, toggleAdvisorApproval } = useAppState();
  const campaign = campaigns.find((item) => item.id === id);

  if (!campaign) {
    return <RouteMessage title="Campaign unavailable" message="This link does not match a campaign." />;
  }

  const club = clubs[campaign.clubId];
  const canEdit = role === 'officer' && currentUser?.clubId === campaign.clubId;
  const isLive = !campaign.approval || campaign.approval === 'live';
  const releasedCount = campaign.milestones.filter((milestone) => milestone.status === 'released').length;
  const votingCount = campaign.milestones.filter((milestone) => milestone.status === 'voting').length;

  return (
    <AppShell title={campaign.title} hideMobileBrandHeader hasMobileActionBar>
      <Link to="/" className="inline-flex min-h-11 items-center gap-1 font-bold text-[var(--muted)] hover:text-[var(--text)]">
        <ChevronLeftIcon /> All projects
      </Link>

      <div className="campaign-workspace">
        <header className="campaign-heading mt-2 border-b border-[var(--border-subtle)] pb-4 md:mt-3 md:pb-6">
          <h1 className="max-w-4xl text-4xl font-extrabold leading-[1.03] tracking-tight lg:text-5xl">
            {campaign.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4">
            <Link to={`/clubs/${campaign.clubId}`} className="inline-flex min-h-11 items-center font-bold text-[var(--lime)] hover:underline">
              {club?.name ?? campaign.clubName}
            </Link>
            {club?.totalProjectsCount ? (
              <span className="text-sm text-[var(--muted)]">
                {club.deliveredCount} of {club.totalProjectsCount} past projects delivered
              </span>
            ) : null}
          </div>
          <p className="mt-1 max-w-2xl text-base leading-relaxed text-[var(--muted)]">{campaign.description}</p>
        </header>

        <div className="campaign-content mt-4 grid items-start gap-5 md:mt-6 md:grid-cols-[minmax(0,1fr)_minmax(255px,1fr)]">
          <aside className="campaign-funding rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 md:sticky md:top-24 md:col-start-2 md:row-start-1">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
              <h2 className="text-lg font-bold">Funding</h2>
              <span className="text-sm text-[var(--muted)]">{campaign.closesLabel}</span>
            </div>
            <FundingProgress campaign={campaign} prominent />
            {campaign.userBackedLkr > 0 ? (
              <p className="mt-3 text-sm font-bold text-[var(--periwinkle)]">You contributed {formatRs(campaign.userBackedLkr)}</p>
            ) : null}
            {isLive ? (
              <StickyActionBar>
                <Link
                  to={`/campaigns/${campaign.id}/back`}
                  className="flex min-h-[52px] items-center justify-center rounded-xl bg-[var(--lime)] px-4 text-center font-extrabold text-[var(--lime-ink)]"
                >
                  Contribute to this project
                </Link>
              </StickyActionBar>
            ) : (
              <div role="status" className="mt-4 rounded-xl bg-[var(--surface-2)] p-4 text-sm">
                {campaign.approval === 'pending' ? (
                  <>
                    <p className="font-extrabold">Waiting for advisor approval</p>
                    <p className="mt-1 text-[var(--muted)]">
                      {campaign.advisorName} checks the goal, milestones and deadlines. Contributors can see it once it is approved.
                    </p>
                    {role === 'advisor' ? (
                      <Link to="/approvals" className="mt-2 inline-flex min-h-11 items-center font-bold text-[var(--lime)] hover:underline">
                        Review in Approvals
                      </Link>
                    ) : null}
                    <EscrowSignCard campaign={campaign} />
                  </>
                ) : (
                  <>
                    <p className="font-extrabold text-[var(--coral)]">Not approved by the advisor</p>
                    {campaign.reviewNote ? <p className="mt-1 break-words text-[var(--muted)]">“{campaign.reviewNote}”</p> : null}
                  </>
                )}
              </div>
            )}

            <section className="campaign-payment-status hidden lg:block" aria-labelledby="campaign-payment-heading">
              <h3 id="campaign-payment-heading" className="text-base font-extrabold">Milestone payments</h3>
              <MilestoneBar
                milestones={campaign.milestones}
                ariaLabel="Milestone payment allocation"
                className="mt-3"
              />
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-[var(--muted)]">Released</dt>
                  <dd className="font-bold">{releasedCount} of {campaign.milestones.length}</dd>
                </div>
                <div>
                  <dt className="text-[var(--muted)]">In voting</dt>
                  <dd className="font-bold">{votingCount}</dd>
                </div>
              </dl>
            </section>
          </aside>

          <section className="campaign-timeline md:col-start-1 md:row-start-1">
            <h2 className="text-2xl font-extrabold tracking-tight">Milestone timeline</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">Contributors vote before each milestone payment is released.</p>
            <ol className="campaign-milestones mt-4 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {campaign.milestones.map((milestone) => {
                const { label, color } = milestoneLabels[milestone.status];
                const awaitingVote = milestone.status === 'locked' && milestone.advisorSigned;

                return (
                  <li key={milestone.id} data-milestone-status={milestone.status} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 py-4">
                    <span aria-hidden="true" className={`campaign-milestone-number flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--surface-2)] font-bold ${color}`}>
                      {milestone.number}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <h3 className="text-lg font-extrabold">{milestone.title}</h3>
                        <span className={`text-sm font-bold ${color}`}>{label}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--muted)]">
                        <span className="font-bold text-[var(--text)]">{formatRs(milestone.amountLkr)}</span>
                        <span>{milestone.sharePercent}% of goal</span>
                        {milestone.deadlineLabel ? <span>Due {milestone.deadlineLabel}</span> : null}
                      </div>
                      {milestone.status === 'voting' ? (
                        <Link
                          to={`/campaigns/${campaign.id}/milestones/${milestone.id}/vote`}
                          className="mt-1 inline-flex min-h-11 items-center font-bold text-[var(--lime)] hover:underline"
                        >
                          Review evidence and vote
                        </Link>
                      ) : null}
                      {milestone.status === 'locked' && canEdit ? (
                        <Link
                          to={`/campaigns/${campaign.id}/milestones/${milestone.id}/submit`}
                          className="mt-1 inline-flex min-h-11 items-center font-bold text-[var(--lime)] hover:underline"
                        >
                          {awaitingVote ? 'Prepare vote' : milestone.evidenceFiles.length ? 'Manage evidence' : 'Add evidence'}
                        </Link>
                      ) : null}
                      {role === 'advisor' && milestone.status === 'locked' && milestone.evidenceFiles.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => toggleAdvisorApproval(campaign.id, milestone.id)}
                          className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-[var(--surface-2)] px-3 font-bold text-[var(--lime)]"
                        >
                          {milestone.advisorSigned ? 'Withdraw approval' : 'Co-sign evidence'}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
            <details className="group mt-3 text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold text-[var(--muted)] hover:text-[var(--text)]">
                <ChevronLeftIcon className="-rotate-90 transition-transform group-open:rotate-90" width={16} height={16} /> Verification details
              </summary>
              <dl className="space-y-2 text-[var(--muted)]">
                <div>
                  <dt>Staff advisor</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[var(--text)]">{campaign.advisorName}</span>
                    <Link to="/advisors" className="text-[13px] font-bold text-[var(--periwinkle)] hover:underline">
                      Registered advisors ›
                    </Link>
                  </dd>
                </div>
                {campaign.escrowTxHash ? (
                  <div>
                    <dt>Escrow on Cardano Preprod</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <code className="font-mono-code text-[13px] text-[var(--text)]">{campaign.escrowAddress}</code>
                      <CopyButton value={campaign.escrowAddress} label="Copy escrow address" />
                      <a
                        href={explorerTxUrl(campaign.escrowTxHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[13px] font-bold text-[var(--periwinkle)] hover:underline"
                      >
                        Creation transaction ›
                      </a>
                    </dd>
                  </div>
                ) : (
                  <div>
                    <dt>Sample escrow address</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <code className="font-mono-code text-[13px] text-[var(--text)]">{campaign.escrowAddress}</code>
                      <CopyButton value={campaign.escrowAddress} label="Copy sample escrow address" />
                    </dd>
                  </div>
                )}
              </dl>
            </details>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
