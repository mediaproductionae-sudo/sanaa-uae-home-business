import { beforeEach, describe, expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => ({
  listener: null as null | ((event: string, session: { user: { id: string } } | null) => void),
  resetPasswordForEmail: vi.fn(), getSession: vi.fn(), getUser: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: {
  ...auth,
  onAuthStateChange: (callback: typeof auth.listener) => { auth.listener = callback; return { data: { subscription: { unsubscribe() {} } } }; },
} } }));
import { completePasswordRecovery, hasRecoverySession, passwordProblem, requestPasswordRecovery } from './password-recovery';
beforeEach(() => {
  vi.clearAllMocks(); sessionStorage.clear(); window.history.replaceState(null, '', '/reset-password');
  auth.listener?.('SIGNED_OUT', null);
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.getUser.mockResolvedValue({ data: { user: { id: 'account-a' } }, error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ error: null }); auth.signOut.mockResolvedValue({ error: null });
});
describe('email password recovery', () => {
  it('sends only to the entered email and returns to the same-origin reset page', async () => {
    expect(await requestPasswordRecovery(' member@example.test ', 'https://www.sanaauae.com')).toBe('');
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('member@example.test', { redirectTo: 'https://www.sanaauae.com/reset-password' });
  });
  it('handles email rate limits without exposing account lookup', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: { status: 429 } });
    expect(await requestPasswordRecovery('member@example.test', 'https://www.sanaauae.com')).toBe('rate');
  });
  it('requires at least eight characters and matching confirmation', () => {
    expect(passwordProblem('1234567', '1234567')).toBe('length');
    expect(passwordProblem('12345678', '12345678')).toBe('');
    expect(passwordProblem('12345678', '87654321')).toBe('match');
    expect(passwordProblem('ع'.repeat(37), 'ع'.repeat(37))).toBe('length');
  });
  it('rejects a normal signed-in session or a forged recovery hash', async () => {
    window.history.replaceState(null, '', '/reset-password#type=recovery');
    expect(await hasRecoverySession()).toBe(false);
    expect(await completePasswordRecovery('Valid1234', 'Valid1234')).toBe('expired');
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it('does not allow a recovery marker for another account or an expired session', async () => {
    auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'account-b' } });
    expect(await hasRecoverySession()).toBe(false);
    auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'account-a' } });
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'expired' } });
    expect(await completePasswordRecovery('Valid1234', 'Valid1234')).toBe('expired');
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it('updates using recovery, clears the marker, signs out and prevents link reuse', async () => {
    auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'account-a' } });
    expect(await completePasswordRecovery('Valid1234', 'Valid1234')).toBe('');
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'Valid1234' });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(await completePasswordRecovery('Another1234', 'Another1234')).toBe('expired');
    expect(auth.updateUser).toHaveBeenCalledOnce();
  });
  it('preserves recovery access when the password update fails', async () => {
    auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'account-a' } });
    auth.updateUser.mockResolvedValue({ error: { code: 'same_password' } });
    expect(await completePasswordRecovery('Valid1234', 'Valid1234')).toBe('same');
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(await hasRecoverySession()).toBe(true);
  });
});