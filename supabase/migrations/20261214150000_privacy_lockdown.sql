-- Privacy and account fixes from the project review (14 Dec).
-- The app has no per-user database session yet, so the public (anon) key must not be able to read
-- private data or take over a profile. Admin-only data now goes through functions that check
-- current_admin(). The relayer uses the service key and is not affected.

-- 1. Votes: the choice stays in the voter's browser; the database only records that they voted.
drop policy "read" on votes;
alter table votes alter column choice drop not null;
update votes set choice = null;

create or replace function cast_vote(
  p_campaign text, p_milestone text, p_user text, p_choice text,
  p_approve int, p_reject int, p_not_voted int, p_proof text
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_first boolean;
begin
  if p_choice not in ('approve', 'reject') then raise exception 'Choice must be approve or reject'; end if;
  if least(p_approve, p_reject, p_not_voted) < 0 or p_approve + p_reject + p_not_voted > 101 then
    raise exception 'Bad tally';
  end if;
  perform 1 from milestones where campaign_id = p_campaign and id = p_milestone and status = 'voting';
  if not found then raise exception 'Voting is not open for this milestone'; end if;

  v_first := not exists (
    select 1 from votes where campaign_id = p_campaign and milestone_id = p_milestone and user_id = p_user
  );
  -- No choice is stored: the secret ballot is on Midnight.
  insert into votes (campaign_id, milestone_id, user_id, choice, proof_id)
  values (p_campaign, p_milestone, p_user, null, left(p_proof, 128))
  on conflict (campaign_id, milestone_id, user_id)
    do update set proof_id = excluded.proof_id, created_at = now();

  update milestones
    set approve_percent = p_approve, reject_percent = p_reject, not_voted_percent = p_not_voted
    where campaign_id = p_campaign and id = p_milestone;
  if v_first then
    update profiles set nullifiers_used = nullifiers_used + 1 where id = p_user;
  end if;
end $$;

-- Which milestones this person has voted on (never how).
create function my_votes(p_user text)
returns table (campaign_id text, milestone_id text, proof_id text)
language sql stable security definer set search_path = public as $$
  select v.campaign_id, v.milestone_id, v.proof_id from votes v where v.user_id = p_user;
$$;

-- 2. A wallet, once set, is never replaced: replacing it would hand the profile to another wallet.
create or replace function set_wallet(p_user text, p_provider text, p_address text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v profiles;
begin
  select * into v from profiles where id = p_user;
  if not found then raise exception 'Unknown profile'; end if;
  if v.role = 'admin' then raise exception 'An admin wallet is changed with the add-admin script'; end if;
  if coalesce(v.wallet_address, '') <> '' and v.wallet_address <> p_address then
    raise exception 'This account already has a wallet. Sign in with that wallet instead.';
  end if;
  update profiles set wallet_provider = p_provider, wallet_address = left(p_address, 120) where id = p_user;
end $$;

-- 3. Emails are not public. Every other profile column stays readable.
revoke select on profiles from anon, authenticated;
grant select (id, name, initials, role, affiliation, club_id, wallet_provider, wallet_address, balance_ada,
  midnight_commitment_ready, nullifiers_used, is_demo, sort, created_at) on profiles to anon, authenticated;

-- The admin console's people list, with emails.
create function admin_people()
returns table (id text, name text, email text, role text, club_id text, is_demo boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform current_admin();
  return query select p.id, p.name, p.email, p.role, p.club_id, p.is_demo from profiles p order by p.sort, p.created_at;
end $$;

-- 4. Advisor requests (names, emails) are for admins; a person sees only the state of their own.
drop policy "read" on advisor_requests;

create function admin_advisor_requests()
returns setof advisor_requests
language plpgsql stable security definer set search_path = public as $$
begin
  perform current_admin();
  return query select * from advisor_requests order by created_at desc limit 100;
end $$;

create function my_advisor_request(p_profile text)
returns table (id uuid, profile_id text, name text, affiliation text, state text, note text,
  created_at timestamptz, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.profile_id, r.name, r.affiliation, r.state, r.note, r.created_at, r.decided_at
  from advisor_requests r where r.profile_id = p_profile order by r.created_at desc limit 1;
$$;

revoke all on function my_votes, admin_people, admin_advisor_requests, my_advisor_request from public;
grant execute on function my_votes, admin_people, admin_advisor_requests, my_advisor_request to anon, authenticated;
