import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import icono from './assets/soher-icono.svg?raw';
import { Logo } from './Logo.js';

describe('Logo', () => {
  it('incluye la variante clara y la oscura, cada una para su tema', () => {
    const html = renderToStaticMarkup(<Logo />);

    expect(html.match(/<svg /g)).toHaveLength(2);
    expect(html).toContain('dark:hidden');
    expect(html).toContain('hidden dark:block');
    expect(html).toContain('aria-label="Soher Analyst"');
  });

  it('respeta a quien pide menos movimiento', () => {
    expect(renderToStaticMarkup(<Logo />)).toContain('prefers-reduced-motion:reduce');
    expect(icono).toContain('prefers-reduced-motion:reduce');
  });

  it('acepta otro tamaño', () => {
    expect(renderToStaticMarkup(<Logo className="h-6" />)).toContain('inline-block h-6');
  });
});
