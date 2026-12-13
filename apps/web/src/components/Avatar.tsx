import dilan from '@/assets/avatars/dilan.svg';
import kasun from '@/assets/avatars/kasun.svg';
import nimali from '@/assets/avatars/nimali.svg';
import ravindu from '@/assets/avatars/ravindu.svg';
import sachini from '@/assets/avatars/sachini.svg';
import tharushi from '@/assets/avatars/tharushi.svg';

// Illustrated faces: DiceBear "Notionists" by Zoish, CC0 1.0 (scripts/avatars.mjs).
const PEOPLE = {
  nimali: { src: nimali, bg: '#e8b84a' },
  kasun: { src: kasun, bg: '#b4d17a' },
  tharushi: { src: tharushi, bg: '#f28b7b' },
  dilan: { src: dilan, bg: '#a3adf0' },
  sachini: { src: sachini, bg: '#f1e2c0' },
  ravindu: { src: ravindu, bg: '#8fd3c1' },
} as const;

export type Person = keyof typeof PEOPLE;

export function Avatar({ who, size = 32, ring = 'var(--ink, #0f1311)' }: { who: Person; size?: number; ring?: string }) {
  const p = PEOPLE[who];
  return (
    <span
      aria-hidden="true"
      className="relative inline-block shrink-0 overflow-hidden rounded-full"
      style={{ width: size, height: size, backgroundColor: p.bg, boxShadow: `0 0 0 2px ${ring}` }}
    >
      <img src={p.src} alt="" width={size} height={size} className="block h-full w-full" draggable={false} />
    </span>
  );
}

export function AvatarStack({ people, size = 32, ring }: { people: Person[]; size?: number; ring?: string }) {
  return (
    <span className="flex items-center" aria-hidden="true">
      {people.map((who, i) => (
        <span key={who} style={{ marginLeft: i ? -size * 0.3 : 0, zIndex: people.length - i }} className="relative">
          <Avatar who={who} size={size} ring={ring} />
        </span>
      ))}
    </span>
  );
}
