import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DemoRole } from '@/data/types';
import { useAppState } from '@/state/useAppState';

const ROLE_LINKS: { role: DemoRole; label: string; hint: string; path: string }[] = [
  {
    role: 'backer',
    label: 'Backer',
    hint: 'Discover & vote',
    path: '/',
  },
  {
    role: 'officer',
    label: 'Club officer',
    hint: 'Submit milestone',
    path: '/campaigns/compsoc-hackathon-2027/milestones/m1/submit',
  },
  {
    role: 'auditor',
    label: 'Auditor',
    hint: 'Student Affairs view',
    path: '/auditor',
  },
];

export function RoleSwitcher() {
  const { role, setRole } = useAppState();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const currentLabel =
    ROLE_LINKS.find((item) => item.role === role)?.label ?? 'Backer';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3 text-[13px] font-bold text-[var(--muted)] transition-transform hover:text-[var(--text)] active:scale-[0.97]"
      >
        <span className="h-2 w-2 rounded-full bg-[var(--periwinkle)]" aria-hidden="true" />
        <span>{currentLabel}</span>
      </button>

      {open ? (
        <div
          id={menuId}
          role="region"
          aria-label="Switch demo role"
          className="absolute right-0 top-[calc(100%+8px)] z-30 w-56 rounded-[22px] bg-[var(--surface-2)] p-2 shadow-[0_18px_40px_rgba(0,0,0,0.48),inset_0_0_0_1px_var(--border-subtle)]"
        >
          <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Demo view
          </div>
          <div className="mt-1 flex flex-col gap-1">
            {ROLE_LINKS.map((item) => {
              const selected = item.role === role;
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => {
                    setRole(item.role);
                    setOpen(false);
                    navigate(item.path);
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-[14px] px-3 py-2 text-left transition-colors ${
                    selected
                      ? 'bg-[rgba(255,255,255,0.08)] text-[var(--text)]'
                      : 'text-[var(--muted)] hover:bg-[rgba(255,255,255,0.04)] hover:text-[var(--text)]'
                  }`}
                >
                  <span>
                    <span className="block text-[14px] font-bold text-[var(--text)]">
                      {item.label}
                    </span>
                    <span className="block text-[12px] text-[var(--muted)]">
                      {item.hint}
                    </span>
                  </span>
                  {selected ? (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full bg-[var(--lime)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
