import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { Pagination } from '@/components/Pagination';
import type { UpdateKind } from '@/data/types';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

type UpdateFilter = 'All' | 'Unread' | 'Actions';

const UPDATES_PER_PAGE = 10;

const statusColors: Record<UpdateKind, string> = {
  Refund: 'text-[var(--coral)]',
  Vote: 'text-[var(--amber)]',
  Released: 'text-[var(--lime)]',
  New: 'text-[var(--muted)]',
};

export function UpdatesScreen() {
  const { campaigns, currentUser, updates, unreadCount, claimRefund, markUpdateRead, markAllUpdatesRead } = useAppState();
  const [filter, setFilter] = useState<UpdateFilter>('All');
  const [page, setPage] = useState(1);
  const isBacker = currentUser?.role === 'backer';
  const actionableVotes = new Set(campaigns.flatMap((campaign) =>
    campaign.userBackedLkr > 0
      ? campaign.milestones.flatMap((milestone) =>
          milestone.status === 'voting' && milestone.voteSummary && !milestone.voteSummary.userVote
            ? [`/campaigns/${campaign.id}/milestones/${milestone.id}/vote`]
            : [],
        )
      : [],
  ));
  const visibleUpdates = updates.filter((item) => {
    if (filter === 'Unread') return item.unread;
    if (filter === 'Actions') {
      return isBacker && (
        (item.kind === 'Refund' && !item.claimed && Boolean(item.claimAmountLkr)) ||
        (item.kind === 'Vote' && Boolean(item.href && actionableVotes.has(item.href)))
      );
    }
    return true;
  });
  const pageCount = Math.max(1, Math.ceil(visibleUpdates.length / UPDATES_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const pageUpdates = visibleUpdates.slice((currentPage - 1) * UPDATES_PER_PAGE, currentPage * UPDATES_PER_PAGE);

  return (
    <AppShell title="Updates" showBottomNav>
      <div className="desktop-updates max-w-4xl">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight lg:text-5xl">Updates</h1>
            <p role="status" className="mt-2 text-sm text-[var(--muted)]">
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </p>
          </div>
          <button
            type="button"
            onClick={markAllUpdatesRead}
            disabled={unreadCount === 0}
            className="min-h-11 cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3 text-sm font-bold text-[var(--lime)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Mark all read
          </button>
        </header>

        <div role="group" aria-label="Filter updates" className="my-3 flex flex-wrap gap-1">
          {(['All', 'Unread', 'Actions'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={filter === tab}
              onClick={() => {
                setFilter(tab);
                setPage(1);
              }}
              className={`min-h-11 cursor-pointer rounded-lg px-3 text-sm font-bold ${filter === tab
                ? 'bg-[var(--lime-tint)] text-[var(--lime)]'
                : 'text-[var(--muted)] hover:bg-[var(--surface)]'}`}
            >
              {tab}
            </button>
          ))}
        </div>

        {pageUpdates.length ? (
          <>
            <ul className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {pageUpdates.map((item) => (
                <li key={item.id} className="py-2.5">
                  <article className="desktop-update-row grid items-center gap-x-4 gap-y-1 sm:grid-cols-[1fr_auto]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 text-sm">
                        <span className={`font-bold ${statusColors[item.kind]}`}>{item.kind === 'Vote' ? 'Ballot' : item.kind}</span>
                        <span className="text-[var(--muted)]">{item.timeAgo}</span>
                        {item.unread ? <span className="text-[13px] text-[var(--lime)]">Unread</span> : null}
                      </div>
                      <h2 className="text-base font-extrabold leading-snug">{item.title}</h2>
                      <p className="max-w-2xl text-[14px] leading-snug text-[var(--muted)]">{item.subtitle}</p>
                    </div>
                    {item.href ? (
                      <Link
                        to={item.href}
                        onClick={() => markUpdateRead(item.id)}
                        className="inline-flex min-h-10 w-fit items-center rounded-lg bg-[var(--surface-2)] px-3 text-sm font-bold text-[var(--lime)] hover:bg-[var(--surface-3)]"
                      >
                        {item.kind === 'Vote' ? 'Review ballot' : 'View project'}{' '}
                        <span className="sr-only">for {item.title}</span>
                      </Link>
                    ) : item.kind === 'Refund' && item.claimAmountLkr ? (
                      item.claimed ? (
                        <p role="status" className="text-sm font-bold text-[var(--lime)]">Claimed {formatRs(item.claimAmountLkr)}</p>
                      ) : isBacker ? (
                        <button
                          type="button"
                          onClick={() => claimRefund(item.id)}
                          className="min-h-11 w-fit cursor-pointer rounded-lg bg-[var(--lime)] px-3 text-sm font-bold text-[var(--lime-ink)]"
                        >
                          Claim {formatRs(item.claimAmountLkr)}
                        </button>
                      ) : null
                    ) : null}
                  </article>
                </li>
              ))}
            </ul>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} label="Updates pages" />
          </>
        ) : (
          <p className="rounded-xl border border-[var(--border-subtle)] p-4 text-[var(--muted)]">
            {filter === 'Unread' ? 'No unread updates.' : filter === 'Actions' ? 'Nothing needs your attention right now.' : 'Project activity will appear here.'}
          </p>
        )}
      </div>
    </AppShell>
  );
}
