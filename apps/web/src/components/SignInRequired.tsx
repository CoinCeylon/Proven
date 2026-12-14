import type { ReactNode } from 'react';
import type { UserRole } from '@/data/types';
import { useAppState } from '@/state/useAppState';
import { AppShell } from './AppShell';
import { LockedPreview } from './LockedPreview';

/**
 * Shows the page only to a signed-in wallet (with one of the roles, when given).
 * Everyone else sees the page title over a blurred preview and a sign-in button.
 */
export function SignInRequired({
  title,
  description,
  roles,
  children,
}: {
  title: string;
  description: string;
  roles?: UserRole[];
  children: ReactNode;
}) {
  const { currentUser, openSignIn } = useAppState();
  if (currentUser && (!roles || roles.includes(currentUser.role))) return children;

  const wrongRole = Boolean(currentUser);
  return (
    <AppShell title={title} showBottomNav>
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <h1 className="text-4xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-2 text-[var(--muted)]">{description}</p>
      </header>
      <LockedPreview
        id="locked-title"
        title={wrongRole ? 'This page requires a different role' : 'Sign in to access this page'}
        text={
          wrongRole
            ? `You are signed in as ${currentUser?.name}, and this account cannot access this page. Switch to a wallet that can.`
            : 'Connect your wallet and confirm with a signature.'
        }
      >
        <button
          type="button"
          onClick={openSignIn}
          className="mt-4 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-[var(--lime)] px-6 text-[13px] font-extrabold text-[var(--lime-ink)]"
        >
          {wrongRole ? 'Switch wallet' : 'Sign in'}
        </button>
      </LockedPreview>
    </AppShell>
  );
}
