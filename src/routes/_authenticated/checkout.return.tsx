import { createFileRoute } from '@tanstack/react-router';
import { CheckoutReturnPage } from '@/payments/checkout-return';

export const Route = createFileRoute('/_authenticated/checkout/return')({
  validateSearch: (search: Record<string, unknown>): { session_id?: string } =>
    typeof search['session_id'] === 'string' ? { session_id: search['session_id'] } : {},
  head: () => ({ meta: [{ title: 'نتيجة الدفع | رزقنا' }, { name: 'robots', content: 'noindex' }] }),
  component: ReturnRoute,
});

function ReturnRoute() {
  return <CheckoutReturnPage sessionId={Route.useSearch().session_id} />;
}
