import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AdminPage, SectionTitle } from '@/components/admin/AdminPage';
import type { Tone } from '@/components/admin/StatusChip';
import { buttonClass, fieldClass } from '@/components/admin/styles';
import { ChevronLeftIcon, SearchIcon } from '@/components/Icons';
import { MilestoneBar } from '@/components/MilestoneBar';
import { StatusText } from '@/components/admin/ListTools';
import { Pagination } from '@/components/Pagination';
import {
  RELAYER_OFFLINE_AFTER_MS,
  explorerTx,
  isStuck,
  recentRecheck,
  stageOf,
  useAdminConsole,
  voteOverdue,
  type AdminConsole,
  type AdminSnapshot,
  type PipelineMilestone,
  type Stage,
} from '@/lib/adminData';
import { formatRs } from '@/lib/format';
import { timeAgo } from '@/lib/remoteData';
import { useAppState } from '@/state/useAppState';

const STAGE_TONES: Record<Stage, Tone> = {
  'Awaiting approval': 'periwinkle',
  Rejected: 'neutral',
  Locked: 'neutral',
  Voting: 'amber',
  Settling: 'amber',
  Released: 'lime',
  Refunded: 'coral',
};

export function AdminOverviewScreen() {
  const admin = useAdminConsole();
  const { now } = admin;

  return (
    <AdminPage
      title="Admin panel"
      description="The relayer, the advisor registry and every milestone on its way from vote to payout. Admins never move money, approve campaigns or see votes."
      admin={admin}
    >
      {admin.data ? (
        <>
          <Platform data={admin.data} />
          <Health data={admin.data} now={now} />
          <Pipeline data={admin.data} admin={admin} now={now} />
        </>
      ) : null}
    </AdminPage>
  );
}

function Tile({ label, value, tone, detail }: { label: string; value: string; tone?: string; detail: ReactNode }) {
  return (
    <div className="proven-surface rounded-[24px] p-4">
      <div className="text-[14px] font-semibold text-[var(--muted)]">{label}</div>
      <div className={`mt-1 text-[20px] font-extrabold tracking-[-0.02em] ${tone ?? 'text-[var(--text)]'}`}>{value}</div>
      <div className="mt-0.5 text-[14px] text-[var(--muted)]">{detail}</div>
    </div>
  );
}

/** Counts and money across the whole platform, from the public campaign data. */
function Platform({ data }: { data: AdminSnapshot }) {
  const { campaigns } = useAppState();
  const live = campaigns.filter((c) => (c.approval ?? 'live') === 'live');
  const waiting = campaigns.filter((c) => c.approval === 'pending').length;
  const milestones = live.flatMap((c) => c.milestones);
  const sum = (items: { amountLkr: number }[]) => items.reduce((total, m) => total + m.amountLkr, 0);

  const raised = live.reduce((total, c) => total + c.raisedLkr, 0);
  const distributed = sum(milestones.filter((m) => m.status === 'released'));
  const refunded = sum(milestones.filter((m) => m.status === 'failed'));
  const locked = Math.max(0, raised - distributed - refunded);
  const contributions = live.reduce((total, c) => total + c.backersCount, 0);
  const openVotes = milestones.filter((m) => m.status === 'voting').length;

  const advisors = data.people.filter((p) => p.role === 'advisor').length;
  const asking = data.advisorRequests.filter((r) => r.state === 'pending').length;

  return (
    <section className="mt-6" aria-labelledby="platform">
      <h2 id="platform" className="sr-only">
        Platform at a glance
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Projects" value={String(live.length)} detail={`${waiting} awaiting approval · ${campaigns.length - live.length - waiting} rejected`} />
        <Tile label="Contributed" value={formatRs(raised)} tone="text-[var(--lime)]" detail={`${contributions} contribution${contributions === 1 ? '' : 's'} across live projects`} />
        <Tile label="Locked in escrow" value={formatRs(locked)} tone="text-[var(--periwinkle)]" detail="Waiting for milestone votes" />
        <Tile label="Distributed" value={formatRs(distributed)} tone="text-[var(--lime)]" detail={`${formatRs(refunded)} refunded`} />
        <Tile label="Advisors" value={String(advisors)} detail={`${data.registry?.advisors.length ?? 0} in the registry · ${asking} request${asking === 1 ? '' : 's'} waiting`} />
        <Tile label="Contributors" value={String(data.people.filter((p) => p.role === 'backer').length)} detail="People with a contributor account" />
        <Tile label="Clubs" value={String(data.clubs.length)} detail={`${data.people.filter((p) => p.role === 'officer').length} treasurers · ${data.clubRequests.filter((r) => r.state === 'pending').length} request${data.clubRequests.filter((r) => r.state === 'pending').length === 1 ? '' : 's'} waiting`} />
        <Tile label="Open votes" value={String(openVotes)} tone={openVotes > 0 ? 'text-[var(--amber)]' : undefined} detail="Milestones being voted on" />
      </div>
    </section>
  );
}

