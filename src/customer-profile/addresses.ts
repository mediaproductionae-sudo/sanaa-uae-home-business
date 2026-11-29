import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase} from '@/integrations/supabase/client';
import {emirates} from './schema';
export const addressSchema=z.object({label:z.string().trim().min(1).max(80),emirate:z.enum(emirates),region:z.string().trim().min(1).max(160),street:z.string().trim().max(160),home:z.string().trim().min(1).max(80),buildingNumber:z.string().trim().max(40)}).strict();
export type AddressDraft=z.infer<typeof addressSchema>;
export type CustomerAddress=AddressDraft&{id:string;isDefault:boolean;legacyAddress:string};
export const emptyAddress={label:'',emirate:'dubai',region:'',street:'',home:'',buildingNumber:''} satisfies AddressDraft;
const db=supabase as unknown as SupabaseClient;
export async function addressRequest(action:'list'|'save'|'default'|'delete',id:string|null=null,payload:AddressDraft|null=null,makeDefault=false):Promise<CustomerAddress[]>{
 if(action==='save')payload=addressSchema.parse(payload);
 const {data,error}=await db.rpc('sanaa_customer_addresses',{action,address_id:id,payload,make_default:makeDefault});
 if(error){if(['PGRST202','42883','42P01'].includes(error.code))throw Error('يلزم تفعيل إدارة عناوين التوصيل على الخادم.');if(error.message.includes('address_not_found'))throw Error('العنوان غير متاح. حدّث القائمة وحاول مجدداً.');if(error.message.includes('contact_not_verified'))throw Error('أكمل تأكيد البريد والهاتف أولاً.');throw Error('تعذّر تنفيذ العملية. حاول مرة أخرى.');}
 if(!Array.isArray(data))throw Error('تعذّر تحميل عناوين التوصيل.');return data;
}
