import { useEffect, useMemo, useState } from 'react';
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from '@stripe/react-stripe-js';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@/sanaa/next-shim';
import { useLanguage, ContentText } from '@/sanaa/components/language';
import { useDemo } from '@/sanaa/components/demo-state';
import { addressRequest, type CustomerAddress } from '@/customer-profile/addresses';
import { emirateLabels } from '@/sanaa/lib/catalog';
import { getStripe, paymentsEnvironment } from '@/lib/stripe';
import { startCheckout } from '@/lib/payments.functions';
import { amount, paymentError, PaymentTestBanner } from './shared';
import './payments.css';

export function CheckoutPage() {
  const { t } = useLanguage();
  const { state, account, ready, catalogReady } = useDemo() as any;
  const start = useServerFn(startCheckout);
  const env = paymentsEnvironment();
  const lines = state.cart.flatMap((line: any) => {
    const product = state.products.find((p: any) => p.id === line.productId);
    return product?.dbId ? [{ product, quantity: line.quantity }] : [];
  });
  const items = lines.map((line: any) => ({ productId: line.product.dbId, quantity: line.quantity }));
  const itemsKey = JSON.stringify(items);
  const total = lines.reduce((sum: number, line: any) => sum + Math.round(line.product.price * 100) * line.quantity, 0);
  const [address, setAddress] = useState<CustomerAddress | null | undefined>(undefined);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; detail?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestKey = useMemo(() => crypto.randomUUID(), [itemsKey, attempt]);

  useEffect(() => {
    let live = true;
    addressRequest('list')
      .then((list) => live && setAddress(list.find((a) => a.isDefault) ?? list[0] ?? null))
      .catch(() => live && setAddress(null));
    return () => { live = false; };
  }, [account?.id]);
  useEffect(() => { setSecret(''); }, [itemsKey]);

  const pay = async () => {
    if (!env || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await start({ data: { items, requestKey, environment: env, origin: window.location.origin } });
      if ('error' in result) {
        const text = paymentError(result.error);
        const known = text !== paymentError('');
        setError(known ? { text } : { text, detail: result.error });
        setAttempt((n) => n + 1);
        return;
      }
      setSecret(result.clientSecret);
    } catch {
      setError({ text: paymentError('') });
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main" className="wrap inner-page payment-page">
      <div className="eyebrow">{t('رزقنا · من بيوت الإمارات')}</div>
      <h1>{t('إتمام الدفع')}</h1>
      <PaymentTestBanner />
      {!ready || !catalogReady ? (
        <div className="loading-state" aria-busy="true">{t('جارٍ تحميل البيانات…')}</div>
      ) : !lines.length ? (
        <div className="demo-panel"><p>{t('السلة فارغة')}</p><Link className="primary" href="/products/">{t('استكشاف المنتجات')}</Link></div>
      ) : (
        <>
          <section className="demo-panel">
            <h2>{t('ملخص الطلب')}</h2>
            <ul className="payment-lines">
              {lines.map((line: any) => (
                <li key={line.product.id}>
                  <span><ContentText item={line.product} field="name" /> × {line.quantity}</span>
                  <bdi>{amount(Math.round(line.product.price * 100) * line.quantity)} {t('د.إ')}</bdi>
                </li>
              ))}
            </ul>
            <p className="payment-total"><strong>{t('الإجمالي: ')}</strong><bdi>{amount(total)} {t('د.إ')}</bdi></p>
            <p>{t('لا توجد رسوم توصيل حالياً.')}</p>
          </section>
          <section className="demo-panel">
            <h2>{t('عنوان التوصيل')}</h2>
            {address === undefined ? <p role="status">{t('جارٍ تحميل البيانات…')}</p> : address ? (
              <p><bdi>{[address.label, t(emirateLabels[address.emirate] ?? address.emirate), address.region, address.street, address.home, address.buildingNumber].filter(Boolean).join('، ') || address.legacyAddress}</bdi></p>
            ) : <p>{t('لا يوجد عنوان محفوظ بعد.')}</p>}
            <Link className="text-button" href="/profile/">{t(address ? 'تغيير العنوان' : 'إضافة عنوان')}</Link>
          </section>
          {error && <p className="feedback" role="alert">{t(error.text)} {error.detail && <bdi dir="ltr">{error.detail}</bdi>}</p>}
          {secret && env ? (
            <div className="payment-frame">
              <EmbeddedCheckoutProvider key={secret} stripe={getStripe()} options={{ clientSecret: secret }}>
                <EmbeddedCheckout />
              </EmbeddedCheckoutProvider>
            </div>
          ) : (
            <div className="action-row">
              <button className="primary" type="button" disabled={busy || !env || !address} onClick={pay}>
                {t(busy ? 'جارٍ تجهيز الدفع…' : 'الدفع بالبطاقة')}
              </button>
              <Link className="text-button" href="/cart/">{t('العودة إلى السلة')}</Link>
            </div>
          )}
        </>
      )}
    </main>
  );
}
