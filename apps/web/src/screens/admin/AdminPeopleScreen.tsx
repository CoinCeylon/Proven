import { useState } from 'react';
import { AdminPage, SectionTitle } from '@/components/admin/AdminPage';
import { StatusChip, type Tone } from '@/components/admin/StatusChip';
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
  type ChangeState,
  type PersonView,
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
const EDITABLE_ROLES: UserRole[] = ['backer', 'officer', 'advisor', 'auditor'];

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

export function AdminPeopleScreen() {
  const admin = useAdminConsole();
  return (
    <AdminPage
      title="Members and advisors"
      description="Give people their roles, and keep the advisor registry on Cardano in step with the staff who approve campaigns."
      admin={admin}
    >
      {admin.data ? (
        <>
          <OwnWallet data={admin.data} admin={admin} />
          <Advisors data={admin.data} admin={admin} />
          <Changes data={admin.data} admin={admin} />
          <People data={admin.data} admin={admin} />
        </>
      ) : null}
    </AdminPage>
  );
}

function WalletChip({ data, person }: { data: AdminSnapshot; person: PersonView }) {
  const proof = proofOf(data, person.id);
  if (!proof) return <StatusChip tone="neutral">No wallet</StatusChip>;
  if (proof.checkState === 'waiting' || proof.checkState === 'unchecked') return <StatusChip tone="amber">Checking</StatusChip>;
  if (proof.provenKeyHash) return <StatusChip tone="lime">Wallet linked</StatusChip>;
  return <StatusChip tone="coral">Check failed</StatusChip>;
}

