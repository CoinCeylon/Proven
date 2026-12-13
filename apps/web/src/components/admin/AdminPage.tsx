import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import type { AdminConsole } from '@/lib/adminData';
import { buttonClass, fieldClass, labelClass } from './styles';

const SECTIONS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/people', label: 'People and registry', end: false },
  { to: '/admin/activity', label: 'Activity', end: false },
];

/** Header, sub-navigation, sign-in and messages shared by the admin pages. */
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
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <h1 className="text-4xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-2xl text-[var(--muted)]">{description}</p>
        <nav aria-label="Admin sections" className="mt-4 flex flex-wrap gap-1.5">
          {SECTIONS.map((s) => (
            <NavLink
              key={s.to}
              to={s.to}
              end={s.end}
              className={({ isActive }) =>
                `inline-flex min-h-11 items-center rounded-lg px-3 text-[14px] transition-colors ${
                  isActive
                    ? 'bg-[var(--lime-tint)] font-bold text-[var(--lime)]'
                    : 'font-semibold text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]'
                }`
              }
            >
              {s.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <AdminSignInCard admin={admin} />

      {admin.notice ? (
        <div
          role={admin.notice.tone === 'error' ? 'alert' : 'status'}
          className={`mt-4 flex items-start justify-between gap-3 rounded-[18px] px-4 py-3 text-[14px] font-semibold ${
            admin.notice.tone === 'error' ? 'bg-[var(--coral-tint)] text-[var(--coral)]' : 'bg-[var(--lime-tint)] text-[var(--lime)]'
          }`}
        >
          <span className="break-words">{admin.notice.text}</span>
          <button type="button" onClick={admin.dismissNotice} className="cursor-pointer text-[13px] font-bold opacity-80 hover:opacity-100">
            Dismiss
          </button>
        </div>
      ) : null}

      {admin.loadError ? (
        <p role="alert" className="proven-surface mt-4 rounded-[24px] p-5 text-sm text-[var(--coral)]">
          Could not load the admin data: {admin.loadError}
        </p>
      ) : null}

      {admin.data ? children : admin.loading ? <p className="mt-6 text-sm text-[var(--muted)]">Loading…</p> : null}
    </AppShell>
  );
}

function AdminSignInCard({ admin }: { admin: AdminConsole }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (admin.mode === 'mock') {
    return (
      <p className="proven-surface mt-5 rounded-[20px] px-4 py-3 text-[14px] text-[var(--muted)]">
        <b className="text-[var(--text)]">Preview data.</b> Changes stay in this browser tab. With Supabase set up, admins sign
        in with their own account before they can change anything.
      </p>
    );
  }

  if (admin.me) {
    return (
      <div className="proven-surface mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3">
        <p className="text-[14px]">
          Signed in as <b>{admin.me.name}</b>
          {admin.signedInEmail ? <span className="text-[var(--muted)]"> · {admin.signedInEmail}</span> : null}
        </p>
        <button type="button" onClick={() => void admin.signOut()} className={buttonClass.secondary}>
          Sign out
        </button>
      </div>
    );
  }

  return (
    <form
      className="proven-surface mt-5 rounded-[24px] p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void admin.signIn(email, password);
      }}
    >
      <h2 className="text-[18px] font-extrabold">Sign in to make changes</h2>
      <p className="mt-1 text-[14px] text-[var(--muted)]">
        Anyone on the team can look. Changes need an admin account, made with <code className="font-mono-code text-[13px]">supabase/add-admin.mjs</code>.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className={labelClass}>
          Email
          <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={fieldClass}
          />
        </label>
        <button type="submit" disabled={admin.busy === 'sign-in'} className={`${buttonClass.primary} min-h-11`}>
          {admin.busy === 'sign-in' ? 'Signing in…' : 'Sign in'}
        </button>
      </div>
    </form>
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
