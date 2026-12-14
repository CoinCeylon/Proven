-- Real payments only (project review): a wallet user's backing needs the Cardano transaction that paid
-- it, each transaction counts once, and the relayer checks it on Preprod. Until then the backing is
-- "checking"; if the chain does not show a payment into the campaign's escrow from the backer's wallet,
-- the backing is reversed. Test accounts (is_demo) keep the simulated payment for local demos.

alter table backings
  add column chain_state text not null default 'none'
    check (chain_state in ('none', 'checking', 'confirmed', 'rejected')),
  add column chain_note text,
  add column checked_at timestamptz;

create unique index backings_tx_hash_once on backings (tx_hash) where tx_hash is not null;

create or replace function back_campaign(p_campaign text, p_user text, p_amount bigint, p_method text, p_tx_hash text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_demo boolean;
begin
  perform assert_user(p_user);
  select is_demo into v_demo from profiles where id = p_user;
  if not coalesce(v_demo, false) then
    if p_method <> 'lace' or p_tx_hash is null then
      raise exception 'Pay from your wallet: the backing needs its Cardano transaction.';
    end if;
  end if;
  if p_tx_hash is not null and exists (select 1 from backings where tx_hash = p_tx_hash) then
    raise exception 'This transaction is already counted.';
  end if;
  perform back_campaign_unchecked(p_campaign, p_user, p_amount, p_method, p_tx_hash);
  if not coalesce(v_demo, false) then
    update backings set chain_state = 'checking' where tx_hash = p_tx_hash;
  end if;
end $$;

-- The relayer's verdict on one backing. Service role only. A rejected backing is taken back out of
-- the campaign's totals and the backer is told why.
create function record_backing_check(p_tx_hash text, p_ok boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  b backings%rowtype;
begin
  select * into b from backings where tx_hash = p_tx_hash and chain_state = 'checking' for update;
  if not found then return; end if;
  update backings set chain_state = case when p_ok then 'confirmed' else 'rejected' end,
                      chain_note = p_note, checked_at = now()
    where id = b.id;
  if p_ok then return; end if;
  update campaigns set raised_lkr = greatest(raised_lkr - b.amount_lkr, 0),
                       backers_count = greatest(backers_count - 1, 0)
    where id = b.campaign_id;
  insert into updates (user_id, kind, title, subtitle, href)
  values (b.user_id, 'Refund','Payment not found on Cardano',
          'Rs ' || to_char(b.amount_lkr, 'FM999,999,999') || ' was taken back out: ' || coalesce(p_note, 'no matching payment'),
          '/campaigns/' || b.campaign_id);
end $$;

revoke all on function record_backing_check from public, anon, authenticated;
