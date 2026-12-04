-- REVIEW ONLY: compare the LIVE schema (including Auth cascades and Storage), then create a managed migration.
-- Seller hard deletion ONLY before any store exists; existing/archived stores need support review.
-- No financial rows, order snapshots, complaints, reviews or audit logs are deleted.
begin;
create or replace function public.sanaa_seller_account_delete(confirmation text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); has_storage boolean:=false; begin
 if actor is null or confirmation is distinct from 'DELETE' then raise exception 'confirmation_required' using errcode='42501';end if;
 -- Same parent lock as address writes, and conflicts with FK inserts referencing this account.
 perform 1 from public.profiles where id=actor and active for update;
 if not found then raise exception 'seller_account_required' using errcode='42501';end if;
 if not exists(select 1 from public.user_roles where user_id=actor and role='seller')
 or exists(select 1 from public.user_roles where user_id=actor and role not in ('customer','seller'))
 then raise exception 'seller_account_required' using errcode='42501';end if;
 if exists(select 1 from public.stores s join public.seller_profiles sp on sp.id=s.seller_id where sp.user_id=actor) then raise exception 'seller_has_stores' using errcode='23503';end if;
 if exists(select 1 from public.orders where customer_id=actor)
 or exists(select 1 from public.complaints where customer_id=actor)
 or exists(select 1 from public.store_reviews where customer_id=actor)
 then raise exception 'account_has_history' using errcode='23503';end if;
 -- Supabase Storage requires separate object removal; never orphan owned objects silently.
 if to_regclass('storage.objects') is not null then
  execute 'select exists(select 1 from storage.objects o where coalesce(to_jsonb(o)->>''owner_id'',to_jsonb(o)->>''owner'')=$1)' into has_storage using actor::text;
 end if;
 if has_storage then raise exception 'account_linked_data' using errcode='23503';end if;
 if to_regclass('app_private.customer_account_address') is not null then
  execute 'delete from app_private.customer_account_address where user_id=$1' using actor;
 end if;
 delete from public.cart_items where cart_id in(select id from public.carts where customer_id=actor);
 delete from public.carts where customer_id=actor;
 delete from public.customer_addresses where customer_id=actor;
 delete from public.notifications where user_id=actor;
 delete from public.user_roles where user_id=actor;
 delete from public.seller_profiles where user_id=actor;
 delete from public.profiles where id=actor;
 -- Auth owns sessions/identities/refresh tokens: verify the managed Auth cascade constraints before deployment.
 delete from auth.users where id=actor;
 if not found then raise exception 'account_linked_data' using errcode='23503';end if;
 return jsonb_build_object('deleted',true);
 -- Unexpected references roll back ALL deletes. Do not bypass FK constraints or delete historical rows.
end $$;
revoke all on function public.sanaa_seller_account_delete(text) from public,anon;
grant execute on function public.sanaa_seller_account_delete(text) to authenticated;
commit;
