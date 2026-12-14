-- Together at Table v1.0: additive update for the existing database.
-- Run in Supabase SQL Editor as project administrator. No data or credentials in this file.
-- Safe to rerun. Existing recipes, plans, reviews and messages remain unchanged.
begin;

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='shopping_items' and column_name='generated') then
    alter table public.shopping_items add column generated boolean not null default false;
    -- Recognize the original generated starter-week entries without changing their quantities or checkmarks.
    update public.shopping_items s set generated=true
    where s.week_start=date '2026-12-14' and exists (
      select 1 from public.meal_plans m join public.recipe_ingredients i
        on i.recipe_id=m.recipe_id and i.household_id=m.household_id
      where m.household_id=s.household_id and m.meal_date between s.week_start and s.week_start+6
        and i.name=s.name and i.unit is not distinct from s.unit
    );
  end if;
end $$;

-- Atomically insert a recipe and its ingredients, with ordinary caller privileges/RLS.
create or replace function public.tat_create_recipe(p_household uuid,p_recipe jsonb,p_ingredients jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not table_app_private.is_member(p_household) then
    raise exception 'Kein Zugriff auf diesen Haushalt';
  end if;
  if jsonb_typeof(p_ingredients) is distinct from 'array' or jsonb_typeof(p_recipe->'instructions') is distinct from 'array' then
    raise exception 'Zutaten und Zubereitung müssen Listen sein';
  end if;
  if jsonb_array_length(p_ingredients)=0 or jsonb_array_length(p_recipe->'instructions')=0 then
    raise exception 'Zutaten und Zubereitung dürfen nicht leer sein';
  end if;
  insert into public.recipes(household_id,title,category,portions,minutes,instructions,source_note)
  values(p_household,p_recipe->>'title',p_recipe->>'category',(p_recipe->>'portions')::numeric,(p_recipe->>'minutes')::integer,p_recipe->'instructions',p_recipe->>'source_note')
  returning id into v_id;
  insert into public.recipe_ingredients(household_id,recipe_id,name,amount,unit,sort_order)
  select p_household,v_id,i->>'name',(i->>'amount')::numeric,i->>'unit',n::integer
  from jsonb_array_elements(p_ingredients) with ordinality as x(i,n);
  return v_id;
end $$;
revoke all on function public.tat_create_recipe(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.tat_create_recipe(uuid,jsonb,jsonb) to authenticated;

-- Recalculate generated shopping rows in a single transaction. Manual extras stay.
-- Preserve checkmarks when the ingredient and amount have not changed.
create or replace function public.tat_rebuild_shopping(p_household uuid,p_week date)
returns integer language plpgsql security invoker set search_path = '' as $$
declare v_count integer;
begin
  if auth.uid() is null or not table_app_private.is_member(p_household) then
    raise exception 'Kein Zugriff auf diesen Haushalt';
  end if;
  if p_week is null or extract(isodow from p_week)<>1 then raise exception 'Wochenstart muss ein Montag sein'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_household::text||p_week::text,0));
  with wanted as (
    select i.name,i.unit,sum(i.amount*m.portions/r.portions) as amount
    from public.meal_plans m join public.recipes r on r.id=m.recipe_id and r.household_id=m.household_id
    join public.recipe_ingredients i on i.recipe_id=r.id and i.household_id=r.household_id
    where m.household_id=p_household and m.meal_date between p_week and p_week+6
    group by i.name,i.unit
  ), old_rows as (
    delete from public.shopping_items where household_id=p_household and week_start=p_week and generated
    returning name,unit,amount,category,checked
  )
  insert into public.shopping_items(household_id,week_start,name,category,amount,unit,checked,generated)
  select p_household,p_week,w.name,
    coalesce((select o.category from old_rows o where o.name=w.name and o.unit is not distinct from w.unit and o.category is not null limit 1),
      (select s.category from public.shopping_items s where s.household_id=p_household and s.generated and s.name=w.name and s.category is not null order by s.week_start desc limit 1),'Sonstiges'),
    w.amount,w.unit,
    coalesce((select bool_and(o.checked) from old_rows o where o.name=w.name and o.unit is not distinct from w.unit and o.amount is not distinct from w.amount),false),true
  from wanted w;
  get diagnostics v_count=row_count;
  return v_count;
end $$;
revoke all on function public.tat_rebuild_shopping(uuid,date) from public,anon,authenticated;
grant execute on function public.tat_rebuild_shopping(uuid,date) to authenticated;
commit;

select 'Rezept-Funktion' as funktion, to_regprocedure('public.tat_create_recipe(uuid,jsonb,jsonb)') is not null as bereit
union all select 'Einkaufslisten-Funktion',to_regprocedure('public.tat_rebuild_shopping(uuid,date)') is not null;