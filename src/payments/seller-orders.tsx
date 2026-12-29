import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/sanaa/components/language';
import { paymentsEnvironment } from '@/lib/stripe';
import { Link } from '@/sanaa/next-shim';
import { amount, PaymentTestBanner } from './shared';
import './payments.css';

const PAGE = 20; // matches the page size of sanaa_seller_paid_orders

type Item = { id: string; name: string; quantity: number; unit: number; total: number };
type Order = {
  id: string; orderId: string; createdAt: string; orderStatus: string; gross: number; commission: number; vat: number;
  fee: number | null; net: number | null; paidAt: string | null; reference: string | null; refundedAt: string | null; items: Item[];
};
export type PaidOrders = {
  count: number; totals: { orders: number; gross: number; due: number; paid: number; awaitingFee: number }; rows: Order[];
};

export function usePaidOrders(storeId: string | undefined, section: string) {
  const environment = paymentsEnvironment() ?? 'live';
  const enabled = section === 'orders' || section === 'dashboard';
  const [position, setPosition] = useState({ scope: '', page: 0 });
  const [attempt, setAttempt] = useState(0);
  const scope = `${section}:${storeId}`;
  const page = position.scope === scope ? position.page : 0;
  const key = `${scope}:${environment}:${page}:${attempt}`;
  const [result, setResult] = useState<{ key: string; data?: PaidOrders }>({ key: '' });

  useEffect(() => {
    if (!enabled || !storeId) return;
    let live = true;
    (async () => {
      try {
        const { data, error } = await supabase.rpc('sanaa_seller_paid_orders', { p_store: storeId, p_environment: environment, p_offset: page * PAGE });
        if (error) throw error;
        if (live) setResult({ key, data: data as unknown as PaidOrders });
      } catch {
        if (live) setResult({ key });
      }
    })();
    return () => { live = false; };
  }, [key, enabled, storeId]);

  const current = result.key === key;
  return {
    environment, page, hasStore: !!storeId,
    data: current ? result.data : undefined,
    failed: current && !result.data,
    setPage: (next: number) => setPosition({ scope, page: next }),
    retry: () => setAttempt((n) => n + 1),
  };
}

const orderStates: Record<string, string> = {
  confirmed: 'مؤكد', preparing: 'قيد التجهيز', ready: 'جاهز للاستلام', shipped: 'في الطريق', completed: 'مكتمل', cancelled: 'ملغى',
};

function OrderCard({ order, test }: { order: Order; test: boolean }) {
  const { t, locale } = useLanguage();
  const money = (minor: number) => <bdi>{amount(minor)} {t('د.إ')}</bdi>;
  const state = orderStates[order.orderStatus];
  const lines: [string, number | null][] = [
    ['قيمة المنتجات', order.gross], ['عمولة المنصة 5%', order.commission], ['ضريبة القيمة المضافة 5%', order.vat], ['رسوم الدفع', order.fee],
  ];
  return (
    <article className="paid-order">
      <header>
        <div>
          <h3>{t('الطلب')} <bdi dir="ltr">{order.orderId.slice(0, 8)}</bdi></h3>
          <small>{new Date(order.createdAt).toLocaleDateString(locale, { timeZone: 'Asia/Dubai' })}{state && !test ? ` · ${t(state)}` : ''}</small>
        </div>
        <span className="seller-badge">{t(order.refundedAt ? 'مسترجع' : test ? 'مدفوع (تجريبي)' : 'مدفوع')}</span>
      </header>
      <ul className="paid-order-items">
        {order.items.map((item) => (
          <li key={item.id}>
            <span><bdi>{item.name}</bdi> <small>{item.quantity} × {money(item.unit)}</small></span>
            <strong>{money(item.total)}</strong>
          </li>
        ))}
      </ul>
      <dl>
        {lines.map(([label, value], index) => (
          <div key={label}><dt>{t(label)}</dt><dd>{value === null ? t('قيد التأكيد') : <>{index > 0 && '− '}{money(value)}</>}</dd></div>
        ))}
        <div className="paid-order-due">
          <dt>{t(order.paidAt ? 'المبلغ المحوّل لك' : 'المبلغ المستحق لك')}</dt>
          <dd>{order.refundedAt && !order.paidAt ? t('لا يوجد مبلغ مستحق') : order.net === null ? t('قيد التأكيد') : money(order.net)}</dd>
        </div>
      </dl>
      <p className="paid-order-transfer">
        {order.paidAt ? <>{t('تم التحويل')} · <bdi>{order.reference}</bdi></>
          : order.refundedAt ? t('استُرجع مبلغ هذا الطلب للمشتري.')
            : t(order.net === null ? 'يُحتسب المستحق بعد تأكيد رسوم الدفع.' : 'بانتظار التحويل من المنصة.')}
      </p>
    </article>
  );
}

export function SellerPaidOrders({ orders, compact = false }: { orders: ReturnType<typeof usePaidOrders>; compact?: boolean }) {
  const { t } = useLanguage();
  const { data, failed, page, environment } = orders;
  const money = (minor: number) => <bdi>{amount(minor)} {t('د.إ')}</bdi>;
  return (
    <section className="seller-panel paid-orders">
      <div className="seller-section-heading">
        <h2>{t(compact ? 'أحدث الطلبات المدفوعة' : 'الطلبات المدفوعة')}</h2>
        {compact && <Link className="seller-text-button" href="/seller/orders/">{t('كل الطلبات ')}</Link>}
      </div>
      {!compact && <PaymentTestBanner />}
      {!orders.hasStore ? <p className="seller-empty">{t('أنشئ متجرك أولاً لتظهر طلباته هنا.')}</p>
        : failed ? <div role="alert"><p>{t('تعذّر تحميل الطلبات المدفوعة.')}</p><button className="seller-secondary" onClick={orders.retry}>{t('إعادة المحاولة')}</button></div>
          : !data ? <p aria-busy="true">{t('جارٍ تحميل البيانات…')}</p>
            : !data.count ? <p className="seller-empty">{t('لا توجد طلبات مدفوعة بعد.')}</p>
              : (
                <>
                  <dl className="paid-order-totals">
                    <div><dt>{t('مستحق لك')}</dt><dd>{money(data.totals.due)}</dd></div>
                    <div><dt>{t('تم تحويله')}</dt><dd>{money(data.totals.paid)}</dd></div>
                  </dl>
                  {data.totals.awaitingFee > 0 && <p><small>{t('لا يشمل المستحق الطلبات التي لم تتأكد رسوم دفعها بعد.')}</small></p>}
                  {(compact ? data.rows.slice(0, 3) : data.rows).map((order) => <OrderCard key={order.id} order={order} test={environment === 'sandbox'} />)}
                  {!compact && data.count > PAGE && (
                    <div className="seller-actions">
                      <button className="seller-secondary" disabled={page === 0} onClick={() => orders.setPage(page - 1)}>{t('السابق')}</button>
                      <span>{page + 1} / {Math.ceil(data.count / PAGE)}</span>
                      <button className="seller-secondary" disabled={(page + 1) * PAGE >= data.count} onClick={() => orders.setPage(page + 1)}>{t('التالي')}</button>
                    </div>
                  )}
                </>
              )}
    </section>
  );
}
