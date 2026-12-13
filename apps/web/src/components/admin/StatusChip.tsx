import type { ReactNode } from 'react';

export type Tone = 'lime' | 'amber' | 'coral' | 'periwinkle' | 'neutral';

const TONES: Record<Tone, string> = {
  lime: 'bg-[var(--lime-tint)] text-[var(--lime)]',
  amber: 'bg-[var(--amber-tint)] text-[var(--amber)]',
  coral: 'bg-[var(--coral-tint)] text-[var(--coral)]',
  periwinkle: 'bg-[var(--periwinkle-tint)] text-[var(--periwinkle)]',
  neutral: 'bg-[var(--surface-3)] text-[var(--text)]',
};

/** A small status pill, like the role badges on the account picker. */
export function StatusChip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex flex-none items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-bold ${TONES[tone]}`}>
      {children}
    </span>
  );
}
