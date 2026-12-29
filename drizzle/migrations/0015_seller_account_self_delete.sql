create or replace function public.sanaa_seller_account_delete(confirmation text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or confirmation is distinct from 'DELETE' then raise exception 'confirmation_required' using errcode='42501'; end if;
 perform 1 from public.profiles where id=actor and active for update;
 if not found then raise exception 'seller_account_required' using errcode='42501'; end if;
 if not exists(select 1 from public.user_roles where user_id=actor and role='seller')
  or exists(select 1 from public.user_roles where user_id=actor and role not in ('customer','seller'))
  or exists(select 1 from public.admin_permissions where user_id=actor)
  or exists(select 1 from public.delivery_operators where user_id=actor)
 then raise exception 'seller_account_required' using errcode='42501'; end if;
 if exists(select 1 from public.stores s join public.seller_profiles sp on sp.id=s.seller_id where sp.user_id=actor)
 then raise exception 'seller_has_stores' using errcode='23503'; end if;
 if exists(select 1 from public.orders where customer_id=actor)
  or exists(select 1 from public.complaints where customer_id=actor)
  or exists(select 1 from public.store_reviews where customer_id=actor)
  or exists(select 1 from app_private.customer_complaint_requests where user_id=actor and complaint_id is not null)
 then raise exception 'account_has_history' using errcode='23503'; end if;
 if exists(select 1 from storage.objects where owner_id=actor::text or owner=actor)
 then raise exception 'account_linked_data' using errcode='23503'; end if;
 delete from app_private.customer_complaint_requests where user_id=actor and complaint_id is null;
 delete from app_private.customer_account_address where user_id=actor;
 delete from app_private.rate_buckets where actor_id=actor;
 delete from public.cart_items where cart_id in(select id from public.carts where customer_id=actor);
 delete from public.carts where customer_id=actor;
 delete from public.customer_addresses where customer_id=actor;
 delete from public.notifications where user_id=actor;
 delete from public.user_roles where user_id=actor;
 delete from public.seller_profiles where user_id=actor;
 delete from public.profiles where id=actor;
 delete from auth.users where id=actor;
 if not found then raise exception 'account_linked_data' using errcode='23503'; end if;
 return jsonb_build_object('deleted',true);
end $$;
revoke all on function public.sanaa_seller_account_delete(text) from public, anon;
grant execute on function public.sanaa_seller_account_delete(text) to authenticated;