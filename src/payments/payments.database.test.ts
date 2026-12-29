// @vitest-environment node
// Runs only against a disposable loopback PostgreSQL (PAYMENTS_TEST_PG=port); never the managed database.
import {beforeAll,beforeEach,afterAll,describe,it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const port=process.env['PAYMENTS_TEST_PG'];
const suite=describe.skipIf(!port);
const database=`payments_test_${process.pid}_${Date.now()}`;
// Managed PG* variables are dropped so this can never reach the project database.
const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!name.startsWith('PG')));
const sql=(input:string,db=database)=>execFileSync('psql',['-h','127.0.0.1','-p',port!,'-U','postgres','-d',db,'-XqAt','-v','ON_ERROR_STOP=1'],{input,env,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const quote=(value:unknown)=>`'${JSON.stringify(value).replace(/'/g,"''")}'::jsonb`;
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const BUYER=id(1),SELLER1=id(2),SELLER2=id(3),ADMIN=id(4),P100=id(101),P60=id(102),P40=id(103);
const asUser=(user:string,query:string)=>sql(`set role authenticated;set "request.jwt.claim.sub"='${user}';${query}`);
const asServer=(query:string)=>sql(`set role service_role;${query}`);
let key=0;
const checkout=(items:object[],environment='live',user=BUYER)=>JSON.parse(asUser(user,`select public.sanaa_checkout_create(${quote(items)},'${environment}','checkout-key-${String(++key).padStart(6,'0')}');`));
const record=(order:any,environment:string,feeMinor:number|null,extra:object={})=>asServer(`select public.sanaa_payment_record(${quote({intentId:order.intentId,orderId:order.orderId,environment,eventId:'evt_'+order.intentId,eventType:'checkout.session.completed',paymentId:'pi_'+order.intentId,amountMinor:order.amountMinor,currency:'aed',feeMinor,...extra})});`);
const statement=(environment='live',user=ADMIN)=>JSON.parse(asUser(user,`select public.sanaa_settlements('${environment}');`));
const stock=(product:string)=>Number(sql(`select inventory_quantity from public.products where id='${product}'`));
const orderStatus=(order:any)=>sql(`select status from public.orders where id='${order.orderId}'`);

suite('online payments SQL: pricing, deductions and settlement access',()=>{
 beforeAll(()=>{
  sql(`create database ${database};`,'postgres');
  sql(`do $$begin
    if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
    if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
    if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
   end$$;
   create schema auth; create schema storage;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone text,phone_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner uuid,owner_id text,metadata jsonb);
   alter table storage.objects enable row level security;
   grant usage on schema public,auth,storage to anon,authenticated,service_role;`);
  sql(readFileSync('drizzle/migrations/0000_sanaa_full_schema.sql','utf8'));
  sql(`create schema if not exists app_private;`+['0012_customer_account_email_only','0013_customer_addresses_book_email_only'].map(name=>readFileSync(`drizzle/migrations/${name}.sql`,'utf8')).join('\n'));
  sql(readFileSync('docs/sql/20261228_online_payments.sql','utf8'));
  sql(readFileSync('docs/sql/20261229_seller_paid_orders.sql','utf8'));
  sql(`insert into app_private.runtime_environment(singleton,environment,project_ref) values(true,'staging','local') on conflict(singleton) do update set environment='staging',project_ref='local';`);
  sql(`insert into auth.users(id,email,email_confirmed_at) values('${BUYER}','buyer@example.invalid',now()),('${SELLER1}','one@example.invalid',now()),('${SELLER2}','two@example.invalid',now()),('${ADMIN}','admin@example.invalid',now());
   insert into public.profiles(id,display_name) select id,split_part(email,'@',1) from auth.users on conflict(id) do nothing;
   delete from public.user_roles;
   insert into public.user_roles(user_id,role) values('${BUYER}','customer'),('${SELLER1}','seller'),('${SELLER2}','seller'),('${ADMIN}','admin');
   insert into public.admin_permissions(user_id,permission) values('${ADMIN}','finance.read'),('${ADMIN}','finance.manage');
   insert into public.seller_profiles(id,user_id,business_name) values('${id(12)}','${SELLER1}','One'),('${id(13)}','${SELLER2}','Two');
   insert into public.categories(id,slug,name_ar) values('${id(20)}','crafts','حرف');
   insert into public.stores(id,seller_id,slug,name_ar,emirate,area_code,status) values('${id(30)}','${id(12)}','store-1','متجر أول','dubai','D1','active'),('${id(31)}','${id(13)}','store-2','متجر ثان','dubai','D1','active');
   insert into public.products(id,store_id,category_id,sku,name_ar,kind,status,price_minor,inventory_quantity) values
    ('${P100}','${id(30)}','${id(20)}','1-a','منتج مئة','product','published',10000,10),
    ('${P60}','${id(30)}','${id(20)}','2-b','منتج ستين','product','published',6000,10),
    ('${P40}','${id(31)}','${id(20)}','3-c','منتج أربعين','product','published',4000,1);
   insert into public.customer_addresses(customer_id,label,emirate,area_code,address_lines,recipient_name,phone) values('${BUYER}','المنزل','dubai','D1','12','Buyer','+971501234567');`);
 },60000);
 beforeEach(()=>sql(`truncate public.seller_payouts,public.payment_transactions,public.payment_events,public.payment_intents,public.inventory_movements,public.order_status_history,public.order_items,public.seller_orders,public.orders cascade;
   delete from app_private.rate_buckets; update public.products set inventory_quantity=case when id='${P40}' then 1 else 10 end;`));
 afterAll(()=>{if(port)sql(`drop database if exists ${database} with(force);`,'postgres');});

 it('deducts 5% commission, 5% VAT and the actual card fee from the seller',()=>{
  record(checkout([{productId:P100,quantity:1}]),'live',390);
  const [row]=statement().rows;
  expect(row).toMatchObject({gross:10000,commission:500,vat:500,fee:390,net:8610});
 });
 it('splits the card fee across sellers by their share of the order',()=>{
  record(checkout([{productId:P60,quantity:1},{productId:P40,quantity:1}]),'live',390);
  const rows=statement().rows.sort((a:any,b:any)=>b.gross-a.gross);
  expect(rows.map((r:any)=>[r.gross,r.commission,r.vat,r.fee,r.net])).toEqual([[6000,300,300,234,5166],[4000,200,200,156,3444]]);
 });
 it('applies a fee that arrives later, once',()=>{
  const order=checkout([{productId:P100,quantity:1}]);record(order,'live',null);
  expect(statement().rows[0].fee).toBeNull();
  asServer(`select public.sanaa_payment_set_fee('pi_${order.intentId}','live',390);select public.sanaa_payment_set_fee('pi_${order.intentId}','live',999);`);
  expect(statement().rows[0]).toMatchObject({fee:390,net:8610});
 });
 it('charges catalog prices, confirms a real payment and reduces stock only once',()=>{
  const order=checkout([{productId:P100,quantity:2}]);expect(order.amountMinor).toBe(20000);
  expect(()=>checkout([{productId:P100,quantity:1,price:1}])).toThrow(/invalid_checkout/);
  expect(orderStatus(order)).toBe('pending_payment');
  record(order,'live',700);record(order,'live',700);
  expect(orderStatus(order)).toBe('confirmed');expect(stock(P100)).toBe(8);expect(statement().rows).toHaveLength(1);
 });
 it('keeps test payments away from confirmed orders and stock',()=>{
  const order=checkout([{productId:P100,quantity:1}],'sandbox');record(order,'sandbox',390);
  expect(orderStatus(order)).toBe('pending_payment');expect(stock(P100)).toBe(10);
  expect(statement('sandbox').rows).toHaveLength(1);expect(statement('live').rows).toHaveLength(0);
 });
 it('refuses a wrong amount, a wrong environment and quantities beyond stock',()=>{
  const order=checkout([{productId:P100,quantity:1}]);
  expect(()=>record(order,'live',0,{amountMinor:100})).toThrow(/payment_amount_mismatch/);
  expect(()=>record(order,'sandbox',0)).toThrow(/payment_mismatch/);
  expect(()=>checkout([{productId:P40,quantity:2}])).toThrow(/out_of_stock/);
 });
 it('lets only finance administrators read statements and record transfers',()=>{
  const order=checkout([{productId:P100,quantity:1}]);record(order,'live',390);
  for(const user of [BUYER,SELLER1]){expect(()=>statement('live',user)).toThrow(/finance_read_required/);expect(asUser(user,'select count(*) from public.seller_payouts')).toBe('0');}
  expect(()=>asUser(BUYER,`select public.sanaa_payment_record('{}'::jsonb)`)).toThrow(/permission denied/);
  const payout=statement().rows[0].id;
  expect(()=>asUser(SELLER1,`select public.sanaa_settlement_mark_paid('${payout}','TRX-1')`)).toThrow(/finance_manage_required/);
  asUser(ADMIN,`select public.sanaa_settlement_mark_paid('${payout}','TRX-1')`);
  expect(statement().totals).toMatchObject({due:0,paid:8610});
  expect(()=>asUser(ADMIN,`select public.sanaa_settlement_mark_paid('${payout}','TRX-2')`)).toThrow(/payout_not_due/);
 });
 it('shows each seller only their own paid orders with products and the amount owed',()=>{
  const read=(user:string,store:number,environment='live')=>JSON.parse(asUser(user,`select public.sanaa_seller_paid_orders('${id(store)}','${environment}');`));
  checkout([{productId:P100,quantity:1}]); // never paid
  record(checkout([{productId:P60,quantity:1},{productId:P40,quantity:1}]),'live',390);
  const own=read(SELLER1,30);
  expect(own.count).toBe(1);
  expect(own.rows[0]).toMatchObject({gross:6000,commission:300,vat:300,fee:234,net:5166});
  expect(own.rows[0].items).toMatchObject([{quantity:1,unit:6000,total:6000}]);
  expect(own.totals).toMatchObject({orders:1,gross:6000,due:5166,paid:0});
  expect(read(SELLER2,31).rows.map((r:any)=>r.net)).toEqual([3444]);
  expect(read(SELLER1,30,'sandbox').count).toBe(0);
  expect(()=>read(SELLER1,31)).toThrow(/not_owner/);
  expect(()=>read(BUYER,30)).toThrow(/not_owner/);
  expect(read(ADMIN,31).count).toBe(1);
 });
});
