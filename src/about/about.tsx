import {useEffect, useState} from 'react';
import {ArrowRight, ChevronDown, Mail} from 'lucide-react';
import {useLanguage} from '@/sanaa/components/language';
import {Link} from '@/sanaa/next-shim';
import './about.css';

const sections = [
  {id: 'platform', title: 'ما هي رزقنا؟', body: 'رزقنا منصة لاكتشاف المشاريع المنزلية في الإمارات ومنتجاتها. نمنح أصحاب الصنعة مساحة لعرض أعمالهم ومشاركة حكاياتهم، ونسهّل على المشترين اكتشاف المتاجر والمنتجات المحلية.'},
  {id: 'how', title: 'كيف تعمل رزقنا؟', body: 'يمكن للمشتري استكشاف المتاجر والمنتجات والتصنيفات، ومراجعة تفاصيل المنتج والمتجر قبل اختيار ما يناسبه. ويمكن للبائع إنشاء حساب واستكمال ملفه وبيانات متجره، ثم إدارة منتجاته وطلباته من مساحة البائع، وفق متطلبات الاعتماد في المنصة.'},
  {id: 'payment', title: 'الدفع', body: 'راجع طرق الدفع المتاحة والمبلغ الإجمالي وتفاصيل التوصيل في شاشة إتمام الطلب قبل تأكيده. للاستفسارات المتعلقة بالدفع أو الطلبات، تواصل معنا عبر البريد الإلكتروني وأرفق رقم الطلب إن وجد. لا ترسل بيانات بطاقتك البنكية أو كلمات المرور عبر البريد.'},
  {id: 'company', title: 'عن الشركة', body: 'رزقنا منصة تديرها مؤسسة JEBEL AL RIZQ PORTAL في دولة الإمارات العربية المتحدة، وتخدم المشاريع المنزلية والمشترين. للاستفسارات المتعلقة بالمنصة أو الشراكات، تواصل معنا عبر البريد الإلكتروني الرسمي.'},
] as const;

export function AboutPage() {
  const {t, language} = useLanguage();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {document.title = t('عن رزقنا') + ' | ' + (language === 'ar' ? 'رزقنا' : 'Rezqna')}, [language, t]);
  return <main id="main" className="about-page"><div className="about-wrap">
    <Link href="/" className="about-back"><ArrowRight size={19} aria-hidden="true"/>{t('العودة للرئيسية')}</Link>
    <header className="about-intro"><h1>{t('عن رزقنا')}</h1><p>{t('من بيوت الإمارات، بكل حب.')}</p></header>
    <div className="about-accordion">{sections.map(({id, title, body}, index) => <section className="about-section" key={id}>
      <h2><button type="button" id={'about-trigger-' + id} aria-expanded={open === id} aria-controls={'about-panel-' + id} onClick={() => setOpen(open === id ? null : id)}>
        <span>{new Intl.NumberFormat(language === 'ar' ? 'ar-AE' : 'en-AE').format(index + 1)}. {t(title)}</span><ChevronDown size={22} aria-hidden="true"/>
      </button></h2>
      <div id={'about-panel-' + id} role="region" aria-labelledby={'about-trigger-' + id} hidden={open !== id} className="about-panel"><p>{t(body)}</p>{id === 'company' && <a dir="ltr" lang="en" href="mailto:support@rezqna.ae">support@rezqna.ae</a>}</div>
    </section>)}</div>
    <div className="about-contact"><Mail size={22} aria-hidden="true"/><p>{t('للأسئلة، تواصل معنا على')} <a dir="ltr" lang="en" href="mailto:support@rezqna.ae">support@rezqna.ae</a></p></div>
  </div></main>;
}
