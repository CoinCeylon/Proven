-- Admin console: an admin role with a real sign-in, wallet proofs for advisors and admins, a mirror
-- of the on-chain advisor registry, a queue of jobs for the relayer, and a log of admin actions.
--
-- Who is an advisor for Cardano is decided on chain: the advisor registry (contracts/cardano,
-- validators/registry.ak) changes only with admin wallet signatures, and the escrow refuses to
-- create a campaign whose advisor is not in it. These tables only show that state and carry the
-- signing flow; changing them cannot add an advisor.
--
-- Admins sign in with Supabase Auth (email and password). Admin functions find the admin from the
-- signed-in user's token, never from an id the app sends. Accounts are made with
-- supabase/add-admin.mjs (hosted) or `node supabase/local/dev.mjs admin` (local).
-- Turn off public sign-ups in the Auth settings: a stranger's account is not an admin anyway, but
-- there is no reason to let them make one.
--
-- Admins never move money, approve campaigns or see votes. Every admin action is logged.

-- Roles

alter table profiles drop constraint profiles_role_check;
alter table profiles add constraint profiles_role_check
  check (role in ('backer', 'officer', 'advisor', 'auditor', 'admin'));
alter table profiles add column auth_user_id text unique;

-- The admin behind this request, from the token's `sub`. Works with hosted Supabase and with the
-- local PostgREST, which both put the token's claims in request.jwt.claims.
create function current_admin()
returns profiles language plpgsql stable security definer set search_path = public as $$
declare
  v_sub text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub';
  v profiles;
begin
  if v_sub is null then raise exception 'Sign in as an administrator first'; end if;
  select * into v from profiles where auth_user_id = v_sub and role = 'admin';
  if not found then raise exception 'Administrators only'; end if;
  return v;
end $$;

