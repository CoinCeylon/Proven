-- Club requests: a signed-in person asks for a new club from their profile, and an admin approves or
-- rejects it in the admin console. Admins no longer add clubs themselves.
-- Approving creates the club and makes the person its treasurer (when they were a contributor).
-- Requests hold an email, so like advisor requests they are readable only through functions.

create table club_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id text not null references profiles (id) on delete cascade,
  name text not null,
  faculty_line text not null default '',
  committee_term text not null default '',
  contact_email text not null,
  state text not null default 'pending' check (state in ('pending', 'approved', 'rejected')),
  note text,
  club_id text references clubs (id),
  decided_by text references profiles (id),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- One open request per person.
create unique index club_requests_one_pending on club_requests (profile_id) where state = 'pending';

alter table club_requests enable row level security; -- no policies: read through the functions below

-- A club id is its name in lower case with dashes, at most 40 characters.
create function club_slug(p_name text)
returns text language sql immutable as $$
  select trim(both '-' from left(trim(both '-' from regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g')), 40));
$$;

create function request_club(p_user text, p_name text, p_faculty_line text, p_committee_term text, p_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v profiles;
  v_name text := trim(p_name);
  v_email text := lower(trim(p_email));
  v_id uuid;
begin
  perform assert_user(p_user);
  select * into v from profiles where id = p_user;
  if not found then raise exception 'Unknown profile'; end if;
  if v.role = 'admin' then raise exception 'Admins do not run clubs'; end if;
  if length(coalesce(v_name, '')) not between 2 and 80 then raise exception 'Give the club a name'; end if;
  if length(club_slug(v_name)) < 2 then raise exception 'Use letters or digits in the club name'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+$' then raise exception 'Give a valid email'; end if;
  if exists (select 1 from clubs where id = club_slug(v_name) or lower(name) = lower(v_name)) then
    raise exception 'A club with this name exists';
  end if;

  update club_requests
    set name = v_name, faculty_line = left(trim(coalesce(p_faculty_line, '')), 120),
        committee_term = left(trim(coalesce(p_committee_term, '')), 60), contact_email = v_email, created_at = now()
    where profile_id = p_user and state = 'pending'
    returning id into v_id;
  if v_id is null then
    insert into club_requests (profile_id, name, faculty_line, committee_term, contact_email)
    values (p_user, v_name, left(trim(coalesce(p_faculty_line, '')), 120), left(trim(coalesce(p_committee_term, '')), 60), v_email)
    returning id into v_id;
  end if;
  return v_id;
end $$;

-- All requests with who asked, for the admin console.
create function admin_club_requests()
returns table (id uuid, profile_id text, requester text, wallet_address text, name text, faculty_line text,
  committee_term text, contact_email text, state text, note text, club_id text, created_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform current_admin();
  return query
    select r.id, r.profile_id, p.name, p.wallet_address, r.name, r.faculty_line, r.committee_term, r.contact_email,
           r.state, r.note, r.club_id, r.created_at, r.decided_at
    from club_requests r join profiles p on p.id = r.profile_id
    order by r.created_at desc limit 200;
end $$;

-- A person's own latest request, for their profile page.
create function my_club_request(p_profile text)
returns table (id uuid, profile_id text, name text, state text, note text, club_id text, created_at timestamptz, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.profile_id, r.name, r.state, r.note, r.club_id, r.created_at, r.decided_at
  from club_requests r where r.profile_id = p_profile order by r.created_at desc limit 1;
$$;

create function admin_review_club_request(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_admin profiles := current_admin();
  r club_requests;
  v_base text;
  v_club text;
  v_n int := 1;
begin
  select * into r from club_requests where id = p_id for update;
  if not found then raise exception 'Unknown request'; end if;
  if r.state <> 'pending' then raise exception 'This request was already decided'; end if;

  if p_approve then
    v_base := club_slug(r.name);
    v_club := v_base;
    -- Another club may have taken the name since the request was made.
    if exists (select 1 from clubs where lower(name) = lower(r.name)) then raise exception 'A club with this name exists'; end if;
    while exists (select 1 from clubs where id = v_club) loop
      v_n := v_n + 1;
      v_club := left(v_base, 40 - length(v_n::text) - 1) || '-' || v_n;
    end loop;

    insert into clubs (id, initials, name, faculty_line, committee_term, total_raised_label, committee_line, policy_id)
    values (v_club,
            upper(left(coalesce(nullif(regexp_replace(initcap(r.name), '[^A-Z]', '', 'g'), ''), r.name), 3)),
            r.name, r.faculty_line, r.committee_term, 'Rs 0', 'This record follows the club across committee terms.', '');

    -- A contributor becomes the treasurer. An advisor without a club gets this one. Others keep their role.
    update profiles
      set role = case when role = 'backer' then 'officer' else role end,
          club_id = case when role = 'backer' or (role = 'advisor' and club_id is null) then v_club else club_id end
      where id = r.profile_id and role in ('backer', 'advisor');
  end if;

  update club_requests
    set state = case when p_approve then 'approved' else 'rejected' end, club_id = v_club,
        note = left(nullif(trim(coalesce(p_note, '')), ''), 300), decided_by = v_admin.id, decided_at = now()
    where id = p_id;
  perform log_admin_action(v_admin.id, case when p_approve then 'approve_club' else 'reject_club' end, r.profile_id,
                           jsonb_build_object('club', v_club, 'name', r.name));
end $$;

-- Admins do not add clubs by hand any more.
drop function admin_add_club(jsonb);

revoke all on function club_slug, request_club, admin_club_requests, my_club_request, admin_review_club_request from public, anon, authenticated;
grant execute on function request_club, admin_club_requests, my_club_request, admin_review_club_request to anon, authenticated;
