import { createFileRoute } from '@tanstack/react-router';
import { PasswordRecovery } from '@/sanaa/components/password-recovery';

export const Route = createFileRoute('/reset-password')({
  head: () => ({ meta: [
    { title: 'إعادة ضبط كلمة المرور | رزقنا Rezqna UAE' },
    { name: 'description', content: 'اختر كلمة مرور جديدة لحساب رزقنا باستخدام رابط الاستعادة الآمن.' },
    { property: 'og:title', content: 'إعادة ضبط كلمة المرور | رزقنا Rezqna UAE' },
    { property: 'og:description', content: 'إعادة ضبط كلمة مرور حساب رزقنا بأمان.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex, nofollow' },
  ] }),
  component: () => <PasswordRecovery reset/>,
});