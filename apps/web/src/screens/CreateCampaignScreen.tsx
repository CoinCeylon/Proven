import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { ChevronLeftIcon } from '@/components/Icons';
import { StickyActionBar } from '@/components/StickyActionBar';
import type { CampaignCategory } from '@/data/types';
import { allocateMilestoneFunds, formatCampaignDate, formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

interface DraftMilestone {
  id: string;
  title: string;
  sharePercent: string;
  date: string;
}

const initialMilestones: DraftMilestone[] = [
  { id: 'd1', title: 'Venue & equipment deposit', sharePercent: '30', date: '2027-02-10' },
  { id: 'd2', title: 'Event delivered', sharePercent: '40', date: '2027-02-24' },
  { id: 'd3', title: 'Prizes & final wrap', sharePercent: '30', date: '2027-03-05' },
];

const fieldClass =
  'mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)] placeholder:text-[var(--muted)]';
const labelClass = 'min-w-0 text-sm font-semibold text-[var(--muted)]';

export function CreateCampaignScreen() {
  const navigate = useNavigate();
  const { createCampaign, availableUsers } = useAppState();
  const advisors = availableUsers.filter((u) => u.role === 'advisor');
  const nextMilestoneId = useRef(4);
  const [goal, setGoal] = useState('250000');
  const [closeDate, setCloseDate] = useState('2027-01-30');
  const [milestones, setMilestones] = useState(initialMilestones);
  const [showAllocationError, setShowAllocationError] = useState(false);
  const goalLkr = Number(goal) || 0;
  const totalShare = milestones.reduce((sum, item) => sum + Number(item.sharePercent), 0);
  const difference = 100 - totalShare;
  const allocationText = difference > 0
    ? `${difference}% left to allocate`
    : difference < 0
      ? `${-difference}% over the goal`
      : '100% allocated';
  const amounts = allocateMilestoneFunds(
    goalLkr,
    milestones.map((item) => ({ sharePercent: Number(item.sharePercent) })),
  );

  function updateMilestone(id: string, patch: Partial<DraftMilestone>) {
    setMilestones((previous) => previous.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function addMilestone() {
    if (milestones.length >= 5) return;

    const id = `d${nextMilestoneId.current++}`;
    setMilestones((previous) => [...previous, {
      id,
      title: '',
      sharePercent: difference > 0 ? String(difference) : '',
      date: '',
    }]);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const projectTitle = String(data.get('title')).trim();
    const advisor = advisors.find((u) => u.id === String(data.get('advisor')));

    if (!projectTitle || !advisor) {
      const input = form.elements.namedItem(projectTitle ? 'advisor' : 'title') as HTMLInputElement | HTMLSelectElement;
      input.value = '';
      input.reportValidity();
      return;
    }

    if (difference !== 0) {
      setShowAllocationError(true);
      form.querySelector<HTMLInputElement>('[name="milestone-share"]')?.focus();
      return;
    }

    // The escrow needs each deadline strictly after the one before, starting from the funding close.
    const endOfDay = (date: string) => new Date(`${date}T23:59:00`).getTime();
    const fundingDeadline = endOfDay(closeDate);
    const deadlines = milestones.map((item) => endOfDay(item.date));
    const tooEarly = deadlines.findIndex((time, i) => time <= (i === 0 ? fundingDeadline : deadlines[i - 1]));
    if (tooEarly >= 0) {
      const input = form.querySelectorAll<HTMLInputElement>('[name="milestone-date"]')[tooEarly];
      input?.setCustomValidity('Pick a day after the funding close and after the milestone before.');
      input?.reportValidity();
      input?.addEventListener('input', () => input.setCustomValidity(''), { once: true });
      return;
    }

    const newId = createCampaign({
      title: projectTitle,
      description: String(data.get('description')).trim() || 'A student campaign with milestone-based funding.',
      category: data.get('category') as CampaignCategory,
      goalLkr,
      closesLabel: `Closes ${formatCampaignDate(closeDate)}`,
      advisorName: advisor.name,
      advisorId: advisor.id,
      fundingDeadline,
      milestones: milestones.map((item, i) => ({
        title: item.title.trim(),
        sharePercent: Number(item.sharePercent),
        deadlineLabel: formatCampaignDate(item.date),
        deadline: deadlines[i],
      })),
    });
    navigate(`/campaigns/${newId}`);
  }

  return (
    <AppShell title="Create campaign" hideMobileBrandHeader hasMobileActionBar>
      <Link
        to="/dashboard"
        className="inline-flex min-h-11 items-center gap-1 font-bold text-[var(--muted)] hover:text-[var(--text)]"
      >
        <ChevronLeftIcon /> Dashboard
      </Link>
      <header className="mt-2 border-b border-[var(--border-subtle)] pb-5">
        <h1 className="text-4xl font-extrabold tracking-tight">Create campaign</h1>
        <p className="mt-2 text-[var(--muted)]">Set a funding goal and define what the club will deliver at each milestone.</p>
      </header>

      <form
        id="create-campaign-form"
        onSubmit={handleSubmit}
        className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8"
      >
        <div className="space-y-6">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-6">
            <h2 className="text-xl font-extrabold tracking-tight">Project details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className={`${labelClass} sm:col-span-2`}>
                Project title
                <input name="title" required pattern={'.*\\S.*'} placeholder="e.g. Robotics Lab Expansion" className={fieldClass} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Summary for contributors
                <textarea name="description" rows={3} placeholder="Describe the project and what the funding will make possible." className={fieldClass} />
              </label>
              <label className={labelClass}>
                Funding goal (LKR)
                <input
                  type="number"
                  required
                  min={10000}
                  step={1}
                  max={Number.MAX_SAFE_INTEGER}
                  value={goal}
                  onChange={(event) => setGoal(event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Category
                <select name="category" defaultValue="Events" className={fieldClass}>
                  <option>Events</option>
                  <option>Research</option>
                  <option>Final-year</option>
                </select>
              </label>
              <label className={labelClass}>
                Staff advisor
                <select name="advisor" required defaultValue={advisors[0]?.id ?? ''} className={fieldClass}>
                  {advisors.length === 0 ? <option value="">No approved advisors</option> : null}
                  {advisors.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Funding closes
                <input
                  type="date"
                  required
                  value={closeDate}
                  onChange={(event) => setCloseDate(event.target.value)}
                  className={fieldClass}
                />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight">Milestone payments</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">Divide the funding goal across up to five milestones.</p>
              </div>
              <button
                type="button"
                onClick={addMilestone}
                disabled={milestones.length >= 5}
                className="min-h-11 cursor-pointer rounded-xl bg-[var(--surface-2)] px-3 font-bold text-[var(--lime)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Add milestone
              </button>
            </div>

            <div className="mt-4 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {milestones.map((item, index) => (
                <fieldset key={item.id} aria-label={`Milestone ${index + 1}`} className="min-w-0 py-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
                    <p className="font-bold">Milestone {index + 1}</p>
                    <button
                      type="button"
                      aria-label={`Remove milestone ${index + 1}`}
                      onClick={() => setMilestones((previous) => previous.filter((entry) => entry.id !== item.id))}
                      disabled={milestones.length === 1}
                      className="min-h-11 cursor-pointer px-2 text-sm font-bold text-[var(--coral)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_100px_155px]">
                    <label className={`${labelClass} sm:col-span-2 xl:col-span-1`}>
                      Deliverable
                      <input
                        required
                        pattern={'.*\\S.*'}
                        value={item.title}
                        onChange={(event) => updateMilestone(item.id, { title: event.target.value })}
                        className={fieldClass}
                      />
                    </label>
                    <label className={labelClass}>
                      Share (%)
                      <input
                        name="milestone-share"
                        aria-describedby="allocation-status"
                        aria-invalid={showAllocationError && difference !== 0}
                        type="number"
                        required
                        min={5}
                        max={100}
                        value={item.sharePercent}
                        onChange={(event) => updateMilestone(item.id, { sharePercent: event.target.value })}
                        className={fieldClass}
                      />
                    </label>
                    <label className={labelClass}>
                      Due date
                      <input
                        type="date"
                        name="milestone-date"
                        required
                        min={milestones[index - 1]?.date || closeDate}
                        value={item.date}
                        onChange={(event) => updateMilestone(item.id, { date: event.target.value })}
                        className={fieldClass}
                      />
                    </label>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[var(--muted)]">
                    Scheduled payment <span className="ml-1 text-[var(--text)]">{formatRs(amounts[index])}</span>
                  </p>
                </fieldset>
              ))}
            </div>
            <p id="allocation-status" role="status" className={`mt-2 text-sm font-bold ${showAllocationError && difference !== 0 ? 'text-[var(--coral)]' : 'text-[var(--muted)]'}`}>
              {allocationText}. Milestone shares must total 100%.
            </p>
          </section>
        </div>

        <aside className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold">Funding breakdown</h2>
          <p className="mt-1 text-3xl font-extrabold tracking-tight">{formatRs(goalLkr)}</p>
          <dl className="mt-4 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {milestones.map((item, index) => (
              <div key={item.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <dt className="min-w-0 break-words text-[var(--muted)]">{item.title || `Milestone ${index + 1}`}</dt>
                <dd className="shrink-0 font-bold">{formatRs(amounts[index])}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-[var(--muted)]">
            The advisor approves the campaign before contributors can see it, and reviews evidence before a vote can open.
          </p>
          <StickyActionBar>
            <button
              type="submit"
              form="create-campaign-form"
              className="flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--lime)] px-4 font-extrabold text-[var(--lime-ink)]"
            >
              Send to advisor
            </button>
          </StickyActionBar>
        </aside>
      </form>
    </AppShell>
  );
}
