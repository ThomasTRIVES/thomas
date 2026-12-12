-- Tablée — Phase 3/4 (socle) : magasins, prix, frigo, courses, achats.
-- Chaque ligne appartient SOIT à une personne (owner_user_id) SOIT à un foyer (household_id), jamais aux deux :
-- le frigo personnel et le frigo commun sont donc deux ensembles de lignes qui ne se mélangent jamais.

create type public.data_source     as enum ('receipt','manual','open_prices','catalogue','estimate','barcode_off');
create type public.movement_reason as enum ('initial','purchase','cook','manual_adjust','waste','correction');

-- Accès à une ligne selon sa portée.
create function public.scope_ok(o uuid, h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (o is not null and h is null and o = auth.uid())
      or (h is not null and o is null and public.is_household_member(h))
$$;

-- ------------------------------------------------------------------ magasins
create table public.stores (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 80),
  chain         text not null default 'other' check (chain in ('lidl','carrefour','grand_frais','other')),
  address       text,
  distance_km   numeric(5,1) check (distance_km >= 0),
  usual_days    smallint[] not null default '{}',     -- 1 = lundi … 7 = dimanche
  created_at    timestamptz not null default now(),
  check ((owner_user_id is null) <> (household_id is null))
);

-- --------------------------------------------------------------------- prix
-- Journal de prix observés : jamais de prix inventé, la source et la date sont toujours conservées.
create table public.price_observations (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  store_id      uuid references public.stores(id) on delete set null,
  label         text not null check (char_length(btrim(label)) between 1 and 120),
  brand         text,
  food_code     integer,                                   -- lien facultatif vers le catalogue Ciqual
  pack_qty      numeric(12,3) not null check (pack_qty > 0),
  unit          text not null check (unit in ('g','ml','piece')),
  price_eur     numeric(8,2) not null check (price_eur >= 0),
  -- prix normalisé : € par kg ou par litre (pour g / ml), € par pièce sinon
  unit_price    numeric generated always as (
                  case when unit in ('g','ml') then price_eur / pack_qty * 1000 else price_eur / pack_qty end) stored,
  promo         boolean not null default false,
  note          text,
  source        public.data_source not null default 'manual',
  observed_on   date not null default current_date,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  check ((owner_user_id is null) <> (household_id is null))
);
create index on public.price_observations (owner_user_id, label);
create index on public.price_observations (household_id, label);

-- -------------------------------------------------------------------- frigo
create table public.inventory_items (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  food_code     integer,
  label         text not null check (char_length(btrim(label)) between 1 and 120),
  brand         text,
  quantity      numeric(12,3) not null default 0 check (quantity >= 0),   -- modifiée uniquement via adjust_inventory()
  unit          text not null default 'g' check (unit in ('g','ml','piece')),
  category      text,
  expires_on    date,
  barcode       text,
  store_id      uuid references public.stores(id) on delete set null,
  purchase_price numeric(8,2) check (purchase_price >= 0),
  source        public.data_source not null default 'manual',
  archived_at   timestamptz,                               -- « retiré » : on garde l'historique
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((owner_user_id is null) <> (household_id is null))
);
create index on public.inventory_items (owner_user_id) where archived_at is null;
create index on public.inventory_items (household_id) where archived_at is null;
create trigger inventory_items_touch before update on public.inventory_items
  for each row execute function public.touch_updated_at();

create table public.inventory_movements (
  id            bigint generated always as identity primary key,
  item_id       uuid not null references public.inventory_items(id) on delete cascade,
  owner_user_id uuid,
  household_id  uuid,
  delta         numeric(12,3) not null,
  qty_after     numeric(12,3) not null,
  reason        public.movement_reason not null,
  ref_id        uuid,
  note          text,
  actor         uuid default auth.uid(),
  at            timestamptz not null default now()
);
create index on public.inventory_movements (item_id, at desc);

-- Applique un mouvement (usage interne : non accessible directement aux clients).
create function public._apply_movement(p_item uuid, p_delta numeric, p_reason public.movement_reason, p_ref uuid, p_note text)
returns numeric language plpgsql security definer set search_path = public as $$
declare it public.inventory_items; newq numeric;
begin
  select * into it from public.inventory_items where id = p_item for update;
  if not found or not public.scope_ok(it.owner_user_id, it.household_id) then raise exception 'item not found'; end if;
  newq := it.quantity + p_delta;
  if newq < 0 then raise exception 'insufficient stock'; end if;
  update public.inventory_items set quantity = newq where id = p_item;
  insert into public.inventory_movements (item_id, owner_user_id, household_id, delta, qty_after, reason, ref_id, note)
  values (p_item, it.owner_user_id, it.household_id, p_delta, newq, p_reason, p_ref, p_note);
  return newq;
