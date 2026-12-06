import type { ReactNode } from 'react';

export function StickyActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="no-print max-lg:pointer-events-none max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 lg:mt-4">
      <div
        aria-hidden="true"
        className="h-[34px] bg-gradient-to-t from-[var(--bg)] to-transparent lg:hidden"
      />
      <div className="max-lg:pointer-events-auto max-lg:bg-[var(--bg)] max-lg:px-5 max-lg:pb-[calc(var(--safe-bottom)+14px)]">
        {children}
      </div>
    </div>
  );
}
