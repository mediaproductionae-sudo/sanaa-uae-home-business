-- Sellers read their store's paid orders through one projected function: no buyer identity, no payment provider ids.
-- Payout rows exist only after a payment is confirmed, so unpaid orders never appear.
create function public.sanaa_seller_paid_orders(p_store uuid, p_environment text, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if p_environment is null or p_environment not in ('sandbox','live') or p_offset is null or p_offset < 0 then
  raise exception 'invalid_request' using errcode='22023'; end if;
 if p_store is null or not (coalesce(app_private.owns_store(p_store),false) or coalesce(app_private.permitted('finance.read'),false)) then
  raise exception 'not_owner' using errcode='42501'; end if;
 return jsonb_build_object(
  'count',(select count(*) from public.seller_payouts where store_id=p_store and environment=p_environment),
  'totals',(select jsonb_build_object(
     'orders',count(*) filter (where refunded_at is null),
     'gross',coalesce(sum(gross_minor) filter (where refunded_at is null),0),
     'due',coalesce(sum(net_minor) filter (where refunded_at is null and paid_at is null and stripe_fee_minor is not null),0),
     'paid',coalesce(sum(net_minor) filter (where refunded_at is null and paid_at is not null),0),
     'awaitingFee',count(*) filter (where refunded_at is null and stripe_fee_minor is null))
    from public.seller_payouts where store_id=p_store and environment=p_environment),
  'rows',(select coalesce(jsonb_agg(to_jsonb(x) order by x."createdAt" desc, x.id),'[]'::jsonb) from (
    select sp.id, sp.order_id as "orderId", sp.created_at as "createdAt", so.status as "orderStatus",
     sp.gross_minor as gross, sp.commission_minor as commission, sp.vat_minor as vat, sp.stripe_fee_minor as fee,
     case when sp.stripe_fee_minor is null then null else sp.net_minor end as net,
     sp.paid_at as "paidAt", sp.transfer_reference as reference, sp.refunded_at as "refundedAt",
     (select jsonb_agg(jsonb_build_object('id',oi.id,'name',oi.product_name_snapshot,'quantity',oi.quantity,'unit',oi.unit_price_minor,'total',oi.total_minor) order by oi.product_name_snapshot, oi.id)
       from public.order_items oi where oi.seller_order_id=sp.seller_order_id) as items
    from public.seller_payouts sp join public.seller_orders so on so.id=sp.seller_order_id
    where sp.store_id=p_store and sp.environment=p_environment
    order by sp.created_at desc, sp.id limit 20 offset p_offset) x));
end $$;
revoke all on function public.sanaa_seller_paid_orders(uuid,text,integer) from public, anon;
grant execute on function public.sanaa_seller_paid_orders(uuid,text,integer) to authenticated;
