import type { QueryClient } from '@tanstack/react-query';
import { deliveryQuery } from './queries';
import { row,rows,text } from './schema';
import type { DeliveryRead } from './schema';
export async function loadDelivery(client:QueryClient,view:DeliveryRead['view'],platform:boolean,actorId:string,id?:string) {
 const access=row(await client.ensureQueryData(deliveryQuery({view:'access'},actorId)));
 const member=rows(access['memberships']).find(m=>m['available']===true);
 const platformAccess=access['platform']===true;
 if(platform?!platformAccess:!platformAccess&&member?.['available']!==true)return;
 await client.ensureQueryData(deliveryQuery({view:!platform&&platformAccess&&view==='dashboard'?'companies':view,page:0,filter:'all',...(id?{id}:{}),...(!platform&&!platformAccess?{company_id:text(member?.['company_id'])}:{})},actorId));
}
