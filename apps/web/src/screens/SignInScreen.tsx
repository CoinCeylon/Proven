import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import {
  ChevronLeftIcon,
  EyeIcon,
  EyeOffIcon,
  WalletIcon,
} from '@/components/Icons';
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
};

export function SignInScreen() {
  const navigate = useNavigate();
  const {
    availableUsers,
    signInWithEmail,
    connectWallet,
    signInAsPersona,
  } = useAppState();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) return;
    signInWithEmail(email);
    navigate('/dashboard');
  }

  return (
    <AppShell title="Sign in" hideMobileBrandHeader>
      <div className="flex items-center gap-3.5">
        <Link
          to="/"
          aria-label="Back"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97] md:w-auto md:gap-2 md:px-4"
        >
          <ChevronLeftIcon />
          <span className="hidden text-[14px] font-bold md:inline">
            Discover
          </span>
        </Link>
        <div>
          <h1 className="text-[24px] font-extrabold tracking-[-0.03em] lg:text-[32px]">
            Sign in to Proven
          </h1>
          <p className="text-[14px] text-[var(--muted)]">
            Use your university Campus account or connect a Cardano Preprod
            wallet.
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <section className="proven-surface rounded-[28px] p-6">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
            Campus account
          </h2>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            No crypto extension needed. Includes a custodial Campus Wallet.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
            <div>
              <label
                htmlFor="email"
                className="block text-[13px] font-bold text-[var(--muted)]"
              >
                University or sponsor email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@uom.lk"
                className="mt-1.5 min-h-[48px] w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg)] px-4 text-[16px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--lime)] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="current-password"
                  className="block text-[13px] font-bold text-[var(--muted)]"
                >
                  Password
                </label>
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 px-2 text-[12px] font-bold text-[var(--muted)] hover:text-[var(--text)]"
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <input
                id="current-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1.5 min-h-[48px] w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg)] px-4 text-[16px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--lime)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="mt-2 flex h-[54px] w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[16px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.98]"
            >
              Sign in
            </button>
          </form>
        </section>

        <div className="flex flex-col gap-5">
          <section className="proven-surface rounded-[28px] p-6">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
              Connect Cardano wallet
            </h2>
            <p className="mt-1 text-[14px] text-[var(--muted)]">
              CIP-30 Preprod testnet wallets for direct escrow signing.
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              {(['Lace', 'Eternl'] as const).map((provider) => (
                <button
                  key={provider}
                  type="button"
                  onClick={() => {
                    connectWallet(provider);
                    navigate('/dashboard');
                  }}
                  className="flex min-h-[60px] w-full cursor-pointer items-center justify-between rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 text-left transition-colors hover:border-[var(--border-hover)] active:scale-[0.985]"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--lime-tint)] text-[var(--lime)]">
                      <WalletIcon />
                    </span>
                    <span>
                      <span className="block text-[15px] font-extrabold">
                        {provider} wallet
                      </span>
                      <span className="block text-[12px] text-[var(--muted)]">
                        Cardano Preprod · CIP-30
                      </span>
                    </span>
                  </span>
                  <span className="text-[13px] font-bold text-[var(--lime)]">
                    Connect ›
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="proven-surface rounded-[28px] p-6">
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">
              Quick demo accounts
            </h2>
            <p className="mt-1 text-[13px] text-[var(--muted)]">
              Jump straight into any Proven role from the system architecture.
            </p>
            <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {availableUsers.map((user) => {
                const badge = ROLE_BADGES[user.role];
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => {
                      signInAsPersona(user.id);
                      navigate('/dashboard');
                    }}
                    className="flex min-h-[64px] cursor-pointer flex-col justify-between rounded-[18px] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 text-left transition-colors hover:border-[var(--border-hover)]"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-[14px] font-extrabold text-[var(--text)]">
                        {user.name}
                      </span>
                      <span
                        className={`flex-none whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${badge.color}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <span className="mt-1 block text-[12px] text-[var(--muted)]">
                      {user.affiliation}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <CalloutCard variant="midnight" icon="shield">
            Signing in never reveals how you vote. Your Midnight commitment and
            nullifiers stay decoupled from your public Cardano address.
          </CalloutCard>
        </div>
      </div>
    </AppShell>
  );
}
