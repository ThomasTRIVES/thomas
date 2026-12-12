-- Tests d'isolation RLS. Exécutés par run-local.sh sur un PostgreSQL local
-- avec un schéma auth minimal imitant Supabase. Toute assertion échouée => erreur.
\set ON_ERROR_STOP on

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_admin() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); end $$;
create or replace function pg_temp.expect(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond,false) then raise exception 'ECHEC: %', msg; end if; raise notice 'ok: %', msg; end $$;


begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test');

-- Foyer A+B
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_h as select public.create_household('Foyer') as hid; grant all on t_h to authenticated;
create temp table t_c as select public.create_household_invite((select hid from t_h)) as code; grant all on t_c to authenticated;
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.join_household((select code from t_c));
select pg_temp.as_admin();

-- A : frigo personnel + frigo commun
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.inventory_items (owner_user_id, label, quantity, unit) values ('00000000-0000-0000-0000-00000000000a', 'Poulet perso A', 500, 'g');
insert into public.inventory_items (household_id, label, quantity, unit) select hid, 'Riz commun', 1000, 'g' from t_h;
select pg_temp.expect((select count(*) from public.inventory_items) = 2, 'A voit son frigo perso + le frigo commun');
select pg_temp.expect((select count(*) from public.inventory_movements) = 2, 'un mouvement initial par produit ajouté');
select pg_temp.as_admin();

-- B : voit le commun, pas le perso de A ; ses propres données sont séparées
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect((select count(*) from public.inventory_items) = 1, 'B ne voit que le frigo commun (pas le perso de A)');
select pg_temp.expect((select label from public.inventory_items) = 'Riz commun', 'B voit bien le riz commun');
insert into public.inventory_items (owner_user_id, label, quantity, unit) values ('00000000-0000-0000-0000-00000000000b', 'Lait perso B', 1000, 'ml');
select pg_temp.expect((select count(*) from public.inventory_items) = 2, 'B : commun + son perso');
-- B ne peut pas écrire dans le perso de A, ni créer d'objet à la portée "foyer" d'un foyer étranger
do $$ begin
  begin insert into public.inventory_items (owner_user_id, label, quantity, unit) values ('00000000-0000-0000-0000-00000000000a', 'intrus', 1, 'g');
    raise exception 'ECHEC: B écrit chez A'; exception when insufficient_privilege or check_violation then raise notice 'ok: B ne peut pas écrire dans le frigo perso de A'; end;
end $$;
-- une ligne ne peut pas appartenir à la fois à une personne et à un foyer
do $$ begin
  begin insert into public.inventory_items (owner_user_id, household_id, label) values ('00000000-0000-0000-0000-00000000000b', (select hid from t_h), 'double portée');
    raise exception 'ECHEC: double portée acceptée'; exception when check_violation or insufficient_privilege then raise notice 'ok: personne XOR foyer imposé'; end;
end $$;
select pg_temp.as_admin();

-- C (étranger) : rien
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect((select count(*) from public.inventory_items) = 0, 'C ne voit aucun stock');
do $$ begin
  begin insert into public.inventory_items (household_id, label, quantity, unit) select hid, 'intrus', 1, 'g' from t_h;
    raise exception 'ECHEC: C écrit dans le foyer'; exception when insufficient_privilege or check_violation then raise notice 'ok: C ne peut pas écrire dans le frigo du foyer'; end;
end $$;
select pg_temp.as_admin();

-- Quantité : jamais modifiable directement, jamais négative, toujours journalisée
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  begin update public.inventory_items set quantity = 99999 where label = 'Poulet perso A';
    raise exception 'ECHEC: quantité modifiée en direct'; exception when insufficient_privilege then raise notice 'ok: la quantité ne se modifie pas directement'; end;
end $$;
do $$ declare i uuid; begin
  select id into i from public.inventory_items where label = 'Poulet perso A';
  perform public.adjust_inventory(i, -200, 'waste', 'périmé');
  if (select quantity from public.inventory_items where id = i) <> 300 then raise exception 'ECHEC: ajustement'; end if;
  raise notice 'ok: ajustement -200 g => 300 g';
  begin perform public.adjust_inventory(i, -1000, 'waste'); raise exception 'ECHEC: stock négatif'; exception when others then
    if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: stock négatif refusé'; end;
  begin perform public.adjust_inventory(i, -10, 'cook'); raise exception 'ECHEC: motif cook accepté'; exception when others then
    if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: pas de déduction « cuisine » sans validation de la recette'; end;
  if (select count(*) from public.inventory_movements where item_id = i) <> 2 then raise exception 'ECHEC: historique'; end if;
  raise notice 'ok: historique des mouvements conservé';
