import type { ReactNode } from 'react';
import { ChevronLeftIcon, SearchIcon } from '@/components/Icons';
import { Pagination } from '@/components/Pagination';
import type { Tone } from './StatusChip';
import { fieldClass } from './styles';

// The toolbar fields sit in a row with no label above them, so they drop the field's top margin.
const toolbarField = fieldClass.replace('mt-1.5 ', '');

/** A search box with a magnifier and, when there is one, a filter beside it. */
export function ListToolbar({
  query,
  onQuery,
  placeholder,
  filter,
}: {
  query: string;
  onQuery: (value: string) => void;
  placeholder: string;
  filter?: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] };
}) {
  return (
    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
      <div className="relative min-w-0 flex-1">
        <SearchIcon
          width={18}
          height={18}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
        />
        <input
          type="search"
          aria-label={placeholder}
          placeholder={placeholder}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          className={`${toolbarField} pl-10`}
        />
      </div>
      {filter ? (
        <select
          aria-label={filter.label}
          value={filter.value}
          onChange={(e) => filter.onChange(e.target.value)}
          className={`${toolbarField} sm:w-56`}
        >
          {filter.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}

export type Column = { label: string; srOnly?: boolean; className?: string };

/** A table in the same surface as the campaigns list: quiet header, thin row lines, scrolls sideways when narrow. */
export function DataTable({
  columns,
  children,
  empty,
  isEmpty,
  minWidth = 640,
}: {
  columns: Column[];
  children: ReactNode;
  /** Shown in place of the rows when there are none. */
  empty: ReactNode;
  isEmpty: boolean;
  minWidth?: number;
}) {
  return (
    <div className="mt-4 overflow-x-auto rounded-[18px] border border-[var(--border-subtle)]">
      <table className="w-full border-collapse text-left" style={{ minWidth }}>
        <thead>
          <tr className="text-[13px] text-[var(--muted)]">
            {columns.map((c) => (
              <th key={c.label} scope="col" className={`px-3 py-2.5 font-semibold first:pl-4 last:pr-4 ${c.className ?? ''}`}>
                {c.srOnly ? <span className="sr-only">{c.label}</span> : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {isEmpty ? (
            <tr className="border-t border-[var(--border-subtle)]">
              <td colSpan={columns.length} className="px-4 py-8 text-center text-[14px] text-[var(--muted)]">
                {empty}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}

/** The arrow at the start of a row that opens its details. */
export function ExpandToggle({
  open,
  controls,
  label,
  onClick,
}: {
  open: boolean;
  controls: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={`${open ? 'Hide' : 'Show'} ${label}`}
      onClick={onClick}
      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
    >
      <ChevronLeftIcon width={18} height={18} className={`motion-safe:transition-transform ${open ? '-rotate-90' : 'rotate-180'}`} />
    </button>
  );
}

/** The row under a table row, holding its details; hidden until the arrow opens it. */
export function DetailRow({ id, open, columns, children }: { id: string; open: boolean; columns: number; children: ReactNode }) {
  return (
    <tr hidden={!open}>
      <td colSpan={columns} className="px-3 pb-4">
        <div id={id} className="rounded-[18px] bg-[var(--surface-2)] p-4">
          {children}
        </div>
      </td>
    </tr>
  );
}

export function ListPager({ view, label }: { view: { page: number; pageCount: number; setPage: (page: number) => void }; label: string }) {
  return <Pagination page={view.page} pageCount={view.pageCount} onChange={view.setPage} label={label} />;
}

const DOTS: Record<Tone, string> = {
  lime: 'bg-[var(--lime)]',
  amber: 'bg-[var(--amber)]',
  coral: 'bg-[var(--coral)]',
  periwinkle: 'bg-[var(--periwinkle)]',
  neutral: 'bg-[var(--muted)]',
};

/** A status as a coloured dot and words, quieter than a pill in a dense list. */
export function StatusText({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <i aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${DOTS[tone]}`} />
      {children}
    </span>
  );
}
