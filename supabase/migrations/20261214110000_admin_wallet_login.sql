-- Admins sign in with their wallet, not an email and password.
--
-- The admin's browser makes a random secret and signs "Proven admin sign-in. Profile: <id>. Session:
-- <sha256 of the secret>" with the wallet (CIP-30 signData). The relayer checks the signature and that
-- it comes from the wallet saved on the admin profile, then opens a session for that hash for 8 hours.
-- Later calls send the secret in the x-admin-token header, and current_admin() looks the hash up.
-- The secret never reaches the database or the relayer; only its hash does.
--
-- Run after 20261214100000_admin_console.sql.

create table admin_logins (
  id uuid primary key default gen_random_uuid(),
  profile_id text not null references profiles (id) on delete cascade,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  address_hex text not null,
  signature text not null,
  cose_key text not null,
  state text not null default 'unchecked' check (state in ('unchecked', 'valid', 'invalid')),
  note text,
  created_at timestamptz not null default now(),
  checked_at timestamptz
);
create index admin_logins_state on admin_logins (state, created_at);

create table admin_sessions (
  token_hash text primary key,
  profile_id text not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- No policies: the tables are only reached through the functions below and the relayer's key.
alter table admin_logins enable row level security;
alter table admin_sessions enable row level security;

-- The admin behind this request, from the x-admin-token header.
create or replace function current_admin()
returns profiles language plpgsql stable security definer set search_path = public as $$
declare
  v_token text := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-admin-token';
  v profiles;
begin
  if v_token is null or v_token = '' then raise exception 'Sign in as an administrator first'; end if;
  select p.* into v
    from admin_sessions s join profiles p on p.id = s.profile_id
    where s.token_hash = encode(sha256(convert_to(v_token, 'utf8')), 'hex')
      and s.expires_at > now() and p.role = 'admin';
  if not found then raise exception 'Administrators only'; end if;
  return v;
end $$;

-- Step 1: the browser sends the signed sign-in message.
create function request_admin_login(p_profile text, p_token_hash text, p_address_hex text, p_signature text, p_key text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v profiles;
  v_address text := lower(p_address_hex);
  v_header int;
begin
  select * into v from profiles where id = p_profile and role = 'admin';
  if not found or v.wallet_address = '' then raise exception 'This wallet is not linked to an admin profile'; end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Bad session'; end if;
  if v_address !~ '^[0-9a-f]{58}([0-9a-f]{56})?$' then raise exception 'Not a Cardano base or enterprise address'; end if;
  v_header := ('x' || left(v_address, 2))::bit(8)::int;
  if v_header % 16 <> 0 then raise exception 'Use a Preprod (testnet) wallet'; end if;
  if p_signature !~ '^[0-9a-f]+$' or length(p_signature) > 4000 or p_key !~ '^[0-9a-f]+$' or length(p_key) > 1000 then
    raise exception 'Bad signature';
  end if;
  if (select count(*) from admin_logins where profile_id = p_profile and state = 'unchecked') >= 5 then
    raise exception 'Too many sign-in attempts waiting. Try again in a minute.';
  end if;
  delete from admin_logins where created_at < now() - interval '1 day';
  insert into admin_logins (profile_id, token_hash, address_hex, signature, cose_key)
  values (p_profile, p_token_hash, v_address, p_signature, p_key);
end $$;

-- Step 2: the browser waits for the relayer. Only the hash is needed to ask.
create function admin_login_state(p_token_hash text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  l admin_logins;
begin
  select * into l from admin_logins where token_hash = p_token_hash order by created_at desc limit 1;
  if not found then return jsonb_build_object('state', 'unknown'); end if;
  return jsonb_build_object('state', l.state, 'note', l.note);
end $$;

create function admin_sign_out()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_token text := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-admin-token';
begin
  if v_token is not null then
    delete from admin_sessions where token_hash = encode(sha256(convert_to(v_token, 'utf8')), 'hex');
  end if;
end $$;

-- Relayer: record the result of checking a login. A good one opens the session.
create function record_admin_login(p_id uuid, p_valid boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  l admin_logins;
begin
  select * into l from admin_logins where id = p_id and state = 'unchecked' for update;
  if not found then return; end if;
  update admin_logins set state = case when p_valid then 'valid' else 'invalid' end, note = left(p_note, 300), checked_at = now()
    where id = p_id;
  if p_valid then
    delete from admin_sessions where expires_at < now();
    insert into admin_sessions (token_hash, profile_id, expires_at)
    values (l.token_hash, l.profile_id, now() + interval '8 hours')
    on conflict (token_hash) do nothing;
    perform log_admin_action(l.profile_id, 'sign_in', l.profile_id, null);
  end if;
end $$;

revoke all on function current_admin, request_admin_login, admin_login_state, admin_sign_out, record_admin_login
  from public, anon, authenticated;
-- Admin functions check the session themselves, so anon (the app's key) may call them.
grant execute on function request_admin_login, admin_login_state, admin_sign_out to anon, authenticated;
grant execute on function admin_propose_registry_change, admin_sign_registry_change, admin_cancel_registry_change,
  admin_request, admin_finish_settlement, admin_reopen_settlement, admin_set_role, admin_add_person, admin_add_club,
  admin_whoami
  to anon, authenticated;
grant execute on function record_admin_login to service_role;
