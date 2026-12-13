import { useEffect } from 'react';
import { CheckIcon, LockIcon, ProvenMark, ShieldCheckIcon, WalletIcon } from '@/components/Icons';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import { useAppState } from '@/state/useAppState';

const REPO = 'https://github.com/CoinCeylon/Proven';

const STEPS = [
  {
    title: 'A club proposes',
    body: 'The treasurer sets a goal, splits it into milestones with deadlines, and a staff advisor approves it. Both sign the escrow on Cardano.',
  },
  {
    title: 'You back it',
    body: 'Pay tADA from your Lace wallet into the campaign’s escrow. Nobody can take it out alone, not even the club.',
  },
  {
    title: 'The club shows proof',
    body: 'Receipts and photos for each milestone, checked and co-signed by the advisor before backers vote.',
  },
  {
    title: 'Backers decide in secret',
    body: 'Votes are counted on Midnight without showing who voted what. 60% yes releases the payment; otherwise backers are refunded.',
  },
];

const AUDIENCES = [
  { title: 'Backers', body: 'Alumni, students and parents who want to see where their money goes, milestone by milestone.' },
  { title: 'Club treasurers', body: 'Raise funds for events and projects, and show a clean record to the next committee.' },
  { title: 'Staff advisors', body: 'Approve campaigns and check receipts. Every payment needs your signature and the backers’ vote.' },
];

