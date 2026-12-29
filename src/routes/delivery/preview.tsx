import { createFileRoute } from '@tanstack/react-router';
import { DeliveryPreview } from '@/delivery/preview';

export const Route = createFileRoute('/delivery/preview')({
  head: () => ({ meta: [
    { title: 'معاينة بوابة التوصيل | Delivery Preview — Rezqna UAE' },
    { name: 'description', content: 'معاينة مستقلة لبوابة شركاء التوصيل ببيانات وهمية دون عمليات حقيقية — Rezqna UAE delivery portal simulation.' },
    { property: 'og:title', content: 'معاينة بوابة التوصيل | Delivery Preview — Rezqna UAE' },
    { property: 'og:description', content: 'استكشف شحنات مؤسسة توصيل وهمية في معاينة آمنة — Explore a fictional delivery company in a safe preview.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex, nofollow' },
  ] }),
  component: DeliveryPreview,
});