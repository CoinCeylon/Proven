import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CheckIcon, SearchIcon } from '@/components/Icons';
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
  const { campaigns, clubs } = useAppState();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | CampaignCategory>('All');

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
        c.clubName.toLowerCase().includes(normalized)
      );
    });
  }, [backedOnly, campaigns, category, query]);

  return (
    <AppShell title={backedOnly ? 'Backed' : 'Discover'} showBottomNav>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-[32px] font-extrabold leading-[1.05] tracking-[-0.035em] lg:text-[40px]">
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
            <div className="flex h-12 items-center gap-2.5 rounded-[24px] bg-[var(--surface)] px-[18px] text-[var(--muted)] focus-within:ring-2 focus-within:ring-[var(--lime)]">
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

          <div
            role="group"
            aria-label="Filter projects by category"
            className="flex flex-wrap gap-2 lg:justify-end"
          >
            {CATEGORIES.map((item) => {
              const active = category === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(item)}
                  className={`inline-flex min-h-[44px] cursor-pointer items-center rounded-full px-4 text-[14px] transition-transform active:scale-[0.97] ${
                    active
                      ? 'bg-[var(--text)] font-extrabold text-[var(--lime-ink)]'
                      : 'bg-[var(--surface-2)] font-bold text-[var(--text)] hover:bg-[var(--surface-3)]'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <ul className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:mt-7 lg:grid-cols-3 lg:gap-4">
        {filtered.map((campaign) => {
          const club = clubs[campaign.clubId];
          const showDeliveredBadge =
            club &&
            club.deliveredCount === club.totalProjectsCount &&
            club.totalProjectsCount > 1;
          const activeVoting = campaign.milestones.find(
            (m) => m.status === 'voting',
          );

          return (
            <li key={campaign.id} className="flex">
              <article className="proven-card-host flex w-full flex-col justify-between rounded-[28px] bg-[var(--surface)] p-5 transition-transform hover:bg-[#1b261e] active:scale-[0.985]">
                <div>
                  <h2 className="text-[21px] font-extrabold leading-[1.15] tracking-[-0.02em]">
                    <Link
                      to={`/campaigns/${campaign.id}`}
                      className="proven-card-link"
                    >
                      {campaign.title}
                    </Link>
                  </h2>

                  <div className="mt-2 flex flex-wrap items-center gap-2.5">
                    <span className="text-[14px] font-semibold text-[var(--muted)]">
                      {campaign.clubName}
                    </span>
                    {showDeliveredBadge ? (
                      <span className="inline-flex h-[26px] items-center gap-1.5 rounded-[13px] bg-[var(--lime-tint)] px-2.5 text-[13px] font-bold text-[var(--lime)]">
                        <CheckIcon />
                        {club.deliveredCount} of {club.totalProjectsCount}{' '}
                        delivered
                      </span>
                    ) : null}
                    {backedOnly && campaign.userBackedLkr > 0 ? (
                      <span className="inline-flex h-[26px] items-center rounded-[13px] bg-[var(--periwinkle-tint)] px-2.5 text-[13px] font-bold text-[var(--periwinkle)]">
                        You backed {formatRs(campaign.userBackedLkr)}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div>
                  <MilestoneBar
                    milestones={campaign.milestones}
                    ariaLabel={
                      activeVoting
                        ? `Milestone ${activeVoting.number} of ${campaign.milestones.length} is open for voting`
                        : `Milestone 1 of ${campaign.milestones.length} in progress`
                    }
                    className="mt-4"
                  />

                  <div className="mt-3.5 flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[24px] font-extrabold tracking-[-0.02em]">
                        {formatRs(campaign.raisedLkr)}
                      </span>{' '}
                      <span className="text-[14px] text-[var(--muted)]">
                        of {formatNumber(campaign.goalLkr)}
                      </span>
                    </div>
                    <span className="text-[14px] text-[var(--muted)]">
                      {campaign.backersCount} backers
                    </span>
                  </div>

                  {activeVoting ? (
                    <div className="mt-2.5 flex items-center gap-2 text-[14px] font-bold text-[var(--amber)]">
                      <i
                        aria-hidden="true"
                        className="pulse-vote h-2 w-2 rounded-full bg-[var(--amber)]"
                      />
                      <span>
                        Milestone {activeVoting.number} of{' '}
                        {campaign.milestones.length} · vote open
                      </span>
                    </div>
                  ) : (
                    <div className="mt-2.5 text-[13px] font-medium text-[var(--muted)]">
                      {campaign.closesLabel}
                    </div>
                  )}
                </div>
              </article>
            </li>
          );
        })}

        {filtered.length === 0 ? (
          <li className="col-span-full rounded-[28px] bg-[var(--surface)] p-8 text-center text-[15px] text-[var(--muted)]">
            No matching projects found.
          </li>
        ) : null}
      </ul>
    </AppShell>
  );
}
