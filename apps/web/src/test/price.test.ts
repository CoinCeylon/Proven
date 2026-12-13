import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAdaRate, resetAdaRateCache } from '@/lib/cardano/price';

const reply = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);

describe('getAdaRate', () => {
  beforeEach(() => resetAdaRateCache());

  it('uses the live price and caches it', async () => {
    const fetchFn = reply({ cardano: { lkr: 187.5 } });
    expect(await getAdaRate(fetchFn)).toEqual({ lkrPerAda: 187.5, live: true });
    await getAdaRate(fetchFn);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('falls back to the fixed rate when the price API fails or answers nonsense', async () => {
    expect(await getAdaRate(vi.fn(async () => Promise.reject(new Error('offline'))))).toEqual({ lkrPerAda: 100, live: false });
    resetAdaRateCache();
    expect(await getAdaRate(reply({}, false))).toEqual({ lkrPerAda: 100, live: false });
    resetAdaRateCache();
    expect(await getAdaRate(reply({ cardano: { lkr: -5 } }))).toEqual({ lkrPerAda: 100, live: false });
  });
});
