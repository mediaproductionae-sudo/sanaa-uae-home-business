import { supabase } from '@/integrations/supabase/client';
import { validateAttachment, type ProfileDraft } from './schema';
// Applied owner-scoped RPCs; the generated client carries the current account JWT.
// The caller's JWT and the server RPC enforce ownership; no privileged key.
const db=supabase;
export type ProfileRecord={draft:ProfileDraft;email:string;emailConfirmed:boolean;authPhone:string;phoneConfirmed:boolean;registeredAt:string;completedAt:string|null};
export class ProfileError extends Error {}
function fail(error:{code?:string;message?:string}|null){
 if(!error)return;
 const code=error.code||'',message=error.message||'';
 if(['PGRST202','42P01','42883'].includes(code))throw new ProfileError('تحتاج المنصة إلى تفعيل إعدادات الملف الشخصي على الخادم.');
 if(/email_not_verified/.test(message))throw new ProfileError('أكّد بريدك الإلكتروني أولاً.');
 if(/seller_required|not_active/.test(message))throw new ProfileError('يلزم حساب بائع نشط للوصول إلى هذه البيانات.');
 if(/avatar_changed/.test(message))throw new ProfileError('تغيرت الصورة في جلسة أخرى. حدّث الصفحة قبل الحذف.');
 if(/invalid_profile|invalid_bank|invalid_document|avatar_removed/.test(message))throw new ProfileError('راجع الحقول والمرفقات قبل الحفظ.');
 throw new ProfileError('تعذّر تنفيذ العملية. حاول مرة أخرى.');
}
export async function loadProfile():Promise<ProfileRecord>{const {data,error}=await db.rpc('sanaa_seller_personal_get');fail(error);if(!data||typeof data!=='object'||Array.isArray(data)||!('draft' in data))throw new ProfileError('تعذّر تحميل الملف الشخصي.');return data as unknown as ProfileRecord;}
export async function saveProfile(draft:ProfileDraft,complete:boolean):Promise<ProfileRecord>{const {data,error}=await db.rpc('sanaa_seller_personal_save',{payload:draft,complete_profile:complete});fail(error);return data as unknown as ProfileRecord;}
export async function uploadProfileFile(file:File,kind:'avatar'|'bank'){
 const problem=validateAttachment(file,kind);if(problem)throw new ProfileError(problem);
 const {data,error}=await supabase.auth.getUser();if(error||!data.user)throw new ProfileError('سجّل الدخول أولاً.');
 const ext:Record<string,string>={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf'};
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const magic=file.type==='application/pdf'?String.fromCharCode(...bytes.slice(0,5))==='%PDF-':file.type==='image/png'?bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71:file.type==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 if(!magic)throw new ProfileError('نوع الملف غير مدعوم.');
 const path=`${data.user.id}/${kind}/${crypto.randomUUID()}.${ext[file.type]}`;
 const result=await supabase.storage.from('seller-profile-private').upload(path,file,{upsert:false,contentType:file.type});
 if(result.error)throw new ProfileError('تعذّر رفع الملف إلى التخزين الآمن. تحقق من إعدادات الخادم.');
 return path;
}
export async function privateFileUrl(path:string){const {data,error}=await supabase.storage.from('seller-profile-private').createSignedUrl(path,60);if(error||!data?.signedUrl)throw new ProfileError('تعذّر فتح المرفق.');return data.signedUrl;}

// Avatar removal: the server unlinks the reference and keeps the object paths queued until Storage deletion is confirmed.
export type AvatarRemovalState={profile:ProfileRecord;pendingPaths:string[]};
export async function avatarRemovalState(action:'remove'|'pending'|'ack'='pending',path:string|null=null,expectedPath:string|null=null,cleanedPaths:string[]|null=null):Promise<AvatarRemovalState>{
 const {data,error}=await db.rpc('sanaa_seller_avatar_action',{action,...(path?{object_path:path}:{}),...(expectedPath?{expected_path:expectedPath}:{}),...(cleanedPaths?{cleaned_paths:cleanedPaths}:{})});
 fail(error);
 const result=data as unknown as Partial<AvatarRemovalState>|null;
 if(!result?.profile?.draft||!Array.isArray(result.pendingPaths))throw new ProfileError('تعذّر تأكيد إزالة الصورة الشخصية.');
 return result as AvatarRemovalState;
}
// Never reports success on its own: the pending list only shrinks after the server confirms the objects are gone.
export async function cleanRemovedAvatars(state:AvatarRemovalState):Promise<AvatarRemovalState>{
 if(!state.pendingPaths.length)return state;
 const {error}=await supabase.storage.from('seller-profile-private').remove(state.pendingPaths);if(error)return state;
 try{return await avatarRemovalState('ack',null,null,state.pendingPaths)}catch{return state}
}
