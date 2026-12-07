import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { CopyButton } from '@/components/CopyButton';
import {
  CheckIcon,
  ChevronLeftIcon,
  LogOutIcon,
  WalletIcon,
} from '@/components/Icons';
import { useAppState } from '@/state/useAppState';

export function ProfileScreen() {
  const navigate = useNavigate();
  const {
    currentUser,
    notificationPrefs,
    toggleNotificationPref,
    connectWallet,
    signOut,
  } = useAppState();

  if (!currentUser) {
    return (
      <AppShell title="Profile">
        <section className="proven-surface mx-auto mt-8 max-w-[460px] rounded-[28px] p-6 text-center">
          <h1 className="text-[24px] font-extrabold">Not signed in</h1>
          <p className="mt-2 text-[14px] text-[var(--muted)]">
            Sign in with your university email or connect a Cardano Preprod
            wallet to view your profile.
          </p>
          <Link
            to="/signin"
            className="mt-5 inline-flex h-12 items-center justify-center rounded-full bg-[var(--lime)] px-6 text-[15px] font-extrabold text-[var(--lime-ink)]"
          >
            Go to Sign in
          </Link>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell title="Profile & Wallet" hideMobileBrandHeader>
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/dashboard"
          aria-label="Back to Dashboard"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97] md:w-auto md:gap-2 md:px-4"
        >
          <ChevronLeftIcon />
          <span className="hidden text-[14px] font-bold md:inline">
            Dashboard
          </span>
        </Link>

        <Link
          to="/signin"
          className="inline-flex min-h-[42px] items-center rounded-full bg-[var(--surface-2)] px-4 text-[13px] font-bold text-[var(--text)] hover:bg-[var(--surface-3)]"
        >
          Switch account
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <section className="proven-surface rounded-[28px] p-6">
            <div className="flex items-center gap-4">
              <div
                aria-hidden="true"
                className="flex h-16 w-16 flex-none items-center justify-center rounded-full bg-[var(--lime)] text-[22px] font-extrabold text-[var(--lime-ink)]"
              >
                {currentUser.initials}
              </div>
              <div className="min-w-0">
                <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em]">
                  {currentUser.name}
                </h1>
                <div className="mt-0.5 text-[14px] text-[var(--muted)]">
                  {currentUser.affiliation}
                </div>
                <div className="font-mono-code mt-1 text-[13px] text-[var(--muted)]">
                  {currentUser.email}
                </div>
              </div>
            </div>
          </section>

          <section className="proven-surface rounded-[28px] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                Cardano wallet
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--lime-tint)] px-3 py-1 text-[12px] font-bold text-[var(--lime)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--lime)]" />
                Preprod Testnet
              </span>
            </div>

            <div className="mt-4 rounded-[20px] bg-[var(--bg)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[14px] font-bold">
                  <WalletIcon width={18} height={18} className="text-[var(--lime)]" />
                  {currentUser.walletProvider}
                </span>
                <span className="text-[15px] font-extrabold">
                  {currentUser.balanceAda} tADA
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <code className="font-mono-code truncate text-[13px] text-[var(--muted)]">
                  {currentUser.walletAddress}
                </code>
                <CopyButton
                  value={currentUser.walletAddress}
                  label="Copy wallet address"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {(['Lace', 'Eternl', 'Campus Wallet'] as const).map((provider) => {
                const active = currentUser.walletProvider === provider;
                return (
                  <button
                    key={provider}
                    type="button"
                    aria-pressed={active}
                    onClick={() => connectWallet(provider)}
                    className={`min-h-[40px] cursor-pointer rounded-full px-3.5 text-[13px] font-bold transition-colors ${
                      active
                        ? 'bg-[var(--text)] text-[var(--lime-ink)]'
                        : 'bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface-3)]'
                    }`}
                  >
                    {provider}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <CalloutCard
            variant="midnight"
            icon="shield"
            title="Midnight ZK voting identity"
          >
            Commitment registered on Midnight testnet. Nullifiers spent:{' '}
            <b className="text-[var(--text)]">{currentUser.nullifiersUsed}</b>.
            Proof server ready for secret ballots.
          </CalloutCard>

          <section className="proven-surface rounded-[28px] p-6">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
              PWA notifications
            </h2>
            <p className="mt-1 text-[13px] text-[var(--muted)]">
              Stay alerted when votes open, tranches release, or refunds unlock.
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              {(
                [
                  {
                    key: 'milestoneVotes',
                    label: 'Milestone votes open',
                    hint: 'Alert when advisor signs evidence',
                  },
                  {
                    key: 'trancheReleases',
                    label: 'Tranche releases',
                    hint: 'Cardano payout confirmations',
                  },
                  {
                    key: 'refundAlerts',
                    label: 'Automatic refund ready',
                    hint: 'Missed deadlines or rejected votes',
                  },
                ] as const
              ).map((pref) => {
                const enabled = notificationPrefs[pref.key];
                return (
                  <button
                    key={pref.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => toggleNotificationPref(pref.key)}
                    className="flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-3 rounded-[20px] bg-[var(--surface-2)] px-4 py-2 text-left transition-colors hover:bg-[var(--surface-3)]"
                  >
                    <span>
                      <span className="block text-[14px] font-extrabold">
                        {pref.label}
                      </span>
                      <span className="block text-[12px] text-[var(--muted)]">
                        {pref.hint}
                      </span>
                    </span>
                    <span
                      className={`inline-flex h-7 items-center gap-1 rounded-full px-3 text-[12px] font-extrabold ${
                        enabled
                          ? 'bg-[var(--lime-tint)] text-[var(--lime)]'
                          : 'bg-[var(--surface-3)] text-[var(--muted)]'
                      }`}
                    >
                      {enabled ? <CheckIcon /> : null}
                      <span>{enabled ? 'On' : 'Off'}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <button
            type="button"
            onClick={() => {
              signOut();
              navigate('/');
            }}
            className="flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--coral)] bg-transparent text-[15px] font-extrabold text-[var(--coral)] transition-colors hover:bg-[var(--coral-tint)]"
          >
            <LogOutIcon />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </AppShell>
  );
}
