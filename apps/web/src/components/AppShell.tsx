import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useAppState } from '@/state/useAppState';
import { AdminAccessLink } from './AdminAccessLink';
import { BottomNav } from './BottomNav';
import { BellIcon, ProvenMark } from './Icons';
import { AccountBadge, UserMenu } from './UserMenu';

interface AppShellProps {
  title: string;
  children: ReactNode;
  showBottomNav?: boolean;
  hasMobileActionBar?: boolean;
  hideMobileBrandHeader?: boolean;
}

export function AppShell({
  title,
  children,
  showBottomNav = false,
  hasMobileActionBar = false,
  hideMobileBrandHeader = false,
}: AppShellProps) {
  const { currentUser, unreadCount } = useAppState();
  const inAdmin = useLocation().pathname.startsWith('/admin');
  // Wide screens have a sidebar, so the account sits in a bar at the top right of the page.
  const sidebar = useMediaQuery('(min-width: 64rem)');

  useEffect(() => {
    document.title = `${title} | Proven`;
  }, [title]);

  return (
    <div className="proven-app relative flex min-h-dvh w-full flex-col text-[var(--text)]">
      <a
        href="#main-content"
        className="visually-hidden fixed left-4 top-3 z-50 rounded-full bg-[var(--lime)] px-4 py-2 text-[14px] font-extrabold text-[var(--lime-ink)]"
      >
        Skip to content
      </a>

      <header
        className={[
          'proven-app-header no-print sticky top-0 z-30 w-full bg-[color-mix(in_srgb,var(--bg)_96%,transparent)] md:border-b md:border-[var(--border-subtle)] md:bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] md:backdrop-blur-md',
          hideMobileBrandHeader ? 'max-md:hidden' : '',
        ].join(' ')}
      >
        <div className="proven-header-content mx-auto flex w-full max-w-[1160px] items-center justify-between gap-2 px-5 pb-2 pt-[calc(var(--safe-top)+8px)] md:px-8 md:py-3.5">
          <Link to="/" className="proven-brand flex shrink-0 items-center gap-2.5">
            <ProvenMark />
            <span className="flex flex-col leading-none">
              <span className="whitespace-nowrap text-[24px] font-extrabold tracking-[-0.035em] md:text-[22px]">Proven</span>
              {inAdmin ? (
                <span className="ml-4 mt-0.5 text-[18px] font-extrabold tracking-[-0.035em] text-[var(--lime)] md:text-[16px]">
                  Admin
                </span>
              ) : null}
            </span>
          </Link>

          <BottomNav showOnMobile={showBottomNav} />

          {sidebar ? <AccountBadge /> : (
            <div className="proven-account flex items-center gap-2">
              <UserMenu />
              {currentUser ? (
              <Link
                to="/updates"
                aria-label={
                  unreadCount > 0 ? `Updates, ${unreadCount} new` : 'Updates'
                }
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97] md:hidden"
              >
                <BellIcon width={20} height={20} />
                {unreadCount > 0 ? (
                  <i
                    aria-hidden="true"
                    className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--lime)] shadow-[0_0_0_2px_var(--surface-2)]"
                  />
                ) : null}
              </Link>
              ) : null}
            </div>
          )}
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={[
          'proven-main mx-auto w-full max-w-[1160px] flex-1 px-5 outline-none md:scroll-mt-20 md:px-8 md:py-8',
          hideMobileBrandHeader
            ? 'max-md:pt-[calc(var(--safe-top)+8px)]'
            : 'max-md:pt-3',
          showBottomNav || hasMobileActionBar
            ? 'max-md:pb-[calc(var(--safe-bottom)+120px)]'
            : 'max-md:pb-[calc(var(--safe-bottom)+28px)]',
        ].join(' ')}
      >
        {sidebar ? (
          <div className="proven-topbar no-print mb-4 flex items-center justify-end gap-2">
            <AdminAccessLink />
            <UserMenu />
          </div>
        ) : null}
        {children}
      </main>

      {showBottomNav ? (
        <div
          aria-hidden="true"
          className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-10 h-[104px] bg-gradient-to-t from-[var(--bg)] via-[color-mix(in_srgb,var(--bg)_88%,transparent)] via-50% to-transparent md:hidden"
        />
      ) : null}
    </div>
  );
}
