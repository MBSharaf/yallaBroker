import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { tokens } from './tokens';

it('matches the web design tokens', () => {
  const css = readFileSync(new URL('../../ui/src/styles/tokens.css', import.meta.url), 'utf8');
  for (const [name, value] of Object.entries(tokens)) {
    const property = name.replace(/([A-Z]|\d+)/g, (part) => `-${part.toLowerCase()}`);
    expect(css).toContain(`--yb-${property}: ${value};`);
  }
});
