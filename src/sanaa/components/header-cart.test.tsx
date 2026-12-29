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

describe('existing cart quantities in the header', () => {
  const view = (cart: { productId: number; quantity: number }[]) => (
    <DemoContext.Provider value={{ state: { cart, favorites: [], user: null }, account: null } as unknown as DemoContextValue}>
      <SiteHeader />
    </DemoContext.Provider>
  );

  it('sums quantities rather than counting distinct products, then updates when quantities change', () => {
    const { container, rerender } = render(view([{ productId: 1, quantity: 2 }, { productId: 2, quantity: 3 }]));
    expect(Number(container.querySelector('.header-cart .count')?.textContent)).toBe(5);
    rerender(view([{ productId: 1, quantity: 1 }]));
    expect(Number(container.querySelector('.header-cart .count')?.textContent)).toBe(1);
  });

  it('does not show a quantity badge when the final item is removed', () => {
    const { container, rerender } = render(view([{ productId: 1, quantity: 2 }]));
    expect(Number(container.querySelector('.header-cart .count')?.textContent)).toBe(2);
    rerender(view([]));
    expect(container.querySelector('.header-cart .count')).toBeNull();
  });
});