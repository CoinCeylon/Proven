import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CheckIcon, PlusIcon, SearchIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import type { CampaignCategory } from '@/data/types';
import { formatNumber, formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

const CATEGORIES: ('All' | CampaignCategory)[] = [
  'All',
  'Events',
  'Research',
  'Final-year',
];

export function DiscoverScreen({ backedOnly = false }: { backedOnly?: boolean }) {
  const { campaigns, clubs, role } = useAppState();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | CampaignCategory>('All');

  const totalLocked = useMemo(
    () => campaigns.reduce((sum, c) => sum + c.raisedLkr, 0),
    [campaigns],
  );

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (backedOnly && c.userBackedLkr <= 0) return false;
      if (category !== 'All') {
        const matchesCategory =
          c.category === category || c.subtitle === category;
        if (!matchesCategory) return false;
      }
      if (!normalized) return true;
      return (
        c.title.toLowerCase().includes(normalized) ||
        c.clubName.toLowerCase().includes(normalized) ||
        c.description.toLowerCase().includes(normalized)
      );
    });
  }, [backedOnly, campaigns, category, query]);

  return (
    <AppShell title={backedOnly ? 'Backed' : 'Discover'} showBottomNav>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1 text-[12px] font-bold text-[var(--muted)]">
            <span className="h-2 w-2 rounded-full bg-[var(--lime)]" />
            <span>
              Cardano Preprod · {formatRs(totalLocked)} in milestone escrow
            </span>
          </div>

          <h1 className="mt-3 text-[32px] font-extrabold leading-[1.05] tracking-[-0.035em] lg:text-[42px]">
            {backedOnly ? (
              <>
                Your backed projects,
                <br />
                <span className="text-[var(--muted)]">protected in escrow.</span>
              </>
            ) : (
              <>
                Fund the progress,
                <br />
                <span className="text-[var(--muted)]">not the promise.</span>
              </>
            )}
          </h1>
        </div>

        <div className="flex flex-col gap-3 lg:w-[460px]">
          <search className="block">
            <label htmlFor="campaign-search" className="visually-hidden">
              Search clubs and projects
            </label>
            <div className="flex h-12 items-center gap-2.5 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] px-[18px] text-[var(--muted)] focus-within:border-[var(--lime)]">
              <SearchIcon className="flex-none" />
              <input
                id="campaign-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search clubs and projects"
                className="w-full bg-transparent text-[16px] text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
              />
            </div>
          </search>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filter projects by category"
              className="flex flex-wrap gap-2"
            >
              {CATEGORIES.map((item) => {
                const active = category === item;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(item)}
                    className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-full px-4 text-[13px] transition-transform active:scale-[0.97] ${
                      active
                        ? 'bg-[var(--text)] font-extrabold text-[var(--lime-ink)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--surface-2)] font-bold text-[var(--text)] hover:border-[var(--border-hover)]'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>

            {role === 'officer' ? (
              <Link
                to="/campaigns/new"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--lime)] px-3.5 text-[13px] font-extrabold text-[var(--lime-ink)]"
              >
                <PlusIcon width={15} height={15} />
                <span>New</span>
              </Link>
            ) : null}
          </div>
        </div>
      </div>

      <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:mt-8 lg:grid-cols-3">
        {filtered.map((campaign) => {
          const club = clubs[campaign.clubId];
          const showDeliveredBadge =
            club &&
            club.deliveredCount === club.totalProjectsCount &&
            club.totalProjectsCount > 1;
          const activeVoting = campaign.milestones.find(
            (m) => m.status === 'voting',
          );
          const pct = Math.min(
            100,
            Math.round((campaign.raisedLkr / campaign.goalLkr) * 100),
          );

          return (
            <li key={campaign.id} className="flex">
              <article className="proven-surface proven-card-host flex w-full flex-col justify-between rounded-[28px] p-5 active:scale-[0.985]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-3)] text-[11px] font-extrabold"
                      >
                        {club?.initials ?? 'PR'}
                      </span>
                      <span className="text-[13px] font-bold text-[var(--muted)]">
                        {campaign.clubName}
                      </span>
                    </div>
                    <span className="flex-none whitespace-nowrap rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--muted)]">
                      {campaign.category}
                    </span>
                  </div>

                  <h2 className="mt-3 text-[21px] font-extrabold leading-[1.15] tracking-[-0.02em]">
                    <Link
                      to={`/campaigns/${campaign.id}`}
                      className="proven-card-link"
                    >
                      {campaign.title}
                    </Link>
                  </h2>

                  <p className="mt-2 line-clamp-2 text-[14px] leading-[1.4] text-[var(--muted)]">
                    {campaign.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {showDeliveredBadge ? (
                      <span className="inline-flex h-[26px] items-center gap-1.5 rounded-[13px] bg-[var(--lime-tint)] px-2.5 text-[12px] font-bold text-[var(--lime)]">
                        <CheckIcon />
                        {club.deliveredCount} of {club.totalProjectsCount}{' '}
                        delivered
                      </span>
                    ) : null}
                    {campaign.userBackedLkr > 0 ? (
                      <span className="inline-flex h-[26px] items-center rounded-[13px] bg-[var(--periwinkle-tint)] px-2.5 text-[12px] font-bold text-[var(--periwinkle)]">
                        Backed {formatRs(campaign.userBackedLkr)}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
                  <MilestoneBar
                    milestones={campaign.milestones}
                    ariaLabel={
                      activeVoting
                        ? `Milestone ${activeVoting.number} of ${campaign.milestones.length} is open for voting`
                        : `Milestone 1 of ${campaign.milestones.length} in progress`
                    }
                  />

                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[22px] font-extrabold tracking-[-0.02em]">
                        {formatRs(campaign.raisedLkr)}
                      </span>{' '}
                      <span className="text-[13px] text-[var(--muted)]">
                        of {formatNumber(campaign.goalLkr)}
                      </span>
                    </div>
                    <span className="text-[13px] font-bold text-[var(--text)]">
                      {pct}%
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[13px]">
                    {activeVoting ? (
                      <span className="flex items-center gap-1.5 font-bold text-[var(--amber)]">
                        <i
                          aria-hidden="true"
                          className="pulse-vote h-2 w-2 rounded-full bg-[var(--amber)]"
                        />
                        <span>
                          Milestone {activeVoting.number} of{' '}
                          {campaign.milestones.length} · vote open
                        </span>
                      </span>
                    ) : (
                      <span className="font-medium text-[var(--muted)]">
                        {campaign.closesLabel}
                      </span>
                    )}
                    <span className="text-[var(--muted)]">
                      {campaign.backersCount} backers
                    </span>
                  </div>
                </div>
              </article>
            </li>
          );
        })}

        {filtered.length === 0 ? (
          <li className="proven-surface col-span-full rounded-[28px] p-8 text-center text-[15px] text-[var(--muted)]">
            No matching projects found.
          </li>
        ) : null}
      </ul>
    </AppShell>
  );
}
