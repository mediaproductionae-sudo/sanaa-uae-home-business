import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/sanaa/components/language';
import { Link } from '@/sanaa/next-shim';
import { amount } from './shared';
import './payments.css';

const orderStates: Record<string, string> = {
  confirmed: 'مؤكد', preparing: 'قيد التجهيز', ready: 'جاهز للاستلام', shipped: 'في الطريق', completed: 'مكتمل', cancelled: 'ملغى',
};

function statusOf(order: any) {
  const payment = order.payment_intents.find((p: any) => p.provider === 'stripe');
  if (payment?.status === 'succeeded') {
    if (payment.environment === 'sandbox') return 'مدفوع (تجريبي)';
    return orderStates[order.status] ?? 'مدفوع';
  }
  return ['failed', 'expired', 'cancelled'].includes(payment?.status) ? 'لم يكتمل الدفع' : 'بانتظار الدفع';
}

async function load(accountId: string) {
  const { data, error } = await supabase
    .from('orders')
    .select('id,created_at,status,total_minor,seller_orders(order_items(id,product_name_snapshot,quantity)),payment_intents(provider,status,environment)')
    .eq('customer_id', accountId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []).filter((order) => order.payment_intents.some((p) => p.provider === 'stripe'));
}

export function MyOrders({ accountId }: { accountId: string }) {
  const { t, locale } = useLanguage();
  const [orders, setOrders] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    load(accountId).then((rows) => live && setOrders(rows)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [accountId]);

  if (failed) return <p className="feedback" role="alert">{t('تعذّر تحميل الطلبات. حدّث الصفحة.')}</p>;
  if (!orders) return <div className="loading-state" aria-busy="true">{t('جارٍ تحميل البيانات…')}</div>;
  if (!orders.length) return <div className="empty"><h2>{t('لا توجد طلبات بعد')}</h2><Link className="primary" href="/products/">{t('استكشاف المنتجات')}</Link></div>;
  return (
    <div className="records">
      {orders.map((order) => (
        <article className="demo-panel" key={order.id}>
          <h2><bdi dir="ltr">{order.id.slice(0, 8)}</bdi></h2>
          <p>{t(statusOf(order))}</p>
          <p>{new Date(order.created_at).toLocaleDateString(locale, { timeZone: 'Asia/Dubai' })}</p>
          <ul>
            {order.seller_orders.flatMap((s: any) => s.order_items).map((item: any) => (
              <li key={item.id}><bdi>{item.product_name_snapshot}</bdi> × {item.quantity}</li>
            ))}
          </ul>
          <p>{t('الإجمالي: ')}<bdi>{amount(order.total_minor)} {t('د.إ')}</bdi></p>
        </article>
      ))}
    </div>
  );
}