function Health({ data, now }: { data: AdminSnapshot; now: number }) {
  const { relayer, registry } = data;
  const online = relayer && now - Date.parse(relayer.seenAt) <= RELAYER_OFFLINE_AFTER_MS;
  return (
    <section className="mt-6" aria-labelledby="health">
      <h2 id="health" className="sr-only">
        System health
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Relayer"
          value={!relayer ? 'Not seen' : online ? 'Online' : 'Offline'}
          tone={online ? 'text-[var(--lime)]' : 'text-[var(--coral)]'}
          detail={relayer ? `Last seen ${timeAgo(relayer.seenAt, now).toLowerCase()} · ${relayer.chain}` : 'Start it with pnpm start watch'}
        />
        <Tile
          label="Relayer wallet"
          value={relayer?.lovelace != null ? `${(relayer.lovelace / 1e6).toFixed(2)} tADA` : '—'}
          detail={
            relayer?.collateral === false ? (
              <span className="text-[var(--coral)]">No collateral UTxO</span>
            ) : relayer?.collateral ? (
              'Collateral ready'
            ) : (
              'Dry run, no wallet'
            )
          }
        />
        <Tile
          label="Vote service"
          value={relayer?.voteServiceOk == null ? 'Unknown' : relayer.voteServiceOk ? 'Answering' : 'Not answering'}
          tone={relayer?.voteServiceOk === false ? 'text-[var(--coral)]' : undefined}
          detail="Midnight secret ballots"
        />
        <Tile
          label="Advisor registry"
          value={registry ? `${registry.advisors.length} advisor${registry.advisors.length === 1 ? '' : 's'}` : 'Not read yet'}
          tone={registry ? 'text-[var(--periwinkle)]' : undefined}
          detail={
            <>
              {registry ? `Synced ${timeAgo(registry.syncedAt, now).toLowerCase()} · ` : null}
              <Link to="/advisors" className="font-bold text-[var(--periwinkle)] hover:underline">
                View ›
              </Link>
            </>
          }
        />
      </div>
      {relayer?.lastError ? (
        <p className="mt-3 break-words text-[14px] text-[var(--coral)]">Relayer reported: {relayer.lastError}</p>
      ) : null}
    </section>
  );
}

const PAGE_SIZE = 10;
// The toolbar fields sit in a row with no label above them, so they drop the field's top margin.
const toolbarField = fieldClass.replace('mt-1.5 ', '');
const STAGES: Stage[] = ['Awaiting approval', 'Rejected', 'Locked', 'Voting', 'Settling', 'Released', 'Refunded'];

type SortKey = 'name' | 'updated';
type SortDirection = 'asc' | 'desc';

const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

interface CampaignRow {
  id: string;
  title: string;
  /** Every milestone of the campaign. */
  all: PipelineMilestone[];
  /** The milestones that match the stage filter. */
  milestones: PipelineMilestone[];
  lastUpdate: string | null;
}

/** The latest recorded time for the campaign: made, a vote opened, a settlement started or finished. */
function lastUpdateOf(milestones: PipelineMilestone[]): string | null {
  let latest: string | null = null;
  for (const m of milestones) {
    for (const t of [m.campaignCreatedAt, m.votingOpenedAt, m.settlementStartedAt, m.settledAt]) {
      if (t && (latest === null || Date.parse(t) > Date.parse(latest))) latest = t;
    }
  }
  return latest;
}

