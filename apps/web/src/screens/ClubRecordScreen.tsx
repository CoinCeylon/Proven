import { useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { RouteMessage } from '@/components/RouteMessage';
import { CopyButton } from '@/components/CopyButton';
import { CheckIcon, ChevronLeftIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

export function ClubRecordScreen() {
  const { clubId } = useParams();
  const { audit, campaigns, clubs, role } = useAppState();
  const explorerDialogRef = useRef<HTMLDialogElement>(null);

  const club = clubId && Object.hasOwn(clubs, clubId) ? clubs[clubId] : undefined;
  if (!club) {
    return <RouteMessage title="Club unavailable" message="This link does not match a club record." />;
  }

  const clubCampaigns = campaigns.filter((item) => item.clubId === club.id);
  const canOpenAudit = (role === 'auditor' || role === 'advisor') &&
    clubCampaigns.some((item) => item.id === audit.campaignId);
  const segments = Array.from(
    { length: Math.max(club.totalProjectsCount, 1) },
    (_, index) => ({
      id: `club-seg-${index}`,
      sharePercent: 1,
      status: (index < club.deliveredCount ? 'released' : 'failed') as
        | 'released'
        | 'failed',
    }),
  );

  return (
    <AppShell title={club.name} hideMobileBrandHeader>
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-1 font-bold text-[var(--muted)] hover:text-[var(--text)]"
        >
          <ChevronLeftIcon /> All projects
        </Link>
        {canOpenAudit ? (
          <Link
            to="/auditor"
            className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 text-[13px] font-bold text-[var(--muted)] hover:text-[var(--text)]"
          >
            Auditor view
          </Link>
        ) : null}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:mt-6 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div>
          <div className="flex items-center gap-4">
            <div
              aria-hidden="true"
              className="flex h-[72px] w-[72px] flex-none items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-3)] text-[26px] font-extrabold tracking-[-0.03em]"
            >
              {club.initials}
            </div>
            <div>
              <h1 className="text-[32px] font-extrabold leading-[1.05] tracking-[-0.035em]">
                {club.name}
              </h1>
              <div className="mt-1 text-[14px] text-[var(--muted)]">
                {club.facultyLine}
              </div>
              <div className="mt-1.5 inline-flex rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--muted)]">
                {club.committeeTerm}
              </div>
            </div>
          </div>

          <section className="proven-surface mt-6 rounded-2xl border border-[var(--border-subtle)] p-5">
            <div className="text-[13px] font-semibold text-[var(--muted)]">
              Track record
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[44px] font-extrabold leading-none tracking-[-0.04em]">
                {club.deliveredCount} of {club.totalProjectsCount}
              </span>
              <span className="text-[16px] font-bold text-[var(--muted)]">
                projects delivered
              </span>
            </div>
            <MilestoneBar
              milestones={segments}
              ariaLabel={`${club.deliveredCount} of ${club.totalProjectsCount} projects delivered`}
              className="mt-4"
            />
          </section>

          <div className="mt-3 flex gap-2">
            <div className="flex-1 border-b border-[var(--border-subtle)] px-3 py-3.5">
              <b className="block text-[22px] font-extrabold tracking-[-0.02em]">
                {club.totalRaisedLabel}
              </b>
              <span className="text-[13px] text-[var(--muted)]">raised</span>
            </div>
            <div className="flex-1 border-b border-[var(--border-subtle)] px-3 py-3.5">
              <b className="block text-[22px] font-extrabold tracking-[-0.02em]">
                {club.refundsCount}
              </b>
              <span className="text-[13px] text-[var(--muted)]">refunds</span>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">{club.committeeLine}</p>
        </div>

        <div>
          <section className="mb-6">
            <h2 className="text-xl font-extrabold tracking-tight">Current campaigns</h2>
            {clubCampaigns.length ? (
              <ul className="mt-2 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {clubCampaigns.map((campaign) => (
                  <li key={campaign.id}>
                    <Link
                      to={`/campaigns/${campaign.id}`}
                      className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 rounded-lg px-2 py-2 font-bold hover:bg-[var(--surface)]"
                    >
                      <span>{campaign.title}</span>
                      <span className="text-sm font-semibold text-[var(--muted)]">{formatRs(campaign.raisedLkr)} raised</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[var(--muted)]">There are no current campaigns for this club.</p>
            )}
          </section>
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
            Past projects
          </h2>
          <ul className="mt-3 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {club.pastProjects.map((project) => (
              <li
                key={project.id}
                className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-2 py-3"
              >
                <div>
                  <span className="block text-[16px] font-extrabold">
                    {project.title}
                  </span>
                  <span className="text-[12px] text-[var(--muted)]">
                    {project.year} · {project.raisedLabel}
                  </span>
                </div>
                {project.status === 'Delivered' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--lime-tint)] px-3 py-1 text-[13px] font-bold text-[var(--lime)]">
                    <CheckIcon width={15} height={15} />
                    Delivered
                  </span>
                ) : (
                  <span className="rounded-full bg-[var(--coral-tint)] px-3 py-1 text-[13px] font-bold text-[var(--coral)]">
                    Refunded
                  </span>
                )}
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => explorerDialogRef.current?.showModal()}
            className="font-mono-code mt-6 inline-flex min-h-[48px] cursor-pointer items-center text-[14px] text-[var(--lime)] hover:underline"
          >
            View sample verification details
          </button>
        </div>
      </div>

      <dialog
        ref={explorerDialogRef}
        className="proven-dialog"
        aria-labelledby="explorer-title"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="explorer-title" className="text-[20px] font-extrabold">
            Sample verification record
          </h2>
          <form method="dialog">
            <button
              type="submit"
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-[var(--surface-2)] px-3 text-[14px] font-bold text-[var(--text)]"
            >
              Close
            </button>
          </form>
        </div>
        <p className="mt-2 text-[14px] text-[var(--muted)]">
          Example of a club track-record token for Cardano Preprod.
        </p>
        <dl className="mt-3 flex flex-col gap-3 rounded-[20px] bg-[var(--bg)] p-4 text-[13px]">
          <div>
            <dt className="text-[var(--muted)]">Policy ID</dt>
            <dd className="mt-1 flex items-center justify-between gap-2">
              <code className="font-mono-code text-[var(--lime)]">
                {club.policyId}
              </code>
              <CopyButton value={club.policyId} label="Copy CIP-68 policy ID" />
            </dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Reference NFT (100)</dt>
            <dd className="font-mono-code mt-0.5 text-[var(--text)]">
              proven_club_{club.id}_record
            </dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Delivered / Total</dt>
            <dd className="font-mono-code mt-0.5 text-[var(--text)]">
              {club.deliveredCount} / {club.totalProjectsCount}
            </dd>
          </div>
        </dl>
      </dialog>
    </AppShell>
  );
}
