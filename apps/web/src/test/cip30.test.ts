import { describe, expect, it } from 'vitest';
import { addressFromHex, keyAddress, keyHashFromAddressHex, shortKey, utf8ToHex } from '@/lib/cip30';

// Expected addresses come from Mesh (keyAddress in contracts/cardano/src/keys.ts).
const AB = 'ab'.repeat(28);
const ADVISOR = '4d9ea6479b0774524958319ddd2bd8b67f2a0f4d0d64faeffb94d80a';

describe('cip30 helpers', () => {
  it('encodes Preprod enterprise addresses like Mesh', () => {
    expect(keyAddress(AB)).toBe('addr_test1vz46h2at4w46h2at4w46h2at4w46h2at4w46h2at4w46h2cw5nyuy');
    expect(keyAddress(ADVISOR)).toBe('addr_test1vpxeafj8nvrhg5jftqcemhftmzm872s0f5xkf7h0lw2dszshl8y2a');
    expect(addressFromHex(`60${ADVISOR}`)).toBe(keyAddress(ADVISOR));
  });

  it('reads the payment key from testnet key addresses only', () => {
    expect(keyHashFromAddressHex(`60${ADVISOR}`)).toBe(ADVISOR);
    expect(keyHashFromAddressHex(`00${ADVISOR}${AB}`)).toBe(ADVISOR);
    expect(() => keyHashFromAddressHex(`61${ADVISOR}`)).toThrow();
    expect(() => keyHashFromAddressHex(`70${ADVISOR}`)).toThrow();
  });

  it('hex-encodes the challenge text', () => {
    expect(utf8ToHex('Proven')).toBe('50726f76656e');
    expect(shortKey(ADVISOR)).toBe('4d9ea647…94d80a');
  });
});
