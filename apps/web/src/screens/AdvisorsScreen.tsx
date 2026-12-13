import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { CopyButton } from '@/components/CopyButton';
import { explorerTx, usePublicRegistry } from '@/lib/adminData';
import { shortKey } from '@/lib/cip30';
import { timeAgo } from '@/lib/remoteData';

/** Public: who may co-sign a new campaign, as the advisor registry on Cardano says. */
export function AdvisorsScreen() {
  const { data, error } = usePublicRegistry();
  const registry = data?.registry ?? null;
  const nameOf = (key: string) => {
    const profileId = data?.proofs.find((p) => p.provenKeyHash === key)?.profileId;
    return data?.people.find((p) => p.id === profileId)?.name;
  };
  const txHash = registry?.utxoRef.split('#')[0];

  return (
    <AppShell title="Advisor registry" showBottomNav>
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <h1 className="text-4xl font-extrabold tracking-tight">Advisor registry</h1>
        <p className="mt-2 max-w-2xl text-[var(--muted)]">
          A campaign can only be created on Cardano with a staff advisor from this list. Only Proven admins can change it,
          together with their wallets, and every change is a public Cardano transaction.
        </p>
      </header>

      {error ? (
        <p role="alert" className="proven-surface mt-6 rounded-[24px] p-5 text-sm text-[var(--coral)]">
          Could not load the registry: {error}
        </p>
      ) : null}

      {data && !registry ? (
        <p className="proven-surface mt-6 rounded-[24px] p-5 text-sm text-[var(--muted)]">
          The registry has not been read from Cardano yet.
        </p>
      ) : null}

      {registry ? (
        <>
          <section className="mt-6" aria-labelledby="registered">
            <h2 id="registered" className="text-[20px] font-extrabold tracking-[-0.02em]">
              Registered advisors
            </h2>
            <ul className="mt-3.5 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {registry.advisors.map((key) => (
                <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <b className="text-[15px]">{nameOf(key) ?? 'Staff advisor'}</b>
                  <span className="flex items-center gap-2 text-[14px] text-[var(--muted)]">
                    <code className="font-mono-code text-[13px]">{shortKey(key)}</code>
                    <CopyButton value={key} label="Copy advisor key hash" />
                  </span>
                </li>
              ))}
              {registry.advisors.length === 0 ? <li className="py-3 text-sm text-[var(--muted)]">No advisors yet.</li> : null}
            </ul>
          </section>

          <CalloutCard variant="cardano" title="Checked by the escrow" className="mt-6">
            Changes need {registry.threshold} of {registry.admins.length} admin signature{registry.admins.length === 1 ? '' : 's'}. Read{' '}
            {timeAgo(registry.syncedAt).toLowerCase()}
            {txHash && /^[0-9a-f]{64}$/.test(txHash) ? (
              <>
                {' from '}
                <a href={explorerTx(txHash)} target="_blank" rel="noreferrer" className="font-bold text-[var(--lime)] hover:underline">
                  the registry transaction
                </a>
              </>
            ) : null}
            .
          </CalloutCard>
        </>
      ) : null}
    </AppShell>
  );
}
