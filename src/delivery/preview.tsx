import { useEffect, useReducer, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Check, Eye, LayoutDashboard, Package, RotateCcw, Truck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/sanaa/components/language';
import { initialPreviewShipments, previewReducer, type PreviewStatus } from './preview-state';

// Intentionally independent of auth, database queries and delivery command modules.
export function DeliveryPreview() {
  const { language } = useLanguage();
  const en = language === 'en';
  const t = (ar: string, english: string) => en ? english : ar;
  const [shipments, dispatch] = useReducer(previewReducer, undefined, initialPreviewShipments);
  const [view, setView] = useState<'dashboard' | 'shipments'>('dashboard');
  const [filter, setFilter] = useState<PreviewStatus | 'all'>('all');
  const [selected, setSelected] = useState('');
  const [response, setResponse] = useState<'accept' | 'reject' | null>(null);
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const shipment = shipments.find(s => s.id === selected);
  const label = (status: PreviewStatus | 'all') => ({
    all: t('الكل', 'All'), offered: t('بانتظار الرد', 'Pending response'), accepted: t('مقبولة', 'Accepted'),
    rejected: t('مرفوضة', 'Rejected'), expired: t('منتهية', 'Expired'),
  })[status];
  const money = (minor: number) => new Intl.NumberFormat(en ? 'en-AE' : 'ar-AE', { style: 'currency', currency: 'AED' }).format(minor / 100);
  useEffect(() => {
    if (response) dialog.current?.showModal();
    else { dialog.current?.close(); trigger.current?.focus(); }
  }, [response]);
  const reset = () => {
    dispatch({ type: 'reset' }); setSelected(''); setResponse(null); setReason(''); setFilter('all');
    setNotice(t('أُعيدت البيانات التجريبية إلى حالتها الأصلية.', 'Sample data reset.'));
  };
  return <main id="main" className="wrap delivery-shell" dir={en ? 'ltr' : 'rtl'}>
    <div className="delivery-preview-banner"><Eye aria-hidden="true"/><div><strong>{t('وضع معاينة · بيانات وهمية', 'Preview mode · Sample data')}</strong><p>{t('لا توجد شحنات حقيقية هنا؛ القبول والرفض تجريبيان ولا يغيّران حسابك أو سجلات المنصة.', 'No real shipments here. Accepting and rejecting is simulated and does not change your account or platform records.')}</p></div></div>
    <div className="delivery-heading"><div><h1><Truck className="inline" aria-hidden="true"/> {t('بوابة شركاء التوصيل', 'Delivery Partners')}</h1><p>{t('مؤسسة مسارات الإمارات — وهمية', 'Emirates Routes — Fictional company')}</p></div><div className="delivery-actions"><Button variant="outline" onClick={reset}><RotateCcw/>{t('إعادة ضبط المعاينة', 'Reset preview')}</Button><Button variant="outline" asChild><Link to="/">{t('الخروج من المعاينة', 'Exit preview')}</Link></Button></div></div>
    <nav className="delivery-nav" aria-label={t('بوابة التوصيل التجريبية', 'Sample delivery portal')}>
      <Button variant={view === 'dashboard' && !selected ? 'default' : 'outline'} data-primary={view === 'dashboard' && !selected || undefined} onClick={() => { setView('dashboard'); setSelected(''); }}><LayoutDashboard/>{t('لوحة التحكم', 'Dashboard')}</Button>
      <Button variant={view === 'shipments' || selected ? 'default' : 'outline'} data-primary={view === 'shipments' || !!selected || undefined} onClick={() => { setView('shipments'); setSelected(''); }}><Package/>{t('الشحنات', 'Shipments')}</Button>
    </nav>
    <p role="status" aria-live="polite" className="delivery-success">{notice}</p>
    {!shipment && view === 'dashboard' && <>
      <h2>{t('ملخص المؤسسة', 'Company overview')}</h2>
      <div className="delivery-stats">{(['all', 'offered', 'accepted', 'rejected', 'expired'] as const).map(status => <div className="delivery-stat" key={status}>{status === 'all' ? t('الإجمالي', 'Total') : label(status)}<strong>{status === 'all' ? shipments.length : shipments.filter(s => s.status === status).length}</strong></div>)}</div>
      <h2>{t('العروض بانتظار الرد', 'Offers awaiting response')}</h2>
    </>}
    {!shipment && <>
      {view === 'shipments' && <label className="delivery-field">{t('الحالة', 'Status')}<select value={filter} onChange={e => { const value = e.target.value; if (value === 'all' || value === 'offered' || value === 'accepted' || value === 'rejected' || value === 'expired') setFilter(value); }}>{(['all', 'offered', 'accepted', 'rejected', 'expired'] as const).map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label>}
      <div className="delivery-table"><table><thead><tr>{[t('الشحنة', 'Shipment'), t('الاستلام', 'Pickup'), t('التسليم', 'Dropoff'), t('الحالة', 'Status'), t('أجر التوصيل', 'Delivery fee'), t('التفاصيل', 'Details')].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{shipments.filter(s => view === 'dashboard' ? s.status === 'offered' : filter === 'all' || s.status === filter).map(s => <tr key={s.id}><td><bdi>{s.id}</bdi></td><td>{s.pickup[en ? 1 : 0]}</td><td>{s.dropoff[en ? 1 : 0]}</td><td><span className="delivery-state">{label(s.status)}</span></td><td>{money(s.fee)}</td><td><Button variant="outline" aria-label={`${t('تفاصيل', 'Details')} ${s.id}`} onClick={() => { setSelected(s.id); setNotice(''); }}><Eye/>{t('التفاصيل', 'Details')}</Button></td></tr>)}</tbody></table></div>
      {shipments.filter(s => view === 'dashboard' ? s.status === 'offered' : filter === 'all' || s.status === filter).length === 0 && <p className="delivery-empty">{t('لا توجد شحنات تجريبية بهذه الحالة.', 'No sample shipments with this status.')}</p>}
    </>}
    {shipment && <>
      <div className="delivery-heading"><h2><bdi>{shipment.id}</bdi></h2><Button variant="outline" onClick={() => { setSelected(''); setView('shipments'); }}>{t('العودة للشحنات', 'Back to shipments')}</Button></div>
      <p><span className="delivery-state">{label(shipment.status)}</span></p>
      {shipment.status === 'rejected' || shipment.status === 'expired' ? <p className="delivery-empty">{t('سجل عرض تجريبي سابق؛ بيانات الاستلام والمستلم محجوبة.', 'Historical sample offer; pickup and recipient details are withheld.')}</p> : <dl className="delivery-definition">
        <dt>{t('الاستلام', 'Pickup')}</dt><dd>{shipment.pickup[en ? 1 : 0]}{shipment.status === 'accepted' && <p>{t('عنوان وهمي: المبنى التجريبي أ، نقطة الاستلام 1', 'Fictional address: Sample building A, pickup point 1')}</p>}</dd>
        <dt>{t('التسليم', 'Dropoff')}</dt><dd>{shipment.dropoff[en ? 1 : 0]}{shipment.status === 'accepted' && <p>{t('مستلم وهمي · المبنى التجريبي ب، وحدة 2 · الهاتف: محجوب في المعاينة', 'Fictional recipient · Sample building B, unit 2 · Phone: masked in preview')}</p>}</dd>
        <dt>{t('المنتج', 'Item')}</dt><dd>{shipment.item[en ? 1 : 0]} × {shipment.quantity}</dd>
        <dt>{t('أجر التوصيل التجريبي', 'Sample delivery fee')}</dt><dd>{money(shipment.fee)}</dd>
        <dt>{t('موعد التسليم التجريبي', 'Sample delivery window')}</dt><dd>{t('اليوم، 14:00–18:00 (بتوقيت الإمارات)', 'Today, 14:00–18:00 (UAE time)')}</dd>
      </dl>}
      {shipment.status === 'offered' && <div className="delivery-actions"><Button data-primary onClick={e => { trigger.current = e.currentTarget; setResponse('accept'); }}><Check/>{t('قبول تجريبي', 'Simulate acceptance')}</Button><Button variant="destructive" onClick={e => { trigger.current = e.currentTarget; setReason(''); setResponse('reject'); }}><X/>{t('رفض تجريبي', 'Simulate rejection')}</Button></div>}
      <section className="delivery-band"><h2>{t('سجل العرض', 'Offer history')}</h2><p>{label(shipment.status)}</p>{shipment.reason && <p>{shipment.reason === 'PREVIEW_CAPACITY' ? t('سبب الرفض التجريبي: اكتمال الطاقة الاستيعابية', 'Sample rejection reason: Capacity reached') : shipment.reason}</p>}</section>
    </>}
    <dialog ref={dialog} className="delivery-dialog delivery-shell" aria-labelledby="preview-response-title" onCancel={() => setResponse(null)} onClose={() => setResponse(null)}>
      <h2 id="preview-response-title">{response === 'reject' ? t('تأكيد الرفض التجريبي', 'Confirm simulated rejection') : t('تأكيد القبول التجريبي', 'Confirm simulated acceptance')}</h2>
      <form onSubmit={e => { e.preventDefault(); if (!shipment || !response || response === 'reject' && reason.trim().length < 3) return; dispatch(response === 'accept' ? { type: 'accept', id: shipment.id } : { type: 'reject', id: shipment.id, reason }); setNotice(t('تم تحديث الشحنة الوهمية فقط.', 'Only the sample shipment was updated.')); setResponse(null); }}>
        {response === 'reject' && <label className="delivery-field">{t('سبب الرفض', 'Rejection reason')}<textarea autoFocus required minLength={3} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)}/></label>}
        <div className="delivery-actions"><Button type="submit" data-primary disabled={response === 'reject' && reason.trim().length < 3}>{t('تأكيد تجريبي', 'Confirm simulation')}</Button><Button type="button" variant="outline" onClick={() => setResponse(null)}>{t('إلغاء', 'Cancel')}</Button></div>
      </form>
    </dialog>
  </main>;
}