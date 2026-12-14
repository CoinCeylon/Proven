import { useState } from 'react';
import type { Campaign } from '@/data/types';
import { cardanoEnabled } from '@/lib/cardano/config';
import { remote, remoteEnabled } from '@/lib/remoteData';
import { useAppState } from '@/state/useAppState';

const timeLabel = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Treasurer, while the campaign waits for its advisor: sign the escrow's create transaction from
 * the club wallet. The advisor co-signs it in Approvals, and that puts the campaign on Cardano.
 */
export function EscrowSignCard({ campaign }: { campaign: Campaign }) {
  const { currentUser, role } = useAppState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedUntil, setSignedUntil] = useState<number | null>(null);
  const [openedAt] = useState(() => Date.now());

  const isTreasurer = role === 'officer' && currentUser?.clubId === campaign.clubId;
  if (!remoteEnabled || !cardanoEnabled || !isTreasurer || campaign.approval !== 'pending' || campaign.escrowTxHash) {
    return null;
  }

  const draftUntil = signedUntil ?? campaign.escrowDraft?.validUntil ?? null;
  const signed = draftUntil !== null && draftUntil > openedAt;

  async function sign() {
    if (!currentUser || !campaign.advisorId) return;
    setBusy(true);
    setError(null);
    try {
      const { escrowSetupProblem, signClubEscrow } = await import('@/lib/cardano/campaignEscrow');
      const problem = escrowSetupProblem(campaign);
      if (problem) throw new Error(problem);
      const advisorKey = await remote.advisorKey(campaign.advisorId);
      if (!advisorKey) throw new Error(`${campaign.advisorName} has not linked a wallet yet. Ask them to link it in Approvals.`);
      const draft = await signClubEscrow(campaign, advisorKey);
      await remote.saveEscrowDraft(campaign.id, currentUser.id, draft);
      setSignedUntil(draft.validUntil);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign the escrow.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-[var(--border-subtle)] p-4 text-sm">
      <p className="font-extrabold">Escrow on Cardano</p>
      {signed ? (
        <p className="mt-1 text-[var(--muted)]">
          Signed by the club. {campaign.advisorName} co-signs it when they approve, before {timeLabel(draftUntil!)}.
        </p>
      ) : (
        <p className="mt-1 text-[var(--muted)]">
          {draftUntil
            ? 'The club’s signature expired before the advisor co-signed. Sign again.'
            : 'Sign the escrow from the club wallet. It locks a 3 tADA deposit with the campaign; the advisor co-signs to put it on Preprod.'}
        </p>
      )}
      {!signed || error ? (
        <button
          type="button"
          onClick={() => void sign()}
          disabled={busy}
          className="mt-3 min-h-[42px] cursor-pointer rounded-full bg-[var(--lime)] px-4 text-[14px] font-extrabold text-[var(--lime-ink)] disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? 'Waiting for your wallet…' : 'Sign the escrow in your wallet'}
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 break-words font-semibold text-[var(--coral)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
