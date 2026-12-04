import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase} from '@/integrations/supabase/client';
export async function deleteOwnCustomerAccount(accountType:'customer'|'seller'='customer'){
 const {data,error}=await (supabase as unknown as SupabaseClient).rpc(accountType==='seller'?'sanaa_seller_account_delete':'sanaa_customer_account_delete',{confirmation:'DELETE'});
 if(error){
  if(['PGRST202','42883','42P01'].includes(error.code))throw Error('يلزم تفعيل حذف الحساب على الخادم.');
  if(error.message.includes('account_has_history'))throw Error('حسابك مرتبط بطلبات أو شكاوى أو تقييمات. تواصل مع الدعم لمعالجة حذف الحساب مع حفظ السجلات المطلوبة.');
  if(error.message.includes('seller_has_stores'))throw Error('حسابك مرتبط بمتاجر. تواصل مع الدعم لمعالجة حذف الحساب دون فقد السجلات المرتبطة.');
  if(error.message.includes('seller_account_required'))throw Error('لا يمكن حذف هذا الحساب من واجهة البائع. تواصل مع الدعم.');
  if(error.message.includes('customer_only_required'))throw Error('هذا الحساب مرتبط بصلاحيات أخرى. تواصل مع الدعم لحذفه.');
  if(error.message.includes('account_linked_data')||error.code==='23503')throw Error('توجد بيانات مرتبطة بالحساب تحتاج مراجعة الدعم قبل الحذف. لم يتم حذف الحساب.');
  throw Error('تعذّر تأكيد نتيجة حذف الحساب. حدّث الصفحة للتحقق أو تواصل مع الدعم.');
 }
 if(data?.deleted!==true)throw Error('تعذّر تأكيد حذف الحساب. حدّث الصفحة للتحقق قبل المحاولة مجدداً.');
}
