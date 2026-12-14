import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { RouteMessage } from '@/components/RouteMessage';
import { CopyButton } from '@/components/CopyButton';
import { EvidenceDownload } from '@/components/EvidenceDownload';
import {
  CheckIcon,
  ChevronLeftIcon,
  FileIcon,
  ImageIcon,
} from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import type { Campaign, Milestone, VoteChoice, VoteSummary } from '@/data/types';
import { formatRs, shortFingerprint } from '@/lib/format';
import { castLiveVote, liveVotingEnabled, tallyPercents } from '@/lib/midnightVote';
import { useAppState } from '@/state/useAppState';

export function MilestoneVoteScreen() {
  const { id, milestoneId } = useParams();
  const { campaigns } = useAppState();
  const campaign = campaigns.find((item) => item.id === id);
  const milestone = campaign?.milestones.find((item) => item.id === milestoneId);

  if (!campaign || !milestone) {
    return <RouteMessage title="Milestone unavailable" message="This vote link does not match a milestone." returnTo="/votes" returnLabel="Browse votes" />;
  }

  if (milestone.status !== 'voting' || !milestone.voteSummary) {
    return (
      <RouteMessage
        title="Voting is unavailable"
        message={`${milestone.title} has no open ballot.`}
        returnTo={`/campaigns/${campaign.id}`}
        returnLabel="View campaign"
      />
    );
  }

  return <Ballot key={milestone.id} campaign={campaign} milestone={milestone} summary={milestone.voteSummary} />;
}

