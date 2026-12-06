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
