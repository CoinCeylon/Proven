import type { ReactNode } from 'react';
import { LockIcon, ShieldCheckIcon } from './Icons';

interface CalloutCardProps {
  variant: 'cardano' | 'midnight';
  icon?: 'lock' | 'shield';
  title?: string;
  children: ReactNode;
  className?: string;
}

export function CalloutCard({
  variant,
  icon = variant === 'cardano' ? 'lock' : 'shield',
  title,
  children,
  className = '',
}: CalloutCardProps) {
  const isMidnight = variant === 'midnight';
  const containerClass = isMidnight
    ? 'bg-[var(--periwinkle-tint)]'
    : 'bg-[var(--surface)]';
  const iconColor = isMidnight ? 'text-[var(--periwinkle)]' : 'text-[var(--lime)]';

  return (
    <div
      className={`flex items-start gap-3 rounded-[22px] px-4 py-3.5 ${containerClass} ${className}`}
    >
      <span className={`mt-0.5 flex-none ${iconColor}`}>
        {icon === 'shield' ? (
          <ShieldCheckIcon width={22} height={22} />
        ) : (
          <LockIcon width={22} height={22} />
        )}
      </span>
      <div className="text-[14px] leading-[1.4] text-[var(--text)]">
        {title ? (
          <b
            className={`block text-[15px] font-extrabold ${
              isMidnight ? 'text-[var(--periwinkle)]' : 'text-[var(--text)]'
            }`}
          >
            {title}
          </b>
        ) : null}
        <span>{children}</span>
      </div>
    </div>
  );
}