/** The escrow, as an example: one milestone paid, one in a vote, one still locked. */
function EscrowExample() {
  const rows = [
    { label: 'Venue booked', share: '30%', state: 'Released', tone: 'lime' as const, icon: <CheckIcon width={14} height={14} /> },
    { label: 'Event held', share: '40%', state: 'Vote open · 64% yes', tone: 'amber' as const, icon: <ShieldCheckIcon width={14} height={14} /> },
    { label: 'Prizes paid', share: '30%', state: 'Locked', tone: 'muted' as const, icon: <LockIcon width={14} height={14} /> },
  ];
  const toneClass = { lime: 'text-[var(--lime)]', amber: 'text-[var(--amber)]', muted: 'text-[var(--muted)]' };
  const barClass = { lime: 'bg-[var(--lime)]', amber: 'bg-[var(--amber)]', muted: 'bg-[var(--surface-3)]' };
  return (
    <figure className="proven-surface rounded-[28px] border border-[var(--border-subtle)] p-5 sm:p-6">
      <figcaption className="flex items-center justify-between gap-3 text-[14px] font-semibold text-[var(--muted)]">
        <span>Example campaign</span>
        <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[13px]">Cardano escrow</span>
      </figcaption>
      <p className="mt-3 text-[20px] font-extrabold tracking-[-0.02em]">Hackathon Night 2027</p>
      <p className="mt-1 text-[15px] text-[var(--muted)]">Rs 300,000 goal · 41 backers</p>
      <div className="mt-4 flex h-[10px] gap-1" aria-hidden="true">
        <i className={`block flex-[30] rounded-full ${barClass.lime}`} />
        <i className={`block flex-[40] rounded-full ${barClass.amber}`} />
        <i className={`block flex-[30] rounded-full ${barClass.muted}`} />
      </div>
      <ol className="mt-4 divide-y divide-[var(--border-subtle)]">
        {rows.map((r, i) => (
          <li key={r.label} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className="block text-[16px] font-bold">
                {i + 1}. {r.label}
              </span>
              <span className={`mt-0.5 flex items-center gap-1.5 text-[14px] font-semibold ${toneClass[r.tone]}`}>
                {r.icon}
                {r.state}
              </span>
            </span>
            <span className="shrink-0 text-[15px] font-bold text-[var(--muted)]">{r.share}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** Public front page. Signing in (the wallet is the account) opens the app. */
export function LandingScreen() {
  const { openSignIn } = useAppState();

  useEffect(() => {
    document.title = 'Proven · Fund the progress, not the promise';
  }, []);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <header
        className="mx-auto flex max-w-[1120px] items-center justify-between gap-3 px-5 pb-3 sm:px-8"
        style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}
      >
        <a href="/" className="flex min-h-11 items-center gap-2.5" aria-label="Proven home">
          <ProvenMark />
          <span className="text-[20px] font-extrabold tracking-[-0.02em]">Proven</span>
          <span className="hidden rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[13px] font-semibold text-[var(--muted)] sm:inline">
            Preprod testnet
          </span>
        </a>
        <button
          type="button"
          onClick={openSignIn}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-[15px] font-bold transition-transform active:scale-[0.97]"
        >
          Sign in
        </button>
      </header>

      <main id="main-content" tabIndex={-1} className="outline-none">
        <section className="mx-auto grid max-w-[1120px] items-center gap-8 px-5 pb-12 pt-6 sm:px-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:gap-12 md:pt-14">
          <div>
            <p className="text-[15px] font-bold text-[var(--lime)]">Crowdfunding for university clubs and projects</p>
            <h1 className="mt-3 text-[38px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[52px]">
              Back campus projects.
              <br />
              Money moves only
              <br />
              <span className="text-[var(--lime)]">when the work is done.</span>
            </h1>
            <p className="mt-5 max-w-[540px] text-[17px] leading-relaxed text-[var(--muted)]">
              Clubs list what they will deliver at each milestone. Your tADA waits in a Cardano escrow, and backers
              vote in secret on Midnight before each payment is released or refunded.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={openSignIn}
                className="inline-flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--lime)] px-6 text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
              >
                <WalletIcon width={18} height={18} />
                Connect wallet to start
              </button>
              <a
                href="#how-it-works"
                className="inline-flex min-h-[54px] items-center justify-center rounded-full border border-[var(--border-subtle)] px-6 text-[17px] font-bold hover:bg-[var(--hover-tint)]"
              >
                How it works
              </a>
            </div>
            <p className="mt-4 text-[15px] text-[var(--muted)]">
              New here? Your wallet is your account. No email, no password.
            </p>
          </div>
          <EscrowExample />
        </section>

        <section id="how-it-works" className="border-t border-[var(--border-subtle)] bg-[var(--surface)]">
          <div className="mx-auto max-w-[1120px] px-5 py-12 sm:px-8 md:py-16">
            <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[36px]">How it works</h2>
            <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--lime-tint)] text-[17px] font-extrabold text-[var(--lime)]"
                  >
                    {i + 1}
                  </span>
                  <h3 className="mt-3 text-[19px] font-extrabold">{step.title}</h3>
                  <p className="mt-1.5 text-[16px] leading-relaxed text-[var(--muted)]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-[1120px] px-5 py-12 sm:px-8 md:py-16">
          <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[36px]">Who it is for</h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {AUDIENCES.map((a) => (
              <li key={a.title} className="proven-surface rounded-[24px] border border-[var(--border-subtle)] p-5">
                <h3 className="text-[19px] font-extrabold">{a.title}</h3>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[var(--muted)]">{a.body}</p>
              </li>
            ))}
          </ul>
          <div className="mt-10 flex flex-col items-start gap-3 rounded-[28px] bg-[var(--lime-tint)] p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[19px] font-extrabold">Ready to back your first project?</p>
            <button
              type="button"
              onClick={openSignIn}
              className="inline-flex min-h-[50px] cursor-pointer items-center gap-2 rounded-full bg-[var(--lime)] px-5 text-[16px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
            >
              <WalletIcon width={17} height={17} />
              Connect wallet
            </button>
          </div>
        </section>
      </main>

      <footer
        className="border-t border-[var(--border-subtle)]"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}
      >
        <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-5 pt-8 sm:px-8 md:flex-row md:items-end md:justify-between">
          <div className="text-[15px] text-[var(--muted)]">
            <p>
              Runs on Cardano Preprod and Midnight test networks. Test ADA has no value.
            </p>
            <p className="mt-1">
              Built for UniHack 2026 ·{' '}
              <a href={REPO} className="font-bold text-[var(--text)] underline-offset-4 hover:underline">
                Source and Preprod transactions on GitHub
              </a>
            </p>
          </div>
          <ThemeSwitch className="w-full max-w-[280px]" />
        </div>
      </footer>
    </div>
  );
}
