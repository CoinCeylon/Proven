import { advisorEvidenceQueue } from '@/lib/advisorQueue';
import { formatRs, shortFingerprint } from '@/lib/format';
import { useAppState } from '@/state/useAppState';
import { EvidenceDownload } from './EvidenceDownload';
import { CheckIcon } from './Icons';

export function AdvisorEvidenceQueue() {
  const { campaigns, currentUser, toggleAdvisorApproval } = useAppState();
  const queue = advisorEvidenceQueue(campaigns, currentUser?.id);

  return (
    <section>
      <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">Advisor signature queue</h2>
      <p className="mt-1 text-[14px] text-[var(--muted)]">
        Co-sign verified receipts before contributors vote on releasing funds.
      </p>
      {queue.length === 0 ? (
        <p className="proven-surface mt-3.5 rounded-[24px] p-5 text-sm text-[var(--muted)]">No evidence waiting for you.</p>
      ) : null}
      <ul className="mt-3.5 flex flex-col gap-3">
        {queue.map(({ campaign, milestone }) => (
          <li key={`${campaign.id}-${milestone.id}`} className="proven-surface rounded-[24px] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[14px] font-semibold text-[var(--muted)]">{campaign.title}</div>
                <div className="mt-1 text-[18px] font-extrabold">
                  Milestone {milestone.number}: {milestone.title}
                </div>
                <div className="mt-1 text-[14px] text-[var(--muted)]">
                  Fingerprint{' '}
                  <code className="font-mono-code text-[var(--text)]">
                    {milestone.evidenceFingerprint ? shortFingerprint(milestone.evidenceFingerprint) : 'Unavailable'}
                  </code>{' '}
                  · {milestone.evidenceFiles.length} {milestone.evidenceFiles.length === 1 ? 'file' : 'files'} ·{' '}
                  {formatRs(milestone.amountLkr)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleAdvisorApproval(campaign.id, milestone.id)}
                className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[14px] font-extrabold transition-colors ${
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
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold text-[var(--text)]">
                Review evidence files
              </summary>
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
  );
}
