import { useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import {
  CheckIcon,
  ChevronLeftIcon,
  FileIcon,
  ImageIcon,
  PlusIcon,
} from '@/components/Icons';
import { StickyActionBar } from '@/components/StickyActionBar';
import type { EvidenceFile } from '@/data/types';
import { formatRs } from '@/lib/format';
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
            kind: 'pdf',
          },
          {
            id: 'f2',
            name: 'deposit_receipt.jpg',
            fingerprint: '4b12d0a81e7f93a0',
            kind: 'image',
          },
        ],
  );
  const [votingDays, setVotingDays] = useState<3 | 5 | 7>(milestone.votingDays);

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length === 0) return;

    const hashed = await Promise.all(
      selected.map(async (file, idx) => {
        const fingerprint = await computeFileFingerprint(file);
        const kind: EvidenceFile['kind'] = file.type.startsWith('image/')
          ? 'image'
          : 'pdf';
        return {
          id: `upload-${Date.now()}-${idx}`,
          name: file.name,
          fingerprint,
          kind,
        };
      }),
    );

    setFiles((prev) => [...prev, ...hashed]);
    event.target.value = '';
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
            className="mt-4 flex h-[84px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[26px] border-2 border-dashed border-[rgba(201,242,107,0.45)] bg-[rgba(201,242,107,0.06)] text-[16px] font-extrabold text-[var(--lime)] transition-transform hover:bg-[rgba(201,242,107,0.1)] active:scale-[0.985] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--lime)] lg:h-[104px]"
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
                className="flex min-h-[56px] items-center gap-3 rounded-[22px] bg-[var(--surface)] px-4"
              >
                <span className="flex-none text-[var(--muted)]">
                  {file.kind === 'image' ? <ImageIcon /> : <FileIcon />}
                </span>
                <span className="font-mono-code min-w-0 flex-1 truncate text-[14px]">
                  {file.name}
                </span>
                <span className="inline-flex flex-none items-center gap-1.5 text-[13px] font-bold text-[var(--lime)]">
                  <CheckIcon width={15} height={15} />
                  Fingerprinted
                </span>
              </li>
            ))}
          </ul>
        </div>

        <aside className="lg:sticky lg:top-24 lg:rounded-[28px] lg:bg-[var(--surface)] lg:p-6">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
            Staff advisor
          </h2>
          <div className="mt-2.5 flex min-h-[56px] items-center justify-between rounded-[22px] bg-[var(--surface)] px-4 lg:bg-[var(--surface-2)]">
            <span className="text-[16px] font-extrabold">Advisor approval</span>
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
                      : 'bg-[var(--surface-2)] font-bold text-[var(--text)] hover:bg-[var(--surface-3)]'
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
              className="flex h-[58px] w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
            >
              Open vote for backers
            </button>
          </StickyActionBar>
        </aside>
      </div>
    </AppShell>
  );
}
