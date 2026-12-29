-- REVIEW ONLY: reconcile with localization phase migration first. Reuse its existing tables when present.
alter table public.stores add column if not exists original_language text not null default 'ar' check(original_language in ('ar','en'));
alter table public.products add column if not exists original_language text not null default 'ar' check(original_language in ('ar','en'));
create table if not exists public.store_translations(id uuid primary key default gen_random_uuid(),store_id uuid not null references public.stores(id)on delete cascade,language text not null,name text not null default '',description text not null default '',approved boolean not null default false,updated_at timestamptz not null default now(),unique(store_id,language));
create table if not exists public.product_translations(id uuid primary key default gen_random_uuid(),product_id uuid not null references public.products(id)on delete cascade,language text not null,name text not null default '',description text not null default '',approved boolean not null default false,updated_at timestamptz not null default now(),unique(product_id,language));
alter table public.store_translations enable row level security;alter table public.product_translations enable row level security;
revoke all on public.store_translations,public.product_translations from public,anon,authenticated;
grant select on public.store_translations,public.product_translations to anon,authenticated;
drop policy if exists store_translations_cloud_read on public.store_translations;
create policy store_translations_cloud_read on public.store_translations for select to anon,authenticated using((approved and app_private.public_store(store_id))or app_private.owns_store(store_id)or app_private.permitted('catalog.manage'));
drop policy if exists product_translations_cloud_read on public.product_translations;
create policy product_translations_cloud_read on public.product_translations for select to anon,authenticated using((approved and app_private.public_product(product_id))or exists(select 1 from public.products p where p.id=product_id and app_private.owns_store(p.store_id))or app_private.permitted('catalog.manage'));
create or replace function app_private.persist_catalog_translations(entity text,entity_id uuid,payload jsonb)returns void language plpgsql security definer set search_path='' as $$
declare original text:=payload->>'originalLanguage';lang text;v jsonb;begin
 if original is null or original not in('ar','en') or jsonb_typeof(payload->'translations') is distinct from 'object' then raise exception 'invalid_translation';end if;
 if (payload->'translations')-array['ar','en']<>'{}'::jsonb then raise exception 'invalid_translation';end if;
 foreach lang in array array['ar','en'] loop
  v:=payload->'translations'->lang;
  if v is null then v:='{"name":"","description":"","approved":false}';end if;
  if jsonb_typeof(v)<>'object' or v-array['name','description','approved']<>'{}'::jsonb or (v?'name' and jsonb_typeof(v->'name')<>'string')or(v?'description' and jsonb_typeof(v->'description')<>'string')or(v?'approved' and jsonb_typeof(v->'approved')<>'boolean')or char_length(coalesce(v->>'name',''))>160 or char_length(coalesce(v->>'description',''))>4000 then raise exception 'invalid_translation';end if;
  if entity='store' then insert into public.store_translations(store_id,language,name,description,approved)values(entity_id,lang,coalesce(v->>'name',''),coalesce(v->>'description',''),coalesce((v->>'approved')::boolean,false))on conflict(store_id,language)do update set name=excluded.name,description=excluded.description,approved=excluded.approved,updated_at=now();
  elsif entity='product' then insert into public.product_translations(product_id,language,name,description,approved)values(entity_id,lang,coalesce(v->>'name',''),coalesce(v->>'description',''),coalesce((v->>'approved')::boolean,false))on conflict(product_id,language)do update set name=excluded.name,description=excluded.description,approved=excluded.approved,updated_at=now();
  else raise exception 'invalid_translation';end if;
 end loop;
end $$;
revoke all on function app_private.persist_catalog_translations(text,uuid,jsonb)from public,anon,authenticated,service_role;
create or replace function public.sanaa_save_store_cloud(payload jsonb)returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;activity text:=payload->>'activity';old_status public.store_status;begin
 perform app_private.require_member();
 if jsonb_typeof(payload)<>'object' or payload-array['storeId','name','description','categoryId','emirate','area','hours','phone','activity','active','originalLanguage','translations']<>'{}'::jsonb or jsonb_typeof(payload->'active') is distinct from 'boolean' or jsonb_typeof(payload->'activity') is distinct from 'string' or char_length(trim(activity))not between 1 and 80 then raise exception 'invalid_store';end if;
 if nullif(payload->>'storeId','') is not null then if not (app_private.owns_store((payload->>'storeId')::uuid) or app_private.permitted('stores.manage'))then raise exception 'not_owner' using errcode='42501';end if;select status into old_status from public.stores where id=(payload->>'storeId')::uuid for update;end if;
 result:=public.sanaa_save_store_with_phone(nullif(payload->>'storeId','')::uuid,payload->>'name',payload->>'description',(payload->>'categoryId')::uuid,(payload->>'emirate')::public.emirate_code,payload->>'area',payload->'hours',payload->>'phone');
 perform app_private.persist_catalog_translations('store',result,payload);
 update public.stores set original_language=payload->>'originalLanguage',contact=jsonb_set(coalesce(contact,'{}'),'{activity}',to_jsonb(trim(activity))),status=case when old_status in('suspended','rejected','archived') then old_status when not(payload->>'active')::boolean then 'draft'::public.store_status when old_status='draft' then 'pending'::public.store_status else status end where id=result;
 return result;
end $$;
create or replace function public.sanaa_save_product_cloud(payload jsonb)returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;begin
 perform app_private.require_member();
 if jsonb_typeof(payload)<>'object' or payload-array['productId','storeId','categoryId','sku','name','description','kind','priceMinor','stock','publication','originalLanguage','translations']<>'{}'::jsonb then raise exception 'invalid_product';end if;
 result:=public.sanaa_save_product(nullif(payload->>'productId','')::uuid,(payload->>'storeId')::uuid,(payload->>'categoryId')::uuid,payload->>'sku',payload->>'name',payload->>'description',payload->>'kind',(payload->>'priceMinor')::bigint,(payload->>'stock')::integer,(payload->>'publication')::public.product_status);
 perform app_private.persist_catalog_translations('product',result,payload);
 update public.products set original_language=payload->>'originalLanguage' where id=result;
 return result;
end $$;
revoke all on function public.sanaa_save_store_cloud(jsonb),public.sanaa_save_product_cloud(jsonb)from public,anon;
grant execute on function public.sanaa_save_store_cloud(jsonb),public.sanaa_save_product_cloud(jsonb)to authenticated;
-- Seller cannot use "active" to reverse an administrative suspension/rejection/archive.
