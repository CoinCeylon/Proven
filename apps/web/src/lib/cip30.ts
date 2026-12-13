// Browser wallets (CIP-30, e.g. Lace) for the admin console: link a wallet by signing a challenge,
// and sign advisor registry changes. Preprod only.

export interface Cip30Api {
  getNetworkId(): Promise<number>;
  getChangeAddress(): Promise<string>;
  signData(address: string, payload: string): Promise<{ signature: string; key: string }>;
  signTx(tx: string, partialSign?: boolean): Promise<string>;
  submitTx(tx: string): Promise<string>;
}

interface Cip30Wallet {
  name: string;
  icon?: string;
  apiVersion?: string;
  enable(): Promise<Cip30Api>;
}

export interface WalletChoice {
  id: string;
  name: string;
}

function wallets(): Record<string, Cip30Wallet> {
  const cardano = (window as unknown as { cardano?: Record<string, Cip30Wallet> }).cardano;
  return cardano ?? {};
}

/** Installed CIP-30 wallets, Lace first. */
export function availableWallets(): WalletChoice[] {
  return Object.entries(wallets())
    .filter(([, w]) => w && typeof w.enable === 'function' && w.name)
    .map(([id, w]) => ({ id, name: w.name }))
    .sort((a, b) => Number(b.id === 'lace') - Number(a.id === 'lace'));
}

/** Asks the wallet for access and checks that it is on a testnet. */
export async function connectWallet(id?: string): Promise<Cip30Api> {
  const choice = id ?? availableWallets()[0]?.id;
  const wallet = choice ? wallets()[choice] : undefined;
  if (!wallet) throw new Error('No Cardano wallet found. Install Lace and switch it to Preprod.');
  const api = await wallet.enable();
  if ((await api.getNetworkId()) !== 0) throw new Error('Switch your wallet to Preprod (testnet) and try again.');
  return api;
}

export function utf8ToHex(text: string): string {
  return Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Payment key hash of a Preprod key address (base or enterprise) in hex, as CIP-30 returns it.
 * Same rules as submit_wallet_proof in Supabase.
 */
export function keyHashFromAddressHex(addressHex: string): string {
  const hex = addressHex.toLowerCase();
  if (!/^[0-9a-f]{58}([0-9a-f]{56})?$/.test(hex)) throw new Error('Not a Cardano base or enterprise address.');
  const header = parseInt(hex.slice(0, 2), 16);
  if ((header & 0x0f) !== 0) throw new Error('Use a Preprod (testnet) wallet.');
  if (![0, 2, 4, 6].includes(header >> 4)) throw new Error('The address must belong to a key, not a script.');
  return hex.slice(2, 58);
}

// Bech32 (BIP-173), enough to show addresses.
const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function polymod(values: number[]): number {
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const value of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ value;
    generators.forEach((g, i) => {
      if ((top >> i) & 1) chk ^= g;
    });
  }
  return chk;
}

function toWords(bytes: number[]): number[] {
  const words: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const byte of bytes) {
    acc = (acc << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      words.push((acc >> bits) & 31);
    }
  }
  if (bits > 0) words.push((acc << (5 - bits)) & 31);
  return words;
}

export function bech32Encode(prefix: string, bytesHex: string): string {
  const bytes = bytesHex.match(/../g)?.map((b) => parseInt(b, 16)) ?? [];
  const words = toWords(bytes);
  const expanded = [...[...prefix].map((c) => c.charCodeAt(0) >> 5), 0, ...[...prefix].map((c) => c.charCodeAt(0) & 31)];
  const mod = polymod([...expanded, ...words, 0, 0, 0, 0, 0, 0]) ^ 1;
  const checksum = Array.from({ length: 6 }, (_, i) => (mod >> (5 * (5 - i))) & 31);
  return `${prefix}1${[...words, ...checksum].map((w) => CHARSET[w]).join('')}`;
}

/** A Preprod address from its CIP-30 hex. */
export function addressFromHex(addressHex: string): string {
  return bech32Encode('addr_test', addressHex.toLowerCase());
}

/** The enterprise address of a key hash, for links to the explorer. */
export function keyAddress(keyHash: string): string {
  return addressFromHex(`60${keyHash}`);
}

export const shortKey = (key: string) => `${key.slice(0, 8)}…${key.slice(-6)}`;

export interface SignedChallenge {
  addressHex: string;
  signature: string;
  key: string;
}

/** Signs the challenge with the wallet's own address (CIP-30 signData). */
export async function signChallenge(api: Cip30Api, challenge: string): Promise<SignedChallenge> {
  const addressHex = await api.getChangeAddress();
  keyHashFromAddressHex(addressHex);
  const { signature, key } = await api.signData(addressHex, utf8ToHex(challenge));
  return { addressHex, signature, key };
}

/** The wallet's witness set for a transaction others also sign. */
export function signPartially(api: Cip30Api, unsignedTx: string): Promise<string> {
  return api.signTx(unsignedTx, true);
}
