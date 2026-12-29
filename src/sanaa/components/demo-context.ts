import { createContext } from 'react';
import type { DemoContextValue } from './demo-state';

// Keep the context identity outside the refreshable provider/component module.
// Retain it even if this module itself is hot-replaced; never store user state here.
export const DemoContext =
  (import.meta.hot?.data?.['demoContext'] as ReturnType<typeof createContext<DemoContextValue | null>> | undefined)
  ?? createContext<DemoContextValue | null>(null);

if (import.meta.hot?.data) import.meta.hot.data['demoContext'] = DemoContext;