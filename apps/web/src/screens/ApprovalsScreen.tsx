import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AdvisorEvidenceQueue } from '@/components/AdvisorEvidenceQueue';
import { AdvisorWalletCard } from '@/components/AdvisorWalletCard';
import { AppShell } from '@/components/AppShell';
import type { Campaign } from '@/data/types';
import { useAdvisorRegistry } from '@/lib/adminData';
import { advisedBy } from '@/lib/advisorQueue';
import { formatRs } from '@/lib/format';
import { cardanoEnabled } from '@/lib/cardano/config';
import { remote, remoteEnabled } from '@/lib/remoteData';
import { useAppState } from '@/state/useAppState';

/** The advisor's tab: new campaigns to approve, then evidence to co-sign. */
export function ApprovalsScreen() {
  const { campaigns, clubs, currentUser } = useAppState();
  const registry = useAdvisorRegistry(currentUser?.id);
  // The escrow refuses a campaign whose advisor is not in the registry, so wait for it.
  const blocked = remoteEnabled && registry.registryKnown && !registry.inRegistry;
  const mine = advisedBy(campaigns, currentUser?.id);
  const pending = mine.filter((c) => c.approval === 'pending');
  const reviewed = mine.filter((c) => c.approval === 'rejected');

  return (
    <AppShell title="Approvals" showBottomNav>
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <h1 className="text-4xl font-extrabold tracking-tight">Approvals</h1>
        <p className="mt-2 max-w-2xl text-[var(--muted)]">
          A campaign goes live only after you approve it. Check the goal, the milestone split and the deadlines.
        </p>
      </header>

      {currentUser ? (
        <div className="mt-6">
          <AdvisorWalletCard profileId={currentUser.id} />
        </div>
      ) : null}

      <section className="mt-6" aria-labelledby="pending-campaigns">
        <h2 id="pending-campaigns" className="text-[20px] font-extrabold tracking-[-0.02em]">
          Campaigns to approve
        </h2>
        {pending.length === 0 ? (
          <p className="proven-surface mt-3.5 rounded-[24px] p-5 text-sm text-[var(--muted)]">
            No campaigns waiting for you.
          </p>
        ) : (
          <ul className="mt-3.5 flex flex-col gap-3">
            {pending.map((c) => (
              <PendingCampaign key={c.id} campaign={c} clubName={clubs[c.clubId]?.name ?? c.clubName} blocked={blocked} />
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8">
        <AdvisorEvidenceQueue />
      </div>

      {reviewed.length > 0 ? (
        <section className="mt-8" aria-labelledby="rejected-campaigns">
          <h2 id="rejected-campaigns" className="text-[20px] font-extrabold tracking-[-0.02em]">
            Not approved
          </h2>
          <ul className="mt-3.5 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {reviewed.map((c) => (
              <li key={c.id} className="py-3 text-sm">
                <Link to={`/campaigns/${c.id}`} className="font-bold hover:underline">
                  {c.title}
                </Link>
                {c.reviewNote ? <p className="mt-0.5 break-words text-[var(--muted)]">“{c.reviewNote}”</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </AppShell>
  );
}

function PendingCampaign({ campaign, clubName, blocked }: { campaign: Campaign; clubName: string; blocked: boolean }) {
  const { reviewCampaign, currentUser } = useAppState();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteId = `reject-note-${campaign.id}`;

  // With Cardano on, approving co-signs the club's escrow transaction and sends it first.
  const onChain = remoteEnabled && cardanoEnabled;
  const draft = campaign.escrowDraft;
  const [openedAt] = useState(() => Date.now());
  const draftValid = Boolean(draft && draft.validUntil > openedAt);
  const waitingForClub = onChain && !campaign.escrowTxHash && !draftValid;

  async function approve() {
    setError(null);
    if (onChain && !campaign.escrowTxHash) {
      if (!draft || !draftValid || !currentUser) return;
      setBusy(true);
      try {
        const { coSignAndSubmit } = await import('@/lib/cardano/campaignEscrow');
        const sent = await coSignAndSubmit(draft);
        await remote.recordEscrow(campaign.id, currentUser.id, sent.txHash, sent.escrowAddress);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not put the campaign on Cardano.');
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    reviewCampaign(campaign.id, true, '');
  }

  return (
    <li className="proven-surface rounded-[24px] p-5">
      <div className="text-[14px] font-semibold text-[var(--muted)]">
        {clubName} · {campaign.category}
      </div>
      <h3 className="mt-1 text-[18px] font-extrabold">
        <Link to={`/campaigns/${campaign.id}`} className="hover:underline">
          {campaign.title}
        </Link>
      </h3>
      <p className="mt-1 break-words text-sm text-[var(--muted)]">{campaign.description}</p>
      <p className="mt-2 text-sm">
        Goal <b>{formatRs(campaign.goalLkr)}</b> · {campaign.closesLabel}
      </p>

      <table className="mt-3 w-full text-left text-sm">
        <caption className="sr-only">Milestones of {campaign.title}</caption>
        <thead className="text-[var(--muted)]">
          <tr>
            <th className="py-1 font-semibold">Milestone</th>
            <th className="py-1 text-right font-semibold">Share</th>
            <th className="py-1 text-right font-semibold">Deadline</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {campaign.milestones.map((m) => (
            <tr key={m.id}>
              <td className="py-1.5 pr-2 break-words">
                {m.number}. {m.title}
              </td>
              <td className="py-1.5 text-right whitespace-nowrap">
                {m.sharePercent}% · {formatRs(m.amountLkr)}
              </td>
              <td className="py-1.5 pl-2 text-right whitespace-nowrap">{m.deadlineLabel ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {rejecting ? (
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (note.trim()) reviewCampaign(campaign.id, false, note);
          }}
        >
          <label htmlFor={noteId} className="text-sm font-semibold text-[var(--muted)]">
            Reason for the club
          </label>
          <textarea
            id={noteId}
            required
            maxLength={500}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)]"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="submit"
              className="min-h-[42px] cursor-pointer rounded-full bg-[var(--coral)] px-4 text-[14px] font-extrabold text-[var(--bg)]"
            >
              Reject campaign
            </button>
            <button
              type="button"
              onClick={() => setRejecting(false)}
              className="min-h-[42px] cursor-pointer rounded-full px-4 text-[14px] font-bold text-[var(--muted)] hover:text-[var(--text)]"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {onChain ? (
            <p className="w-full text-sm text-[var(--muted)]">
              {campaign.escrowTxHash
                ? 'The escrow is on Cardano.'
                : waitingForClub
                  ? draft
                    ? 'The club’s signature on the escrow expired. The treasurer must sign it again.'
                    : 'Waiting for the club treasurer to sign the escrow on the campaign page.'
                  : 'The club signed the escrow. Approving co-signs it in your wallet and puts the campaign on Cardano.'}
            </p>
          ) : null}
          <button
            type="button"
            disabled={blocked || waitingForClub || busy}
            title={blocked ? 'Your wallet must be in the advisor registry first' : undefined}
            onClick={() => void approve()}
            className="min-h-[42px] cursor-pointer rounded-full bg-[var(--lime)] px-4 text-[14px] font-extrabold text-[var(--lime-ink)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? 'Waiting for your wallet…' : 'Approve and publish'}
          </button>
          <button
            type="button"
            onClick={() => setRejecting(true)}
            className="min-h-[42px] cursor-pointer rounded-full bg-[var(--surface-2)] px-4 text-[14px] font-extrabold text-[var(--text)]"
          >
            Reject…
          </button>
          {error ? (
            <p role="alert" className="w-full break-words text-sm font-semibold text-[var(--coral)]">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </li>
  );
}
