-- Submission guards (project review, item L). A club could open a vote the relayer then refuses,
-- leaving the milestone stuck in "voting". A vote now opens only when:
--   * funding is closed: the goal is reached or the funding deadline has passed,
--   * the milestone is the current one: every earlier milestone is released or failed,
--   * its deadline has not passed (after it, the backers are refunded instead).
-- Campaigns from before these dates existed (no funding deadline, no milestone deadline) skip those checks.

create function vote_open_problem(p_campaign text, p_milestone text)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  c campaigns%rowtype;
  m milestones%rowtype;
begin
  select * into c from campaigns where id = p_campaign;
  if not found then return 'Unknown campaign'; end if;
  select * into m from milestones where campaign_id = p_campaign and id = p_milestone;
  if not found then return 'Unknown milestone'; end if;
  if c.raised_lkr < c.goal_lkr and c.funding_deadline is not null and c.funding_deadline > now() then
    return 'Funding is still open. Votes start once the goal is reached or funding closes.';
  end if;
  if exists (select 1 from milestones where campaign_id = p_campaign and number < m.number
             and status in ('locked', 'voting')) then
    return 'Finish the earlier milestones first. Votes run one milestone at a time.';
  end if;
  if m.deadline_at is not null and m.deadline_at < now() then
    return 'This milestone''s deadline has passed, so its money goes back to the backers.';
  end if;
  return null;
end $$;

create or replace function submit_milestone_proof(p_campaign text, p_milestone text, p_files jsonb, p_fingerprint text,
  p_advisor_signed boolean, p_voting_days int, p_user text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_problem text;
begin
  perform assert_officer_of_campaign(p_user, p_campaign);
  v_problem := vote_open_problem(p_campaign, p_milestone);
  if v_problem is not null then raise exception '%', v_problem; end if;
  perform submit_milestone_proof_unchecked(p_campaign, p_milestone, p_files, p_fingerprint, p_advisor_signed, p_voting_days);
end $$;

revoke all on function vote_open_problem from public;
grant execute on function vote_open_problem to anon, authenticated;
