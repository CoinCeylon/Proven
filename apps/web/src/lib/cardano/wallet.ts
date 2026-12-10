import type { BrowserWallet } from '@meshsdk/core';
import { LOVELACE_PER_ADA, type CardanoWalletName } from './config';

export interface ConnectedWallet {
  name: CardanoWalletName;
  address: string;
  balanceAda: number;
}

let active: { name: CardanoWalletName; wallet: BrowserWallet } | null = null;

/** The wallet connected in this session, if any. */
export function activeWallet(): BrowserWallet | null {
  return active?.wallet ?? null;
}

export function isWalletConnected(name?: CardanoWalletName): boolean {
  return active !== null && (!name || active.name === name);
}

export function disconnectWallet(): void {
  active = null;
}

/** Connects a CIP-30 wallet (Lace or Eternl) and checks it is on Preprod. */
export async function connectCardanoWallet(name: CardanoWalletName): Promise<ConnectedWallet> {
  const { BrowserWallet } = await import('@meshsdk/core');
  const installed = BrowserWallet.getInstalledWallets().some((w) => w.id === name);
  if (!installed) {
    throw new Error(`${name === 'lace' ? 'Lace' : 'Eternl'} was not found. Install the browser extension and reload.`);
  }

  let wallet: BrowserWallet;
  try {
    wallet = await BrowserWallet.enable(name);
  } catch {
    throw new Error('The wallet did not allow the connection. Approve it in the wallet popup and try again.');
  }

  if ((await wallet.getNetworkId()) !== 0) {
    throw new Error('Switch your wallet to the Preprod test network, then connect again.');
  }

  const lovelace = (await wallet.getBalance()).find((a) => a.unit === 'lovelace')?.quantity ?? '0';
  active = { name, wallet };
  return {
    name,
    address: await wallet.getChangeAddress(),
    balanceAda: Math.floor(Number(lovelace) / LOVELACE_PER_ADA),
  };
}
