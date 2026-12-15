// @vitest-environment node
// Disposable reconstructed schema only; never point this at a hosted database.
import {beforeAll,beforeEach,afterAll,describe,it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const container=process.env['SELLER_PROFILE_TEST_DOCKER'];
const suite=describe.skipIf(!container);
const database=`avatar_delete_test_${process.pid}_${Date.now()}`;
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333';
const sql=(input:string,db=database)=>execFileSync('docker',['exec','-i',container!,'psql','-U','postgres','-d',db,'-XqAt','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const actor=(id:string,input:string)=>sql(`set role authenticated;set "request.jwt.claim.sub"='${id}';${input}`);
const data={fullNameAr:'أحمد سالم',fullNameEn:'Ahmed Salem',phone:'+971501234567',emirate:'dubai',cityArea:'اختبار',buildingName:'البناية',buildingNumber:'',preferredLanguage:'ar',avatarPath:'',bankHolder:'',bankName:'Example',iban:'AE070331234567890123456',bankCertificatePath:'',vatRegistered:false,trn:''};
const save=(id=A,value:object=data,complete=false)=>actor(id,`select public.sanaa_seller_personal_save('${JSON.stringify(value)}'::jsonb,${complete});`);
const verified=()=>sql(`update auth.users set phone='971501234567',phone_confirmed_at=now() where id='${A}';`);
suite('seller avatar removal and cloud cleanup',()=>{
 beforeAll(()=>{
  if(container!=='sanaa-phase4a-pg')throw Error('Refusing an unrecognized local test container');
  sql(`do $$begin if not exists(select 1 from pg_roles where rolname='anon')then create role anon;end if;if not exists(select 1 from pg_roles where rolname='authenticated')then create role authenticated;end if;end$$;create database ${database};`,'postgres');
  sql(`create schema auth;create schema app_private;create schema storage;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone text,phone_confirmed_at timestamptz,created_at timestamptz default now());
   create function auth.uid()returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table public.profiles(id uuid primary key references auth.users,active boolean default true);
   create table public.user_roles(user_id uuid,role text);create table public.seller_profiles(user_id uuid);
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,unique(bucket_id,name));alter table storage.objects enable row level security;
   create function storage.foldername(name text)returns text[] language sql immutable as $$select string_to_array(name,'/')$$;
   grant usage on schema public,auth,app_private,storage to authenticated,anon;
   grant select,insert,update,delete on storage.objects to authenticated;
   insert into auth.users(id,email,email_confirmed_at)values('${A}','seller-a@example.invalid',now()),('${B}','seller-b@example.invalid',now()),('${C}','buyer@example.invalid',now());
   insert into public.profiles(id)select id from auth.users;insert into public.user_roles values('${A}','seller'),('${B}','seller'),('${C}','customer');insert into public.seller_profiles values('${A}'),('${B}');`);
  const migration=readFileSync('docs/sql/20261125_seller_personal_profile_review.sql','utf8');sql(migration);const removal=readFileSync('docs/sql/20261215_seller_avatar_remove_review.sql','utf8');sql(removal);sql(removal);
 });
 beforeEach(()=>sql(`truncate app_private.seller_avatar_deletions,public.seller_personal_details,public.seller_bank_details,storage.objects;update public.profiles set active=true;update auth.users set phone=null,phone_confirmed_at=null,email_confirmed_at=now();`));
 afterAll(()=>{if(container==='sanaa-phase4a-pg')sql(`drop database if exists ${database} with(force);`,'postgres')});
 const avatar=`${A}/avatar/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`,newAvatar=`${A}/avatar/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp`,bank=`${A}/bank/cccccccc-cccc-4ccc-8ccc-cccccccccccc.pdf`;
 const upload=(path:string,user=A)=>actor(user,`insert into storage.objects(bucket_id,name)values('seller-profile-private','${path}');`);
 const action=(name='pending',path:string|null=null,expected:string|null=null,paths:string[]|null=null,user=A)=>JSON.parse(actor(user,`select public.sanaa_seller_avatar_action('${name}',${path?`'${path}'`:'null'},${expected?`'${expected}'`:'null'},${paths?`array[${paths.map(p=>`'${p}'`).join(',')}]::text[]`:'null'});`));
 it('unlinks the saved avatar immediately without changing bank or profile fields',()=>{upload(avatar);upload(bank);save(A,{...data,avatarPath:avatar,bankCertificatePath:bank});const removed=action('remove',avatar,avatar);expect(removed.profile.draft.avatarPath).toBe('');expect(removed.profile.draft.bankCertificatePath).toBe(bank);expect(removed.profile.draft.fullNameAr).toBe(data.fullNameAr);expect(removed.pendingPaths).toEqual([avatar]);expect(sql('select count(*) from storage.objects')).toBe('2')});
 it('requires actual Storage deletion before acknowledgement and persists retries',()=>{upload(avatar);save(A,{...data,avatarPath:avatar});action('remove',avatar,avatar);expect(()=>action('ack',null,null,[avatar])).toThrow();expect(action().pendingPaths).toEqual([avatar]);actor(A,`delete from storage.objects where name='${avatar}'`);expect(action('ack',null,null,[avatar]).pendingPaths).toEqual([]);expect(sql('select cleaned_at is not null from app_private.seller_avatar_deletions')).toBe('t')});
 it('handles a newly uploaded unsaved preview and the previous saved avatar, preserving bank files',()=>{upload(avatar);upload(newAvatar);upload(bank);save(A,{...data,avatarPath:avatar,bankCertificatePath:bank});const r=action('remove',newAvatar,avatar);expect(new Set(r.pendingPaths)).toEqual(new Set([avatar,newAvatar]));expect(r.profile.draft.avatarPath).toBe('');expect(r.profile.draft.bankCertificatePath).toBe(bank)});
 it('rejects foreign user paths, bank files, anonymous and customer-only callers',()=>{upload(avatar);save(A,{...data,avatarPath:avatar});expect(()=>action('remove',avatar,avatar,null,B)).toThrow();expect(()=>action('remove',bank,avatar)).toThrow();expect(()=>action('pending',null,null,null,C)).toThrow();expect(()=>sql("set role anon;select public.sanaa_seller_avatar_action('pending')")).toThrow();expect(action().profile.draft.avatarPath).toBe(avatar)});
 it('does not unlink a concurrently changed avatar',()=>{upload(avatar);upload(newAvatar);save(A,{...data,avatarPath:newAvatar});expect(()=>action('remove',avatar,avatar)).toThrow();expect(action().profile.draft.avatarPath).toBe(newAvatar);expect(action().pendingPaths).toEqual([])});
 it('rejects reviving a removed path even after the file is re-uploaded',()=>{upload(avatar);save(A,{...data,avatarPath:avatar});action('remove',avatar,avatar);actor(A,`delete from storage.objects where name='${avatar}'`);action('ack',null,null,[avatar]);upload(avatar);expect(()=>save(A,{...data,avatarPath:avatar})).toThrow();expect(action().profile.draft.avatarPath).toBe('')});
 it('allows deleting an optional avatar before the first profile save',()=>{upload(newAvatar);const r=action('remove',newAvatar,'');expect(r.profile.draft.avatarPath).toBe('');expect(r.pendingPaths).toEqual([newAvatar]);expect(sql('select count(*) from public.seller_personal_details')).toBe('0')});
 it('rejects direct cleanup-queue reads/writes and suspended accounts',()=>{expect(()=>actor(A,'select * from app_private.seller_avatar_deletions')).toThrow();sql(`update public.profiles set active=false where id='${A}'`);expect(()=>action()).toThrow()});
});
