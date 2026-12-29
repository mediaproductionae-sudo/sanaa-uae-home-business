-- Managed additive migration reconciled with the live seller profile schema: the actor helper is public.sanaa_seller_personal_actor().
-- Removal affects avatars only; never bank certificates, other profile fields or other users.
create table if not exists app_private.seller_avatar_deletions(
 user_id uuid not null references public.profiles(id)on delete cascade,object_path text not null,requested_at timestamptz not null default now(),cleaned_at timestamptz,
 primary key(user_id,object_path),check(object_path ~ ('^'||user_id::text||'/avatar/[a-f0-9-]{36}\.(png|jpg|webp)$'))
);
revoke all on app_private.seller_avatar_deletions from public,anon,authenticated,service_role;
create or replace function app_private.block_removed_avatar()returns trigger language plpgsql security definer set search_path='' as $$begin
 if coalesce(new.avatar_path,'')<>'' and exists(select 1 from app_private.seller_avatar_deletions d where d.user_id=new.user_id and d.object_path=new.avatar_path)then raise exception 'avatar_removed' using errcode='22023';end if;return new;
end $$;
revoke all on function app_private.block_removed_avatar()from public,anon,authenticated,service_role;
drop trigger if exists reject_removed_avatar on public.seller_personal_details;
create trigger reject_removed_avatar before insert or update of avatar_path on public.seller_personal_details for each row execute function app_private.block_removed_avatar();
create or replace function public.sanaa_seller_avatar_action(action text,object_path text default null,expected_path text default null,cleaned_paths text[] default null)returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.sanaa_seller_personal_actor();current_path text;path text;pending jsonb;begin
 if actor is null then raise exception 'seller_required' using errcode='42501';end if;
 if action is null or action not in('remove','pending','ack')then raise exception 'invalid_avatar_action' using errcode='22023';end if;
 -- Same lock as the existing private profile save operation.
 perform pg_advisory_xact_lock(hashtextextended(actor::text,20261125));
 if action='remove' then
  if object_path is null or object_path !~ ('^'||actor::text||'/avatar/[a-f0-9-]{36}\.(png|jpg|webp)$') then raise exception 'invalid_document' using errcode='42501';end if;
  select coalesce(p.avatar_path,'')into current_path from public.seller_personal_details p where p.user_id=actor for update;
  current_path:=coalesce(current_path,'');
  if current_path is distinct from coalesce(expected_path,'')then raise exception 'avatar_changed' using errcode='40001';end if;
  foreach path in array array[object_path,current_path]loop
   if path<>'' then
    if path !~ ('^'||actor::text||'/avatar/[a-f0-9-]{36}\.(png|jpg|webp)$')then raise exception 'invalid_document' using errcode='42501';end if;
    insert into app_private.seller_avatar_deletions(user_id,object_path)values(actor,path)on conflict do nothing;
   end if;
  end loop;
  update public.seller_personal_details set avatar_path='',updated_at=now() where user_id=actor;
 elsif action='ack' then
  if cleaned_paths is null or cardinality(cleaned_paths)>100 then raise exception 'invalid_document' using errcode='22023';end if;
  foreach path in array cleaned_paths loop
   if path is null or not exists(select 1 from app_private.seller_avatar_deletions d where d.user_id=actor and d.object_path=path)
    or exists(select 1 from storage.objects o where o.bucket_id='seller-profile-private' and o.name=path)
   then raise exception 'avatar_cleanup_pending' using errcode='22023';end if;
  end loop;
  update app_private.seller_avatar_deletions d set cleaned_at=coalesce(d.cleaned_at,now())where d.user_id=actor and d.object_path=any(cleaned_paths);
 end if;
 select coalesce(jsonb_agg(x.object_path),'[]'::jsonb)into pending from(select d.object_path from app_private.seller_avatar_deletions d where d.user_id=actor and d.cleaned_at is null order by d.requested_at,d.object_path limit 100)x;
 return jsonb_build_object('profile',public.sanaa_seller_personal_get(),'pendingPaths',pending);
end $$;
revoke all on function public.sanaa_seller_avatar_action(text,text,text,text[])from public,anon;
grant execute on function public.sanaa_seller_avatar_action(text,text,text,text[])to authenticated;
-- Retain seller_personal_files_delete: owner may delete only files unreferenced by both profile and bank rows.
-- No public bucket, new Storage permissions, financial updates or automatic import of local files.
