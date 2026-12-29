import { createFileRoute } from '@tanstack/react-router';
import { CheckoutPage } from '@/payments/checkout';

export const Route = createFileRoute('/_authenticated/checkout/')({
  head: () => ({ meta: [{ title: 'إتمام الدفع | رزقنا' }, { name: 'robots', content: 'noindex' }] }),
  component: CheckoutPage,
});
