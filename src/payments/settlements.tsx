import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/sanaa/components/language';
import { paymentsEnvironment } from '@/lib/stripe';
import { refreshCardFees } from '@/lib/payments.functions';
import { amount } from './shared';
import './payments.css';

type Row = {
  id: string; orderId: string; createdAt: string; store: string; seller: string; gross: number; commission: number; vat: number;
  fee: number | null; net: number; paidAt: string | null; reference: string | null; refundedAt: string | null;
};
type Statement = { totals: Record<'gross' | 'commission' | 'vat' | 'fee' | 'due' | 'paid', number>; rows: Row[] };

export function Settlements() {
  const { t, locale } = useLanguage();
  const refresh = useServerFn(refreshCardFees);
  const [environment, setEnvironment] = useState<'sandbox' | 'live'>(paymentsEnvironment() ?? 'live');
  const [statement, setStatement] = useState<Statement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [references, setReferences] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    setError('');
    const read = async () => {
      const { data, error: failure } = await supabase.rpc('sanaa_settlements', { p_environment: environment });
      if (failure) throw failure;
      return data as unknown as Statement;
    };
    (async () => {
      try {
        let next = await read();
        if (next.rows.some((row) => row.fee === null)) {
          const { updated } = await refresh({ data: { environment } });
          if (updated) next = await read();
        }
        if (live) setStatement(next);
      } catch {
        if (live) setError('تعذّر تحميل كشف التسويات. يلزم حساب إداري بصلاحية مالية.');
      }
    })();
    return () => { live = false; };
  }, [environment, version]);

  const markPaid = async (row: Row) => {
    setBusy(row.id);
    setError('');
    const { error: failure } = await supabase.rpc('sanaa_settlement_mark_paid', { p_payout: row.id, p_reference: references[row.id] ?? '' });
    setBusy('');
    if (failure) setError('تعذّر تسجيل التحويل.');
    else setVersion((n) => n + 1);
  };

  const money = (minor: number) => <bdi>{amount(minor)} {t('د.إ')}</bdi>;
  const totals: [keyof Statement['totals'], string][] = [
    ['gross', 'إجمالي المبيعات'], ['commission', 'عمولة المنصة 5%'], ['vat', 'ضريبة القيمة المضافة 5%'],
    ['fee', 'رسوم الدفع'], ['due', 'مستحق للبائعين'], ['paid', 'تم تحويله'],
  ];

  return (
    <section className="settlements">
      <p className="admin-disclaimer">{t('صافي البائع = قيمة منتجاته − 5% عمولة المنصة − 5% ضريبة القيمة المضافة − حصته من رسوم الدفع الفعلية. التحويل للبائع يتم يدوياً ثم يُسجّل هنا.')}</p>
      <div className="admin-toolbar">
        <label>{t('نوع المدفوعات')}
          <select value={environment} onChange={(e) => { setStatement(null); setEnvironment(e.target.value as 'sandbox' | 'live'); }}>
            <option value="live">{t('حقيقية')}</option>
            <option value="sandbox">{t('تجريبية')}</option>
          </select>
        </label>
      </div>
      {error && <p className="admin-feedback" role="alert">{t(error)}</p>}
      {!statement ? !error && <div className="admin-panel" aria-busy="true">{t('جارٍ تحميل البيانات…')}</div> : (
        <>
          <dl className="settlement-totals">
            {totals.map(([key, label]) => <div key={key} className="admin-panel"><dt>{t(label)}</dt><dd>{money(statement.totals[key])}</dd></div>)}
          </dl>
          <section className="admin-panel">
            {!statement.rows.length ? <p>{t('لا توجد مدفوعات بعد.')}</p> : (
              <div className="admin-table" tabIndex={0} role="region" aria-label={t('كشف التسويات')}>
                <table>
                  <thead><tr>{['التاريخ', 'الطلب', 'المتجر / البائع', 'قيمة المنتجات', 'العمولة', 'الضريبة', 'رسوم الدفع', 'الصافي', 'التحويل'].map((h) => <th key={h}>{t(h)}</th>)}</tr></thead>
                  <tbody>
                    {statement.rows.map((row) => (
                      <tr key={row.id}>
                        <td>{new Date(row.createdAt).toLocaleDateString(locale, { timeZone: 'Asia/Dubai' })}</td>
                        <td><bdi dir="ltr">{row.orderId.slice(0, 8)}</bdi></td>
                        <td><bdi>{row.store}</bdi> · <bdi>{row.seller}</bdi></td>
                        <td>{money(row.gross)}</td>
                        <td>{money(row.commission)}</td>
                        <td>{money(row.vat)}</td>
                        <td>{row.fee === null ? t('قيد التأكيد') : money(row.fee)}</td>
                        <td>{row.fee === null ? '—' : <strong>{money(row.net)}</strong>}</td>
                        <td>
                          {row.refundedAt ? t('مسترجع') : row.paidAt ? <>{t('تم التحويل')} · <bdi>{row.reference}</bdi></> : row.fee === null ? '—' : (
                            <form className="settlement-transfer" onSubmit={(e) => { e.preventDefault(); markPaid(row); }}>
                              <input aria-label={t('مرجع التحويل')} placeholder={t('مرجع التحويل')} required minLength={3} maxLength={200}
                                value={references[row.id] ?? ''} onChange={(e) => setReferences({ ...references, [row.id]: e.target.value })} />
                              <button className="admin-secondary" type="submit" disabled={busy === row.id}>{t('تسجيل التحويل')}</button>
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
