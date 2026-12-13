import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import type { UserRole } from '@/data/types';
import { useAppState } from '@/state/useAppState';

const ROLE_BADGES: Record<UserRole, { label: string; color: string }> = {
  backer: {
    label: 'Backer',
    color: 'bg-[var(--lime-tint)] text-[var(--lime)]',
  },
  officer: {
    label: 'Club Treasurer',
    color: 'bg-[var(--amber-tint)] text-[var(--amber)]',
  },
  advisor: {
    label: 'Staff Advisor',
    color: 'bg-[var(--periwinkle-tint)] text-[var(--periwinkle)]',
  },
  auditor: {
    label: 'Auditor',
    color: 'bg-[var(--surface-3)] text-[var(--text)]',
  },
  admin: {
    label: 'Proven Admin',
    color: 'bg-[var(--coral-tint)] text-[var(--coral)]',
  },
};

export function SignInScreen() {
  const navigate = useNavigate();
  const { availableUsers, signInAsPersona } = useAppState();

  return (
    <AppShell title="Choose a demo account" hideMobileBrandHeader>
      <div className="desktop-account-picker mx-auto max-w-3xl pb-8">
        <div>
          <Link to="/" className="inline-flex min-h-11 items-center font-bold text-[var(--muted)] hover:text-[var(--text)]">
            Back to Discover
          </Link>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight">Choose a demo account</h1>
          <p className="mt-3 max-w-lg text-[var(--muted)]">
            Explore Proven as a backer, club treasurer, staff advisor, auditor, or Proven admin. Each role uses sample data.
          </p>
        </div>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {availableUsers.map((user) => {
            const badge = ROLE_BADGES[user.role];
            return (
              <li key={user.id}>
                <button
                  type="button"
                  onClick={() => {
                    signInAsPersona(user.id);
                    navigate('/dashboard');
                  }}
                  className="flex min-h-24 w-full cursor-pointer flex-col items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-left hover:bg-[var(--surface-hover)]"
                >
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${badge.color}`}>{badge.label}</span>
                  <span className="text-lg font-extrabold">{user.name}</span>
                  <span className="text-sm text-[var(--muted)]">{user.affiliation}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </AppShell>
  );
}
