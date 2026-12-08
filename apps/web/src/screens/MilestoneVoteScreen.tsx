import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { CopyButton } from '@/components/CopyButton';
import {
  CheckIcon,
  ChevronLeftIcon,
  FileIcon,
  ImageIcon,
} from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import type { VoteChoice } from '@/data/types';
import { formatRs, shortFingerprint } from '@/lib/format';
import { castLiveVote, liveVotingEnabled, tallyPercents } from '@/lib/midnightVote';
import { useAppState } from '@/state/useAppState';

export function MilestoneVoteScreen() {
  const { id, milestoneId } = useParams();
  const { campaigns, castVote } = useAppState();
  const [proving, setProving] = useState<VoteChoice | null>(null);
  const [showFiles, setShowFiles] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const campaign =
    campaigns.find((c) => c.id === id) ??
    campaigns.find((c) => c.milestones.some((m) => m.status === 'voting')) ??
    campaigns[0];

  const milestone =
    campaign.milestones.find((m) => m.id === milestoneId) ??
    campaign.milestones.find((m) => m.status === 'voting') ??
    campaign.milestones[0];

  const summary = milestone.voteSummary ?? {
    approvePercent: 64,
    rejectPercent: 11,
    notVotedPercent: 25,
    thresholdPercent: 60,
    closesInLabel: 'Closes in 2 days',
    userVote: null,
  };

  async function handleVote(choice: VoteChoice) {
    if (proving) return;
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
      <div className="flex items-center gap-3.5">
        <Link
          to={`/campaigns/${campaign.id}`}
          aria-label="Back"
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

      <div className="mt-5 grid grid-cols-1 gap-6 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <section className="proven-surface rounded-[28px] p-5 lg:p-6">
          <MilestoneBar
            milestones={campaign.milestones}
            ariaLabel={`Milestone ${milestone.number} of ${campaign.milestones.length}, open for voting`}
          />
          <div className="mt-4 text-[30px] font-extrabold leading-[1.05] tracking-[-0.035em] lg:text-[34px]">
            {milestone.title}
          </div>
          <div className="mt-1.5 text-[15px] text-[var(--muted)]">
            Releases {milestone.sharePercent}% ·{' '}
            <b className="text-[var(--text)]">{formatRs(milestone.amountLkr)}</b>
          </div>

          <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-[var(--muted)]">
                Evidence fingerprint
              </div>
              <button
                type="button"
                aria-expanded={showFiles}
                onClick={() => setShowFiles((v) => !v)}
                className="cursor-pointer text-[12px] font-bold text-[var(--lime)] hover:underline"
              >
                {showFiles ? 'Hide files' : 'Inspect files'}
              </button>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span className="font-mono-code text-[15px]">
                {milestone.evidenceFingerprint ?? '9f3a…7c21'}{' '}
                <span className="font-sans font-medium text-[var(--muted)]">
                  · {milestone.evidenceFiles.length || 2} files
                </span>
              </span>
              <CopyButton
                value={milestone.evidenceFingerprint ?? '9f3a…7c21'}
                label="Copy evidence fingerprint"
              />
            </div>

            {showFiles && milestone.evidenceFiles.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2">
                {milestone.evidenceFiles.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-2 rounded-[16px] bg-[var(--bg)] px-3 py-2 text-[13px]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-[var(--muted)]">
                        {file.kind === 'image' ? (
                          <ImageIcon width={16} height={16} />
                        ) : (
                          <FileIcon width={16} height={16} />
                        )}
                      </span>
                      <span className="font-mono-code truncate">
                        {file.name}
                      </span>
                    </span>
                    <span className="font-mono-code flex-none text-[11px] text-[var(--muted)]">
                      {shortFingerprint(file.fingerprint)}
                    </span>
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

        <div>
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
                aria-label="Generating Midnight zero-knowledge proof"
                className="loading-spinner flex-none"
              />
              <div>
                <div className="text-[15px] font-extrabold text-[var(--periwinkle)]">
                  Generating Midnight proof…
                </div>
                <div className="text-[13px] text-[var(--muted)]">
                  Creating private nullifier for your{' '}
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
                <span>Vote counted privately</span>
              </div>
              <p className="mt-1.5 text-[14px] leading-[1.4] text-[var(--muted)]">
                Your{' '}
                <b className="text-[var(--text)]">
                  {summary.userVote === 'approve' ? 'Approve' : 'Reject'}
                </b>{' '}
                ballot was verified with a zero-knowledge proof on Midnight.
              </p>
              {summary.proofId ? (
                <div className="mt-2 flex items-center gap-2 text-[12px] text-[var(--muted)]">
                  <span>
                    Privacy receipt:{' '}
                    <code className="font-mono-code text-[var(--text)]">
                      {summary.proofId}
                    </code>
                  </span>
                  <CopyButton
                    value={summary.proofId}
                    label="Copy privacy receipt ID"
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
                onClick={() => handleVote('approve')}
                className="flex h-[58px] flex-1 cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => handleVote('reject')}
                className="flex h-[58px] flex-1 cursor-pointer items-center justify-center rounded-full bg-transparent text-[17px] font-extrabold text-[var(--coral)] shadow-[inset_0_0_0_2px_var(--coral)] transition-transform active:scale-[0.97]"
              >
                Reject
              </button>
            </div>
            </>
          )}

          <CalloutCard
            variant="midnight"
            icon="shield"
            title="Your vote is private"
            className="mt-3.5"
          >
            A proof is made on Midnight. No one can see how you voted.
          </CalloutCard>

          <div className="mt-[22px] flex items-baseline justify-between">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
              Live result
            </h2>
            <span className="text-[13px] font-semibold text-[var(--muted)]">
              Public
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

          <div className="mt-2.5 flex justify-between text-[13px] font-bold">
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

          <div className="mt-2 text-[13px] text-[var(--muted)]">
            {summary.closesInLabel} · needs {summary.thresholdPercent}% to release
          </div>
        </div>
      </div>
    </AppShell>
  );
}