function OwnWallet({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  if (!admin.me) return null;
  const proof = proofOf(data, admin.me.id);
  const isRegistryAdmin = Boolean(admin.meKey && data.registry?.admins.includes(admin.meKey));
  const checking = proof?.checkState === 'waiting' || proof?.checkState === 'unchecked';
  return (
    <section className="proven-surface mt-6 rounded-[24px] p-5" aria-labelledby="own-wallet">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="own-wallet" className="text-[18px] font-extrabold">
            Your admin wallet
          </h2>
          <p className="mt-1 max-w-xl text-[14px] text-[var(--muted)]">
            {admin.meKey
              ? isRegistryAdmin
                ? 'Your wallet can sign registry changes.'
                : 'Your wallet is linked but is not one of the registry admins, so it cannot sign changes.'
              : 'Link your wallet to sign registry changes. Its key must be one of the registry admins.'}
          </p>
          {admin.meKey ? (
            <p className="mt-1.5 text-[13px] text-[var(--muted)]">
              Key <code className="font-mono-code text-[12px] text-[var(--text)]">{shortKey(admin.meKey)}</code>
            </p>
          ) : null}
        </div>
        {checking ? (
          <StatusChip tone="amber">Checking</StatusChip>
        ) : isRegistryAdmin ? (
          <StatusChip tone="lime">Registry admin</StatusChip>
        ) : admin.meKey ? (
          <StatusChip tone="amber">Not a registry admin</StatusChip>
        ) : (
          <StatusChip tone="neutral">No wallet</StatusChip>
        )}
      </div>
      {!isRegistryAdmin && !checking ? (
        <button type="button" disabled={Boolean(admin.busy)} onClick={() => void admin.linkOwnWallet()} className={`${buttonClass.primary} mt-4`}>
          {admin.busy === 'link-wallet' ? 'Waiting for your wallet…' : admin.meKey ? 'Link a different wallet' : 'Link Lace wallet'}
        </button>
      ) : null}
    </section>
  );
}

function Advisors({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  const advisors = data.people.filter((p) => p.role === 'advisor');
  const known = new Set(data.proofs.map((p) => p.provenKeyHash).filter(Boolean));
  const unknownKeys = (data.registry?.advisors ?? []).filter((k) => !known.has(k));
  const off = !admin.canAct || Boolean(admin.busy);

  return (
    <section className="mt-8 scroll-mt-24" id="advisors" aria-labelledby="advisors-title">
      <SectionTitle
        id="advisors-title"
        aside={
          data.registry ? (
            <span className="text-[13px] text-[var(--muted)]">
              {data.registry.threshold} of {data.registry.admins.length} admin signature{data.registry.admins.length === 1 ? '' : 's'} per change
            </span>
          ) : null
        }
      >
        Advisors and the registry
      </SectionTitle>
      <p className="mt-1 max-w-2xl text-[14px] text-[var(--muted)]">
        The escrow only creates a campaign whose advisor is in the registry. An advisor links a wallet on their Approvals
        page; then you propose adding the key and the registry admins sign it.
      </p>
      {!data.registry ? (
        <p className="proven-surface mt-3.5 rounded-[24px] p-5 text-sm text-[var(--muted)]">
          The relayer has not read the registry from Cardano yet. Deploy it with <code className="font-mono-code">npm run deploy-registry</code> in
          contracts/cardano and run the relayer with RELAYER_CHAIN=cardano.
        </p>
      ) : null}
      <ul className="mt-3.5 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
        {advisors.map((p) => {
          const key = proofOf(data, p.id)?.provenKeyHash;
          const listed = inRegistry(data, key);
          const change = openChangeFor(data, key);
          return (
            <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-[15px]">{p.name}</b>
                  <WalletChip data={data} person={p} />
                  {change ? (
                    <StatusChip tone="periwinkle">{change.kind === 'add' ? 'Being added' : 'Being removed'}</StatusChip>
                  ) : listed ? (
                    <StatusChip tone="lime">In registry</StatusChip>
                  ) : (
                    <StatusChip tone="neutral">Not in registry</StatusChip>
                  )}
                </div>
                <div className="mt-0.5 text-[13px] text-[var(--muted)]">
                  {p.email}
                  {key ? (
                    <>
                      {' · '}
                      <code className="font-mono-code text-[12px]">{shortKey(key)}</code>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {!listed ? (
                  <button
                    type="button"
                    disabled={off || !key || Boolean(change) || !data.registry}
                    title={!key ? 'The advisor has to link a wallet first' : undefined}
                    onClick={() => void admin.proposeChange('add', p.id)}
                    className={buttonClass.primary}
                  >
                    Add to registry
                  </button>
                ) : (
                  <button type="button" disabled={off || Boolean(change)} onClick={() => void admin.proposeChange('remove', p.id)} className={buttonClass.danger}>
                    Remove from registry
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {unknownKeys.map((key) => (
          <li key={key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-[15px]">Key without a profile</b>
                <StatusChip tone="lime">In registry</StatusChip>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[13px] text-[var(--muted)]">
                <code className="font-mono-code text-[12px]">{shortKey(key)}</code>
                <CopyButton value={key} label="Copy key hash" />
              </div>
            </div>
            <button
              type="button"
              disabled={off || Boolean(openChangeFor(data, key))}
              onClick={() => void admin.proposeChange('remove', null, key)}
              className={buttonClass.danger}
            >
              Remove from registry
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Changes({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  const open = data.changes.filter((c) => ['queued', 'signing', 'submitted'].includes(c.state));
  const recent = data.changes.filter((c) => !open.includes(c)).slice(0, 8);
  const name = (id: string | null) => data.people.find((p) => p.id === id)?.name ?? 'Unknown key';
  if (open.length === 0 && recent.length === 0) return null;

  return (
    <section className="mt-8 scroll-mt-24" id="registry-changes" aria-labelledby="changes-title">
      <SectionTitle id="changes-title">Registry changes</SectionTitle>
      <ul className="mt-3.5 flex flex-col gap-2.5">
        {[...open, ...recent].map((c) => {
          const signed = c.signers.filter((k) => c.witnesses[k]).length;
          const mine = Boolean(admin.meKey && c.signers.includes(admin.meKey) && !c.witnesses[admin.meKey]);
          return (
            <li key={c.id} className="proven-surface flex flex-col gap-2 rounded-[20px] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-[15px]">
                    {c.kind === 'add' ? 'Add' : 'Remove'} {name(c.profileId)}
                  </b>
                  <StatusChip tone={CHANGE_TONES[c.state]}>{CHANGE_LABELS[c.state]}</StatusChip>
                </div>
                <div className="mt-0.5 break-words text-[13px] text-[var(--muted)]">
                  {c.state === 'queued'
                    ? 'The relayer builds the transaction on its next pass.'
                    : c.state === 'signing'
                      ? `${signed} of ${c.signers.length} signature${c.signers.length === 1 ? '' : 's'}${c.validUntil ? ` · expires ${new Date(c.validUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
                      : c.error ?? `Proposed ${timeAgo(c.createdAt).toLowerCase()}`}
                  {c.txHash && /^[0-9a-f]{64}$/.test(c.txHash) ? (
                    <>
                      {' · '}
                      <a href={explorerTx(c.txHash)} target="_blank" rel="noreferrer" className="font-bold text-[var(--lime)] hover:underline">
                        Cardano tx ›
                      </a>
                    </>
                  ) : null}
                </div>
              </div>
              {c.state === 'queued' || c.state === 'signing' ? (
                <div className="flex flex-wrap gap-2">
                  {c.state === 'signing' && mine ? (
                    <button type="button" disabled={!admin.canAct || Boolean(admin.busy)} onClick={() => void admin.signChange(c)} className={buttonClass.primary}>
                      {admin.busy === `sign-${c.id}` ? 'Waiting for your wallet…' : 'Sign with wallet'}
                    </button>
                  ) : null}
                  <button type="button" disabled={!admin.canAct || Boolean(admin.busy)} onClick={() => void admin.cancelChange(c.id)} className={buttonClass.quiet}>
                    Cancel
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function People({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  return (
    <section className="mt-8" aria-labelledby="people-title">
      <SectionTitle id="people-title">People</SectionTitle>
      <ul className="mt-3.5 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
        {data.people.map((p) => (
          <PersonRow key={p.id} person={p} data={data} admin={admin} />
        ))}
      </ul>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <AddPerson data={data} admin={admin} />
        <AddClub admin={admin} />
      </div>
    </section>
  );
}

function PersonRow({ person, data, admin }: { person: PersonView; data: AdminSnapshot; admin: AdminConsole }) {
  const [role, setRole] = useState<UserRole>(person.role);
  const [club, setClub] = useState(person.clubId ?? '');
  const changed = role !== person.role || (club || null) !== person.clubId;
  const needsClub = role === 'officer' || role === 'advisor';

  return (
    <li className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <b className="text-[15px]">{person.name}</b>
        <div className="truncate text-[13px] text-[var(--muted)]">{person.email}</div>
      </div>
      {person.role === 'admin' ? (
        <StatusChip tone="coral">Proven Admin</StatusChip>
      ) : (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void admin.setRole(person.id, role, needsClub ? club || null : null);
          }}
        >
          <label className="sr-only" htmlFor={`role-${person.id}`}>
            Role of {person.name}
          </label>
          <select
            id={`role-${person.id}`}
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className={`${fieldClass} mt-0 min-h-[38px] w-auto py-1 text-[14px]`}
          >
            {EDITABLE_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_NAMES[r]}
              </option>
            ))}
          </select>
          {needsClub ? (
            <>
              <label className="sr-only" htmlFor={`club-${person.id}`}>
                Club of {person.name}
              </label>
              <select
                id={`club-${person.id}`}
                value={club}
                onChange={(e) => setClub(e.target.value)}
                className={`${fieldClass} mt-0 min-h-[38px] w-auto py-1 text-[14px]`}
              >
                <option value="">No club</option>
                {data.clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </>
          ) : null}
          <button type="submit" disabled={!changed || !admin.canAct || Boolean(admin.busy)} className={buttonClass.secondary}>
            Save
          </button>
        </form>
      )}
    </li>
  );
}

function AddPerson({ data, admin }: { data: AdminSnapshot; admin: AdminConsole }) {
  const [form, setForm] = useState({ name: '', email: '', role: 'advisor' as UserRole, clubId: '', affiliation: '' });
  const set = (field: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value });

  return (
    <form
      className="proven-surface rounded-[24px] p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void admin.addPerson({ ...form, clubId: form.clubId || null });
      }}
    >
      <h3 className="text-[18px] font-extrabold">Add a person</h3>
      <p className="mt-1 text-[14px] text-[var(--muted)]">They appear in the account picker with this role.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Name
          <input required minLength={2} maxLength={80} value={form.name} onChange={set('name')} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Email
          <input type="email" required value={form.email} onChange={set('email')} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Role
          <select value={form.role} onChange={set('role')} className={fieldClass}>
            {EDITABLE_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_NAMES[r]}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Club
          <select value={form.clubId} onChange={set('clubId')} className={fieldClass} required={form.role === 'officer'}>
            <option value="">No club</option>
            {data.clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Affiliation
          <input maxLength={120} placeholder="Senior Lecturer · Faculty of Engineering" value={form.affiliation} onChange={set('affiliation')} className={fieldClass} />
        </label>
      </div>
      <button type="submit" disabled={!admin.canAct || Boolean(admin.busy)} className={`${buttonClass.primary} mt-4`}>
        Add person
      </button>
    </form>
  );
}

function AddClub({ admin }: { admin: AdminConsole }) {
  const [form, setForm] = useState({ id: '', name: '', facultyLine: '', committeeTerm: '' });
  const set = (field: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value });

  return (
    <form
      className="proven-surface rounded-[24px] p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void admin.addClub(form);
      }}
    >
      <h3 className="text-[18px] font-extrabold">Add a club</h3>
      <p className="mt-1 text-[14px] text-[var(--muted)]">Officers of the club can then create campaigns for it.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Name
          <input required minLength={2} maxLength={80} value={form.name} onChange={set('name')} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Short id
          <input required pattern="[a-z0-9-]{2,40}" placeholder="robotics" value={form.id} onChange={set('id')} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Faculty line
          <input maxLength={120} placeholder="Robotics Club · Faculty of Engineering" value={form.facultyLine} onChange={set('facultyLine')} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Committee term
          <input maxLength={60} placeholder="2026/27 Committee" value={form.committeeTerm} onChange={set('committeeTerm')} className={fieldClass} />
        </label>
      </div>
      <button type="submit" disabled={!admin.canAct || Boolean(admin.busy)} className={`${buttonClass.primary} mt-4`}>
        Add club
      </button>
    </form>
  );
}
