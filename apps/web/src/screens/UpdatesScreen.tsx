import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CheckIcon } from '@/components/Icons';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

type UpdateFilter = 'All' | 'Unread' | 'Actions';

export function UpdatesScreen() {
  const {
    updates,
    unreadCount,
    claimRefund,
    markUpdateRead,
    markAllUpdatesRead,
  } = useAppState();
  const [filter, setFilter] = useState<UpdateFilter>('All');

  const visibleUpdates = useMemo(() => {
    if (filter === 'Unread') return updates.filter((u) => u.unread);
    if (filter === 'Actions') {
      return updates.filter(
        (u) => u.kind === 'Vote' || (u.kind === 'Refund' && !u.claimed),
      );
    }
    return updates;
  }, [filter, updates]);

  return (
    <AppShell title="Updates" showBottomNav>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-extrabold tracking-[-0.035em] lg:text-[40px]">
            Updates
          </h1>
          <span
            aria-live="polite"
            className="text-[14px] font-bold text-[var(--muted)]"
          >
            {unreadCount > 0 ? `${unreadCount} new` : 'All caught up'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter updates"
            className="flex gap-1.5"
          >
            {(['All', 'Unread', 'Actions'] as const).map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(tab)}
                  className={`min-h-[38px] cursor-pointer rounded-full px-3.5 text-[13px] transition-colors ${
                    active
                      ? 'bg-[var(--text)] font-extrabold text-[var(--lime-ink)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--surface-2)] font-bold text-[var(--text)]'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllUpdatesRead}
              className="min-h-[38px] cursor-pointer rounded-full px-3 text-[13px] font-bold text-[var(--lime)] hover:underline"
            >
              Mark all read
            </button>
          ) : null}
        </div>
      </header>

      <ul className="mt-5 grid grid-cols-1 gap-3.5 md:mt-6 md:grid-cols-2 md:gap-4">
        {visibleUpdates.map((item) => {
          const isRefund = item.kind === 'Refund';
          const badgeClass = isRefund
            ? 'bg-[var(--coral-tint)] text-[var(--coral)]'
            : item.kind === 'Vote'
              ? 'bg-[var(--amber-tint)] text-[var(--amber)]'
              : item.kind === 'Released'
                ? 'bg-[var(--lime-tint)] text-[var(--lime)]'
                : 'bg-[var(--surface-2)] text-[var(--muted)]';

          const cardInner = (
            <div className="flex h-full flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-bold ${badgeClass}`}
                  >
                    {item.kind}
                  </span>
                  <span className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                    <span>{item.timeAgo}</span>
                    {item.unread ? (
                      <i
                        aria-label="Unread"
                        className="h-[9px] w-[9px] rounded-full bg-[var(--lime)]"
                      />
                    ) : null}
                  </span>
                </div>

                <div className="mt-2.5 text-[18px] font-extrabold tracking-[-0.01em]">
                  {item.href ? (
                    <Link
                      to={item.href}
                      onClick={() => markUpdateRead(item.id)}
                      className="proven-card-link"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </div>

                <div className="mt-1 text-[14px] text-[var(--muted)]">
                  {item.subtitle}
                </div>
              </div>

              {isRefund && item.claimAmountLkr ? (
                item.claimed ? (
                  <div
                    role="status"
                    className="mt-3.5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--lime-tint)] text-[15px] font-extrabold text-[var(--lime)]"
                  >
                    <CheckIcon width={16} height={16} />
                    <span>Claimed {formatRs(item.claimAmountLkr)}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => claimRefund(item.id)}
                    className="mt-3.5 flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[16px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
                  >
                    Claim {formatRs(item.claimAmountLkr)}
                  </button>
                )
              ) : null}
            </div>
          );

          return (
            <li key={item.id} className="flex">
              <article
                className={`${
                  item.href
                    ? 'proven-card-host active:scale-[0.985]'
                    : ''
                } proven-surface w-full rounded-[24px] px-5 py-4`}
              >
                {cardInner}
              </article>
            </li>
          );
        })}

        {visibleUpdates.length === 0 ? (
          <li className="proven-surface col-span-full rounded-[24px] p-8 text-center text-[15px] text-[var(--muted)]">
            No updates in this filter.
          </li>
        ) : null}
      </ul>
    </AppShell>
  );
}