function Ballot({ campaign, milestone, summary }: { campaign: Campaign; milestone: Milestone; summary: VoteSummary }) {
  const { castVote, currentUser } = useAppState();
  const eligible = currentUser?.role === 'backer' && campaign.userBackedLkr > 0;
  const [choice, setChoice] = useState<VoteChoice | null>(null);
  const [proving, setProving] = useState<VoteChoice | null>(null);
  const [showFiles, setShowFiles] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleVote(choice: VoteChoice) {
    if (!eligible || proving) return;
    setProving(choice);
    setVoteError(null);
    if (liveVotingEnabled) {
      try {
        const status = await castLiveVote(campaign.id, milestone.id, choice);
        castVote(campaign.id, milestone.id, choice, { ...tallyPercents(status), proofRef: status.proofRef });
      } catch (e) {
        setVoteError(e instanceof Error ? e.message : 'The vote could not be submitted. Please try again.');
      } finally {
        setProving(null);
      }
      return;
    }
    timerRef.current = window.setTimeout(() => {
      castVote(campaign.id, milestone.id, choice);
      setProving(null);
    }, 220);
  }

  return (
    <AppShell
      title={`Milestone ${milestone.number} vote`}
      hideMobileBrandHeader
    >
      <div className="desktop-flow-header flex items-center gap-3.5">
        <Link
          to={`/campaigns/${campaign.id}`}
          aria-label="Back to campaign"
          className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97]"
        >
          <ChevronLeftIcon />
        </Link>
        <div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] lg:text-[28px]">
            Milestone {milestone.number} vote
          </h1>
          <div className="mt-0.5 text-[14px] text-[var(--muted)]">
            {campaign.title}
          </div>
        </div>
      </div>

      <div className="desktop-flow-grid mt-5 grid grid-cols-1 gap-6">
        <section className="desktop-flow-panel proven-surface rounded-[28px] p-5">
          <MilestoneBar
            milestones={campaign.milestones}
            ariaLabel={`Milestone ${milestone.number} of ${campaign.milestones.length}, open for voting`}
          />
          <h2 className="mt-4 text-[30px] font-extrabold leading-[1.05] tracking-[-0.035em] lg:text-[34px]">
            {milestone.title}
          </h2>
          <div className="mt-1.5 text-[15px] text-[var(--muted)]">
            Releases {milestone.sharePercent}% ·{' '}
            <b className="text-[var(--text)]">{formatRs(milestone.amountLkr)}</b>
          </div>

          <p className="mt-1.5 text-sm text-[var(--muted)]">
            {summary.closesInLabel}. Approval requires {summary.thresholdPercent}%.
          </p>
          <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[14px] font-semibold text-[var(--muted)]">
                Evidence fingerprint
              </div>
              <button
                type="button"
                aria-expanded={showFiles}
                onClick={() => setShowFiles((v) => !v)}
                disabled={milestone.evidenceFiles.length === 0}
                className="min-h-11 cursor-pointer text-[14px] font-bold text-[var(--lime)] hover:underline"
              >
                {showFiles ? 'Hide files' : 'Inspect files'}
              </button>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span className="font-mono-code text-[15px]">
                {milestone.evidenceFingerprint ? shortFingerprint(milestone.evidenceFingerprint) : 'No fingerprint'}{' '}
                <span className="font-sans font-medium text-[var(--muted)]">
                  · {milestone.evidenceFiles.length} files
                </span>
              </span>
              {milestone.evidenceFingerprint ? (
                <CopyButton value={milestone.evidenceFingerprint} label="Copy evidence fingerprint" />
              ) : null}
            </div>

            {showFiles && milestone.evidenceFiles.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2">
                {milestone.evidenceFiles.map((file) => (
                  <li
                    key={file.id}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-[var(--bg)] px-3 py-2 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-[var(--muted)]">
                        {file.kind === 'image' ? (
                          <ImageIcon width={16} height={16} />
                        ) : (
                          <FileIcon width={16} height={16} />
                        )}
                      </span>
                      <span className="min-w-0 break-words font-semibold">
                        {file.name}
                      </span>
                    </span>
                    <div className="flex flex-wrap items-center gap-x-3">
                      <span className="font-mono-code text-[13px] text-[var(--muted)]">{shortFingerprint(file.fingerprint)}</span>
                      <EvidenceDownload evidence={file} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}

            {milestone.advisorSigned ? (
              <div className="mt-3 flex items-center gap-2 text-[14px] font-bold text-[var(--lime)]">
                <CheckIcon width={18} height={18} />
                <span>Signed by the staff advisor</span>
              </div>
            ) : (
              <div className="mt-3 text-[14px] font-bold text-[var(--amber)]">
                Awaiting staff advisor signature
              </div>
            )}
          </div>
        </section>

        <div className="desktop-flow-panel desktop-ballot-choice">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
            Your choice
          </h2>

          {proving ? (
            <section
              role="status"
              aria-live="polite"
              className="proven-midnight-surface mt-3 flex items-center gap-3.5 rounded-[24px] p-5"
            >
              <progress
                aria-label="Recording vote"
                className="loading-spinner flex-none"
              />
              <div>
                <div className="text-[15px] font-extrabold text-[var(--periwinkle)]">
                  Recording vote…
                </div>
                <div className="text-[14px] text-[var(--muted)]">
                  Saving your{' '}
                  {proving === 'approve' ? 'Approve' : 'Reject'} ballot
                  {liveVotingEnabled ? ' · about 30 seconds' : ''}
                </div>
              </div>
            </section>
          ) : summary.userVote ? (
            <section
              role="status"
              aria-live="polite"
              className="proven-midnight-surface mt-3 rounded-[24px] p-5"
            >
              <div className="flex items-center gap-2 text-[16px] font-extrabold text-[var(--periwinkle)]">
                <CheckIcon width={18} height={18} />
                <span>Vote recorded</span>
              </div>
              <p className="mt-1.5 text-[14px] leading-[1.4] text-[var(--muted)]">
                Your{' '}
                <b className="text-[var(--text)]">
                  {summary.userVote === 'approve' ? 'Approve' : 'Reject'}
                </b>{' '}
                ballot was added to the tally.
              </p>
              {summary.proofId ? (
                <div className="mt-2 flex items-center gap-2 text-[13px] text-[var(--muted)]">
                  <span>
                    Receipt{' '}
                    <code className="font-mono-code text-[var(--text)]">
                      {summary.proofId}
                    </code>
                  </span>
                  <CopyButton
                    value={summary.proofId}
                    label="Copy receipt ID"
                  />
                </div>
              ) : null}
              <div className="mt-4 flex gap-2.5">
                <Link
                  to="/updates"
                  className="flex h-12 flex-1 items-center justify-center rounded-full bg-[var(--lime)] text-[15px] font-extrabold text-[var(--lime-ink)]"
                >
                  Back to Updates
                </Link>
                <Link
                  to={`/campaigns/${campaign.id}`}
                  className="flex h-12 flex-1 items-center justify-center rounded-full bg-[var(--surface-2)] text-[15px] font-bold text-[var(--text)]"
                >
                  Campaign
                </Link>
              </div>
            </section>
          ) : !eligible ? (
            <p className="mt-3 text-[var(--muted)]">Only contributors to this project can cast a vote.</p>
          ) : choice ? (
            <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
              <p className="text-sm text-[var(--muted)]">
                You selected <strong className="text-[var(--text)]">{choice}</strong> for {milestone.title}.
                This records a test vote.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => handleVote(choice)} className="desktop-flow-action min-h-11 rounded-xl bg-[var(--lime)] px-4 font-bold text-[var(--lime-ink)]">
                  Cast vote
                </button>
                <button type="button" onClick={() => setChoice(null)} className="min-h-11 rounded-xl bg-[var(--surface-2)] px-4 font-bold">
                  Change choice
                </button>
              </div>
            </div>
          ) : (
            <>
            {voteError ? (
              <p
                role="alert"
                className="mt-3 rounded-[20px] bg-[color-mix(in_srgb,var(--coral)_14%,transparent)] px-4 py-3 text-[14px] font-semibold text-[var(--coral)]"
              >
                {voteError}
              </p>
            ) : null}
            <div className="mt-3 flex gap-2.5">
              <button
                type="button"
                onClick={() => setChoice('approve')}
                className="desktop-flow-action flex h-[58px] flex-1 cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => setChoice('reject')}
                className="desktop-flow-action flex h-[58px] flex-1 cursor-pointer items-center justify-center rounded-full bg-transparent text-[17px] font-extrabold text-[var(--coral)] shadow-[inset_0_0_0_2px_var(--coral)] transition-transform active:scale-[0.97]"
              >
                Reject
              </button>
            </div>
            </>
          )}

          <div className="mt-[22px] flex items-baseline justify-between">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
              Tally
            </h2>
            <span className="text-[14px] font-semibold text-[var(--muted)]">
              Simulated
            </span>
          </div>

          <div
            role="img"
            aria-label={`Approve ${summary.approvePercent} percent, reject ${summary.rejectPercent} percent, not voted ${summary.notVotedPercent} percent`}
            className="mt-3 flex h-3 gap-[3px]"
          >
            <i
              style={{ flexGrow: Math.max(summary.approvePercent, 1) }}
              className="block rounded-[6px] bg-[var(--lime)]"
            />
            <i
              style={{ flexGrow: Math.max(summary.rejectPercent, 1) }}
              className="block rounded-[6px] bg-[var(--coral)]"
            />
            <i
              style={{ flexGrow: Math.max(summary.notVotedPercent, 1) }}
              className="block rounded-[6px] bg-[var(--surface-3)]"
            />
          </div>

          <div className="mt-2.5 flex justify-between text-[14px] font-bold">
            <span className="text-[var(--lime)]">
              Approve {summary.approvePercent}%
            </span>
            <span className="text-[var(--coral)]">
              Reject {summary.rejectPercent}%
            </span>
            <span className="text-[var(--muted)]">
              Not voted {summary.notVotedPercent}%
            </span>
          </div>

          <div className="mt-2 text-[14px] text-[var(--muted)]">
            {summary.closesInLabel} · needs {summary.thresholdPercent}% to release
          </div>
        </div>
      </div>
    </AppShell>
  );
}
