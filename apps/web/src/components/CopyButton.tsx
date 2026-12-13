import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon } from './Icons';

interface CopyButtonProps {
  value: string;
  label: string;
  className?: string;
}

export function CopyButton({ value, label, className = '' }: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    timerRef.current = window.setTimeout(() => setStatus('idle'), 2000);
  }

  return (
    <span className={`relative inline-flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={label}
        className="inline-flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-full bg-[var(--surface-2)] px-2.5 text-[12px] font-bold text-[var(--muted)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--text)]"
      >
        {status === 'copied' ? (
          <CheckIcon className="text-[var(--lime)]" />
        ) : (
          <CopyIcon />
        )}
      </button>
      <span
        role="status"
        aria-live="polite"
        className={`text-[12px] font-bold transition-opacity duration-150 ${
          status === 'idle'
            ? 'pointer-events-none w-0 overflow-hidden opacity-0'
            : status === 'copied'
              ? 'text-[var(--lime)] opacity-100'
              : 'text-[var(--coral)] opacity-100'
        }`}
      >
        {status === 'copied' ? 'Copied' : status === 'failed' ? 'Failed' : ''}
      </span>
    </span>
  );
}
