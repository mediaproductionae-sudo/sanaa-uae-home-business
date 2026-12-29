import { createFileRoute } from '@tanstack/react-router';
import { PasswordRecovery } from '@/sanaa/components/password-recovery';

export const Route = createFileRoute('/forgot-password')({
  head: () => ({ meta: [
    { title: 'نسيت كلمة المرور | رزقنا Rezqna UAE' },
    { name: 'description', content: 'استعادة الوصول إلى حسابك في رزقنا عبر رابط آمن إلى بريدك الإلكتروني.' },
    { property: 'og:title', content: 'نسيت كلمة المرور | رزقنا Rezqna UAE' },
    { property: 'og:description', content: 'استعادة الوصول إلى حساب رزقنا بالبريد الإلكتروني.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex, nofollow' },
  ] }),
  component: () => <PasswordRecovery/>,
});