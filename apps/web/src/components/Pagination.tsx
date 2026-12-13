/** Previous / next with the current page. Renders nothing when everything fits on one page. */
export function Pagination({
  page,
  pageCount,
  onChange,
  label,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  label: string;
}) {
  if (pageCount <= 1) return null;
  const button =
    'inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[var(--surface-2)] px-4 text-[13px] font-bold text-[var(--text)] hover:bg-[var(--surface-3)] disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <nav aria-label={label} className="mt-4 flex items-center justify-between gap-3">
      <button type="button" className={button} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </button>
      <span role="status" className="text-[13px] font-semibold text-[var(--muted)]">
        Page {page} of {pageCount}
      </span>
      <button type="button" className={button} disabled={page >= pageCount} onClick={() => onChange(page + 1)}>
        Next
      </button>
    </nav>
  );
}
