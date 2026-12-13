import { useEffect, type ReactNode } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  FileIcon,
  ImageIcon,
  LockIcon,
  PlusIcon,
  ProvenMark,
  ShieldCheckIcon,
  WalletIcon,
} from '@/components/Icons';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import { useAppState } from '@/state/useAppState';
import '@/styles/landing.css';

const REPO = 'https://github.com/CoinCeylon/Proven';
const ESCROW = 'addr_test1wzm896sx6zxa44a9chgqadxld2trfvu423f723vdr3fyvsqekadc0';

/* Hero: the product itself, as an example campaign. */

const EXAMPLE_MILESTONES = [
  { label: 'Venue booked', amount: 'Rs 90,000', state: 'Released', tone: 'lime' },
  { label: 'Event held', amount: 'Rs 120,000', state: 'Voting', tone: 'amber' },
  { label: 'Prizes paid', amount: 'Rs 90,000', state: 'Locked', tone: 'muted' },
] as const;

const TONE_PILL = {
  lime: 'bg-[var(--lime-tint)] text-[var(--lime)]',
  amber: 'bg-[var(--amber-tint)] text-[var(--amber)]',
  muted: 'bg-[var(--surface-3)] text-[var(--muted)]',
};

function CampaignCard() {
  return (
    <figure
      aria-label="Example campaign"
      className="landing-paper w-full rounded-[28px] p-5 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)] sm:p-6 lg:w-[360px]"
    >
      <figcaption className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#171a16] text-[13px] font-bold text-[#f1f0e9]">
            CS
          </span>
          <span className="leading-tight">
            <span className="block text-[14px] font-bold">CompSoc</span>
            <span className="block text-[13px] text-[var(--muted)]">Example campaign</span>
          </span>
        </span>
        <span className="rounded-full border border-[var(--line)] px-2.5 py-1 text-[12px] font-semibold text-[var(--muted)]">
          3 milestones
        </span>
      </figcaption>

      <p className="mt-5 text-[22px] font-semibold tracking-[-0.02em]">Hackathon Night 2027</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="text-[30px] font-semibold tracking-[-0.03em]">Rs 204,000</span>
        <span className="text-[14px] text-[var(--muted)]">of Rs 300,000</span>
      </p>

      <div className="mt-4 flex h-2 gap-1" aria-hidden="true">
        <i className="block flex-[30] rounded-full bg-[var(--lime)]" />
        <i className="relative block flex-[40] overflow-hidden rounded-full bg-[var(--surface-3)]">
          <i className="absolute inset-y-0 left-0 w-[64%] rounded-full bg-[var(--amber)]" />
        </i>
        <i className="block flex-[30] rounded-full bg-[var(--surface-3)]" />
      </div>

      <ol className="mt-4 divide-y divide-[var(--line)]">
        {EXAMPLE_MILESTONES.map((m, i) => (
          <li key={m.label} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">
                <span className="text-[var(--muted)]">{i + 1}.</span> {m.label}
              </span>
              <span className="block text-[13px] text-[var(--muted)]">{m.amount}</span>
            </span>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${TONE_PILL[m.tone]}`}>
              {m.state}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3.5">
        <span className="flex items-center gap-2">
          <span className="flex -space-x-2" aria-hidden="true">
            {['#d9e5c3', '#f0e0b8', '#d9dcf3', '#ecd6d0'].map((c, i) => (
              <i
                key={c}
                className="relative block h-6 w-6 rounded-full border-2 border-[#f8f7f2]"
                style={{ backgroundColor: c, zIndex: 4 - i }}
              />
            ))}
          </span>
          <span className="text-[13px] font-semibold">41 backers</span>
        </span>
        <span className="font-mono text-[12px] text-[var(--muted)]">
          {ESCROW.slice(0, 10)}…{ESCROW.slice(-4)}
        </span>
      </div>
    </figure>
  );
}

function VoteCard({ className = '' }: { className?: string }) {
  return (
    <div
      className={`w-full rounded-[24px] border border-[var(--ink-line)] bg-[var(--ink-2)] p-5 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.7)] lg:w-[300px] ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--periwinkle)]">
          <ShieldCheckIcon width={15} height={15} />
          Private vote
        </span>
        <span className="text-[12px] text-[var(--muted)]">Closes in 2 days</span>
      </div>
      <p className="mt-3 text-[15px] font-semibold">Milestone 2 · Event held</p>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span className="text-[34px] font-semibold tracking-[-0.03em]">64%</span>
        <span className="text-[14px] text-[var(--muted)]">voted yes so far</span>
      </p>
      <div className="relative mt-3 h-2 rounded-full bg-[var(--ink-3)]" aria-hidden="true">
        <i className="absolute inset-y-0 left-0 w-[64%] rounded-full bg-[var(--lime)]" />
        <i className="absolute -top-1.5 left-[60%] h-5 w-[2px] rounded-full bg-[var(--text)]" />
      </div>
      <p className="mt-2.5 text-[12px] text-[var(--muted)]">60% needed · each vote stays secret on Midnight</p>
    </div>
  );
}

