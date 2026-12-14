import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { Avatar, AvatarStack } from '@/components/Avatar';
import {
  ArrowRightIcon,
  BellIcon,
  CheckIcon,
  DashboardIcon,
  DiscoverIcon,
  FileIcon,
  ImageIcon,
  LockIcon,
  PlusIcon,
  ProvenMark,
  SearchIcon,
  ShieldCheckIcon,
  VotesIcon,
  WalletIcon,
} from '@/components/Icons';
import { applyTheme } from '@/lib/theme';
import { useAppState } from '@/state/useAppState';
import '@/styles/landing.css';

const REPO = 'https://github.com/CoinCeylon/Proven';
const ESCROW = 'addr_test1wzm896sx6zxa44a9chgqadxld2trfvu423f723vdr3fyvsqekadc0';
const short = (s: string) => `${s.slice(0, 10)}…${s.slice(-4)}`;

/* ------------------------------------------------------------------ */
/* Hero: a window onto the app (an example campaign, labelled)          */
/* ------------------------------------------------------------------ */

const MILESTONES = [
  { label: 'Venue booked', amount: 'Rs 90,000', due: 'Paid 2 Nov', state: 'Released', tone: 'lime', fill: 100 },
  { label: 'Event held', amount: 'Rs 120,000', due: 'Vote closes in 2 days', state: 'Voting', tone: 'amber', fill: 64 },
  { label: 'Prizes paid', amount: 'Rs 90,000', due: 'Due 30 Jan', state: 'Locked', tone: 'muted', fill: 0 },
] as const;

const PILL = {
  lime: 'bg-[var(--lime-tint)] text-[var(--lime)]',
  amber: 'bg-[var(--amber-tint)] text-[var(--amber)]',
  muted: 'bg-white/[0.06] text-[var(--muted)]',
};
const BAR = { lime: 'bg-[var(--lime)]', amber: 'bg-[var(--amber)]', muted: 'bg-white/10' };

