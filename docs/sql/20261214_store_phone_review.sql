-- REVIEW ONLY: compare with the managed schema, then apply as a NEW Lovable migration.
-- Reuses stores.contact.phone. No backfill/rewrites of existing email/contact values.
begin;
create or replace function public.sanaa_save_store_with_phone(store_uuid uuid,name_ar text,description text,category_uuid uuid,emirate public.emirate_code,area_code text,hours jsonb,phone text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.require_member(); result uuid;begin
 if phone is null or phone !~ '^\+971(5[024568][0-9]{7}|[234679][0-9]{7})$' then raise exception 'invalid_uae_phone' using errcode='22023';end if;
 -- Original operation enforces seller membership, ownership, store limit, audit and validation.
 result:=public.sanaa_save_store(store_uuid,name_ar,description,category_uuid,emirate,area_code,hours);
 if not exists(select 1 from public.stores s join public.seller_profiles sp on sp.id=s.seller_id where s.id=result and sp.user_id=actor) then raise exception 'not_owner' using errcode='42501';end if;
 update public.stores s set contact=jsonb_set(coalesce(s.contact,'{}'::jsonb),'{phone}',to_jsonb(phone),true) where s.id=result;
 if not found then raise exception 'not_owner' using errcode='42501';end if;
 return result;
end $$;
revoke all on function public.sanaa_save_store_with_phone(uuid,text,text,uuid,public.emirate_code,text,jsonb,text) from public,anon;
grant execute on function public.sanaa_save_store_with_phone(uuid,text,text,uuid,public.emirate_code,text,jsonb,text) to authenticated;
-- No RLS/grant changes on stores. Old RPC remains for compatibility; this is not a global NOT NULL constraint.
commit;
