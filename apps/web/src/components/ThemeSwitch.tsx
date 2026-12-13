import { setThemeChoice, useThemeChoice, type ThemeChoice } from '@/lib/theme';

const CHOICES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Auto' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Appearance: follow the device, or always light or dark. */
export function ThemeSwitch({ className = '' }: { className?: string }) {
  const choice = useThemeChoice();
  return (
    <fieldset className={`min-w-0 ${className}`}>
      <legend className="px-1 pb-1.5 text-[14px] font-bold text-[var(--muted)]">Appearance</legend>
      <div className="grid grid-cols-3 gap-1 rounded-full bg-[var(--surface-3)] p-1">
        {CHOICES.map(({ value, label }) => (
          <label
            key={value}
            className="relative flex min-h-[38px] cursor-pointer items-center justify-center rounded-full text-[14px] font-bold text-[var(--muted)] transition-colors has-[:checked]:bg-[var(--surface)] has-[:checked]:text-[var(--text)] has-[:checked]:shadow-[var(--card-shadow)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--lime)]"
          >
            <input
              type="radio"
              name="proven-theme"
              value={value}
              checked={choice === value}
              onChange={() => setThemeChoice(value)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
