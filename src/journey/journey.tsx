import {useEffect, useId, useRef, useState, type KeyboardEvent} from 'react';
import {Store, Package, Search, Truck, Sprout} from 'lucide-react';
import {useLanguage} from '@/sanaa/components/language';
import './journey.css';

const steps = [
  {Icon:Store, title:'ابدأ حكايتك', description:'عرّفنا بمشروعك وجهّز بيانات متجرك.', role:'لصاحب الصنعة', caption:'هوية صغيرة… لحكاية كبيرة.', detail:'حسابك، بيانات مشروعك، ومستندات نشاطك.'},
  {Icon:Package, title:'اعرض صنعة يدك', description:'صور واضحة، تفاصيل دقيقة، وسعر معلن.', role:'لصاحب الصنعة', caption:'تفاصيل تليق بصنعتك.', detail:'منتجات تعبّر عنك، قبل أن تصل إلى الآخرين.'},
  {Icon:Search, title:'خلّ الحكاية توصل', description:'المشتري يكتشف متجرك ويختار ما يناسبه.', role:'للمشتري', caption:'صنعتك تلاقي ناسها.', detail:'اكتشاف محلي، وخيارات أقرب إلى ذوقهم.'},
  {Icon:Truck, title:'جهّزها بكل عناية', description:'تابع التجهيز والتسليم حسب خيارات الطلب.', role:'رحلة الطلب', caption:'من يدك… لبابهم.', detail:'تجهيز وتسليم، وفق الخيارات المتاحة للطلب.'},
  {Icon:Sprout, title:'كبّر حكايتك', description:'تعلّم من التقييمات وطوّر التجربة خطوة بخطوة.', role:'معاً نكبر', caption:'كل تجربة تفتح حكاية.', detail:'تقييمات وتعلّم، وتجربة تتحسّن معك.'},
] as const;
const STEP_DURATION = 6000;

export function JourneySection() {
  const {language, t} = useLanguage();
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [inView, setInView] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const root = useRef<HTMLElement>(null);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const hoverFrame = useRef<number | null>(null);
  const captionId = useId();
  const titleId = useId();
  const animate = playing && inView && tabVisible && !reducedMotion;
  const current = steps[selected] ?? steps[0];

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const compact = window.matchMedia('(max-width:620px)');
    const updateMotion = () => {setReducedMotion(motion.matches); if (motion.matches) setPlaying(false)};
    const updateNarrow = () => setNarrow(compact.matches);
    const updateVisibility = () => setTabVisible(!document.hidden);
    updateMotion(); updateNarrow(); updateVisibility();
    motion.addEventListener('change', updateMotion);
    compact.addEventListener('change', updateNarrow);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      motion.removeEventListener('change', updateMotion);
      compact.removeEventListener('change', updateNarrow);
      document.removeEventListener('visibilitychange', updateVisibility);
      if (hoverFrame.current !== null) cancelAnimationFrame(hoverFrame.current);
    };
  }, []);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    if (!('IntersectionObserver' in window)) {setInView(true);return}
    const observer = new IntersectionObserver(([entry]) => setInView(!!entry && entry.isIntersecting && entry.intersectionRatio >= 0.25), {threshold:[0,0.25]});
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!animate) return;
    const timer = setTimeout(() => setSelected(index => (index + 1) % steps.length), STEP_DURATION);
    return () => clearTimeout(timer);
  }, [animate, selected]);

  const select = (index: number) => {setPlaying(false);setSelected(index)};
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? steps.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : steps.length - 1)) % steps.length;
    buttons.current[next]?.focus();
    select(next);
  };

  return <section id="stories" ref={root} className="rezqna-journey wrap" aria-labelledby={titleId} data-playing={animate} data-reduced-motion={reducedMotion}>
    <div className="rj-brand-row"><div className="rj-logo"><img src="/images/rezqna-logo.svg" alt={language === 'ar' ? 'رزقنا' : 'Rezqna'} width={104} height={70} loading="lazy"/></div>
      {reducedMotion ? <span className="rj-play rj-motion-note">{t('الحركة مخفّضة حسب إعدادات جهازك')}</span> : <button type="button" className="rj-play" aria-pressed={playing} onClick={() => setPlaying(value => !value)}>
        <svg viewBox="0 0 20 20" aria-hidden="true">{playing ? <g><rect x="5" y="4" width="3" height="12" rx="1"/><rect x="12" y="4" width="3" height="12" rx="1"/></g> : <path d="M5 3l12 7-12 7Z"/>}</svg><span className="rj-play-label">{t(playing ? 'إيقاف الحركة' : 'تشغيل الحركة')}</span>
      </button>}
    </div>
    <header><p className="rj-eyebrow">{t('حكايتك تبدأ من هنا')}</p><h2 id={titleId}>{t('من صنعة بيتك…')}<br/><em>{t('إلى بيوت الإمارات.')}</em></h2><p className="rj-subtitle">{t('خمس خطوات تجمع أصحاب الصنعة بمن يقدّرها. رحلة واضحة، وتفاصيل تصنع الفرق.')}</p></header>
    <div className="rj-layout">
      <div className="rj-steps" role="group" aria-label={t('خطوات رحلة المشروع')}>
        <div className="rj-rail" aria-hidden="true"><div className="rj-rail-fill" style={narrow ? {width:`${selected / (steps.length - 1) * 100}%`} : {height:`${selected / (steps.length - 1) * 100}%`}}/></div>
        {steps.map(({Icon, title, description}, index) => <button key={title} ref={node => {buttons.current[index] = node}} type="button" className="rj-step" data-step={index} data-passed={index < selected} aria-label={`${index + 1}. ${t(title)}`} aria-pressed={index === selected} aria-current={index === selected ? 'step' : undefined} aria-controls={captionId} onClick={() => select(index)} onKeyDown={event => onKeyDown(event,index)} onPointerMove={event => {
          if (event.pointerType === 'touch' || reducedMotion) return;
          const box = event.currentTarget.querySelector<HTMLElement>('.rj-step-copy');
          if (!box) return;
          const rect = box.getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top;
          if (hoverFrame.current !== null) cancelAnimationFrame(hoverFrame.current);
          hoverFrame.current = requestAnimationFrame(() => {box.style.setProperty('--rj-mx',x+'px');box.style.setProperty('--rj-my',y+'px')});
        }}><span className="rj-number" aria-hidden="true"><bdi>{String(index + 1).padStart(2,'0')}</bdi></span><span className="rj-step-copy"><span className="rj-step-heading"><span className="rj-step-title">{t(title)}</span><span className="rj-step-icon" aria-hidden="true"><Icon/></span></span><span className="rj-step-desc">{t(description)}</span><span className="rj-timer" aria-hidden="true"/></span></button>)}
      </div>
      <div className="rj-showcase">
        <div className="rj-scene-top"><span className="rj-role">{t(narrow ? current.title : current.role)}</span><bdi className="rj-scene-counter" aria-hidden="true">{String(selected + 1).padStart(2,'0')} / 05</bdi></div>
