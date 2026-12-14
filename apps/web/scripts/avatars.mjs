// Writes the landing page's illustrated avatars to src/assets/avatars.
// Art: DiceBear "Notionists" by Zoish, CC0 1.0. Run: node scripts/avatars.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { createAvatar } from '@dicebear/core';
import { notionists } from '@dicebear/collection';

const SEEDS = ['Nimali', 'Kasun', 'Tharushi', 'Dilan', 'Sachini', 'Ravindu'];
const out = new URL('../src/assets/avatars/', import.meta.url);
mkdirSync(out, { recursive: true });

for (const seed of SEEDS) {
  const svg = createAvatar(notionists, { seed, scale: 110, translateY: 6 }).toString();
  writeFileSync(new URL(`${seed.toLowerCase()}.svg`, out), svg);
}
console.log(`wrote ${SEEDS.length} avatars`);
