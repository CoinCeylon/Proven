import type { Milestone, MilestoneStatus } from '@/data/types';

interface MilestoneBarProps {
  milestones: Pick<Milestone, 'id' | 'sharePercent' | 'status'>[];
  ariaLabel: string;
  className?: string;
}

const SEGMENT_STYLES: Record<MilestoneStatus, string> = {
  released: 'bg-[var(--lime)]',
  voting: 'bg-[var(--amber)] pulse-vote',
  locked: 'bg-[var(--surface-3)]',
  failed: 'bg-[var(--coral)]',
};

export function MilestoneBar({
  milestones,
  ariaLabel,
  className = '',
}: MilestoneBarProps) {
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={`flex h-[10px] gap-1 ${className}`}
    >
      {milestones.map((segment) => (
        <i
          key={segment.id}
          style={{ flexGrow: segment.sharePercent }}
          className={`block rounded-[5px] ${SEGMENT_STYLES[segment.status]}`}
        />
      ))}
    </div>
  );
}