<div className="rj-scene" data-phase={selected} aria-hidden="true">
        <div className="rj-orbit"></div><div className="rj-ground"></div>
        <div className="rj-shop"><div className="rj-shop-side"></div><div className="rj-shop-front"></div><div className="rj-shop-roof"></div><div className="rj-shop-sign" dir={language === "ar" ? "rtl" : "ltr"}>{t("صنعة من الإمارات")}</div><div className="rj-shop-door"></div><div className="rj-shop-window"><i className="rj-mini-bottle"></i><i className="rj-mini-bottle"></i><i className="rj-mini-bottle"></i></div></div>
        <div className="rj-layer" data-layer="0"><div className="rj-profile"><div className="rj-avatar"></div><div className="rj-form-line"></div><div className="rj-form-line"></div><div className="rj-form-line"></div><div className="rj-form-line"></div></div><div className="rj-seal"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-10"/></svg></div></div>
        <div className="rj-layer" data-layer="1"><div className="rj-perfume"></div><div className="rj-bag"></div><div className="rj-plate"></div></div>
        <div className="rj-layer" data-layer="2"><div className="rj-lens"></div><div className="rj-heart"></div></div>
        <div className="rj-layer" data-layer="3"><div className="rj-parcel"></div><div className="rj-truck"><div className="rj-truck-body"></div><div className="rj-truck-cab"></div><div className="rj-wheel"></div><div className="rj-wheel"></div></div></div>
        <div className="rj-layer" data-layer="4"><div className="rj-plant"><div className="rj-pot"></div><div className="rj-stem"><div className="rj-leaf"></div><div className="rj-leaf"></div></div></div><span className="rj-spark a">✦</span><span className="rj-spark b">✦</span><span className="rj-spark c">✧</span></div>
      </div>
        <div className="rj-caption" id={captionId} aria-live={animate ? 'off' : 'polite'} aria-atomic="true"><div key={selected} className="rj-caption-content rj-swap"><h3>{t(current.caption)}</h3><p>{t(current.detail)}</p></div></div>
      </div>
    </div>
    <div className="rj-footnote"><strong>{t('من بيوت الإمارات، بكل حب.')}</strong><span>{t('حكاية محلية. وخطوة أبعد.')}</span></div>
  </section>;
}
