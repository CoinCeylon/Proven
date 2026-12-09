/** Preprod Blockfrost project id. Leave empty to keep the simulated wallet and backing. */
const KEY = (import.meta.env.VITE_BLOCKFROST_KEY as string | undefined)?.trim() ?? '';

export const blockfrostKey = KEY;

/** True when backers pay real tADA from a CIP-30 wallet. */
export const cardanoEnabled = KEY !== '';

/** Used when the live ADA price cannot be fetched. */
export const FALLBACK_LKR_PER_ADA = Number(import.meta.env.VITE_LKR_PER_ADA) || 100;

/** The escrow refuses contributions below this (10 tADA). */
export const MIN_CONTRIBUTION_ADA = 10;

export const LOVELACE_PER_ADA = 1_000_000;

export type CardanoWalletName = 'lace' | 'eternl';
