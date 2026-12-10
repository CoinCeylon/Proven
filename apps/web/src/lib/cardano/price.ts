import { FALLBACK_LKR_PER_ADA, LOVELACE_PER_ADA, MIN_CONTRIBUTION_ADA } from './config';

export interface AdaRate {
  lkrPerAda: number;
  /** False when the live price was unavailable and the fallback rate is used. */
  live: boolean;
}

const PRICE_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=cardano&vs_currencies=lkr';
const CACHE_MS = 60_000;
let cached: { at: number; rate: AdaRate } | null = null;

/** LKR per 1 ADA, from CoinGecko. Falls back to a fixed rate so backing never blocks on the price API. */
export async function getAdaRate(fetchFn: typeof fetch = fetch): Promise<AdaRate> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.rate;
  let rate: AdaRate = { lkrPerAda: FALLBACK_LKR_PER_ADA, live: false };
  try {
    const res = await fetchFn(PRICE_URL);
    if (res.ok) {
      const price = ((await res.json()) as { cardano?: { lkr?: number } }).cardano?.lkr;
      if (typeof price === 'number' && Number.isFinite(price) && price > 0) rate = { lkrPerAda: price, live: true };
    }
  } catch {
    // Offline or blocked: keep the fallback.
  }
  cached = { at: Date.now(), rate };
  return rate;
}

export function resetAdaRateCache(): void {
  cached = null;
}

/** tADA for a rupee amount, rounded to a whole lovelace. */
export function lkrToLovelace(amountLkr: number, lkrPerAda: number): bigint {
  return BigInt(Math.round((amountLkr / lkrPerAda) * LOVELACE_PER_ADA));
}

/** Smallest rupee amount that reaches the escrow's 10 tADA minimum. */
export function minimumLkr(lkrPerAda: number): number {
  return Math.ceil(MIN_CONTRIBUTION_ADA * lkrPerAda);
}
