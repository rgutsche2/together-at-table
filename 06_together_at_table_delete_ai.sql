-- Version 1.3: delete unconverted ideas; optional AI analysis limit.
begin;
grant delete on public.tat_inspirations to authenticated;
drop policy if exists tat_ideas_delete on public.tat_inspirations;
create policy tat_ideas_delete on public.tat_inspirations for delete to authenticated
using (table_app_private.is_member(household_id) and recipe_id is null);
-- Clean up only unreferenced photos within the current household.
drop policy if exists tat_inspiration_orphan_delete on storage.objects;
create policy tat_inspiration_orphan_delete on storage.objects for delete to authenticated
using (bucket_id='tat-inspiration' and exists (
 select 1 from public.household_members m where m.user_id=(select auth.uid())
 and m.household_id::text=(storage.foldername(name))[1])
 and not exists(select 1 from public.tat_inspirations i where i.photo_path=storage.objects.name)
 and not exists(select 1 from public.recipes r where r.image_path='tat-private:'||storage.objects.name));
create table if not exists table_app_private.ai_recipe_daily (
 household_id uuid not null references public.households(id) on delete cascade,
 day date not null, calls integer not null check(calls between 1 and 10), primary key(household_id,day)
);
alter table table_app_private.ai_recipe_daily enable row level security;
revoke all on table table_app_private.ai_recipe_daily from public,anon,authenticated;
create or replace function public.tat_allow_ai_recipe(p_idea uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare h uuid; n integer;
begin
 if auth.uid() is null then return false; end if;
 select household_id into h from public.tat_inspirations where id=p_idea and not archived and recipe_id is null and photo_path is not null;
 if h is null or not table_app_private.is_member(h) then return false; end if;
 insert into table_app_private.ai_recipe_daily as q(household_id,day,calls)
 values(h,(now() at time zone 'UTC')::date,1)
 on conflict(household_id,day) do update set calls=q.calls+1 where q.calls<10 returning calls into n;
 return n is not null;
end $$;
revoke all on function public.tat_allow_ai_recipe(uuid) from public,anon,authenticated;
grant execute on function public.tat_allow_ai_recipe(uuid) to authenticated;
commit;
notify pgrst,'reload schema';
select 'Kochideen löschen' as funktion, exists(select 1 from pg_policies where schemaname='public' and tablename='tat_inspirations' and policyname='tat_ideas_delete') as bereit
union all select 'Foto-Bereinigung',exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='tat_inspiration_orphan_delete')
union all select 'KI-Tageslimit',to_regprocedure('public.tat_allow_ai_recipe(uuid)') is not null;
