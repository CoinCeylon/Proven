const lkrFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

export function formatNumber(amount: number): string {
  return lkrFormatter.format(Math.round(amount));
}

export function formatRs(amount: number): string {
  return `Rs ${formatNumber(amount)}`;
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
