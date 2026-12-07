import { useState, type ChangeEvent, type DragEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { CopyButton } from '@/components/CopyButton';
import {
  CheckIcon,
  ChevronLeftIcon,
  FileIcon,
  ImageIcon,
  PlusIcon,
} from '@/components/Icons';
import { StickyActionBar } from '@/components/StickyActionBar';
import type { EvidenceFile } from '@/data/types';
import { formatRs, shortFingerprint } from '@/lib/format';
import { computeFileFingerprint } from '@/lib/hash';
import { useAppState } from '@/state/useAppState';

const VOTING_PERIODS: (3 | 5 | 7)[] = [3, 5, 7];

export function SubmitMilestoneScreen() {
  const { id, milestoneId } = useParams();
  const navigate = useNavigate();
  const { campaigns, submitMilestoneProof, toggleAdvisorApproval } =
    useAppState();

  const campaign = campaigns.find((c) => c.id === id) ?? campaigns[0];
  const milestone =
    campaign.milestones.find((m) => m.id === milestoneId) ??
    campaign.milestones[0];

  const [files, setFiles] = useState<EvidenceFile[]>(
    milestone.evidenceFiles.length > 0
      ? milestone.evidenceFiles
      : [
          {
            id: 'f1',
            name: 'venue_invoice.pdf',
            fingerprint: '9f3a81e2c4097c21',
            sizeLabel: '412 KB',
            kind: 'pdf',
          },
          {
            id: 'f2',
            name: 'deposit_receipt.jpg',
            fingerprint: '4b12d0a81e7f93a0',
            sizeLabel: '1.1 MB',
            kind: 'image',
          },
        ],
  );
  const [votingDays, setVotingDays] = useState<3 | 5 | 7>(milestone.votingDays);
  const [dragging, setDragging] = useState(false);

  async function ingestFiles(incoming: File[]) {
    if (incoming.length === 0) return;
    const hashed = await Promise.all(
      incoming.map(async (file, idx) => {
        const fingerprint = await computeFileFingerprint(file);
        const kind: EvidenceFile['kind'] = file.type.startsWith('image/')
          ? 'image'
          : 'pdf';
        const kb = Math.max(1, Math.round(file.size / 1024));
        return {
          id: `upload-${Date.now()}-${idx}`,
          name: file.name,
          fingerprint,
          sizeLabel: `${kb} KB`,
          kind,
        };
      }),
    );
    setFiles((prev) => [...prev, ...hashed]);
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    await ingestFiles(Array.from(event.target.files ?? []));
    event.target.value = '';
  }

  async function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    await ingestFiles(Array.from(event.dataTransfer.files));
  }

  function removeFile(fileId: string) {
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
  }

  function handleOpenVote() {
    submitMilestoneProof({
      campaignId: campaign.id,
      milestoneId: milestone.id,
      files,
      advisorSigned: milestone.advisorSigned,
      votingDays,
    });
    navigate(`/campaigns/${campaign.id}/milestones/${milestone.id}/vote`);
  }

  return (
    <AppShell
      title="Submit milestone"
      hideMobileBrandHeader
      hasMobileActionBar
    >
      <div className="flex items-center gap-3.5">
        <Link
          to={`/campaigns/${campaign.id}`}
          aria-label="Back"
          className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97]"
        >
          <ChevronLeftIcon />
        </Link>
        <h1 className="text-[22px] font-extrabold tracking-[-0.02em] lg:text-[28px]">
          Submit milestone
        </h1>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
        <div>
          <div className="text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[32px]">
            Milestone {milestone.number} · {milestone.title}
          </div>
          <div className="mt-1 text-[15px] text-[var(--muted)]">
            Unlocks{' '}
            <b className="text-[var(--text)]">{formatRs(milestone.amountLkr)}</b>{' '}
            if backers approve
          </div>

          <label
            htmlFor="evidence-upload"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`mt-4 flex h-[92px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[26px] border-2 border-dashed text-[16px] font-extrabold transition-colors active:scale-[0.985] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--lime)] lg:h-[110px] ${
              dragging
                ? 'border-[var(--lime)] bg-[rgba(201,242,107,0.14)] text-[var(--lime)]'
                : 'border-[rgba(201,242,107,0.45)] bg-[rgba(201,242,107,0.06)] text-[var(--lime)] hover:bg-[rgba(201,242,107,0.1)]'
            }`}
          >
            <input
              id="evidence-upload"
              type="file"
              multiple
              accept="image/*,.pdf"
              onChange={handleFileSelect}
              className="visually-hidden"
            />
            <PlusIcon />
            <span>Add receipts and photos</span>
          </label>

          <ul className="mt-3 flex flex-col gap-2">
            {files.map((file) => (
              <li
                key={file.id}
                className="proven-surface flex min-h-[60px] items-center gap-3 rounded-[22px] px-4 py-2"
              >
                <span className="flex-none text-[var(--muted)]">
                  {file.kind === 'image' ? <ImageIcon /> : <FileIcon />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-mono-code block truncate text-[14px]">
                    {file.name}
                  </span>
                  <span className="font-mono-code text-[11px] text-[var(--muted)]">
                    SHA-256 {shortFingerprint(file.fingerprint)}
                    {file.sizeLabel ? ` · ${file.sizeLabel}` : ''}
                  </span>
                </span>
                <CopyButton
                  value={file.fingerprint}
                  label={`Copy SHA-256 for ${file.name}`}
                />
                <span className="inline-flex flex-none items-center gap-1 text-[12px] font-bold text-[var(--lime)]">
                  <CheckIcon width={14} height={14} />
                  <span className="hidden sm:inline">Fingerprinted</span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeFile(file.id)}
                  className="min-h-[32px] min-w-[32px] cursor-pointer rounded-full text-[13px] font-bold text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--coral)]"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>

        <aside className="proven-surface rounded-[28px] p-5 lg:sticky lg:top-24 lg:p-6">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
            Staff advisor
          </h2>
          <div className="mt-2.5 flex min-h-[58px] items-center justify-between gap-2 rounded-[22px] bg-[var(--surface-2)] px-4">
            <div>
              <span className="block text-[15px] font-extrabold">
                Advisor approval
              </span>
              <span className="block text-[12px] text-[var(--muted)]">
                {campaign.advisorName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => toggleAdvisorApproval(campaign.id, milestone.id)}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-bold ${
                milestone.advisorSigned
                  ? 'bg-[var(--lime-tint)] text-[var(--lime)]'
                  : 'bg-[var(--amber-tint)] text-[var(--amber)]'
              }`}
            >
              {milestone.advisorSigned ? (
                <>
                  <CheckIcon />
                  <span>Signed</span>
                </>
              ) : (
                <span>Pending signature</span>
              )}
            </button>
          </div>

          <CalloutCard variant="midnight" icon="lock" className="mt-3">
            Files stay private (encrypted). Only their fingerprint goes
            on-chain.
          </CalloutCard>

          <h2 className="mt-5 text-[20px] font-extrabold tracking-[-0.02em]">
            Voting period
          </h2>
          <div
            role="group"
            aria-label="Voting period duration"
            className="mt-2.5 flex gap-2"
          >
            {VOTING_PERIODS.map((days) => {
              const active = votingDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setVotingDays(days)}
                  className={`flex h-11 flex-1 cursor-pointer items-center justify-center rounded-full text-[15px] transition-transform active:scale-[0.97] ${
                    active
                      ? 'bg-[var(--text)] font-extrabold text-[var(--lime-ink)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--surface-2)] font-bold text-[var(--text)]'
                  }`}
                >
                  {days} days
                </button>
              );
            })}
          </div>

          <StickyActionBar>
            <button
              type="button"
              onClick={handleOpenVote}
              className="flex h-[58px] w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] shadow-[0_12px_28px_rgba(201,242,107,0.16)] transition-transform active:scale-[0.97]"
            >
              Open vote for backers
            </button>
          </StickyActionBar>
        </aside>
      </div>
    </AppShell>
  );
}
