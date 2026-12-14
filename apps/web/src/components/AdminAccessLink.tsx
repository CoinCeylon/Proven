import { Link, useLocation } from 'react-router-dom';
import { useAppState } from '@/state/useAppState';
import { ShieldCheckIcon } from './Icons';

/** The admin's way into the admin panel, beside the account menu. Hidden on the admin pages. */
export function AdminAccessLink() {
  const { currentUser } = useAppState();
  const { pathname } = useLocation();
  if (currentUser?.role !== 'admin' || pathname.startsWith('/admin')) return null;

  return (
    <Link
      to="/admin"
      className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[var(--lime)] px-4 text-[13px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
    >
      <ShieldCheckIcon width={16} height={16} />
      <span>Access admin panel</span>
    </Link>
  );
}
