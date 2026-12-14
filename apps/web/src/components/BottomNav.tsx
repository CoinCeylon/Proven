import { NavLink, useLocation } from 'react-router-dom';
import { useAppState } from '@/state/useAppState';
import { advisedBy, advisorEvidenceQueue } from '@/lib/advisorQueue';
import { useAdminConsole, adminAlerts } from '@/lib/adminData';
import { BellIcon, CheckIcon, ChevronLeftIcon, DashboardIcon, DiscoverIcon, ShieldCheckIcon, UserIcon, VotesIcon } from './Icons';

interface BottomNavProps {
  showOnMobile?: boolean;
}

export function BottomNav({ showOnMobile = true }: BottomNavProps) {
  const { campaigns, currentUser, role, unreadCount } = useAppState();
  const isAdvisor = role === 'advisor';
  const approvalsCount = isAdvisor
    ? advisedBy(campaigns, currentUser?.id).filter((c) => c.approval === 'pending').length +
      advisorEvidenceQueue(campaigns, currentUser?.id).filter((q) => !q.milestone.advisorSigned).length
    : 0;
  const { pathname } = useLocation();
  const isBallot = pathname.endsWith('/vote');
  const isProject = pathname.startsWith('/campaigns/') && !isBallot;

  const itemClass = ({ isActive }: { isActive: boolean }) =>
    [
      'flex flex-1 md:flex-initial flex-col md:flex-row items-center justify-center gap-[3px] md:gap-2 min-h-[44px] md:px-4 rounded-[22px] md:rounded-full text-[13px] md:text-[14px] transition-colors',
      isActive
        ? 'bg-[var(--selected-tint)] font-extrabold text-[var(--text)] shadow-[inset_0_0_0_1px_var(--selected-line)]'
        : 'font-semibold text-[var(--muted)] hover:text-[var(--text)]',
    ].join(' ');

  if (pathname.startsWith('/admin')) return <AdminMenu itemClass={itemClass} showOnMobile={showOnMobile} />;

  return (
    <nav
      aria-label="Main"
      className={[
        'proven-main-nav no-print z-30 flex gap-1 rounded-[30px] bg-[var(--surface-2)] p-1.5 shadow-[inset_0_0_0_1px_var(--border-subtle)]',
        showOnMobile
          ? 'max-md:fixed max-md:inset-x-3 max-md:bottom-[calc(var(--safe-bottom)+10px)] max-md:h-[68px]'
          : 'max-md:hidden',
        'md:static md:h-auto md:rounded-full md:bg-[var(--surface)] md:p-1',
      ].join(' ')}
    >
      <NavLink to="/" end className={itemClass} data-section-active={isProject || pathname.startsWith('/clubs/')}>
        {({ isActive }) => (
          <>
            <DiscoverIcon
              strokeWidth={isActive ? 2.4 : 2}
              className="md:h-[18px] md:w-[18px]"
            />
            <span>Discover</span>
          </>
        )}
      </NavLink>

      <NavLink to="/dashboard" className={itemClass}>
        {({ isActive }) => (
          <>
            <DashboardIcon
              strokeWidth={isActive ? 2.4 : 2}
              className="md:h-[18px] md:w-[18px]"
            />
            <span>Dashboard</span>
          </>
        )}
      </NavLink>

      {role === 'admin' ? (
        <AdminTab className={itemClass} />
      ) : isAdvisor ? (
        <NavLink to="/approvals" className={itemClass}>
          {({ isActive }) => (
            <>
              <span className="relative inline-flex">
                <CheckIcon
                  strokeWidth={isActive ? 3 : 2.4}
                  className="md:h-[18px] md:w-[18px]"
                />
                {approvalsCount > 0 ? (
                  <i
                    aria-hidden="true"
                    className="absolute -right-1.5 -top-1 min-w-4 rounded-full bg-[var(--lime)] px-1 text-center text-[12px] font-extrabold not-italic leading-4 text-[var(--lime-ink)]"
                  >
                    {approvalsCount}
                  </i>
                ) : null}
              </span>
              <span>
                Approvals
                {approvalsCount > 0 ? <span className="sr-only">, {approvalsCount} waiting</span> : null}
              </span>
            </>
          )}
        </NavLink>
      ) : (
        <NavLink to="/votes" className={itemClass} data-section-active={isBallot}>
          {({ isActive }) => (
            <>
              <VotesIcon
                strokeWidth={isActive ? 2.4 : 2}
                className="md:h-[18px] md:w-[18px]"
              />
              <span>Votes</span>
            </>
          )}
        </NavLink>
      )}

      {currentUser ? (
        <NavLink to="/updates" className={itemClass}>
          {({ isActive }) => (
            <>
              <span className="relative inline-flex">
                <BellIcon
                  strokeWidth={isActive ? 2.4 : 2}
                  className="md:h-[18px] md:w-[18px]"
                />
                {unreadCount > 0 ? (
                  <i
                    aria-hidden="true"
                    className="absolute -right-0.5 top-0 h-2 w-2 rounded-full bg-[var(--lime)] ring-2 ring-[var(--surface-2)]"
                  />
                ) : null}
              </span>
              <span>Updates</span>
            </>
          )}
        </NavLink>
      ) : null}
    </nav>
  );
}

