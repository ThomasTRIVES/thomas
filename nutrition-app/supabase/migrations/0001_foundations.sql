-- Tablée — Phase 1 : fondations (profils, foyers, objectifs, préférences, audit)
-- Principe : chaque donnée est soit PERSONNELLE (user_id), soit du FOYER (household_id).
-- Les politiques RLS garantissent qu'un compte ne lit que ses données + celles de ses foyers actifs.

create type public.sex_eq        as enum ('male', 'female');
create type public.job_activity  as enum ('sedentary', 'light', 'moderate', 'heavy');
create type public.intensity     as enum ('low', 'moderate', 'high');
create type public.sport_type    as enum ('none','strength','running','cycling','swimming','team_sport','walking','hiit','other');
create type public.goal_type     as enum ('weight_loss','cut','maintenance','bulk','lean_bulk','recomp');
create type public.pref_kind     as enum ('like','dislike','forbidden','prioritize','limit');
create type public.member_role   as enum ('owner','member');

-- ---------------------------------------------------------------- utilitaires
create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ------------------------------------------------------------------- profils
create table public.profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  display_name         text not null default '',
  -- Si vrai, les co-membres d'un foyer actif peuvent lire objectifs et préférences
  -- (nécessaire pour calculer les portions de chacun et respecter les allergies).
  share_with_household boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Création automatique du profil à l'inscription.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(split_part(new.email, '@', 1), ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- -------------------------------------------------------------------- foyers
create table public.households (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger households_touch before update on public.households
  for each row execute function public.touch_updated_at();

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         public.member_role not null default 'member',
  joined_at    timestamptz not null default now(),
  left_at      timestamptz,          -- quitter un foyer conserve l'historique
  primary key (household_id, user_id)
);
create index on public.household_members (user_id) where left_at is null;

create table public.household_invites (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  code         text not null unique,
  created_by   uuid not null references auth.users(id),
  expires_at   timestamptz not null default now() + interval '7 days',
  used_by      uuid references auth.users(id),
  used_at      timestamptz
);

-- Fonctions d'appartenance (security definer : évitent la récursion RLS).
create function public.is_household_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = auth.uid() and m.left_at is null
  )
$$;

create function public.shares_household_with(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.household_members a
    join public.household_members b on b.household_id = a.household_id
    where a.user_id = auth.uid() and a.left_at is null
      and b.user_id = uid       and b.left_at is null
  )
$$;

-- Lecture d'une donnée personnelle : soi-même, ou co-membre si la personne a activé le partage.
create function public.can_read_user_data(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select uid = auth.uid()
      or (public.shares_household_with(uid)
          and exists (select 1 from public.profiles p where p.id = uid and p.share_with_household))
$$;

-- -------------------------------------------------- profil nutritionnel perso
create table public.nutrition_profiles (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  birth_date         date not null,
  sex_eq             public.sex_eq not null,
  height_cm          numeric(5,1) not null check (height_cm between 120 and 230),
  weight_kg          numeric(5,1) not null check (weight_kg between 30 and 300),
  target_weight_kg   numeric(5,1) check (target_weight_kg between 30 and 300),
  body_fat_pct       numeric(4,1) check (body_fat_pct between 3 and 60),
  job_activity       public.job_activity not null default 'light',
  sessions_per_week  smallint not null default 0 check (sessions_per_week between 0 and 14),
  sport_type         public.sport_type not null default 'none',
  session_minutes    smallint not null default 0 check (session_minutes between 0 and 300),
  session_intensity  public.intensity not null default 'moderate',
  max_cook_minutes   smallint check (max_cook_minutes between 5 and 240),
  max_difficulty     smallint check (max_difficulty between 1 and 5),
  updated_at         timestamptz not null default now()
);
create trigger nutrition_profiles_touch before update on public.nutrition_profiles
  for each row execute function public.touch_updated_at();

-- Objectifs historisés : un seul objectif actif (ended_on null) par personne.
create table public.goals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  goal_type  public.goal_type not null,
  started_on date not null default current_date,
  ended_on   date,
  created_at timestamptz not null default now(),
  check (ended_on is null or ended_on >= started_on)
);
create unique index goals_one_active on public.goals (user_id) where ended_on is null;

-- Cibles : valeurs recommandées (calculées côté app, snapshot) + valeurs manuelles.
create table public.nutrition_targets (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  computed         jsonb not null default '{}'::jsonb,   -- snapshot du calcul (méthode, BMR, TDEE…)
  kcal_override    integer check (kcal_override between 800 and 8000),
  protein_override integer check (protein_override between 0 and 500),
  carbs_override   integer check (carbs_override between 0 and 1000),
  fat_override     integer check (fat_override between 0 and 400),
  updated_at       timestamptz not null default now()
);
create trigger nutrition_targets_touch before update on public.nutrition_targets
  for each row execute function public.touch_updated_at();

create table public.food_preferences (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       public.pref_kind not null,
  label      text not null check (char_length(btrim(label)) between 1 and 80),
  label_norm text generated always as (lower(btrim(label))) stored,
  note       text,
  created_at timestamptz not null default now(),
  unique (user_id, kind, label_norm)
);

