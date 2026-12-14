import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { AdvisorRequestDialog } from '@/components/AdvisorRequestDialog';
import { ClubRequestDialog } from '@/components/ClubRequestDialog';
import { CopyButton } from '@/components/CopyButton';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import {
  CheckIcon,
  ChevronLeftIcon,
  LogOutIcon,
  WalletIcon,
} from '@/components/Icons';
import { useAdvisorRequest, useClubRequest } from '@/lib/adminData';
import { cardanoEnabled } from '@/lib/cardano/config';
import { useAppState } from '@/state/useAppState';

export function ProfileScreen() {
  const navigate = useNavigate();
  const {
    currentUser,
    notificationPrefs,
    toggleNotificationPref,
    connectWallet,
    signOut,
    openSignIn,
  } = useAppState();
  const [connecting, setConnecting] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [requestingClub, setRequestingClub] = useState(false);
  const { request: advisorRequest, refresh: refreshAdvisorRequest } = useAdvisorRequest(currentUser?.id);
  const { request: clubRequest, refresh: refreshClubRequest } = useClubRequest(currentUser?.id);

  async function handleConnect(provider: 'Lace' | 'Eternl' | 'Campus Wallet') {
    setWalletError(null);
    setConnecting(provider);
    try {
      await connectWallet(provider);
    } catch (e) {
      setWalletError(e instanceof Error ? e.message : 'Could not connect the wallet.');
    } finally {
      setConnecting(null);
    }
  }

  if (!currentUser) {
    return (
      <AppShell title="Profile">
        <section className="proven-surface mx-auto mt-8 max-w-[460px] rounded-[28px] p-6 text-center">
          <h1 className="text-[24px] font-extrabold">Not signed in</h1>
          <p className="mt-2 text-[14px] text-[var(--muted)]">
            Sign in with a wallet to see your profile.
          </p>
          <button
            type="button"
            onClick={openSignIn}
            className="mt-5 inline-flex h-12 cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] px-6 text-[15px] font-extrabold text-[var(--lime-ink)]"
          >
            Sign in
          </button>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell title="Profile" hideMobileBrandHeader>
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

        <button
          type="button"
          onClick={openSignIn}
          className="inline-flex min-h-[42px] cursor-pointer items-center rounded-full bg-[var(--surface-2)] px-4 text-[14px] font-bold text-[var(--text)] hover:bg-[var(--surface-3)]"
        >
          Switch wallet
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <section className="proven-surface rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6">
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
                {currentUser.email && !currentUser.email.endsWith('@wallet') ? (
                  <div className="mt-1 text-[14px] text-[var(--muted)]">{currentUser.email}</div>
                ) : null}
              </div>
            </div>
          </section>

          <section className="proven-surface rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
                Wallet
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--lime-tint)] px-3 py-1 text-[13px] font-bold text-[var(--lime)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--lime)]" />
                {cardanoEnabled ? 'Preprod wallet' : 'Test wallet'}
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
                <code className="font-mono-code truncate text-[14px] text-[var(--muted)]">
                  {currentUser.walletAddress}
                </code>
                <CopyButton
                  value={currentUser.walletAddress}
                  label="Copy wallet address"
                />
              </div>
            </div>

            {cardanoEnabled ? (
              // The wallet is the account: switching it here would move the account to another wallet unsigned.
              <p className="mt-4 text-sm text-[var(--muted)]">
                This wallet is your account. To use another wallet, sign out and sign in with it.
              </p>
            ) : (
            <>
            <p className="mt-4 text-sm text-[var(--muted)]">Choose a wallet provider.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(['Lace', 'Eternl', 'Campus Wallet'] as const).map((provider) => {
                const active = currentUser.walletProvider === provider;
                return (
                  <button
                    key={provider}
                    type="button"
                    aria-pressed={active}
                    disabled={connecting !== null}
                    onClick={() => void handleConnect(provider)}
                    className={`min-h-11 cursor-pointer rounded-xl px-3.5 text-[14px] font-bold transition-colors ${
                      active
                        ? 'bg-[var(--text)] text-[var(--lime-ink)]'
                        : 'bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface-3)]'
                    }`}
                  >
                    {connecting === provider ? 'Connecting…' : provider}
                  </button>
                );
              })}
            </div>
            {walletError ? (
              <p role="alert" className="mt-3 text-[14px] font-semibold text-[var(--coral)]">
                {walletError}
              </p>
            ) : null}
            </>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          {currentUser.role === 'advisor' || currentUser.role === 'admin' ? null : (
            <section className="proven-surface rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6" aria-labelledby="advisor-card">
              <div className="flex items-center justify-between gap-2">
                <h2 id="advisor-card" className="text-[20px] font-extrabold tracking-[-0.02em]">
                  Staff advisor
                </h2>
                {advisorRequest?.state === 'pending' ? (
                  <span className="rounded-full bg-[var(--amber-tint)] px-3 py-1 text-[12px] font-bold text-[var(--amber)]">Request sent</span>
                ) : null}
              </div>
              {advisorRequest?.state === 'pending' ? (
                <p className="mt-2 text-[14px] text-[var(--muted)]">
                  An admin is checking your request. Your role changes here once it is approved.
                </p>
              ) : (
                <>
                  <p className="mt-2 text-[14px] text-[var(--muted)]">
                    {advisorRequest?.state === 'rejected'
                      ? `Your last request was not approved${advisorRequest.note ? `: ${advisorRequest.note}` : ''}. You can send a new one.`
                      : 'Staff advisors approve campaigns and sign milestone evidence. Send your details and an admin will check them.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setRequesting(true)}
                    className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[var(--lime)] px-5 text-[14px] font-extrabold text-[var(--lime-ink)]"
                  >
                    Request to be an advisor
                  </button>
                </>
              )}
            </section>
          )}

          {currentUser.role === 'admin' || currentUser.role === 'officer' ? null : (
            <section className="proven-surface rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6" aria-labelledby="club-card">
              <div className="flex items-center justify-between gap-2">
                <h2 id="club-card" className="text-[20px] font-extrabold tracking-[-0.02em]">
                  Your club
                </h2>
                {clubRequest?.state === 'pending' ? (
                  <span className="rounded-full bg-[var(--amber-tint)] px-3 py-1 text-[12px] font-bold text-[var(--amber)]">Request sent</span>
                ) : null}
              </div>
              {clubRequest?.state === 'pending' ? (
                <p className="mt-2 text-[14px] text-[var(--muted)]">
                  An admin is checking your request for {clubRequest.name}. You become its treasurer once it is approved.
                </p>
              ) : (
                <>
                  <p className="mt-2 text-[14px] text-[var(--muted)]">
                    {clubRequest?.state === 'rejected'
                      ? `Your last request was not approved${clubRequest.note ? `: ${clubRequest.note}` : ''}. You can send a new one.`
                      : 'Run a club that is not on Proven yet? Send its details and an admin will add it. You become its treasurer and can start campaigns.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setRequestingClub(true)}
                    className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[var(--surface-2)] px-5 text-[14px] font-extrabold text-[var(--text)] hover:bg-[var(--surface-3)]"
                  >
                    Request a new club
                  </button>
                </>
              )}
            </section>
          )}

          <CalloutCard
            variant="midnight"
            icon="shield"
            title="Voting activity"
          >
            Votes cast:{' '}
            <b className="text-[var(--text)]">{currentUser.nullifiersUsed}</b>.
          </CalloutCard>

          <section className="proven-surface rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6">
            <ThemeSwitch className="max-w-sm" />
          </section>

          <section className="proven-surface rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
              Notification preferences
            </h2>
            <p className="mt-1 text-[14px] text-[var(--muted)]">
              Choose which updates count on the Updates badge. Saved on this device; every update still appears in
              Updates. Email and push alerts are not built yet.
            </p>

            <div className="mt-4 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {(
                [
                  {
                    key: 'milestoneVotes',
                    label: 'Milestone votes open',
                    hint: 'Updates when voting opens',
                  },
                  {
                    key: 'trancheReleases',
                    label: 'Milestone payments',
                    hint: 'Updates when milestone funds are released',
                  },
                  {
                    key: 'refundAlerts',
                    label: 'Refunds available',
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
                    className="flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-3 px-2 py-2 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  >
                    <span>
                      <span className="block text-[14px] font-extrabold">
                        {pref.label}
                      </span>
                      <span className="block text-[13px] text-[var(--muted)]">
                        {pref.hint}
                      </span>
                    </span>
                    <span
                      className={`inline-flex h-7 items-center gap-1 rounded-full px-3 text-[13px] font-extrabold ${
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
      {requestingClub ? <ClubRequestDialog onClose={() => setRequestingClub(false)} onSent={refreshClubRequest} /> : null}
      {requesting ? <AdvisorRequestDialog onClose={() => setRequesting(false)} onSent={refreshAdvisorRequest} /> : null}
    </AppShell>
  );
}
