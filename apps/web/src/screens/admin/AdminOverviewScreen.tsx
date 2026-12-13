import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminPage, SectionTitle } from '@/components/admin/AdminPage';
import { StatusChip, type Tone } from '@/components/admin/StatusChip';
import { buttonClass, fieldClass } from '@/components/admin/styles';
import {
  RELAYER_OFFLINE_AFTER_MS,
  adminAlerts,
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
      title="Admin console"
      description="The relayer, the advisor registry and every milestone on its way from vote to payout. Admins never move money, approve campaigns or see votes."
      admin={admin}
    >
      {admin.data ? (
        <>
          <Platform data={admin.data} />
          <Health data={admin.data} now={now} />
          <Alerts data={admin.data} meKey={admin.meKey} now={now} />
          <Pipeline data={admin.data} admin={admin} now={now} />
        </>
      ) : null}
    </AdminPage>
  );
}

function Tile({ label, value, tone, detail }: { label: string; value: string; tone?: string; detail: React.ReactNode }) {
  return (
    <div className="proven-surface rounded-[24px] p-4">
      <div className="text-[13px] font-semibold text-[var(--muted)]">{label}</div>
      <div className={`mt-1 text-[20px] font-extrabold tracking-[-0.02em] ${tone ?? 'text-[var(--text)]'}`}>{value}</div>
      <div className="mt-0.5 text-[13px] text-[var(--muted)]">{detail}</div>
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
        <Tile label="Clubs" value={String(data.clubs.length)} detail={`${data.people.filter((p) => p.role === 'officer').length} treasurers`} />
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
        <p className="mt-3 break-words text-[13px] text-[var(--coral)]">Relayer reported: {relayer.lastError}</p>
      ) : null}
    </section>
  );
}

const ALERT_DOT: Record<string, string> = {
  coral: 'bg-[var(--coral)]',
  amber: 'bg-[var(--amber)]',
  periwinkle: 'bg-[var(--periwinkle)]',
};

function Alerts({ data, meKey, now }: { data: AdminSnapshot; meKey: string | null; now: number }) {
  const alerts = adminAlerts(data, meKey, now);
  return (
    <section className="mt-8" aria-labelledby="alerts">
      <SectionTitle id="alerts">Needs attention</SectionTitle>
      {alerts.length === 0 ? (
        <p className="proven-surface mt-3.5 rounded-[24px] p-5 text-sm text-[var(--muted)]">Nothing needs attention.</p>
      ) : (
        <ul className="mt-3.5 flex flex-col gap-2.5">
          {alerts.map((a) => (
            <li key={a.id} className="proven-surface flex items-start gap-3 rounded-[20px] p-4">
              <span aria-hidden="true" className={`mt-1.5 h-2 w-2 flex-none rounded-full ${ALERT_DOT[a.tone]}`} />
              <div className="min-w-0 flex-1">
                <b className="block text-[15px] font-extrabold">{a.title}</b>
                <span className="mt-0.5 block break-words text-[13px] text-[var(--muted)]">{a.detail}</span>
              </div>
              {a.href ? (
                a.href.startsWith('#') ? (
                  <a href={a.href} className="flex-none text-[13px] font-bold text-[var(--lime)] hover:underline">
                    Show ›
                  </a>
                ) : (
                  <Link to={a.href} className="flex-none text-[13px] font-bold text-[var(--lime)] hover:underline">
                    Open ›
                  </Link>
                )
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Pipeline({ data, admin, now }: { data: AdminSnapshot; admin: AdminConsole; now: number }) {
  const campaigns = [...new Map(data.pipeline.map((m) => [m.campaignId, m])).values()];
  return (
    <section className="mt-8" aria-labelledby="pipeline">
      <SectionTitle id="pipeline">Campaigns and milestones</SectionTitle>
      <ul className="mt-3.5 flex flex-col gap-3">
        {campaigns.map((c) => {
          const milestones = data.pipeline.filter((m) => m.campaignId === c.campaignId);
          const due = data.relayer?.dueForRefund.find((d) => d.campaignId === c.campaignId);
          return (
            <li key={c.campaignId} id={`pipeline-${c.campaignId}`} className="proven-surface scroll-mt-24 rounded-[24px] p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-[18px] font-extrabold">
                  <Link to={`/campaigns/${c.campaignId}`} className="hover:underline">
                    {c.campaignTitle}
                  </Link>
                </h3>
                {due ? (
                  <button
                    type="button"
                    disabled={!admin.canAct || Boolean(admin.busy)}
                    onClick={() => void admin.request('refund_missed_deadline', c.campaignId, null)}
                    className={buttonClass.danger}
                  >
                    Refund contributors (milestone {due.milestoneNumber} missed)
                  </button>
                ) : null}
              </div>
              <ul className="mt-3 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {milestones.map((m) => (
                  <MilestoneRow key={m.milestoneId} m={m} data={data} admin={admin} now={now} />
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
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
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-bold break-words">
            M{m.number}. {m.title}
          </span>
          <StatusChip tone={STAGE_TONES[stage]}>{stage}</StatusChip>
          {isStuck(m, now) ? <StatusChip tone="coral">Pending {m.settlementStartedAt ? timeAgo(m.settlementStartedAt, now).toLowerCase() : ''}</StatusChip> : null}
          {voteOverdue(m, now) ? <StatusChip tone="amber">Past {m.votingDays} days</StatusChip> : null}
          {waiting ? <StatusChip tone="periwinkle">Waiting for relayer</StatusChip> : null}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 text-[12px] text-[var(--muted)]">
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
                  className={`${fieldClass} mt-0 min-h-[38px] w-56 py-1 text-[13px]`}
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
