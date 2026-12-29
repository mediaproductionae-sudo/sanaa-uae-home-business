-- REVIEW ONLY: apply as a NEW managed migration in Lovable after schema comparison.
-- Reuses private catalog-media, product_images, membership/ownership helpers and Storage policies.
-- No changes to RLS, finance, roles or the existing single-image attach function.
create or replace function public.sanaa_product_gallery(
 store_uuid uuid, product_uuid uuid, action text default 'list', object_path text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.require_member();meta jsonb;result jsonb;begin
 if not app_private.owns_store(store_uuid) then raise exception 'not_owner' using errcode='42501';end if;
 perform 1 from public.stores s where s.id=store_uuid and s.status<>'archived' for update;
 if not found then raise exception 'not_owner' using errcode='42501';end if;
 perform 1 from public.products p where p.id=product_uuid and p.store_id=store_uuid and p.status<>'archived' for update;
 if not found then raise exception 'not_owner' using errcode='42501';end if;
 if action is null or action not in ('list','add','primary','remove') then raise exception 'invalid_action' using errcode='22023';end if;
 if action='list' and object_path is not null then raise exception 'invalid_media' using errcode='22023';end if;
 if action<>'list' then
  perform app_private.take_slot('media',20);
  perform set_config('app.audit_reason','seller updated product gallery',true);
  if object_path is null or split_part(object_path,'/',1)<>store_uuid::text then raise exception 'invalid_media' using errcode='22023';end if;
 end if;
 if action='add' then
  if object_path !~ ('^'||store_uuid::text||'/product-[0-9a-f-]{36}\.webp$') then raise exception 'invalid_media' using errcode='22023';end if;
  select o.metadata into meta from storage.objects o where o.bucket_id='catalog-media' and o.name=object_path for share;
  if meta is null or coalesce(meta->>'mimetype','')<>'image/webp' or coalesce(meta->>'size','')!~'^[0-9]{1,8}$' then raise exception 'invalid_media' using errcode='22023';end if;
  if (meta->>'size')::bigint not between 1 and 2097152 then raise exception 'invalid_media' using errcode='22023';end if;
  if exists(select 1 from public.product_images i where i.object_path=sanaa_product_gallery.object_path and (i.product_id<>product_uuid or i.store_id<>store_uuid)) then raise exception 'invalid_media' using errcode='22023';end if;
  if not exists(select 1 from public.product_images i where i.product_id=product_uuid and i.object_path=sanaa_product_gallery.object_path) then
   if (select count(*) from public.product_images i where i.product_id=product_uuid)>=8 then raise exception 'gallery_full' using errcode='22023';end if;
   insert into public.product_images(product_id,store_id,object_path,sort_order)
    select product_uuid,store_uuid,sanaa_product_gallery.object_path,coalesce(max(i.sort_order)+1,0) from public.product_images i where i.product_id=product_uuid;
  end if;
 elsif action='primary' then
  if not exists(select 1 from public.product_images i where i.product_id=product_uuid and i.store_id=store_uuid and i.object_path=sanaa_product_gallery.object_path) then raise exception 'image_not_found' using errcode='22023';end if;
 elsif action='remove' then
  -- Idempotent unlink: the client can retry cleanup after a network failure.
  delete from public.product_images i where i.product_id=product_uuid and i.store_id=store_uuid and i.object_path=sanaa_product_gallery.object_path;
 end if;
 if action<>'list' then
  with ordered as (
   select i.id,row_number() over(order by case when action='primary' and i.object_path=sanaa_product_gallery.object_path then 0 else 1 end,i.sort_order,i.created_at desc,i.id)-1 as position
   from public.product_images i where i.product_id=product_uuid and i.store_id=store_uuid
  ) update public.product_images i set sort_order=ordered.position::integer from ordered where i.id=ordered.id;
 end if;
 select coalesce(jsonb_agg(i.object_path order by i.sort_order,i.created_at desc,i.id),'[]'::jsonb) into result
 from public.product_images i where i.product_id=product_uuid and i.store_id=store_uuid;
 return result;
end $$;
revoke all on function public.sanaa_product_gallery(uuid,uuid,text,text) from public,anon;
grant execute on function public.sanaa_product_gallery(uuid,uuid,text,text) to authenticated;
-- Keep Storage delete policy restricted to unlinked files. Old images and other products are not removed.
