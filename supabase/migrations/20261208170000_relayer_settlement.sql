-- Settlement of a milestone vote by the relayer (Midnight result → Cardano release or refund).
--
-- Two steps so a crash can never pay twice:
--   1. begin_settlement  claims the milestone (only once) before any Cardano transaction is sent.
--   2. finish_settlement records the Cardano transaction and shows the outcome in the app.
-- A milestone left 'pending' means the relayer stopped between the two steps: check Cardano by hand
-- before finishing it. The relayer never retries a pending milestone on its own.
--
-- Only the relayer's service key may call these; the browser key cannot.

alter table milestones
  add column settlement_state text check (settlement_state in ('pending', 'done')),
  add column settlement_passed boolean,
  add column midnight_tx_id text,
  add column cardano_tx_hash text,
  add column settled_at timestamptz;

create function begin_settlement(p_campaign text, p_milestone text, p_passed boolean, p_midnight_tx text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_midnight_tx !~ '^[0-9a-f]{64}$' then raise exception 'Midnight transaction hash must be 64 hex characters'; end if;
  update milestones
    set settlement_state = 'pending', settlement_passed = p_passed, midnight_tx_id = p_midnight_tx
    where campaign_id = p_campaign and id = p_milestone and status = 'voting' and settlement_state is null;
  return found;
end $$;

create function finish_settlement(p_campaign text, p_milestone text, p_cardano_tx text)
returns void language plpgsql security definer set search_path = public as $$
declare
  m milestones;
  v_club text;
begin
  update milestones
    set settlement_state = 'done',
        cardano_tx_hash = left(p_cardano_tx, 128),
        settled_at = now(),
        status = case when settlement_passed then 'released' else 'failed' end,
        closes_in_label = 'Vote closed'
    where campaign_id = p_campaign and id = p_milestone and settlement_state = 'pending'
    returning * into m;
  if not found then raise exception 'No pending settlement for %/%', p_campaign, p_milestone; end if;

  if m.settlement_passed then
    update campaigns
      set released_lkr = released_lkr + m.amount_lkr,
          status_banner = 'Milestone ' || m.number || ' released'
      where id = p_campaign
      returning club_name into v_club;
    insert into updates (kind, title, subtitle, href)
    values ('Released', 'Milestone ' || m.number || ' approved',
            'Rs ' || to_char(m.amount_lkr, 'FM999,999,999') || ' released to ' || v_club,
            '/campaigns/' || p_campaign);
  else
    update campaigns
      set status_banner = 'Milestone ' || m.number || ' rejected · refunds open'
      where id = p_campaign;
    insert into updates (kind, title, subtitle, href)
    values ('Refund', 'Milestone ' || m.number || ' rejected',
            m.title || ' · backers can claim a refund', '/campaigns/' || p_campaign);
  end if;
end $$;

revoke all on function begin_settlement, finish_settlement from public, anon, authenticated;
grant execute on function begin_settlement, finish_settlement to service_role;