function SideLink({ icon, label, active, badge }: { icon: ReactNode; label: string; active?: boolean; badge?: string }) {
  return (
    <span
      className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-semibold ${
        active ? 'landing-glass text-[var(--text)]' : 'text-[var(--muted)]'
      }`}
    >
      {icon}
      <span className="flex-1">{label}</span>
      {badge ? (
        <span className="rounded-full bg-[var(--amber-tint)] px-1.5 text-[11px] font-bold text-[var(--amber)]">{badge}</span>
      ) : null}
    </span>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="landing-glass rounded-[14px] px-3.5 py-3">
      <span className="block text-[12px] text-[var(--muted)]">{label}</span>
      <span className="mt-1 flex items-baseline gap-2 whitespace-nowrap">
        <span className="text-[16px] font-semibold sm:text-[20px] tracking-[-0.02em]">{value}</span>
        <span className="hidden rounded-full sm:inline bg-[var(--lime-tint)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--lime)]">{note}</span>
      </span>
    </div>
  );
}

function VotePanel() {
  return (
    <div className="landing-glass rounded-[16px] p-4">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--periwinkle)]">
          <ShieldCheckIcon width={14} height={14} />
          Private vote
        </span>
        <span className="text-[11px] text-[var(--muted)]">2 days left</span>
      </div>
      <p className="mt-2 text-[14px] font-semibold">Milestone 2 · Event held</p>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span className="text-[30px] font-semibold tracking-[-0.03em]">64%</span>
        <span className="text-[12px] text-[var(--muted)]">yes so far</span>
      </p>
      <div className="relative mt-2 h-1.5 rounded-full bg-white/10" aria-hidden="true">
        <i className="absolute inset-y-0 left-0 w-[64%] rounded-full bg-[var(--lime)]" />
        <i className="absolute -top-1 left-[60%] h-3.5 w-[2px] rounded-full bg-[var(--text)]" />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="flex items-center gap-2">
          <AvatarStack people={['nimali', 'dilan', 'ravindu']} size={22} ring="#161b18" />
          <span className="text-[11px] text-[var(--muted)]">26 of 41 voted</span>
        </span>
      </div>
      <span className="mt-3 flex h-9 items-center justify-center rounded-full bg-[var(--lime)] text-[13px] font-bold text-[var(--lime-ink)]">
        Vote privately
      </span>
    </div>
  );
}

function EscrowPanel() {
  return (
    <div className="landing-glass rounded-[16px] p-4">
      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--muted)]">
        <LockIcon width={13} height={13} />
        Escrow on Cardano
      </span>
      <p className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">Rs 114,000</p>
      <p className="text-[11px] text-[var(--muted)]">still locked for milestones 2 and 3</p>
      <div className="mt-3 flex flex-col gap-1.5 border-t border-white/[0.07] pt-3 text-[12px]">
        <span className="flex items-center justify-between">
          <span className="text-[var(--muted)]">Club treasurer</span>
          <span className="flex items-center gap-1 font-semibold text-[var(--lime)]">
            <CheckIcon width={11} height={11} /> Signed
          </span>
        </span>
        <span className="flex items-center justify-between">
          <span className="text-[var(--muted)]">Staff advisor</span>
          <span className="flex items-center gap-1 font-semibold text-[var(--lime)]">
            <CheckIcon width={11} height={11} /> Signed
          </span>
        </span>
        <span className="mt-1 font-mono text-[11px] text-[var(--muted)]">{short(ESCROW)}</span>
      </div>
    </div>
  );
}

function AppWindow() {
  return (
    <div className="landing-window">
      <div className="landing-window-screen">
        {/* Top bar */}
        <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
          <span className="flex items-center gap-2 text-[14px] font-bold">
            <ProvenMark className="w-[22px]" />
            Proven
            <span className="hidden font-medium text-[var(--muted)] sm:inline">/ Campaigns</span>
          </span>
          <span className="landing-glass mx-auto hidden h-9 w-full max-w-[340px] items-center gap-2 rounded-full px-3.5 text-[12px] text-[var(--muted)] md:flex">
            <SearchIcon width={14} height={14} />
            Search campaigns and clubs
            <span className="ml-auto rounded-md border border-white/10 px-1.5 font-mono text-[10px]">⌘K</span>
          </span>
          <span className="ml-auto flex items-center gap-2 md:ml-0">
            <span className="landing-glass relative flex h-9 w-9 items-center justify-center rounded-full">
              <BellIcon width={15} height={15} />
              <i className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--amber)]" />
            </span>
            <Avatar who="nimali" size={34} ring="#101411" />
          </span>
        </div>

        <div className="grid lg:grid-cols-[196px_minmax(0,1fr)_256px]">
          {/* Sidebar */}
          <aside className="hidden flex-col gap-1 border-r border-white/[0.06] p-3 lg:flex">
            <SideLink icon={<DiscoverIcon width={15} height={15} />} label="Discover" active />
            <SideLink icon={<DashboardIcon width={15} height={15} />} label="Dashboard" />
            <SideLink icon={<VotesIcon width={15} height={15} />} label="Votes" badge="1" />
            <SideLink icon={<BellIcon width={15} height={15} />} label="Updates" />
            <span className="mt-4 px-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--muted)] opacity-70">
              Backing
            </span>
            {['CompSoc', 'Robotics Club', 'Rotaract'].map((c) => (
              <span key={c} className="flex items-center gap-2 px-2.5 py-1.5 text-[13px] text-[var(--muted)]">
                <span className="text-[var(--lime)]">#</span>
                {c}
              </span>
            ))}
            <span className="landing-glass mt-6 rounded-[12px] p-3">
              <span className="flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
                <WalletIcon width={12} height={12} /> Lace · Preprod
              </span>
              <span className="mt-1 block text-[15px] font-semibold">412 tADA</span>
            </span>
          </aside>

          {/* Campaign */}
          <div className="min-w-0 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="flex items-center gap-2 text-[12px] text-[var(--muted)]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-[6px] bg-[#f1f0e9] text-[9px] font-bold text-[#101411]">
                    CS
                  </span>
                  CompSoc · Example campaign
                </span>
                <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.025em] sm:text-[24px]">Hackathon Night 2027</p>
              </div>
              <span className="hidden h-9 shrink-0 items-center rounded-full bg-[var(--lime)] px-4 text-[13px] font-bold text-[var(--lime-ink)] sm:flex">
                + Back this
              </span>
            </div>

            <div className="mt-3 flex gap-4 border-b border-white/[0.06] text-[13px] font-semibold">
              <span className="border-b-2 border-[var(--lime)] pb-2">Milestones</span>
              <span className="pb-2 text-[var(--muted)]">Proof</span>
              <span className="pb-2 text-[var(--muted)]">Backers</span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <Tile label="Raised" value="Rs 204k" note="68%" />
              <Tile label="Backers" value="41" note="+6" />
              <Tile label="Released" value="Rs 90k" note="1 of 3" />
            </div>

            <div className="landing-glass mt-3 rounded-[16px] p-4">
              <div className="flex h-2 gap-1" aria-hidden="true">
                {MILESTONES.map((m) => (
                  <i key={m.label} className="relative block flex-1 overflow-hidden rounded-full bg-white/10">
                    <i className={`absolute inset-y-0 left-0 rounded-full ${BAR[m.tone]}`} style={{ width: `${m.fill}%` }} />
                  </i>
                ))}
              </div>
              <ol className="mt-2 divide-y divide-white/[0.06]">
                {MILESTONES.map((m, i) => (
                  <li key={m.label} className="flex items-center gap-3 py-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[12px] font-bold text-[var(--muted)]">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold">{m.label}</span>
                      <span className="block text-[12px] text-[var(--muted)]">
                        {m.amount} · {m.due}
                      </span>
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${PILL[m.tone]}`}>{m.state}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-3 lg:hidden">
              <VotePanel />
            </div>
          </div>

          {/* Right rail */}
          <aside className="hidden flex-col gap-3 border-l border-white/[0.06] p-3 lg:flex">
            <VotePanel />
            <EscrowPanel />
          </aside>
        </div>
      </div>
    </div>
  );
}