/** Where the campaign stands, in a few words: what an admin would look at first. */
function campaignStatus(all: PipelineMilestone[], missedMilestone: number | null): { tone: Tone; text: string } {
  const approval = all[0].approval;
  if (approval === 'pending') return { tone: 'periwinkle', text: 'Awaiting approval' };
  if (approval === 'rejected') return { tone: 'neutral', text: 'Rejected' };
  const at = (stage: Stage) => all.find((m) => stageOf(m) === stage);
  const settling = at('Settling');
  if (settling) return { tone: 'amber', text: `Settling M${settling.number}` };
  const voting = at('Voting');
  if (voting) return { tone: 'amber', text: `Voting on M${voting.number}` };
  if (missedMilestone !== null) return { tone: 'coral', text: `M${missedMilestone} deadline missed` };
  const refunded = at('Refunded');
  if (refunded) return { tone: 'coral', text: `Refunded at M${refunded.number}` };
  if (all.every((m) => m.status === 'released')) return { tone: 'lime', text: 'Completed' };
  return { tone: 'neutral', text: 'In progress' };
}

function Pipeline({ data, admin, now }: { data: AdminSnapshot; admin: AdminConsole; now: number }) {
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<Stage | 'all'>('all');
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'updated', direction: 'desc' });
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  const rows = useMemo(() => {
    const byCampaign = new Map<string, PipelineMilestone[]>();
    for (const m of data.pipeline) byCampaign.set(m.campaignId, [...(byCampaign.get(m.campaignId) ?? []), m]);

    const words = query.trim().toLowerCase();
    const list: CampaignRow[] = [];
    for (const [id, all] of byCampaign) {
      const title = all[0].campaignTitle;
      const milestones = stage === 'all' ? all : all.filter((m) => stageOf(m) === stage);
      if (milestones.length === 0) continue;
      const matches =
        !words ||
        title.toLowerCase().includes(words) ||
        id.includes(words) ||
        all.some((m) => m.title.toLowerCase().includes(words));
      if (matches) list.push({ id, title, all, milestones, lastUpdate: lastUpdateOf(all) });
    }

    const time = (r: CampaignRow) => (r.lastUpdate ? Date.parse(r.lastUpdate) : 0);
    const sign = sort.direction === 'asc' ? 1 : -1;
    return list.sort((a, b) => sign * (sort.key === 'name' ? a.title.localeCompare(b.title) : time(a) - time(b)));
  }, [data.pipeline, query, stage, sort]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const sortBy = (key: SortKey) => {
    // A new column starts the natural way round: names A to Z, dates newest first.
    setSort((previous) =>
      previous.key === key
        ? { key, direction: previous.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'name' ? 'asc' : 'desc' },
    );
    setPage(1);
  };
  const toggle = (id: string) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const clearFilters = () => {
    setQuery('');
    setStage('all');
    setPage(1);
  };

  return (
    <section className="mt-8" aria-labelledby="pipeline">
      <SectionTitle
        id="pipeline"
        aside={
          <span className="text-[13px] font-semibold text-[var(--muted)]">
            {rows.length} campaign{rows.length === 1 ? '' : 's'}
          </span>
        }
      >
        Campaigns and milestones
      </SectionTitle>

      <div className="mt-3.5 flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            width={18}
            height={18}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
          />
          <input
            type="search"
            aria-label="Search campaign"
            placeholder="Search campaign"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className={`${toolbarField} pl-10`}
          />
        </div>
        <select
          aria-label="Filter by stage"
          value={stage}
          onChange={(e) => {
            setStage(e.target.value as Stage | 'all');
            setPage(1);
          }}
          className={`${toolbarField} sm:w-56`}
        >
          <option value="all">All stages</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="proven-surface mt-3.5 overflow-x-auto rounded-[24px]">
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="text-[13px] text-[var(--muted)]">
              <th scope="col" className="w-14 py-2.5 pl-3">
                <span className="sr-only">Milestones</span>
              </th>
              <SortHeader label="Campaign" active={sort.key === 'name'} direction={sort.direction} onSort={() => sortBy('name')} />
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Status
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Milestones
              </th>
              <SortHeader
                label="Last update"
                active={sort.key === 'updated'}
                direction={sort.direction}
                onSort={() => sortBy('updated')}
              />
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr className="border-t border-[var(--border-subtle)]">
                <td colSpan={5} className="px-4 py-8 text-center text-[14px] text-[var(--muted)]">
                  No campaigns match.{' '}
                  <button type="button" onClick={clearFilters} className="cursor-pointer font-bold text-[var(--lime)] hover:underline">
                    Clear search and filter
                  </button>
                </td>
              </tr>
            ) : (
              shown.map((row) => (
                <CampaignRows
                  key={row.id}
                  row={row}
                  data={data}
                  admin={admin}
                  now={now}
                  open={expanded.has(row.id)}
                  onToggle={() => toggle(row.id)}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pagination page={current} pageCount={pageCount} onChange={setPage} label="Campaign pages" />
    </section>
  );
}

function SortHeader({
  label,
  active,
  direction,
  onSort,
}: {
  label: string;
  active: boolean;
  direction: SortDirection;
  onSort: () => void;
}) {
  const ascending = active && direction === 'asc';
  return (
    <th scope="col" aria-sort={active ? (ascending ? 'ascending' : 'descending') : 'none'} className="px-3 py-2.5 font-semibold">
      <button
        type="button"
        onClick={onSort}
        className={`inline-flex min-h-8 cursor-pointer items-center gap-1 hover:text-[var(--text)] ${active ? 'text-[var(--text)]' : ''}`}
      >
        {label}
        <ChevronLeftIcon
          width={14}
          height={14}
          className={`transition-transform ${ascending ? 'rotate-90' : '-rotate-90'} ${active ? '' : 'opacity-35'}`}
        />
      </button>
    </th>
  );
}

/** A campaign's row, and under it a row with its milestones that opens from the arrow. */
function CampaignRows({
  row,
  data,
  admin,
  now,
  open,
  onToggle,
}: {
  row: CampaignRow;
  data: AdminSnapshot;
  admin: AdminConsole;
  now: number;
  open: boolean;
  onToggle: () => void;
}) {
  const due = data.relayer?.dueForRefund.find((d) => d.campaignId === row.id);
  const status = campaignStatus(row.all, due?.milestoneNumber ?? null);
  const released = row.all.filter((m) => m.status === 'released').length;
  const panelId = `pipeline-${row.id}-milestones`;

  return (
    <>
      <tr id={`pipeline-${row.id}`} className="scroll-mt-24 border-t border-[var(--border-subtle)] hover:bg-[var(--surface-hover)]">
        <td className="py-2 pl-3 align-middle">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={`${open ? 'Hide' : 'Show'} milestones for ${row.title}`}
            onClick={onToggle}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <ChevronLeftIcon width={18} height={18} className={`motion-safe:transition-transform ${open ? '-rotate-90' : 'rotate-180'}`} />
          </button>
        </td>
        <td className="max-w-[320px] px-3 py-3 align-middle">
          <Link to={`/campaigns/${row.id}`} className="block truncate text-[15px] font-bold hover:underline" title={row.title}>
            {row.title}
          </Link>
          <span className="block truncate font-mono-code text-[12px] text-[var(--muted)]">{row.id}</span>
        </td>
        <td className="px-3 py-3 align-middle text-[14px]">
          <StatusText tone={status.tone}>{status.text}</StatusText>
        </td>
        <td className="px-3 py-3 align-middle">
          <div className="w-32">
            <MilestoneBar
              milestones={row.all.map((m) => ({ id: m.milestoneId, sharePercent: 1, status: m.status }))}
              ariaLabel={`${released} of ${row.all.length} milestones released`}
              className="h-[6px]"
            />
            <span className="mt-1.5 block text-[13px] text-[var(--muted)]">
              {released} of {row.all.length} released
            </span>
          </div>
        </td>
        <td className="whitespace-nowrap px-3 py-3 align-middle">
          {row.lastUpdate ? (
            <>
              <time dateTime={row.lastUpdate} className="block text-[14px]">
                {dateFormatter.format(new Date(row.lastUpdate))}
              </time>
              <span className="block text-[13px] text-[var(--muted)]">{timeAgo(row.lastUpdate, now)}</span>
            </>
          ) : (
            <span className="text-[14px] text-[var(--muted)]">Not recorded</span>
          )}
        </td>
      </tr>
      <tr hidden={!open}>
        <td colSpan={5} className="px-3 pb-4">
          <div id={panelId} className="rounded-[18px] bg-[var(--surface-2)] px-4">
            {due ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] py-3 text-[14px]">
                <span className="text-[var(--coral)]">
                  Milestone {due.milestoneNumber} missed its deadline. {due.backerCount} contributor
                  {due.backerCount === 1 ? '' : 's'} can be refunded.
                </span>
                <button
                  type="button"
                  disabled={!admin.canAct || Boolean(admin.busy)}
                  onClick={() => void admin.request('refund_missed_deadline', row.id, null)}
                  className={buttonClass.danger}
                >
                  Refund contributors
                </button>
              </div>
            ) : null}
            {row.milestones.length < row.all.length ? (
              <p className="border-b border-[var(--border-subtle)] py-2.5 text-[13px] text-[var(--muted)]">
                Showing {row.milestones.length} of {row.all.length} milestones, filtered by stage.
              </p>
            ) : null}
            <ul className="divide-y divide-[var(--border-subtle)]">
              {row.milestones.map((m) => (
                <MilestoneRow key={m.milestoneId} m={m} data={data} admin={admin} now={now} />
              ))}
            </ul>
          </div>
        </td>
      </tr>
    </>
  );
}

