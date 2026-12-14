import { AdminPage, SectionTitle } from '@/components/admin/AdminPage';
import { StatusChip, type Tone } from '@/components/admin/StatusChip';
import { explorerTx, useAdminConsole, type AdminSnapshot, type OpsRequestView } from '@/lib/adminData';
import { timeAgo } from '@/lib/remoteData';

const REQUEST_NAMES: Record<OpsRequestView['kind'], string> = {
  recheck_settlement: 'Re-check escrow',
  refund_missed_deadline: 'Refund after missed deadline',
  open_vote: 'Open vote',
  close_vote: 'Close vote and settle',
};
const REQUEST_TONES: Record<OpsRequestView['state'], Tone> = {
  queued: 'neutral',
  running: 'amber',
  done: 'lime',
  failed: 'coral',
};
const ACTION_NAMES: Record<string, string> = {
  registry_add: 'Proposed adding an advisor',
  registry_remove: 'Proposed removing an advisor',
  registry_sign: 'Signed a registry change',
  registry_cancel: 'Cancelled a registry change',
  set_role: 'Changed a role',
  add_person: 'Added a person',
  add_club: 'Added a club',
  approve_advisor: 'Approved an advisor request',
  reject_advisor: 'Rejected an advisor request',
  approve_club: 'Approved a club request',
  reject_club: 'Rejected a club request',
  finish_settlement: 'Recorded a settlement',
  reopen_settlement: 'Reopened a settlement',
  ...REQUEST_NAMES,
};

function resultText(r: OpsRequestView): string {
  if (!r.result) return r.state === 'queued' ? 'Waiting for the relayer' : r.state === 'running' ? 'The relayer is on it' : '';
  if (typeof r.result.error === 'string') return r.result.error;
  if (typeof r.result.detail === 'string') return r.result.detail;
  if (typeof r.result.backerCount === 'number') return `Opened for ${r.result.backerCount} registered contributor(s)`;
  if (typeof r.result.passed === 'boolean') return `${r.result.yesVotes} yes, ${r.result.noVotes} no: ${r.result.passed ? 'passed' : 'failed'}`;
  return '';
}

export function AdminActivityScreen() {
  const admin = useAdminConsole();
  return (
    <AdminPage
      title="Activity"
      description="What admins asked the relayer to do, and every change an admin made. The log is public, like the money."
      admin={admin}
    >
      {admin.data ? (
        <>
          <Requests data={admin.data} />
          <Log data={admin.data} />
        </>
      ) : null}
    </AdminPage>
  );
}

function Requests({ data }: { data: AdminSnapshot }) {
  const name = (id: string) => data.people.find((p) => p.id === id)?.name ?? id;
  return (
    <section className="mt-6" aria-labelledby="requests">
      <SectionTitle id="requests">Relayer requests</SectionTitle>
      {data.requests.length === 0 ? (
        <p className="proven-surface mt-3.5 rounded-[24px] p-5 text-sm text-[var(--muted)]">No requests yet.</p>
      ) : (
        <ul className="mt-3.5 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {data.requests.map((r) => {
            const tx = typeof r.result?.txHash === 'string' && /^[0-9a-f]{64}$/.test(r.result.txHash) ? r.result.txHash : null;
            return (
              <li key={r.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-[15px]">{REQUEST_NAMES[r.kind]}</b>
                    <StatusChip tone={REQUEST_TONES[r.state]}>{r.state}</StatusChip>
                  </div>
                  <div className="mt-0.5 break-words text-[14px] text-[var(--muted)]">
                    {r.campaignId}
                    {r.milestoneId ? ` / ${r.milestoneId}` : ''} · {resultText(r)}
                    {tx ? (
                      <>
                        {' · '}
                        <a href={explorerTx(tx)} target="_blank" rel="noreferrer" className="font-bold text-[var(--lime)] hover:underline">
                          Cardano tx ›
                        </a>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="flex-none text-[14px] text-[var(--muted)]">
                  {name(r.requestedBy)} · {timeAgo(r.createdAt)}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Log({ data }: { data: AdminSnapshot }) {
  const name = (id: string) => data.people.find((p) => p.id === id)?.name ?? id;
  return (
    <section className="mt-8" aria-labelledby="audit-log">
      <SectionTitle id="audit-log">Admin log</SectionTitle>
      {data.actions.length === 0 ? (
        <p className="proven-surface mt-3.5 rounded-[24px] p-5 text-sm text-[var(--muted)]">No admin actions yet.</p>
      ) : (
        <ul className="mt-3.5 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {data.actions.map((a) => (
            <li key={a.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <b className="text-[15px]">{ACTION_NAMES[a.action] ?? a.action}</b>
                {a.target ? <span className="ml-2 break-words text-[14px] text-[var(--muted)]">{name(a.target)}</span> : null}
              </div>
              <div className="flex-none text-[14px] text-[var(--muted)]">
                {name(a.adminId)} · {timeAgo(a.createdAt)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
