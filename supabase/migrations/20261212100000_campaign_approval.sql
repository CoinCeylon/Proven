-- A new campaign waits for its staff advisor before backers can see or fund it (issue #23).
-- The officer picks the advisor from the advisor profiles; the advisor approves it or
-- rejects it with a reason. Campaigns that already exist stay live.

alter table campaigns
  add column approval text not null default 'live' check (approval in ('pending', 'live', 'rejected')),
  add column advisor_id text references profiles (id),
  add column review_note text check (length(review_note) <= 500);

update campaigns c set advisor_id = p.id
  from profiles p
  where p.role = 'advisor' and p.name = c.advisor_name and c.advisor_id is null;

-- Backing a campaign that is not live fails, whichever version of back_campaign runs.
create function refuse_backing_unless_live()
returns trigger language plpgsql set search_path = public as $$
begin
  if (select approval from campaigns where id = new.campaign_id) is distinct from 'live' then
    raise exception 'This campaign is waiting for its advisor and cannot be backed yet';
  end if;
  return new;
end $$;

create trigger backings_need_live_campaign
  before insert on backings
  for each row execute function refuse_backing_unless_live();

-- Same input as before, plus advisorId (a profile with the advisor role). advisorName is ignored.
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
                         escrow_address, advisor_name, advisor_id, goal_lkr, approval)
  values (v_id, p ->> 'title', p ->> 'description', v_club.id, v_club.name, p ->> 'category',
          p ->> 'closesLabel', 'addr_test1wqproven8' || left(v_id, 12), v_advisor.name, v_advisor.id,
          v_goal, 'pending');

  for m in select * from jsonb_array_elements(p -> 'milestones') loop
    i := i + 1;
    insert into milestones (campaign_id, id, number, title, share_percent, amount_lkr, status, deadline_label)
    values (v_id, v_id || '-m' || i, i, m ->> 'title', (m ->> 'sharePercent')::int,
            round(v_goal * (m ->> 'sharePercent')::numeric / 100), 'locked', m ->> 'deadlineLabel');
  end loop;

  insert into updates (user_id, kind, title, subtitle, href)
  values (v_advisor.id, 'New', 'Campaign waiting for your approval',
          (p ->> 'title') || ' · ' || v_club.name, '/approvals');
end $$;

-- The campaign's advisor approves it (it goes live) or rejects it with a reason.
create function review_campaign(p_campaign text, p_advisor text, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v campaigns;
begin
  select * into v from campaigns where id = p_campaign for update;
  if not found then raise exception 'Unknown campaign'; end if;
  if v.advisor_id is distinct from p_advisor then raise exception 'Only the campaign''s advisor can review it'; end if;
  if v.approval <> 'pending' then raise exception 'This campaign was already reviewed'; end if;
  if not p_approve and length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'Give a reason for rejecting';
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

revoke all on function review_campaign, refuse_backing_unless_live from public;
grant execute on function review_campaign to anon, authenticated;
