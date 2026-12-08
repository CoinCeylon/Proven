/**
 * Computes a short SHA-256 hex digest for an uploaded file using Web Crypto.
 * Falls back cleanly in non-secure / test environments where crypto.subtle may be absent.
 */
export async function computeFileFingerprint(file: File): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes.slice(0, 8))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Deterministic fallback for jsdom or constrained environments
  const seed = `${file.name}:${file.size}:${file.lastModified}`;
  let acc = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    acc ^= seed.charCodeAt(i);
    acc = Math.imul(acc, 0x01000193);
  }
  return (acc >>> 0).toString(16).padStart(8, '0').repeat(2);
}
