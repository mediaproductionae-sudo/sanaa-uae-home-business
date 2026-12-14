-- REVIEW ONLY: reuse carts/cart_items; no changes to converted carts, orders or payment records.
begin;
create table if not exists app_private.customer_favorites(user_id uuid not null references public.profiles(id) on delete cascade,product_id uuid not null references public.products(id),primary key(user_id,product_id));
revoke all on app_private.customer_favorites from public,anon,authenticated,service_role;
create or replace function public.sanaa_shopping_state(payload jsonb default null)returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.require_member();cart_uuid uuid;line jsonb;pid uuid;qty integer;begin
 perform 1 from public.profiles where id=actor for update;
 select c.id into cart_uuid from public.carts c where c.customer_id=actor and c.status='active';
 if payload is not null then
  perform app_private.take_slot('shopping',120);
  if jsonb_typeof(payload)<>'object' or payload-array['favorites','cart']<>'{}'::jsonb or jsonb_typeof(payload->'favorites') is distinct from 'array' or jsonb_typeof(payload->'cart') is distinct from 'array' then raise exception 'invalid_shopping';end if;
  if jsonb_array_length(payload->'favorites')>500 or jsonb_array_length(payload->'cart')>100 then raise exception 'invalid_shopping';end if;
  if cart_uuid is null then insert into public.carts(customer_id)values(actor)returning id into cart_uuid;end if;
  if exists(select 1 from public.cart_items where cart_id=cart_uuid and variant_id is not null) then raise exception 'variant_cart_requires_checkout_ui';end if;
  delete from app_private.customer_favorites where user_id=actor;
  for line in select value from jsonb_array_elements(payload->'favorites') loop
   if jsonb_typeof(line)<>'string' then raise exception 'invalid_shopping';end if;pid:=(line#>>'{}')::uuid;
   if not app_private.public_product(pid) then raise exception 'invalid_shopping';end if;
   insert into app_private.customer_favorites values(actor,pid)on conflict do nothing;
  end loop;
  delete from public.cart_items where cart_id=cart_uuid;
  for line in select value from jsonb_array_elements(payload->'cart') loop
   if jsonb_typeof(line)<>'object' or line-array['productId','quantity']<>'{}'::jsonb or jsonb_typeof(line->'productId') is distinct from 'string' or jsonb_typeof(line->'quantity') is distinct from 'number' or (line->>'quantity')!~ '^[0-9]{1,2}$' then raise exception 'invalid_shopping';end if;
   pid:=(line->>'productId')::uuid;qty:=(line->>'quantity')::integer;
   if qty not between 1 and 99 or not exists(select 1 from public.products p where p.id=pid and app_private.public_product(p.id) and (p.kind='service' or p.inventory_quantity>=qty)) then raise exception 'invalid_shopping';end if;
   insert into public.cart_items(cart_id,product_id,quantity)values(cart_uuid,pid,qty);
  end loop;
 end if;
 return jsonb_build_object('favorites',coalesce((select jsonb_agg(product_id order by product_id)from app_private.customer_favorites where user_id=actor),'[]'::jsonb),
 'cart',coalesce((select jsonb_agg(jsonb_build_object('productId',i.product_id,'quantity',i.quantity)order by i.product_id)from public.cart_items i where i.cart_id=cart_uuid),'[]'::jsonb));
end $$;
revoke all on function public.sanaa_shopping_state(jsonb)from public,anon;
grant execute on function public.sanaa_shopping_state(jsonb)to authenticated;
-- Browser uses opaque product UUIDs; no caller user id, no stock reservation or payment execution.
commit;
