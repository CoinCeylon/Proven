import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { UserRole } from '@/data/types';
import { shortAddress, testAccountsEnabled } from '@/lib/accounts';
import { useAppState } from '@/state/useAppState';
import { LogOutIcon, ShieldCheckIcon, UserIcon, WalletIcon } from './Icons';
import { ThemeSwitch } from './ThemeSwitch';

const ROLE_LABELS: Record<UserRole, string> = {
  backer: 'Contributor',
  officer: 'Club Treasurer',
  advisor: 'Staff Advisor',
  auditor: 'Auditor',
  admin: 'Proven Admin',
};

export function UserMenu() {
  const { currentUser, availableUsers, signInAsPersona, signOut, openSignIn } =
    useAppState();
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
      if (event.key !== 'Escape') return;
      setOpen(false);
      if (containerRef.current?.contains(document.activeElement)) {
        containerRef.current.querySelector('button')?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!currentUser) {
    return (
      <button
        type="button"
        onClick={openSignIn}
        className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full bg-[var(--lime)] px-4 text-[14px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
      >
        <WalletIcon width={16} height={16} />
        <span>Sign in</span>
      </button>
    );
  }

  return (
    <div ref={containerRef} className="proven-account-menu relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${currentUser.name}`}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-2)] pl-1.5 pr-3 text-left transition-colors hover:border-[var(--border-hover)] active:scale-[0.97]"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--lime)] text-[var(--lime-ink)]"
        >
          <WalletIcon width={15} height={15} />
        </span>
        <span className="whitespace-nowrap font-mono text-[13px] font-bold text-[var(--text)]">
          <span className="sm:hidden">
            {currentUser.walletAddress.slice(0, 6)}…{currentUser.walletAddress.slice(-4)}
          </span>
          <span className="hidden sm:inline">{shortAddress(currentUser.walletAddress)}</span>
        </span>
      </button>

      {open ? (
        <div
          id={menuId}
          role="region"
          aria-label="Account and role menu"
          className="proven-account-popover absolute right-0 top-[calc(100%+8px)] z-40 w-72 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-2.5 shadow-[var(--pop-shadow)]"
        >
          <div className="rounded-[16px] bg-[var(--surface)] px-3 py-2.5">
            <div className="text-[14px] font-extrabold text-[var(--text)]">
              {currentUser.name}
            </div>
            <div className="text-[13px] text-[var(--muted)]">
              {currentUser.affiliation}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[12px] font-bold text-[var(--lime)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--lime)]" />
              <span>{currentUser.walletProvider} connected</span>
            </div>
            <div className="mt-1 break-all font-mono text-[12px] text-[var(--muted)]">
              {shortAddress(currentUser.walletAddress)}
            </div>
          </div>

          <div className="mt-2 flex flex-col gap-0.5">
            <Link
              to="/profile"
              onClick={() => setOpen(false)}
              className="flex min-h-[40px] items-center gap-2 rounded-[12px] px-3 text-[14px] font-bold text-[var(--text)] hover:bg-[var(--hover-tint)]"
            >
              <UserIcon width={15} height={15} className="text-[var(--muted)]" />
              <span>Profile</span>
            </Link>
            {currentUser.role === 'officer' ? (
              <Link
                to="/campaigns/new"
                onClick={() => setOpen(false)}
                className="flex min-h-[40px] items-center rounded-[12px] px-3 text-[14px] font-bold text-[var(--lime)] hover:bg-[var(--hover-tint)]"
              >
                + Create campaign
              </Link>
            ) : null}
            {currentUser.role === 'admin' ? (
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className="flex min-h-[40px] items-center rounded-[12px] px-3 text-[14px] font-bold text-[var(--lime)] hover:bg-[var(--hover-tint)]"
              >
                Admin console ›
              </Link>
            ) : null}
            {currentUser.role === 'auditor' ? (
              <Link
                to="/auditor"
                onClick={() => setOpen(false)}
                className="flex min-h-[40px] items-center rounded-[12px] px-3 text-[14px] font-bold text-[var(--periwinkle)] hover:bg-[var(--hover-tint)]"
              >
                Auditor report ›
              </Link>
            ) : null}
          </div>

          {testAccountsEnabled() ? (
          <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
            <div className="px-3 pb-1 text-[13px] font-bold text-[var(--muted)]">
              Test accounts
            </div>
            <div className="grid grid-cols-2 gap-1">
              {availableUsers.map((user) => {
                const active = user.id === currentUser.id;
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => {
                      signInAsPersona(user.id);
                      setOpen(false);
                      navigate('/dashboard');
                    }}
                    className={`min-h-[36px] cursor-pointer rounded-[10px] px-2.5 text-left text-[13px] font-bold transition-colors ${
                      active
                        ? 'bg-[var(--lime-tint)] text-[var(--lime)]'
                        : 'text-[var(--muted)] hover:bg-[var(--hover-tint)] hover:text-[var(--text)]'
                    }`}
                  >
                    {ROLE_LABELS[user.role]}
                  </button>
                );
              })}
            </div>
          </div>
          ) : null}

          <ThemeSwitch className="mt-2 border-t border-[var(--border-subtle)] px-1 pt-2" />

          <div className="mt-2 border-t border-[var(--border-subtle)] pt-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openSignIn();
              }}
              className="flex min-h-[38px] w-full cursor-pointer items-center rounded-[12px] px-3 text-left text-[14px] font-semibold text-[var(--muted)] hover:bg-[var(--hover-tint)] hover:text-[var(--text)]"
            >
              Switch wallet
            </button>
            <button
              type="button"
              onClick={() => {
                signOut();
                setOpen(false);
                navigate('/');
              }}
              className="flex min-h-[38px] w-full cursor-pointer items-center gap-2 rounded-[12px] px-3 text-left text-[14px] font-semibold text-[var(--coral)] hover:bg-[var(--coral-tint)]"
            >
              <LogOutIcon width={15} height={15} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Who is signed in and with which role, at the foot of the sidebar. The address stays in the top bar. */
export function AccountBadge() {
  const { currentUser } = useAppState();
  // On the admin pages it only labels the account: a link out would swap the admin menu for the main one.
  const inAdmin = useLocation().pathname.startsWith('/admin');
  if (!currentUser) return null;
  const admin = currentUser.role === 'admin';
  const label = `Signed in as ${currentUser.name}, ${ROLE_LABELS[currentUser.role]}`;
  const box =
    'proven-account-badge mt-auto flex min-h-[52px] items-center gap-2.5 rounded-[14px] border border-[var(--desktop-line)] bg-[var(--surface)] px-2.5 py-2';
  const content = (
    <>
      <span
        aria-hidden="true"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          admin ? 'bg-[var(--coral)] text-[var(--bg)]' : 'bg-[var(--lime)] text-[var(--lime-ink)]'
        }`}
      >
        {admin ? <ShieldCheckIcon width={16} height={16} /> : <WalletIcon width={16} height={16} />}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-[14px] font-extrabold text-[var(--text)]">{currentUser.name}</span>
        <span className={`truncate text-[12px] font-bold ${admin ? 'text-[var(--coral)]' : 'text-[var(--muted)]'}`}>
          {ROLE_LABELS[currentUser.role]}
        </span>
      </span>
    </>
  );
  return inAdmin ? (
    <div aria-label={label} role="group" className={box}>
      {content}
    </div>
  ) : (
    <Link to="/profile" aria-label={`${label}. Open profile`} className={`${box} transition-colors hover:bg-[var(--surface-2)]`}>
      {content}
    </Link>
  );
}
