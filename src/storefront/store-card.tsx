import {ChevronLeft,Package} from 'lucide-react';
import {Link} from '@/sanaa/next-shim';
import {ContentText,useLanguage} from '@/sanaa/components/language';
import {contentField} from '@/sanaa/lib/i18n/content';
import {storeHref,type Store} from '@/sanaa/lib/seller-data';
import './store-card.css';
export function StoreCard({store,productCount,heading='h3'}:{store:Store;productCount:number;heading?:'h2'|'h3'}){
 const {t,language,locale}=useLanguage();const Heading=heading;const name=contentField(store,'name',language);
 return <Link className="store-card store-directory-card" href={storeHref(store.id)}>
  <span className="store-directory-avatar" aria-hidden="true"><bdi>{name.trim().charAt(0)}</bdi>{store.logo&&<img src={store.logo} alt="" loading="lazy" onLoad={e=>{e.currentTarget.hidden=false}} onError={e=>{e.currentTarget.hidden=true}}/>}</span>
  <div className="store-directory-info"><Heading className="store-directory-title"><ContentText item={store}/></Heading><p className="store-directory-meta">{t(store.category)} <span>·</span> {t(store.emirate)}</p><span className="store-directory-count"><Package size={15} aria-hidden="true"/><bdi>{new Intl.NumberFormat(locale).format(productCount)}</bdi> {t('منتجات')}</span></div>
  <span className="store-directory-open">{t('تصفّح المتجر')}<ChevronLeft className="store-directory-arrow" size={19} aria-hidden="true"/></span>
 </Link>;
}
