import { describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
vi.mock('@/sanaa/lib/password-recovery', () => ({}));
import { DemoContext } from './demo-context';
import { useDemo, type DemoContextValue } from './demo-state';

afterEach(cleanup);

describe('shared provider context', () => {
  it('reads the same provided value after the provider module is reevaluated', async () => {
    const refreshed = await import('./demo-state');
    function Consumer() {
      const original = useDemo();
      const updated = refreshed.useDemo();
      return <output>{original === updated ? original.idleNote : 'split context'}</output>;
    }
    const value = { idleNote: 'shared-state-value' } as DemoContextValue;
    render(<DemoContext.Provider value={value}><Consumer /></DemoContext.Provider>);
    expect(screen.getByText('shared-state-value')).toBeTruthy();
  });

  it('still rejects consumers outside the provider instead of inventing account state', () => {
    function MissingProvider() { useDemo(); return null; }
    expect(() => render(<MissingProvider />)).toThrow('DemoProvider is required');
  });
});