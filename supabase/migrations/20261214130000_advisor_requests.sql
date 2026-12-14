-- Advisor requests: any signed-in person can ask to become a staff advisor from their profile,
-- with the name, email and affiliation an admin needs to check them. An admin approves or rejects
-- the request in the admin console. Approving gives the profile the advisor role (and a club);
-- getting into the on-chain advisor registry is still a separate step with admin wallet signatures.

create table advisor_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id text not null references profiles (id) on delete cascade,
  name text not null,
  email text not null,
  affiliation text not null default '',
  wallet_address text not null,
  state text not null default 'pending' check (state in ('pending', 'approved', 'rejected')),
  note text,
  decided_by text references profiles (id),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- One open request per person.
create unique index advisor_requests_one_pending on advisor_requests (profile_id) where state = 'pending';

alter table advisor_requests enable row level security;
create policy "read" on advisor_requests for select using (true);

-- Like the other app functions, this trusts the profile id the app sends. A request only asks; an
-- admin decides.
create function request_advisor(p_user text, p_name text, p_email text, p_affiliation text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v profiles;
  v_name text := trim(p_name);
  v_email text := lower(trim(p_email));
  v_id uuid;
begin
  select * into v from profiles where id = p_user;
  if not found then raise exception 'Unknown profile'; end if;
  if v.role in ('advisor', 'admin') then raise exception 'This account is already a %', v.role; end if;
  if length(coalesce(v_name, '')) not between 2 and 80 then raise exception 'Give your name'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+$' then raise exception 'Give a valid email'; end if;

  update advisor_requests
    set name = v_name, email = v_email, affiliation = left(trim(coalesce(p_affiliation, '')), 120),
        wallet_address = v.wallet_address, created_at = now()
    where profile_id = p_user and state = 'pending'
    returning id into v_id;
  if v_id is null then
    insert into advisor_requests (profile_id, name, email, affiliation, wallet_address)
    values (p_user, v_name, v_email, left(trim(coalesce(p_affiliation, '')), 120), v.wallet_address)
    returning id into v_id;
  end if;
  return v_id;
end $$;

create function admin_review_advisor_request(p_id uuid, p_approve boolean, p_club text default null, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
  r advisor_requests;
begin
  select * into r from advisor_requests where id = p_id for update;
  if not found then raise exception 'Unknown request'; end if;
  if r.state <> 'pending' then raise exception 'This request was already decided'; end if;

  if p_approve then
    if p_club is not null and not exists (select 1 from clubs where id = p_club) then raise exception 'Unknown club'; end if;
    update profiles
      set role = 'advisor', club_id = p_club, name = r.name, affiliation = r.affiliation,
          initials = upper(left(r.name, 1)) || upper(coalesce(left(nullif(split_part(r.name, ' ', 2), ''), 1), '')),
          email = case when exists (select 1 from profiles o where o.email = r.email and o.id <> r.profile_id)
                       then email else r.email end
      where id = r.profile_id and role not in ('admin', 'advisor');
  end if;

  update advisor_requests
    set state = case when p_approve then 'approved' else 'rejected' end,
        note = left(nullif(trim(coalesce(p_note, '')), ''), 300), decided_by = v_admin.id, decided_at = now()
    where id = p_id;
  perform log_admin_action(v_admin.id, case when p_approve then 'approve_advisor' else 'reject_advisor' end, r.profile_id,
                           jsonb_build_object('club', p_club));
end $$;

alter publication supabase_realtime add table advisor_requests;

revoke all on function request_advisor, admin_review_advisor_request from public, anon, authenticated;
grant execute on function request_advisor, admin_review_advisor_request to anon, authenticated;