end $$;
select pg_temp.as_admin();
-- B ne peut pas ajuster le stock perso de A
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ declare i uuid; begin
  select id into i from public.inventory_items where label = 'Riz commun';
  perform public.adjust_inventory(i, -100, 'manual_adjust');
  raise notice 'ok: B ajuste le stock commun';
end $$;
select pg_temp.as_admin();
do $$ declare i uuid; begin
  select id into i from public.inventory_items where label = 'Poulet perso A';
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
  set local role authenticated;
  begin perform public.adjust_inventory(i, -1, 'manual_adjust'); raise exception 'ECHEC: B ajuste le stock de A';
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: B ne peut pas ajuster le stock perso de A'; end;
  reset role;
end $$;

-- Fonctions internes inaccessibles
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  begin perform public._apply_movement(gen_random_uuid(), 1, 'cook', null, null); raise exception 'ECHEC: fonction interne appelable';
  exception when insufficient_privilege then raise notice 'ok: _apply_movement inaccessible aux clients'; end;
end $$;
select pg_temp.as_admin();

-- Courses : liste commune, article hérite de la portée, B coche, A voit
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_l as select id as lid from public.shopping_lists where false; grant all on t_l to authenticated;
insert into public.shopping_lists (household_id, name) select hid, 'Courses du foyer' from t_h;
insert into public.shopping_items (list_id, label, quantity, unit, est_price)
  select id, 'Fromage blanc', 2, 'piece', 3.00 from public.shopping_lists;
insert into public.shopping_items (list_id, label, quantity, unit)
  select id, 'Courgettes', 800, 'g' from public.shopping_lists;
select pg_temp.expect((select count(*) from public.shopping_items where household_id is not null and owner_user_id is null) = 2, 'les articles héritent de la portée foyer');
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
update public.shopping_items set checked = true, paid_price = 2.80 where label = 'Fromage blanc';
update public.shopping_items set checked = true, paid_price = 1.60 where label = 'Courgettes';
select pg_temp.expect((select checked_by from public.shopping_items where label='Fromage blanc') = '00000000-0000-0000-0000-00000000000b', 'qui a coché est enregistré');
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect((select count(*) from public.shopping_items) = 0, 'C ne voit pas la liste de courses du foyer');
do $$ begin
  begin insert into public.shopping_items (list_id, label) select id, 'intrus' from public.shopping_lists;
    -- la liste est invisible pour C : aucune ligne insérée
    if (select count(*) from public.shopping_items) <> 0 then raise exception 'ECHEC: C a ajouté un article'; end if;
    raise notice 'ok: C ne peut pas ajouter à la liste du foyer';
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: C ne peut pas ajouter à la liste du foyer'; end;
end $$;
select pg_temp.as_admin();

-- Terminer les courses : frigo commun +, prix observés, achat unique
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_p as select public.complete_shopping((select id from public.shopping_lists limit 1), null, 4.40) as pid; grant all on t_p to authenticated;
select pg_temp.expect((select count(*) from public.inventory_items where label in ('Fromage blanc','Courgettes') and household_id is not null) = 2, 'les achats arrivent dans le frigo COMMUN');
select pg_temp.expect((select count(*) from public.inventory_items where label in ('Fromage blanc','Courgettes') and owner_user_id is not null) = 0, 'rien dans les frigos personnels');
select pg_temp.expect((select quantity from public.inventory_items where label = 'Courgettes') = 800, 'quantité achetée = 800 g');
select pg_temp.expect((select count(*) from public.inventory_movements where reason = 'purchase') = 2, 'mouvements « purchase » journalisés');
select pg_temp.expect((select total_paid from public.purchases) = 4.40, 'achat enregistré (4,40 €)');
select pg_temp.expect((select round(unit_price, 2) from public.price_observations where label = 'Courgettes') = 2.00, 'prix normalisé courgettes : 1,60 € / 800 g = 2,00 €/kg');
do $$ begin
  begin perform public.complete_shopping((select id from public.shopping_lists limit 1), null, 4.40); raise exception 'ECHEC: achat compté deux fois';
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: une liste ne peut être validée qu''une fois (pas de double dépense)'; end;
end $$;
select pg_temp.expect((select count(*) from public.purchases) = 1, 'un seul achat enregistré');
select pg_temp.as_admin();

-- Prix : lecture limitée à la portée
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect((select count(*) from public.price_observations) = 2, 'B voit les prix du foyer');
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect((select count(*) from public.price_observations) = 0, 'C ne voit aucun prix');
select pg_temp.expect((select count(*) from public.purchases) = 0, 'C ne voit aucun achat');
select pg_temp.as_admin();
rollback;
\echo === TOUS LES TESTS 0002 PASSENT ===
