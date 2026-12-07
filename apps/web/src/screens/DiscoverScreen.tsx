import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { PlusIcon, SearchIcon } from '@/components/Icons';
import { FundingProgress } from '@/components/FundingProgress';
import type { CampaignCategory } from '@/data/types';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

const CATEGORIES: ('All' | CampaignCategory)[] = [
  'All',
  'Events',
  'Research',
  'Final-year',
];

export function DiscoverScreen({ backedOnly = false }: { backedOnly?: boolean }) {
  const { campaigns, role } = useAppState();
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
      <header className="grid items-end gap-4 border-b border-[var(--border-subtle)] pb-4 lg:pb-6 lg:grid-cols-[1fr_420px] lg:gap-10">
        <div>
          <h1 className="text-4xl font-extrabold leading-[1.03] tracking-tight lg:text-5xl">
            {backedOnly ? 'Your backed projects' : 'Discover student projects'}
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-[var(--muted)]">
            {backedOnly
              ? 'Follow what you backed and see the next milestone for each project.'
              : 'Back university clubs and follow what they deliver, milestone by milestone.'}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <search className="block">
            <label htmlFor="campaign-search" className="visually-hidden">
              Search clubs and projects
            </label>
            <div className="flex h-12 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-[var(--muted)] focus-within:ring-2 focus-within:ring-[var(--lime)]">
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
                    className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-[14px] transition-colors active:scale-[0.97] ${
                      active
                        ? 'bg-[var(--lime-tint)] font-bold text-[var(--lime)]'
                        : 'font-semibold text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]'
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
                <span>Create campaign</span>
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <p className="my-3 text-sm font-semibold text-[var(--muted)]" role="status">
        {filtered.length} {filtered.length === 1 ? 'project' : 'projects'}
      </p>
      {filtered.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((campaign) => {
            const voting = campaign.milestones.find((item) => item.status === 'voting');
            const next = voting ?? campaign.milestones.find((item) => item.status === 'locked');

            return (
              <li key={campaign.id} className="flex min-w-0">
                <article className="proven-card-host flex w-full flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
                  <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-sm">
                    <span className="font-semibold text-[var(--muted)]">{campaign.clubName}</span>
                    <span className="text-[var(--muted)]">{campaign.closesLabel}</span>
                  </div>
                  <h2 className="mt-3 text-[23px] font-extrabold leading-tight tracking-tight">
                    <Link to={`/campaigns/${campaign.id}`} className="proven-card-link">
                      {campaign.title}
                    </Link>
                  </h2>
                  <p className="mb-4 mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--muted)]">
                    {campaign.description}
                  </p>

                  <div className="mt-auto">
                    <FundingProgress campaign={campaign} />
                    <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
                      <div className={`text-sm font-bold ${voting ? 'text-[var(--amber)]' : 'text-[var(--muted)]'}`}>
                        {voting ? 'Vote open' : next ? 'Next milestone' : 'Milestone status'}
                      </div>
                      <div className="mt-0.5 font-bold">{next?.title ?? 'No upcoming milestones'}</div>
                      {campaign.userBackedLkr > 0 ? (
                        <p className="mt-2 text-sm text-[var(--periwinkle)]">
                          You backed {formatRs(campaign.userBackedLkr)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      ) : (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-6">
          <h2 className="text-xl font-bold">{query || category !== 'All' ? 'No matching projects' : 'No projects to show'}</h2>
          {query || category !== 'All' ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
                document.getElementById('campaign-search')?.focus();
              }}
              className="mt-2 min-h-11 cursor-pointer font-bold text-[var(--lime)] hover:underline"
            >
              Clear search and filters
            </button>
          ) : backedOnly ? (
            <Link to="/" className="mt-2 inline-flex min-h-11 items-center font-bold text-[var(--lime)]">
              Discover projects
            </Link>
          ) : null}
        </section>
      )}
    </AppShell>
  );
}
