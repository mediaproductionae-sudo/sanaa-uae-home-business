import {useEffect,useRef,useState} from 'react';
import {ImageOff,Plus,Star,Trash2,Upload} from 'lucide-react';
import {useDemo} from '@/sanaa/components/demo-state';
import {useLanguage} from '@/sanaa/components/language';
import {cleanupProductImage,galleryLimit,galleryRequest,loadProductGallery,removeProductGalleryImage,uploadProductGalleryImage,type ProductGalleryImage,type ProductGalleryTarget} from './gallery-api';
import './gallery.css';
export function ProductGalleryEditor({target,onChanged,onError,onBusy}:{target?:ProductGalleryTarget;onChanged:(images:ProductGalleryImage[])=>void;onError:(message:string)=>void;onBusy:(busy:boolean)=>void}){
 const {t}=useLanguage();const {refreshCatalog}=useDemo();const [images,setImages]=useState<ProductGalleryImage[]>([]),[ready,setReady]=useState(false),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState(''),[pending,setPending]=useState<string[]>([]);
 const input=useRef<HTMLInputElement>(null),lock=useRef(false),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[]);
 const storeId=target?.storeId,productId=target?.productId;
 useEffect(()=>{let active=true;setReady(false);setImages([]);setError('');setLoading(false);if(!storeId||!productId)return;setLoading(true);void loadProductGallery({storeId,productId}).then(items=>{if(active){setImages(items);setReady(true)}}).catch(e=>{if(active)setError((e as Error).message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[storeId,productId]);
 const reload=async()=>{if(!target)return;const items=await loadProductGallery(target);if(live.current){setImages(items);setReady(true);onChanged(items)};await refreshCatalog()};
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');onError('');onBusy(true);try{await action()}catch(e){if(live.current)setError((e as Error).message)}finally{lock.current=false;if(live.current){setBusy(false);setProgress('')}onBusy(false)}};
 const upload=async(files:File[])=>{
  if(!target||!files.length)return;
  if(files.length+images.length>galleryLimit){setError('الحد الأقصى ثماني صور لكل منتج.');return}
  await run(async()=>{let saved=0;const failures:string[]=[];
   for(const [index,file] of files.entries()){
    if(live.current)setProgress(`${t('جارٍ رفع الصور:')} ${index+1} / ${files.length}`);
    try{await uploadProductGalleryImage(file,target);saved++}catch(e){failures.push(`${file.name}: ${t((e as Error).message)}`)}
   }
   try{await reload()}catch(e){failures.push(t('تعذّر تحديث المعاينة. الصور التي اكتمل رفعها محفوظة على الخادم.'))}
   if(saved)onError(`${t('تم رفع الصور وحفظها سحابياً:')} ${saved}`);
   if(failures.length&&live.current)setError(failures.join('\n'));
  });
 };
 return <section className="product-gallery-editor" aria-label={t('صور المنتج')} aria-busy={busy||loading}>
  <div className="pge-heading"><h3>{t('صور المنتج')}</h3><span>{images.length} / {galleryLimit}</span></div>
  <input ref={input} className="pge-input" type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label={t('إضافة صور للمنتج')} disabled={!target||!ready||busy||loading||images.length>=galleryLimit} onChange={e=>{const files=Array.from(e.currentTarget.files||[]);e.currentTarget.value='';void upload(files)}}/>
  <div className="pge-grid">{images.map((image,index)=><article className="pge-tile" key={image.path}>
   <div className="pge-preview">{image.url?<img src={image.url} alt={`${t('صورة المنتج')} ${index+1}`} onLoad={e=>{e.currentTarget.hidden=false}} onError={e=>{e.currentTarget.hidden=true}}/>:null}<ImageOff aria-hidden="true"/>{index===0&&<span className="pge-primary"><Star size={13}/>{t('الصورة الرئيسية')}</span>}</div>
   <div className="pge-controls"><button type="button" disabled={busy||loading||index===0} aria-label={`${t('تعيين الصورة الرئيسية')} ${index+1}`} onClick={()=>void run(async()=>{await galleryRequest(target!,'primary',image.path);await reload();onError('تم تحديث الصورة الرئيسية.');})}><Star size={16}/>{t(index===0?'رئيسية':'تعيين كرئيسية')}</button><button type="button" className="pge-remove" disabled={busy||loading} aria-label={`${t('حذف الصورة')} ${index+1}`} onClick={()=>void run(async()=>{const result=await removeProductGalleryImage(target!,image.path);if(result.cleanupPending)setPending(list=>[...new Set([...list,image.path])]);await reload();onError(result.cleanupPending?'أزيلت الصورة من المنتج؛ يلزم إعادة محاولة حذف الملف السحابي.':'تم حذف الصورة من المنتج والتخزين السحابي.');})}><Trash2 size={17}/></button></div>
  </article>)}<button type="button" className="pge-add" disabled={!target||!ready||busy||loading||images.length>=galleryLimit} onClick={()=>input.current?.click()}><Plus size={34}/><span>{t('إضافة صور')}</span></button></div>
  <p className="pge-help"><Upload size={16}/>{t(target?'اختر عدة صور PNG أو JPEG أو WebP، حتى 2 ميغابايت للصورة، وبحد أقصى 8 صور. تُرفع إلى التخزين السحابي.':'احفظ المنتج أولاً، ثم افتح تعديله لإضافة صوره إلى التخزين السحابي.')}</p>
  {(busy||loading)&&<p role="status">{progress||t('جارٍ تحميل صور المنتج…')}</p>}
  {error&&<p role="alert" className="pge-error">{t(error)}</p>}
  {images.some(i=>!i.url)&&<p role="status">{t('بعض الصور محفوظة، لكن تعذّر تحميل معاينتها. أعد تحميل الصور.')}</p>}
  {target&&<button type="button" className="seller-text-button" disabled={busy||loading} onClick={()=>void run(reload)}>{t('إعادة تحميل الصور')}</button>}
  {pending.length>0&&<div role="status" className="pge-error"><p>{t('أزيلت الصور من المنتج؛ تعذّر تنظيف بعض الملفات السحابية. أعد المحاولة.')}</p><button type="button" disabled={busy} onClick={()=>void run(async()=>{const failed:string[]=[];for(const path of pending)if(!await cleanupProductImage(path))failed.push(path);setPending(failed);if(!failed.length)onError('تم حذف الملفات السحابية المتبقية.');})}>{t('إعادة محاولة حذف الملفات')}</button></div>}
 </section>;
}
