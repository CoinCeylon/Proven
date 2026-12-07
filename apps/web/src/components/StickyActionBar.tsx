import type { ReactNode } from 'react';

export function StickyActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="no-print max-md:pointer-events-none max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 md:mt-4">
      <div
        aria-hidden="true"
        className="h-[34px] bg-gradient-to-t from-[var(--bg)] to-transparent md:hidden"
      />
      <div className="max-md:pointer-events-auto max-md:bg-[var(--bg)] max-md:px-5 max-md:pb-[calc(var(--safe-bottom)+14px)]">
        {children}
      </div>
    </div>
  );
}