function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[520px] lg:h-[700px] lg:max-w-none">
      <div className="landing-rise landing-rise-2 absolute right-0 top-10 z-20 hidden items-center gap-2.5 rounded-full border border-[var(--ink-line)] bg-[var(--ink-2)] py-2 pl-2 pr-4 shadow-[0_16px_30px_-12px_rgba(0,0,0,0.7)] lg:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--lime)] text-[var(--lime-ink)]">
          <LockIcon width={15} height={15} />
        </span>
        <span className="leading-tight">
          <span className="block text-[13px] font-semibold">Escrow locked</span>
          <span className="block text-[12px] text-[var(--muted)]">Club and advisor signed</span>
        </span>
      </div>

      <div className="landing-rise relative z-10 lg:absolute lg:left-0 lg:top-20">
        <CampaignCard />
      </div>

      <div className="landing-rise landing-rise-3 absolute left-0 top-0 z-20 hidden items-center gap-3 rounded-[18px] border border-[var(--ink-line)] bg-[var(--ink-2)] p-3 pr-5 shadow-[0_16px_30px_-12px_rgba(0,0,0,0.7)] lg:flex">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--lime-tint)] text-[var(--lime)]">
          <CheckIcon width={16} height={16} />
        </span>
        <span className="leading-tight">
          <span className="block text-[14px] font-semibold">Rs 90,000 released</span>
          <span className="block text-[12px] text-[var(--muted)]">Milestone 1 · 78% voted yes</span>
        </span>
      </div>

      <VoteCard className="landing-rise landing-rise-3 relative z-20 mt-3 lg:absolute lg:bottom-0 lg:right-0 lg:mt-0" />
    </div>
  );
}

/* Sections */

const FACTS = [
  { value: '2 of 2', label: 'signatures, club and staff advisor, to open an escrow' },
  { value: '60%', label: 'of backers must vote yes before a milestone is paid' },
  { value: '10 tADA', label: 'is all it takes to back a campaign' },
  { value: '0', label: 'individual votes made public. Only the total is.' },
];

const STACK = ['Cardano', 'Midnight', 'Aiken', 'Mesh', 'Lace', 'Supabase'];

function Step({ n, title, body, children }: { n: number; title: string; body: string; children: ReactNode }) {
  return (
    <li className="flex flex-col rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface)] p-2 shadow-[var(--card-shadow)]">
      <div className="flex min-h-[176px] flex-col justify-center rounded-[22px] bg-[var(--surface-2)] p-4">{children}</div>
      <div className="px-3 pb-3 pt-4">
        <span className="text-[13px] font-bold text-[var(--muted)]">Step {n}</span>
        <h3 className="mt-1 text-[20px] font-semibold tracking-[-0.02em]">{title}</h3>
        <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--muted)]">{body}</p>
      </div>
    </li>
  );
}

function MiniRow({ icon, title, meta }: { icon: ReactNode; title: string; meta: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[14px] bg-[var(--surface)] px-3 py-2.5 shadow-[var(--card-shadow)]">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--muted)]">
        {icon}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[14px] font-semibold">{title}</span>
        <span className="block text-[12px] text-[var(--muted)]">{meta}</span>
      </span>
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--lime)] text-[var(--lime-ink)]">
        <CheckIcon width={12} height={12} />
      </span>
    </div>
  );
}

const AUDIENCES = [
  {
    who: 'For backers',
    title: 'See where every rupee goes',
    body: 'Alumni, students and parents back a project and approve each payment. If the club does not deliver, what is left comes back to you.',
    points: ['Pay from your Lace wallet', 'Vote on each milestone', 'Refund if a vote fails'],
  },
  {
    who: 'For club treasurers',
    title: 'Raise money people trust',
    body: 'Split your goal into milestones, show receipts as you go, and build a public record the next committee can point to.',
    points: ['Approved by your staff advisor', 'Paid out as you deliver', 'A record that follows the club'],
    highlight: true,
  },
  {
    who: 'For staff advisors',
    title: 'Sign off, not chase up',
    body: 'Approve campaigns and check the proof before backers vote. No escrow opens without your signature.',
    points: ['Co-sign each escrow', 'Check receipts in one queue', 'Full audit trail'],
  },
];

