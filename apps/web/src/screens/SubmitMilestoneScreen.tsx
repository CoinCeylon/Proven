import { useState, type ChangeEvent, type DragEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { RouteMessage } from '@/components/RouteMessage';
import { CopyButton } from '@/components/CopyButton';
import {
  CheckIcon,
  ChevronLeftIcon,
  CloseIcon,
  FileIcon,
  ImageIcon,
  PlusIcon,
} from '@/components/Icons';
import { StickyActionBar } from '@/components/StickyActionBar';
import type { Campaign, EvidenceFile, Milestone } from '@/data/types';
import { voteOpenProblem } from '@/lib/advisorQueue';
import { formatRs, shortFingerprint } from '@/lib/format';
import { computeFileFingerprint, sameEvidence } from '@/lib/hash';
import { useAppState } from '@/state/useAppState';

const VOTING_PERIODS: (3 | 5 | 7)[] = [3, 5, 7];

export function SubmitMilestoneScreen() {
  const { id, milestoneId } = useParams();
  const { campaigns, currentUser } = useAppState();
  const campaign = campaigns.find((item) => item.id === id);
  const milestone = campaign?.milestones.find((item) => item.id === milestoneId);

  if (!campaign || !milestone || campaign.clubId !== currentUser?.clubId || milestone.status !== 'locked') {
    return (
      <RouteMessage
        title="Milestone editing unavailable"
        message="Club treasurers can edit evidence for upcoming milestones on their own campaigns."
        returnTo="/dashboard"
        returnLabel="Go to Dashboard"
      />
    );
  }

  return <EvidenceForm key={milestone.id} campaign={campaign} milestone={milestone} />;
}

function EvidenceForm({ campaign, milestone }: { campaign: Campaign; milestone: Milestone }) {
  const navigate = useNavigate();
  const { submitMilestoneProof } = useAppState();
  const [files, setFiles] = useState(milestone.evidenceFiles);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  // Compared by hash, so the list reloaded from the database still counts as the signed one.
  const unchanged = sameEvidence(files, milestone.evidenceFiles);
  const voteProblem = voteOpenProblem(campaign, milestone);
  const canOpenVote = unchanged && milestone.advisorSigned && !voteProblem;
  const [votingDays, setVotingDays] = useState<3 | 5 | 7>(milestone.votingDays);
  const [dragging, setDragging] = useState(false);

  async function ingestFiles(incoming: File[]) {
    if (incoming.length === 0 || uploading) return;
    setError('');
    setNotice('');
    if (incoming.some((file) => !file.type.startsWith('image/') &&
      file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))) {
      setError('Choose PDF receipts or image files.');
      return;
    }

    setUploading(true);
    try {
      const hashed = await Promise.all(incoming.map(async (file): Promise<EvidenceFile> => ({
        id: crypto.randomUUID(),
        name: file.name,
        file,
        fingerprint: await computeFileFingerprint(file),
        sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        kind: file.type.startsWith('image/') ? 'image' : 'pdf',
      })));
      setFiles((previous) => [...previous, ...hashed]);
    } catch {
      setError('The files could not be processed. Try adding them again.');
    } finally {
      setUploading(false);
    }
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const incoming = Array.from(input.files ?? []);
    input.value = '';
    await ingestFiles(incoming);
  }

  async function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    await ingestFiles(Array.from(event.dataTransfer.files));
  }

  function removeFile(fileId: string) {
    setNotice('');
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
  }

  async function handleSubmit() {
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await submitMilestoneProof({ campaignId: campaign.id, milestoneId: milestone.id, files, openVote: canOpenVote, votingDays });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the evidence. Try again.');
      return;
    } finally {
      setSaving(false);
    }

    if (canOpenVote) {
      navigate(`/campaigns/${campaign.id}/milestones/${milestone.id}/vote`);
    } else {
      setNotice('Evidence uploaded and saved. Your advisor can now review and co-sign it.');
    }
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
            if contributors approve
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
                ? 'border-[var(--lime)] bg-[var(--lime-tint)] text-[var(--lime)]'
                : 'border-[color-mix(in_srgb,var(--lime)_45%,transparent)] bg-[color-mix(in_srgb,var(--lime)_6%,transparent)] text-[var(--lime)] hover:bg-[color-mix(in_srgb,var(--lime)_10%,transparent)]'
            }`}
          >
            <input
              id="evidence-upload"
              type="file"
              multiple
              accept="image/*,.pdf"
              onChange={handleFileSelect}
              className="sr-only"
              disabled={uploading}
            />
            <PlusIcon />
            <span>Add receipts and photos</span>
          </label>

          {uploading ? <p className="mt-3 text-sm" role="status">Processing files…</p> : null}
          {error ? <p className="mt-3 text-sm text-[var(--coral)]" role="alert">{error}</p> : null}
          {notice ? <p className="mt-3 text-sm text-[var(--lime)]" role="status">{notice}</p> : null}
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
                  <span className="font-mono-code text-[12px] text-[var(--muted)]">
                    SHA-256 {shortFingerprint(file.fingerprint)}
                    {file.sizeLabel ? ` · ${file.sizeLabel}` : ''}
                  </span>
                </span>
                <CopyButton
                  value={file.fingerprint}
                  label={`Copy SHA-256 for ${file.name}`}
                />
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeFile(file.id)}
                  className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--coral)]"
                >
                  <CloseIcon />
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
              <span className="block text-[13px] text-[var(--muted)]">
                {campaign.advisorName}
              </span>
            </div>
            <span className={`text-sm font-bold ${canOpenVote ? 'text-[var(--lime)]' : 'text-[var(--amber)]'}`}>
              {canOpenVote ? <span className="inline-flex items-center gap-1"><CheckIcon /> Signed</span> : 'Pending signature'}
            </span>
          </div>

          <CalloutCard variant="midnight" icon="lock" className="mt-3">
            Evidence is available to review and download during this session.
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

          {unchanged && milestone.advisorSigned && voteProblem ? (
            <p role="status" className="mt-4 text-[14px] leading-[1.45] text-[var(--muted)]">
              {voteProblem}
            </p>
          ) : null}

          <StickyActionBar>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving || uploading || files.length === 0 || (!canOpenVote && unchanged && votingDays === milestone.votingDays)}
              className="flex h-[58px] w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? canOpenVote ? 'Opening the vote…' : 'Uploading evidence…'
                : canOpenVote ? 'Open vote for contributors' : 'Save evidence for advisor'}
            </button>
          </StickyActionBar>
        </aside>
      </div>
    </AppShell>
  );
}
