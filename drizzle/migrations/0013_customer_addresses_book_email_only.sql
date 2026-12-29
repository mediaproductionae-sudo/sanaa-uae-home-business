create table if not exists app_private.customer_contact(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 phone text not null check(phone ~ '^\+[1-9][0-9]{7,14}$'),
 updated_at timestamptz not null default now()
);
revoke all on app_private.customer_contact from public,anon,authenticated;
insert into app_private.customer_contact(user_id,phone)
select distinct on (x.customer_id) x.customer_id,x.phone from public.customer_addresses x
where x.archived_at is null and x.phone ~ '^\+[1-9][0-9]{7,14}$'
order by x.customer_id,exists(select 1 from app_private.customer_account_address m where m.user_id=x.customer_id and m.address_id=x.id) desc,x.created_at
on conflict(user_id) do nothing;

create or replace function public.sanaa_customer_profile_get() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.customer_account_actor();a public.customer_addresses;u auth.users;name text;ph text; begin
 if actor is null then raise exception 'customer_required' using errcode='42501';end if;
 select * into u from auth.users where id=actor;select display_name into name from public.profiles where id=actor;
 select phone into ph from app_private.customer_contact where user_id=actor;
 select * into a from public.customer_addresses x where x.customer_id=actor and x.archived_at is null
 order by exists(select 1 from app_private.customer_account_address m where m.user_id=actor and m.address_id=x.id) desc,x.created_at,x.id limit 1;
 return jsonb_build_object('draft',jsonb_build_object('displayName',name,'phone',coalesce(ph,a.phone,''),
 'emirate',coalesce(a.emirate::text,''),'region',coalesce(a.region_name,''),'street',coalesce(a.street_name,''),'home',coalesce(a.home_number,''),'buildingNumber',coalesce(a.building_number,'')),
 'email',coalesce(u.email,''),'emailConfirmed',u.email_confirmed_at is not null,'authPhone','',
 'phoneConfirmed',false,'legacyAddress',case when coalesce(a.home_number,'')='' then coalesce(a.address_lines,'') else '' end);
end $$;

