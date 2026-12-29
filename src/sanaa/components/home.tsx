// @ts-nocheck -- ported verbatim from the Codex project; original typing assumptions differ from this tsconfig.
import {JourneySection} from '@/journey/journey';
import {TrustStrip} from '@/sanaa/components/trust-strip';

import {ContentText} from '@/sanaa/components/language';
import {contentField,searchable} from '@/sanaa/lib/i18n/content';
import {useLanguage} from '@/sanaa/components/language';

import {FloatingCrafts} from '@/sanaa/components/floating-crafts';
import {visible} from '@/sanaa/lib/governance';
import {useEffect,useState} from 'react';
import {useRouter} from '@/sanaa/next-shim';
import {useDemo} from '@/sanaa/components/demo-state';
import {emirates,categories} from '@/sanaa/lib/demo-data';
import {productHref,storeHref,productImage} from '@/sanaa/lib/seller-data';
import {ShoppingBag,Search,ArrowUpLeft,Heart,MapPin,ShieldCheck,Leaf,Menu,SlidersHorizontal,Check,ChevronLeft} from 'lucide-react';

function BrandPattern({className=''}:{className?:string}){const {t:_t,language}=useLanguage();return <svg className={`brand-pattern ${className}`} viewBox="0 0 480 160" preserveAspectRatio="xMidYMid meet" fill="none" aria-hidden="true">
<path fill="#00bda5" d="M0 0h120v160H0z"/><path fill="#372031" d="M120 0h120v160H120z"/><path fill="#ffa400" d="M240 0h120v160H240z"/><path fill="#b73049" d="M360 0h120v160H360z"/>
<path d="M24 160V82a36 36 0 0 1 72 0v78" fill="#46a85c"/><path d="M42 160V96a18 18 0 0 1 36 0v64" fill="#ffd336"/>
<path d="M180 160V74m0 48-34-34m34 13 34-34" stroke="#00bda5" strokeWidth="5"/>
<g fill="#ff4d6b"><ellipse cx="180" cy="38" rx="14" ry="27"/><ellipse cx="180" cy="38" rx="14" ry="27" transform="rotate(60 180 38)"/><ellipse cx="180" cy="38" rx="14" ry="27" transform="rotate(120 180 38)"/></g><circle cx="180" cy="38" r="9" fill="#ffd336"/>
<path d="M260 34h80m-80 30h80m-80 30h80m-80 30h80" stroke="#372031" strokeWidth="10"/><path d="M274 0v160m52-160v160" stroke="#ff4d6b" strokeWidth="5"/>
<g fill="#ff4d6b"><path d="M382 40a14 14 0 0 1 28 0zm40 0a14 14 0 0 1 28 0zM382 78a14 14 0 0 1 28 0zm40 0a14 14 0 0 1 28 0zM382 116a14 14 0 0 1 28 0zm40 0a14 14 0 0 1 28 0z"/></g>
</svg>}

