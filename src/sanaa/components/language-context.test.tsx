import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { useContext } from 'react';
import { LanguageContext, RenderModeContext } from './language-context';
import { useLanguage } from './language';

afterEach(cleanup);

describe('shared language and render-mode context', () => {
  it('uses the supplied English language rather than the Arabic fallback', () => {
    function Consumer() { return <output>{useLanguage().t('تسجيل الدخول')}</output>; }
    render(<LanguageContext.Provider value="en"><Consumer /></LanguageContext.Provider>);
    expect(screen.getByText('Sign in')).toBeTruthy();
  });

  it('keeps server-rendered navigation flags separate from language and account state', () => {
    function Consumer() {
      const value = useContext(RenderModeContext);
      return <output>{JSON.stringify(value)}</output>;
    }
    render(<RenderModeContext.Provider value={{ enabled: true, signedIn: false }}><Consumer /></RenderModeContext.Provider>);
    expect(screen.getByText('{"enabled":true,"signedIn":false}')).toBeTruthy();
  });
});