const FAQ = [
  {
    q: 'Do I need to understand crypto to use Proven?',
    a: 'No. You need a Cardano wallet such as Lace, the same way you need a bank app to pay online. Proven tells you what each step does before you sign anything.',
  },
  {
    q: 'Is this real money?',
    a: 'Not yet. Proven runs on the Cardano Preprod and Midnight test networks, so it uses test ADA, which has no value. Amounts in rupees are shown for reference.',
  },
  {
    q: 'What happens if a club does not deliver?',
    a: 'Each milestone needs 60% of backers to vote yes. If a vote fails, the club gets nothing more and the money still in the escrow goes back to backers.',
  },
  {
    q: 'Can anyone see how I voted?',
    a: 'No. Votes are counted on Midnight with zero-knowledge proofs. Everyone can check the total, but nobody can see a single backer’s choice.',
  },
  {
    q: 'Why can’t the club just take the money?',
    a: 'The money sits in a smart contract, not in anyone’s account. The contract only pays a milestone after the advisor checks the proof and the backers approve it.',
  },
];

function PrimaryButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-full bg-[var(--lime)] py-2 pl-6 pr-2 text-[16px] font-bold text-[var(--lime-ink)] transition-transform active:scale-[0.98]"
    >
      {children}
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--lime-ink)] text-[var(--lime)] transition-transform group-hover:translate-x-0.5">
        <ArrowRightIcon />
      </span>
    </button>
  );
}

const display = 'font-semibold leading-[1.05] tracking-[-0.035em]';

