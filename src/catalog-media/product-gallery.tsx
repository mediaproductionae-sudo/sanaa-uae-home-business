import {useState} from 'react';
import {ImageOff} from 'lucide-react';
import {useLanguage} from '@/sanaa/components/language';
import {contentField} from '@/sanaa/lib/i18n/content';
import {productImage,type CatalogProduct} from '@/sanaa/lib/seller-data';
import './gallery.css';
export function ProductGallery({product}:{product:CatalogProduct}){
 const {t,language}=useLanguage();const [path,setPath]=useState('');
 const images=(product.images||[]).filter(image=>image.url);const active=images.find(image=>image.path===path)||images[0];const name=contentField(product,'name',language);
 return <div className="product-detail-gallery"><div className="pdg-main"><ImageOff size={42} aria-hidden="true"/><img key={active?.url||productImage(product)} className="detail-image" src={active?.url||productImage(product)} alt={name} onError={e=>{e.currentTarget.hidden=true}}/></div>{images.length>1&&<><div className="pdg-thumbnails" role="group" aria-label={t('صور المنتج')}>{images.map((image,index)=><button key={image.path} type="button" aria-label={`${t('عرض الصورة')} ${index+1}`} aria-pressed={active?.path===image.path} onClick={()=>setPath(image.path)}><img src={image.url} alt="" loading="lazy"/></button>)}</div><p className="pdg-position" aria-live="polite">{t('الصورة')} <bdi dir="ltr">{images.findIndex(image=>image.path===active?.path)+1} / {images.length}</bdi></p></>}</div>;
}
