import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@/sanaa/next-shim';
import { useLanguage } from '@/sanaa/components/language';
import { useDemo } from '@/sanaa/components/demo-state';
import { paymentsEnvironment } from '@/lib/stripe';
import { confirmCheckout } from '@/lib/payments.functions';
import { PaymentTestBanner } from './shared';
import './payments.css';

type Result = { state: string; orderId?: string; productIds?: string[] };

export function CheckoutReturnPage({ sessionId }: { sessionId: string | undefined }) {
  const { t } = useLanguage();
  const { state, quantity } = useDemo() as any;
  const confirm = useServerFn(confirmCheckout);
  const env = paymentsEnvironment();
  const [result, setResult] = useState<Result | null>(null);
  const [check, setCheck] = useState(0);
  const cleared = useRef(new Set<number>());

  useEffect(() => {
    if (!sessionId || !env) { setResult({ state: 'unknown' }); return; }
    let live = true;
    setResult(null);
    confirm({ data: { sessionId, environment: env } })
      .then((value) => live && setResult('error' in value ? { state: 'error' } : value))
      .catch(() => live && setResult({ state: 'error' }));
    return () => { live = false; };
  }, [sessionId, env, check]);

  // The server already emptied the saved cart; drop the same lines if this tab loaded it earlier.
  useEffect(() => {
    if (result?.state !== 'paid') return;
    for (const line of state.cart) {
      const product = state.products.find((p: any) => p.id === line.productId);
      if (product && result.productIds?.includes(product.dbId) && !cleared.current.has(product.id)) {
        cleared.current.add(product.id);
        quantity(product.id, 0);
      }
    }
  }, [result, state.cart, state.products]);

  const title = !result ? 'جارٍ التحقق من الدفع…'
    : result.state === 'paid' ? 'تم استلام الدفع'
    : result.state === 'open' || result.state === 'expired' ? 'لم يكتمل الدفع'
    : result.state === 'pending' ? 'الدفع قيد المعالجة'
    : 'تعذّر التحقق من الدفع';

  return (
    <main id="main" className="wrap inner-page payment-page">
      <h1>{t(title)}</h1>
      <PaymentTestBanner />
      {result && (
        <section className="demo-panel">
          {result.state === 'paid' && (
            <>
              <p>{t('رقم الطلب')}: <bdi dir="ltr">{result.orderId?.slice(0, 8)}</bdi></p>
              {env === 'sandbox' && <p>{t('هذه عملية تجريبية: لم يُخصم أي مبلغ ولن يُجهّز الطلب.')}</p>}
            </>
          )}
          <div className="action-row">
            {result.state === 'paid' ? <Link className="primary" href="/orders/">{t('عرض طلباتي')}</Link>
              : result.state === 'open' || result.state === 'expired' ? <Link className="primary" href="/checkout">{t('العودة إلى الدفع')}</Link>
              : <button type="button" className="primary" onClick={() => setCheck((n) => n + 1)}>{t('تحقق مرة أخرى')}</button>}
            <Link className="text-button" href="/products/">{t('استكشاف المنتجات')}</Link>
          </div>
        </section>
      )}
    </main>
  );
}
