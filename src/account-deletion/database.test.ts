// @vitest-environment node
// Disposable local PostgreSQL only; never run against a managed database.
import {beforeAll,beforeEach,afterAll,describe,it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const container=process.env['CUSTOMER_PROFILE_TEST_DOCKER'];const database=`account_delete_test_${process.pid}_${Date.now()}`;
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const sql=(input:string,db=database)=>execFileSync('docker',['exec','-i',container!,'psql','-U','postgres','-d',db,'-XqAt','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const act=(query="select public.sanaa_customer_account_delete('DELETE');",id=A)=>sql(`set role authenticated;set "request.jwt.claim.sub"='${id}';${query}`);
describe.skipIf(!container)('customer account deletion transaction',()=>{
 beforeAll(()=>{if(container!=='sanaa-phase4a-pg')throw Error('Refusing non-test database');sql(`create database ${database}`,'postgres');sql(`create schema auth;create schema app_private;create schema storage;
 create function auth.uid()returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table auth.users(id uuid primary key);create table auth.sessions(user_id uuid references auth.users(id) on delete cascade);
 create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,active boolean default true);
 create table public.user_roles(user_id uuid references public.profiles(id) on delete cascade,role text);
 create table public.seller_profiles(user_id uuid references public.profiles(id));
 create table public.orders(customer_id uuid references public.profiles(id));create table public.complaints(customer_id uuid references public.profiles(id));create table public.store_reviews(customer_id uuid references public.profiles(id));
 create table public.customer_addresses(id uuid primary key default gen_random_uuid(),customer_id uuid references public.profiles(id));
 create table app_private.customer_account_address(user_id uuid references public.profiles(id),address_id uuid references public.customer_addresses(id));
 create table public.carts(id uuid primary key default gen_random_uuid(),customer_id uuid references public.profiles(id));create table public.cart_items(cart_id uuid references public.carts(id));
 create table public.notifications(user_id uuid references public.profiles(id));create table public.audit_logs(actor_id uuid);
 create table storage.objects(owner_id text);create table public.unexpected_reference(user_id uuid references public.profiles(id));
 grant usage on schema public,auth to authenticated,anon;`);const migration=readFileSync('docs/sql/20261130_customer_account_delete_review.sql','utf8');sql(migration);sql(migration)});
 beforeEach(()=>sql(`truncate auth.users cascade;truncate storage.objects,public.audit_logs;insert into auth.users values('${A}'),('${B}');insert into public.profiles(id)select id from auth.users;insert into public.user_roles select id,'customer' from auth.users;insert into auth.sessions select id from auth.users;insert into public.customer_addresses(customer_id) select id from auth.users;insert into app_private.customer_account_address select customer_id,id from public.customer_addresses;insert into public.carts(customer_id)select id from auth.users;insert into public.cart_items select id from public.carts;insert into public.notifications select id from auth.users;insert into public.audit_logs values('${A}');`));
 afterAll(()=>{if(container==='sanaa-phase4a-pg')sql(`drop database ${database} with(force)`,'postgres')});
 it('hard deletes only the authenticated account and its disposable data, retaining audit history',()=>{expect(JSON.parse(act())).toEqual({deleted:true});for(const table of ['auth.users','public.profiles'])expect(sql(`select id from ${table}`)).toBe(B);expect(sql('select count(*) from auth.sessions')).toBe('1');expect(sql('select count(*) from public.customer_addresses')).toBe('1');expect(sql('select count(*) from public.cart_items')).toBe('1');expect(sql('select count(*) from public.audit_logs')).toBe('1')});
 it('requires confirmation, rejects anon and accepts no target user id',()=>{expect(()=>act("select public.sanaa_customer_account_delete('no');")).toThrow();expect(()=>sql("set role anon;select public.sanaa_customer_account_delete('DELETE');")).toThrow();expect(()=>act(`select public.sanaa_customer_account_delete('DELETE','${B}');`)).toThrow();expect(sql('select count(*) from auth.users')).toBe('2')});
 it('blocks every order, complaint or review history without changing any data',()=>{for(const table of ['orders','complaints','store_reviews']){sql(`insert into public.${table} values('${A}')`);expect(()=>act()).toThrow();expect(sql('select count(*) from auth.users')).toBe('2');expect(sql('select count(*) from public.customer_addresses')).toBe('2');sql(`delete from public.${table}`)}});
 it('blocks seller/admin/multi-role and inactive accounts',()=>{for(const role of ['seller','admin']){sql(`insert into public.user_roles values('${A}','${role}')`);expect(()=>act()).toThrow();sql(`delete from public.user_roles where role='${role}'`)}sql(`update public.profiles set active=false where id='${A}'`);expect(()=>act()).toThrow()});
 it('blocks owned storage objects without orphaning them',()=>{sql(`insert into storage.objects values('${A}')`);expect(()=>act()).toThrow();expect(sql('select count(*) from storage.objects')).toBe('1')});
 it('rolls back earlier cleanup if an unexpected reference prevents the delete',()=>{sql(`insert into public.unexpected_reference values('${A}')`);expect(()=>act()).toThrow();for(const table of ['public.user_roles','public.customer_addresses','public.cart_items','auth.users'])expect(sql(`select count(*) from ${table}`)).toBe('2')});
 it('denies replay after deletion and denies unauthenticated sessions',()=>{act();expect(()=>act()).toThrow();expect(()=>sql("set role authenticated;select public.sanaa_customer_account_delete('DELETE');")).toThrow();expect(sql('select id from auth.users')).toBe(B)});
});
