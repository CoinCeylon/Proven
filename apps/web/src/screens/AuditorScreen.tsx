import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { ChevronLeftIcon, DownloadIcon } from '@/components/Icons';
import { StickyActionBar } from '@/components/StickyActionBar';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

export function AuditorScreen() {
  const { audit } = useAppState();
  const [downloaded, setDownloaded] = useState(false);

  const releasedRatio = Math.round(
    (audit.releasedLkr / Math.max(audit.raisedLkr, 1)) * 100,
  );
  const lockedRatio = Math.max(0, 100 - releasedRatio);

  function handleDownloadReport() {
    setDownloaded(true);
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }

  return (
    <AppShell
      title="Auditor access"
      hideMobileBrandHeader
      hasMobileActionBar
    >
      <div className="no-print mb-2 flex items-center justify-between md:hidden">
        <Link
          to="/"
          aria-label="Back to Discover"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97]"
        >
          <ChevronLeftIcon />
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[28px] font-extrabold tracking-[-0.035em] lg:text-[36px]">
              Auditor access
            </h1>
            <span className="inline-flex h-7 items-center rounded-[14px] bg-[var(--surface-2)] px-3 text-[13px] font-bold text-[var(--muted)]">
              View only
            </span>
          </div>
          <div className="mt-1 text-[14px] text-[var(--muted)]">
            {audit.officeName}
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-6 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
        <div>
          <CalloutCard variant="midnight" icon="shield">
            Only you can see these details. Backer records are encrypted to your
            key.
          </CalloutCard>

          <h2 className="mt-[18px] text-[20px] font-extrabold leading-[1.15] tracking-[-0.02em]">
            {audit.campaignTitle}
          </h2>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="backers-table-caption"
            className="mt-3 overflow-x-auto rounded-[24px] bg-[var(--surface)]"
          >
            <table className="w-full border-collapse text-left">
              <caption id="backers-table-caption" className="visually-hidden">
                Encrypted backer amounts for {audit.campaignTitle}
              </caption>
              <thead>
                <tr className="h-10 bg-[var(--surface-2)] text-[13px] font-bold text-[var(--muted)]">
                  <th scope="col" className="px-[18px] font-bold">
                    Backer
                  </th>
                  <th scope="col" className="px-[18px] text-right font-bold">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {audit.backers.map((row) => (
                  <tr
                    key={row.id}
                    className="h-[46px] border-t border-[var(--border-subtle)] text-[15px]"
                  >
                    <th
                      scope="row"
                      className={`px-[18px] font-normal ${
                        row.isAddress
                          ? 'font-mono-code text-[14px]'
                          : row.label.startsWith('+')
                            ? 'text-[var(--muted)]'
                            : ''
                      }`}
                    >
                      {row.label}
                    </th>
                    <td className="px-[18px] text-right font-extrabold">
                      {formatRs(row.amountLkr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:rounded-[28px] lg:bg-[var(--surface)] lg:p-6">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
            Money trail
          </h2>

          <div
            role="img"
            aria-label={`Of ${formatRs(audit.raisedLkr)} raised, ${formatRs(audit.releasedLkr)} released and ${formatRs(audit.lockedLkr)} still locked`}
            className="mt-3 flex h-[10px] gap-1"
          >
            <i
              style={{ flexGrow: Math.max(releasedRatio, 1) }}
              className="block rounded-[5px] bg-[var(--lime)]"
            />
            <i
              style={{ flexGrow: Math.max(lockedRatio, 1) }}
              className="block rounded-[5px] bg-[var(--surface-3)]"
            />
          </div>

          <dl className="mt-3 overflow-hidden rounded-[24px] bg-[var(--surface)] lg:bg-[var(--surface-2)]">
            <div className="flex h-[44px] items-center justify-between px-[18px] text-[15px]">
              <dt className="text-[var(--muted)]">Raised</dt>
              <dd className="m-0 font-extrabold">{formatRs(audit.raisedLkr)}</dd>
            </div>
            <div className="flex h-[44px] items-center justify-between border-t border-[var(--border-subtle)] px-[18px] text-[15px]">
              <dt className="flex items-center gap-2 text-[var(--muted)]">
                <i
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-[var(--lime)]"
                />
                <span>Released</span>
              </dt>
              <dd className="m-0 font-extrabold">
                {formatRs(audit.releasedLkr)}
              </dd>
            </div>
            <div className="flex h-[44px] items-center justify-between border-t border-[var(--border-subtle)] px-[18px] text-[15px]">
              <dt className="flex items-center gap-2 text-[var(--muted)]">
                <i
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-[var(--surface-3)] shadow-[inset_0_0_0_1px_var(--border-muted)]"
                />
                <span>Still locked</span>
              </dt>
              <dd className="m-0 font-extrabold">{formatRs(audit.lockedLkr)}</dd>
            </div>
          </dl>

          <StickyActionBar>
            <button
              type="button"
              onClick={handleDownloadReport}
              className="flex h-[58px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
            >
              <DownloadIcon />
              <span>
                {downloaded
                  ? 'Audit report ready (PDF / Print)'
                  : 'Download audit report (PDF)'}
              </span>
            </button>
          </StickyActionBar>
        </aside>
      </div>
    </AppShell>
  );
}
