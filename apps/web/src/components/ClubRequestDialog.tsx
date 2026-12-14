import { useEffect, useRef, useState, type FormEvent } from 'react';
import { requestClub } from '@/lib/adminData';
import { useAppState } from '@/state/useAppState';
import { CloseIcon } from './Icons';

const fieldClass =
  'mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)] placeholder:text-[var(--muted)]';

/** Asks for the details an admin needs to decide on a new club. */
export function ClubRequestDialog({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const { currentUser } = useAppState();
  const [name, setName] = useState('');
  const [facultyLine, setFacultyLine] = useState('');
  const [committeeTerm, setCommitteeTerm] = useState('');
  const [email, setEmail] = useState(currentUser?.email.endsWith('@wallet') ? '' : (currentUser?.email ?? ''));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>('input')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!currentUser) return;
    setError(null);
    setSending(true);
    try {
      await requestClub(
        { id: currentUser.id, name: currentUser.name, walletAddress: currentUser.walletAddress },
        { name, facultyLine, committeeTerm, email },
      );
      onSent();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the request.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={panelRef}
        onSubmit={(e) => void submit(e)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="club-request-title"
        className="proven-surface w-full max-w-md rounded-[24px] border border-[var(--border-subtle)] p-6 shadow-[0_22px_48px_rgba(0,0,0,0.56)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="club-request-title" className="text-[24px] font-extrabold tracking-tight">
              Request a new club
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              An admin checks these details. Once approved, the club is added and you become its treasurer.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-10 w-10 flex-none cursor-pointer items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface-3)]"
          >
            <CloseIcon width={18} height={18} />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3">
          <label className="text-sm font-semibold text-[var(--muted)]">
            Club name
            <input required minLength={2} maxLength={80} placeholder="Robotics Club" value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
          </label>
          <label className="text-sm font-semibold text-[var(--muted)]">
            Faculty
            <input
              maxLength={120}
              placeholder="Faculty of Engineering"
              value={facultyLine}
              onChange={(e) => setFacultyLine(e.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="text-sm font-semibold text-[var(--muted)]">
            Committee term
            <input maxLength={60} placeholder="2026/27 Committee" value={committeeTerm} onChange={(e) => setCommitteeTerm(e.target.value)} className={fieldClass} />
          </label>
          <label className="text-sm font-semibold text-[var(--muted)]">
            Your email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
          </label>
        </div>

        {error ? (
          <p role="alert" className="mt-3 text-[14px] font-semibold text-[var(--coral)]">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={sending}
          className="mt-5 inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] text-[15px] font-extrabold text-[var(--lime-ink)] disabled:cursor-wait disabled:opacity-60"
        >
          {sending ? 'Sending…' : 'Send request'}
        </button>
      </form>
    </div>
  );
}
