// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Read from disk: CSS imports are off in tests, so `?raw` comes back empty.
const css = readFileSync(fileURLToPath(new URL('../styles/tokens.css', import.meta.url)), 'utf8');

// A colour defined only for dark keeps its dark value in light mode: white text on white.

function block(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  return new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

describe('theme tokens', () => {
  const dark = block(':root');
  const light = block(":root[data-theme='light']");

  it('light sets every literal colour that dark sets', () => {
    // Literal colours only: tokens made from other tokens (color-mix of var(...)) follow on their own.
    const literal = [...dark].filter(([, v]) => /^(#|rgba?\()/.test(v) || v.includes('rgba(')).map(([k]) => k);
    expect(literal.length).toBeGreaterThan(10);
    expect(literal.filter((k) => !light.has(k))).toEqual([]);
  });

  it('light sets nothing dark does not have', () => {
    expect([...light.keys()].filter((k) => !dark.has(k))).toEqual([]);
  });
});
