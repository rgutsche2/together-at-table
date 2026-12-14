-- Together at Table 1.2 — private, shared food inspirations.
-- Execute once in the existing Supabase SQL Editor (safe to rerun).
-- Does not replace or reset any existing recipes or plans.
begin;
create table if not exists public.tat_inspirations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id),
  title text not null default 'Neue Essensidee' check (length(trim(title)) between 1 and 200),
  kind text not null default 'photo' check (kind in ('photo','screenshot','link')),
  note text not null default '' check (length(note) <= 4000),
  source_url text check (source_url is null or length(source_url) <= 1500),
  photo_path text check (photo_path is null or (
    split_part(photo_path,'/',1)=household_id::text and
    split_part(photo_path,'/',2)=author_id::text and
    photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
  )),
  raw_text text not null default '' check (length(raw_text) <= 20000),
  category text not null default 'vegetarian' check (category in ('vegan','vegetarian','fish','seafood','meat','other')),
  portions numeric not null default 2 check (portions > 0),
  minutes integer check (minutes >= 0),
  ingredients text not null default '' check (length(ingredients) <= 16000),
  instructions text not null default '' check (length(instructions) <= 16000),
  recipe_id uuid,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (household_id,recipe_id) references public.recipes(household_id,id)
);
create index if not exists tat_inspirations_household_idx on public.tat_inspirations(household_id,created_at desc);
alter table public.tat_inspirations enable row level security;
revoke all on public.tat_inspirations from public,anon,authenticated;
grant select,insert on public.tat_inspirations to authenticated;
grant update(title,kind,note,source_url,raw_text,category,portions,minutes,ingredients,instructions,recipe_id,archived) on public.tat_inspirations to authenticated;
drop policy if exists tat_ideas_read on public.tat_inspirations;
create policy tat_ideas_read on public.tat_inspirations for select to authenticated
  using (table_app_private.is_member(household_id));
drop policy if exists tat_ideas_add on public.tat_inspirations;
create policy tat_ideas_add on public.tat_inspirations for insert to authenticated
  with check (table_app_private.is_member(household_id) and author_id=(select auth.uid()) and recipe_id is null);
drop policy if exists tat_ideas_edit on public.tat_inspirations;
create policy tat_ideas_edit on public.tat_inspirations for update to authenticated
  using (table_app_private.is_member(household_id))
  with check (table_app_private.is_member(household_id));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('tat-inspiration','tat-inspiration',false,5242880,array['image/jpeg'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg'];

drop policy if exists tat_inspiration_photo_read on storage.objects;
create policy tat_inspiration_photo_read on storage.objects for select to authenticated
using (bucket_id='tat-inspiration' and exists (
  select 1 from public.household_members m where m.user_id=(select auth.uid())
  and m.household_id::text=(storage.foldername(name))[1]
));
drop policy if exists tat_inspiration_photo_add on storage.objects;
create policy tat_inspiration_photo_add on storage.objects for insert to authenticated
with check (bucket_id='tat-inspiration' and (storage.foldername(name))[2]=(select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
  and exists (select 1 from public.household_members m where m.user_id=(select auth.uid())
  and m.household_id::text=(storage.foldername(name))[1]));
-- Only an uploader may clean up their own unattached failed uploads.
drop policy if exists tat_inspiration_photo_cleanup on storage.objects;
create policy tat_inspiration_photo_cleanup on storage.objects for delete to authenticated
using (bucket_id='tat-inspiration' and (storage.foldername(name))[2]=(select auth.uid())::text
  and exists (select 1 from public.household_members m where m.user_id=(select auth.uid())
  and m.household_id::text=(storage.foldername(name))[1])
  and not exists (select 1 from public.tat_inspirations i where i.photo_path=storage.objects.name)
  and not exists (select 1 from public.recipes r where r.image_path='tat-private:'||storage.objects.name));

-- Convert exactly once, in one transaction. Reuse the private photo path, not a signed URL.
create or replace function public.tat_convert_inspiration(p_idea uuid,p_recipe jsonb,p_ingredients jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_idea public.tat_inspirations%rowtype; v_id uuid;
begin
  select * into v_idea from public.tat_inspirations where id=p_idea for update;
  if not found or auth.uid() is null or not table_app_private.is_member(v_idea.household_id) then
    raise exception 'Kein Zugriff auf diese Idee';
  end if;
  if v_idea.recipe_id is not null then return v_idea.recipe_id; end if;
  if v_idea.archived then raise exception 'Diese Idee ist archiviert'; end if;
  if v_idea.photo_path is not null then
    p_recipe := jsonb_set(p_recipe,'{image_path}',to_jsonb('tat-private:'||v_idea.photo_path),true);
  end if;
  v_id := public.tat_create_recipe(v_idea.household_id,p_recipe,p_ingredients);
  update public.tat_inspirations set recipe_id=v_id where id=p_idea;
  return v_id;
end $$;
revoke all on function public.tat_convert_inspiration(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.tat_convert_inspiration(uuid,jsonb,jsonb) to authenticated;
commit;
notify pgrst,'reload schema';
select 'Ideen-Tabelle mit RLS' as funktion, coalesce((select relrowsecurity from pg_class where oid='public.tat_inspirations'::regclass),false) as bereit
union all select 'Privater Fotospeicher',exists(select 1 from storage.buckets where id='tat-inspiration' and not public)
union all select 'Rezept-Übernahme',to_regprocedure('public.tat_convert_inspiration(uuid,jsonb,jsonb)') is not null;
