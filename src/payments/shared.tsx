import { useLanguage } from '@/sanaa/components/language';
import { paymentsEnvironment } from '@/lib/stripe';

export const amount = (minor: number) => (minor / 100).toFixed(2);

const errors: Record<string, string> = {
  address_required: 'أضف عنوان توصيل في ملفك الشخصي أولاً.',
  phone_required: 'أضف رقم هاتف للتواصل في ملفك الشخصي أولاً.',
  product_unavailable: 'أحد المنتجات لم يعد متاحاً. راجع السلة.',
  out_of_stock: 'الكمية المطلوبة من أحد المنتجات غير متوفرة. راجع السلة.',
  amount_too_small: 'الحد الأدنى للدفع 2.00 د.إ.',
  amount_too_large: 'قيمة السلة أكبر من الحد المسموح للدفع.',
  confirmed_identity_required: 'أكّد بريدك الإلكتروني أولاً.',
  rate_limited: 'محاولات كثيرة. انتظر دقيقة ثم أعد المحاولة.',
};

export function paymentError(message: string) {
  return errors[message] ?? 'تعذّر بدء الدفع. حاول مرة أخرى.';
}

export function PaymentTestBanner() {
  const { t } = useLanguage();
  const env = paymentsEnvironment();
  if (env === 'live') return null;
  return (
    <p className="payment-banner" role="status">
      {t(env === 'sandbox' ? 'الدفع في وضع تجريبي: لا تُخصم أي مبالغ حقيقية.' : 'الدفع الإلكتروني غير متاح بعد على الموقع المنشور.')}
    </p>
  );
}
