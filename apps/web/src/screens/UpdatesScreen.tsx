import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CheckIcon } from '@/components/Icons';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

export function UpdatesScreen() {
  const { updates, unreadCount, claimRefund, markUpdateRead } = useAppState();

  return (
    <AppShell title="Updates" showBottomNav>
      <header className="flex h-12 items-center justify-between">
        <h1 className="text-[32px] font-extrabold tracking-[-0.035em] lg:text-[40px]">
          Updates
        </h1>
        <span
          aria-live="polite"
          className="text-[14px] font-bold text-[var(--muted)]"
        >
          {unreadCount > 0 ? `${unreadCount} new` : 'All caught up'}
        </span>
      </header>

      <ul className="mt-4 grid grid-cols-1 gap-3 md:mt-6 md:grid-cols-2 md:gap-4">
        {updates.map((item) => {
          const isRefund = item.kind === 'Refund';
          const badgeClass = isRefund
            ? 'bg-[var(--coral-tint)] text-[var(--coral)]'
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

                <div className="mt-2.5 text-[17px] font-extrabold tracking-[-0.01em]">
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

                <div className="mt-0.5 text-[14px] text-[var(--muted)]">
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
                    ? 'proven-card-host transition-transform hover:bg-[#1b261e] active:scale-[0.985]'
                    : ''
                } w-full rounded-[24px] bg-[var(--surface)] px-[18px] py-4`}
              >
                {cardInner}
              </article>
            </li>
          );
        })}
      </ul>
    </AppShell>
  );
}
