const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

const subtle = () => (typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null);

/** Deterministic 64-hex stand-in where Web Crypto is missing (jsdom tests). Not a real hash. */
function fallbackHash(seed: string): string {
  let out = '';
  for (let round = 0; out.length < 64; round += 1) {
    let acc = 0x811c9dc5 ^ round;
    for (let i = 0; i < seed.length; i += 1) {
      acc ^= seed.charCodeAt(i);
      acc = Math.imul(acc, 0x01000193);
    }
    out += (acc >>> 0).toString(16).padStart(8, '0');
  }
  return out.slice(0, 64);
}

/** True when both lists hold the same files (by hash), in any order. */
export function sameEvidence(a: { fingerprint: string }[], b: { fingerprint: string }[]): boolean {
  if (a.length !== b.length) return false;
  const key = (list: { fingerprint: string }[]) => list.map((f) => f.fingerprint).sort().join('\n');
  return key(a) === key(b);
}

/** The file's full SHA-256, as 64 hex characters. */
export async function computeFileFingerprint(file: File): Promise<string> {
  const s = subtle();
  if (s && typeof file.arrayBuffer === 'function') return hex(await s.digest('SHA-256', await file.arrayBuffer()));
  return fallbackHash(`${file.name}:${file.size}:${file.lastModified}`);
}

/**
 * The milestone's evidence hash: SHA-256 of the file hashes, sorted and joined by newlines.
 * Matches evidence_hash() in the database, which is the copy that counts.
 */
export async function evidenceHash(fileHashes: string[]): Promise<string> {
  const joined = [...fileHashes].sort().join('\n');
  const s = subtle();
  if (s) return hex(await s.digest('SHA-256', new TextEncoder().encode(joined)));
  return fallbackHash(joined);
}
