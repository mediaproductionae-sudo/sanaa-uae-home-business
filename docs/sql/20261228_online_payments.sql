-- Online card payments: server-priced checkout, payment recording and seller settlement statement.
-- Test (sandbox) payments never confirm orders or change stock, so they cannot reach delivery operations.
alter table public.payment_intents drop constraint payment_intents_provider_check;
alter table public.payment_intents add constraint payment_intents_provider_check check (provider in ('simulation','stripe'));
alter table public.payment_events drop constraint payment_events_provider_check;
alter table public.payment_events add constraint payment_events_provider_check check (provider in ('simulation','stripe'));
alter table public.payment_intents add column environment text check (environment in ('sandbox','live'));
alter table public.payment_intents add constraint stripe_environment_required check (provider <> 'stripe' or environment is not null);

create table public.seller_payouts (
 id uuid primary key default gen_random_uuid(),
 intent_id uuid not null references public.payment_intents(id),
 order_id uuid not null references public.orders(id),
 seller_order_id uuid not null unique references public.seller_orders(id),
 store_id uuid not null references public.stores(id),
 environment text not null check (environment in ('sandbox','live')),
 gross_minor public.minor_amount not null check (gross_minor > 0),
 commission_minor public.minor_amount not null,
 vat_minor public.minor_amount not null,
 stripe_fee_minor public.minor_amount,
 net_minor bigint generated always as (gross_minor - commission_minor - vat_minor - coalesce(stripe_fee_minor,0)) stored,
 paid_at timestamptz,
 paid_by uuid references public.profiles(id),
 transfer_reference text check (char_length(transfer_reference) between 3 and 200),
 refunded_at timestamptz,
 created_at timestamptz not null default now(),
 check ((paid_at is null) = (transfer_reference is null))
);
create index seller_payouts_intent on public.seller_payouts(intent_id);
create index seller_payouts_order on public.seller_payouts(order_id);
create index seller_payouts_store on public.seller_payouts(store_id);
create index seller_payouts_environment_created on public.seller_payouts(environment, created_at desc);
revoke all on public.seller_payouts from public, anon, authenticated;
grant select on public.seller_payouts to authenticated;
grant select, insert, update on public.seller_payouts to service_role;
alter table public.seller_payouts enable row level security;
create policy seller_payouts_finance on public.seller_payouts for select to authenticated using ((select app_private.permitted('finance.read')));
create trigger audit_mutations after insert or update or delete on public.seller_payouts for each row execute function app_private.audit_change();

-- The actual card fee is split by each seller's share; the largest share takes the rounding remainder.
create function app_private.allocate_stripe_fee(intent uuid, fee bigint) returns void language plpgsql security definer set search_path='' as $$
declare total bigint; sellers integer; position integer := 0; remaining bigint := fee; share bigint; r record; begin
 if fee is null or exists(select 1 from public.seller_payouts where intent_id=intent and stripe_fee_minor is not null) then return; end if;
 select sum(gross_minor), count(*) into total, sellers from public.seller_payouts where intent_id=intent;
 for r in select id, gross_minor from public.seller_payouts where intent_id=intent order by gross_minor, id loop
  position := position + 1;
  share := case when position=sellers then remaining else fee * r.gross_minor / total end;
  update public.seller_payouts set stripe_fee_minor=share where id=r.id;
  remaining := remaining - share;
 end loop;
end $$;
revoke all on function app_private.allocate_stripe_fee(uuid,bigint) from public, anon, authenticated;

