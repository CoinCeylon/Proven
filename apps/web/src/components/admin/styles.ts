// Form and button classes shared by the admin pages, matching the forms and pill buttons elsewhere.
export const fieldClass =
  'mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)] placeholder:text-[var(--muted)]';
export const labelClass = 'min-w-0 text-sm font-semibold text-[var(--muted)]';

const BUTTON = 'inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-full px-3.5 text-[13px] font-extrabold transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100';
export const buttonClass = {
  primary: `${BUTTON} bg-[var(--lime)] text-[var(--lime-ink)]`,
  secondary: `${BUTTON} bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface-3)]`,
  danger: `${BUTTON} bg-[var(--coral-tint)] text-[var(--coral)]`,
  quiet: `${BUTTON} font-bold text-[var(--muted)] hover:text-[var(--text)]`,
};
