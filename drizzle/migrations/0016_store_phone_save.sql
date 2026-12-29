create or replace function public.sanaa_save_store_with_phone(store_uuid uuid,name_ar text,description text,category_uuid uuid,emirate public.emirate_code,area_code text,hours jsonb,phone text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.require_member(); result uuid;begin
 if phone is null or phone !~ '^\+971(5[024568][0-9]{7}|[234679][0-9]{7})$' then raise exception 'invalid_uae_phone' using errcode='22023';end if;
 result:=public.sanaa_save_store(store_uuid,name_ar,description,category_uuid,emirate,area_code,hours);
 if not (app_private.owns_store(result) or (store_uuid is not null and app_private.permitted('stores.manage'))) then raise exception 'not_owner' using errcode='42501';end if;
 update public.stores s set contact=jsonb_set(coalesce(s.contact,'{}'::jsonb),'{phone}',to_jsonb(phone),true) where s.id=result;
 if not found then raise exception 'not_owner' using errcode='42501';end if;
 return result;
end $$;
revoke all on function public.sanaa_save_store_with_phone(uuid,text,text,uuid,public.emirate_code,text,jsonb,text) from public,anon;
grant execute on function public.sanaa_save_store_with_phone(uuid,text,text,uuid,public.emirate_code,text,jsonb,text) to authenticated;