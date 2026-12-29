import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
const recovery = vi.hoisted(() => ({ request: vi.fn(), check: vi.fn(), complete: vi.fn() }));
vi.mock('@/sanaa/lib/password-recovery', () => ({ requestPasswordRecovery: recovery.request, hasRecoverySession: recovery.check, completePasswordRecovery: recovery.complete }));
vi.mock('@/sanaa/components/language', () => ({ useLanguage: () => ({ language: 'ar' }) }));
vi.mock('@tanstack/react-router', () => ({ Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a> }));
import { PasswordRecovery } from './password-recovery';
beforeEach(() => {
  vi.clearAllMocks(); window.history.replaceState(null, '', '/reset-password');
  recovery.request.mockResolvedValue(''); recovery.check.mockResolvedValue(true); recovery.complete.mockResolvedValue('');
});
afterEach(cleanup);
describe('password recovery controls', () => {
  it('submits an email once and prevents immediate repeated requests', async () => {
    render(<PasswordRecovery/>);
    fireEvent.change(screen.getByRole('textbox', { name: 'البريد الإلكتروني' }), { target: { value: 'member@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'إرسال رابط إعادة الضبط' }));
    await waitFor(() => expect(recovery.request).toHaveBeenCalledWith('member@example.test', window.location.origin));
    await waitFor(() => expect(screen.getByRole('button', { name: /إعادة الإرسال خلال/ })).toBeDisabled());
    expect(recovery.request).toHaveBeenCalledOnce();
  });
  it('blocks password submission for an invalid link', async () => {
    recovery.check.mockResolvedValue(false); render(<PasswordRecovery reset/>);
    await waitFor(() => expect(screen.queryByLabelText('كلمة المرور الجديدة')).toBeNull());
    expect(recovery.complete).not.toHaveBeenCalled();
  });
  it('submits both password fields, clears them and offers sign-in after success', async () => {
    render(<PasswordRecovery reset/>);
    await screen.findByLabelText('كلمة المرور الجديدة');
    fireEvent.change(screen.getByLabelText('كلمة المرور الجديدة'), { target: { value: 'Valid1234' } });
    fireEvent.change(screen.getByLabelText('تأكيد كلمة المرور'), { target: { value: 'Valid1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ كلمة المرور' }));
    await waitFor(() => expect(recovery.complete).toHaveBeenCalledWith('Valid1234', 'Valid1234'));
    await waitFor(() => expect(screen.queryByLabelText('كلمة المرور الجديدة')).toBeNull());
    expect(screen.getByRole('link', { name: 'العودة إلى تسجيل الدخول' })).toHaveAttribute('href', '/login/');
  });
});