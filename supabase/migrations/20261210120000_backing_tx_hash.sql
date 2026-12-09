-- A backing paid from a real wallet remembers its Cardano transaction.
-- The app sends the hash after the wallet submits the payment. The database does not check it
-- against the chain (see the security note in supabase/README.md), it only keeps a well-formed hash.

alter table backings
  add column tx_hash text check (tx_hash ~ '^[0-9a-f]{64}$');

-- The argument list changes, so the old function goes first. The new argument is optional, so
-- callers that send no hash keep working.
drop function back_campaign(text, text, bigint, text);

create function back_campaign(
  p_campaign text, p_user text, p_amount bigint, p_method text, p_tx_hash text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_title text;
  v_addr text;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then
    raise exception 'Amount must be between 1 and 10,000,000';
  end if;
  if p_method not in ('lace', 'campus') then raise exception 'Unknown payment method'; end if;
  if p_tx_hash is not null and p_tx_hash !~ '^[0-9a-f]{64}$' then raise exception 'Bad transaction hash'; end if;
  select wallet_address into v_addr from profiles where id = p_user;
  if not found then raise exception 'Unknown user'; end if;
  update campaigns set raised_lkr = raised_lkr + p_amount, backers_count = backers_count + 1
    where id = p_campaign returning title into v_title;
  if not found then raise exception 'Unknown campaign'; end if;

  insert into backings (campaign_id, user_id, label, is_address, amount_lkr, method, tx_hash, sort)
  values (
    p_campaign, p_user,
    case when p_method = 'lace' then 'addr…' || right(v_addr, 3) else 'Campus wallet' end,
    p_method = 'lace', p_amount, p_method, p_tx_hash, -extract(epoch from now())::int
  );
  insert into updates (user_id, kind, title, subtitle, href)
  values (
    p_user, 'New', 'Backed Rs ' || to_char(p_amount, 'FM999,999,999'),
    'Locked via ' || case when p_method = 'lace' then 'Lace wallet' else 'Campus wallet' end
      || ' · commitment registered',
    '/campaigns/' || p_campaign
  );
end $$;

revoke all on function back_campaign from public;
grant execute on function back_campaign to anon, authenticated;