function MilestoneRow({ m, data, admin, now }: { m: PipelineMilestone; data: AdminSnapshot; admin: AdminConsole; now: number }) {
  const [txHash, setTxHash] = useState('');
  const stage = stageOf(m);
  const waiting = data.requests.find(
    (r) => r.campaignId === m.campaignId && r.milestoneId === m.milestoneId && (r.state === 'queued' || r.state === 'running'),
  );
  const recheck = recentRecheck(data, m.campaignId, m.milestoneId, now);
  const off = !admin.canAct || Boolean(admin.busy) || Boolean(waiting);
  const why = admin.canAct ? undefined : 'Sign in as an admin to act';

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex items-baseline gap-2.5">
          <span className="w-7 flex-none text-[13px] font-semibold tabular-nums text-[var(--muted)]">M{m.number}</span>
          <span className="break-words text-[14px] font-bold">{m.title}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 pl-[38px] text-[13px] text-[var(--muted)]">
          <StatusText tone={STAGE_TONES[stage]}>{stage}</StatusText>
          {isStuck(m, now) ? (
            <span className="text-[var(--coral)]">
              Settlement pending{m.settlementStartedAt ? ` since ${timeAgo(m.settlementStartedAt, now).toLowerCase()}` : ''}
            </span>
          ) : null}
          {voteOverdue(m, now) ? <span className="text-[var(--amber)]">Open past its {m.votingDays} days</span> : null}
          {waiting ? <span>Waiting for the relayer</span> : null}
          {m.midnightTxId ? (
            <span>
              Midnight <code className="font-mono-code">{m.midnightTxId.slice(0, 10)}…</code>
            </span>
          ) : null}
          {m.cardanoTxHash && /^[0-9a-f]{64}$/.test(m.cardanoTxHash) ? (
            <a href={explorerTx(m.cardanoTxHash)} target="_blank" rel="noreferrer" className="font-bold text-[var(--lime)] hover:underline">
              Cardano tx ›
            </a>
          ) : null}
          {recheck ? <span className={recheck.settled ? 'text-[var(--lime)]' : 'text-[var(--amber)]'}>Re-check: {recheck.detail}</span> : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 sm:justify-end">
        {stage === 'Voting' ? (
          <>
            <button type="button" title={why} disabled={off} onClick={() => void admin.request('open_vote', m.campaignId, m.milestoneId)} className={buttonClass.secondary}>
              Open vote
            </button>
            <button type="button" title={why} disabled={off} onClick={() => void admin.request('close_vote', m.campaignId, m.milestoneId)} className={buttonClass.secondary}>
              Close and settle
            </button>
          </>
        ) : null}
        {stage === 'Settling' ? (
          <>
            <button
              type="button"
              title={why}
              disabled={off}
              onClick={() => void admin.request('recheck_settlement', m.campaignId, m.milestoneId)}
              className={buttonClass.secondary}
            >
              Re-check escrow
            </button>
            {recheck?.settled === false ? (
              <button type="button" title={why} disabled={off} onClick={() => void admin.reopenSettlement(m.campaignId, m.milestoneId)} className={buttonClass.primary}>
                Reopen for the relayer
              </button>
            ) : null}
            {recheck?.settled ? (
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void admin.finishSettlement(m.campaignId, m.milestoneId, txHash.trim());
                }}
              >
                <label className="sr-only" htmlFor={`tx-${m.campaignId}-${m.milestoneId}`}>
                  Cardano transaction hash
                </label>
                <input
                  id={`tx-${m.campaignId}-${m.milestoneId}`}
                  required
                  pattern="[0-9a-f]{64}"
                  placeholder="Cardano tx hash"
                  value={txHash}
                  onChange={(e) => setTxHash(e.target.value)}
                  className={`${fieldClass} mt-0 min-h-[38px] w-56 py-1 text-[14px]`}
                />
                <button type="submit" disabled={off} className={buttonClass.primary}>
                  Record tx
                </button>
              </form>
            ) : null}
          </>
        ) : null}
      </div>
    </li>
  );
}
