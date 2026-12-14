import { useMemo, useState, type ReactNode } from 'react';
import { AdminPage, SectionTitle } from '@/components/admin/AdminPage';
import type { Tone } from '@/components/admin/StatusChip';
import {
  DataTable,
  DetailRow,
  ExpandToggle,
  ListPager,
  ListToolbar,
  StatusText,
} from '@/components/admin/ListTools';
import { useListView, useOpenRows } from '@/components/admin/useListView';
import { buttonClass, fieldClass, labelClass } from '@/components/admin/styles';
import { CopyButton } from '@/components/CopyButton';
import type { UserRole } from '@/data/types';
import {
  explorerTx,
  inRegistry,
  openChangeFor,
  proofOf,
  useAdminConsole,
  type AdminConsole,
  type AdminSnapshot,
  type AdvisorRequestView,
  type ChangeState,
  type ClubRequestView,
  type PersonView,
  type RegistryChangeView,
} from '@/lib/adminData';
import { shortKey } from '@/lib/cip30';
import { timeAgo } from '@/lib/remoteData';

const ROLE_NAMES: Record<UserRole, string> = {
  backer: 'Contributor',
  officer: 'Club Treasurer',
  advisor: 'Staff Advisor',
  auditor: 'Auditor',
  admin: 'Proven Admin',
};

