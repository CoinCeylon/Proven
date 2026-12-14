import type { Campaign } from '@/data/types';
import { formatRs } from '@/lib/format';

export function FundingProgress({
  campaign,
  prominent = false,
}: {
  campaign: Pick<Campaign, 'raisedLkr' | 'goalLkr' | 'backersCount'>;
  prominent?: boolean;
}) {
  const percent = campaign.goalLkr > 0 ? Math.round(campaign.raisedLkr / campaign.goalLkr * 100) : 0;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className={`font-extrabold leading-tight tracking-tight ${prominent ? 'text-4xl' : 'text-2xl'}`}>
          {formatRs(campaign.raisedLkr)}
        </div>
        <span className="text-sm font-bold text-[var(--lime)]">{percent}% funded</span>
      </div>
      <progress
        className="proven-progress mt-2.5"
        value={Math.min(percent, 100)}
        max={100}
        aria-label={`Funded ${percent} percent`}
        aria-valuetext={`${formatRs(campaign.raisedLkr)} raised toward ${formatRs(campaign.goalLkr)}`}
      />
      <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm text-[var(--muted)]">
        <span>{formatRs(campaign.goalLkr)} goal</span>
        <span>{campaign.backersCount} {campaign.backersCount === 1 ? 'contributor' : 'contributors'}</span>
      </div>
    </div>
  );
}