end $$;

-- Mouvement initial automatique quand un produit est ajouté avec une quantité.
create function public._initial_movement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.quantity > 0 then
    insert into public.inventory_movements (item_id, owner_user_id, household_id, delta, qty_after, reason, note)
    values (new.id, new.owner_user_id, new.household_id, new.quantity, new.quantity, 'initial', 'ajout');
  end if;
  return new;
end $$;
create trigger inventory_items_initial after insert on public.inventory_items
  for each row execute function public._initial_movement();

-- Correction manuelle / perte, appelable par le client (jamais de déduction implicite).
create function public.adjust_inventory(p_item uuid, p_delta numeric, p_reason public.movement_reason, p_note text default null)
returns numeric language plpgsql security definer set search_path = public as $$
begin
  if p_reason not in ('manual_adjust','waste','correction') then raise exception 'reason not allowed'; end if;
  if p_delta = 0 then raise exception 'delta is zero'; end if;
  return public._apply_movement(p_item, p_delta, p_reason, null, p_note);
end $$;

-- ------------------------------------------------------------------- courses
create table public.shopping_lists (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  name          text not null default 'Courses' check (char_length(btrim(name)) between 1 and 80),
  status        text not null default 'open' check (status in ('open','done')),
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  completed_at  timestamptz,
  check ((owner_user_id is null) <> (household_id is null))
);

create table public.shopping_items (
  id            uuid primary key default gen_random_uuid(),
  list_id       uuid not null references public.shopping_lists(id) on delete cascade,
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  label         text not null check (char_length(btrim(label)) between 1 and 120),
  food_code     integer,
  quantity      numeric(12,3) not null default 1 check (quantity > 0),
  unit          text not null default 'piece' check (unit in ('g','ml','piece')),
  store_id      uuid references public.stores(id) on delete set null,
  checked       boolean not null default false,
  checked_by    uuid,
  checked_at    timestamptz,
  est_price     numeric(8,2) check (est_price >= 0),
  paid_price    numeric(8,2) check (paid_price >= 0),
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((owner_user_id is null) <> (household_id is null))
);
create index on public.shopping_items (list_id);
create trigger shopping_items_touch before update on public.shopping_items
  for each row execute function public.touch_updated_at();

-- L'article hérite de la portée de sa liste (impossible de glisser un article dans la liste d'un autre).
create function public._item_inherit_scope() returns trigger
language plpgsql security definer set search_path = public as $$
declare l public.shopping_lists;
begin
  select * into l from public.shopping_lists where id = new.list_id;
  if not found or not public.scope_ok(l.owner_user_id, l.household_id) then raise exception 'list not found'; end if;
  new.owner_user_id := l.owner_user_id; new.household_id := l.household_id;
  return new;
end $$;
create trigger shopping_items_scope before insert on public.shopping_items
  for each row execute function public._item_inherit_scope();

create function public._item_check_stamp() returns trigger
language plpgsql as $$
begin
  if new.checked and not old.checked then new.checked_by := auth.uid(); new.checked_at := now();
  elsif not new.checked and old.checked then new.checked_by := null; new.checked_at := null; end if;
  return new;
end $$;
create trigger shopping_items_stamp before update on public.shopping_items
  for each row execute function public._item_check_stamp();

-- Achats : UN achat par liste (unique) => une dépense n'est jamais comptée deux fois.
create table public.purchases (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  list_id       uuid unique references public.shopping_lists(id) on delete set null,
  store_id      uuid references public.stores(id) on delete set null,
  total_paid    numeric(9,2) not null check (total_paid >= 0),
  purchased_on  date not null default current_date,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  check ((owner_user_id is null) <> (household_id is null))
);
create index on public.purchases (owner_user_id, purchased_on);
create index on public.purchases (household_id, purchased_on);

