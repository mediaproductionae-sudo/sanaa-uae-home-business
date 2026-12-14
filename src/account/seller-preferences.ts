import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase} from '@/integrations/supabase/client';
export async function sellerPreferences(payload:Record<string,unknown>|null=null){const {data,error}=await (supabase as unknown as SupabaseClient).rpc('sanaa_seller_preferences',{payload});if(error||!data)throw Error('تعذّر حفظ أو تحميل تفضيلات البائع من الخادم.');return data as {lowStock:number;notify:boolean;readNotifications:string[]};}
