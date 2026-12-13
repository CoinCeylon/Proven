-- Proven app data: what the 8 screens show.
-- Money and votes are settled on Cardano and Midnight; these tables are the app's view of them.
-- Demo sign-in has no Supabase Auth yet, so the browser key may only READ tables.
-- Every write goes through the functions at the bottom, which check their inputs.

create table profiles (
  id text primary key,
  name text not null,
  initials text not null,
  email text not null unique,
  role text not null check (role in ('backer', 'officer', 'advisor', 'auditor')),
  affiliation text not null,
  club_id text,
  wallet_provider text not null check (wallet_provider in ('Lace', 'Eternl', 'Campus Wallet')),
  wallet_address text not null,
  balance_ada numeric not null default 0,
  midnight_commitment_ready boolean not null default true,
  nullifiers_used int not null default 0,
  is_demo boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table clubs (
  id text primary key,
  initials text not null,
  name text not null,
  faculty_line text not null,
  committee_term text not null,
  delivered_count int not null default 0,
  total_projects_count int not null default 0,
  total_raised_label text not null,
  refunds_count int not null default 0,
  committee_line text not null,
  policy_id text not null,
  past_projects jsonb not null default '[]'
);

create table campaigns (
  id text primary key,
  title text not null check (length(title) between 1 and 120),
  description text not null check (length(description) <= 2000),
  club_id text not null references clubs (id),
  club_name text not null,
  category text not null check (category in ('Events', 'Research', 'Final-year')),
  subtitle text,
  closes_label text not null,
  escrow_address text not null,
  advisor_name text not null,
  raised_lkr bigint not null default 0 check (raised_lkr >= 0),
  goal_lkr bigint not null check (goal_lkr > 0),
  backers_count int not null default 0,
  released_lkr bigint not null default 0,
  audit_office text not null default 'Student Affairs Office',
  status_banner text,
  created_at timestamptz not null default now()
);

create table milestones (
  campaign_id text not null references campaigns (id) on delete cascade,
  id text not null,
  number int not null,
  title text not null,
  share_percent int not null check (share_percent between 0 and 100),
  amount_lkr bigint not null,
  status text not null check (status in ('released', 'voting', 'locked', 'failed')),
  deadline_label text,
  evidence_fingerprint text,
  evidence_files jsonb not null default '[]',
  advisor_signed boolean not null default false,
  advisor_signed_at text,
  voting_days int not null default 5 check (voting_days in (3, 5, 7)),
  -- Tally shown on the vote screen (from Midnight when live voting is on).
  has_vote boolean not null default false,
  approve_percent int not null default 0,
  reject_percent int not null default 0,
  not_voted_percent int not null default 100,
  threshold_percent int not null default 60,
  closes_in_label text,
  primary key (campaign_id, id)
);

-- Who backed what. Labels are what the auditor sees (an address or an organisation).
create table backings (
  id text primary key default gen_random_uuid()::text,
  campaign_id text not null references campaigns (id) on delete cascade,
  user_id text references profiles (id),
  label text not null,
  is_address boolean not null default false,
  amount_lkr bigint not null check (amount_lkr > 0),
  method text check (method in ('lace', 'campus')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- A user's own ballot, so the vote screen can say "Vote counted privately".
-- The ballot itself is private on Midnight; this only remembers it for this user's screen.
create table votes (
  campaign_id text not null,
  milestone_id text not null,
  user_id text not null references profiles (id),
  choice text not null check (choice in ('approve', 'reject')),
  proof_id text,
  created_at timestamptz not null default now(),
  primary key (campaign_id, milestone_id, user_id),
  foreign key (campaign_id, milestone_id) references milestones (campaign_id, id) on delete cascade
);

-- Feed items. user_id null = for everyone.
create table updates (
  id text primary key default gen_random_uuid()::text,
  user_id text references profiles (id),
  kind text not null check (kind in ('Released', 'Vote', 'Refund', 'New')),
  title text not null,
  subtitle text not null,
  href text,
  claim_amount_lkr bigint,
  seed_unread boolean not null default true,
  created_at timestamptz not null default now()
);

create table update_state (
  update_id text not null references updates (id) on delete cascade,
  user_id text not null references profiles (id),
  read boolean not null default false,
  claimed boolean not null default false,
  primary key (update_id, user_id)
);

create index on backings (campaign_id);
create index on backings (user_id);
create index on updates (user_id);

-- The browser key can read everything and write nothing directly.
alter table profiles enable row level security;
alter table clubs enable row level security;
alter table campaigns enable row level security;
alter table milestones enable row level security;
alter table backings enable row level security;
alter table votes enable row level security;
alter table updates enable row level security;
alter table update_state enable row level security;

create policy "read" on profiles for select using (true);
create policy "read" on clubs for select using (true);
create policy "read" on campaigns for select using (true);
create policy "read" on milestones for select using (true);
create policy "read" on backings for select using (true);
create policy "read" on votes for select using (true);
create policy "read" on updates for select using (true);
create policy "read" on update_state for select using (true);

-- Other phones refresh when these change.
alter publication supabase_realtime add table campaigns, milestones, backings, updates;

-- ---------------------------------------------------------------------------
-- Write functions (the only way the app changes data)
-- ---------------------------------------------------------------------------

create function back_campaign(p_campaign text, p_user text, p_amount bigint, p_method text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_title text;
  v_addr text;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then
    raise exception 'Amount must be between 1 and 10,000,000';
  end if;
  if p_method not in ('lace', 'campus') then raise exception 'Unknown payment method'; end if;
  select wallet_address into v_addr from profiles where id = p_user;
  if not found then raise exception 'Unknown user'; end if;
  update campaigns set raised_lkr = raised_lkr + p_amount, backers_count = backers_count + 1
    where id = p_campaign returning title into v_title;
  if not found then raise exception 'Unknown campaign'; end if;

  insert into backings (campaign_id, user_id, label, is_address, amount_lkr, method, sort)
  values (
    p_campaign, p_user,
    case when p_method = 'lace' then 'addr…' || right(v_addr, 3) else 'Campus wallet' end,
    p_method = 'lace', p_amount, p_method, -extract(epoch from now())::int
  );
  insert into updates (user_id, kind, title, subtitle, href)
  values (
    p_user, 'New', 'Backed Rs ' || to_char(p_amount, 'FM999,999,999'),
    'Locked via ' || case when p_method = 'lace' then 'Lace wallet' else 'Campus wallet' end
      || ' · commitment registered',
    '/campaigns/' || p_campaign
  );
end $$;

create function cast_vote(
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
  insert into votes (campaign_id, milestone_id, user_id, choice, proof_id)
  values (p_campaign, p_milestone, p_user, p_choice, left(p_proof, 128))
  on conflict (campaign_id, milestone_id, user_id)
    do update set choice = excluded.choice, proof_id = excluded.proof_id, created_at = now();

  update milestones
    set approve_percent = p_approve, reject_percent = p_reject, not_voted_percent = p_not_voted
    where campaign_id = p_campaign and id = p_milestone;
  if v_first then
    update profiles set nullifiers_used = nullifiers_used + 1 where id = p_user;
  end if;
end $$;

create function set_update_state(p_update text, p_user text, p_read boolean, p_claimed boolean)
returns void language sql security definer set search_path = public as $$
  insert into update_state (update_id, user_id, read, claimed)
  select p_update, p_user, p_read, p_claimed
  where exists (select 1 from updates where id = p_update and (user_id is null or user_id = p_user))
  on conflict (update_id, user_id)
    do update set read = update_state.read or excluded.read, claimed = update_state.claimed or excluded.claimed;
$$;

create function mark_all_updates_read(p_user text)
returns void language sql security definer set search_path = public as $$
  insert into update_state (update_id, user_id, read)
  select id, p_user, true from updates where user_id is null or user_id = p_user
  on conflict (update_id, user_id) do update set read = true;
$$;

create function toggle_advisor_approval(p_campaign text, p_milestone text)
returns void language sql security definer set search_path = public as $$
  update milestones
    set advisor_signed = not advisor_signed,
        advisor_signed_at = case when advisor_signed then null else 'Signed just now' end
    where campaign_id = p_campaign and id = p_milestone;
$$;

create function submit_milestone_proof(
  p_campaign text, p_milestone text, p_files jsonb, p_fingerprint text,
  p_advisor_signed boolean, p_voting_days int
) returns void language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) > 20 then
    raise exception 'Bad evidence file list';
  end if;
  if p_voting_days not in (3, 5, 7) then raise exception 'Voting window must be 3, 5 or 7 days'; end if;
  update milestones set
    status = 'voting',
    evidence_files = p_files,
    evidence_fingerprint = left(p_fingerprint, 64),
    advisor_signed = p_advisor_signed,
    advisor_signed_at = case when p_advisor_signed then coalesce(advisor_signed_at, 'Signed just now') end,
    voting_days = p_voting_days,
    has_vote = true,
    closes_in_label = case when has_vote then closes_in_label else 'Closes in ' || p_voting_days || ' days' end
  where campaign_id = p_campaign and id = p_milestone;
  if not found then raise exception 'Unknown milestone'; end if;
end $$;

-- p: { id, title, description, category, goalLkr, closesLabel, advisorName, clubId,
--      milestones: [{ title, sharePercent, deadlineLabel }] }
create function create_campaign(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_club clubs;
  v_goal bigint := (p ->> 'goalLkr')::bigint;
  v_id text := p ->> 'id';
  m jsonb;
  i int := 0;
begin
  if v_id !~ '^[a-z0-9-]{1,160}$' then raise exception 'Bad campaign id'; end if;
  select * into v_club from clubs where id = coalesce(p ->> 'clubId', 'compsoc');
  if not found then raise exception 'Unknown club'; end if;
  if jsonb_array_length(p -> 'milestones') not between 1 and 10 then
    raise exception 'A campaign needs 1 to 10 milestones';
  end if;

  insert into campaigns (id, title, description, club_id, club_name, category, closes_label,
                         escrow_address, advisor_name, goal_lkr)
  values (v_id, p ->> 'title', p ->> 'description', v_club.id, v_club.name, p ->> 'category',
          p ->> 'closesLabel', 'addr_test1wqproven8' || left(v_id, 12), p ->> 'advisorName', v_goal);

  for m in select * from jsonb_array_elements(p -> 'milestones') loop
    i := i + 1;
    insert into milestones (campaign_id, id, number, title, share_percent, amount_lkr, status, deadline_label)
    values (v_id, v_id || '-m' || i, i, m ->> 'title', (m ->> 'sharePercent')::int,
            round(v_goal * (m ->> 'sharePercent')::numeric / 100), 'locked', m ->> 'deadlineLabel');
  end loop;

  insert into updates (kind, title, subtitle, href)
  values ('New', 'New ' || v_club.name || ' project',
          (p ->> 'title') || ' · Rs ' || to_char(v_goal, 'FM999,999,999'), '/campaigns/' || v_id);
end $$;

-- Email sign-in for people who are not demo personas. Returns the profile id
-- (the existing one if this email has signed in before).
create function upsert_profile(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id text;
begin
  select id into v_id from profiles where email = lower(trim(p ->> 'email'));
  if found then return v_id; end if;
  if (p ->> 'id') !~ '^user-[a-z0-9-]{1,40}$' then raise exception 'Bad user id'; end if;
  if (p ->> 'email') !~ '^[^@\s]+@[^@\s]+$' then raise exception 'Bad email'; end if;
  insert into profiles (id, name, initials, email, role, affiliation, club_id, wallet_provider, wallet_address, balance_ada)
  values (p ->> 'id', left(p ->> 'name', 80), left(p ->> 'initials', 3), lower(trim(p ->> 'email')), p ->> 'role',
          left(p ->> 'affiliation', 120), p ->> 'clubId', p ->> 'walletProvider', left(p ->> 'walletAddress', 120),
          coalesce((p ->> 'balanceAda')::numeric, 0));
  return p ->> 'id';
end $$;

create function set_wallet(p_user text, p_provider text, p_address text)
returns void language sql security definer set search_path = public as $$
  update profiles set wallet_provider = p_provider, wallet_address = left(p_address, 120) where id = p_user;
$$;

revoke all on function back_campaign, cast_vote, set_update_state, mark_all_updates_read,
  toggle_advisor_approval, submit_milestone_proof, create_campaign, upsert_profile, set_wallet from public;
grant execute on function back_campaign, cast_vote, set_update_state, mark_all_updates_read,
  toggle_advisor_approval, submit_milestone_proof, create_campaign, upsert_profile, set_wallet to anon, authenticated;
