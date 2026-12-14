import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase} from '@/integrations/supabase/client';
const db=supabase as unknown as SupabaseClient;
export const mediaBucket='catalog-media';
export type MediaTarget={storeId:string;productId?:string;purpose:'logo'|'cover'|'product'};
export async function prepareCatalogImage(file:File):Promise<Blob>{
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size||file.size>2*1024*1024)throw Error('اختر صورة PNG أو JPEG أو WebP لا تتجاوز 2 ميغابايت.');
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());const ascii=(a:number,b:number)=>String.fromCharCode(...bytes.slice(a,b));
 if(!(file.type==='image/png'&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)||file.type==='image/jpeg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255||file.type==='image/webp'&&ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP'))throw Error('نوع الملف غير مدعوم.');
 const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();if(!image.width||!image.height||image.width>12000||image.height>12000)throw Error();const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(image.width,image.height));canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);const context=canvas.getContext('2d');if(!context)throw Error();context.drawImage(image,0,0,canvas.width,canvas.height);const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',.85));if(!blob||blob.size>2*1024*1024)throw Error();return blob}catch{throw Error('تعذّر قراءة الصورة. اختر ملف صورة صالحاً.')}finally{URL.revokeObjectURL(url)}
}
function check(error:{code?:string;message?:string}|null){if(error)throw Error(['PGRST202','42883','42P01'].includes(error.code||'')?'يلزم تفعيل حفظ الصور على الخادم.':'تعذّر حفظ الصورة على الخادم. حاول مجدداً.');}
export async function imageUrls(paths:string[]){const unique=[...new Set(paths.filter(Boolean))];if(!unique.length)return new Map<string,string>();const {data,error}=await supabase.storage.from(mediaBucket).createSignedUrls(unique,3600);if(error||data?.some(x=>x.error||!x.signedUrl))throw Error('تعذّر تحميل الصور المحفوظة.');return new Map((data||[]).filter(x=>x.path&&x.signedUrl).map(x=>[x.path!,x.signedUrl]));}
export async function uploadCatalogImage(file:File,target:MediaTarget){
 const blob=await prepareCatalogImage(file);const slot=await db.rpc('sanaa_upload_slot',{store_uuid:target.storeId});check(slot.error);
 const path=`${target.storeId}/${target.purpose}-${crypto.randomUUID()}.webp`;
 const result=await supabase.storage.from(mediaBucket).upload(path,blob,{contentType:'image/webp',upsert:false});check(result.error);
 const reg=await db.rpc('sanaa_catalog_image_attach',{store_uuid:target.storeId,product_uuid:target.productId||null,purpose:target.purpose,object_path:path});
 if(reg.error){await supabase.storage.from(mediaBucket).remove([path]).catch(()=>{});check(reg.error)}
 let url='';try{url=(await imageUrls([path])).get(path)||''}catch{}
 return {path,url};
}
export async function removeCatalogImage(target:MediaTarget,path:string){
 const {error}=await db.rpc('sanaa_catalog_image_remove',{store_uuid:target.storeId,product_uuid:target.productId||null,purpose:target.purpose,object_path:path});check(error);
 // Remove the unreferenced object if possible; a transient cleanup failure must not undo the confirmed unlink.
 await supabase.storage.from(mediaBucket).remove([path]).catch(()=>{});
}
