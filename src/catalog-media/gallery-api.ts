import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase} from '@/integrations/supabase/client';
import {imageUrls,mediaBucket,prepareCatalogImage} from './api';
export type ProductGalleryImage={path:string;url:string};
export type ProductGalleryTarget={storeId:string;productId:string};
export const galleryLimit=8;
const db=supabase as unknown as SupabaseClient;
export async function galleryRequest(target:ProductGalleryTarget,action:'list'|'add'|'primary'|'remove'='list',path:string|null=null):Promise<string[]>{
 const {data,error}=await db.rpc('sanaa_product_gallery',{store_uuid:target.storeId,product_uuid:target.productId,action,object_path:path});
 if(error){
  if(['PGRST202','42883'].includes(error.code))throw Error('يلزم تفعيل معرض صور المنتج على الخادم.');
  if(error.message?.includes('gallery_full'))throw Error('الحد الأقصى ثماني صور لكل منتج.');
  if(error.message?.includes('image_not_found'))throw Error('الصورة لم تعد موجودة. حدّث المعرض.');
  if(error.code==='42501')throw Error('لا يمكنك إدارة صور هذا المنتج.');
  throw Error('تعذّر تحديث معرض المنتج على الخادم. حاول مجدداً.');
 }
 if(!Array.isArray(data)||data.some(p=>typeof p!=='string'))throw Error('تعذّر قراءة معرض المنتج من الخادم.');
 return data;
}
export async function loadProductGallery(target:ProductGalleryTarget):Promise<ProductGalleryImage[]>{
 const paths=await galleryRequest(target);const urls=await imageUrls(paths).catch(()=>new Map<string,string>());
 return paths.map(path=>({path,url:urls.get(path)||''}));
}
export async function uploadProductGalleryImage(file:File,target:ProductGalleryTarget):Promise<void>{
 // Check deployed support and capacity before uploading. Never fall back to the old replacing RPC.
 const paths=await galleryRequest(target);if(paths.length>=galleryLimit)throw Error('الحد الأقصى ثماني صور لكل منتج.');
 const blob=await prepareCatalogImage(file);
 const slot=await db.rpc('sanaa_upload_slot',{store_uuid:target.storeId});if(slot.error)throw Error('تعذّر بدء رفع الصورة. حاول مجدداً.');
 const path=`${target.storeId}/product-${crypto.randomUUID()}.webp`;
 const uploaded=await supabase.storage.from(mediaBucket).upload(path,blob,{contentType:'image/webp',upsert:false});
 if(uploaded.error)throw Error('تعذّر رفع الصورة إلى التخزين السحابي.');
 try{await galleryRequest(target,'add',path)}catch(error){await supabase.storage.from(mediaBucket).remove([path]).catch(()=>{});throw error}
}
export async function cleanupProductImage(path:string):Promise<boolean>{
 try{const {error}=await supabase.storage.from(mediaBucket).remove([path]);return !error}catch{return false}
}
export async function removeProductGalleryImage(target:ProductGalleryTarget,path:string):Promise<{cleanupPending:boolean}>{
 await galleryRequest(target,'remove',path);
 return {cleanupPending:!await cleanupProductImage(path)};
}
