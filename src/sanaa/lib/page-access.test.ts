import { describe, expect, it } from 'vitest';
import { canBrowsePage, canManageStore } from './page-access';

describe('verified administrator page browsing', () => {
  it('allows an administrator with a buyer account to view seller and admin pages', () => {
    expect(canBrowsePage(true, { isAdmin: true, role: 'buyer' }, 'seller')).toBe(true);
    expect(canBrowsePage(true, { isAdmin: true, role: 'buyer' }, 'admin')).toBe(true);
  });
  it('does not grant visitors or buyers access to restricted pages', () => {
    expect(canBrowsePage(false, { isAdmin: true }, 'admin')).toBe(false);
    expect(canBrowsePage(true, { role: 'buyer' }, 'seller')).toBe(false);
    expect(canBrowsePage(true, { role: 'seller' }, 'admin')).toBe(false);
    expect(canBrowsePage(true, { role: 'seller' }, 'seller')).toBe(true);
  });
});

describe('store management presentation access', () => {
  it('allows a signed-in administrator to manage another seller store without ownership', () => {
    expect(canManageStore(true, { isAdmin: true, role: 'buyer' }, [], 42)).toBe(true);
  });
  it('keeps sellers restricted to their own stores', () => {
    expect(canManageStore(true, { role: 'seller' }, [42], 42)).toBe(true);
    expect(canManageStore(true, { role: 'seller' }, [42], 43)).toBe(false);
  });
  it('denies unsigned accounts and buyers', () => {
    expect(canManageStore(false, { isAdmin: true }, [], 42)).toBe(false);
    expect(canManageStore(true, { role: 'buyer' }, [42], 42)).toBe(false);
    expect(canManageStore(true, { isAdmin: true }, [], 0)).toBe(false);
  });
});