create or replace function public.sanaa_customer_addresses(action text,address_id uuid default null,payload jsonb default null,make_default boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.customer_account_actor(); selected_id uuid; a public.customer_addresses; u auth.users; k text; v text; ph text; result jsonb; begin
 if actor is null then raise exception 'customer_required' using errcode='42501';end if;
 if action is null or action not in ('list','save','default','delete') then raise exception 'invalid_address_action' using errcode='22023';end if;
 if action<>'list' then
  perform 1 from public.profiles where id=actor for update;
  if app_private.customer_account_actor() is null then raise exception 'customer_required' using errcode='42501';end if;
 end if;
 select x.id into selected_id from public.customer_addresses x where x.customer_id=actor and x.archived_at is null
 order by exists(select 1 from app_private.customer_account_address m where m.user_id=actor and m.address_id=x.id) desc,x.created_at,x.id limit 1;
 if action='save' then
  if payload is null or jsonb_typeof(payload)<>'object' or payload-array['label','emirate','region','street','home','buildingNumber']<>'{}'::jsonb then raise exception 'invalid_address' using errcode='22023';end if;
  foreach k in array array['label','emirate','region','street','home','buildingNumber'] loop
   if jsonb_typeof(payload->k) is distinct from 'string' then raise exception 'invalid_address' using errcode='22023';end if;
   v:=trim(payload->>k);
   if char_length(v)>(case when k in ('region','street') then 160 when k='buildingNumber' then 40 else 80 end) or (k in ('label','region','home') and v='') then raise exception 'invalid_address' using errcode='22023';end if;
  end loop;
  if payload->>'emirate' not in ('abu_dhabi','dubai','sharjah','ajman','umm_al_quwain','ras_al_khaimah','fujairah') then raise exception 'invalid_address' using errcode='22023';end if;
  select * into u from auth.users where id=actor for share;
  if u.email_confirmed_at is null then raise exception 'contact_not_verified' using errcode='42501';end if;
  select c.phone into ph from app_private.customer_contact c where c.user_id=actor;
  if address_id is null then
   insert into public.customer_addresses(customer_id,label,emirate,area_code,address_lines,recipient_name,phone,region_name,street_name,home_number,building_number)
   values(actor,trim(payload->>'label'),(payload->>'emirate')::public.emirate_code,'',concat_ws('، ',trim(payload->>'home'),nullif(trim(payload->>'buildingNumber'),''),nullif(trim(payload->>'street'),'')),(select display_name from public.profiles where id=actor),coalesce(ph,''),trim(payload->>'region'),trim(payload->>'street'),trim(payload->>'home'),trim(payload->>'buildingNumber')) returning id into address_id;
  else
   select * into a from public.customer_addresses x where x.id=address_id and x.customer_id=actor and x.archived_at is null for update;
   if a.id is null then raise exception 'address_not_found' using errcode='42501';end if;
   update public.customer_addresses x set label=trim(payload->>'label'),emirate=(payload->>'emirate')::public.emirate_code,
   area_code=case when a.emirate::text is distinct from payload->>'emirate' or a.region_name is distinct from trim(payload->>'region') then '' else a.area_code end,
   address_lines=concat_ws('، ',trim(payload->>'home'),nullif(trim(payload->>'buildingNumber'),''),nullif(trim(payload->>'street'),'')),region_name=trim(payload->>'region'),street_name=trim(payload->>'street'),home_number=trim(payload->>'home'),building_number=trim(payload->>'buildingNumber') where x.id=address_id and x.customer_id=actor;
  end if;
  if selected_id is null or make_default then selected_id:=address_id;end if;
 elsif action in ('default','delete') then
  if not exists(select 1 from public.customer_addresses x where x.id=address_id and x.customer_id=actor and x.archived_at is null) then raise exception 'address_not_found' using errcode='42501';end if;
  if action='default' then selected_id:=address_id;else
   update public.customer_addresses x set archived_at=now() where x.id=address_id and x.customer_id=actor;
   if selected_id=address_id then select x.id into selected_id from public.customer_addresses x where x.customer_id=actor and x.archived_at is null order by x.created_at,x.id limit 1;end if;
  end if;
 end if;
 if action<>'list' then
  if selected_id is null then delete from app_private.customer_account_address m where m.user_id=actor;
  else insert into app_private.customer_account_address(user_id,address_id) values(actor,selected_id) on conflict(user_id) do update set address_id=excluded.address_id;end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'label',x.label,'emirate',x.emirate,'region',x.region_name,'street',x.street_name,'home',x.home_number,'buildingNumber',x.building_number,'isDefault',x.id=selected_id,'legacyAddress',case when x.home_number='' then x.address_lines else '' end) order by (x.id=selected_id) desc,x.created_at,x.id),'[]'::jsonb) into result from public.customer_addresses x where x.customer_id=actor and x.archived_at is null;
 return result;
end $$;

create or replace function public.sanaa_customer_contact_save(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.customer_account_actor();u auth.users;begin
 if actor is null then raise exception 'customer_required' using errcode='42501';end if;
 if payload is null or jsonb_typeof(payload)<>'object' or payload-array['displayName','phone']<>'{}'::jsonb or jsonb_typeof(payload->'displayName') is distinct from 'string' or jsonb_typeof(payload->'phone') is distinct from 'string' or char_length(trim(payload->>'displayName')) not between 2 and 80 or payload->>'phone' !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'invalid_customer_profile' using errcode='22023';end if;
 perform 1 from public.profiles where id=actor for update;
 if app_private.customer_account_actor() is null then raise exception 'customer_required' using errcode='42501';end if;
 select * into u from auth.users where id=actor for share;
 if u.email_confirmed_at is null then raise exception 'email_not_verified' using errcode='42501';end if;
 perform set_config('app.audit_reason','customer updated their account contact',true);
 update public.profiles set display_name=trim(payload->>'displayName'),updated_at=now() where id=actor;
 insert into app_private.customer_contact(user_id,phone,updated_at) values(actor,payload->>'phone',now())
 on conflict(user_id) do update set phone=excluded.phone,updated_at=now();
 return public.sanaa_customer_profile_get();
end $$;

revoke all on function public.sanaa_customer_addresses(text,uuid,jsonb,boolean),public.sanaa_customer_contact_save(jsonb) from public,anon;
grant execute on function public.sanaa_customer_addresses(text,uuid,jsonb,boolean),public.sanaa_customer_contact_save(jsonb) to authenticated;