import {useEffect, useState} from 'react';
import {ArrowRight, ChevronDown, Mail} from 'lucide-react';
import {Link} from '@/sanaa/next-shim';
import {useLanguage} from '@/sanaa/components/language';
import {termsContent} from './content';
import '@/about/about.css';
import './terms.css';

export function TermsPage() {
  const {language, t} = useLanguage();
  const [open, setOpen] = useState<string | null>(null);
  const [introBefore, introAfter] = termsContent.intro[language].split('JEBEL AL RIZQ PORTAL');
  const title = language === 'ar' ? 'الشروط والأحكام' : 'Terms and Conditions';
  const date = new Intl.DateTimeFormat(language === 'ar' ? 'ar-AE' : 'en-AE', {day:'numeric', month:'long', year:'numeric', timeZone:'Asia/Dubai'}).format(new Date(termsContent.effectiveDate + 'T00:00:00Z'));
  useEffect(() => {document.title = title + ' | ' + (language === 'ar' ? 'رزقنا' : 'Rezqna')}, [language, title]);
  return <main id="main" className="about-page terms-page"><div className="about-wrap">
    <Link href="/" className="about-back"><ArrowRight size={19} aria-hidden="true"/>{t('العودة للرئيسية')}</Link>
    <header className="about-intro"><h1>{title}</h1><p>{language === 'ar' ? 'تاريخ النفاذ وآخر تحديث:' : 'Effective date and last updated:'} <time dateTime={termsContent.effectiveDate}>{date}</time></p></header>
    <p className="terms-intro" lang={language}>{introBefore}<bdi dir="ltr" lang="en">JEBEL AL RIZQ PORTAL</bdi>{introAfter}</p>
    <div className="about-accordion" lang={language}>{termsContent.sections.map((section, index) => {
      const content = section[language];
      return <section key={section.id} className="about-section">
        <h2><button type="button" id={'terms-trigger-' + section.id} aria-expanded={open === section.id} aria-controls={'terms-panel-' + section.id} onClick={() => setOpen(open === section.id ? null : section.id)}>
          <span>{new Intl.NumberFormat(language === 'ar' ? 'ar-AE' : 'en-AE').format(index + 1)}. {content.title}</span><ChevronDown size={22} aria-hidden="true"/>
        </button></h2>
        <div className="about-panel" id={'terms-panel-' + section.id} role="region" aria-labelledby={'terms-trigger-' + section.id} hidden={open !== section.id}><p>{content.body}</p></div>
      </section>;
    })}</div>
    <section className="terms-operator" aria-label={language === 'ar' ? 'المؤسسة المشغلة والتواصل' : 'Operator and contact'}>
      <p><strong>{language === 'ar' ? 'المؤسسة المشغلة:' : 'Operator:'}</strong> <bdi lang="en">JEBEL AL RIZQ PORTAL</bdi></p>
      <p><strong>{language === 'ar' ? 'المنصة:' : 'Platform:'}</strong> {language === 'ar' ? 'رزقنا | Rezqna' : 'Rezqna'}</p>
      <div className="about-contact"><Mail size={22} aria-hidden="true"/><p>{t('للأسئلة، تواصل معنا على')} <a dir="ltr" lang="en" href="mailto:support@rezqna.ae">support@rezqna.ae</a></p></div>
    </section>
  </div></main>;
}
