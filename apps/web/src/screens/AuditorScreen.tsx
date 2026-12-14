import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import {
  ChevronLeftIcon,
  DownloadIcon,
  SearchIcon,
} from '@/components/Icons';
import { StickyActionBar } from '@/components/StickyActionBar';
import { formatRs } from '@/lib/format';
import { explorerTxUrl } from '@/lib/cardano/escrow';
import { useAppState } from '@/state/useAppState';

export function AuditorScreen() {
  const { audit } = useAppState();
  const [backerQuery, setBackerQuery] = useState('');

  const filteredBackers = useMemo(() => {
    const q = backerQuery.trim().toLowerCase();
    if (!q) return audit.backers;
    return audit.backers.filter((b) => b.label.toLowerCase().includes(q));
  }, [audit.backers, backerQuery]);

  const releasedRatio = Math.round(
    (audit.releasedLkr / Math.max(audit.raisedLkr, 1)) * 100,
  );

  function handleDownloadReport() {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }

  function handleExportCsv() {
    const lines = [
      'Contributor,Amount (LKR)',
      ...audit.backers.map((b) => `"${b.label.replace(/"/g, '""')}",${b.amountLkr}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${audit.campaignId}-audit.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <AppShell
      title="Auditor access"
      hideMobileBrandHeader
      hasMobileActionBar
    >
      <div className="no-print mb-2 flex items-center justify-between md:hidden">
        <Link
          to="/dashboard"
          aria-label="Back to Dashboard"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97]"
        >
          <ChevronLeftIcon />
        </Link>
      </div>

      <div className="audit-ledger">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-4xl font-extrabold tracking-tight">
                Auditor access
              </h1>
              <span className="inline-flex h-7 items-center rounded-[14px] bg-[var(--surface-2)] px-3 text-[14px] font-bold text-[var(--muted)]">
                View only
              </span>
            </div>
            <div className="mt-1 text-[14px] text-[var(--muted)]">
              {audit.officeName}
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="no-print inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 text-[14px] font-bold text-[var(--text)] hover:border-[var(--border-hover)]"
          >
            Export full CSV
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
          <div>
            <p className="text-sm text-[var(--muted)]">
              CSV includes all sample rows. The printed report uses the current filter.
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-[20px] font-extrabold leading-[1.15] tracking-[-0.02em]">
                {audit.campaignTitle}
              </h2>
              <div className="no-print flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-[var(--muted)] focus-within:ring-2 focus-within:ring-[var(--lime)]">
                <SearchIcon width={16} height={16} />
                <label htmlFor="audit-backer-search" className="visually-hidden">
                  Filter contributors
                </label>
                <input
                  id="audit-backer-search"
                  type="search"
                  value={backerQuery}
                  onChange={(e) => setBackerQuery(e.target.value)}
                  placeholder="Filter contributors"
                  className="w-full min-w-0 bg-transparent text-base text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
                />
              </div>
            </div>

            <p role="status" className="mt-3 text-sm text-[var(--muted)]">
              Showing {filteredBackers.length} of {audit.backers.length} ledger rows
            </p>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="backers-table-caption"
              className="proven-surface mt-2 overflow-x-auto rounded-xl border border-[var(--border-subtle)]"
            >
              <table className="w-full border-collapse text-left">
                <caption id="backers-table-caption" className="visually-hidden">
                  Sample contributor amounts for {audit.campaignTitle}
                </caption>
                <thead>
                  <tr className="h-10 bg-[var(--surface-2)] text-[14px] font-bold text-[var(--muted)]">
                    <th scope="col" className="px-[18px] font-bold">
                      Contributor
                    </th>
                    <th scope="col" className="px-[18px] text-right font-bold">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBackers.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="p-4 text-sm text-[var(--muted)]">
                        No ledger rows match this filter.
                        <button type="button" onClick={() => setBackerQuery('')} className="no-print ml-2 min-h-11 font-bold text-[var(--lime)] hover:underline">
                          Clear filter
                        </button>
                      </td>
                    </tr>
                  ) : null}
                  {filteredBackers.map((row) => (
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
                        {row.txHash ? (
                          <a
                            href={explorerTxUrl(row.txHash)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`View ${row.label} payment on Cardanoscan`}
                            className="ml-2 text-[14px] font-bold text-[var(--lime)] hover:underline"
                          >
                            tx
                          </a>
                        ) : null}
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

          <aside className="proven-surface rounded-[28px] p-5 lg:sticky lg:top-24 lg:p-6">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
              Money trail
            </h2>

            <progress
              className="proven-progress mt-3"
              value={releasedRatio}
              max={100}
              aria-label="Share of funds released"
            />

            <dl className="mt-3 overflow-hidden rounded-[22px] bg-[var(--surface-2)]">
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
                <span>Print or save PDF</span>
              </button>
            </StickyActionBar>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
