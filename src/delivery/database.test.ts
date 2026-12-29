// ONLY disposable local PostgreSQL. No production fixtures, auth users, or writes.
import {beforeAll,afterAll,describe,it,expect} from 'vitest';
import postgres from 'postgres';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const testUrl=process.env['DELIVERY_TEST_DATABASE_URL'];
const suite=describe.skipIf(!testUrl);
const dbName=`delivery_test_${process.pid}_${Date.now()}`;
let root:ReturnType<typeof postgres>, db:ReturnType<typeof postgres>;
const admin=randomUUID(), ops=randomUUID(), dispatcher=randomUUID(), driver=randomUUID(), otherOps=randomUUID(), customer=randomUUID(), seller=randomUUID();
let storeId:string,productId:string,companyId:string,otherCompanyId:string,serviceId:string,contractId:string,rateId:string;
const alwaysOpen={timezone:'Asia/Dubai',days:Object.fromEntries(Array.from({length:7},(_,i)=>[String(i+1),[{start:'00:00',end:'24:00'}]]))};
const alwaysClosed={timezone:'Asia/Dubai',days:Object.fromEntries(Array.from({length:7},(_,i)=>[String(i+1),[]]))};
const date=(minutes:number)=>new Date(Date.now()+minutes*60000).toISOString();
async function asUser<T>(user:string,run:(tx:any)=>Promise<T>):Promise<T>{return db.begin(async tx=>{await tx`select set_config('request.jwt.claim.sub',${user},true)`;await tx.unsafe('set local role authenticated');return run(tx);}) as Promise<T>;}
async function command(user:string,action:string,data:unknown,key=randomUUID(),reason='Verified test decision'){
 const rpc=['service_state','coverage_state'].includes(action)?'sanaa_delivery_toggle':['company_hours','service_hours'].includes(action)?'sanaa_delivery_hours':'sanaa_delivery_command';
 return asUser(user,async tx=>{
  const payload=tx.json({action,data,reason});
  if(rpc==='sanaa_delivery_toggle')return (await tx`select public.sanaa_delivery_toggle(${key}::uuid,${payload}::jsonb) result`)[0].result;
  if(rpc==='sanaa_delivery_hours')return (await tx`select public.sanaa_delivery_hours(${key}::uuid,${payload}::jsonb) result`)[0].result;
  return (await tx`select public.sanaa_delivery_command(${key}::uuid,${payload}::jsonb) result`)[0].result;
 });
}
async function read(user:string,request:unknown){return asUser(user,async tx=>(await tx`select public.sanaa_delivery_read(${tx.json(request)}::jsonb) result`)[0].result);}
async function makeOrder(paid=true,dropoff:unknown={emirate:'dubai',area_code:'D1',address_lines:'Actual delivery address',recipient_name:'Local fixture recipient',phone:'000'},fee=500,orderStore=storeId,orderProduct=productId){
 const orderId=randomUUID(),sellerOrderId=randomUUID(),itemId=randomUUID();
 await db`insert into public.orders(id,customer_id,idempotency_key,request_hash,status,subtotal_minor,delivery_minor,total_minor,delivery_address_snapshot) values(${orderId},${customer},${randomUUID()},'isolated-fixture','confirmed',1000,${fee},${1000+fee},${db.json(dropoff as any)}::jsonb)`;
 await db`insert into public.seller_orders(id,order_id,store_id,status,subtotal_minor,total_minor) values(${sellerOrderId},${orderId},${orderStore},'ready',1000,1000)`;
 await db`insert into public.order_items(id,order_id,seller_order_id,store_id,product_id,product_name_snapshot,sku_snapshot,quantity,unit_price_minor,total_minor) values(${itemId},${orderId},${sellerOrderId},${orderStore},${orderProduct},'Local fixture product','fixture',2,500,1000)`;
 if(paid){const intent=randomUUID(),event=randomUUID();await db`insert into public.payment_intents(id,order_id,idempotency_key,amount_minor,status,expires_at) values(${intent},${orderId},${randomUUID()},${1000+fee},'succeeded',${date(100)}::timestamptz)`;await db`insert into public.payment_events(id,intent_id,provider,provider_event_id,event_type,payload_hash,verified_at) values(${event},${intent},'simulation',${randomUUID()},'capture','isolated-fixture',now())`;await db`insert into public.payment_transactions(intent_id,order_id,event_id,provider_transaction_id,kind,amount_minor) values(${intent},${orderId},${event},${randomUUID()},'capture',${1000+fee})`;}
 return {orderId,sellerOrderId,itemId};
}
const preparation=(seller_order_id:string,extra={})=>({seller_order_id,weight_grams:1000,volume_cm3:1000,shipping_class:'standard',pickup_snapshot:{emirate:'dubai',area_code:'P1',address_lines:'Actual pickup address',phone:'pickup-phone',recipient_name:'Pickup contact',private_note:'Never disclose this private note'},ready_at:date(-10),pickup_until:date(120),deliver_by:date(240),evidence:'Verified local measurements',...extra});
async function prepare(order:string,extra={}){return command(admin,'prepare',preparation(order,extra));}
async function quote(order:string){return command(admin,'quote',{seller_order_id:order,service_id:serviceId,contract_id:contractId,rate_card_id:rateId});}
async function shipment(){const order=await makeOrder();await prepare(order.sellerOrderId);await quote(order.sellerOrderId);const result=await command(admin,'create',{seller_order_id:order.sellerOrderId});return {...order,shipmentId:result.id};}
const assignment=(shipment_id:string,extra={})=>({shipment_id,company_id:companyId,service_id:serviceId,contract_id:contractId,rate_card_id:rateId,offer_minutes:10,...extra});
suite('delivery PostgreSQL transactions, RLS and concurrent commands',()=>{
 beforeAll(async()=>{
  if(!testUrl)throw new Error('Local test URL required'); const url=new URL(testUrl);
  if(!['127.0.0.1','localhost'].includes(url.hostname)||url.port!=='55432')throw new Error('Refusing non-isolated database');
  root=postgres(testUrl,{ssl:false,max:1}); await root.unsafe(`create database "${dbName}"`);url.pathname=`/${dbName}`; db=postgres(url.toString(),{ssl:false,max:8});
  await db.unsafe(`create schema auth; create schema storage; create schema extensions;
  create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create table storage.objects(id uuid primary key,bucket_id text,name text);
  grant usage on schema auth,storage to anon,authenticated,service_role; grant execute on function auth.uid() to anon,authenticated,service_role;`);
  await db.unsafe(await readFile('drizzle/migrations/0000_sanaa_full_schema.sql','utf8'));
  for(const file of ['0004_delivery_manual_operations.sql','0005_delivery_offer_access_hardening.sql','0006_delivery_scoped_privacy_operating_hours.sql','0007_delivery_github_completion_merge.sql','0008_admin_seller_catalog_control.sql'])await db.unsafe(await readFile(`drizzle/migrations/${file}`,'utf8'));
  for(const id of [admin,ops,dispatcher,driver,otherOps,customer,seller])await db`insert into auth.users(id) values(${id})`;
  await db`insert into public.user_roles(user_id,role) values(${admin},'admin'),(${seller},'seller'),(${driver},'delivery_operator'),(${dispatcher},'delivery_operator')`;
  await db`insert into public.admin_permissions(user_id,permission) values(${admin},'delivery.manage'),(${admin},'orders.read')`;
  const sellerRow=await db`insert into public.seller_profiles(user_id,business_name) values(${seller},'Isolated seller') returning id`;
  const category=await db`insert into public.categories(slug,name_ar) values('isolated-test','Isolated category') returning id`;
  const store=await db`insert into public.stores(seller_id,slug,name_ar,emirate,area_code,status) values(${sellerRow[0]?.['id']},'isolated-test','Isolated store','dubai','P1','active') returning id`;storeId=String(store[0]?.['id']);
  const product=await db`insert into public.products(store_id,category_id,sku,name_ar,kind,status,price_minor) values(${storeId},${category[0]?.['id']},'fixture','Isolated product','product','published',500) returning id`;productId=String(product[0]?.['id']);
  companyId=(await command(admin,'company',{name_ar:'Isolated carrier A',capacity_daily:100,approval_status:'approved'})).id;
  otherCompanyId=(await command(admin,'company',{name_ar:'Isolated carrier B',capacity_daily:100,approval_status:'approved'})).id;
  for(const [user,role,cid] of [[ops,'operations',companyId],[dispatcher,'dispatcher',companyId],[driver,'driver',companyId],[otherOps,'operations',otherCompanyId]])await command(admin,'member',{company_id:cid,user_id:user,scoped_role:role,active:true});
  serviceId=(await command(admin,'service',{company_id:companyId,code:'standard',name_ar:'Isolated service',shipping_classes:['standard'],eta_minutes:30,capacity_daily:100})).id;
  await command(admin,'company_hours',{id:companyId,hours:alwaysOpen});await command(admin,'service_hours',{id:serviceId,hours:alwaysOpen});
  contractId=(await command(admin,'contract',{company_id:companyId,model:'fixed',fixed_minor:0,rate_bps:0,valid_from:date(-60),valid_until:date(600)})).id;
  for(const [area,pickup,dropoff] of [['P1',true,false],['D1',false,true]])await command(admin,'coverage',{service_id:serviceId,emirate:'dubai',area_code:area,pickup,dropoff});
  rateId=(await command(admin,'rate',{service_id:serviceId,pickup_emirate:'dubai',pickup_area_code:'P1',dropoff_emirate:'dubai',dropoff_area_code:'D1',base_minor:500,per_kg_minor:0,per_volume_unit_minor:0,volume_unit_cm3:1000,special_handling_minor:0,disclosed_surcharge_minor:0,max_weight_grams:10000,max_volume_cm3:10000,valid_from:date(-60),valid_until:date(600)})).id;
 },30000);
 afterAll(async()=>{if(db)await db.end();if(root){await root.unsafe(`drop database if exists "${dbName}"`);await root.end();}},30000);
 it('blocks unpaid orders and numeric UI ids',async()=>{const o=await makeOrder(false);await expect(prepare(o.sellerOrderId)).rejects.toThrow('delivery_paid_order_required');await expect(command(admin,'create',{seller_order_id:'123'})).rejects.toThrow();});
 it('creates one shipment from actual order items and immutable fees',async()=>{const s=await shipment();const lines=await db`select order_item_id,quantity from public.shipment_items where shipment_id=${s.shipmentId}`;expect(lines).toHaveLength(1);expect(lines[0]?.['order_item_id']).toBe(s.itemId);expect(lines[0]?.['quantity']).toBe(2);const fees=await db`select customer_fee_minor,carrier_gross_minor from public.shipments where id=${s.shipmentId}`;expect(Number(fees[0]?.['customer_fee_minor'])).toBe(500);expect(Number(fees[0]?.['carrier_gross_minor'])).toBe(500);await expect(db`update public.shipments set carrier_gross_minor=501 where id=${s.shipmentId}`).rejects.toThrow('delivery_immutable_quote');await expect(command(admin,'create',{seller_order_id:s.sellerOrderId})).rejects.toThrow('delivery_already_created');});
 it('blocks missing locations, unknown measurements, wrong coverage and fee mismatch',async()=>{const missing=await makeOrder(true,{});await prepare(missing.sellerOrderId);await expect(quote(missing.sellerOrderId)).rejects.toThrow('delivery_location_missing');const o=await makeOrder();await expect(prepare(o.sellerOrderId,{weight_grams:0})).rejects.toThrow('delivery_preparation_missing');await prepare(o.sellerOrderId,{weight_grams:20000});expect((await read(admin,{view:'candidates',id:o.sellerOrderId})).rows).toHaveLength(0);await prepare(o.sellerOrderId,{pickup_snapshot:{emirate:'dubai',area_code:'UNKNOWN',address_lines:'Actual address'}});expect((await read(admin,{view:'candidates',id:o.sellerOrderId})).rows).toHaveLength(0);const mismatched=await makeOrder(true,undefined,501);await prepare(mismatched.sellerOrderId);await expect(quote(mismatched.sellerOrderId)).rejects.toThrow('delivery_quote_fee_mismatch');});
 it('blocks wrong class, future readiness and expired contract',async()=>{const o=await makeOrder();await expect(prepare(o.sellerOrderId,{shipping_class:'cold'})).rejects.toThrow('delivery_shipping_class_mismatch');await prepare(o.sellerOrderId,{ready_at:date(60)});expect((await read(admin,{view:'candidates',id:o.sellerOrderId})).rows).toHaveLength(0);await prepare(o.sellerOrderId);await db`update public.delivery_contracts set active=false where id=${contractId}`;expect((await read(admin,{view:'candidates',id:o.sellerOrderId})).rows).toHaveLength(0);await db`update public.delivery_contracts set active=true where id=${contractId}`;});
 it('requires rejection reason and persists rejection with admin notification',async()=>{const s=await shipment();const a=await command(admin,'assign',assignment(s.shipmentId));await expect(command(ops,'reject',{assignment_id:a.id},randomUUID(),' ')).rejects.toThrow('delivery_reason_required');await command(ops,'reject',{assignment_id:a.id},randomUUID(),'Insufficient collection capacity');const detail=await read(admin,{view:'shipment',id:s.shipmentId});expect(detail.assignments[0].status).toBe('rejected');expect(detail.assignments[0].response_reason).toBe('Insufficient collection capacity');expect(detail.shipment.status).toBe('pending');const notices=await db`select count(*) n from public.notifications where user_id=${admin} and type='delivery_response'`;expect(Number(notices[0]?.['n'])).toBeGreaterThan(0);});
 it('replays the same command and conflicts on changed payload',async()=>{const s=await shipment();const key=randomUUID();const first=await command(admin,'assign',assignment(s.shipmentId),key);expect(await command(admin,'assign',assignment(s.shipmentId),key)).toEqual(first);await expect(command(admin,'assign',assignment(s.shipmentId,{offer_minutes:11}),key)).rejects.toThrow('delivery_key_conflict');});
 it('rejects expired and superseded acceptance and permits safe reoffer',async()=>{const s=await shipment();const first=await command(admin,'assign',assignment(s.shipmentId));await db`update public.delivery_assignments set expires_at=now()-interval '1 minute' where id=${first.id}`;await expect(command(ops,'accept',{assignment_id:first.id})).rejects.toThrow('delivery_offer_expired');expect((await read(ops,{view:'shipment',id:s.shipmentId,company_id:companyId})).assignments[0].status).toBe('expired');const second=await command(admin,'assign',assignment(s.shipmentId,{confirm_reassignment:true}));await expect(command(ops,'accept',{assignment_id:first.id})).rejects.toThrow('delivery_stale_offer');await command(ops,'accept',{assignment_id:second.id});});
 it('suspension blocks acceptance and access immediately',async()=>{const s=await shipment();const a=await command(admin,'assign',assignment(s.shipmentId));await command(admin,'company',{id:companyId,name_ar:'Isolated carrier A',capacity_daily:100,approval_status:'suspended'});await expect(command(ops,'accept',{assignment_id:a.id})).rejects.toThrow('delivery_forbidden');await expect(read(ops,{view:'shipments',company_id:companyId})).rejects.toThrow('delivery_forbidden');await command(admin,'company',{id:companyId,name_ar:'Isolated carrier A',capacity_daily:100,approval_status:'approved'});});
 it('scopes portal and direct Data API reads; lower roles cannot respond or edit money',async()=>{const s=await shipment();const a=await command(admin,'assign',assignment(s.shipmentId));await expect(command(otherOps,'accept',{assignment_id:a.id})).rejects.toThrow('delivery_forbidden');await expect(read(otherOps,{view:'shipment',company_id:otherCompanyId,id:s.shipmentId})).rejects.toThrow('delivery_not_found');await expect(read(ops,{view:'shipments',company_id:otherCompanyId})).rejects.toThrow('delivery_forbidden');for(const user of [dispatcher,driver])await expect(command(user,'accept',{assignment_id:a.id})).rejects.toThrow('delivery_forbidden');await expect(command(ops,'rate',{})).rejects.toThrow('delivery_forbidden');const direct=await asUser(ops,async tx=>({shipments:await tx`select * from public.shipments where id=${s.shipmentId}`,orders:await tx`select * from public.orders where id=${s.orderId}`,assignments:await tx`select * from public.delivery_assignments where company_id=${otherCompanyId}`}));expect(direct.shipments).toHaveLength(0);expect(direct.orders).toHaveLength(0);expect(direct.assignments).toHaveLength(0);const own=await read(ops,{view:'shipment',company_id:companyId,id:s.shipmentId});expect(own.shipment.dropoff.phone).toBeNull();await command(ops,'accept',{assignment_id:a.id});expect((await read(ops,{view:'shipment',company_id:companyId,id:s.shipmentId})).shipment.dropoff.phone).toBe('000');});
 it('serializes concurrent creates and assignments',async()=>{const o=await makeOrder();await prepare(o.sellerOrderId);await quote(o.sellerOrderId);const created=await Promise.allSettled([command(admin,'create',{seller_order_id:o.sellerOrderId}),command(admin,'create',{seller_order_id:o.sellerOrderId})]);expect(created.filter(r=>r.status==='fulfilled')).toHaveLength(1);const s=created.find(r=>r.status==='fulfilled');if(!s||s.status!=='fulfilled')throw new Error('No created shipment');const offers=await Promise.allSettled([command(admin,'assign',assignment(s.value.id)),command(admin,'assign',assignment(s.value.id))]);expect(offers.filter(r=>r.status==='fulfilled')).toHaveLength(1);const live=await db`select count(*) n from public.delivery_assignments where shipment_id=${s.value.id} and superseded_at is null`;expect(Number(live[0]?.['n'])).toBe(1);});
 it('concurrent acceptance succeeds only once; idempotent retry reads same result',async()=>{const s=await shipment();const a=await command(admin,'assign',assignment(s.shipmentId));const result=await Promise.allSettled([command(ops,'accept',{assignment_id:a.id}),command(ops,'accept',{assignment_id:a.id})]);expect(result.filter(x=>x.status==='fulfilled')).toHaveLength(1);const s2=await shipment();const a2=await command(admin,'assign',assignment(s2.shipmentId));const key=randomUUID();const first=await command(ops,'accept',{assignment_id:a2.id},key);expect(await command(ops,'accept',{assignment_id:a2.id},key)).toEqual(first);});
 it('enforces capacity without guessing and keeps pending slot for current shipment',async()=>{const s=await shipment();await command(admin,'assign',assignment(s.shipmentId));await db`update public.delivery_companies set capacity_daily=1 where id=${companyId}`;const fresh=await makeOrder();await prepare(fresh.sellerOrderId);expect((await read(admin,{view:'candidates',id:fresh.sellerOrderId})).rows).toHaveLength(0);await db`update public.delivery_companies set capacity_daily=100 where id=${companyId}`;});

 it('denies driver RPC and direct reads despite its preexisting global delivery_operator role',async()=>{
  const s=await shipment();await command(admin,'assign',assignment(s.shipmentId));
  const access=await read(driver,{view:'access'});expect(access.memberships[0].available).toBe(false);
  for(const view of ['dashboard','shipments','shipment'])await expect(read(driver,{view,company_id:companyId,id:s.shipmentId})).rejects.toThrow('delivery_driver_unavailable');
  const direct=await asUser(driver,async tx=>({shipment:await tx`select * from public.shipments where id=${s.shipmentId}`,assignment:await tx`select * from public.delivery_assignments where shipment_id=${s.shipmentId}`,items:await tx`select * from public.shipment_items where shipment_id=${s.shipmentId}`,contracts:await tx`select * from public.delivery_contracts where company_id=${companyId}`,helper:await tx`select app_private.read_shipment(${s.shipmentId}) shipment,app_private.operates_company(${companyId}) company`}));
  expect(direct.shipment).toHaveLength(0);expect(direct.assignment).toHaveLength(0);expect(direct.items).toHaveLength(0);expect(direct.contracts).toHaveLength(0);expect(direct.helper[0].shipment).toBe(false);expect(direct.helper[0].company).toBe(false);
 });
 it('allows dispatcher operational queues without carrier prices or direct company finance',async()=>{
  const s=await shipment();await command(admin,'assign',assignment(s.shipmentId));const list=await read(dispatcher,{view:'shipments',company_id:companyId,filter:'offered'});expect(list.rows.some((r:any)=>r.id===s.shipmentId)).toBe(true);
  const detail=await read(dispatcher,{view:'shipment',company_id:companyId,id:s.shipmentId});expect(detail.shipment.carrier_gross_minor).toBeNull();expect(detail.assignments[0].carrier_gross_minor).toBeNull();expect(detail.shipment.pickup.address_lines).toBeNull();expect(detail.shipment.pickup.phone).toBeNull();
  const finance=await asUser(dispatcher,async tx=>({contracts:await tx`select * from public.delivery_contracts where company_id=${companyId}`,rates:await tx`select * from public.delivery_rate_cards`,ledger:await tx`select * from public.financial_ledger_entries`,assignments:await tx`select * from public.delivery_assignments where shipment_id=${s.shipmentId}`}));
  expect(finance.contracts).toHaveLength(0);expect(finance.rates).toHaveLength(0);expect(finance.ledger).toHaveLength(0);expect(finance.assignments).toHaveLength(0);
 });
 it('withholds all private pickup/dropoff data for rejected and expired offers',async()=>{
  for(const state of ['rejected','expired']){const s=await shipment();const a=await command(admin,'assign',assignment(s.shipmentId));if(state==='rejected')await command(ops,'reject',{assignment_id:a.id});else await db`update public.delivery_assignments set expires_at=now()-interval '1 minute' where id=${a.id}`;
   const detail=await read(ops,{view:'shipment',company_id:companyId,id:s.shipmentId});expect(detail.shipment).toEqual({id:s.shipmentId,historical:true});expect(detail.items).toEqual([]);expect(detail.assignments).toHaveLength(1);expect(detail.assignments[0].status).toBe(state);expect(JSON.stringify(detail)).not.toContain('Actual pickup address');expect(JSON.stringify(detail)).not.toContain('Actual delivery address');expect(JSON.stringify(detail)).not.toContain('Pickup contact');expect(JSON.stringify(detail)).not.toContain('pickup-phone');
  }
 });
 it('revokes private operational data after reassignment and never returns the other company offer',async()=>{
  const s=await shipment();const first=await command(admin,'assign',assignment(s.shipmentId));await command(ops,'accept',{assignment_id:first.id});
  const accepted=await read(ops,{view:'shipment',company_id:companyId,id:s.shipmentId});expect(accepted.shipment.pickup.address_lines).toBe('Actual pickup address');expect(accepted.shipment.pickup.phone).toBe('pickup-phone');expect(accepted.shipment.dropoff.phone).toBe('000');expect(JSON.stringify(accepted)).not.toContain('Never disclose this private note');
  const service=(await command(admin,'service',{company_id:otherCompanyId,code:'privacy-test',name_ar:'Isolated alternate service',shipping_classes:['standard'],eta_minutes:30,capacity_daily:100})).id;
  await command(admin,'company_hours',{id:otherCompanyId,hours:alwaysOpen});await command(admin,'service_hours',{id:service,hours:alwaysOpen});
  const contract=(await command(admin,'contract',{company_id:otherCompanyId,model:'fixed',fixed_minor:0,rate_bps:0,valid_from:date(-60),valid_until:date(600)})).id;
  for(const [area,pickup,dropoff] of [['P1',true,false],['D1',false,true]])await command(admin,'coverage',{service_id:service,emirate:'dubai',area_code:area,pickup,dropoff});
  const rate=(await command(admin,'rate',{service_id:service,pickup_emirate:'dubai',pickup_area_code:'P1',dropoff_emirate:'dubai',dropoff_area_code:'D1',base_minor:500,per_kg_minor:0,per_volume_unit_minor:0,volume_unit_cm3:1000,special_handling_minor:0,disclosed_surcharge_minor:0,max_weight_grams:10000,max_volume_cm3:10000,valid_from:date(-60),valid_until:date(600)})).id;
  const second=await command(admin,'assign',{shipment_id:s.shipmentId,company_id:otherCompanyId,service_id:service,contract_id:contract,rate_card_id:rate,offer_minutes:10,confirm_reassignment:true});
  const historical=await read(ops,{view:'shipment',company_id:companyId,id:s.shipmentId});expect(historical.shipment).toEqual({id:s.shipmentId,historical:true});expect(historical.assignments).toHaveLength(1);expect(historical.assignments[0].id).toBe(first.id);expect(historical.assignments[0].status).toBe('superseded');expect(JSON.stringify(historical)).not.toContain(second.id);expect(JSON.stringify(historical)).not.toContain(otherCompanyId);expect(historical.items).toEqual([]);
  const queue=await read(ops,{view:'shipments',company_id:companyId});const old=queue.rows.find((r:any)=>r.id===s.shipmentId);expect(old.status).toBe('historical');expect(old.offer_state).toBe('superseded');
 });
 it('fails closed on unknown or closed company and service hours and revalidates on accept',async()=>{
  const o=await makeOrder();await prepare(o.sellerOrderId);
  await db`update public.delivery_companies set hours='{}' where id=${companyId}`;expect((await read(admin,{view:'candidates',id:o.sellerOrderId})).rows.some((r:any)=>r.company_id===companyId)).toBe(false);
  await command(admin,'company_hours',{id:companyId,hours:alwaysOpen});await db`update public.delivery_services set hours='{}' where id=${serviceId}`;expect((await read(admin,{view:'candidates',id:o.sellerOrderId})).rows.some((r:any)=>r.company_id===companyId)).toBe(false);
  await command(admin,'service_hours',{id:serviceId,hours:alwaysClosed});expect((await read(admin,{view:'candidates',id:o.sellerOrderId})).rows.some((r:any)=>r.company_id===companyId)).toBe(false);
  await command(admin,'service_hours',{id:serviceId,hours:alwaysOpen});await quote(o.sellerOrderId);const s=await command(admin,'create',{seller_order_id:o.sellerOrderId});const a=await command(admin,'assign',assignment(s.id));await command(admin,'company_hours',{id:companyId,hours:alwaysClosed});await expect(command(ops,'accept',{assignment_id:a.id})).rejects.toThrow('delivery_no_eligible_service');await command(admin,'company_hours',{id:companyId,hours:alwaysOpen});
 });
 it('validates continuous Dubai operating intervals including closing boundary and midnight',async()=>{
  const working={timezone:'Asia/Dubai',days:Object.fromEntries(Array.from({length:7},(_,i)=>[String(i+1),[{start:'08:00',end:'17:00'}]]))};
  const check=async(hours:unknown,start:string,end:string)=>(await db`select app_private.delivery_hours_cover(${db.json(hours as any)},${start}::timestamptz,${end}::timestamptz) allowed`)[0]?.['allowed'];
  expect(await check(working,'2026-11-23T12:00:00Z','2026-11-23T13:00:00Z')).toBe(true);expect(await check(working,'2026-11-23T12:50:00Z','2026-11-23T13:10:00Z')).toBe(false);
  expect(await check(alwaysOpen,'2026-11-23T19:30:00Z','2026-11-23T20:30:00Z')).toBe(true);expect(await check({...alwaysOpen,days:{...alwaysOpen.days,'2':[]}},'2026-11-23T19:30:00Z','2026-11-23T20:30:00Z')).toBe(false);
  const gap={...working,days:{...working.days,'1':[{start:'08:00',end:'12:00'},{start:'13:00',end:'17:00'}]}};expect(await check(gap,'2026-11-23T07:30:00Z','2026-11-23T09:30:00Z')).toBe(false);
  await expect(command(admin,'company_hours',{id:companyId,hours:{timezone:'UTC',days:alwaysOpen.days}})).rejects.toThrow('delivery_hours_required');await expect(command(admin,'service_hours',{id:serviceId,hours:{timezone:'Asia/Dubai',days:{'1':[]}}})).rejects.toThrow('delivery_hours_required');
 });
 it('narrows grants and audits membership, coverage, service, preparation and hours commands',async()=>{
  const names=['delivery_companies','delivery_operators','delivery_services','delivery_coverage','delivery_order_preparations','delivery_assignments','shipments'];
  for(const name of names){const grants=await db`select has_table_privilege('authenticated',${'public.'+name},'INSERT,UPDATE,DELETE') writes`;expect(grants[0]?.['writes']).toBe(false);}
  for(const signature of ['public.sanaa_delivery_command(uuid,jsonb)','public.sanaa_delivery_toggle(uuid,jsonb)','public.sanaa_delivery_hours(uuid,jsonb)','public.sanaa_delivery_read(jsonb)']){const grants=await db`select has_function_privilege('anon',${signature},'EXECUTE') anon,has_function_privilege('authenticated',${signature},'EXECUTE') authenticated`;expect(grants[0]?.['anon']).toBe(false);expect(grants[0]?.['authenticated']).toBe(true);}
  for(const table of ['delivery_operators','delivery_coverage','delivery_services','delivery_order_preparations']){const audit=await db`select count(*) n from public.audit_logs where entity_table=${table} and actor_id=${admin} and reason='Verified test decision'`;expect(Number(audit[0]?.['n'])).toBeGreaterThan(0);}
  await expect(command(driver,'company_hours',{id:companyId,hours:alwaysOpen})).rejects.toThrow('delivery_forbidden');await expect(command(dispatcher,'service_state',{id:serviceId,active:false})).rejects.toThrow('delivery_forbidden');
  const key=randomUUID();await command(admin,'service_hours',{id:serviceId,hours:alwaysOpen},key,'Audited service hours');const before=await db`select count(*) n from public.audit_logs where entity_id=${serviceId} and reason='Audited service hours'`;await command(admin,'service_hours',{id:serviceId,hours:alwaysOpen},key,'Audited service hours');const after=await db`select count(*) n from public.audit_logs where entity_id=${serviceId} and reason='Audited service hours'`;expect(Number(before[0]?.['n'])).toBeGreaterThan(0);expect(after[0]?.['n']).toBe(before[0]?.['n']);
 });
 it('checks expiry using wall-clock database time even after waiting for the command lock',async()=>{
  const s=await shipment();const a=await command(admin,'assign',assignment(s.shipmentId));await db`update public.delivery_assignments set expires_at=clock_timestamp()+interval '100 milliseconds' where id=${a.id}`;
  let response:Promise<{ok:boolean;error?:Error}>|undefined;
  await db.begin(async tx=>{await tx`select pg_advisory_xact_lock(741005)`;response=command(ops,'accept',{assignment_id:a.id}).then(()=>({ok:true}),(error:Error)=>({ok:false,error}));await tx`select pg_sleep(0.25)`;});
  if(!response)throw new Error('No pending response');const result=await response;expect(result.ok).toBe(false);expect(result.error?.message).toContain('delivery_offer_expired');
 });
 it('serializes concurrent reassignment and acceptance without changing fees',async()=>{
  const s=await shipment();const a=await command(admin,'assign',assignment(s.shipmentId));const results=await Promise.allSettled([command(ops,'accept',{assignment_id:a.id}),command(admin,'assign',assignment(s.shipmentId,{confirm_reassignment:true}))]);expect(results[1]?.status).toBe('fulfilled');const state=await db`select id,offer_status,superseded_at from public.delivery_assignments where shipment_id=${s.shipmentId}`;expect(state.filter(r=>r['superseded_at']===null)).toHaveLength(1);expect(state.find(r=>r['id']===a.id)?.['superseded_at']).not.toBeNull();const fees=await db`select customer_fee_minor,carrier_gross_minor from public.shipments where id=${s.shipmentId}`;expect(Number(fees[0]?.['customer_fee_minor'])).toBe(500);expect(Number(fees[0]?.['carrier_gross_minor'])).toBe(500);
 });

 it('blocks commission above the stored 500 fils fee and accepts an exactly funded commission',async()=>{
  const order=await makeOrder();await prepare(order.sellerOrderId);
  const eligible=async()=>rowsForCompany(await read(admin,{view:'candidates',id:order.sellerOrderId}));
  function rowsForCompany(result:any){return result.rows.filter((r:any)=>r.company_id===companyId);}
  try{
   await db`update public.delivery_contracts set fixed_minor=501,rate_bps=0 where id=${contractId}`;expect(await eligible()).toHaveLength(0);await expect(quote(order.sellerOrderId)).rejects.toThrow('delivery_no_eligible_service');
   await db`update public.delivery_contracts set fixed_minor=500,rate_bps=0 where id=${contractId}`;expect(await eligible()).toHaveLength(1);
   await db`update public.delivery_contracts set model='hybrid',fixed_minor=251,rate_bps=5000 where id=${contractId}`;expect(await eligible()).toHaveLength(0);
  }finally{await db`update public.delivery_contracts set model='fixed',fixed_minor=0,rate_bps=0 where id=${contractId}`;}
 });
 it('starts the ten-minute offer lifetime after waiting for the assignment lock',async()=>{
  const s=await shipment();let response:ReturnType<typeof command>|undefined;
  await db.begin(async tx=>{await tx`select pg_advisory_xact_lock(741005)`;response=command(admin,'assign',assignment(s.shipmentId));await tx`select pg_sleep(0.3)`;});
  if(!response)throw new Error('No pending assignment');const offer=await response;
  const time=await db`select extract(epoch from (expires_at-clock_timestamp())) seconds from public.delivery_assignments where id=${offer.id}`;
  expect(Number(time[0]?.['seconds'])).toBeGreaterThanOrEqual(599.9);expect(Number(time[0]?.['seconds'])).toBeLessThanOrEqual(600.1);
 });
 it('persists service and coverage toggles with audit and idempotent replay',async()=>{
  const key=randomUUID();const first=await command(admin,'service_state',{id:serviceId,active:false},key,'Disable approved service');
  expect(await command(admin,'service_state',{id:serviceId,active:false},key,'Disable approved service')).toEqual(first);
  expect((await db`select active from public.delivery_services where id=${serviceId}`)[0]?.['active']).toBe(false);
  await expect(command(admin,'service_state',{id:serviceId,active:true},key,'Disable approved service')).rejects.toThrow('delivery_key_conflict');
  await command(admin,'service_state',{id:serviceId,active:true});
  const coverage=await db`select id from public.delivery_coverage where service_id=${serviceId} limit 1`;const id=String(coverage[0]?.['id']);
  await command(admin,'coverage_state',{id,active:false},randomUUID(),'Disable exact coverage');expect((await db`select active from public.delivery_coverage where id=${id}`)[0]?.['active']).toBe(false);await command(admin,'coverage_state',{id,active:true});
  const audit=await db`select count(*) n from public.audit_logs where entity_id=${id} and reason='Disable exact coverage'`;expect(Number(audit[0]?.['n'])).toBeGreaterThan(0);
 });

 it('requires explicit administrator management permissions, not a role or editable metadata alone',async()=>{
  const category=(await db`select category_id from public.products where id=${productId}`)[0]?.['category_id'];
  const save=async(user:string)=>asUser(user,tx=>tx`select public.sanaa_save_store(${storeId}::uuid,'Managed seller store','Preserved description',${category}::uuid,'dubai','P1','{"open":"09:00","close":"18:00","days":["الأحد"]}'::jsonb)`);
  await expect(save(admin)).rejects.toThrow('not_owner');
  await db`insert into public.admin_permissions(user_id,permission) values(${admin},'stores.manage'),(${admin},'catalog.manage')`;
  await save(admin);
  expect((await db`select name_ar from public.stores where id=${storeId}`)[0]?.['name_ar']).toBe('Managed seller store');
  const audit=await db`select actor_id,reason from public.audit_logs where entity_id=${storeId} and reason='administrator changed seller store presentation'`;
  expect(audit).toHaveLength(1);expect(audit[0]?.['actor_id']).toBe(admin);
  await db`update auth.users set raw_user_meta_data='{"isAdmin":true,"role":"admin"}' where id=${customer}`;
  await expect(save(customer)).rejects.toThrow('not_owner');
  await expect(asUser(admin,tx=>tx`select public.sanaa_save_store(null,'Impersonated store','Description',${category}::uuid,'dubai','P1','{}'::jsonb)`)).rejects.toThrow('seller_required');
 });
 it('keeps seller ownership checks and permits administrators to edit catalog without changing historical item prices',async()=>{
  const category=(await db`select category_id from public.products where id=${productId}`)[0]?.['category_id'];
  const save=async(user:string)=>asUser(user,tx=>tx`select public.sanaa_save_product(${productId}::uuid,${storeId}::uuid,${category}::uuid,'fixture','Managed product','Updated description','product',750,4,'published')`);
  await expect(save(customer)).rejects.toThrow('not_owner');
  await save(seller);await save(admin);
  expect(Number((await db`select price_minor from public.products where id=${productId}`)[0]?.['price_minor'])).toBe(750);
  expect(Number((await db`select min(unit_price_minor) price from public.order_items where product_id=${productId}`)[0]?.['price'])).toBe(500);
  expect((await db`select actor_id from public.audit_logs where entity_id=${productId} and reason='administrator changed seller catalog data; no financial history altered'`)[0]?.['actor_id']).toBe(admin);
 });
 it('archives a seller store and products without removing order history, then blocks stale catalog writes',async()=>{
  const category=(await db`select category_id from public.products where id=${productId}`)[0]?.['category_id'];
  const created=await asUser<Array<Record<string,unknown>>>(seller,tx=>tx`select public.sanaa_save_store(null,'Archive fixture','Isolated fixture description',${category}::uuid,'dubai','P1','{}'::jsonb) id`);
  const id=String(created[0]?.['id']);
  const product=await asUser<Array<Record<string,unknown>>>(admin,tx=>tx`select public.sanaa_save_product(null,${id}::uuid,${category}::uuid,${'fixture-'+id},'Archived product','Description','product',500,2,'published') id`);
  const pid=String(product[0]?.['id']);
  const order=await makeOrder(true,undefined,500,id,pid);
  const complaint=await db`insert into public.complaints(customer_id,store_id,order_item_id,type,body) values(${customer},${id},${order.itemId},'quality','Original complaint preserved') returning id`;
  await expect(asUser(customer,tx=>tx`select public.sanaa_archive_store(${id}::uuid)`)).rejects.toThrow('not_owner');
  await asUser(admin,tx=>tx`select public.sanaa_archive_store(${id}::uuid)`);
  expect((await db`select status from public.stores where id=${id}`)[0]?.['status']).toBe('archived');
  expect((await db`select status from public.products where id=${pid}`)[0]?.['status']).toBe('archived');
  expect((await db`select id from public.seller_orders where id=${order.sellerOrderId}`)).toHaveLength(1);
  expect((await db`select id from public.order_items where id=${order.itemId}`)).toHaveLength(1);
  expect((await db`select body from public.complaints where id=${complaint[0]?.['id']}`)[0]?.['body']).toBe('Original complaint preserved');
  expect((await db`select actor_id from public.audit_logs where entity_id=${id} and reason='administrator archived seller store; historical orders and complaints retained'`)[0]?.['actor_id']).toBe(admin);
  await expect(asUser(admin,tx=>tx`select public.sanaa_save_store(${id}::uuid,'Restore','Description',${category}::uuid,'dubai','P1','{}'::jsonb)`)).rejects.toThrow('not_owner');
  await expect(asUser(admin,tx=>tx`select public.sanaa_save_product(null,${id}::uuid,${category}::uuid,'stale','Stale product','Description','product',500,1,'published')`)).rejects.toThrow('not_owner');
 });
 it('retains narrow catalog grants and no direct authenticated table writes',async()=>{
  for(const signature of ['public.sanaa_save_store(uuid,text,text,uuid,public.emirate_code,text,jsonb)','public.sanaa_archive_store(uuid)','public.sanaa_save_product(uuid,uuid,uuid,text,text,text,text,bigint,integer,public.product_status)','public.sanaa_archive_product(uuid)']){
   expect((await db`select has_function_privilege('anon',${signature},'EXECUTE') allowed`)[0]?.['allowed']).toBe(false);
   expect((await db`select has_function_privilege('authenticated',${signature},'EXECUTE') allowed`)[0]?.['allowed']).toBe(true);
  }
  for(const table of ['stores','products'])expect((await db`select has_table_privilege('authenticated',${'public.'+table},'INSERT,UPDATE,DELETE') allowed`)[0]?.['allowed']).toBe(false);
 });
});