-- Terminer les courses : articles cochés -> frigo (même portée), prix observés, achat unique.
create function public.complete_shopping(p_list uuid, p_store uuid, p_total numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare l public.shopping_lists; it record; new_item uuid; pid uuid;
begin
  select * into l from public.shopping_lists where id = p_list for update;
  if not found or not public.scope_ok(l.owner_user_id, l.household_id) then raise exception 'list not found'; end if;
  if l.status <> 'open' then raise exception 'list already completed'; end if;
  if p_total is null or p_total < 0 then raise exception 'invalid total'; end if;

  for it in select * from public.shopping_items where list_id = p_list and checked loop
    insert into public.inventory_items (owner_user_id, household_id, food_code, label, quantity, unit, store_id, purchase_price, source)
    values (l.owner_user_id, l.household_id, it.food_code, it.label, 0, it.unit, coalesce(it.store_id, p_store), it.paid_price, 'manual')
    returning id into new_item;
    perform public._apply_movement(new_item, it.quantity, 'purchase', p_list, 'courses');
    if it.paid_price is not null then
      insert into public.price_observations (owner_user_id, household_id, store_id, label, food_code, pack_qty, unit, price_eur, source)
      values (l.owner_user_id, l.household_id, coalesce(it.store_id, p_store), it.label, it.food_code, it.quantity, it.unit, it.paid_price, 'manual');
    end if;
  end loop;

  insert into public.purchases (owner_user_id, household_id, list_id, store_id, total_paid)
  values (l.owner_user_id, l.household_id, p_list, p_store, p_total) returning id into pid;
  update public.shopping_lists set status = 'done', completed_at = now() where id = p_list;
  return pid;
end $$;

-- ------------------------------------------------------------------- RLS
alter table public.stores              enable row level security;
alter table public.price_observations  enable row level security;
alter table public.inventory_items     enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.shopping_lists      enable row level security;
alter table public.shopping_items      enable row level security;
alter table public.purchases           enable row level security;

create policy stores_all on public.stores for all to authenticated
  using (public.scope_ok(owner_user_id, household_id)) with check (public.scope_ok(owner_user_id, household_id));
create policy prices_all on public.price_observations for all to authenticated
  using (public.scope_ok(owner_user_id, household_id)) with check (public.scope_ok(owner_user_id, household_id));
create policy inv_all on public.inventory_items for all to authenticated
  using (public.scope_ok(owner_user_id, household_id)) with check (public.scope_ok(owner_user_id, household_id));
create policy mov_select on public.inventory_movements for select to authenticated
  using (public.scope_ok(owner_user_id, household_id));
create policy lists_all on public.shopping_lists for all to authenticated
  using (public.scope_ok(owner_user_id, household_id)) with check (public.scope_ok(owner_user_id, household_id));
create policy sitems_all on public.shopping_items for all to authenticated
  using (public.scope_ok(owner_user_id, household_id)) with check (public.scope_ok(owner_user_id, household_id));
create policy purchases_select on public.purchases for select to authenticated
  using (public.scope_ok(owner_user_id, household_id));

-- ----------------------------------------------------------------- droits
grant select, insert, update, delete on public.stores to authenticated;
grant select, insert, delete on public.price_observations to authenticated;
-- frigo : la quantité n'est modifiable que par adjust_inventory() ; pas de suppression (archivage)
grant select, insert on public.inventory_items to authenticated;
grant update (label, brand, category, expires_on, barcode, store_id, purchase_price, food_code, unit, archived_at)
  on public.inventory_items to authenticated;
grant select on public.inventory_movements to authenticated;
grant select, insert, delete on public.shopping_lists to authenticated;
grant update (name) on public.shopping_lists to authenticated;
grant select, insert, delete on public.shopping_items to authenticated;
grant update (label, food_code, quantity, unit, store_id, checked, est_price, paid_price) on public.shopping_items to authenticated;
grant select on public.purchases to authenticated;

-- Fonctions internes : jamais appelables par les clients (par défaut, Postgres/Supabase accordent EXECUTE aux nouveaux objets).
revoke all on function public._apply_movement(uuid, numeric, public.movement_reason, uuid, text) from public, anon, authenticated;
revoke all on function public._initial_movement() from public, anon, authenticated;
revoke all on function public._item_inherit_scope() from public, anon, authenticated;
revoke all on function public._item_check_stamp() from public, anon, authenticated;
revoke all on function public.scope_ok(uuid, uuid), public.adjust_inventory(uuid, numeric, public.movement_reason, text),
  public.complete_shopping(uuid, uuid, numeric) from public, anon;

grant execute on function public.scope_ok(uuid, uuid), public.adjust_inventory(uuid, numeric, public.movement_reason, text),
  public.complete_shopping(uuid, uuid, numeric) to authenticated;

-- Synchronisation temps réel entre téléphones (si Supabase Realtime est présent).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.shopping_items, public.inventory_items, public.shopping_lists;
  end if;
end $$;
