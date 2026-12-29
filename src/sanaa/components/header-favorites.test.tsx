import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { DemoContext } from './demo-context';
import type { DemoContextValue } from './demo-state';

vi.mock('@/sanaa/components/language', () => ({
  useLanguage: () => ({ t: (value: unknown) => String(value), language: 'ar' }),
  LanguageSwitch: () => null,
}));
vi.mock('@/delivery/navigation', () => ({ DeliveryNavLinks: () => null }));
vi.mock('@/sanaa/next-shim', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn() }),
  Link: ({ href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a href={href} {...props} />,
}));
vi.mock('@/sanaa/lib/password-recovery', () => ({}));

import { SiteHeader } from './site-chrome';

afterEach(cleanup);

describe('saved favorites badge in the header', () => {
  const view = (favorites: number[]) => (
    <DemoContext.Provider value={{ state: { cart: [], favorites, user: null }, account: null } as unknown as DemoContextValue}>
      <SiteHeader />
    </DemoContext.Provider>
  );

  it('shows the saved count only once a product is saved', () => {
    const { container, rerender } = render(view([1, 2]));
    expect(Number(container.querySelector('.header-favorites .count')?.textContent)).toBe(2);
    rerender(view([1]));
    expect(Number(container.querySelector('.header-favorites .count')?.textContent)).toBe(1);
  });

  it('hides the badge entirely when the last saved product is removed', () => {
    const { container, rerender } = render(view([1]));
    expect(Number(container.querySelector('.header-favorites .count')?.textContent)).toBe(1);
    rerender(view([]));
    expect(container.querySelector('.header-favorites .count')).toBeNull();
  });

  it('keeps the heart button reachable with its count in the accessible name', () => {
    const { container } = render(view([]));
    const button = container.querySelector('.header-favorites');
    expect(button?.getAttribute('aria-label')).toBe('المفضلة: 0');
    expect(button?.textContent).toBe('');
  });
});