const CHANGE_TONES: Record<ChangeState, Tone> = {
  queued: 'neutral',
  signing: 'periwinkle',
  submitted: 'amber',
  done: 'lime',
  failed: 'coral',
  cancelled: 'neutral',
};
const CHANGE_LABELS: Record<ChangeState, string> = {
  queued: 'Being built',
  signing: 'Needs signatures',
  submitted: 'Sent to Cardano',
  done: 'Done',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

type RequestFilter = 'all' | 'pending' | 'approved' | 'rejected';
const REQUEST_FILTERS = [
  { value: 'all', label: 'All requests' },
  { value: 'pending', label: 'Waiting' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];
const REQUEST_STATE: Record<'pending' | 'approved' | 'rejected', { tone: Tone; label: string }> = {
  pending: { tone: 'amber', label: 'Waiting' },
  approved: { tone: 'lime', label: 'Approved' },
  rejected: { tone: 'coral', label: 'Rejected' },
};

/** Requests waiting for a decision first, then the rest, newest first. */
const byPendingThenNewest = (a: { state: string; createdAt: string }, b: { state: string; createdAt: string }) =>
  Number(b.state === 'pending') - Number(a.state === 'pending') || Date.parse(b.createdAt) - Date.parse(a.createdAt);

export function AdminAdvisorsScreen() {
  const admin = useAdminConsole();
  return (
    <AdminPage
      title="Advisors"
      description="Decide advisor and club requests, keep the advisor registry on Cardano in step, and look after users' roles."
      admin={admin}
    >
      {admin.data ? (
        <div className="mt-6 flex flex-col gap-6">
          <OwnWallet data={admin.data} admin={admin} />
          <AdvisorRequests data={admin.data} admin={admin} />
          <ClubRequests data={admin.data} admin={admin} />
          <Advisors data={admin.data} admin={admin} />
          <Changes data={admin.data} admin={admin} />
          <Users data={admin.data} admin={admin} />
        </div>
      ) : null}
    </AdminPage>
  );
}

/** A section is its own card: heading, one line about it, then its list. */
function Section({
  id,
  title,
  aside,
  intro,
  children,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <section className="proven-surface scroll-mt-24 rounded-[28px] p-5 sm:p-6" id={id} aria-labelledby={`${id}-title`}>
      <SectionTitle id={`${id}-title`} aside={aside}>
        {title}
      </SectionTitle>
      {intro ? <p className="mt-1.5 max-w-2xl text-[14px] text-[var(--muted)]">{intro}</p> : null}
      {children}
    </section>
  );
}

function ClearFilters({ onClear }: { onClear: () => void }) {
  return (
    <>
      No matches.{' '}
      <button type="button" onClick={onClear} className="cursor-pointer font-bold text-[var(--lime)] hover:underline">
        Clear search and filter
      </button>
    </>
  );
}

function OwnWallet({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  if (!admin.me) return null;
  const proof = proofOf(data, admin.me.id);
  const isRegistryAdmin = Boolean(admin.meKey && data.registry?.admins.includes(admin.meKey));
  const checking = proof?.checkState === 'waiting' || proof?.checkState === 'unchecked';
  const hint = isRegistryAdmin
    ? 'You can sign changes to the advisor registry.'
    : admin.meKey
      ? 'This wallet is not one of the registry admins, so it cannot sign registry changes. Link a different wallet.'
      : checking
        ? 'The relayer is checking your wallet. This takes a moment.'
        : 'Link your Lace wallet to sign changes to the advisor registry. It has to be a wallet the registry already lists as an admin.';

  return (
    <section className="proven-surface rounded-[28px] p-5 sm:p-6" aria-labelledby="own-wallet">
      <h2 id="own-wallet" className="text-[20px] font-extrabold tracking-[-0.02em]">
        Your admin wallet
      </h2>
      <dl className="mt-4 grid gap-x-8 gap-y-3 text-[14px] sm:grid-cols-3">
        <div>
          <dt className="text-[13px] text-[var(--muted)]">Wallet</dt>
          <dd className="mt-1 font-semibold">
            {admin.meKey ? (
              <StatusText tone="lime">Linked</StatusText>
            ) : checking ? (
              <StatusText tone="amber">Checking</StatusText>
            ) : (
              <StatusText tone="neutral">Not linked</StatusText>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] text-[var(--muted)]">Key</dt>
          <dd className="mt-1">
            {admin.meKey ? <code className="font-mono-code text-[13px]">{shortKey(admin.meKey)}</code> : <span className="text-[var(--muted)]">None yet</span>}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] text-[var(--muted)]">Registry admin</dt>
          <dd className="mt-1 font-semibold">
            {isRegistryAdmin ? <StatusText tone="lime">Yes</StatusText> : <StatusText tone="neutral">No</StatusText>}
          </dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
        <p className="max-w-xl text-[14px] text-[var(--muted)]">{hint}</p>
        {!isRegistryAdmin && !checking ? (
          <button type="button" disabled={Boolean(admin.busy)} onClick={() => void admin.linkOwnWallet()} className={buttonClass.primary}>
            {admin.busy === 'link-wallet' ? 'Waiting for your wallet…' : admin.meKey ? 'Link a different wallet' : 'Link Lace wallet'}
          </button>
        ) : null}
      </div>
    </section>
  );
}

// ---- Requests ----

function AdvisorRequests({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  const requests = useMemo(() => [...data.advisorRequests].sort(byPendingThenNewest), [data.advisorRequests]);
  const waiting = requests.filter((r) => r.state === 'pending').length;
  const view = useListView<AdvisorRequestView, RequestFilter>(requests, {
    text: (r) => `${r.name} ${r.email} ${r.affiliation}`,
    filter: (r, f) => f === 'all' || r.state === f,
    initialFilter: 'all',
  });
  const open = useOpenRows();

  return (
    <Section
      id="advisor-requests"
      title="Advisor requests"
      aside={<span className="text-[13px] text-[var(--muted)]">{waiting} waiting</span>}
      intro="People ask from their profile page. Approving gives them the advisor role; the registry step below puts their wallet on Cardano."
    >
      {waiting === 0 ? <p className="mt-3 text-[14px] font-semibold">No requests are waiting.</p> : null}
      {requests.length > 0 ? (
        <>
          <ListToolbar
            query={view.query}
            onQuery={view.setQuery}
            placeholder="Search advisor requests"
            filter={{
              label: 'Filter advisor requests',
              value: view.filter ?? 'all',
              onChange: (v) => view.setFilter(v as RequestFilter),
              options: REQUEST_FILTERS,
            }}
          />
          <DataTable
            columns={[
              { label: 'Details', srOnly: true, className: 'w-14' },
              { label: 'Name' },
              { label: 'Position and faculty' },
              { label: 'Asked' },
              { label: 'Status' },
            ]}
            isEmpty={view.shown.length === 0}
            empty={<ClearFilters onClear={view.clear} />}
          >
            {view.shown.map((r) => (
              <AdvisorRequestRow key={r.id} request={r} data={data} admin={admin} open={open.has(r.id)} onToggle={() => open.toggle(r.id)} />
            ))}
          </DataTable>
          <ListPager view={view} label="Advisor request pages" />
        </>
      ) : null}
    </Section>
  );
}

function AdvisorRequestRow({
  request: r,
  data,
  admin,
  open,
  onToggle,
}: {
  request: AdvisorRequestView;
  data: AdminSnapshot;
  admin: AdminConsole;
  open: boolean;
  onToggle: () => void;
}) {
  const [club, setClub] = useState('');
  const [note, setNote] = useState('');
  const off = !admin.canAct || Boolean(admin.busy);
  const state = REQUEST_STATE[r.state];
  const panel = `advisor-request-${r.id}`;

  return (
    <>
      <tr className="border-t border-[var(--border-subtle)] hover:bg-[var(--surface-hover)]">
        <td className="py-2 pl-3 align-middle">
          <ExpandToggle open={open} controls={panel} label={`request from ${r.name}`} onClick={onToggle} />
        </td>
        <td className="max-w-[260px] px-3 py-3 align-middle">
          <b className="block truncate text-[15px]">{r.name}</b>
          <span className="block truncate text-[13px] text-[var(--muted)]">{r.email}</span>
        </td>
        <td className="max-w-[260px] px-3 py-3 align-middle text-[14px]">
          <span className="block truncate">{r.affiliation || <span className="text-[var(--muted)]">Not given</span>}</span>
        </td>
        <td className="whitespace-nowrap px-3 py-3 align-middle text-[14px] text-[var(--muted)]">{timeAgo(r.createdAt)}</td>
        <td className="px-3 py-3 pr-4 align-middle text-[14px]">
          <StatusText tone={state.tone}>{state.label}</StatusText>
        </td>
      </tr>
      <DetailRow id={panel} open={open} columns={5}>
        <dl className="grid gap-x-6 gap-y-2 text-[14px] sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-[13px] text-[var(--muted)]">Wallet</dt>
            <dd className="mt-0.5 flex items-center gap-2">
              <code className="font-mono-code truncate text-[12px]">{r.walletAddress}</code>
              <CopyButton value={r.walletAddress} label="Copy wallet address" />
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-[var(--muted)]">Position and faculty</dt>
            <dd className="mt-0.5">{r.affiliation || 'Not given'}</dd>
          </div>
        </dl>
        {r.state === 'pending' ? (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Club
                <select value={club} onChange={(e) => setClub(e.target.value)} className={fieldClass}>
                  <option value="">No club</option>
                  {data.clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Note (shown to them if rejected)
                <input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={off} onClick={() => void admin.reviewAdvisorRequest(r, true, club || null, note)} className={buttonClass.primary}>
                Approve as advisor
              </button>
              <button type="button" disabled={off} onClick={() => void admin.reviewAdvisorRequest(r, false, null, note)} className={buttonClass.danger}>
                Reject
              </button>
            </div>
          </>
        ) : (
          <p className="mt-3 text-[14px] text-[var(--muted)]">
            {state.label} {r.decidedAt ? timeAgo(r.decidedAt).toLowerCase() : ''}
            {r.note ? `. Note: ${r.note}` : '.'}
          </p>
        )}
      </DetailRow>
    </>
  );
}

function ClubRequests({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  const requests = useMemo(() => [...data.clubRequests].sort(byPendingThenNewest), [data.clubRequests]);
  const waiting = requests.filter((r) => r.state === 'pending').length;
  const view = useListView<ClubRequestView, RequestFilter>(requests, {
    text: (r) => `${r.name} ${r.requester} ${r.contactEmail} ${r.facultyLine}`,
    filter: (r, f) => f === 'all' || r.state === f,
    initialFilter: 'all',
  });
  const open = useOpenRows();

  return (
    <Section
      id="club-requests"
      title="Club requests"
      aside={<span className="text-[13px] text-[var(--muted)]">{waiting} waiting</span>}
      intro="People ask for a new club from their profile page. Approving creates the club and makes a contributor its treasurer. Admins do not add clubs themselves."
    >
      {waiting === 0 ? <p className="mt-3 text-[14px] font-semibold">No club requests are waiting.</p> : null}
      {requests.length > 0 ? (
        <>
          <ListToolbar
            query={view.query}
            onQuery={view.setQuery}
            placeholder="Search club requests"
            filter={{
              label: 'Filter club requests',
              value: view.filter ?? 'all',
              onChange: (v) => view.setFilter(v as RequestFilter),
              options: REQUEST_FILTERS,
            }}
          />
          <DataTable
            columns={[
              { label: 'Details', srOnly: true, className: 'w-14' },
              { label: 'Club' },
              { label: 'Asked by' },
              { label: 'Asked' },
              { label: 'Status' },
            ]}
            isEmpty={view.shown.length === 0}
            empty={<ClearFilters onClear={view.clear} />}
          >
            {view.shown.map((r) => (
              <ClubRequestRow key={r.id} request={r} admin={admin} open={open.has(r.id)} onToggle={() => open.toggle(r.id)} />
            ))}
          </DataTable>
          <ListPager view={view} label="Club request pages" />
        </>
      ) : null}
    </Section>
  );
}

function ClubRequestRow({
  request: r,
  admin,
  open,
  onToggle,
}: {
  request: ClubRequestView;
  admin: AdminConsole;
  open: boolean;
  onToggle: () => void;
}) {
  const [note, setNote] = useState('');
  const off = !admin.canAct || Boolean(admin.busy);
  const state = REQUEST_STATE[r.state];
  const panel = `club-request-${r.id}`;

  return (
    <>
      <tr className="border-t border-[var(--border-subtle)] hover:bg-[var(--surface-hover)]">
        <td className="py-2 pl-3 align-middle">
          <ExpandToggle open={open} controls={panel} label={`request for ${r.name}`} onClick={onToggle} />
        </td>
        <td className="max-w-[280px] px-3 py-3 align-middle">
          <b className="block truncate text-[15px]">{r.name}</b>
          <span className="block truncate text-[13px] text-[var(--muted)]">{r.facultyLine || 'No faculty given'}</span>
        </td>
        <td className="max-w-[240px] px-3 py-3 align-middle">
          <span className="block truncate text-[14px]">{r.requester}</span>
          <span className="block truncate text-[13px] text-[var(--muted)]">{r.contactEmail}</span>
        </td>
        <td className="whitespace-nowrap px-3 py-3 align-middle text-[14px] text-[var(--muted)]">{timeAgo(r.createdAt)}</td>
        <td className="px-3 py-3 pr-4 align-middle text-[14px]">
          <StatusText tone={state.tone}>{state.label}</StatusText>
        </td>
      </tr>
      <DetailRow id={panel} open={open} columns={5}>
        <dl className="grid gap-x-6 gap-y-3 text-[14px] sm:grid-cols-2">
          <div>
            <dt className="text-[13px] text-[var(--muted)]">Faculty line</dt>
            <dd className="mt-0.5">{r.facultyLine || 'Not given'}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-[var(--muted)]">Committee term</dt>
            <dd className="mt-0.5">{r.committeeTerm || 'Not given'}</dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-[13px] text-[var(--muted)]">Wallet of {r.requester}</dt>
            <dd className="mt-0.5 flex items-center gap-2">
              <code className="font-mono-code truncate text-[12px]">{r.walletAddress}</code>
              <CopyButton value={r.walletAddress} label="Copy wallet address" />
            </dd>
          </div>
        </dl>
        {r.state === 'pending' ? (
          <>
            <label className={`${labelClass} mt-4 block`}>
              Note (shown to them if rejected)
              <input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} />
            </label>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={off} onClick={() => void admin.reviewClubRequest(r, true, note)} className={buttonClass.primary}>
                Approve club
              </button>
              <button type="button" disabled={off} onClick={() => void admin.reviewClubRequest(r, false, note)} className={buttonClass.danger}>
                Reject
              </button>
            </div>
          </>
        ) : (
          <p className="mt-3 text-[14px] text-[var(--muted)]">
            {state.label} {r.decidedAt ? timeAgo(r.decidedAt).toLowerCase() : ''}
            {r.state === 'approved' && r.clubId ? `. The club id is ${r.clubId}` : ''}
            {r.note ? `. Note: ${r.note}` : '.'}
          </p>
        )}
      </DetailRow>
    </>
  );
}

// ---- Advisors and the registry ----

function WalletStatus({ data, id }: { data: AdminSnapshot; id: string }) {
  const proof = proofOf(data, id);
  if (!proof) return <StatusText tone="neutral">No wallet</StatusText>;
  if (proof.checkState === 'waiting' || proof.checkState === 'unchecked') return <StatusText tone="amber">Checking</StatusText>;
  if (proof.provenKeyHash) return <StatusText tone="lime">Wallet linked</StatusText>;
  return <StatusText tone="coral">Check failed</StatusText>;
}

type RegistryFilter = 'all' | 'listed' | 'unlisted';

interface AdvisorRow {
  id: string;
  name: string;
  email: string;
  profileId: string | null;
  key: string | null;
  listed: boolean;
}

function Advisors({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  const off = !admin.canAct || Boolean(admin.busy);
  const rows = useMemo<AdvisorRow[]>(() => {
    const known = new Set(data.proofs.map((p) => p.provenKeyHash).filter(Boolean));
    const people = data.people
      .filter((p) => p.role === 'advisor')
      .map((p) => {
        const key = proofOf(data, p.id)?.provenKeyHash ?? null;
        return { id: p.id, name: p.name, email: p.email, profileId: p.id, key, listed: inRegistry(data, key) };
      });
    // Keys in the registry that no profile has proven.
    const orphans = (data.registry?.advisors ?? [])
      .filter((k) => !known.has(k))
      .map((k) => ({ id: k, name: 'Key without a profile', email: '', profileId: null, key: k, listed: true }));
    return [...people, ...orphans];
  }, [data]);

  const view = useListView<AdvisorRow, RegistryFilter>(rows, {
    text: (r) => `${r.name} ${r.email} ${r.key ?? ''}`,
    filter: (r, f) => f === 'all' || (f === 'listed' ? r.listed : !r.listed),
    initialFilter: 'all',
  });

  return (
    <Section
      id="advisors"
      title="Advisors and the registry"
      aside={
        data.registry ? (
          <span className="text-[13px] text-[var(--muted)]">
            {data.registry.threshold} of {data.registry.admins.length} admin signature{data.registry.admins.length === 1 ? '' : 's'} per change
          </span>
        ) : null
      }
      intro="The escrow only creates a campaign whose advisor is in the registry. An advisor links a wallet on their Approvals page; then you propose adding the key and the registry admins sign it."
    >
      {!data.registry ? (
        <p className="proven-surface mt-3.5 rounded-[24px] p-5 text-sm text-[var(--muted)]">
          The relayer has not read the registry from Cardano yet. Deploy it with <code className="font-mono-code">npm run deploy-registry</code> in
          contracts/cardano and run the relayer with RELAYER_CHAIN=cardano.
        </p>
      ) : null}
      <ListToolbar
        query={view.query}
        onQuery={view.setQuery}
        placeholder="Search advisor"
        filter={{
          label: 'Filter by registry',
          value: view.filter ?? 'all',
          onChange: (v) => view.setFilter(v as RegistryFilter),
          options: [
            { value: 'all', label: 'All advisors' },
            { value: 'listed', label: 'In the registry' },
            { value: 'unlisted', label: 'Not in the registry' },
          ],
        }}
      />
      <DataTable
        columns={[{ label: 'Advisor' }, { label: 'Wallet' }, { label: 'Registry' }, { label: 'Actions', srOnly: true, className: 'text-right' }]}
        isEmpty={view.shown.length === 0}
        empty={rows.length === 0 ? 'No advisors yet.' : <ClearFilters onClear={view.clear} />}
        minWidth={680}
      >
        {view.shown.map((r) => {
          const change = openChangeFor(data, r.key);
          return (
            <tr key={r.id} className="border-t border-[var(--border-subtle)] hover:bg-[var(--surface-hover)]">
              <td className="max-w-[300px] px-3 py-3 pl-4 align-middle">
                <b className="block truncate text-[15px]">{r.name}</b>
                <span className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                  {r.email ? <span className="truncate">{r.email}</span> : null}
                  {r.key ? (
                    <>
                      {r.email ? <span aria-hidden="true">·</span> : null}
                      <code className="font-mono-code text-[12px]">{shortKey(r.key)}</code>
                      {!r.profileId ? <CopyButton value={r.key} label="Copy key hash" /> : null}
                    </>
                  ) : null}
                </span>
              </td>
              <td className="px-3 py-3 align-middle text-[14px]">
                {r.profileId ? <WalletStatus data={data} id={r.profileId} /> : <span className="text-[var(--muted)]">Key only</span>}
              </td>
              <td className="px-3 py-3 align-middle text-[14px]">
                {change ? (
                  <StatusText tone="periwinkle">{change.kind === 'add' ? 'Being added' : 'Being removed'}</StatusText>
                ) : r.listed ? (
                  <StatusText tone="lime">In registry</StatusText>
                ) : (
                  <StatusText tone="neutral">Not in registry</StatusText>
                )}
              </td>
              <td className="px-3 py-3 pr-4 text-right align-middle">
                {!r.listed ? (
                  <button
                    type="button"
                    disabled={off || !r.key || Boolean(change) || !data.registry}
                    title={!r.key ? 'The advisor has to link a wallet first' : undefined}
                    onClick={() => void admin.proposeChange('add', r.profileId)}
                    className={buttonClass.primary}
                  >
                    Add to registry
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={off || Boolean(change)}
                    onClick={() => void (r.profileId ? admin.proposeChange('remove', r.profileId) : admin.proposeChange('remove', null, r.key ?? undefined))}
                    className={buttonClass.danger}
                  >
                    Remove from registry
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </DataTable>
      <ListPager view={view} label="Advisor pages" />
    </Section>
  );
}

function Changes({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  // Changes still in progress first, then the finished ones, newest first.
  const changes = useMemo(() => {
    const live = (c: RegistryChangeView) => ['queued', 'signing', 'submitted'].includes(c.state);
    return [...data.changes].sort((a, b) => Number(live(b)) - Number(live(a)) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [data.changes]);
  const view = useListView<RegistryChangeView>(changes, { text: () => '' });
  const name = (id: string | null) => data.people.find((p) => p.id === id)?.name ?? 'Unknown key';
  if (changes.length === 0) return null;

  return (
    <Section id="registry-changes" title="Registry changes" intro="Each change to the registry is a Cardano transaction that the registry admins sign.">
      <DataTable
        columns={[{ label: 'Change' }, { label: 'Status' }, { label: 'Details' }, { label: 'Actions', srOnly: true, className: 'text-right' }]}
        isEmpty={false}
        empty={null}
        minWidth={720}
      >
        {view.shown.map((c) => {
          const signed = c.signers.filter((k) => c.witnesses[k]).length;
          const mine = Boolean(admin.meKey && c.signers.includes(admin.meKey) && !c.witnesses[admin.meKey]);
          const off = !admin.canAct || Boolean(admin.busy);
          return (
            <tr key={c.id} className="border-t border-[var(--border-subtle)] hover:bg-[var(--surface-hover)]">
              <td className="px-3 py-3 pl-4 align-middle">
                <b className="text-[15px]">
                  {c.kind === 'add' ? 'Add' : 'Remove'} {name(c.profileId)}
                </b>
              </td>
              <td className="px-3 py-3 align-middle text-[14px]">
                <StatusText tone={CHANGE_TONES[c.state]}>{CHANGE_LABELS[c.state]}</StatusText>
              </td>
              <td className="max-w-[320px] px-3 py-3 align-middle text-[14px] text-[var(--muted)]">
                {c.state === 'queued'
                  ? 'The relayer builds the transaction on its next pass.'
                  : c.state === 'signing'
                    ? `${signed} of ${c.signers.length} signature${c.signers.length === 1 ? '' : 's'}${c.validUntil ? ` · expires ${new Date(c.validUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
                    : (c.error ?? `Proposed ${timeAgo(c.createdAt).toLowerCase()}`)}
                {c.txHash && /^[0-9a-f]{64}$/.test(c.txHash) ? (
                  <>
                    {' · '}
                    <a href={explorerTx(c.txHash)} target="_blank" rel="noreferrer" className="font-bold text-[var(--lime)] hover:underline">
                      Cardano tx ›
                    </a>
                  </>
                ) : null}
              </td>
              <td className="px-3 py-3 pr-4 text-right align-middle">
                {c.state === 'queued' || c.state === 'signing' ? (
                  <span className="inline-flex flex-wrap justify-end gap-2">
                    {c.state === 'signing' && mine ? (
                      <button type="button" disabled={off} onClick={() => void admin.signChange(c)} className={buttonClass.primary}>
                        {admin.busy === `sign-${c.id}` ? 'Waiting for your wallet…' : 'Sign with wallet'}
                      </button>
                    ) : null}
                    <button type="button" disabled={off} onClick={() => void admin.cancelChange(c.id)} className={buttonClass.quiet}>
                      Cancel
                    </button>
                  </span>
                ) : null}
              </td>
            </tr>
          );
        })}
      </DataTable>
      <ListPager view={view} label="Registry change pages" />
    </Section>
  );
}

// ---- Users ----

type RoleFilter = 'all' | UserRole;

/** Everyone with an account. Kept closed until asked for: it is the longest list and rarely needed. */
function Users({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  const [open, setOpen] = useState(false);
  return (
    <Section
      id="users"
      title="Users"
      aside={
        <button type="button" aria-expanded={open} aria-controls="users-list" onClick={() => setOpen(!open)} className={buttonClass.secondary}>
          {open ? 'Hide users' : `Show users (${data.people.length})`}
        </button>
      }
      intro="Everyone with an account. Clubs and advisors come through requests; here you can move someone between contributor, advisor and auditor."
    >
      <div id="users-list" hidden={!open}>
        {open ? <UserList data={data} admin={admin} /> : null}
      </div>
    </Section>
  );
}

function UserList({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  const view = useListView<PersonView, RoleFilter>(data.people, {
    text: (p) => `${p.name} ${p.email}`,
    filter: (p, f) => f === 'all' || p.role === f,
    initialFilter: 'all',
  });

  return (
    <>
      <ListToolbar
        query={view.query}
        onQuery={view.setQuery}
        placeholder="Search users"
        filter={{
          label: 'Filter by role',
          value: view.filter ?? 'all',
          onChange: (v) => view.setFilter(v as RoleFilter),
          options: [
            { value: 'all', label: 'All roles' },
            ...(['backer', 'officer', 'advisor', 'auditor', 'admin'] as const).map((r) => ({ value: r, label: ROLE_NAMES[r] })),
          ],
        }}
      />
      <DataTable
        columns={[{ label: 'User' }, { label: 'Role' }, { label: 'Actions', srOnly: true, className: 'text-right' }]}
        isEmpty={view.shown.length === 0}
        empty={<ClearFilters onClear={view.clear} />}
        minWidth={560}
      >
        {view.shown.map((p) => (
          <UserRow key={p.id} person={p} admin={admin} />
        ))}
      </DataTable>
      <ListPager view={view} label="User pages" />
    </>
  );
}

const smallField = `${fieldClass} mt-0 min-h-[38px] w-auto max-w-full py-1 text-[14px]`;

function UserRow({ person, admin }: { person: PersonView; admin: AdminConsole }) {
  const [role, setRole] = useState<UserRole>(person.role);
  // A treasurer needs a club, so that role is only offered to someone who already has it.
  const roles: UserRole[] = person.role === 'officer' ? ['backer', 'officer', 'advisor', 'auditor'] : ['backer', 'advisor', 'auditor'];

  return (
    <tr className="border-t border-[var(--border-subtle)] hover:bg-[var(--surface-hover)]">
      <td className="max-w-[300px] px-3 py-3 pl-4 align-middle">
        <b className="block truncate text-[15px]">{person.name}</b>
        <span className="block truncate text-[13px] text-[var(--muted)]">{person.email}</span>
      </td>
      {person.role === 'admin' ? (
        <>
          <td className="px-3 py-3 align-middle text-[14px]">
            <StatusText tone="coral">Proven Admin</StatusText>
          </td>
          <td />
        </>
      ) : (
        <>
          <td className="px-3 py-2 align-middle">
            <label className="sr-only" htmlFor={`role-${person.id}`}>
              Role of {person.name}
            </label>
            <select id={`role-${person.id}`} value={role} onChange={(e) => setRole(e.target.value as UserRole)} className={smallField}>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_NAMES[r]}
                </option>
              ))}
            </select>
          </td>
          <td className="px-3 py-2 pr-4 text-right align-middle">
            <button
              type="button"
              disabled={role === person.role || !admin.canAct || Boolean(admin.busy)}
              onClick={() => void admin.setRole(person.id, role, role === 'advisor' || role === 'officer' ? person.clubId : null)}
              className={buttonClass.secondary}
            >
              Save
            </button>
          </td>
        </>
      )}
    </tr>
  );
}
