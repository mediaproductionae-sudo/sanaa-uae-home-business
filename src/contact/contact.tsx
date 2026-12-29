import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Copy,Check,Mail,Headphones,Store,Handshake,Newspaper,ShieldCheck} from 'lucide-react';
import {useLanguage} from '@/sanaa/components/language';
import {Link} from '@/sanaa/next-shim';
import './contact.css';
const EMAIL='support@rezqna.ae';
const sections=[
 {id:'support',Icon:Headphones,title:'الدعم والطلبات',body:'للاستفسار عن طلبك أو متابعة مشكلة، أرفق رقم الطلب واسم المتجر.',subject:'مساعدة في طلب'},
 {id:'sellers',Icon:Store,title:'الانضمام كبائع',body:'للاستفسار عن إنشاء متجر أو استكمال بيانات مشروعك على رزقنا.',subject:'الانضمام إلى رزقنا'},
 {id:'partners',Icon:Handshake,title:'الشراكات',body:'لمؤسسات التوصيل ومقدمي الخدمات والراغبين في التعاون مع المنصة.',subject:'استفسار شراكة'},
 {id:'press',Icon:Newspaper,title:'الصحافة والإعلام',body:'للاستفسارات الإعلامية والتعريف بمنصة رزقنا وأصحاب المشاريع المنزلية.',subject:'استفسار إعلامي'},
] as const;
export function ContactPage(){
 const {t,language}=useLanguage();const [copyStatus,setCopyStatus]=useState<'idle'|'copied'|'error'>('idle');const emailRef=useRef<HTMLAnchorElement>(null);const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{document.title=t('تواصل مع رزقنا')+' | '+(language==='ar'?'رزقنا':'Rezqna')},[language,t]);
 useEffect(()=>{if(copyStatus!=='copied')return;const timer=setTimeout(()=>setCopyStatus('idle'),4000);return()=>clearTimeout(timer)},[copyStatus]);
 const copyEmail=async()=>{try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(EMAIL);if(mounted.current)setCopyStatus('copied')}catch{if(!mounted.current)return;setCopyStatus('error');emailRef.current?.focus();const selection=window.getSelection();if(selection&&emailRef.current){const range=document.createRange();range.selectNodeContents(emailRef.current);selection.removeAllRanges();selection.addRange(range)}}};
 return <main id="main" className="contact-page"><div className="contact-wrap"><Link href="/" className="contact-back"><ArrowRight size={19} aria-hidden="true"/>{t('العودة للرئيسية')}</Link><div className="contact-intro"><h1>{t('تواصل مع رزقنا')}</h1><p>{t('للاستفسارات والدعم والشراكات، يسعدنا تواصلك.')}</p></div>
 <section className="contact-email-card" aria-labelledby="contact-email-title"><div className="contact-email-label"><Mail size={30} aria-hidden="true"/><h2 id="contact-email-title">{t('البريد الإلكتروني')}</h2></div><a ref={emailRef} className="contact-email-address" dir="ltr" lang="en" href={'mailto:'+EMAIL}>{EMAIL}</a><p>{t('اختر عنواناً واضحاً لرسالتك لمساعدتنا على توجيهها للفريق المناسب.')}</p><div className="contact-email-actions"><a className="contact-mail-button" href={'mailto:'+EMAIL}><Mail size={21} aria-hidden="true"/>{t('مراسلتنا')}</a><button type="button" className="contact-copy-button" onClick={()=>void copyEmail()}>{copyStatus==='copied'?<Check size={21} aria-hidden="true"/>:<Copy size={21} aria-hidden="true"/>}{t(copyStatus==='copied'?'تم نسخ البريد':'نسخ البريد')}</button></div><p className="contact-copy-status" role="status" aria-live="polite">{copyStatus==='error'?t('تعذّر النسخ التلقائي. يمكنك تحديد البريد ونسخه يدوياً.'):copyStatus==='copied'?t('تم نسخ عنوان البريد الإلكتروني.'):'\u00a0'}</p></section>
 <div className="contact-topics">{sections.map(({id,Icon,title,body,subject})=><section key={id} className="contact-topic" aria-labelledby={'contact-'+id}><div className="contact-topic-heading"><Icon size={33} strokeWidth={1.7} aria-hidden="true"/><h2 id={'contact-'+id}>{t(title)}</h2></div><p>{t(body)}</p><a href={`mailto:${EMAIL}?subject=${encodeURIComponent(t(subject))}`}>{t('راسلنا بعنوان')} «{t(subject)}»</a></section>)}</div>
 <aside className="contact-privacy"><ShieldCheck size={27} aria-hidden="true"/><p>{t('حفاظاً على خصوصيتك، لا ترسل كلمات المرور أو بيانات البطاقات البنكية عبر البريد.')}</p></aside></div></main>;
}
