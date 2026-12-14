-- Together at Table v1.1: recipe photos, source links and nutrition fields in the create function.
-- Run in Supabase SQL Editor as project administrator.
-- Safe to rerun.
begin;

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

  insert into public.recipes(
    household_id,title,category,portions,minutes,instructions,
    source_note,source_url,image_path,
    kcal_per_portion,protein_g,carbs_g,fat_g
  )
  values(
    p_household,
    p_recipe->>'title',
    p_recipe->>'category',
    (p_recipe->>'portions')::numeric,
    (p_recipe->>'minutes')::integer,
    p_recipe->'instructions',
    nullif(p_recipe->>'source_note',''),
    nullif(p_recipe->>'source_url',''),
    nullif(p_recipe->>'image_path',''),
    (p_recipe->>'kcal_per_portion')::numeric,
    (p_recipe->>'protein_g')::numeric,
    (p_recipe->>'carbs_g')::numeric,
    (p_recipe->>'fat_g')::numeric
  )
  returning id into v_id;

  insert into public.recipe_ingredients(household_id,recipe_id,name,amount,unit,sort_order)
  select p_household,v_id,i->>'name',(i->>'amount')::numeric,i->>'unit',n::integer
  from jsonb_array_elements(p_ingredients) with ordinality as x(i,n);

  return v_id;
end $$;

revoke all on function public.tat_create_recipe(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.tat_create_recipe(uuid,jsonb,jsonb) to authenticated;

commit;

select 'Rezept-Funktion v1.1' as funktion, to_regprocedure('public.tat_create_recipe(uuid,jsonb,jsonb)') is not null as bereit;
