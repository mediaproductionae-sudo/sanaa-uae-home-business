CREATE OR REPLACE FUNCTION public.sanaa_save_store(store_uuid uuid, name_ar text, description text, category_uuid uuid, emirate public.emirate_code, area_code text, hours jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare actor uuid:=app_private.require_member(); seller uuid; result uuid:=coalesce(store_uuid,gen_random_uuid()); administrator boolean:=app_private.permitted('stores.manage'); begin
 perform app_private.take_slot('store',30);
 if store_uuid is null then
  select id into seller from public.seller_profiles where user_id=actor;
  if seller is null or not app_private.has_role('seller') then raise exception 'seller_required' using errcode='42501'; end if;
 else
  perform 1 from public.stores where id=store_uuid and status<>'archived' for update;
  if not found or not (administrator or app_private.owns_store(store_uuid)) then raise exception 'not_owner' using errcode='42501'; end if;
 end if;
 if name_ar is null or char_length(trim(name_ar)) not between 2 and 120 or description is null or char_length(description)>2000 or area_code is null or char_length(trim(area_code)) not between 2 and 80 or jsonb_typeof(hours) is distinct from 'object' or length(hours::text)>2000 or emirate is null
 or not exists(select 1 from public.categories where id=category_uuid and active) then raise exception 'invalid_store' using errcode='22023'; end if;
 perform set_config('app.audit_reason',case when administrator and store_uuid is not null then 'administrator changed seller store presentation' else 'seller changed store presentation' end,true);
 if store_uuid is null then
  perform pg_advisory_xact_lock(hashtextextended(seller::text,5));
  if (select count(*) from public.stores where seller_id=seller)>=5 then raise exception 'store_limit' using errcode='22023'; end if;
  insert into public.stores(id,seller_id,category_id,slug,name_ar,description,emirate,area_code,hours,status,onboarding_status)
  values(result,seller,category_uuid,'store-'||(floor(extract(epoch from clock_timestamp())*1000))::bigint::text,trim(name_ar),description,emirate,trim(area_code),hours,'active','submitted');
 else
  update public.stores set name_ar=trim(sanaa_save_store.name_ar),description=sanaa_save_store.description,category_id=category_uuid,
  emirate=sanaa_save_store.emirate,area_code=trim(sanaa_save_store.area_code),hours=sanaa_save_store.hours,updated_at=now() where id=store_uuid;
 end if; return result;
end $$;
CREATE OR REPLACE FUNCTION public.sanaa_archive_store(store_uuid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare actor uuid:=app_private.require_member(); administrator boolean:=app_private.permitted('stores.manage'); begin
 perform app_private.take_slot('store_archive',10);
 perform 1 from public.stores where id=store_uuid for update;
 if not found or not (administrator or app_private.owns_store(store_uuid)) then raise exception 'not_owner' using errcode='42501'; end if;
 perform set_config('app.audit_reason',case when administrator then 'administrator archived seller store; historical orders and complaints retained' else 'store removed by its owner; historical orders and complaints retained' end,true);
 update public.products set status='archived',updated_at=now() where store_id=store_uuid and status<>'archived';
 update public.stores set status='archived',updated_at=now() where id=store_uuid and status<>'archived';
end $$;
CREATE OR REPLACE FUNCTION public.sanaa_save_product(product_uuid uuid,store_uuid uuid,category_uuid uuid,sku text,name_ar text,description text,kind text,price_minor bigint,stock integer,publication public.product_status) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare actor uuid:=app_private.require_member(); result uuid:=coalesce(product_uuid,gen_random_uuid()); old_quantity integer; administrator boolean:=app_private.permitted('catalog.manage'); begin
 perform app_private.take_slot('product',40);
 perform 1 from public.stores where id=store_uuid and status<>'archived' for update;
 if not found or not (administrator or app_private.owns_store(store_uuid)) then raise exception 'not_owner' using errcode='42501'; end if;
 if name_ar is null or char_length(trim(name_ar)) not between 2 and 160 or description is null or char_length(description)>4000 or sku is null or char_length(trim(sku)) not between 1 and 80 or kind is null or kind not in ('product','service') or price_minor is null or price_minor<0 or price_minor>9000000000000 or stock is null or stock<0 or stock>1000000 or publication is null or publication not in ('draft','published','paused') or not exists(select 1 from public.categories where id=category_uuid and active)
 then raise exception 'invalid_product' using errcode='22023'; end if;
 perform set_config('app.audit_reason',case when administrator then 'administrator changed seller catalog data; no financial history altered' else 'seller changed catalog data; no financial history altered' end,true);
 if product_uuid is null then
  insert into public.products(id,store_id,category_id,sku,name_ar,description,kind,price_minor,inventory_quantity,status)
  values(result,store_uuid,category_uuid,trim(sku),trim(name_ar),description,kind,price_minor,stock,publication); old_quantity:=0;
 else
  select inventory_quantity into old_quantity from public.products where id=product_uuid and store_id=store_uuid and status<>'archived' for update;
  if not found then raise exception 'not_owner' using errcode='42501'; end if;
  update public.products set category_id=category_uuid,sku=trim(sanaa_save_product.sku),name_ar=trim(sanaa_save_product.name_ar),description=sanaa_save_product.description,
  kind=sanaa_save_product.kind,price_minor=sanaa_save_product.price_minor,inventory_quantity=stock,status=publication,updated_at=now() where id=product_uuid;
 end if;
 if old_quantity<>stock then insert into public.inventory_movements(product_id,quantity_delta,reason,idempotency_key,actor_id) values(result,stock-old_quantity,case when administrator then 'administrator catalog stock adjustment' else 'seller catalog stock adjustment' end,gen_random_uuid()::text,actor); end if;
 return result;
end $$;
CREATE OR REPLACE FUNCTION public.sanaa_archive_product(product_uuid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare actor uuid:=app_private.require_member(); parent uuid; administrator boolean:=app_private.permitted('catalog.manage'); begin
 perform app_private.take_slot('product',40);
 select store_id into parent from public.products where id=product_uuid;
 if not found then raise exception 'not_owner' using errcode='42501'; end if;
 perform 1 from public.stores where id=parent for update;
 if not (administrator or app_private.owns_store(parent)) then raise exception 'not_owner' using errcode='42501'; end if;
 perform set_config('app.audit_reason',case when administrator then 'administrator archived seller product, preserving references' else 'seller archived product, preserving references' end,true);
 update public.products set status='archived',updated_at=now() where id=product_uuid;
end $$;
REVOKE ALL ON FUNCTION public.sanaa_save_store(uuid,text,text,uuid,public.emirate_code,text,jsonb),public.sanaa_archive_store(uuid),public.sanaa_save_product(uuid,uuid,uuid,text,text,text,text,bigint,integer,public.product_status),public.sanaa_archive_product(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sanaa_save_store(uuid,text,text,uuid,public.emirate_code,text,jsonb),public.sanaa_archive_store(uuid),public.sanaa_save_product(uuid,uuid,uuid,text,text,text,text,bigint,integer,public.product_status),public.sanaa_archive_product(uuid) TO authenticated;