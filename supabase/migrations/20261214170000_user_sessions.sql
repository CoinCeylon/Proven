-- Wallet sessions for every user (project review, finding 2).
-- The wallet-sign-in Edge Function checks the wallet's signature and opens a session; the browser then
-- sends its token in the x-user-token header. Every function that acts for a user now checks that the
-- user id it was given is the session's user. Test accounts (is_demo) are made-up people with no wallet,
-- kept for local demos; they still act without a session.
--
-- The checks wrap the existing functions: each one is renamed to <name>_unchecked (callable only by the
-- service role) and a wrapper with the same name and arguments checks the user, then calls it.

create table user_sessions (
  token_hash text primary key,
  profile_id text not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table user_sessions enable row level security; -- no policies: only the service role reads it

-- The signed-in user, from the session token in the request header (null when there is none).
create function session_user_id()
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_token text := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-user-token';
begin
  if v_token is null or v_token = '' then return null; end if;
  return (select profile_id from user_sessions
          where token_hash = encode(sha256(convert_to(v_token, 'utf8')), 'hex') and expires_at > now());
end $$;

-- Raises unless the request comes from p_user's own session (or p_user is a test account).
create function assert_user(p_user text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if p_user is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from profiles where id = p_user and is_demo) then return; end if;
  if session_user_id() is distinct from p_user then
    raise exception 'Your sign-in has expired. Sign in again with your wallet.';
  end if;
end $$;

-- Raises unless p_user (checked as above) is a treasurer of the campaign's club.
create function assert_officer_of_campaign(p_user text, p_campaign text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  perform 1 from profiles p join campaigns c on c.club_id = p.club_id
    where p.id = p_user and p.role = 'officer' and c.id = p_campaign;
  if not found then raise exception 'Only the club''s treasurer can do this'; end if;
end $$;

-- Ends this browser's session.
create function end_user_session()
returns void language sql security definer set search_path = public as $$
  delete from user_sessions
  where token_hash = encode(sha256(convert_to(
    coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-user-token', ''), 'utf8')), 'hex');
$$;

-- ---- Wrap the functions that take a user id -------------------------------------------------------

alter function back_campaign(text, text, bigint, text, text) rename to back_campaign_unchecked;
create function back_campaign(p_campaign text, p_user text, p_amount bigint, p_method text, p_tx_hash text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  perform back_campaign_unchecked(p_campaign, p_user, p_amount, p_method, p_tx_hash);
end $$;

alter function cast_vote(text, text, text, text, int, int, int, text) rename to cast_vote_unchecked;
create function cast_vote(p_campaign text, p_milestone text, p_user text, p_choice text,
  p_approve int, p_reject int, p_not_voted int, p_proof text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  perform cast_vote_unchecked(p_campaign, p_milestone, p_user, p_choice, p_approve, p_reject, p_not_voted, p_proof);
end $$;

alter function set_update_state(text, text, boolean, boolean) rename to set_update_state_unchecked;
create function set_update_state(p_update text, p_user text, p_read boolean, p_claimed boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  perform set_update_state_unchecked(p_update, p_user, p_read, p_claimed);
end $$;

alter function mark_all_updates_read(text) rename to mark_all_updates_read_unchecked;
create function mark_all_updates_read(p_user text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  perform mark_all_updates_read_unchecked(p_user);
end $$;

alter function set_wallet(text, text, text) rename to set_wallet_unchecked;
create function set_wallet(p_user text, p_provider text, p_address text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  perform set_wallet_unchecked(p_user, p_provider, p_address);
end $$;

alter function save_escrow_draft(text, text, text, text, bigint, text, text, text, timestamptz) rename to save_escrow_draft_unchecked;
create function save_escrow_draft(p_campaign text, p_user text, p_club_pkh text, p_advisor_pkh text,
  p_goal_lovelace bigint, p_token text, p_unsigned_tx text, p_club_witness text, p_valid_until timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  perform save_escrow_draft_unchecked(p_campaign, p_user, p_club_pkh, p_advisor_pkh, p_goal_lovelace, p_token,
    p_unsigned_tx, p_club_witness, p_valid_until);
end $$;

alter function request_advisor(text, text, text, text) rename to request_advisor_unchecked;
create function request_advisor(p_user text, p_name text, p_email text, p_affiliation text default '')
returns uuid language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  return request_advisor_unchecked(p_user, p_name, p_email, p_affiliation);
end $$;

alter function save_evidence(text, text, text, jsonb) rename to save_evidence_unchecked;
create function save_evidence(p_campaign text, p_milestone text, p_user text, p_files jsonb)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  return save_evidence_unchecked(p_campaign, p_milestone, p_user, p_files);
end $$;

alter function wallet_challenge(text) rename to wallet_challenge_unchecked;
create function wallet_challenge(p_user text)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  return wallet_challenge_unchecked(p_user);
end $$;

alter function submit_wallet_proof(text, text, text, text) rename to submit_wallet_proof_unchecked;
create function submit_wallet_proof(p_user text, p_address_hex text, p_signature text, p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  perform submit_wallet_proof_unchecked(p_user, p_address_hex, p_signature, p_key);
end $$;

alter function review_campaign(text, text, boolean, text) rename to review_campaign_unchecked;
create function review_campaign(p_campaign text, p_advisor text, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_advisor);
  perform review_campaign_unchecked(p_campaign, p_advisor, p_approve, p_note);
end $$;

alter function record_escrow(text, text, text, text) rename to record_escrow_unchecked;
create function record_escrow(p_campaign text, p_advisor text, p_tx_hash text, p_escrow_address text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_advisor);
  perform record_escrow_unchecked(p_campaign, p_advisor, p_tx_hash, p_escrow_address);
end $$;

alter function cosign_evidence(text, text, text, text, boolean) rename to cosign_evidence_unchecked;
create function cosign_evidence(p_campaign text, p_milestone text, p_advisor text, p_hash text, p_signed boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p_advisor);
  perform cosign_evidence_unchecked(p_campaign, p_milestone, p_advisor, p_hash, p_signed);
end $$;

-- Reads of one person's own data.
alter function my_votes(text) rename to my_votes_unchecked;
create function my_votes(p_user text)
returns table (campaign_id text, milestone_id text, proof_id text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_user(p_user);
  return query select * from my_votes_unchecked(p_user);
end $$;

alter function my_advisor_request(text) rename to my_advisor_request_unchecked;
create function my_advisor_request(p_profile text)
returns table (id uuid, profile_id text, name text, affiliation text, state text, note text,
  created_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_user(p_profile);
  return query select * from my_advisor_request_unchecked(p_profile);
end $$;

-- These two never said who was acting; they now take the user and check they are the club's treasurer.
alter function create_campaign(jsonb) rename to create_campaign_unchecked;
create function create_campaign(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_user(p ->> 'userId');
  perform 1 from profiles where id = p ->> 'userId' and role = 'officer' and club_id = p ->> 'clubId';
  if not found then raise exception 'Only a treasurer of this club can create its campaigns'; end if;
  perform create_campaign_unchecked(p);
end $$;

alter function submit_milestone_proof(text, text, jsonb, text, boolean, int) rename to submit_milestone_proof_unchecked;
create function submit_milestone_proof(p_campaign text, p_milestone text, p_files jsonb, p_fingerprint text,
  p_advisor_signed boolean, p_voting_days int, p_user text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_officer_of_campaign(p_user, p_campaign);
  perform submit_milestone_proof_unchecked(p_campaign, p_milestone, p_files, p_fingerprint, p_advisor_signed, p_voting_days);
end $$;

-- New profiles are made by wallet-sign-in after it checks the signature.
revoke execute on function upsert_profile from anon, authenticated;

revoke all on function back_campaign_unchecked, cast_vote_unchecked, set_update_state_unchecked,
  mark_all_updates_read_unchecked, set_wallet_unchecked, save_escrow_draft_unchecked, request_advisor_unchecked,
  save_evidence_unchecked, wallet_challenge_unchecked, submit_wallet_proof_unchecked, review_campaign_unchecked,
  record_escrow_unchecked, cosign_evidence_unchecked, my_votes_unchecked, my_advisor_request_unchecked,
  create_campaign_unchecked, submit_milestone_proof_unchecked
  from public, anon, authenticated;
revoke all on function session_user_id, assert_user, assert_officer_of_campaign, end_user_session from public;

grant execute on function back_campaign, cast_vote, set_update_state, mark_all_updates_read, set_wallet,
  save_escrow_draft, request_advisor, save_evidence, wallet_challenge, submit_wallet_proof, review_campaign,
  record_escrow, cosign_evidence, my_votes, my_advisor_request, create_campaign, submit_milestone_proof,
  end_user_session
  to anon, authenticated;
