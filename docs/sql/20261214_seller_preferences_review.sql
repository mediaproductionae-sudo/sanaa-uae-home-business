-- REVIEW ONLY, new managed migration; UI settings only, no operational permissions or money.
begin;
create table if not exists app_private.seller_preferences(user_id uuid primary key references public.profiles(id) on delete cascade,low_stock integer not null default 5 check(low_stock between 0 and 100),notify boolean not null default true,read_notifications jsonb not null default '[]');
revoke all on app_private.seller_preferences from public,anon,authenticated,service_role;
create or replace function public.sanaa_seller_preferences(payload jsonb default null)returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=app_private.require_member();r app_private.seller_preferences;begin
 if not app_private.has_role('seller') then raise exception 'seller_required' using errcode='42501';end if;
 perform 1 from public.profiles where id=actor for update;
 insert into app_private.seller_preferences(user_id)values(actor)on conflict do nothing;
 if payload is not null then
  perform app_private.take_slot('seller_preferences',60);
  if jsonb_typeof(payload)<>'object' or payload-array['lowStock','notify','readNotifications']<>'{}'::jsonb then raise exception 'invalid_preferences';end if;
  if payload?'lowStock' and (jsonb_typeof(payload->'lowStock')<>'number' or (payload->>'lowStock')!~ '^(100|[0-9]{1,2})$') then raise exception 'invalid_preferences';end if;
  if payload?'notify' and jsonb_typeof(payload->'notify')<>'boolean' then raise exception 'invalid_preferences';end if;
  if payload?'readNotifications' then
   if jsonb_typeof(payload->'readNotifications')<>'array' then raise exception 'invalid_preferences';end if;
   if jsonb_array_length(payload->'readNotifications')>500 or exists(select 1 from jsonb_array_elements(payload->'readNotifications')v where jsonb_typeof(v)<>'string' or length(v#>>'{}')>160)then raise exception 'invalid_preferences';end if;
  end if;
  update app_private.seller_preferences set low_stock=coalesce((payload->>'lowStock')::int,low_stock),notify=coalesce((payload->>'notify')::boolean,notify),read_notifications=case when payload?'readNotifications' then coalesce((select jsonb_agg(v)from(select distinct v from jsonb_array_elements(read_notifications||(payload->'readNotifications'))v order by v limit 500)x),'[]')else read_notifications end where user_id=actor;
 end if;
 select * into r from app_private.seller_preferences where user_id=actor;
 return jsonb_build_object('lowStock',r.low_stock,'notify',r.notify,'readNotifications',r.read_notifications);
end $$;
revoke all on function public.sanaa_seller_preferences(jsonb)from public,anon;
grant execute on function public.sanaa_seller_preferences(jsonb)to authenticated;
commit;
