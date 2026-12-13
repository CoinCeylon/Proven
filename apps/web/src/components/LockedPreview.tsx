import type { ReactNode } from 'react';
import { ShieldCheckIcon } from './Icons';

/** Blurred empty blocks with one card in the middle. Stands in for a page the visitor may not open yet. */
export function LockedPreview({
  id,
  title,
  text,
  children,
}: {
  id: string;
  title: string;
  text: string;
  /** The button and any message under the text. */
  children: ReactNode;
}) {
  return (
    <div className="relative mt-6 min-h-[26rem]">
      <div aria-hidden="true" className="pointer-events-none flex select-none flex-col gap-4 blur-md">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="proven-surface h-24 rounded-[20px]" />
          ))}
        </div>
        <div className="proven-surface h-40 rounded-[24px]" />
        <div className="proven-surface h-56 rounded-[24px]" />
      </div>
      <div className="absolute inset-0 flex items-start justify-center px-2 pt-10 md:items-center md:pt-0">
        <section
          aria-labelledby={id}
          className="proven-surface w-full max-w-md rounded-[28px] p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
        >
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--lime-tint)] text-[var(--lime)]">
            <ShieldCheckIcon width={22} height={22} />
          </span>
          <h2 id={id} className="mt-3 text-[20px] font-extrabold tracking-[-0.02em]">
            {title}
          </h2>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--muted)]">{text}</p>
          {children}
        </section>
      </div>
    </div>
  );
}
