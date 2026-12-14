// Verifies a CIP-30 signData result (COSE_Sign1 + COSE_Key) for a Cardano address, in plain Web Crypto.
// Checks: the signed payload is the message, the signature is valid Ed25519 over the COSE Sig_structure,
// and the signing key is the address's payment key (blake2b-224 of the public key).
import { blake2b } from 'npm:@noble/hashes@1.8.0/blake2b';
import { bech32 } from 'npm:@scure/base@1.2.6';

type Cbor = number | bigint | string | Uint8Array | Cbor[] | Map<Cbor, Cbor> | boolean | null | undefined;

/** A minimal CBOR reader: integers, byte and text strings, arrays, maps, simple values. */
function decodeCbor(bytes: Uint8Array): Cbor {
  let i = 0;
  const length = (info: number): number => {
    if (info < 24) return info;
    let n = 0;
    const size = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : -1;
    if (size < 0) throw new Error('Unsupported CBOR length');
    for (let k = 0; k < size; k += 1) n = n * 256 + bytes[i++];
    return n;
  };
  const item = (): Cbor => {
    const first = bytes[i++];
    const major = first >> 5;
    const info = first & 0x1f;
    switch (major) {
      case 0: return length(info);
      case 1: return -1 - length(info);
      case 2: { const n = length(info); const out = bytes.slice(i, i + n); i += n; return out; }
      case 3: { const n = length(info); const out = new TextDecoder().decode(bytes.slice(i, i + n)); i += n; return out; }
      case 4: { const n = length(info); const out: Cbor[] = []; for (let k = 0; k < n; k += 1) out.push(item()); return out; }
      case 5: { const n = length(info); const out = new Map<Cbor, Cbor>(); for (let k = 0; k < n; k += 1) { const key = item(); out.set(key, item()); } return out; }
      case 6: length(info); return item(); // a tag: keep the tagged value
      case 7: return info === 20 ? false : info === 21 ? true : null;
      default: throw new Error('Bad CBOR');
    }
  };
  const value = item();
  if (i !== bytes.length) throw new Error('Trailing CBOR bytes');
  return value;
}

/** CBOR head for a major type and length (definite lengths only). */
function head(major: number, n: number): Uint8Array {
  if (n < 24) return Uint8Array.of((major << 5) | n);
  if (n < 0x100) return Uint8Array.of((major << 5) | 24, n);
  if (n < 0x10000) return Uint8Array.of((major << 5) | 25, n >> 8, n & 0xff);
  return Uint8Array.of((major << 5) | 26, (n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff);
}

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const bstr = (b: Uint8Array) => concat(head(2, b.length), b);
const tstr = (s: string) => { const b = new TextEncoder().encode(s); return concat(head(3, b.length), b); };

export const fromHex = (hex: string) => {
  if (!/^([0-9a-f]{2})*$/i.test(hex)) throw new Error('Not hex');
  return Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
};
export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, k) => x === b[k]);

/** The raw bytes of a Preprod key address (base or enterprise), from bech32. */
export function addressBytes(address: string): Uint8Array {
  const { prefix, words } = bech32.decode(address as `${string}1${string}`, 200);
  if (prefix !== 'addr_test') throw new Error('Use a Preprod (testnet) wallet address.');
  const bytes = bech32.fromWords(words);
  const header = bytes[0];
  if ((header & 0x0f) !== 0) throw new Error('Use a Preprod (testnet) wallet address.');
  if (![0, 2, 4, 6].includes(header >> 4)) throw new Error('The address must belong to a key, not a script.');
  return Uint8Array.from(bytes);
}

/** Throws with a plain reason unless `message` was signed by the payment key of `address`. */
export async function verifySignedMessage(address: string, message: string, signatureHex: string, keyHex: string) {
  const addr = addressBytes(address);
  const sign1 = decodeCbor(fromHex(signatureHex));
  if (!Array.isArray(sign1) || sign1.length !== 4) throw new Error('The signature is not a COSE_Sign1.');
  const [protectedBytes, , payload, signature] = sign1;
  if (!(protectedBytes instanceof Uint8Array) || !(payload instanceof Uint8Array) || !(signature instanceof Uint8Array)) {
    throw new Error('The signature is malformed.');
  }
  if (!equal(payload, new TextEncoder().encode(message))) throw new Error('The wallet signed a different message.');

  const headers = decodeCbor(protectedBytes);
  const signedFor = headers instanceof Map ? headers.get('address') : undefined;
  if (!(signedFor instanceof Uint8Array) || !equal(signedFor, addr)) throw new Error('The signature is for another address.');

  const coseKey = decodeCbor(fromHex(keyHex));
  const publicKey = coseKey instanceof Map ? coseKey.get(-2) : undefined;
  if (!(publicKey instanceof Uint8Array) || publicKey.length !== 32) throw new Error('The wallet key is malformed.');
  if (!equal(blake2b(publicKey, { dkLen: 28 }), addr.slice(1, 29))) {
    throw new Error("The signing key is not this address's payment key.");
  }

  // Sig_structure = ["Signature1", protected, external_aad (empty), payload]
  const toBeSigned = concat(head(4, 4), tstr('Signature1'), bstr(protectedBytes), bstr(new Uint8Array(0)), bstr(payload));
  const buf = (b: Uint8Array) => new Uint8Array(b).buffer as ArrayBuffer;
  const key = await crypto.subtle.importKey('raw', buf(publicKey), { name: 'Ed25519' }, false, ['verify']);
  if (!(await crypto.subtle.verify('Ed25519', key, buf(signature), buf(toBeSigned)))) {
    throw new Error('The signature does not match the message.');
  }
}
