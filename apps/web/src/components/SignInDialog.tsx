import { useEffect, useRef, useState } from 'react';
import { testAccountsEnabled } from '@/lib/accounts';
import { useAppState } from '@/state/useAppState';
import { CloseIcon, WalletIcon } from './Icons';

/** The wallet picker. Every sign-in button opens this; there is no sign-in page. */
export function SignInDialog() {
  const { signInOpen, closeSignIn, signInWithWallet, signInAsPersona, availableUsers } = useAppState();
  const [connecting, setConnecting] = useState<'Lace' | 'Eternl' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(null);

  useEffect(() => {
    if (!signInOpen) return;
    returnFocus.current = document.activeElement;
    panelRef.current?.querySelector<HTMLElement>('button')?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') closeSignIn();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (returnFocus.current instanceof HTMLElement) returnFocus.current.focus();
    };
  }, [signInOpen, closeSignIn]);

  if (!signInOpen) return null;

  async function connect(provider: 'Lace' | 'Eternl') {
    setError(null);
    setConnecting(provider);
    try {
      await signInWithWallet(provider);
      closeSignIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect the wallet.');
    } finally {
      setConnecting(null);
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) closeSignIn();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sign-in-title"
        className="proven-surface w-full max-w-sm rounded-[24px] border border-[var(--border-subtle)] p-6 shadow-[0_22px_48px_rgba(0,0,0,0.56)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="sign-in-title" className="text-[24px] font-extrabold tracking-tight">
              Sign in
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Your wallet is your account. Connect it on the Cardano Preprod test network, then confirm with a signature. No transaction is sent and it costs nothing.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={closeSignIn}
            className="flex h-10 w-10 flex-none cursor-pointer items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface-3)]"
          >
            <CloseIcon width={18} height={18} />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {(['Lace', 'Eternl'] as const).map((provider) => (
            <button
              key={provider}
              type="button"
              disabled={connecting !== null}
              onClick={() => void connect(provider)}
              className={`flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-2xl px-4 text-left text-[15px] font-extrabold transition-colors disabled:cursor-wait disabled:opacity-60 ${
                provider === 'Lace'
                  ? 'bg-[var(--lime)] text-[var(--lime-ink)]'
                  : 'bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface-3)]'
              }`}
            >
              <WalletIcon width={20} height={20} />
              {connecting === provider ? 'Confirm in your wallet…' : `Connect ${provider}`}
            </button>
          ))}
        </div>

        {error ? (
          <p role="alert" className="mt-3 text-[14px] font-semibold text-[var(--coral)]">
            {error}
          </p>
        ) : null}

        {testAccountsEnabled() ? (
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <div className="text-[12px] font-bold text-[var(--muted)]">Test accounts</div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {availableUsers.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => {
                    signInAsPersona(user.id);
                    closeSignIn();
                  }}
                  className="min-h-[36px] cursor-pointer rounded-[10px] bg-[var(--surface-2)] px-2.5 text-left text-[12px] font-bold text-[var(--text)] hover:bg-[var(--surface-3)]"
                >
                  {user.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
