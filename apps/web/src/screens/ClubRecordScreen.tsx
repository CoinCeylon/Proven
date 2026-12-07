import { useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { RouteMessage } from '@/components/RouteMessage';
import { CalloutCard } from '@/components/CalloutCard';
import { CopyButton } from '@/components/CopyButton';
import { CheckIcon, ChevronLeftIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import { useAppState } from '@/state/useAppState';

export function ClubRecordScreen() {
  const { clubId } = useParams();
  const { clubs, role } = useAppState();
  const explorerDialogRef = useRef<HTMLDialogElement>(null);

  const club = clubId && Object.hasOwn(clubs, clubId) ? clubs[clubId] : undefined;
  if (!club) {
    return <RouteMessage title="Club unavailable" message="This link does not match a club record." />;
  }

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
          to="/campaigns/compsoc-hackathon-2027"
          aria-label="Back"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97] md:w-auto md:gap-2 md:px-4"
        >
          <ChevronLeftIcon />
          <span className="hidden text-[14px] font-bold md:inline">
            Back to campaign
          </span>
        </Link>
        {role === 'auditor' || role === 'advisor' ? (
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

          <section className="proven-surface mt-6 rounded-[28px] p-5">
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

          <div className="mt-2.5 flex gap-2">
            <div className="proven-surface flex-1 rounded-[22px] px-3 py-3.5">
              <b className="block text-[22px] font-extrabold tracking-[-0.02em]">
                {club.totalProjectsCount}
              </b>
              <span className="text-[13px] text-[var(--muted)]">projects</span>
            </div>
            <div className="proven-surface flex-1 rounded-[22px] px-3 py-3.5">
              <b className="block text-[22px] font-extrabold tracking-[-0.02em]">
                {club.totalRaisedLabel}
              </b>
              <span className="text-[13px] text-[var(--muted)]">raised</span>
            </div>
            <div className="proven-surface flex-1 rounded-[22px] px-3 py-3.5">
              <b className="block text-[22px] font-extrabold tracking-[-0.02em]">
                {club.refundsCount}
              </b>
              <span className="text-[13px] text-[var(--muted)]">refunds</span>
            </div>
          </div>

          <CalloutCard variant="cardano" icon="lock" className="mt-2.5">
            {club.committeeLine}
          </CalloutCard>
        </div>

        <div>
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
            Past projects
          </h2>
          <ul className="mt-3 flex flex-col gap-2.5">
            {club.pastProjects.map((project) => (
              <li
                key={project.id}
                className="proven-surface flex min-h-[64px] items-center justify-between gap-3 rounded-[22px] px-[18px] py-3"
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
