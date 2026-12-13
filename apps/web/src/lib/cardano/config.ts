/** Preprod Blockfrost project id. Optional: Koios needs no account. */
const KEY = (import.meta.env.VITE_BLOCKFROST_KEY as string | undefined)?.trim() ?? '';

export const blockfrostKey = KEY;

/** Optional Koios token. The public Preprod endpoint works without one, at a lower rate limit. */
export const koiosToken = (import.meta.env.VITE_KOIOS_TOKEN as string | undefined)?.trim() ?? '';

/** Where the app reads the chain. A Blockfrost key wins, then VITE_CARDANO_PROVIDER=koios, else simulated. */
export type CardanoProviderName = 'blockfrost' | 'koios';
export const cardanoProvider: CardanoProviderName | null =
  KEY !== '' ? 'blockfrost' : import.meta.env.VITE_CARDANO_PROVIDER === 'koios' ? 'koios' : null;

/** True when backers pay real tADA from a CIP-30 wallet. */
export const cardanoEnabled = cardanoProvider !== null;

/** Used when the live ADA price cannot be fetched. */
export const FALLBACK_LKR_PER_ADA = Number(import.meta.env.VITE_LKR_PER_ADA) || 100;

/** The escrow refuses contributions below this (10 tADA). */
export const MIN_CONTRIBUTION_ADA = 10;

export const LOVELACE_PER_ADA = 1_000_000;

export type CardanoWalletName = 'lace' | 'eternl';
