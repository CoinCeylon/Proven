-- Puts an approved campaign on Cardano (issue #23).
--
-- The escrow's create transaction needs two signatures: the club (it pays the deposit) and the
-- advisor. The treasurer builds it in the app and signs first; the draft waits here. The advisor
-- co-signs when they approve, and the app submits it. The relayer then deploys the campaign's
-- Midnight vote contract once it sees the escrow on chain.
--
-- The app sends the transaction hash after submitting. The database does not check it against
-- the chain; the relayer deploys the vote contract only for an escrow it finds on chain.

-- Real times for the escrow. The labels stay for the screens.
alter table campaigns
  add column funding_deadline timestamptz,
  add column escrow_tx_hash text check (escrow_tx_hash ~ '^[0-9a-f]{64}$'),
  add column escrow_token text check (escrow_token ~ '^[0-9a-f]{1,64}$'),
  add column vote_contract text;
alter table milestones add column deadline_at timestamptz;

create table escrow_drafts (
  campaign_id text primary key references campaigns (id) on delete cascade,
  signed_by text not null references profiles (id),
  club_pkh text not null check (club_pkh ~ '^[0-9a-f]{56}$'),
  advisor_pkh text not null check (advisor_pkh ~ '^[0-9a-f]{56}$'),
  goal_lovelace bigint not null check (goal_lovelace > 0),
  token_name text not null check (token_name ~ '^[0-9a-f]{1,64}$'),
  unsigned_tx text not null check (unsigned_tx ~ '^[0-9a-f]+$' and length(unsigned_tx) <= 60000),
  club_witness text not null check (club_witness ~ '^[0-9a-f]+$' and length(club_witness) <= 4000),
  valid_until timestamptz not null,
  created_at timestamptz not null default now()
);

alter table escrow_drafts enable row level security;
create policy "read" on escrow_drafts for select using (true);
alter publication supabase_realtime add table escrow_drafts;

-- Same as before, and also keeps the funding deadline and each milestone's deadline.
create or replace function create_campaign(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_club clubs;
  v_advisor profiles;
  v_goal bigint := (p ->> 'goalLkr')::bigint;
  v_id text := p ->> 'id';
  m jsonb;
  i int := 0;
begin
  if v_id !~ '^[a-z0-9-]{1,160}$' then raise exception 'Bad campaign id'; end if;
  select * into v_club from clubs where id = coalesce(p ->> 'clubId', 'compsoc');
  if not found then raise exception 'Unknown club'; end if;
  select * into v_advisor from profiles where id = p ->> 'advisorId' and role = 'advisor';
  if not found then raise exception 'Choose a staff advisor'; end if;
  if jsonb_array_length(p -> 'milestones') not between 1 and 10 then
    raise exception 'A campaign needs 1 to 10 milestones';
  end if;

  insert into campaigns (id, title, description, club_id, club_name, category, closes_label,
                         escrow_address, advisor_name, advisor_id, goal_lkr, approval, funding_deadline)
  values (v_id, p ->> 'title', p ->> 'description', v_club.id, v_club.name, p ->> 'category',
          p ->> 'closesLabel', '', v_advisor.name, v_advisor.id, v_goal, 'pending',
          to_timestamp((p ->> 'fundingDeadline')::bigint / 1000.0));

  for m in select * from jsonb_array_elements(p -> 'milestones') loop
    i := i + 1;
    insert into milestones (campaign_id, id, number, title, share_percent, amount_lkr, status, deadline_label,
                            deadline_at)
    values (v_id, v_id || '-m' || i, i, m ->> 'title', (m ->> 'sharePercent')::int,
            round(v_goal * (m ->> 'sharePercent')::numeric / 100), 'locked', m ->> 'deadlineLabel',
            to_timestamp((m ->> 'deadline')::bigint / 1000.0));
  end loop;

  insert into updates (user_id, kind, title, subtitle, href)
  values (v_advisor.id, 'New', 'Campaign waiting for your approval',
          (p ->> 'title') || ' · ' || v_club.name, '/approvals');
end $$;

-- The treasurer's signed draft. A new one replaces an expired or unused one.
create function save_escrow_draft(
  p_campaign text, p_user text, p_club_pkh text, p_advisor_pkh text, p_goal_lovelace bigint,
  p_token text, p_unsigned_tx text, p_club_witness text, p_valid_until timestamptz
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v campaigns;
  v_user profiles;
  v_advisor_key text;
begin
  select * into v from campaigns where id = p_campaign for update;
  if not found then raise exception 'Unknown campaign'; end if;
  select * into v_user from profiles where id = p_user;
  if not found or v_user.role <> 'officer' or v_user.club_id is distinct from v.club_id then
    raise exception 'Only a treasurer of this club can sign its escrow';
  end if;
  if v.approval <> 'pending' then raise exception 'This campaign was already reviewed'; end if;
  if v.escrow_tx_hash is not null then raise exception 'This campaign is already on Cardano'; end if;
  select proven_key_hash into v_advisor_key from wallet_proofs where profile_id = v.advisor_id;
  if v_advisor_key is distinct from p_advisor_pkh then
    raise exception 'The escrow must name the advisor''s checked wallet';
  end if;
  if p_valid_until <= now() then raise exception 'The transaction has already expired'; end if;

  insert into escrow_drafts (campaign_id, signed_by, club_pkh, advisor_pkh, goal_lovelace, token_name,
                             unsigned_tx, club_witness, valid_until)
  values (p_campaign, p_user, p_club_pkh, p_advisor_pkh, p_goal_lovelace, lower(p_token),
          lower(p_unsigned_tx), lower(p_club_witness), p_valid_until)
  on conflict (campaign_id) do update
    set signed_by = excluded.signed_by, club_pkh = excluded.club_pkh, advisor_pkh = excluded.advisor_pkh,
        goal_lovelace = excluded.goal_lovelace, token_name = excluded.token_name,
        unsigned_tx = excluded.unsigned_tx, club_witness = excluded.club_witness,
        valid_until = excluded.valid_until, created_at = now();

  insert into updates (user_id, kind, title, subtitle, href)
  values (v.advisor_id, 'New', 'Escrow signed by the club', v.title || ' · co-sign it to approve', '/approvals');
end $$;

-- The advisor co-signed and the app submitted the transaction. review_campaign approves next.
create function record_escrow(p_campaign text, p_advisor text, p_tx_hash text, p_escrow_address text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v campaigns;
  d escrow_drafts;
begin
  select * into v from campaigns where id = p_campaign for update;
  if not found then raise exception 'Unknown campaign'; end if;
  if v.advisor_id is distinct from p_advisor then raise exception 'Only the campaign''s advisor can co-sign it'; end if;
  if v.escrow_tx_hash is not null then raise exception 'This campaign is already on Cardano'; end if;
  select * into d from escrow_drafts where campaign_id = p_campaign;
  if not found then raise exception 'The club has not signed the escrow yet'; end if;
  if p_tx_hash !~ '^[0-9a-f]{64}$' then raise exception 'Bad transaction hash'; end if;
  if p_escrow_address !~ '^addr_test1[0-9a-z]{20,120}$' then raise exception 'Bad escrow address'; end if;

  update campaigns
    set escrow_tx_hash = p_tx_hash, escrow_token = d.token_name, escrow_address = p_escrow_address
    where id = p_campaign;
end $$;

-- Relayer only (service key): the campaign's Midnight vote contract is deployed.
create function record_vote_contract(p_campaign text, p_address text)
returns void language sql security definer set search_path = public as $$
  update campaigns set vote_contract = p_address where id = p_campaign;
$$;

revoke all on function save_escrow_draft, record_escrow, record_vote_contract from public;
grant execute on function save_escrow_draft, record_escrow to anon, authenticated;
grant execute on function record_vote_contract to service_role;
