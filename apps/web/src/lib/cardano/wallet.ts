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

/** Name of the wallet connected in this session, if any. */
export function activeWalletName(): CardanoWalletName | null {
  return active?.name ?? null;
}

export function isWalletConnected(name?: CardanoWalletName): boolean {
  return active !== null && (!name || active.name === name);
}

export function disconnectWallet(): void {
  active = null;
}

/**
 * Sign-in check: the wallet signs a one-time message (CIP-30 signData) and the signature is
 * checked against the wallet's address. No transaction is sent and there is no fee. It proves
 * the person holds the wallet's key, not just that they know the address.
 */
export async function confirmWalletOwnership(
  /** Builds the message to sign (with a session token); the default is a one-time nonce. */
  prepare?: (address: string) => Promise<{ token: string; message: string }>,
): Promise<{ token: string; message: string; signature: string; key: string }> {
  if (!active) throw new Error('Connect your wallet first.');
  const { wallet } = active;
  try {
    const address = await wallet.getChangeAddress();
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
    const { token, message } = prepare
      ? await prepare(address)
      : { token: '', message: `Proven sign-in. Address: ${address}. Nonce: ${nonce}. Issued: ${new Date().toISOString()}` };
    let signed;
    try {
      signed = await wallet.signData(message, address);
    } catch {
      throw new Error('Sign-in was cancelled in your wallet.');
    }
    const { checkSignature } = await import('@meshsdk/core');
    if (!(await checkSignature(message, signed, address))) {
      throw new Error('The wallet signature did not match its address.');
    }
    return { token, message, signature: signed.signature, key: signed.key };
  } catch (error) {
    active = null;
    throw error;
  }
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
