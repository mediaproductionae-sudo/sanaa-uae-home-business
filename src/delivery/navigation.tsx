import { useQuery } from '@tanstack/react-query';
import { useDemo } from '@/sanaa/components/demo-state';
import { useLanguage } from '@/sanaa/components/language';
import { Link } from '@/sanaa/next-shim';
import { deliveryQuery } from './queries';
import { copy } from './copy';
import { row, rows } from './schema';
export function DeliveryNavLinks() {
  const { account } = useDemo(); const { language } = useLanguage();
  const access = useQuery({ ...deliveryQuery({ view: 'access' },account?.id??'guest'), enabled: !!account, refetchInterval: false });
  const data = row(access.data);
  return <>{!!account && data['platform'] === true && <><Link href="/admin/delivery/companies">{copy('delivery',language)}</Link><Link href="/delivery/preview">{language==='en'?'Delivery preview':'معاينة بوابة التوصيل'}</Link></>}{!!account && (data['platform']===true || rows(data['memberships']).some(m=>m['available']===true)) && <Link href="/delivery/dashboard">{copy('portal',language)}</Link>}</>;
}
