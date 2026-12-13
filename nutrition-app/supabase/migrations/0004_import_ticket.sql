-- Tablée — import de tickets de caisse : un achat + les prix lus, en une seule opération atomique.
alter table public.purchases add column receipt_ref text;
alter table public.purchases add column source public.data_source not null default 'manual';
-- un même ticket ne peut être importé qu'une fois par espace (personnel ou foyer)
create unique index purchases_receipt_ref_owner on public.purchases (owner_user_id, receipt_ref) where receipt_ref is not null and owner_user_id is not null;
create unique index purchases_receipt_ref_house on public.purchases (household_id, receipt_ref) where receipt_ref is not null and household_id is not null;

-- p_household null => espace personnel de l'appelant.
-- p_lines = [{label, pack_qty, unit, price, promo, note}] ; seules les lignes VALIDÉES par l'utilisateur sont envoyées.
-- p_link_purchase : si les courses ont déjà été terminées dans l'appli pour ce passage en magasin, on rattache le ticket
--                   à cet achat (le total est corrigé, il n'est pas compté une deuxième fois).
create function public.import_receipt(
  p_household uuid, p_store uuid, p_date date, p_total numeric, p_ref text, p_lines jsonb, p_link_purchase uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare o uuid; h uuid; st public.stores; pid uuid; ln jsonb; pur public.purchases; n integer;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_household is null then o := auth.uid(); h := null;
  else
    if not public.is_household_member(p_household) then raise exception 'not a member'; end if;
    o := null; h := p_household;
  end if;
  select * into st from public.stores where id = p_store;
  if not found or st.owner_user_id is distinct from o or st.household_id is distinct from h then raise exception 'store scope mismatch'; end if;
  if p_total is null or p_total < 0 then raise exception 'invalid total'; end if;
  if p_ref is null or char_length(btrim(p_ref)) < 3 then raise exception 'missing receipt reference'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 300 then raise exception 'invalid lines'; end if;
  if exists (select 1 from public.purchases x where x.receipt_ref = p_ref
             and x.owner_user_id is not distinct from o and x.household_id is not distinct from h) then
    raise exception 'receipt already imported';
  end if;

  if p_link_purchase is not null then
    select * into pur from public.purchases where id = p_link_purchase for update;
    if not found or pur.owner_user_id is distinct from o or pur.household_id is distinct from h then raise exception 'purchase scope mismatch'; end if;
    if pur.receipt_ref is not null then raise exception 'purchase already linked to a receipt'; end if;
    update public.purchases set total_paid = p_total, receipt_ref = p_ref, source = 'receipt', store_id = p_store, purchased_on = p_date
      where id = p_link_purchase;
    pid := p_link_purchase;
  else
    insert into public.purchases (owner_user_id, household_id, store_id, total_paid, purchased_on, receipt_ref, source)
    values (o, h, p_store, p_total, p_date, p_ref, 'receipt') returning id into pid;
  end if;

  n := 0;
  for ln in select * from jsonb_array_elements(p_lines) loop
    insert into public.price_observations (owner_user_id, household_id, store_id, label, pack_qty, unit, price_eur, promo, note, source, observed_on)
    values (o, h, p_store, btrim(ln->>'label'), (ln->>'pack_qty')::numeric, ln->>'unit', (ln->>'price')::numeric,
            coalesce((ln->>'promo')::boolean, false), nullif(ln->>'note', ''), 'receipt', p_date);
    n := n + 1;
  end loop;
  return pid;
end $$;
revoke all on function public.import_receipt(uuid, uuid, date, numeric, text, jsonb, uuid) from public, anon;
grant execute on function public.import_receipt(uuid, uuid, date, numeric, text, jsonb, uuid) to authenticated;
