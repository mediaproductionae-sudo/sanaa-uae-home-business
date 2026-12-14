-- REVIEW ONLY. Compare bucket/policies and existing schema before a new managed migration.
-- Reuses stores.logo_path/cover_path, product_images, and catalog-media. No data backfill.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('catalog-media','catalog-media',false,2097152,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];
drop policy if exists catalog_upload_owner_v2 on storage.objects;
create policy catalog_upload_owner_v2 on storage.objects for insert to authenticated with check(bucket_id='catalog-media' and app_private.owns_store(app_private.path_store(name)) and name ~ '^[0-9a-f-]{36}/(logo|cover|product)-[0-9a-f-]{36}\.webp$');
drop policy if exists catalog_delete_unlinked_v2 on storage.objects;
create policy catalog_delete_unlinked_v2 on storage.objects for delete to authenticated using(bucket_id='catalog-media' and app_private.owns_store(app_private.path_store(name))
and not exists(select 1 from public.stores s where s.logo_path=name or s.cover_path=name)
and not exists(select 1 from public.product_images i where i.object_path=name));
-- Existing catalog_media_read is retained: only owners/reviewers or published store/product references can read.
create or replace function public.sanaa_catalog_image_attach(store_uuid uuid,product_uuid uuid,purpose text,object_path text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.require_member();m jsonb;begin
 if not app_private.owns_store(store_uuid) then raise exception 'not_owner' using errcode='42501';end if;
 perform 1 from public.stores s where s.id=store_uuid for update;
 if purpose is null or purpose not in ('logo','cover','product') or (purpose='product' and product_uuid is null) or (purpose<>'product' and product_uuid is not null) then raise exception 'invalid_media' using errcode='22023';end if;
 if object_path is null or object_path !~ ('^'||store_uuid::text||'/'||purpose||'-[0-9a-f-]{36}\.webp$') then raise exception 'invalid_media' using errcode='22023';end if;
 select o.metadata into m from storage.objects o where o.bucket_id='catalog-media' and o.name=object_path for share;
 if m is null or coalesce(m->>'mimetype','')<>'image/webp' or coalesce(m->>'size','') !~ '^[0-9]{1,8}$' then raise exception 'invalid_media' using errcode='22023';end if;
 if (m->>'size')::bigint not between 1 and 2097152 then raise exception 'invalid_media' using errcode='22023';end if;
 perform app_private.take_slot('media',20);
 perform set_config('app.audit_reason','seller attached a cloud catalog image',true);
 if purpose='product' then
  if not exists(select 1 from public.products p where p.id=product_uuid and p.store_id=store_uuid and p.status<>'archived') then raise exception 'not_owner' using errcode='42501';end if;
  -- A single primary uploaded image. Existing additional images are preserved.
  delete from public.product_images i where i.product_id=product_uuid and i.store_id=store_uuid and i.sort_order=0;
  insert into public.product_images(product_id,store_id,object_path,sort_order)values(product_uuid,store_uuid,object_path,0);
 elsif purpose='logo' then update public.stores set logo_path=object_path,updated_at=now() where id=store_uuid;
 else update public.stores set cover_path=object_path,updated_at=now() where id=store_uuid;end if;
end $$;
create or replace function public.sanaa_catalog_image_remove(store_uuid uuid,product_uuid uuid,purpose text,object_path text) returns void
language plpgsql security definer set search_path='' as $$begin
 perform app_private.require_member();
 if not app_private.owns_store(store_uuid) then raise exception 'not_owner' using errcode='42501';end if;
 perform 1 from public.stores s where s.id=store_uuid for update;
 if object_path is null or split_part(object_path,'/',1)<>store_uuid::text then raise exception 'invalid_media' using errcode='22023';end if;
 perform set_config('app.audit_reason','seller unlinked a cloud catalog image',true);
 if purpose='product' and product_uuid is not null then
  if not exists(select 1 from public.products p where p.id=product_uuid and p.store_id=store_uuid) then raise exception 'not_owner' using errcode='42501';end if;
  delete from public.product_images i where i.product_id=product_uuid and i.store_id=store_uuid and i.object_path=sanaa_catalog_image_remove.object_path;
 elsif purpose='logo' and product_uuid is null then update public.stores set logo_path=null,updated_at=now() where id=store_uuid and logo_path=object_path;
 elsif purpose='cover' and product_uuid is null then update public.stores set cover_path=null,updated_at=now() where id=store_uuid and cover_path=object_path;
 else raise exception 'invalid_media' using errcode='22023';end if;
end $$;
revoke all on function public.sanaa_catalog_image_attach(uuid,uuid,text,text),public.sanaa_catalog_image_remove(uuid,uuid,text,text) from public,anon;
grant execute on function public.sanaa_catalog_image_attach(uuid,uuid,text,text),public.sanaa_catalog_image_remove(uuid,uuid,text,text) to authenticated;
-- Existing wider Storage policies must be reviewed and narrowed in Lovable; permissive policies combine with OR.
-- Do not grant public object access or store identity documents in this bucket.
commit;
