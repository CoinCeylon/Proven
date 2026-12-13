import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { UserRole } from '@/data/types';
import { useAppState } from '@/state/useAppState';
import { LogOutIcon, UserIcon, WalletIcon } from './Icons';

const ROLE_LABELS: Record<UserRole, string> = {
  backer: 'Backer',
  officer: 'Club Treasurer',
  advisor: 'Staff Advisor',
  auditor: 'Auditor',
  admin: 'Proven Admin',
};

export function UserMenu() {
  const { currentUser, availableUsers, signInAsPersona, signOut } =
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
      <Link
        to="/signin"
        className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[var(--lime)] px-4 text-[13px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
      >
        <WalletIcon width={16} height={16} />
        <span>Sign in</span>
      </Link>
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
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--lime)] text-[11px] font-extrabold text-[var(--lime-ink)]"
        >
          {currentUser.initials}
        </span>
        <span className="hidden sm:block">
          <span className="block text-[13px] font-extrabold leading-tight text-[var(--text)]">
            {currentUser.name.split(' ')[0]}
          </span>
          <span className="block text-[11px] font-semibold leading-tight text-[var(--muted)]">
            {ROLE_LABELS[currentUser.role]}
          </span>
        </span>
        <span className="text-[12px] font-bold text-[var(--text)] sm:hidden">
          {ROLE_LABELS[currentUser.role].split(' ')[0]}
        </span>
      </button>

      {open ? (
        <div
          id={menuId}
          role="region"
          aria-label="Account and role menu"
          className="proven-account-popover absolute right-0 top-[calc(100%+8px)] z-40 w-72 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-2.5 shadow-[0_22px_48px_rgba(0,0,0,0.56)]"
        >
          <div className="rounded-[16px] bg-[var(--surface)] px-3 py-2.5">
            <div className="text-[14px] font-extrabold text-[var(--text)]">
              {currentUser.name}
            </div>
            <div className="text-[12px] text-[var(--muted)]">
              {currentUser.affiliation}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[var(--lime)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--lime)]" />
              <span>{currentUser.walletProvider} connected</span>
            </div>
          </div>

          <div className="mt-2 flex flex-col gap-0.5">
            <Link
              to="/dashboard"
              onClick={() => setOpen(false)}
              className="flex min-h-[40px] items-center justify-between rounded-[12px] px-3 text-[13px] font-bold text-[var(--text)] hover:bg-[rgba(255,255,255,0.06)]"
            >
              <span>My Dashboard</span>
              <span className="text-[11px] text-[var(--muted)]">
                {ROLE_LABELS[currentUser.role]}
              </span>
            </Link>
            <Link
              to="/profile"
              onClick={() => setOpen(false)}
              className="flex min-h-[40px] items-center gap-2 rounded-[12px] px-3 text-[13px] font-bold text-[var(--text)] hover:bg-[rgba(255,255,255,0.06)]"
            >
              <UserIcon width={15} height={15} className="text-[var(--muted)]" />
              <span>Profile &amp; Wallet</span>
            </Link>
            {currentUser.role === 'officer' ? (
              <Link
                to="/campaigns/new"
                onClick={() => setOpen(false)}
                className="flex min-h-[40px] items-center rounded-[12px] px-3 text-[13px] font-bold text-[var(--lime)] hover:bg-[rgba(255,255,255,0.06)]"
              >
                + Create campaign
              </Link>
            ) : null}
            {currentUser.role === 'admin' ? (
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className="flex min-h-[40px] items-center rounded-[12px] px-3 text-[13px] font-bold text-[var(--lime)] hover:bg-[rgba(255,255,255,0.06)]"
              >
                Admin console ›
              </Link>
            ) : null}
            {currentUser.role === 'auditor' ? (
              <Link
                to="/auditor"
                onClick={() => setOpen(false)}
                className="flex min-h-[40px] items-center rounded-[12px] px-3 text-[13px] font-bold text-[var(--periwinkle)] hover:bg-[rgba(255,255,255,0.06)]"
              >
                Auditor report ›
              </Link>
            ) : null}
          </div>

          <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
            <div className="px-3 pb-1 text-[12px] font-bold text-[var(--muted)]">
              Switch account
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
                    className={`min-h-[36px] cursor-pointer rounded-[10px] px-2.5 text-left text-[12px] font-bold transition-colors ${
                      active
                        ? 'bg-[var(--lime-tint)] text-[var(--lime)]'
                        : 'text-[var(--muted)] hover:bg-[rgba(255,255,255,0.05)] hover:text-[var(--text)]'
                    }`}
                  >
                    {ROLE_LABELS[user.role]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-2 border-t border-[var(--border-subtle)] pt-1.5">
            <Link
              to="/signin"
              onClick={() => setOpen(false)}
              className="flex min-h-[38px] items-center rounded-[12px] px-3 text-[13px] font-semibold text-[var(--muted)] hover:bg-[rgba(255,255,255,0.05)] hover:text-[var(--text)]"
            >
              Choose a demo account
            </Link>
            <button
              type="button"
              onClick={() => {
                signOut();
                setOpen(false);
                navigate('/');
              }}
              className="flex min-h-[38px] w-full cursor-pointer items-center gap-2 rounded-[12px] px-3 text-left text-[13px] font-semibold text-[var(--coral)] hover:bg-[var(--coral-tint)]"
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
