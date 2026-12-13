import { Link } from 'react-router-dom';
import { AppShell } from './AppShell';

interface RouteMessageProps {
  title: string;
  message: string;
  returnTo?: string;
  returnLabel?: string;
  /** A button instead of the link, for example to open the wallet picker. */
  action?: { label: string; onClick: () => void };
}

export function RouteMessage({
  title,
  message,
  returnTo = '/',
  returnLabel = 'Discover projects',
  action,
}: RouteMessageProps) {
  return (
    <AppShell title={title} showBottomNav>
      <section className="mx-auto mt-6 max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-6 sm:p-8">
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-3 text-base text-[var(--muted)]">{message}</p>
        {action ? (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-5 inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-[var(--lime)] px-4 font-bold text-[var(--lime-ink)]"
          >
            {action.label}
          </button>
        ) : (
          <Link
            to={returnTo}
            className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[var(--lime)] px-4 font-bold text-[var(--lime-ink)]"
          >
            {returnLabel}
          </Link>
        )}
      </section>
    </AppShell>
  );
}
