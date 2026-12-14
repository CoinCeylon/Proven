import { useState } from 'react';
import { Link } from 'react-router-dom';
import { linkWallet, useAdvisorRegistry } from '@/lib/adminData';
import { shortKey } from '@/lib/cip30';
import { StatusChip } from './admin/StatusChip';
import { buttonClass } from './admin/styles';
import { ShieldCheckIcon } from './Icons';

/**
 * The advisor's wallet and the on-chain advisor registry. A campaign is created on Cardano with
 * the advisor's key, and the escrow only accepts advisors in the registry.
 */
export function AdvisorWalletCard({ profileId }: { profileId: string }) {
  const status = useAdvisorRegistry(profileId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { proof } = status;

  async function link() {
    setBusy(true);
    setError(null);
    try {
      await linkWallet(profileId);
      status.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const checking = proof && (proof.checkState === 'waiting' || proof.checkState === 'unchecked');
  const failed = proof?.checkState === 'invalid';
  const key = proof?.provenKeyHash;

  let chip = <StatusChip tone="neutral">No wallet linked</StatusChip>;
  let text = 'Link your Lace wallet once. A Proven admin then adds its key to the advisor registry on Cardano, so campaigns you approve can go live.';
  if (key && status.inRegistry) {
    chip = <StatusChip tone="lime">In the advisor registry</StatusChip>;
    text = 'Campaigns you approve can be created on Cardano with your key.';
  } else if (key && status.pending) {
    chip = <StatusChip tone="periwinkle">Being added</StatusChip>;
    text = 'An admin proposed adding your key. It is in the registry once the Cardano transaction goes through.';
  } else if (key) {
    chip = <StatusChip tone="amber">Waiting for an admin</StatusChip>;
    text = status.registryKnown
      ? 'Your wallet is linked. A Proven admin still has to add it to the advisor registry.'
      : 'Your wallet is linked. The relayer has not read the advisor registry yet.';
  }
  if (checking) {
    chip = <StatusChip tone="amber">Checking signature</StatusChip>;
    text = 'The relayer checks your signed message on its next pass, usually within a minute.';
  } else if (failed && !key) {
    chip = <StatusChip tone="coral">Check failed</StatusChip>;
    text = proof?.note ?? 'The signature did not match the wallet. Try again with the same wallet.';
  }

  return (
    <section className="proven-surface rounded-[24px] p-5" aria-labelledby="advisor-wallet">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex-none text-[var(--periwinkle)]">
            <ShieldCheckIcon width={22} height={22} />
          </span>
          <div>
            <h2 id="advisor-wallet" className="text-[18px] font-extrabold">
              Your advisor wallet
            </h2>
            <p className="mt-1 max-w-xl text-[14px] text-[var(--muted)]">{status.loading ? 'Checking the advisor registry…' : text}</p>
            {key ? (
              <p className="mt-1.5 text-[14px] text-[var(--muted)]">
                Key <code className="font-mono-code text-[13px] text-[var(--text)]">{shortKey(key)}</code> ·{' '}
                <Link to="/advisors" className="font-bold text-[var(--periwinkle)] hover:underline">
                  Advisor registry ›
                </Link>
              </p>
            ) : null}
          </div>
        </div>
        {status.loading ? null : chip}
      </div>
      {!status.inRegistry && !checking ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void link()} disabled={busy} className={key ? buttonClass.secondary : buttonClass.primary}>
            {busy ? 'Waiting for your wallet…' : key ? 'Link a different wallet' : 'Link Lace wallet'}
          </button>
          {error ? (
            <span role="alert" className="text-[14px] font-semibold text-[var(--coral)]">
              {error}
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
