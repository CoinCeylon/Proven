const lkrFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

export function formatNumber(amount: number): string {
  return lkrFormatter.format(Math.round(amount));
}

export function formatRs(amount: number): string {
  return `Rs ${formatNumber(amount)}`;
}

export const DAY_MS = 24 * 60 * 60 * 1000;

/** "Closes in 3 days", counted from the vote's real closing time. */
export function closesInLabel(closesAt: number, now: number = Date.now()): string {
  const left = closesAt - now;
  if (left <= 0) return 'Voting time is up';
  const days = Math.floor(left / DAY_MS);
  if (days >= 2) return `Closes in ${days} days`;
  if (days === 1) return 'Closes in 1 day';
  const hours = Math.ceil(left / (60 * 60 * 1000));
  return hours <= 1 ? 'Closes within the hour' : `Closes in ${hours} hours`;
}

export function shortFingerprint(hex: string): string {
  if (hex.length <= 9) return hex;
  return `${hex.slice(0, 4)}…${hex.slice(-4)}`;
}

const campaignDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatCampaignDate(date: string): string {
  return campaignDateFormatter.format(new Date(`${date}T00:00:00Z`));
}

export function allocateMilestoneFunds(
  goal: number,
  milestones: { sharePercent: number }[],
): number[] {
  let cumulativeShare = 0;
  let allocated = 0;

  return milestones.map(({ sharePercent }) => {
    cumulativeShare += sharePercent;
    const nextTotal = Math.round((goal / 100) * cumulativeShare);
    const amount = nextTotal - allocated;
    allocated = nextTotal;
    return amount;
  });
}
