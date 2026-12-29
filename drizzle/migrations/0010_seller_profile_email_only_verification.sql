-- Owner decision: email verification only, no paid SMS or fabricated phone confirmation.
-- Guarded replacements retain the reviewed owner, banking and attachment validation unchanged.
do $migration$
declare definition text; updated text;
begin
 select pg_get_functiondef('public.sanaa_seller_personal_save(jsonb,boolean)'::regprocedure) into definition;
 updated:=replace(definition, $old$  if u.phone_confirmed_at is null or coalesce(u.phone,'')='' or payload->>'phone' is distinct from '+'||ltrim(u.phone,'+') then raise exception 'phone_not_verified' using errcode='42501'; end if;$old$, '');
 if updated=definition then raise exception 'Expected seller phone completion guard missing; review required'; end if;
 if position('email_not_verified' in updated)=0 or position('seller_required' in updated)=0 then raise exception 'Required seller email and ownership guards missing'; end if;
 execute updated;
 select pg_get_functiondef('public.sanaa_seller_personal_get()'::regprocedure) into definition;
 updated:=replace(definition,$old$u.email_confirmed_at is not null and u.phone_confirmed_at is not null and p.phone='+'||ltrim(u.phone,'+') then p.completed_at$old$,$new$u.email_confirmed_at is not null then p.completed_at$new$);
 if updated=definition then raise exception 'Expected seller completion projection missing; review required'; end if;
 execute updated;
end $migration$;
revoke all on function public.sanaa_seller_personal_get(),public.sanaa_seller_personal_save(jsonb,boolean) from public,anon;
grant execute on function public.sanaa_seller_personal_get(),public.sanaa_seller_personal_save(jsonb,boolean) to authenticated;