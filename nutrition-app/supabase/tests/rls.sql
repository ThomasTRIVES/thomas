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

select pg_temp.expect((select count(*) from public.profiles) = 3, 'profils créés automatiquement à l''inscription');

-- A et B saisissent leurs données privées
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.nutrition_profiles (user_id, birth_date, sex_eq, height_cm, weight_kg)
  values ('00000000-0000-0000-0000-00000000000a', '1994-01-01', 'male', 180, 80);
select public.set_goal('cut');
insert into public.food_preferences (user_id, kind, label)
  values ('00000000-0000-0000-0000-00000000000a', 'forbidden', 'Arachides');
select pg_temp.as_admin();

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.nutrition_profiles (user_id, birth_date, sex_eq, height_cm, weight_kg)
  values ('00000000-0000-0000-0000-00000000000b', '1996-01-01', 'female', 165, 60);

-- Isolation : B ne voit rien de A
select pg_temp.expect((select count(*) from public.nutrition_profiles) = 1, 'B ne voit que son profil nutritionnel');
select pg_temp.expect((select count(*) from public.food_preferences) = 0, 'B ne voit pas les préférences de A');
select pg_temp.expect((select count(*) from public.goals) = 0, 'B ne voit pas les objectifs de A');
select pg_temp.expect((select count(*) from public.profiles) = 1, 'B ne voit que son profil (pas de foyer)');

-- B ne peut pas écrire au nom de A
do $$ begin
  begin
    insert into public.food_preferences (user_id, kind, label)
      values ('00000000-0000-0000-0000-00000000000a', 'like', 'Hack');
    raise exception 'ECHEC: B a pu écrire chez A';
  exception when insufficient_privilege or check_violation then
    raise notice 'ok: B ne peut pas insérer pour A';
  end;
end $$;
update public.nutrition_profiles set weight_kg = 1 where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.as_admin();
select pg_temp.expect((select weight_kg from public.nutrition_profiles where user_id='00000000-0000-0000-0000-00000000000a') = 80, 'B ne peut pas modifier le profil de A');

-- Foyer : A crée, invite B
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_h as select public.create_household('Notre foyer') as hid;
grant all on t_h to authenticated;
create temp table t_c as select public.create_household_invite((select hid from t_h)) as code;
grant all on t_c to authenticated;
select pg_temp.as_admin();

-- C (étranger) ne voit pas le foyer et ne peut pas créer d'invitation
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect((select count(*) from public.households) = 0, 'C ne voit pas le foyer de A');
do $$ begin
  begin perform public.create_household_invite((select hid from t_h)); raise exception 'ECHEC: C a créé une invitation';
  exception when others then
    if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: C ne peut pas inviter dans le foyer de A'; end;
end $$;
select pg_temp.as_admin();

-- B rejoint avec le code
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.join_household((select code from t_c));
select pg_temp.expect((select count(*) from public.households) = 1, 'B voit le foyer après avoir rejoint');
select pg_temp.expect((select count(*) from public.household_members) = 2, 'B voit les 2 membres');
-- code à usage unique
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  begin perform public.join_household((select code from t_c)); raise exception 'ECHEC: code réutilisé';
  exception when others then
    if sqlerrm like 'ECHEC%' then raise; end if; raise notice 'ok: code d''invitation à usage unique'; end;
end $$;
select pg_temp.as_admin();

-- Même en foyer, les données restent privées tant que le partage est désactivé
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect((select count(*) from public.nutrition_profiles) = 1, 'foyer sans partage : B ne voit toujours pas le profil de A');
select pg_temp.expect((select count(*) from public.food_preferences) = 0, 'foyer sans partage : B ne voit pas les allergies de A');
select pg_temp.expect((select count(*) from public.profiles) = 2, 'B voit le nom de A (co-membre)');
select pg_temp.as_admin();

-- A active le partage => B voit objectifs et préférences de A, mais ne peut toujours pas les modifier
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update public.profiles set share_with_household = true where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect((select count(*) from public.food_preferences) = 1, 'partage activé : B voit les restrictions de A');
select pg_temp.expect((select count(*) from public.nutrition_profiles) = 2, 'partage activé : B voit le profil de A');
delete from public.food_preferences where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.as_admin();
select pg_temp.expect((select count(*) from public.food_preferences) = 1, 'B ne peut pas supprimer les préférences de A');

-- C reste étranger même avec le partage actif
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect((select count(*) from public.food_preferences) = 0, 'C (hors foyer) ne voit rien malgré le partage');
select pg_temp.expect((select count(*) from public.nutrition_profiles) = 0, 'C ne voit aucun profil nutritionnel');
select pg_temp.as_admin();

-- B quitte le foyer : l'accès aux données de A disparaît, ses propres données restent
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.leave_household((select hid from t_h));
select pg_temp.expect((select count(*) from public.food_preferences) = 0, 'après départ : B ne voit plus les données de A');
select pg_temp.expect((select count(*) from public.nutrition_profiles) = 1, 'après départ : B garde son propre profil');
select pg_temp.expect((select count(*) from public.households) = 0, 'après départ : B ne voit plus le foyer');
select pg_temp.as_admin();

-- Objectifs : un seul actif, historique conservé
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.set_goal('bulk');
select pg_temp.expect((select count(*) from public.goals) = 2, 'historique des objectifs conservé');
select pg_temp.expect((select count(*) from public.goals where ended_on is null) = 1, 'un seul objectif actif');
select pg_temp.expect((select count(*) from public.audit_log) >= 3, 'audit : les modifications sont journalisées');
select pg_temp.as_admin();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect((select count(*) from public.audit_log where actor = '00000000-0000-0000-0000-00000000000a') = 0, 'B ne lit pas le journal de A');
select pg_temp.as_admin();

-- anon : aucun accès
set local role anon;
do $$ begin
  begin perform count(*) from public.profiles; raise exception 'ECHEC: anon lit profiles';
  exception when insufficient_privilege then raise notice 'ok: anon n''a aucun accès'; end;
end $$;
rollback;
\echo === TOUS LES TESTS RLS PASSENT ===