-- Buyer checkout. Prices always come from the catalog, never from the browser.
create function public.sanaa_checkout_create(p_items jsonb, p_environment text, p_request_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid := app_private.require_member(); a public.customer_addresses; phone_number text; hash text;
 o public.orders; i public.payment_intents; p public.products; line jsonb; r record; total bigint := 0; seller_order uuid; begin
 if p_environment is null or p_environment not in ('sandbox','live') or p_request_key is null or char_length(p_request_key) not between 16 and 200
  or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'invalid_checkout' using errcode='22023'; end if;
 if jsonb_array_length(p_items) not between 1 and 50 then raise exception 'invalid_checkout' using errcode='22023'; end if;
 for line in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(line) <> 'object' or line - array['productId','quantity'] <> '{}'::jsonb or jsonb_typeof(line->'productId') is distinct from 'string'
   or coalesce(line->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_checkout' using errcode='22023'; end if;
 end loop;
 if (select count(distinct (value->>'productId')::uuid) from jsonb_array_elements(p_items)) <> jsonb_array_length(p_items) then raise exception 'invalid_checkout' using errcode='22023'; end if;
 perform app_private.take_slot('checkout',20);
 perform 1 from public.profiles where id=actor for update;
 select md5(p_environment || jsonb_agg(value order by value->>'productId')::text) into hash from jsonb_array_elements(p_items);
 select * into o from public.orders where customer_id=actor and idempotency_key=p_request_key;
 if found then
  select * into i from public.payment_intents where order_id=o.id and provider='stripe';
  if o.request_hash <> hash or i.id is null or i.status not in ('created','pending') then raise exception 'checkout_key_used' using errcode='22023'; end if;
 else
  select x.* into a from public.customer_addresses x where x.customer_id=actor and x.archived_at is null
  order by exists(select 1 from app_private.customer_account_address m where m.user_id=actor and m.address_id=x.id) desc, x.created_at, x.id limit 1;
  if a.id is null then raise exception 'address_required' using errcode='22023'; end if;
  phone_number := coalesce((select c.phone from app_private.customer_contact c where c.user_id=actor), a.phone, '');
  if phone_number = '' then raise exception 'phone_required' using errcode='22023'; end if;
  for r in select (value->>'productId')::uuid as product_id, (value->>'quantity')::integer as quantity from jsonb_array_elements(p_items) order by 1 loop
   select * into p from public.products where id=r.product_id for share;
   if not found or not app_private.public_product(p.id) or p.currency <> 'AED' or p.price_minor <= 0 then raise exception 'product_unavailable' using errcode='22023'; end if;
   if p.kind='product' and p.inventory_quantity < r.quantity then raise exception 'out_of_stock' using errcode='22023'; end if;
   total := total + p.price_minor * r.quantity;
  end loop;
  if total < 200 then raise exception 'amount_too_small' using errcode='22023'; end if;
  if total > 99999999 then raise exception 'amount_too_large' using errcode='22023'; end if;
  insert into public.orders(customer_id,idempotency_key,request_hash,subtotal_minor,delivery_minor,total_minor,delivery_address_snapshot)
  values(actor,p_request_key,hash,total,0,total,jsonb_build_object('label',a.label,'emirate',a.emirate,'area_code',a.area_code,
   'address_lines',concat_ws('، ',nullif(a.address_lines,''),nullif(a.region_name,'')),'recipient_name',a.recipient_name,'phone',phone_number)) returning * into o;
  for r in select pr.store_id, sum(pr.price_minor * (l.value->>'quantity')::integer)::bigint as subtotal
   from jsonb_array_elements(p_items) l join public.products pr on pr.id=(l.value->>'productId')::uuid group by pr.store_id order by pr.store_id loop
   insert into public.seller_orders(order_id,store_id,subtotal_minor,total_minor) values(o.id,r.store_id,r.subtotal,r.subtotal) returning id into seller_order;
   insert into public.order_items(order_id,seller_order_id,store_id,product_id,product_name_snapshot,sku_snapshot,quantity,unit_price_minor,total_minor)
   select o.id,seller_order,pr.store_id,pr.id,pr.name_ar,pr.sku,(l.value->>'quantity')::integer,pr.price_minor,pr.price_minor*(l.value->>'quantity')::integer
   from jsonb_array_elements(p_items) l join public.products pr on pr.id=(l.value->>'productId')::uuid where pr.store_id=r.store_id;
  end loop;
  insert into public.payment_intents(order_id,provider,environment,idempotency_key,amount_minor,expires_at)
  values(o.id,'stripe',p_environment,'stripe:'||o.id,total,now()+interval '1 hour') returning * into i;
 end if;
 return jsonb_build_object('orderId',o.id,'intentId',i.id,'amountMinor',i.amount_minor,'createdAt',floor(extract(epoch from i.created_at))::bigint,
  'lines',(select jsonb_agg(jsonb_build_object('name',x.product_name_snapshot,'unitMinor',x.unit_price_minor,'quantity',x.quantity) order by x.product_id) from public.order_items x where x.order_id=o.id));
end $$;
revoke all on function public.sanaa_checkout_create(jsonb,text,text) from public, anon;
grant execute on function public.sanaa_checkout_create(jsonb,text,text) to authenticated;

-- Server only: record a payment confirmed by the payment provider (safe to repeat).
create function public.sanaa_payment_record(p jsonb) returns void language plpgsql security definer set search_path='' as $$
declare i public.payment_intents; event_uuid uuid; fee bigint := (p->>'feeMinor')::bigint; so public.seller_orders; r record; sold integer; begin
 select * into i from public.payment_intents where id=(p->>'intentId')::uuid and provider='stripe' for update;
 if not found or i.environment is distinct from p->>'environment' or i.order_id is distinct from (p->>'orderId')::uuid
  or coalesce(p->>'paymentId','')='' or coalesce(p->>'eventId','')='' then raise exception 'payment_mismatch' using errcode='22023'; end if;
 if (p->>'amountMinor')::bigint is distinct from i.amount_minor or lower(p->>'currency') is distinct from 'aed' then raise exception 'payment_amount_mismatch' using errcode='22023'; end if;
 if i.status in ('succeeded','partially_refunded','refunded') then perform app_private.allocate_stripe_fee(i.id,fee); return; end if;
 insert into public.payment_events(intent_id,provider,provider_event_id,event_type,payload_hash,verified_at)
 values(i.id,'stripe',p->>'eventId',p->>'eventType',md5(p::text),now()) on conflict(provider,provider_event_id) do nothing returning id into event_uuid;
 if event_uuid is null then return; end if;
 perform set_config('app.audit_reason','card payment received',true);
 insert into public.payment_transactions(intent_id,order_id,event_id,provider_transaction_id,kind,amount_minor,gateway_fee_minor)
 values(i.id,i.order_id,event_uuid,p->>'paymentId','capture',i.amount_minor,coalesce(fee,0));
 update public.payment_intents set status='succeeded', provider_intent_id=p->>'paymentId' where id=i.id;
 for so in select * from public.seller_orders where order_id=i.order_id order by id for update loop
  insert into public.seller_payouts(intent_id,order_id,seller_order_id,store_id,environment,gross_minor,commission_minor,vat_minor)
  values(i.id,i.order_id,so.id,so.store_id,i.environment,so.total_minor,(so.total_minor*500+5000)/10000,(so.total_minor*500+5000)/10000);
  if i.environment='live' then
   update public.seller_orders set status='confirmed' where id=so.id;
   insert into public.order_status_history(seller_order_id,from_status,to_status,source,reason) values(so.id,so.status,'confirmed','payment_event','card payment received');
  end if;
 end loop;
 perform app_private.allocate_stripe_fee(i.id,fee);
 if i.environment='live' then
  update public.orders set status='confirmed', updated_at=now() where id=i.order_id;
  for r in select x.id, x.product_id, x.quantity, pr.inventory_quantity from public.order_items x join public.products pr on pr.id=x.product_id
   where x.order_id=i.order_id and pr.kind='product' order by x.product_id for update of pr loop
   sold := least(r.quantity, r.inventory_quantity);
   if sold > 0 then
    update public.products set inventory_quantity=inventory_quantity-sold, updated_at=now() where id=r.product_id;
    insert into public.inventory_movements(product_id,order_item_id,quantity_delta,reason,idempotency_key) values(r.product_id,r.id,-sold,'sold online','sale:'||r.id);
   end if;
  end loop;
 end if;
 delete from public.cart_items ci using public.carts c, public.orders o, public.order_items x
 where o.id=i.order_id and x.order_id=o.id and c.customer_id=o.customer_id and c.status='active' and ci.cart_id=c.id and ci.product_id=x.product_id;
end $$;

create function public.sanaa_payment_close(p_intent uuid, p_environment text, p_status text) returns void language plpgsql security definer set search_path='' as $$
declare i public.payment_intents; so public.seller_orders; begin
 if p_status not in ('failed','expired') then raise exception 'invalid_status' using errcode='22023'; end if;
 select * into i from public.payment_intents where id=p_intent and provider='stripe' for update;
 if not found or i.environment is distinct from p_environment or i.status not in ('created','pending') then return; end if;
 update public.payment_intents set status=p_status::public.payment_status where id=i.id;
 for so in select * from public.seller_orders where order_id=i.order_id and status='pending_payment' for update loop
  update public.seller_orders set status='cancelled' where id=so.id;
  insert into public.order_status_history(seller_order_id,from_status,to_status,source,reason) values(so.id,so.status,'cancelled','payment_event','payment not completed');
 end loop;
 update public.orders set status='cancelled', updated_at=now() where id=i.order_id and status='pending_payment';
end $$;

create function public.sanaa_payment_set_fee(p_payment text, p_environment text, p_fee bigint) returns void language plpgsql security definer set search_path='' as $$
declare intent uuid; begin
 select id into intent from public.payment_intents where provider='stripe' and provider_intent_id=p_payment and environment=p_environment for update;
 if intent is not null then perform set_config('app.audit_reason','card fee confirmed',true); perform app_private.allocate_stripe_fee(intent,p_fee); end if;
end $$;

create function public.sanaa_payment_refunded(p_payment text, p_environment text) returns void language plpgsql security definer set search_path='' as $$
begin
 perform set_config('app.audit_reason','payment refunded at provider',true);
 update public.seller_payouts set refunded_at=now() where refunded_at is null and intent_id in
  (select id from public.payment_intents where provider='stripe' and provider_intent_id=p_payment and environment=p_environment);
end $$;

revoke all on function public.sanaa_payment_record(jsonb), public.sanaa_payment_close(uuid,text,text), public.sanaa_payment_set_fee(text,text,bigint), public.sanaa_payment_refunded(text,text) from public, anon, authenticated;
grant execute on function public.sanaa_payment_record(jsonb), public.sanaa_payment_close(uuid,text,text), public.sanaa_payment_set_fee(text,text,bigint), public.sanaa_payment_refunded(text,text) to service_role;

-- Administration: settlement statement and manual transfer confirmation.
create function public.sanaa_settlements(p_environment text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(app_private.permitted('finance.read'),false) then raise exception 'finance_read_required' using errcode='42501'; end if;
 return jsonb_build_object(
  'totals',(select jsonb_build_object('gross',coalesce(sum(gross_minor),0),'commission',coalesce(sum(commission_minor),0),'vat',coalesce(sum(vat_minor),0),
    'fee',coalesce(sum(stripe_fee_minor),0),'due',coalesce(sum(net_minor) filter (where paid_at is null),0),'paid',coalesce(sum(net_minor) filter (where paid_at is not null),0))
    from public.seller_payouts where environment=p_environment and refunded_at is null),
  'rows',(select coalesce(jsonb_agg(to_jsonb(x) order by x."createdAt" desc, x.id),'[]'::jsonb) from (
    select sp.id, sp.order_id as "orderId", sp.created_at as "createdAt", s.name_ar as store, pr.display_name as seller,
     sp.gross_minor as gross, sp.commission_minor as commission, sp.vat_minor as vat, sp.stripe_fee_minor as fee, sp.net_minor as net,
     sp.paid_at as "paidAt", sp.transfer_reference as reference, sp.refunded_at as "refundedAt", i.provider_intent_id as "paymentId"
    from public.seller_payouts sp join public.payment_intents i on i.id=sp.intent_id join public.stores s on s.id=sp.store_id
    join public.seller_profiles seller on seller.id=s.seller_id join public.profiles pr on pr.id=seller.user_id
    where sp.environment=p_environment order by sp.created_at desc limit 500) x));
end $$;

create function public.sanaa_settlement_mark_paid(p_payout uuid, p_reference text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(app_private.permitted('finance.manage'),false) then raise exception 'finance_manage_required' using errcode='42501'; end if;
 if p_reference is null or char_length(trim(p_reference)) not between 3 and 200 then raise exception 'reference_required' using errcode='22023'; end if;
 perform set_config('app.audit_reason','seller transfer recorded',true);
 update public.seller_payouts set paid_at=now(), paid_by=auth.uid(), transfer_reference=trim(p_reference)
 where id=p_payout and paid_at is null and refunded_at is null and stripe_fee_minor is not null;
 if not found then raise exception 'payout_not_due' using errcode='22023'; end if;
end $$;
revoke all on function public.sanaa_settlements(text), public.sanaa_settlement_mark_paid(uuid,text) from public, anon;
grant execute on function public.sanaa_settlements(text), public.sanaa_settlement_mark_paid(uuid,text) to authenticated;
