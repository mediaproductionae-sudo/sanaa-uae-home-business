import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase} from '@/integrations/supabase/client';
export type CloudShopping={favorites:string[];cart:{productId:string;quantity:number}[]};
export async function shoppingRequest(payload:CloudShopping|null=null):Promise<CloudShopping>{const {data,error}=await (supabase as unknown as SupabaseClient).rpc('sanaa_shopping_state',{payload});if(error||!data||!Array.isArray(data.favorites)||!Array.isArray(data.cart))throw Error(error&&['PGRST202','42P01','42883'].includes(error.code)?'يلزم تفعيل حفظ السلة والمفضلة على الخادم.':'تعذّر مزامنة السلة والمفضلة. لم تُحفظ التغييرات.');return data;}
