import {useEffect, useState} from 'react';
import {ArrowRight, ChevronDown, Mail} from 'lucide-react';
import {Link} from '@/sanaa/next-shim';
import {useLanguage} from '@/sanaa/components/language';
import {businessTermsContent} from './content';
import '@/about/about.css';
import '@/terms/terms.css';
import './business-terms.css';

function BusinessTermsText({text}: {text: string}) {
  return <>{text.split(/(\*\*[^*]+\*\*|JEBEL AL RIZQ PORTAL|support@rezqna\.ae)/).map((part, index) => part.startsWith('**') && part.endsWith('**') ? <strong key={index}><BusinessTermsText text={part.slice(2, -2)}/></strong> : part === 'JEBEL AL RIZQ PORTAL' ? <bdi key={index} dir="ltr" lang="en">{part}</bdi> : part === 'support@rezqna.ae' ? <a key={index} dir="ltr" lang="en" href="mailto:support@rezqna.ae">{part}</a> : part)}</>;
}

export function BusinessTermsPage() {
  const {language, t} = useLanguage();
  const [open, setOpen] = useState<string | null>(null);
  const title = language === 'ar' ? 'شروط الأعمال للبائعين' : 'Business Terms for Sellers';
  const date = new Intl.DateTimeFormat(language === 'ar' ? 'ar-AE' : 'en-AE', {day:'numeric', month:'long', year:'numeric', timeZone:'Asia/Dubai'}).format(new Date(businessTermsContent.effectiveDate + 'T00:00:00Z'));
  useEffect(() => {document.title = title + ' | ' + (language === 'ar' ? 'رزقنا' : 'Rezqna')}, [language, title]);
  return <main id="main" className="about-page terms-page business-terms-page"><div className="about-wrap">
    <Link href="/" className="about-back"><ArrowRight size={19} aria-hidden="true"/>{t('العودة للرئيسية')}</Link>
    <header className="about-intro"><h1>{title}</h1><p>{language === 'ar' ? 'تاريخ النفاذ وآخر تحديث:' : 'Effective date and last updated:'} <time dateTime={businessTermsContent.effectiveDate}>{date}</time></p></header>
    {businessTermsContent.intro[language].map((text, index) => <p key={index} className="terms-intro" lang={language}><BusinessTermsText text={text}/></p>)}
    <div className="about-accordion" lang={language}>{businessTermsContent.sections.map((section, index) => {
      const content = section[language];
      return <section key={section.id} className="about-section">
        <h2><button type="button" id={'business-terms-trigger-' + section.id} aria-expanded={open === section.id} aria-controls={'business-terms-panel-' + section.id} onClick={() => setOpen(open === section.id ? null : section.id)}>
          <span>{new Intl.NumberFormat(language === 'ar' ? 'ar-AE' : 'en-AE').format(index + 1)}. {content.title}</span><ChevronDown size={22} aria-hidden="true"/>
        </button></h2>
        <div className="about-panel" id={'business-terms-panel-' + section.id} role="region" aria-labelledby={'business-terms-trigger-' + section.id} hidden={open !== section.id}>{content.paragraphs.map((text, index) => <p key={index}><BusinessTermsText text={text}/></p>)}</div>
      </section>;
    })}</div>
    <section className="terms-operator" aria-label={language === 'ar' ? 'المؤسسة المشغلة والتواصل' : 'Operator and contact'}>
      <p><strong>{language === 'ar' ? 'المؤسسة المشغلة:' : 'Operator:'}</strong> <bdi dir="ltr" lang="en">JEBEL AL RIZQ PORTAL</bdi></p>
      <p><strong>{language === 'ar' ? 'المنصة:' : 'Platform:'}</strong> {language === 'ar' ? 'رزقنا | Rezqna' : 'Rezqna'}</p>
      <div className="about-contact"><Mail size={22} aria-hidden="true"/><p>{t('للأسئلة، تواصل معنا على')} <a dir="ltr" lang="en" href="mailto:support@rezqna.ae">support@rezqna.ae</a></p></div>
    </section>
  </div></main>;
}
