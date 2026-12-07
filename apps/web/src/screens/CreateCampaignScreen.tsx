import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { ChevronLeftIcon, PlusIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import { StickyActionBar } from '@/components/StickyActionBar';
import type { CampaignCategory } from '@/data/types';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

interface DraftMilestone {
  id: string;
  title: string;
  sharePercent: number;
  deadlineLabel: string;
}

export function CreateCampaignScreen() {
  const navigate = useNavigate();
  const { createCampaign } = useAppState();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<CampaignCategory>('Events');
  const [goalLkr, setGoalLkr] = useState(250_000);
  const [closesLabel, setClosesLabel] = useState('Closes 30 Jan');
  const [advisorName, setAdvisorName] = useState('Dr. Roshan Fernando');
  const [milestones, setMilestones] = useState<DraftMilestone[]>([
    { id: 'd1', title: 'Venue & equipment deposit', sharePercent: 30, deadlineLabel: '10 Feb 2027' },
    { id: 'd2', title: 'Event delivered', sharePercent: 40, deadlineLabel: '24 Feb 2027' },
    { id: 'd3', title: 'Prizes & final wrap', sharePercent: 30, deadlineLabel: '05 Mar 2027' },
  ]);
  const [error, setError] = useState('');

  const totalShare = milestones.reduce((sum, m) => sum + m.sharePercent, 0);

  function updateMilestone(id: string, patch: Partial<DraftMilestone>) {
    setMilestones((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    );
  }

  function addMilestone() {
    if (milestones.length >= 5) return;
    setMilestones((prev) => [
      ...prev,
      {
        id: `d-${Date.now()}`,
        title: `Milestone ${prev.length + 1}`,
        sharePercent: 0,
        deadlineLabel: '15 Mar 2027',
      },
    ]);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setError('Enter a campaign title.');
      return;
    }
    if (totalShare !== 100) {
      setError('Milestone shares must total 100%.');
      return;
    }
    const newId = createCampaign({
      title: title.trim(),
      description:
        description.trim() ||
        'Milestone-protected student campaign locked on Cardano Preprod.',
      category,
      goalLkr,
      closesLabel,
      advisorName,
      milestones: milestones.map((m) => ({
        title: m.title.trim() || 'Milestone',
        sharePercent: m.sharePercent,
        deadlineLabel: m.deadlineLabel,
      })),
    });
    navigate(`/campaigns/${newId}`);
  }

  return (
    <AppShell
      title="Create campaign"
      hideMobileBrandHeader
      hasMobileActionBar
    >
      <div className="flex items-center gap-3.5">
        <Link
          to="/dashboard"
          aria-label="Back to Dashboard"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97] md:w-auto md:gap-2 md:px-4"
        >
          <ChevronLeftIcon />
          <span className="hidden text-[14px] font-bold md:inline">
            Dashboard
          </span>
        </Link>
        <div>
          <h1 className="text-[24px] font-extrabold tracking-[-0.03em] lg:text-[32px]">
            Create campaign
          </h1>
          <p className="text-[14px] text-[var(--muted)]">
            Lock rules into a Cardano escrow datum with advisor co-sign.
          </p>
        </div>
      </div>

      <form
        id="create-campaign-form"
        onSubmit={handleSubmit}
        className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8"
      >
        <div className="flex flex-col gap-5">
          <section className="proven-surface rounded-[28px] p-6">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
              Campaign details
            </h2>
            <div className="mt-4 flex flex-col gap-4">
              <div>
                <label
                  htmlFor="campaign-title"
                  className="block text-[13px] font-bold text-[var(--muted)]"
                >
                  Project title
                </label>
                <input
                  id="campaign-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setError('');
                  }}
                  placeholder="e.g. AI Workshop Series 2027"
                  className="mt-1.5 min-h-[48px] w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg)] px-4 text-[16px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--lime)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="campaign-desc"
                  className="block text-[13px] font-bold text-[var(--muted)]"
                >
                  Summary for sponsors
                </label>
                <textarea
                  id="campaign-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What will your society deliver at each milestone?"
                  className="mt-1.5 w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg)] p-3.5 text-[15px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--lime)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="campaign-goal"
                    className="block text-[13px] font-bold text-[var(--muted)]"
                  >
                    Funding goal (LKR)
                  </label>
                  <input
                    id="campaign-goal"
                    type="number"
                    min={10_000}
                    step={5_000}
                    value={goalLkr}
                    onChange={(e) => setGoalLkr(Number(e.target.value) || 0)}
                    className="mt-1.5 min-h-[48px] w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg)] px-4 text-[16px] font-bold text-[var(--text)] focus:border-[var(--lime)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="campaign-category"
                    className="block text-[13px] font-bold text-[var(--muted)]"
                  >
                    Category
                  </label>
                  <select
                    id="campaign-category"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as CampaignCategory)
                    }
                    className="mt-1.5 min-h-[48px] w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg)] px-4 text-[16px] font-bold text-[var(--text)] focus:border-[var(--lime)] focus:outline-none"
                  >
                    <option value="Events">Events</option>
                    <option value="Research">Research</option>
                    <option value="Final-year">Final-year</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="campaign-advisor"
                    className="block text-[13px] font-bold text-[var(--muted)]"
                  >
                    Staff advisor
                  </label>
                  <input
                    id="campaign-advisor"
                    type="text"
                    value={advisorName}
                    onChange={(e) => setAdvisorName(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg)] px-4 text-[15px] text-[var(--text)] focus:border-[var(--lime)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="campaign-close"
                    className="block text-[13px] font-bold text-[var(--muted)]"
                  >
                    Funding close
                  </label>
                  <input
                    id="campaign-close"
                    type="text"
                    value={closesLabel}
                    onChange={(e) => setClosesLabel(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg)] px-4 text-[15px] text-[var(--text)] focus:border-[var(--lime)] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="proven-surface rounded-[28px] p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                  Milestone tranches
                </h2>
                <p className="text-[13px] text-[var(--muted)]">
                  Must total 100% ({totalShare}% allocated)
                </p>
              </div>
              {milestones.length < 5 ? (
                <button
                  type="button"
                  onClick={addMilestone}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3.5 text-[13px] font-bold text-[var(--lime)]"
                >
                  <PlusIcon width={16} height={16} />
                  <span>Add step</span>
                </button>
              ) : null}
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {milestones.map((m, idx) => (
                <div
                  key={m.id}
                  className="grid grid-cols-1 gap-2.5 rounded-[20px] bg-[var(--surface-2)] p-3.5 sm:grid-cols-[1fr_92px_130px]"
                >
                  <input
                    type="text"
                    aria-label={`Milestone ${idx + 1} title`}
                    value={m.title}
                    onChange={(e) =>
                      updateMilestone(m.id, { title: e.target.value })
                    }
                    className="min-h-[42px] rounded-[12px] bg-[var(--bg)] px-3 text-[14px] font-bold text-[var(--text)]"
                  />
                  <input
                    type="number"
                    aria-label={`Milestone ${idx + 1} percent`}
                    min={5}
                    max={100}
                    value={m.sharePercent}
                    onChange={(e) =>
                      updateMilestone(m.id, {
                        sharePercent: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="min-h-[42px] rounded-[12px] bg-[var(--bg)] px-3 text-[14px] font-extrabold text-[var(--lime)]"
                  />
                  <input
                    type="text"
                    aria-label={`Milestone ${idx + 1} deadline`}
                    value={m.deadlineLabel}
                    onChange={(e) =>
                      updateMilestone(m.id, { deadlineLabel: e.target.value })
                    }
                    className="min-h-[42px] rounded-[12px] bg-[var(--bg)] px-3 text-[13px] text-[var(--muted)]"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="proven-surface rounded-[28px] p-6 lg:sticky lg:top-24">
          <div className="text-[13px] font-bold text-[var(--muted)]">
            Escrow datum preview
          </div>
          <div className="mt-1 text-[28px] font-extrabold tracking-[-0.03em]">
            {formatRs(goalLkr)}
          </div>
          <div className="mt-0.5 text-[13px] text-[var(--muted)]">
            {milestones.length} milestones · Advisor {advisorName}
          </div>

          <MilestoneBar
            milestones={milestones.map((m, idx) => ({
              id: m.id,
              sharePercent: Math.max(m.sharePercent, 1),
              status: idx === 0 ? 'voting' : 'locked',
            }))}
            ariaLabel="Milestone allocation preview"
            className="mt-4"
          />

          <CalloutCard variant="cardano" icon="lock" className="mt-4">
            Staff advisor co-sign is required before the escrow script opens for
            public backing.
          </CalloutCard>

          {error ? (
            <p
              role="alert"
              className="mt-3 text-[13px] font-bold text-[var(--coral)]"
            >
              {error}
            </p>
          ) : null}

          <StickyActionBar>
            <button
              type="submit"
              form="create-campaign-form"
              className="flex h-[58px] w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
            >
              Launch campaign on Preprod
            </button>
          </StickyActionBar>
        </aside>
      </form>
    </AppShell>
  );
}