/** The admin's tab, with a count of alerts that need someone. */
function AdminTab({ className }: { className: (state: { isActive: boolean }) => string }) {
  const { data, me, meKey, now } = useAdminConsole();
  const count = data && me ? adminAlerts(data, meKey, now).length : 0;
  return (
    <NavLink to="/admin" className={className}>
      {({ isActive }) => (
        <>
          <span className="relative inline-flex">
            <ShieldCheckIcon strokeWidth={isActive ? 2.4 : 2} className="md:h-[18px] md:w-[18px]" />
            {count > 0 ? (
              <i
                aria-hidden="true"
                className="absolute -right-1.5 -top-1 min-w-4 rounded-full bg-[var(--coral)] px-1 text-center text-[12px] font-extrabold not-italic leading-4 text-[var(--bg)]"
              >
                {count}
              </i>
            ) : null}
          </span>
          <span>
            Admin
            {count > 0 ? <span className="sr-only">, {count} alerts</span> : null}
          </span>
        </>
      )}
    </NavLink>
  );
}

const ADMIN_MENU = [
  { to: "/admin", label: "Overview", end: true, Icon: DashboardIcon },
  { to: '/admin/advisors', label: 'Advisors', end: false, Icon: UserIcon },
  { to: "/admin/activity", label: "Activity", end: false, Icon: BellIcon },
];

/** The menu on the admin pages, in place of the main one. */
function AdminMenu({
  itemClass,
  showOnMobile,
}: {
  itemClass: (state: { isActive: boolean }) => string;
  showOnMobile: boolean;
}) {
  return (
    <nav
      aria-label="Main"
      className={[
        "proven-main-nav no-print z-30 flex gap-1 rounded-[30px] bg-[var(--surface-2)] p-1.5 shadow-[inset_0_0_0_1px_var(--border-subtle)]",
        showOnMobile
          ? "max-md:fixed max-md:inset-x-3 max-md:bottom-[calc(var(--safe-bottom)+10px)] max-md:h-[68px]"
          : "max-md:hidden",
        "md:static md:h-auto md:rounded-full md:bg-[var(--surface)] md:p-1",
      ].join(" ")}
    >
      {ADMIN_MENU.map(({ to, label, end, Icon }) => (
        <NavLink key={to} to={to} end={end} className={itemClass}>
          {({ isActive }) => (
            <>
              <Icon
                strokeWidth={isActive ? 2.4 : 2}
                className="md:h-[18px] md:w-[18px]"
              />
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
      <NavLink to="/dashboard" className={itemClass}>
        <ChevronLeftIcon className="md:h-[18px] md:w-[18px]" />
        <span>Exit admin</span>
      </NavLink>
    </nav>
  );
}
