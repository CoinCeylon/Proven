import { useMemo, useState } from 'react';

export const PAGE_SIZE = 10;

/**
 * Search text, one optional filter and a page of ten for a list. Changing the search or the filter
 * goes back to the first page.
 */
export function useListView<T, F extends string = string>(
  items: T[],
  options: { text: (item: T) => string; filter?: (item: T, value: F) => boolean; initialFilter?: F },
) {
  const [query, setQueryState] = useState('');
  const [filter, setFilterState] = useState<F | undefined>(options.initialFilter);
  const [page, setPage] = useState(1);
  const { text, filter: matchFilter } = options;

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== undefined && matchFilter && !matchFilter(item, filter)) return false;
      return !words || text(item).toLowerCase().includes(words);
    });
  }, [items, query, filter, text, matchFilter]);

  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  return {
    query,
    setQuery: (value: string) => {
      setQueryState(value);
      setPage(1);
    },
    filter,
    setFilter: (value: F) => {
      setFilterState(value);
      setPage(1);
    },
    clear: () => {
      setQueryState('');
      setFilterState(options.initialFilter);
      setPage(1);
    },
    filtered: query.trim() !== '' || filter !== options.initialFilter,
    page: current,
    pageCount,
    setPage,
    total: matches.length,
    shown: matches.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
  };
}

/** Tracks which rows are open. */
export function useOpenRows() {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  return {
    has: (id: string) => open.has(id),
    toggle: (id: string) =>
      setOpen((previous) => {
        const next = new Set(previous);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
  };
}
