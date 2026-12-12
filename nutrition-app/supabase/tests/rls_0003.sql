\set ON_ERROR_STOP on
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_admin() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); end $$;
create or replace function pg_temp.expect(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond,false) then raise exception 'ECHEC: %', msg; end if; raise notice 'ok: %', msg; end $$;

begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@t'),('00000000-0000-0000-0000-00000000000b','b@t'),('00000000-0000-0000-0000-00000000000c','c@t');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_h as select public.create_household('Foyer') as hid; grant all on t_h to authenticated;
create temp table t_c as select public.create_household_invite((select hid from t_h)) as code; grant all on t_c to authenticated;
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.join_household((select code from t_c));
select pg_temp.as_admin();

-- A : recette perso + recette foyer, stocks perso et foyer
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_r as
  with p as (insert into public.recipes (owner_user_id, title, servings) values ('00000000-0000-0000-0000-00000000000a','Riz poulet perso',2) returning id),
       f as (insert into public.recipes (household_id, title, servings) select hid,'Pâtes foyer',4 from t_h returning id)
  select (select id from p) as perso, (select id from f) as foyer;
grant all on t_r to authenticated;
insert into public.recipe_ingredients (recipe_id, label, quantity, unit) select perso,'Riz',200,'g' from t_r;
insert into public.recipe_ingredients (recipe_id, label, quantity, unit) select foyer,'Pâtes',400,'g' from t_r;
select pg_temp.expect((select household_id is null and owner_user_id is not null from public.recipe_ingredients where label='Riz'), 'ingrédient perso hérite de la portée perso');
select pg_temp.expect((select household_id is not null and owner_user_id is null from public.recipe_ingredients where label='Pâtes'), 'ingrédient foyer hérite de la portée foyer');
insert into public.inventory_items (owner_user_id, label, quantity, unit) values ('00000000-0000-0000-0000-00000000000a','Riz perso',500,'g');
insert into public.inventory_items (household_id, label, quantity, unit) select hid,'Pâtes foyer',1000,'g' from t_h;
create temp table t_i as select
  (select id from public.inventory_items where label='Riz perso') as riz,
  (select id from public.inventory_items where label='Pâtes foyer') as pates;
grant all on t_i to authenticated;

-- repas perso avec recette perso : ok ; avec recette du foyer : refusé
insert into public.meal_plan (owner_user_id, planned_on, slot, recipe_id, label, servings)
  select '00000000-0000-0000-0000-00000000000a', current_date, 'dinner', perso, 'Riz poulet', 2 from t_r;
do $$ begin
  begin insert into public.meal_plan (owner_user_id, planned_on, slot, recipe_id, label)
          select '00000000-0000-0000-0000-00000000000a', current_date, 'lunch', foyer, 'mélange' from t_r;
    raise exception 'ECHEC: recette foyer dans repas perso';
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: repas perso refuse une recette du foyer'; end;
end $$;
create temp table t_m as select id from public.meal_plan where label='Riz poulet'; grant all on t_m to authenticated;

-- le statut ne peut pas être modifié directement
do $$ begin
  begin update public.meal_plan set status='cooked'; raise exception 'ECHEC: statut modifiable';
  exception when insufficient_privilege then raise notice 'ok: statut non modifiable sans confirm_cook'; end;
end $$;
select pg_temp.as_admin();

-- B ne voit pas le perso de A, voit le foyer, ne peut pas cuisiner le repas de A
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect((select count(*) from public.recipes) = 1, 'B ne voit que la recette du foyer');
do $$ begin
  begin perform public.confirm_cook((select id from t_m), '[]'); raise exception 'ECHEC: B cuisine le repas de A';
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: B ne peut pas préparer le repas perso de A'; end;
end $$;
select pg_temp.as_admin();

-- A : déduire un produit du FOYER pour un repas PERSO est refusé, et rien n'est modifié (atomique)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  begin perform public.confirm_cook((select id from t_m),
          jsonb_build_array(jsonb_build_object('item_id',(select riz from t_i),'qty',100), jsonb_build_object('item_id',(select pates from t_i),'qty',50)));
    raise exception 'ECHEC: mélange perso/foyer accepté';
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: déduction refusée si le produit est d''une autre portée'; end;
end $$;
select pg_temp.expect((select quantity from public.inventory_items where label='Riz perso') = 500, 'rien déduit après refus (atomique)');
select pg_temp.expect((select status from public.meal_plan where id=(select id from t_m)) = 'planned', 'repas toujours planifié après refus');
-- stock insuffisant : refus total
do $$ begin
  begin perform public.confirm_cook((select id from t_m), jsonb_build_array(jsonb_build_object('item_id',(select riz from t_i),'qty',9999)));
    raise exception 'ECHEC: stock négatif';
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: stock insuffisant refusé'; end;
end $$;
-- validation correcte
select pg_temp.expect(public.confirm_cook((select id from t_m), jsonb_build_array(jsonb_build_object('item_id',(select riz from t_i),'qty',150))) = 1, 'préparation validée : 1 déduction');
select pg_temp.expect((select quantity from public.inventory_items where label='Riz perso') = 350, 'stock réduit de la quantité validée (500-150)');
select pg_temp.expect((select count(*) from public.inventory_movements where reason='cook' and delta=-150) = 1, 'mouvement « cook » historisé');
select pg_temp.expect((select status from public.meal_plan where id=(select id from t_m)) = 'cooked', 'repas marqué préparé');
-- pas de double déduction
do $$ begin
  begin perform public.confirm_cook((select id from t_m), jsonb_build_array(jsonb_build_object('item_id',(select riz from t_i),'qty',150)));
    raise exception 'ECHEC: double préparation';
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: un repas ne se prépare qu''une fois'; end;
end $$;
select pg_temp.expect((select quantity from public.inventory_items where label='Riz perso') = 350, 'stock inchangé après tentative de double préparation');
-- cuisiner sans déduire (liste vide) reste possible
insert into public.meal_plan (owner_user_id, planned_on, slot, label) values ('00000000-0000-0000-0000-00000000000a', current_date, 'lunch', 'Restaurant');
select pg_temp.expect(public.confirm_cook((select id from public.meal_plan where label='Restaurant'), '[]') = 0, 'préparation sans déduction possible');
select pg_temp.as_admin();

-- C (étranger) : rien
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect((select count(*) from public.recipes) + (select count(*) from public.meal_plan) + (select count(*) from public.recipe_ingredients) = 0, 'C ne voit aucune recette ni aucun repas');
select pg_temp.as_admin();
rollback;
\echo === TOUS LES TESTS 0003 PASSENT ===
