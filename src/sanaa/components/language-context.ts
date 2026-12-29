import { createContext, type Context } from 'react';
import type { Language } from '@/sanaa/lib/i18n/content';

type RenderMode = { enabled: boolean; signedIn: boolean };
const hotData = import.meta.hot?.data;

// Cache context identities only, never language choices or account values.
export const LanguageContext =
  (hotData?.['languageContext'] as Context<Language> | undefined)
  ?? createContext<Language>('ar');
export const RenderModeContext =
  (hotData?.['renderModeContext'] as Context<RenderMode> | undefined)
  ?? createContext<RenderMode>({ enabled: false, signedIn: false });

if (hotData) {
  hotData['languageContext'] = LanguageContext;
  hotData['renderModeContext'] = RenderModeContext;
}