function Toast({ icon, title, meta, className }: { icon: ReactNode; title: string; meta: string; className: string }) {
  return (
    <div className={`landing-solid absolute z-20 hidden items-center gap-3 rounded-[16px] p-3 pr-5 lg:flex ${className}`}>
      {icon}
      <span className="leading-tight">
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="block text-[12px] text-[var(--muted)]">{meta}</span>
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces shared by the sections                                       */
/* ------------------------------------------------------------------ */

/** devs.lk-style call to action: faces of the three roles, then the button. */
function JoinPill({ onClick }: { onClick: () => void }) {
  return (
    <span className="landing-pill inline-flex items-center gap-2 rounded-full p-1.5 pl-2">
      <AvatarStack people={['kasun', 'nimali', 'sachini']} size={36} ring="#1a1f1c" />
      <button
        type="button"
        onClick={onClick}
        className="group inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[var(--lime)] pl-5 pr-1.5 text-[15px] font-bold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
      >
        Connect wallet
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--lime-ink)] text-[var(--lime)] transition-transform group-hover:translate-x-0.5">
          <ArrowRightIcon width={15} height={15} />
        </span>
      </button>
    </span>
  );
}

function Tag({ children, tone = 'lime' }: { children: ReactNode; tone?: 'lime' | 'periwinkle' | 'amber' }) {
  const c = { lime: 'text-[var(--lime)]', periwinkle: 'text-[var(--periwinkle)]', amber: 'text-[var(--amber)]' }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-1 font-mono text-[12px] ${c}`}>
      <i className="block h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function BentoCard({
  tag,
  tone,
  title,
  body,
  children,
  className = '',
  wide = false,
}: {
  tag: string;
  tone?: 'lime' | 'periwinkle' | 'amber';
  title: string;
  body: string;
  children: ReactNode;
  className?: string;
  wide?: boolean;
}) {
  return (
    <li
      className={`landing-glass flex flex-col overflow-hidden rounded-[28px] ${wide ? 'lg:col-span-2 lg:flex-row lg:items-center' : ''} ${className}`}
    >
      <div className={`p-6 sm:p-7 ${wide ? 'lg:w-[44%] lg:shrink-0' : ''}`}>
        <Tag tone={tone}>{tag}</Tag>
        <h3 className="mt-4 text-[22px] font-semibold tracking-[-0.025em]">{title}</h3>
        <p className="mt-2 max-w-[420px] text-[15px] leading-relaxed text-[var(--muted)]">{body}</p>
      </div>
      <div
        className={`mt-auto flex items-end justify-center px-6 pb-6 sm:px-7 sm:pb-7 ${wide ? 'lg:mt-0 lg:flex-1 lg:items-center lg:py-7 lg:pl-0' : ''}`}
      >
        {children}
      </div>
    </li>
  );
}

function SignerRow({ who, role, meta }: { who: 'kasun' | 'sachini'; role: string; meta: string }) {
  return (
    <div className="landing-solid flex items-center gap-3 rounded-[14px] px-3 py-2.5">
      <Avatar who={who} size={34} ring="#1b201d" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-[14px] font-semibold">{role}</span>
        <span className="block text-[12px] text-[var(--muted)]">{meta}</span>
      </span>
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--lime)] text-[var(--lime-ink)]">
        <CheckIcon width={12} height={12} />
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Copy                                                                */
/* ------------------------------------------------------------------ */

const FACTS = [
  { value: '2 of 2', label: 'signatures, club and staff advisor, to open an escrow' },
  { value: '60%', label: 'of backers must vote yes before a milestone is paid' },
  { value: '10 tADA', label: 'is all it takes to back a campaign' },
  { value: '0', label: 'individual votes made public. Only the total is.' },
];

const STACK = ['Cardano', 'Midnight', 'Aiken', 'Mesh', 'Lace', 'Supabase'];

const AUDIENCES = [
  {
    who: 'For backers',
    face: 'nimali' as const,
    title: 'See where every rupee goes',
    body: 'Alumni, students and parents back a project and approve each payment. If the club does not deliver, what is left comes back to you.',
    points: ['Pay from your Lace wallet', 'Vote on each milestone', 'Refund if a vote fails'],
  },
  {
    who: 'For club treasurers',
    face: 'kasun' as const,
    title: 'Raise money people trust',
    body: 'Split your goal into milestones, show receipts as you go, and build a public record the next committee can point to.',
    points: ['Approved by your staff advisor', 'Paid out as you deliver', 'A record that follows the club'],
    highlight: true,
  },
  {
    who: 'For staff advisors',
    face: 'sachini' as const,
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

const display = 'font-semibold leading-[1.05] tracking-[-0.035em]';
const serif = 'landing-serif text-[1.1em] text-[var(--lime)]';

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

/** Public front page. Signing in (the wallet is the account) opens the app. */
export function LandingScreen() {
  const { openSignIn } = useAppState();

  useEffect(() => {
    document.title = 'Proven · Fund the progress, not the promise';
  }, []);

  // The landing page is always light; the saved app theme comes back on sign-in.
  useLayoutEffect(() => {
    applyTheme('light');
    return () => applyTheme();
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
            <nav aria-label="Page sections" className="landing-pill hidden items-center gap-1 rounded-full p-1 md:flex">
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

          <div className="landing-rise mx-auto flex max-w-[900px] flex-col items-center px-5 pt-8 text-center sm:px-8 sm:pt-14">
            <span className="landing-pill inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-[13px] font-semibold text-[var(--muted)]">
              <span className="rounded-full bg-[var(--lime)] px-2 py-0.5 text-[11px] font-bold text-[var(--lime-ink)]">Live</span>
              On Cardano Preprod · test ADA only
            </span>
            <h1 className="mt-6 text-[44px] font-semibold leading-[1] tracking-[-0.045em] sm:text-[64px] xl:text-[76px]">
              Fund the progress,
              <br />
              not the <span className="landing-serif text-[1.12em] text-[var(--lime)]">promise.</span>
            </h1>
            <p className="mt-6 max-w-[600px] text-[18px] leading-relaxed text-[var(--muted)]">
              Crowdfunding for university clubs. Your money waits in a Cardano escrow and is paid out one milestone at a
              time, <b className="font-semibold text-[var(--text)]">only after backers vote yes in private.</b>
            </p>
            <div className="mt-8">
              <JoinPill onClick={openSignIn} />
            </div>
            <p className="mt-4 text-[14px] text-[var(--muted)]">
              Backers, treasurers and advisors all sign in with a wallet · No email, no password
            </p>
          </div>

          <div className="relative mx-auto mt-12 max-w-[1180px] px-3 sm:mt-16 sm:px-8">
            <Toast
              className="-left-1 top-[46%] landing-rise landing-rise-2"
              icon={
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--lime)] text-[var(--lime-ink)]">
                  <CheckIcon width={16} height={16} />
                </span>
              }
              title="Rs 90,000 released"
              meta="Milestone 1 · 78% voted yes"
            />
            <Toast
              className="-right-1 bottom-2 landing-rise landing-rise-3"
              icon={
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--periwinkle)] text-[#0f1311]">
                  <ShieldCheckIcon width={16} height={16} />
                </span>
              }
              title="Your vote stays private"
              meta="Proof checked on Midnight"
            />
            <div className="landing-rise landing-rise-2 landing-fade h-[560px] overflow-hidden sm:h-[600px]">
              <AppWindow />
            </div>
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

        {/* How it works: glossy cards on an ink panel, in both themes. */}
        <section id="how-it-works" className="scroll-mt-4 px-2 sm:px-3">
          <div className="landing-ink landing-plain rounded-[28px] sm:rounded-[36px]">
            <div className="mx-auto max-w-[1240px] px-5 py-14 sm:px-8 md:py-20">
              <div className="flex flex-col items-center text-center">
                <Tag>How it works</Tag>
                <h2 className={`mt-5 text-[36px] sm:text-[52px] ${display}`}>
                  Four steps, one rule:
                  <br />
                  <span className={serif}>no proof, no payout.</span>
                </h2>
                <p className="mt-4 max-w-[560px] text-[17px] leading-relaxed text-[var(--muted)]">
                  Every campaign follows the same path, enforced by a smart contract rather than by trust in whoever holds
                  the bank card.
                </p>
              </div>

              <ol className="mt-12 grid gap-4 lg:grid-cols-3">
                <BentoCard
                  wide
                  tag="Step 1 · Approve"
                  title="A club proposes, an advisor signs off"
                  body="The treasurer sets a goal and milestones with deadlines. A staff advisor approves it, and both sign the escrow before anyone can pay in."
                >
                  <div className="grid w-full max-w-[420px] gap-2">
                    <SignerRow who="kasun" role="Club treasurer" meta="Signed in Lace" />
                    <SignerRow who="sachini" role="Staff advisor" meta="Approved and co-signed" />
                    <div className="landing-solid flex items-center justify-between gap-3 rounded-[14px] px-3 py-2.5">
                      <span className="flex items-center gap-2 text-[13px] font-semibold">
                        <LockIcon width={14} height={14} className="text-[var(--lime)]" />
                        Escrow opened on Cardano
                      </span>
                      <span className="hidden font-mono text-[12px] sm:inline text-[var(--muted)]">{short(ESCROW)}</span>
                    </div>
                  </div>
                </BentoCard>

                <BentoCard
                  tag="Step 2 · Back"
                  title="You back it"
                  body="Pay test ADA from your wallet straight into the escrow. Nobody can take it out alone, not even the club."
                >
                  <div className="landing-solid w-full rounded-[18px] p-4">
                    <span className="text-[12px] text-[var(--muted)]">You back</span>
                    <p className="mt-0.5 text-[34px] font-semibold tracking-[-0.03em]">
                      50 <span className="text-[18px] text-[var(--muted)]">tADA</span>
                    </p>
                    <div className="mt-3 flex items-center gap-2 text-[12px] font-semibold">
                      <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[var(--muted)]">Lace</span>
                      <ArrowRightIcon width={13} height={13} className="text-[var(--muted)]" />
                      <span className="flex items-center gap-1 rounded-full bg-[var(--lime-tint)] px-2.5 py-1 text-[var(--lime)]">
                        <LockIcon width={11} height={11} /> Escrow
                      </span>
                    </div>
                    <span className="mt-4 flex h-10 items-center justify-center rounded-full bg-[var(--lime)] text-[14px] font-bold text-[var(--lime-ink)]">
                      Sign in wallet
                    </span>
                  </div>
                </BentoCard>

                <BentoCard
                  tag="Step 3 · Prove"
                  tone="amber"
                  title="The club shows proof"
                  body="Receipts and photos for each milestone. The advisor checks them before any vote opens."
                >
                  <div className="flex w-full flex-col gap-2">
                    {[
                      { icon: <FileIcon width={15} height={15} />, name: 'venue-invoice.pdf', meta: '1.2 MB' },
                      { icon: <ImageIcon width={15} height={15} />, name: 'Event photos', meta: '12 images' },
                    ].map((f) => (
                      <div key={f.name} className="landing-solid flex items-center gap-3 rounded-[14px] px-3 py-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[var(--amber-tint)] text-[var(--amber)]">
                          {f.icon}
                        </span>
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-[14px] font-semibold">{f.name}</span>
                          <span className="block text-[12px] text-[var(--muted)]">{f.meta}</span>
                        </span>
                      </div>
                    ))}
                    <span className="flex items-center gap-2 px-1 pt-1 text-[12px] text-[var(--muted)]">
                      <Avatar who="sachini" size={20} ring="#171c19" /> Checked by the advisor
                    </span>
                  </div>
                </BentoCard>

                <BentoCard
                  wide
                  tag="Step 4 · Decide"
                  tone="periwinkle"
                  title="Backers decide, in private"
                  body="A vote on Midnight. 60% yes pays the milestone; otherwise the rest goes back to backers. Everyone sees the total, nobody sees your choice."
                >
                  <div className="landing-solid w-full max-w-[560px] rounded-[18px] p-5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-baseline gap-2">
                        <span className="text-[40px] font-semibold tracking-[-0.04em]">78%</span>
                        <span className="text-[13px] text-[var(--muted)]">voted yes</span>
                      </span>
                      <span className="rounded-full bg-[var(--lime-tint)] px-3 py-1 text-[12px] font-bold text-[var(--lime)]">
                        Rs 90,000 released
                      </span>
                    </div>
                    <div className="relative mt-3 h-2 rounded-full bg-white/10" aria-hidden="true">
                      <i className="absolute inset-y-0 left-0 w-[78%] rounded-full bg-[var(--lime)]" />
                      <i className="absolute -top-1.5 left-[60%] h-5 w-[2px] rounded-full bg-[var(--text)]" />
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5">
                        <AvatarStack people={['nimali', 'dilan', 'tharushi', 'ravindu']} size={28} ring="#191e1b" />
                        <span className="text-[13px] text-[var(--muted)]">32 of 41 backers voted</span>
                      </span>
                      <span className="hidden text-[12px] text-[var(--muted)] sm:block">60% needed</span>
                    </div>
                  </div>
                </BentoCard>
              </ol>
            </div>
          </div>
        </section>

        <section id="who" className="mx-auto max-w-[1240px] scroll-mt-6 px-5 py-14 sm:px-8 md:py-20">
          <h2 className={`text-[36px] sm:text-[50px] ${display}`}>
            One campaign, <span className={serif}>three people</span>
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
                <span className="flex items-center justify-between">
                  <span className={`text-[14px] font-bold ${a.highlight ? 'opacity-75' : 'text-[var(--muted)]'}`}>{a.who}</span>
                  <Avatar who={a.face} size={44} ring={a.highlight ? 'var(--lime)' : 'var(--surface)'} />
                </span>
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
              Good <span className={serif}>questions.</span>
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
            <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-8 px-5 py-12 sm:px-8 md:flex-row md:items-center md:justify-between md:py-16">
              <div>
                <h2 className="max-w-[640px] text-[38px] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-[56px]">
                  Back your first
                  <br />
                  <span className={serif}>campus project.</span>
                </h2>
                <p className="mt-4 text-[16px] text-[var(--muted)]">Connect Lace on the Preprod network to get started.</p>
              </div>
              <JoinPill onClick={openSignIn} />
            </div>
          </div>
        </section>
      </main>

      <footer style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}>
        <div className="mx-auto max-w-[1240px] px-5 pt-10 sm:px-8">
          <div>
            <span className="flex items-center gap-2.5">
              <ProvenMark className="w-[26px]" />
              <span className="text-[18px] font-bold tracking-[-0.02em]">Proven</span>
            </span>
            <p className="mt-3 max-w-[520px] text-[14px] leading-relaxed text-[var(--muted)]">
              Runs on the Cardano Preprod and Midnight test networks. Test ADA has no value. Built for UniHack 2026 ·{' '}
              <a href={REPO} className="font-semibold text-[var(--text)] underline-offset-4 hover:underline">
                Source on GitHub
              </a>
              . Illustrations: Notionists by Zoish (CC0).
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
