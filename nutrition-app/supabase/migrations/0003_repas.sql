-- Tablée — Repas : recettes, planning, préparation avec déduction du frigo VALIDÉE par l'utilisateur.

create table public.recipes (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 1 and 120),
  servings      numeric(6,2) not null default 2 check (servings > 0),
  instructions  text,
  source_url    text,
  tags          text[] not null default '{}',
  archived_at   timestamptz,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  check ((owner_user_id is null) <> (household_id is null))
);

create table public.recipe_ingredients (
  id            uuid primary key default gen_random_uuid(),
  recipe_id     uuid not null references public.recipes(id) on delete cascade,
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  label         text not null check (char_length(btrim(label)) between 1 and 120),
  food_code     integer,
  quantity      numeric(12,3) not null check (quantity > 0),     -- pour la recette entière
  unit          text not null default 'g' check (unit in ('g','ml','piece')),
  created_at    timestamptz not null default now(),
  check ((owner_user_id is null) <> (household_id is null))
);
create index on public.recipe_ingredients (recipe_id);

create table public.meal_plan (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  planned_on    date not null,
  slot          text not null check (slot in ('breakfast','lunch','snack','dinner')),
  recipe_id     uuid references public.recipes(id) on delete set null,
  label         text not null check (char_length(btrim(label)) between 1 and 120),
  servings      numeric(6,2) not null default 1 check (servings > 0),
  status        text not null default 'planned' check (status in ('planned','cooked')),
  cooked_at     timestamptz,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  check ((owner_user_id is null) <> (household_id is null))
);
create index on public.meal_plan (owner_user_id, planned_on);
create index on public.meal_plan (household_id, planned_on);

-- Un ingrédient hérite de la portée de sa recette.
create function public._ingredient_inherit_scope() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.recipes;
begin
  select * into r from public.recipes where id = new.recipe_id;
  if not found or not public.scope_ok(r.owner_user_id, r.household_id) then raise exception 'recipe not found'; end if;
  new.owner_user_id := r.owner_user_id; new.household_id := r.household_id;
  return new;
end $$;
create trigger recipe_ingredients_scope before insert on public.recipe_ingredients
  for each row execute function public._ingredient_inherit_scope();

-- Un repas ne peut référencer qu'une recette de la MÊME portée (pas de mélange perso / foyer).
create function public._meal_check_recipe() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.recipes;
begin
  if new.recipe_id is not null then
    select * into r from public.recipes where id = new.recipe_id;
    if not found or r.owner_user_id is distinct from new.owner_user_id or r.household_id is distinct from new.household_id then
      raise exception 'recipe scope mismatch';
    end if;
  end if;
  return new;
end $$;
create trigger meal_plan_recipe before insert or update of recipe_id on public.meal_plan
  for each row execute function public._meal_check_recipe();

-- « Préparer » : le client envoie les déductions CONFIRMÉES par l'utilisateur
-- p_deductions = [{"item_id": "...", "qty": 120}, ...]  (liste vide = cuisiné sans toucher au frigo).
-- Atomique : tout passe ou rien. Les produits doivent être de la même portée que le repas.
create function public.confirm_cook(p_meal uuid, p_deductions jsonb default '[]'::jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare m public.meal_plan; d jsonb; it public.inventory_items; q numeric; n integer := 0;
begin
  select * into m from public.meal_plan where id = p_meal for update;
  if not found or not public.scope_ok(m.owner_user_id, m.household_id) then raise exception 'meal not found'; end if;
  if m.status <> 'planned' then raise exception 'meal already cooked'; end if;
  if jsonb_typeof(coalesce(p_deductions, '[]'::jsonb)) <> 'array' then raise exception 'invalid deductions'; end if;

  for d in select * from jsonb_array_elements(coalesce(p_deductions, '[]'::jsonb)) loop
    q := (d->>'qty')::numeric;
    if q is null or q <= 0 then raise exception 'invalid quantity'; end if;
    select * into it from public.inventory_items where id = (d->>'item_id')::uuid;
    if not found or it.owner_user_id is distinct from m.owner_user_id or it.household_id is distinct from m.household_id then
      raise exception 'item scope mismatch';
    end if;
    perform public._apply_movement(it.id, -q, 'cook', m.id, 'repas : ' || m.label);
    n := n + 1;
  end loop;

  update public.meal_plan set status = 'cooked', cooked_at = now() where id = p_meal;
  return n;
end $$;

alter table public.recipes            enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.meal_plan          enable row level security;

create policy recipes_all on public.recipes for all to authenticated
  using (public.scope_ok(owner_user_id, household_id)) with check (public.scope_ok(owner_user_id, household_id));
create policy ringr_all on public.recipe_ingredients for all to authenticated
  using (public.scope_ok(owner_user_id, household_id)) with check (public.scope_ok(owner_user_id, household_id));
create policy meals_all on public.meal_plan for all to authenticated
  using (public.scope_ok(owner_user_id, household_id)) with check (public.scope_ok(owner_user_id, household_id));

grant select, insert, delete on public.recipes to authenticated;
grant update (title, servings, instructions, source_url, tags, archived_at) on public.recipes to authenticated;
grant select, insert, delete on public.recipe_ingredients to authenticated;
grant update (label, food_code, quantity, unit) on public.recipe_ingredients to authenticated;
grant select, insert, delete on public.meal_plan to authenticated;
-- le statut ne change que via confirm_cook()
grant update (planned_on, slot, recipe_id, label, servings) on public.meal_plan to authenticated;

revoke all on function public._ingredient_inherit_scope() from public, anon, authenticated;
revoke all on function public._meal_check_recipe() from public, anon, authenticated;
revoke all on function public.confirm_cook(uuid, jsonb) from public, anon;
grant execute on function public.confirm_cook(uuid, jsonb) to authenticated;