/** Public front page. Signing in (the wallet is the account) opens the app. */
export function LandingScreen() {
  const { openSignIn } = useAppState();

  useEffect(() => {
    document.title = 'Proven · Fund the progress, not the promise';
  }, []);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <div className="px-2 pb-2 sm:px-3 sm:pb-3" style={{ paddingTop: 'var(--safe-top)' }}>
        <section className="landing-ink overflow-hidden rounded-[28px] sm:rounded-[36px]">
          <header className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 px-5 py-4 sm:px-8 sm:py-5">
            <a href="/" className="flex min-h-11 items-center gap-2.5" aria-label="Proven home">
              <ProvenMark className="w-[30px]" />
              <span className="text-[20px] font-bold tracking-[-0.02em]">Proven</span>
            </a>
            <nav
              aria-label="Page sections"
              className="hidden items-center gap-1 rounded-full border border-[var(--ink-line)] bg-[var(--ink-2)] p-1 md:flex"
            >
              {[
                ['How it works', '#how-it-works'],
                ['Who it’s for', '#who'],
                ['Questions', '#faq'],
              ].map(([label, href]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-full px-4 py-2 text-[14px] font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--hover-tint)] hover:text-[var(--text)]"
                >
                  {label}
                </a>
              ))}
            </nav>
            <button
              type="button"
              onClick={openSignIn}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-[#f1f0e9] px-5 text-[15px] font-bold text-[#0f1311] transition-transform active:scale-[0.97]"
            >
              <WalletIcon width={16} height={16} />
              Sign in
            </button>
          </header>

          <div className="mx-auto grid max-w-[1240px] items-center gap-10 px-5 pb-8 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-6 lg:pb-4 lg:pt-4">
            <div className="landing-rise">
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--ink-line)] bg-[var(--ink-2)] py-1.5 pl-2.5 pr-3.5 text-[13px] font-semibold text-[var(--muted)]">
                <i className="block h-2 w-2 rounded-full bg-[var(--lime)]" />
                Live on Cardano Preprod · test ADA only
              </span>
              <h1 className="mt-6 text-[46px] font-semibold leading-[1] tracking-[-0.045em] sm:text-[62px] xl:text-[70px]">
                Fund the progress,
                <br />
                not the <span className="landing-serif text-[1.12em] text-[var(--lime)]">promise.</span>
              </h1>
              <p className="mt-6 max-w-[500px] text-[18px] leading-relaxed text-[var(--muted)]">
                Crowdfunding for university clubs. Your money waits in a Cardano escrow and is paid out one milestone at
                a time, only after backers vote yes in private.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <PrimaryButton onClick={openSignIn}>Connect wallet</PrimaryButton>
                <a
                  href="#how-it-works"
                  className="inline-flex min-h-14 items-center justify-center rounded-full border border-[var(--ink-line)] px-6 text-[16px] font-semibold transition-colors hover:bg-[var(--hover-tint)]"
                >
                  See how it works
                </a>
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-[var(--muted)]">
                {['No email or password', 'Your wallet is your account', 'Open source'].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <CheckIcon width={13} height={13} className="text-[var(--lime)]" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <HeroVisual />
          </div>

          <dl className="mx-auto grid max-w-[1240px] grid-cols-2 border-t border-[var(--ink-line)] md:grid-cols-4">
            {FACTS.map((f, i) => (
              <div
                key={f.value}
                className={[
                  'px-5 py-6 sm:px-8 sm:py-8',
                  i % 2 ? 'border-l border-[var(--ink-line)]' : '',
                  i > 1 ? 'border-t border-[var(--ink-line)] md:border-t-0' : '',
                  i === 2 ? 'md:border-l' : '',
                ].join(' ')}
              >
                <dt className="text-[34px] font-semibold tracking-[-0.04em] sm:text-[44px]">{f.value}</dt>
                <dd className="mt-1 max-w-[220px] text-[14px] leading-snug text-[var(--muted)]">{f.label}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <main id="main-content" tabIndex={-1} className="outline-none">
        <section aria-label="Built on" className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <p className="text-[14px] font-semibold text-[var(--muted)]">Built on open, auditable infrastructure</p>
            <ul className="flex flex-wrap items-center gap-x-8 gap-y-3">
              {STACK.map((s) => (
                <li key={s} className="text-[20px] font-bold tracking-[-0.03em] text-[var(--muted)] opacity-80">
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-[1240px] scroll-mt-6 px-5 py-14 sm:px-8 md:py-20">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] md:items-end">
            <h2 className={`text-[36px] sm:text-[50px] ${display}`}>
              Four steps, one rule:
              <br />
              <span className="landing-serif text-[1.1em] text-[var(--lime)]">no proof, no payout.</span>
            </h2>
            <p className="max-w-[440px] text-[17px] leading-relaxed text-[var(--muted)] md:justify-self-end">
              Every campaign follows the same path, enforced by a smart contract rather than by trust in whoever holds
              the bank card.
            </p>
          </div>

          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Step
              n={1}
              title="A club proposes"
              body="The treasurer sets a goal and milestones with deadlines. A staff advisor approves, and both sign the escrow."
            >
              <div className="flex flex-col gap-2">
                <MiniRow icon={<span className="text-[12px] font-bold">CT</span>} title="Club treasurer" meta="Signed the escrow" />
                <MiniRow icon={<span className="text-[12px] font-bold">SA</span>} title="Staff advisor" meta="Approved and co-signed" />
              </div>
            </Step>
            <Step
              n={2}
              title="You back it"
              body="Pay test ADA from your wallet straight into the escrow. Nobody can take it out alone, not even the club."
            >
              <div className="rounded-[16px] bg-[var(--surface)] p-4 shadow-[var(--card-shadow)]">
                <span className="text-[12px] font-semibold text-[var(--muted)]">You back</span>
                <p className="mt-0.5 text-[30px] font-semibold tracking-[-0.03em]">50 tADA</p>
                <div className="mt-3 flex items-center gap-2 text-[13px] font-semibold text-[var(--muted)]">
                  <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1">Lace</span>
                  <ArrowRightIcon width={14} height={14} />
                  <span className="flex items-center gap-1 rounded-full bg-[var(--lime-tint)] px-2.5 py-1 text-[var(--lime)]">
                    <LockIcon width={12} height={12} />
                    Escrow
                  </span>
                </div>
              </div>
            </Step>
            <Step
              n={3}
              title="The club shows proof"
              body="Receipts and photos for each milestone. The advisor checks them before any vote opens."
            >
              <div className="flex flex-col gap-2">
                <MiniRow icon={<FileIcon width={15} height={15} />} title="venue-invoice.pdf" meta="Checked by advisor" />
                <MiniRow icon={<ImageIcon width={15} height={15} />} title="Event photos" meta="12 images" />
              </div>
            </Step>
            <Step
              n={4}
              title="Backers decide"
              body="A private vote on Midnight. 60% yes pays the milestone; otherwise backers get the rest back."
            >
              <div className="rounded-[16px] bg-[var(--surface)] p-4 shadow-[var(--card-shadow)]">
                <div className="flex items-baseline justify-between">
                  <span className="text-[30px] font-semibold tracking-[-0.03em]">78%</span>
                  <span className="rounded-full bg-[var(--lime-tint)] px-2.5 py-1 text-[12px] font-bold text-[var(--lime)]">
                    Released
                  </span>
                </div>
                <div className="relative mt-3 h-2 rounded-full bg-[var(--surface-3)]" aria-hidden="true">
                  <i className="absolute inset-y-0 left-0 w-[78%] rounded-full bg-[var(--lime)]" />
                  <i className="absolute -top-1.5 left-[60%] h-5 w-[2px] rounded-full bg-[var(--text)]" />
                </div>
                <p className="mt-2 text-[12px] text-[var(--muted)]">60% needed</p>
              </div>
            </Step>
          </ol>
        </section>

        <section id="who" className="mx-auto max-w-[1240px] scroll-mt-6 px-5 py-14 sm:px-8 md:py-20">
          <h2 className={`text-[36px] sm:text-[50px] ${display}`}>
            One campaign, <span className="landing-serif text-[1.1em] text-[var(--lime)]">three people</span>
            <br className="hidden sm:block" /> who can check it.
          </h2>
          <ul className="mt-12 grid gap-4 md:grid-cols-3">
            {AUDIENCES.map((a) => (
              <li
                key={a.who}
                className={`flex flex-col rounded-[28px] p-6 sm:p-7 ${
                  a.highlight
                    ? 'bg-[var(--lime)] text-[var(--lime-ink)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--card-shadow)]'
                }`}
              >
                <span className={`text-[14px] font-bold ${a.highlight ? 'opacity-75' : 'text-[var(--muted)]'}`}>{a.who}</span>
                <h3 className="mt-6 text-[26px] font-semibold leading-tight tracking-[-0.03em]">{a.title}</h3>
                <p className={`mb-6 mt-3 text-[16px] leading-relaxed ${a.highlight ? 'opacity-85' : 'text-[var(--muted)]'}`}>
                  {a.body}
                </p>
                <ul
                  className={`mt-auto flex flex-col gap-2.5 border-t pt-5 ${
                    a.highlight ? 'border-current/20' : 'border-[var(--border-subtle)]'
                  }`}
                >
                  {a.points.map((p) => (
                    <li key={p} className="flex items-center gap-2.5 text-[15px] font-semibold">
                      <CheckIcon width={14} height={14} className={a.highlight ? '' : 'text-[var(--lime)]'} />
                      {p}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="faq"
          className="mx-auto grid max-w-[1240px] scroll-mt-6 gap-10 px-5 py-14 sm:px-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:py-20"
        >
          <div>
            <h2 className={`text-[36px] sm:text-[50px] ${display}`}>
              Good <span className="landing-serif text-[1.1em] text-[var(--lime)]">questions.</span>
            </h2>
            <p className="mt-4 max-w-[360px] text-[17px] leading-relaxed text-[var(--muted)]">
              Something else on your mind? The code and the contracts are open on{' '}
              <a href={REPO} className="font-semibold text-[var(--text)] underline underline-offset-4">
                GitHub
              </a>
              .
            </p>
          </div>
          <div className="flex flex-col gap-3">
            {FAQ.map((item) => (
              <details
                key={item.q}
                className="landing-faq rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--card-shadow)]"
              >
                <summary className="flex min-h-[64px] cursor-pointer items-center justify-between gap-4 px-5 py-4 text-[17px] font-semibold sm:px-6">
                  {item.q}
                  <span className="landing-faq-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] transition-transform">
                    <PlusIcon width={16} height={16} />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-[16px] leading-relaxed text-[var(--muted)] sm:px-6">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="px-2 sm:px-3">
          <div className="landing-ink landing-plain rounded-[28px] sm:rounded-[36px]">
            <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-8 px-5 py-12 sm:px-8 md:flex-row md:items-end md:justify-between md:py-16">
              <h2 className="max-w-[640px] text-[38px] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-[56px]">
                Back your first
                <br />
                <span className="landing-serif text-[1.1em] text-[var(--lime)]">campus project.</span>
              </h2>
              <PrimaryButton onClick={openSignIn}>Connect wallet</PrimaryButton>
            </div>
          </div>
        </section>
      </main>

      <footer style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}>
        <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-5 pt-10 sm:px-8 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="flex items-center gap-2.5">
              <ProvenMark className="w-[26px]" />
              <span className="text-[18px] font-bold tracking-[-0.02em]">Proven</span>
            </span>
            <p className="mt-3 max-w-[460px] text-[14px] leading-relaxed text-[var(--muted)]">
              Runs on the Cardano Preprod and Midnight test networks. Test ADA has no value. Built for UniHack 2026 ·{' '}
              <a href={REPO} className="font-semibold text-[var(--text)] underline-offset-4 hover:underline">
                Source on GitHub
              </a>
            </p>
          </div>
          <ThemeSwitch className="w-full max-w-[280px]" />
        </div>
      </footer>
    </div>
  );
}