-- -------------------------------------------------------- historique / audit
create table public.audit_log (
  id         bigint generated always as identity primary key,
  actor      uuid,
  table_name text not null,
  row_key    text,
  action     text not null,
  old_data   jsonb,
  new_data   jsonb,
  at         timestamptz not null default now()
);
create index on public.audit_log (actor, at desc);

create function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  k := coalesce(to_jsonb(coalesce(new, old))->>'id',
                to_jsonb(coalesce(new, old))->>'user_id');
  insert into public.audit_log (actor, table_name, row_key, action, old_data, new_data)
  values (auth.uid(), tg_table_name, k, tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create trigger audit_goals               after insert or update or delete on public.goals
  for each row execute function public.audit_row();
create trigger audit_nutrition_profiles  after insert or update or delete on public.nutrition_profiles
  for each row execute function public.audit_row();
create trigger audit_nutrition_targets   after insert or update or delete on public.nutrition_targets
  for each row execute function public.audit_row();
create trigger audit_household_members   after insert or update or delete on public.household_members
  for each row execute function public.audit_row();

-- ------------------------------------------------- fonctions métier (RPC)
create function public.create_household(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.households (name, created_by) values (btrim(p_name), auth.uid())
    returning id into hid;
  insert into public.household_members (household_id, user_id, role) values (hid, auth.uid(), 'owner');
  return hid;
end $$;

create function public.create_household_invite(p_household uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.is_household_member(p_household) then raise exception 'not a member'; end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.household_invites (household_id, code, created_by) values (p_household, c, auth.uid());
  return c;
end $$;

create function public.join_household(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv public.household_invites;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into inv from public.household_invites
   where code = upper(btrim(p_code)) and used_at is null and expires_at > now()
   for update;
  if not found then raise exception 'invalid or expired invite'; end if;
  insert into public.household_members (household_id, user_id, role)
  values (inv.household_id, auth.uid(), 'member')
  on conflict (household_id, user_id) do update set left_at = null, joined_at = now();
  update public.household_invites set used_by = auth.uid(), used_at = now() where id = inv.id;
  return inv.household_id;
end $$;

create function public.leave_household(p_household uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.household_members set left_at = now()
   where household_id = p_household and user_id = auth.uid() and left_at is null;
end $$;

-- Changement d'objectif : clôture l'actif et ouvre le nouveau, dans une seule transaction.
create function public.set_goal(p_goal public.goal_type) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update public.goals set ended_on = current_date
   where user_id = auth.uid() and ended_on is null;
  insert into public.goals (user_id, goal_type) values (auth.uid(), p_goal) returning id into gid;
  return gid;
end $$;

-- ------------------------------------------------------------------- RLS
alter table public.profiles           enable row level security;
alter table public.households         enable row level security;
alter table public.household_members  enable row level security;
alter table public.household_invites  enable row level security;
alter table public.nutrition_profiles enable row level security;
alter table public.goals              enable row level security;
alter table public.nutrition_targets  enable row level security;
alter table public.food_preferences   enable row level security;
alter table public.audit_log          enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_household_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- households (création/jointure uniquement via fonctions)
create policy households_select on public.households for select to authenticated
  using (public.is_household_member(id));
create policy households_update on public.households for update to authenticated
  using (exists (select 1 from public.household_members m
                 where m.household_id = id and m.user_id = auth.uid()
                   and m.left_at is null and m.role = 'owner'))
  with check (true);

create policy members_select on public.household_members for select to authenticated
  using (user_id = auth.uid() or public.is_household_member(household_id));
-- aucune politique INSERT/UPDATE/DELETE : tout passe par les fonctions security definer.
-- household_invites : aucune politique => inaccessible en direct.

-- données personnelles : propriétaire en écriture ; lecture partagée si activée
create policy nprof_select on public.nutrition_profiles for select to authenticated
  using (public.can_read_user_data(user_id));
create policy nprof_write on public.nutrition_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy goals_select on public.goals for select to authenticated
  using (public.can_read_user_data(user_id));
create policy goals_write on public.goals for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy targets_select on public.nutrition_targets for select to authenticated
  using (public.can_read_user_data(user_id));
create policy targets_write on public.nutrition_targets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy prefs_select on public.food_preferences for select to authenticated
  using (public.can_read_user_data(user_id));
create policy prefs_write on public.food_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy audit_select on public.audit_log for select to authenticated
  using (actor = auth.uid());

-- ----------------------------------------------------------------- droits
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, public;
grant usage on schema public to authenticated;

grant select, update on public.profiles to authenticated;
grant select, update on public.households to authenticated;
grant select on public.household_members to authenticated;
grant select, insert, update, delete on public.nutrition_profiles, public.goals,
  public.nutrition_targets, public.food_preferences to authenticated;
grant select on public.audit_log to authenticated;

grant execute on function public.is_household_member(uuid), public.shares_household_with(uuid),
  public.can_read_user_data(uuid), public.create_household(text),
  public.create_household_invite(uuid), public.join_household(text),
  public.leave_household(uuid), public.set_goal(public.goal_type) to authenticated;
