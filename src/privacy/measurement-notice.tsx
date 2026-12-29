import type {Language} from '@/sanaa/lib/i18n/content';

// Published-site analytics disclosure; this describes existing settings, not consent implementation.
export function MeasurementNotice({language}: {language: Language}) {
  return language === 'ar' ? <div>
    <p>نحسب إحصاءات الزيارة الأساسية لكل زائر: الصفحات التي يزورها ومدة البقاء وسرعة الصفحات والأخطاء. لا تستخدم هذه الإحصاءات ملفات تعريف ارتباط ولا تحدد هويتك.</p>
    <p>يشمل القياس الصفحات التي تزورها ومصدر الزيارة والدولة والمتصفح ونظام التشغيل ونوع الجهاز ومدة البقاء وسرعة تحميل الصفحات والأخطاء، والنقرات والأحداث التي ترسلها المنصة، مثل إنشاء الحساب وإنشاء المتجر ونشره. نسجل النقرات والإجراءات الأخرى لكل زائر، إلا إذا أرسل متصفحه إشارة التحكم العالمي بالخصوصية (Global Privacy Control).</p>
    <p>لا يستخدم هذا القياس ملفات تعريف ارتباط، ولا يخزن شيئاً على جهاز الزائر، ولا يحتفظ بعناوين IP، ولا يحدد هوية الزوار. تُحفظ البيانات التفصيلية لمدة 90 يوماً والملخصات اليومية لمدة سنة. تجمع Lovable هذه البيانات لنا؛ وتوضح <a href="https://lovable.dev/privacy">سياسة خصوصية Lovable</a> كيفية تعاملها معها.</p>
    <p>يضع مزود الاستضافة ملف تعريف ارتباط واحداً ضرورياً تماماً لضمان تحميل جميع صفحاتك من النسخة نفسها من الموقع. لا يحتوي على معلومات عنك وتنتهي صلاحيته خلال 7 أيام.</p>
    <p>تستخدم المنصة Stripe لخدمات الدفع. قد ترسل مكتبة Stripe إشارات عن خصائص الجهاز ونشاط المستخدم إلى Stripe لمنع الاحتيال حتى قبل بدء الدفع، وقد تحمل أدوات تحقق إضافية. تتعامل Stripe مع بيانات الدفع وفق <a href="https://stripe.com/legal/privacy-center">معلومات الخصوصية الخاصة بها</a>؛ وهذا منفصل عن إحصاءات الزيارة المذكورة أعلاه.</p>
  </div> : <div>
    <p>We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and does not identify you.</p>
    <p>Measurement includes pages visited, where visitors came from, country, browser, operating system, device type, time on page, page loading speed, errors, clicks and events sent by the platform, such as account creation, store creation and store publication. We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal.</p>
    <p>This measurement uses no cookies, stores nothing on the visitor's device, does not keep IP addresses and does not identify visitors. Detailed data is kept for 90 days and daily summaries for a year. Lovable collects this data for us. <a href="https://lovable.dev/privacy">Lovable's privacy policy</a> explains how it handles it.</p>
    <p>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</p>
    <p>The platform uses Stripe for payment services. Stripe's library may transmit device characteristics and user activity signals to Stripe for fraud prevention even before payment starts, and may load additional verification tools. Stripe handles payment information according to <a href="https://stripe.com/legal/privacy-center">its privacy information</a>. This is separate from the visit statistics described above.</p>
  </div>;
}