export default function Home(){const {t:_t,language}=useLanguage();
 const [query,setQuery]=useState(''),[emirate,setEmirate]=useState(emirates[0]),[category,setCategory]=useState('الكل'),[notice,setNotice]=useState('');
 const {state,toggleFavorite}=useDemo();const favorites=state.favorites;const products=state.products.filter(p=>visible(state,p));const router=useRouter();
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(t)},[notice]);
 const filtered=products.filter(p=>(category==='الكل'||p.category===category)&&(emirate===emirates[0]||p.emirate===emirate)&&(searchable(p)+' '+searchable(state.stores.find(s=>s.id===p.storeId)||{name:p.store,description:''})+' '+_t(p.category)+' '+p.category).toLocaleLowerCase().includes(query.trim().normalize('NFKC').toLocaleLowerCase()));
 const favorite=toggleFavorite;

 return <>
 <main id="main" className="home-with-crafts"><FloatingCrafts/><div className="hero-stage"><section className="hero wrap"><div className="hero-copy"><div className="eyebrow"><span/>{_t(" صُنِع هنا. بكل حب.")}</div><h1>{_t("من بيوت الإمارات،")}<br/>{_t("إلى ")}<em>{_t("قلب بيتك.")}</em></h1><p>{_t("وراء كل منتج حكاية، ووراء كل حكاية شغف. ")}<br/>{_t("اكتشف منتجات وخدمات منزلية بروح إماراتية،")}<br className="desktop"/>{_t(" وادعم أحلاماً تبدأ من البيت.")}</p><a className="primary" href="/products/">{_t("اكتشف رزقنا ")}<ArrowUpLeft size={19}/></a><div className="hero-note"><span className="color-stitches" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/></span>{_t(" سبع إمارات. وشغف يجمعنا.")}</div></div><div className="hero-art"><BrandPattern className="hero-pattern"/><img className="hero-image" src="/images/uae-craft-heritage.png" alt={_t("مشهد مستوحى من الحضارة الإماراتية يجمع السدو والسلال والفخار والدلة وعمارة البراجيل")} fetchPriority="high"/><div className="floating-card"><span className="floating-icon"><Leaf size={25}/></span><div><strong>{_t("أشياء تصنع الفرق")}</strong><small>{_t("صُنعت بشغف، واختيرت بعناية")}</small></div></div><span className="vertical-label">{_t("حكايات تستحق أن تُكتشف")}</span></div></section></div>
 <section className="search-section wrap" aria-label={_t("البحث")}><form className="search-box" onSubmit={e=>{e.preventDefault();router.push(`/products/?q=${encodeURIComponent(query)}&emirate=${encodeURIComponent(emirate)}`)}}><label className="search-input"><Search size={22}/><input aria-label={_t("ابحث عن منتج أو متجر")} placeholder={_t("عمّ تبحث في رزقنا اليوم؟")} value={query} onChange={e=>setQuery(e.target.value)} list="suggestions"/><datalist id="suggestions">{categories.slice(1).map(c=><option key={c} value={c}/>)}</datalist></label><label className="emirate"><MapPin size={19}/><select aria-label={_t("اختر الإمارة")} value={emirate} onChange={e=>setEmirate(e.target.value)}>{emirates.map(e=><option key={e} value={e}>{_t(e)}</option>)}</select></label><button className="primary" type="submit">{_t("لنكتشف معاً ")}<ArrowUpLeft size={18}/></button></form><div className="search-hint">{_t("من كل إمارة، حكاية مختلفة ")}<span>{_t("أبوظبي · دبي · الشارقة · عجمان · أم القيوين · رأس الخيمة · الفجيرة")}</span></div></section>
 <section className="discover wrap section" id="discover"><div className="section-heading"><div><div className="eyebrow muted">{_t("اختيارات لها روح")}</div><h2>{_t("لكل شغف، مكان في رزقنا")}</h2></div><button className="text-button" onClick={()=>{setCategory('الكل');setEmirate(emirates[0]);setQuery('');router.push('/products/')}}>{_t("كل الاختيارات ")}<ArrowUpLeft size={18}/></button></div><div className="filters" aria-label={_t("التصنيفات")}>{categories.map((c,i)=><button key={c} aria-pressed={category===c} className={category===c?'chip active':'chip'} onClick={()=>setCategory(c)}>{i===0&&<SlidersHorizontal size={15}/>} {_t(c)}</button>)}</div><div className="products" aria-live="polite">{filtered.map(p=><article className="product" key={p.id}><div className="product-image"><button className="image-button" onClick={()=>router.push(productHref(p.id))} aria-label={_t(`تفاصيل ${contentField(p,'name',language)}`)}><img src={productImage(p)} alt={_t(contentField(p,'name',language))} loading="lazy"/></button><button className={favorites.includes(p.id)?'favorite selected':'favorite'} aria-label={_t(`حفظ ${contentField(p,'name',language)}`)} aria-pressed={favorites.includes(p.id)} onClick={()=>favorite(p.id)}><Heart size={18} fill={favorites.includes(p.id)?'currentColor':'none'}/></button><span className="product-category">{_t(p.category)}</span></div><div className="product-store"><span><ContentText item={state.stores.find(s=>s.id===p.storeId)||{name:p.store,description:''}}/></span><span><MapPin size={12}/>{_t(p.emirate)}</span></div><button className="product-title" onClick={()=>router.push(productHref(p.id))}><ContentText item={p} field="name"/></button><div className="product-bottom"><span><strong>{_t(p.price)}</strong>{_t(" د.إ ")}</span><button className="round-arrow" aria-label={_t(`عرض ${contentField(p,'name',language)}`)} onClick={()=>router.push(productHref(p.id))}><ArrowUpLeft size={17}/></button></div></article>)}</div>{filtered.length===0&&<div className="empty"><Search/><h3>{_t("لم نجد نتائج لهذا الاختيار")}</h3><p>{_t("جرّب إمارة أو تصنيفاً آخر، أو امسح البحث.")}</p><button className="primary" onClick={()=>{setQuery('');setCategory('الكل');setEmirate(emirates[0])}}>{_t("عرض جميع الاختيارات")}</button></div>}</section>
 <section className="stores-section" id="stores"><div className="wrap section"><div className="section-heading"><div><div className="eyebrow muted">{_t("قريبون منك، بشغفهم")}</div><h2>{_t("متاجر صغيرة. أحلام كبيرة.")}</h2></div><span className="section-caption">{_t("مشاريع محلية، تلهم حكايات الغد")}</span></div><div className="stores">{products.slice(0,3).map((p,i)=><button className="store-card" key={p.id} onClick={()=>router.push(storeHref(p.storeId))}><span className={`store-avatar avatar-${i}`}>{_t(['ط','د','أ'][i])}</span><div><h3><ContentText item={state.stores.find(s=>s.id===p.storeId)||{name:p.store,description:''}}/></h3><p>{_t(p.category)} <span>·</span> {_t(p.emirate)}</p><small><ShieldCheck size={14}/>{_t(" ملف المتجر")}</small></div><ChevronLeft size={19}/></button>)}</div></div></section>
 <JourneySection/>
 <TrustStrip/>
 <section className="cta wrap"><span className="cta-color-band" aria-hidden="true"/><div><div className="eyebrow">{_t("لكل شغف مكان")}</div><h2>{_t("صَنْعتك تستحق أن تُكتشف.")}</h2><p>{_t("حوّل شغفك إلى حكاية تصل إلى كل بيت.")}</p></div><button className="primary" onClick={()=>router.push('/register/?role=seller')}>{_t("ابدأ حكايتك معنا ")}<ArrowUpLeft size={19}/></button></section>
 </main>
 {notice&&<div className="toast" role="status"><Check size={18}/>{_t(notice)}</div>}
 </>
}
