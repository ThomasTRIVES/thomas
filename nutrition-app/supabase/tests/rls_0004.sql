\set ON_ERROR_STOP on
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_admin() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); end $$;
create or replace function pg_temp.expect(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond,false) then raise exception 'ECHEC: %', msg; end if; raise notice 'ok: %', msg; end $$;
create or replace function pg_temp.fails(sql text, msg text) returns void language plpgsql as $$
begin
  begin execute sql; raise exception 'ECHEC: % (aurait dû échouer)', msg;
  exception when others then if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: %', msg; end;
end $$;

begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a','a@t'),('00000000-0000-0000-0000-00000000000b','b@t'),('00000000-0000-0000-0000-00000000000c','c@t');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_h as select public.create_household('Foyer') as hid; grant all on t_h to authenticated;
create temp table t_c as select public.create_household_invite((select hid from t_h)) as code; grant all on t_c to authenticated;
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); select public.join_household((select code from t_c)); select pg_temp.as_admin();

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.stores (owner_user_id, name, chain) values ('00000000-0000-0000-0000-00000000000a', 'Lidl perso', 'lidl');
insert into public.stores (household_id, name, chain) select hid, 'Lidl foyer', 'lidl' from t_h;
create temp table t_s as select (select id from public.stores where name='Lidl perso') as perso, (select id from public.stores where name='Lidl foyer') as foyer; grant all on t_s to authenticated;

select public.import_receipt(null, (select perso from t_s), '2026-12-07', 23.81, 'lidl:ref-1',
  '[{"label":"Filet de poulet 1 kg","pack_qty":1000,"unit":"g","price":9.49,"promo":false,"note":"ticket"},{"label":"Concombre","pack_qty":1,"unit":"piece","price":1.19,"promo":true,"note":"Lidl Plus -0,34"}]');
select pg_temp.expect((select count(*) from public.purchases) = 1 and (select total_paid from public.purchases) = 23.81, 'achat créé avec le total du ticket');
select pg_temp.expect((select count(*) from public.price_observations where source='receipt') = 2, 'prix créés avec la source « ticket »');
select pg_temp.expect((select unit_price from public.price_observations where label like 'Filet%') = 9.49, 'prix au kg calculé (9,49 €/kg)');
select pg_temp.fails($$select public.import_receipt(null, (select perso from t_s), '2026-12-07', 23.81, 'lidl:ref-1', '[]')$$, 'le même ticket ne s''importe pas deux fois');
select pg_temp.expect((select count(*) from public.purchases) = 1, 'aucun achat en double');
select pg_temp.fails($$select public.import_receipt(null, (select foyer from t_s), '2026-12-08', 5, 'x:2', '[]')$$, 'magasin du foyer refusé pour un import personnel');
select pg_temp.fails($$select public.import_receipt(null, (select perso from t_s), '2026-12-08', 5, 'x:3', '[{"label":"X","pack_qty":1,"unit":"kg","price":1}]')$$, 'unité invalide refusée');
select pg_temp.fails($$select public.import_receipt(null, (select perso from t_s), '2026-12-08', 5, 'x:4', '[{"label":"X","pack_qty":1,"unit":"g","price":-1}]')$$, 'prix négatif refusé');
select pg_temp.expect((select count(*) from public.purchases) = 1, 'import refusé = rien enregistré (atomique)');
-- foyer
select public.import_receipt((select hid from t_h), (select foyer from t_s), '2026-12-09', 10, 'lidl:ref-h', '[{"label":"Riz","pack_qty":1000,"unit":"g","price":2,"promo":false}]');
select pg_temp.expect((select count(*) from public.purchases where household_id is not null) = 1, 'import au foyer');
-- rattachement à un achat existant (courses terminées dans l'appli) : pas de double dépense
select pg_temp.as_admin();
insert into public.purchases (owner_user_id, store_id, total_paid, purchased_on) values ('00000000-0000-0000-0000-00000000000a', (select perso from t_s), 20.00, '2026-12-10');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.import_receipt(null, (select perso from t_s), '2026-12-10', 21.50, 'lidl:ref-link', '[]', (select id from public.purchases where purchased_on='2026-12-10'));
select pg_temp.expect((select count(*) from public.purchases where purchased_on='2026-12-10') = 1, 'ticket rattaché : un seul achat ce jour-là');
select pg_temp.expect((select total_paid from public.purchases where purchased_on='2026-12-10') = 21.50, 'total corrigé d''après le ticket');
select pg_temp.as_admin();

-- B (membre du foyer) ne peut pas importer vers l'espace perso de A ; C (étranger) ne peut pas importer au foyer
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($$select public.import_receipt(null, (select perso from t_s), '2026-12-11', 1, 'b:1', '[]')$$, 'B ne peut pas utiliser le magasin perso de A');
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.fails($$select public.import_receipt((select hid from t_h), (select foyer from t_s), '2026-12-11', 1, 'c:1', '[]')$$, 'un étranger ne peut pas importer dans le foyer');
select pg_temp.as_admin();
-- anonyme : fonction inaccessible
select pg_temp.fails($$set local role anon; select public.import_receipt(null, null, current_date, 1, 'zzz', '[]')$$, 'anonyme refusé');
rollback;
\echo === TOUS LES TESTS 0004 PASSENT ===
