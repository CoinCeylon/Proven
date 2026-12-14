import type { ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';
import { LockedPreview } from '@/components/LockedPreview';
import { useAppState } from '@/state/useAppState';
import type { AdminConsole } from '@/lib/adminData';
import { buttonClass } from './styles';

/** Header, admin gate and messages shared by the admin pages. The menu lives in the main navigation. */
export function AdminPage({
  title,
  description,
  admin,
  children,
}: {
  title: string;
  description: string;
  admin: AdminConsole;
  children: ReactNode;
}) {
  return (
    <AppShell title={title} showBottomNav>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-[var(--border-subtle)] pb-5">
        <div className="min-w-0">
          <h1 className="text-4xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-2 text-[var(--muted)]">{description}</p>
        </div>
        {admin.me && admin.mode !== 'mock' ? <AdminSession admin={admin} /> : null}
      </header>

      {admin.me ? null : <AdminGate admin={admin} />}
      {admin.me && admin.mode === 'mock' ? (
        <p className="proven-surface mt-5 rounded-[20px] px-4 py-3 text-[14px] text-[var(--muted)]">
          <b className="text-[var(--text)]">Preview data.</b> Changes stay in this browser tab. With Supabase set up, an admin
          signs in by signing a message with their wallet.
        </p>
      ) : null}

      {admin.me && admin.notice ? (
        <div
          role={admin.notice.tone === 'error' ? 'alert' : 'status'}
          className={`mt-4 flex items-start justify-between gap-3 rounded-[18px] px-4 py-3 text-[14px] font-semibold ${
            admin.notice.tone === 'error' ? 'bg-[var(--coral-tint)] text-[var(--coral)]' : 'bg-[var(--lime-tint)] text-[var(--lime)]'
          }`}
        >
          <span className="break-words">{admin.notice.text}</span>
          <button type="button" onClick={admin.dismissNotice} className="cursor-pointer text-[14px] font-bold opacity-80 hover:opacity-100">
            Dismiss
          </button>
        </div>
      ) : null}

      {admin.me && admin.loadError ? (
        <p role="alert" className="proven-surface mt-4 rounded-[24px] p-5 text-sm text-[var(--coral)]">
          Could not load the admin data: {admin.loadError}
        </p>
      ) : null}

      {admin.me ? (admin.data ? children : admin.loading ? <AdminLoading /> : null) : null}
    </AppShell>
  );
}

/** Placeholder blocks in the shape of the admin pages while their data loads. */
function AdminLoading() {
  return (
    <div role="status" aria-label="Loading the admin data" className="mt-6 grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="proven-surface h-24 rounded-[24px] motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="proven-surface h-56 rounded-[24px] motion-safe:animate-pulse" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** Stands in for the admin pages until an admin signs in: blurred blocks with one button in the middle. */
function AdminGate({ admin }: { admin: AdminConsole }) {
  const { currentUser, openSignIn } = useAppState();
  const notAdmin = Boolean(currentUser) && currentUser?.role !== 'admin';
  const waiting = admin.busy === 'sign-in';
  const title = notAdmin ? 'This account is not an admin' : 'Admin access';
  const text = notAdmin
    ? `You are signed in as ${currentUser?.name}. Only admin wallets can access the admin panel. Sign in with an admin wallet to continue.`
    : currentUser
      ? 'Sign a message with your admin wallet to access the admin panel.'
      : 'Sign in with your admin wallet to access the admin panel.';

  return (
    <LockedPreview id="admin-gate-title" title={title} text={text}>
      <button
        type="button"
        disabled={waiting}
        onClick={() => (currentUser?.role === 'admin' ? void admin.unlock() : openSignIn())}
        className={`${buttonClass.primary} mt-4 min-h-11 px-6`}
      >
        {waiting ? 'Waiting for the wallet and the relayer…' : 'Login as admin'}
      </button>
      {admin.notice?.tone === 'error' ? (
        <p role="alert" className="mt-3 text-[14px] font-semibold text-[var(--coral)]">
          {admin.notice.text}
        </p>
      ) : null}
    </LockedPreview>
  );
}

/** Who holds the admin session. It lasts 8 hours. */
function AdminSession({ admin }: { admin: AdminConsole }) {
  return (
    <span className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-[var(--lime-tint)] px-3.5 text-[13px] font-bold text-[var(--lime)]">
      <i aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--lime)]" />
      Signed in as admin: {admin.me?.name}
    </span>
  );
}

/** A section heading in the admin pages, same size as elsewhere in the app. */
export function SectionTitle({ id, children, aside }: { id: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <h2 id={id} className="text-[20px] font-extrabold tracking-[-0.02em]">
        {children}
      </h2>
      {aside}
    </div>
  );
}
