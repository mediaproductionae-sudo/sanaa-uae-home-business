import { useEffect, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Mail, LockKeyhole, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/sanaa/components/language';
import { requestPasswordRecovery, hasRecoverySession, completePasswordRecovery } from '@/sanaa/lib/password-recovery';

export function PasswordRecovery({ reset = false }: { reset?: boolean }) {
  const { language } = useLanguage();
  const t = (ar: string, en: string) => language === 'ar' ? ar : en;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(reset ? null : true);
  const [sent, setSent] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!reset) return;
    let live = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const failed = hash.has('error') || query.has('error');
    // Recovery type is consumed by Auth; it is not authorization by itself.
    if (failed) { setAvailable(false); window.history.replaceState(null, '', '/reset-password'); return; }
    hasRecoverySession().then(valid => { if (live) setAvailable(valid); }).catch(() => { if (live) setAvailable(false); });
    return () => { live = false; };
  }, [reset]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const errors: Record<string, string> = {
    length: t('استخدم 8 أحرف على الأقل، وبحد أقصى 72 بايت.', 'Use at least 8 characters and no more than 72 bytes.'),
    match: t('كلمتا المرور غير متطابقتين.', 'The passwords do not match.'),
    expired: t('الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.', 'This link is invalid or expired. Request a new link.'),
    rate: t('طلبات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.', 'Too many requests. Wait a little, then try again.'),
    send: t('تعذّر إرسال الرسالة. تحقق من الاتصال وحاول مرة أخرى.', 'Unable to send the email. Check your connection and try again.'),
    same: t('اختر كلمة مرور مختلفة عن كلمة المرور السابقة.', 'Choose a password different from your previous password.'),
    update: t('تعذّر تغيير كلمة المرور. جرّب كلمة أقوى أو اطلب رابطاً جديداً.', 'Unable to change the password. Try a stronger password or request a new link.'),
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || (!reset && cooldown > 0)) return;
    setBusy(true); setError('');
    try {
      const problem = reset ? await completePasswordRecovery(password, confirmation) : await requestPasswordRecovery(email, window.location.origin);
      if (problem) { setError(problem); if (problem === 'expired') setAvailable(false); if (problem === 'rate') setCooldown(60); return; }
      if (reset) { setPassword(''); setConfirmation(''); setDone(true); }
      else { setSent(true); setCooldown(60); }
    } catch { setError(reset ? 'update' : 'send'); }
    finally { setBusy(false); }
  }

  return <main id="main" className="wrap inner-page">
    <div className="section-heading"><div><div className="eyebrow">{t('صَنْعه · من بيوت الإمارات', 'Sanaa · From Emirati homes')}</div><h1>{reset ? t('إعادة ضبط كلمة المرور', 'Reset password') : t('هل نسيت كلمة المرور؟', 'Forgot password?')}</h1></div></div>
    <section className="demo-panel form-panel">
      {available === null ? <p role="status">{t('جارٍ التحقق من الرابط…', 'Checking your link…')}</p> : done ? <p role="status">{t('تم تغيير كلمة المرور. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.', 'Your password has been changed. Sign in with your new password.')}</p> : available === false ? <><p role="alert">{errors['expired']}</p><Button asChild variant="link" className="text-button"><Link to="/forgot-password">{t('إرسال رابط جديد', 'Send a new link')}</Link></Button></> : <>
        <p>{reset ? t('اختر كلمة مرور جديدة لحسابك.', 'Choose a new password for your account.') : t('أدخل بريدك الإلكتروني المسجّل لتصلك رسالة تحتوي على رابط إعادة ضبط كلمة المرور.', 'Enter your registered email to receive a password reset link.')}</p>
        {sent && <p role="status" className="feedback">{t('إذا كان البريد مرتبطاً بحساب، فستصلك رسالة لإعادة ضبط كلمة المرور. تحقق أيضاً من البريد غير المرغوب فيه.', 'If this email is linked to an account, you will receive a password reset message. Check your spam folder too.')}</p>}
        {error && <p role="alert" className="feedback">{errors[error]}</p>}
        <form onSubmit={submit}>
          {reset ? <><label>{t('كلمة المرور الجديدة', 'New password')}<input type="password" dir="ltr" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} maxLength={72} autoComplete="new-password"/></label><label>{t('تأكيد كلمة المرور', 'Confirm password')}<input type="password" dir="ltr" value={confirmation} onChange={e => setConfirmation(e.target.value)} required minLength={8} maxLength={72} autoComplete="new-password"/></label></> : <label>{t('البريد الإلكتروني', 'Email')}<input type="email" dir="ltr" value={email} onChange={e => setEmail(e.target.value)} required maxLength={254} autoComplete="email"/></label>}
          <Button type="submit" className="primary h-auto whitespace-normal" disabled={busy || (!reset && cooldown > 0)}>{reset ? <LockKeyhole/> : <Mail/>}{busy ? t('جارٍ المتابعة…', 'Please wait…') : reset ? t('حفظ كلمة المرور', 'Save password') : cooldown > 0 ? t(`إعادة الإرسال خلال ${cooldown} ثانية`, `Resend in ${cooldown} seconds`) : t('إرسال رابط إعادة الضبط', 'Send reset link')}</Button>
        </form>
      </>}
      <Button asChild variant="link" className="text-button h-auto whitespace-normal"><a href="/login/"><ArrowRight/>{t('العودة إلى تسجيل الدخول', 'Back to sign in')}</a></Button>
    </section>
  </main>;
}