create table admin_actions (
  id bigint generated always as identity primary key,
  admin_id text not null references profiles (id),
  action text not null,
  target text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create function log_admin_action(p_admin text, p_action text, p_target text, p_detail jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into admin_actions (admin_id, action, target, detail) values (p_admin, p_action, p_target, p_detail);
$$;

-- Email sign-in used to accept any role from the app. New profiles are now backers; an admin gives
-- other roles.
create or replace function upsert_profile(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id text;
begin
  select id into v_id from profiles where email = lower(trim(p ->> 'email'));
  if found then return v_id; end if;
  if (p ->> 'id') !~ '^user-[a-z0-9-]{1,40}$' then raise exception 'Bad user id'; end if;
  if (p ->> 'email') !~ '^[^@\s]+@[^@\s]+$' then raise exception 'Bad email'; end if;
  insert into profiles (id, name, initials, email, role, affiliation, club_id, wallet_provider, wallet_address, balance_ada)
  values (p ->> 'id', left(p ->> 'name', 80), left(p ->> 'initials', 3), lower(trim(p ->> 'email')), 'backer',
          left(p ->> 'affiliation', 120), null, p ->> 'walletProvider', left(p ->> 'walletAddress', 120),
          coalesce((p ->> 'balanceAda')::numeric, 0));
  return p ->> 'id';
end $$;

-- Wallet proofs
--
-- An advisor or admin signs a one-time challenge with their wallet (CIP-30 signData). The relayer
-- checks the signature and, if it is good, the key becomes the profile's proven key. Only a proven
-- key can be proposed for the registry. A new attempt keeps the old proven key until it is checked.

create table wallet_proofs (
  profile_id text primary key references profiles (id) on delete cascade,
  challenge text not null,
  address_hex text,
  key_hash text,
  signature text,
  cose_key text,
  check_state text not null default 'waiting' check (check_state in ('waiting', 'unchecked', 'valid', 'invalid')),
  note text,
  requested_at timestamptz not null default now(),
  submitted_at timestamptz,
  checked_at timestamptz,
  proven_key_hash text unique check (proven_key_hash ~ '^[0-9a-f]{56}$'),
  proven_address_hex text,
  proven_at timestamptz
);

-- Advisors use the demo sign-in, so their calls carry no token. Admin proofs need the admin's own
-- session, so nobody else can reset them.
create function wallet_proof_owner(p_user text)
returns profiles language plpgsql security definer set search_path = public as $$
declare
  v profiles;
  v_admin profiles;
begin
  select * into v from profiles where id = p_user;
  if not found then raise exception 'Unknown profile'; end if;
  if v.role not in ('advisor', 'admin') then raise exception 'Only advisors and admins link a wallet'; end if;
  if v.role = 'admin' then
    v_admin := current_admin();
    if v_admin.id <> v.id then raise exception 'Admins link their own wallet'; end if;
  end if;
  return v;
end $$;

create function wallet_challenge(p_user text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v profiles := wallet_proof_owner(p_user);
  v_challenge text := 'Proven wallet check. Profile: ' || v.id || '. Nonce: ' || left(replace(gen_random_uuid()::text, '-', ''), 16);
begin
  insert into wallet_proofs (profile_id, challenge) values (v.id, v_challenge)
  on conflict (profile_id) do update
    set challenge = excluded.challenge, address_hex = null, key_hash = null, signature = null, cose_key = null,
        check_state = 'waiting', note = null, requested_at = now(), submitted_at = null, checked_at = null;
  return v_challenge;
end $$;

-- p_address_hex is the CIP-30 address (hex) that signed. Only Preprod key addresses are accepted:
-- header byte type 0, 2, 4 or 6 (key payment part) and network 0 (testnet).
create function submit_wallet_proof(p_user text, p_address_hex text, p_signature text, p_key text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v profiles := wallet_proof_owner(p_user);
  v_address text := lower(p_address_hex);
  v_header int;
begin
  if v_address !~ '^[0-9a-f]{58}([0-9a-f]{56})?$' then raise exception 'Not a Cardano base or enterprise address'; end if;
  v_header := ('x' || left(v_address, 2))::bit(8)::int;
  if v_header % 16 <> 0 then raise exception 'Use a Preprod (testnet) wallet'; end if;
  if v_header / 16 not in (0, 2, 4, 6) then raise exception 'The address must belong to a key, not a script'; end if;
  if p_signature !~ '^[0-9a-f]+$' or length(p_signature) > 4000 or p_key !~ '^[0-9a-f]+$' or length(p_key) > 1000 then
    raise exception 'Bad signature';
  end if;

  update wallet_proofs
    set address_hex = v_address, key_hash = substr(v_address, 3, 56), signature = p_signature, cose_key = p_key,
        check_state = 'unchecked', submitted_at = now()
    where profile_id = v.id and check_state = 'waiting' and requested_at > now() - interval '30 minutes';
  if not found then raise exception 'Ask for a new challenge first'; end if;
end $$;

-- Advisor registry mirror (one row), written by the relayer from the chain.

create table registry_state (
  id boolean primary key default true check (id),
  utxo_ref text not null,
  admins text[] not null,
  threshold int not null,
  relayer text not null,
  advisors text[] not null,
  synced_at timestamptz not null default now()
);

-- Registry changes: an admin proposes, the relayer builds the transaction, the named admins sign it
-- in their wallets, the relayer adds its own signature and sends it, and the mirror confirms it.

create table registry_changes (
  id text primary key default gen_random_uuid()::text,
  kind text not null check (kind in ('add', 'remove')),
  profile_id text references profiles (id) on delete set null,
  key_hash text not null check (key_hash ~ '^[0-9a-f]{56}$'),
  -- Admin key hashes that must sign, `threshold` of them.
  signers text[] not null,
  state text not null default 'queued'
    check (state in ('queued', 'signing', 'submitted', 'done', 'failed', 'cancelled')),
  unsigned_tx text,
  valid_until timestamptz,
  -- Signer key hash -> CIP-30 witness set (hex).
  witnesses jsonb not null default '{}',
  tx_hash text,
  error text,
  requested_by text not null references profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index registry_changes_one_open_per_key on registry_changes (key_hash)
  where state in ('queued', 'signing', 'submitted');

create function admin_propose_registry_change(p_kind text, p_profile text, p_key_hash text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
  v_registry registry_state;
  v_admin_key text;
  v_key text;
  v_signers text[];
  v_id text;
begin
  select * into v_registry from registry_state;
  if not found then raise exception 'The advisor registry has not been read from Cardano yet'; end if;
  select proven_key_hash into v_admin_key from wallet_proofs where profile_id = v_admin.id;
  if v_admin_key is null or not v_admin_key = any (v_registry.admins) then
    raise exception 'Link a wallet that is a registry admin first';
  end if;

  if p_kind = 'add' then
    if not exists (select 1 from profiles where id = p_profile and role = 'advisor') then
      raise exception 'Only a profile with the advisor role can be added';
    end if;
    select proven_key_hash into v_key from wallet_proofs where profile_id = p_profile;
    if v_key is null then raise exception 'This advisor has not linked a wallet yet'; end if;
    if v_key = any (v_registry.advisors) then raise exception 'This advisor is already in the registry'; end if;
  elsif p_kind = 'remove' then
    v_key := coalesce(p_key_hash, (select proven_key_hash from wallet_proofs where profile_id = p_profile));
    if v_key is null or not v_key = any (v_registry.advisors) then
      raise exception 'This key is not in the registry';
    end if;
  else
    raise exception 'Unknown change';
  end if;
  if exists (select 1 from registry_changes where key_hash = v_key and state in ('queued', 'signing', 'submitted')) then
    raise exception 'A change for this key is already in progress';
  end if;

  -- This admin first, then other admins with linked wallets, until the threshold is met.
  select array_agg(k) into v_signers from (
    select k from (
      select v_admin_key as k, 0 as o
      union all
      select w.proven_key_hash, 1 from wallet_proofs w join profiles p on p.id = w.profile_id
        where p.role = 'admin' and w.proven_key_hash <> v_admin_key and w.proven_key_hash = any (v_registry.admins)
    ) all_keys order by o, k limit v_registry.threshold
  ) chosen;
  if coalesce(array_length(v_signers, 1), 0) < v_registry.threshold then
    raise exception 'A change needs % admins with linked wallets', v_registry.threshold;
  end if;

  insert into registry_changes (kind, profile_id, key_hash, signers, requested_by)
  values (p_kind, p_profile, v_key, v_signers, v_admin.id)
  returning id into v_id;
  perform log_admin_action(v_admin.id, 'registry_' || p_kind, p_profile,
                           jsonb_build_object('key_hash', v_key, 'change', v_id));
  return v_id;
end $$;

create function admin_sign_registry_change(p_id text, p_witness text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
  v_key text;
  c registry_changes;
begin
  select proven_key_hash into v_key from wallet_proofs where profile_id = v_admin.id;
  select * into c from registry_changes where id = p_id for update;
  if not found then raise exception 'Unknown change'; end if;
  if c.state <> 'signing' then raise exception 'This change is not waiting for signatures'; end if;
  if c.valid_until < now() then raise exception 'This change expired. Propose it again.'; end if;
  if v_key is null or not v_key = any (c.signers) then raise exception 'Your wallet is not a signer of this change'; end if;
  if p_witness !~ '^[0-9a-f]+$' or length(p_witness) > 4000 then raise exception 'Bad witness'; end if;

  update registry_changes
    set witnesses = witnesses || jsonb_build_object(v_key, p_witness), updated_at = now()
    where id = p_id;
  perform log_admin_action(v_admin.id, 'registry_sign', c.profile_id, jsonb_build_object('change', p_id));
end $$;

create function admin_cancel_registry_change(p_id text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
begin
  update registry_changes set state = 'cancelled', updated_at = now()
    where id = p_id and state in ('queued', 'signing');
  if not found then raise exception 'Only a change that was not sent can be cancelled'; end if;
  perform log_admin_action(v_admin.id, 'registry_cancel', null, jsonb_build_object('change', p_id));
end $$;

-- Relayer jobs that an admin asks for.

create table ops_requests (
  id text primary key default gen_random_uuid()::text,
  kind text not null check (kind in ('recheck_settlement', 'refund_missed_deadline', 'open_vote', 'close_vote')),
  campaign_id text not null references campaigns (id) on delete cascade,
  milestone_id text,
  state text not null default 'queued' check (state in ('queued', 'running', 'done', 'failed')),
  result jsonb,
  requested_by text not null references profiles (id),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create unique index ops_requests_one_open on ops_requests (kind, campaign_id, coalesce(milestone_id, ''))
  where state in ('queued', 'running');

create function admin_request(p_kind text, p_campaign text, p_milestone text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
  v_id text;
begin
  if p_kind <> 'refund_missed_deadline'
     and not exists (select 1 from milestones where campaign_id = p_campaign and id = p_milestone) then
    raise exception 'Unknown milestone';
  end if;
  if exists (select 1 from ops_requests where kind = p_kind and campaign_id = p_campaign
             and coalesce(milestone_id, '') = coalesce(p_milestone, '') and state in ('queued', 'running')) then
    raise exception 'The same request is already waiting for the relayer';
  end if;
  insert into ops_requests (kind, campaign_id, milestone_id, requested_by)
  values (p_kind, p_campaign, p_milestone, v_admin.id)
  returning id into v_id;
  perform log_admin_action(v_admin.id, p_kind, p_campaign || coalesce('/' || p_milestone, ''), null);
  return v_id;
end $$;

-- A settlement left pending: the relayer stopped between claiming the milestone and recording the
-- Cardano tx. An admin asks the relayer to re-check the escrow first, then either records the tx
-- (the escrow moved on) or reopens the milestone so the relayer settles it again (it did not). On
-- Cardano both attempts spend the same escrow UTxO, so at most one of them can go through.

create function recent_recheck(p_campaign text, p_milestone text)
returns jsonb language sql stable security definer set search_path = public as $$
  select result from ops_requests
    where kind = 'recheck_settlement' and campaign_id = p_campaign and milestone_id = p_milestone
      and state = 'done' and finished_at > now() - interval '30 minutes'
    order by finished_at desc limit 1;
$$;

create function admin_finish_settlement(p_campaign text, p_milestone text, p_cardano_tx text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
begin
  if coalesce((recent_recheck(p_campaign, p_milestone) ->> 'settled')::boolean, false) is not true then
    raise exception 'Re-check the escrow first: it must show the milestone as settled';
  end if;
  if p_cardano_tx !~ '^[0-9a-f]{64}$' then raise exception 'Cardano transaction hash must be 64 hex characters'; end if;
  perform finish_settlement(p_campaign, p_milestone, p_cardano_tx);
  perform log_admin_action(v_admin.id, 'finish_settlement', p_campaign || '/' || p_milestone,
                           jsonb_build_object('cardano_tx', p_cardano_tx));
end $$;

create function admin_reopen_settlement(p_campaign text, p_milestone text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
begin
  if coalesce((recent_recheck(p_campaign, p_milestone) ->> 'settled')::boolean, true) is not false then
    raise exception 'Re-check the escrow first: it must show the milestone as not settled';
  end if;
  update milestones
    set settlement_state = null, settlement_passed = null, midnight_tx_id = null, settlement_started_at = null
    where campaign_id = p_campaign and id = p_milestone and settlement_state = 'pending';
  if not found then raise exception 'No pending settlement for %/%', p_campaign, p_milestone; end if;
  perform log_admin_action(v_admin.id, 'reopen_settlement', p_campaign || '/' || p_milestone, null);
end $$;

-- People and clubs

create function admin_set_role(p_profile text, p_role text, p_club text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
  v profiles;
begin
  select * into v from profiles where id = p_profile for update;
  if not found then raise exception 'Unknown profile'; end if;
  if v.role = 'admin' or p_role = 'admin' then raise exception 'Admin accounts are managed with the add-admin script'; end if;
  if p_role not in ('backer', 'officer', 'advisor', 'auditor') then raise exception 'Unknown role'; end if;
  if p_role = 'officer' and p_club is null then raise exception 'An officer needs a club'; end if;
  if p_club is not null and not exists (select 1 from clubs where id = p_club) then raise exception 'Unknown club'; end if;

  update profiles
    set role = p_role, club_id = case when p_role in ('officer', 'advisor') then p_club end
    where id = p_profile;
  perform log_admin_action(v_admin.id, 'set_role', p_profile,
                           jsonb_build_object('from', v.role, 'to', p_role, 'club', p_club));
end $$;

-- Adds a person to the account picker (demo sign-in).
create function admin_add_person(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
  v_name text := trim(p ->> 'name');
  v_email text := lower(trim(p ->> 'email'));
  v_role text := p ->> 'role';
  v_club text := nullif(p ->> 'clubId', '');
  v_id text;
begin
  if length(coalesce(v_name, '')) not between 2 and 80 then raise exception 'Give a name'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+$' then raise exception 'Bad email'; end if;
  if exists (select 1 from profiles where email = v_email) then raise exception 'This email already has a profile'; end if;
  if v_role not in ('backer', 'officer', 'advisor', 'auditor') then raise exception 'Unknown role'; end if;
  if v_role = 'officer' and v_club is null then raise exception 'An officer needs a club'; end if;
  if v_club is not null and not exists (select 1 from clubs where id = v_club) then raise exception 'Unknown club'; end if;

  v_id := 'user-' || left(trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g')), 30)
          || '-' || left(replace(gen_random_uuid()::text, '-', ''), 6);
  insert into profiles (id, name, initials, email, role, affiliation, club_id, wallet_provider, wallet_address,
                        is_demo, sort)
  values (v_id, v_name,
          upper(left(regexp_replace(initcap(v_name), '[^A-Z]', '', 'g'), 2)),
          v_email, v_role, left(coalesce(p ->> 'affiliation', ''), 120),
          case when v_role in ('officer', 'advisor') then v_club end,
          'Lace', left(coalesce(p ->> 'walletAddress', ''), 120),
          true, (select coalesce(max(sort), 0) + 1 from profiles));
  perform log_admin_action(v_admin.id, 'add_person', v_id, jsonb_build_object('role', v_role, 'club', v_club));
  return v_id;
end $$;

create function admin_add_club(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
  v_name text := trim(p ->> 'name');
  v_id text := lower(trim(p ->> 'id'));
begin
  if v_id !~ '^[a-z0-9-]{2,40}$' then raise exception 'Club id must be 2 to 40 lower-case letters, digits or dashes'; end if;
  if length(coalesce(v_name, '')) not between 2 and 80 then raise exception 'Give the club a name'; end if;
  if exists (select 1 from clubs where id = v_id) then raise exception 'A club with this id exists'; end if;
  insert into clubs (id, initials, name, faculty_line, committee_term, total_raised_label, committee_line, policy_id)
  values (v_id, upper(left(coalesce(nullif(p ->> 'initials', ''), regexp_replace(initcap(v_name), '[^A-Z]', '', 'g')), 3)),
          v_name, left(coalesce(p ->> 'facultyLine', ''), 120), left(coalesce(p ->> 'committeeTerm', ''), 60),
          'Rs 0', 'This record follows the club across committee terms.', '');
  perform log_admin_action(v_admin.id, 'add_club', v_id, null);
  return v_id;
end $$;

-- So the console can check that the session belongs to an admin.
create function admin_whoami()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v profiles := current_admin();
begin
  return jsonb_build_object('id', v.id, 'name', v.name);
end $$;

-- Relayer heartbeat (one row).

create table relayer_status (
  id boolean primary key default true check (id),
  seen_at timestamptz not null,
  chain text not null,
  address text,
  lovelace bigint,
  collateral boolean,
  vote_service_ok boolean,
  -- [{ campaignId, milestoneNumber, lovelace, backerCount }]
  due_for_refund jsonb not null default '[]',
  last_error text
);

-- Timestamps the console needs to spot a vote left open or a settlement left pending. Set by
-- triggers, so the functions that change milestones stay as they are.

alter table milestones
  add column voting_opened_at timestamptz,
  add column settlement_started_at timestamptz;

create function stamp_milestone_times()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'voting' then new.voting_opened_at := now(); end if;
    if new.settlement_state = 'pending' then new.settlement_started_at := now(); end if;
  else
    if new.status = 'voting' and old.status is distinct from 'voting' then new.voting_opened_at := now(); end if;
    if new.settlement_state = 'pending' and old.settlement_state is distinct from 'pending' then
      new.settlement_started_at := now();
    end if;
  end if;
  return new;
end $$;

create trigger milestones_stamp_times
  before insert or update on milestones
  for each row execute function stamp_milestone_times();

-- Approving a campaign: once the registry mirror exists, the advisor's linked wallet must be in it,
-- or the escrow would refuse to create the campaign. Otherwise the same as before.
create or replace function review_campaign(p_campaign text, p_advisor text, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v campaigns;
  v_registry registry_state;
begin
  select * into v from campaigns where id = p_campaign for update;
  if not found then raise exception 'Unknown campaign'; end if;
  if v.advisor_id is distinct from p_advisor then raise exception 'Only the campaign''s advisor can review it'; end if;
  if v.approval <> 'pending' then raise exception 'This campaign was already reviewed'; end if;
  if not p_approve and length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'Give a reason for rejecting';
  end if;
  select * into v_registry from registry_state;
  if p_approve and found and not exists (
    select 1 from wallet_proofs where profile_id = p_advisor and proven_key_hash = any (v_registry.advisors)
  ) then
    raise exception 'Your wallet is not in the advisor registry yet. Ask a Proven admin to add it.';
  end if;

  update campaigns
    set approval = case when p_approve then 'live' else 'rejected' end,
        review_note = nullif(left(trim(coalesce(p_note, '')), 500), '')
    where id = p_campaign;

  if p_approve then
    insert into updates (kind, title, subtitle, href)
    values ('New', 'New ' || v.club_name || ' project',
            v.title || ' · Rs ' || to_char(v.goal_lkr, 'FM999,999,999'), '/campaigns/' || p_campaign);
  end if;
end $$;

-- Relayer functions (service key only)

create function record_relayer_status(p jsonb)
returns void language sql security definer set search_path = public as $$
  insert into relayer_status (id, seen_at, chain, address, lovelace, collateral, vote_service_ok, due_for_refund, last_error)
  values (true, now(), p ->> 'chain', p ->> 'address', (p ->> 'lovelace')::bigint, (p ->> 'collateral')::boolean,
          (p ->> 'voteServiceOk')::boolean, coalesce(p -> 'dueForRefund', '[]'), p ->> 'lastError')
  on conflict (id) do update
    set seen_at = excluded.seen_at, chain = excluded.chain, address = excluded.address, lovelace = excluded.lovelace,
        collateral = excluded.collateral, vote_service_ok = excluded.vote_service_ok,
        due_for_refund = excluded.due_for_refund, last_error = excluded.last_error;
$$;

create function record_wallet_check(p_profile text, p_challenge text, p_valid boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  w wallet_proofs;
begin
  select * into w from wallet_proofs
    where profile_id = p_profile and challenge = p_challenge and check_state = 'unchecked' for update;
  if not found then return; end if;
  if p_valid and exists (select 1 from wallet_proofs where proven_key_hash = w.key_hash and profile_id <> p_profile) then
    p_valid := false;
    p_note := 'This wallet is already linked to another profile.';
  end if;
  update wallet_proofs
    set check_state = case when p_valid then 'valid' else 'invalid' end,
        note = left(p_note, 300),
        checked_at = now(),
        proven_key_hash = case when p_valid then w.key_hash else proven_key_hash end,
        proven_address_hex = case when p_valid then w.address_hex else proven_address_hex end,
        proven_at = case when p_valid then now() else proven_at end
    where profile_id = p_profile;
end $$;

-- Also closes changes the chain now shows.
create function record_registry_state(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_advisors text[] := array(select jsonb_array_elements_text(p -> 'advisors'));
begin
  insert into registry_state (id, utxo_ref, admins, threshold, relayer, advisors, synced_at)
  values (true, p ->> 'ref', array(select jsonb_array_elements_text(p -> 'admins')), (p ->> 'threshold')::int,
          p ->> 'relayer', v_advisors, now())
  on conflict (id) do update
    set utxo_ref = excluded.utxo_ref, admins = excluded.admins, threshold = excluded.threshold,
        relayer = excluded.relayer, advisors = excluded.advisors, synced_at = excluded.synced_at;

  update registry_changes set state = 'done', updated_at = now()
    where state = 'submitted'
      and ((kind = 'add' and key_hash = any (v_advisors)) or (kind = 'remove' and not key_hash = any (v_advisors)));
end $$;

create function set_registry_change_tx(p_id text, p_unsigned_tx text, p_valid_until timestamptz)
returns void language sql security definer set search_path = public as $$
  update registry_changes set state = 'signing', unsigned_tx = p_unsigned_tx, valid_until = p_valid_until, updated_at = now()
    where id = p_id and state = 'queued';
$$;

-- p_state: submitted (with the tx hash), done or failed (with the reason).
create function finish_registry_change(p_id text, p_state text, p_tx_hash text, p_error text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_state not in ('submitted', 'done', 'failed') then raise exception 'Bad state'; end if;
  update registry_changes
    set state = p_state, tx_hash = coalesce(p_tx_hash, tx_hash), error = left(p_error, 500), updated_at = now()
    where id = p_id and state in ('queued', 'signing', 'submitted');
end $$;

create function claim_ops_request()
returns setof ops_requests language sql security definer set search_path = public as $$
  update ops_requests set state = 'running'
    where id = (select id from ops_requests where state = 'queued' order by created_at limit 1 for update skip locked)
    returning *;
$$;

create function finish_ops_request(p_id text, p_ok boolean, p_result jsonb)
returns void language sql security definer set search_path = public as $$
  update ops_requests set state = case when p_ok then 'done' else 'failed' end, result = p_result, finished_at = now()
    where id = p_id and state = 'running';
$$;

-- A refund after a missed milestone deadline, sent by the relayer.
create function record_deadline_refund(p_campaign text, p_number int, p_cardano_tx text)
returns void language plpgsql security definer set search_path = public as $$
declare
  m milestones;
begin
  update milestones
    set status = 'failed', settlement_state = 'done', settlement_passed = false,
        cardano_tx_hash = left(p_cardano_tx, 128), settled_at = now(), closes_in_label = 'Deadline missed'
    where campaign_id = p_campaign and number = p_number and settlement_state is distinct from 'done'
    returning * into m;
  if not found then return; end if;
  update campaigns set status_banner = 'Milestone ' || m.number || ' missed its deadline · refunds sent'
    where id = p_campaign;
  insert into updates (kind, title, subtitle, href)
  values ('Refund', 'Milestone ' || m.number || ' missed its deadline',
          m.title || ' · backers were refunded', '/campaigns/' || p_campaign);
end $$;

-- Access

alter table wallet_proofs enable row level security;
alter table registry_state enable row level security;
alter table registry_changes enable row level security;
alter table ops_requests enable row level security;
alter table relayer_status enable row level security;
alter table admin_actions enable row level security;
create policy "read" on wallet_proofs for select using (true);
create policy "read" on registry_state for select using (true);
create policy "read" on registry_changes for select using (true);
create policy "read" on ops_requests for select using (true);
create policy "read" on relayer_status for select using (true);
create policy "read" on admin_actions for select using (true);

alter publication supabase_realtime add table wallet_proofs, registry_state, registry_changes, ops_requests,
  relayer_status, admin_actions;

revoke all on function current_admin, log_admin_action, wallet_proof_owner, recent_recheck, stamp_milestone_times,
  wallet_challenge, submit_wallet_proof, admin_propose_registry_change, admin_sign_registry_change,
  admin_cancel_registry_change, admin_request, admin_finish_settlement, admin_reopen_settlement, admin_set_role,
  admin_add_person, admin_add_club, admin_whoami, record_relayer_status, record_wallet_check,
  record_registry_state, set_registry_change_tx, finish_registry_change, claim_ops_request, finish_ops_request,
  record_deadline_refund
  from public, anon, authenticated;

grant execute on function wallet_challenge, submit_wallet_proof to anon, authenticated;
grant execute on function admin_propose_registry_change, admin_sign_registry_change, admin_cancel_registry_change,
  admin_request, admin_finish_settlement, admin_reopen_settlement, admin_set_role, admin_add_person, admin_add_club,
  admin_whoami
  to authenticated;
grant execute on function record_relayer_status, record_wallet_check, record_registry_state, set_registry_change_tx,
  finish_registry_change, claim_ops_request, finish_ops_request, record_deadline_refund
  to service_role;
