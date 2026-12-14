-- Milestone evidence leaves the club's browser: files go to Storage, the draft goes to the database,
-- the advisor co-signs the exact file set by its hash, and only that set can open a vote.
--
-- Evidence hash: each file is hashed in full (SHA-256, 64 hex). The milestone's hash is the SHA-256 of
-- the file hashes, sorted and joined by newlines. The database computes it, so the browser cannot
-- send a different one. The release transaction on Cardano carries it.

-- 1. Storage. Files are named by their own hash, so a stored file can never be swapped for another.
-- Anyone with the link can read them: backers review this evidence before they vote.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', true, 10485760,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/heic'])
on conflict (id) do nothing;

-- Upload only, into <campaign>/<milestone>/<sha256>.<ext>. No overwrite, no delete.
create policy "evidence upload" on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'evidence'
    and name ~ '^[a-z0-9-]{1,80}/[a-z0-9-]{1,80}/[0-9a-f]{64}\.(pdf|png|jpg|jpeg|webp|gif|heic)$'
  );

-- 2. The evidence hash of a file list.
create function evidence_hash(p_files jsonb)
returns text language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(string_agg(f ->> 'hash', E'\n' order by f ->> 'hash'), 'utf8')), 'hex')
  from jsonb_array_elements(p_files) f;
$$;

-- 3. The club treasurer saves (or replaces) the draft. A new file set needs a new co-signature.
create function save_evidence(p_campaign text, p_milestone text, p_user text, p_files jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_club text;
  v_hash text;
  f jsonb;
begin
  select club_id into v_club from campaigns where id = p_campaign;
  if not found then raise exception 'Unknown campaign'; end if;
  perform 1 from profiles where id = p_user and role = 'officer' and club_id = v_club;
  if not found then raise exception 'Only the club''s treasurer can add evidence'; end if;
  if jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) not between 1 and 20 then
    raise exception 'Add between 1 and 20 files';
  end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f ->> 'hash', '') !~ '^[0-9a-f]{64}$'
       or coalesce(f ->> 'path', '') <> p_campaign || '/' || p_milestone || '/' || (f ->> 'hash') || '.' || split_part(f ->> 'path', '.', 2)
       or coalesce(f ->> 'kind', '') not in ('pdf', 'image')
       or length(coalesce(f ->> 'name', '')) not between 1 and 160 then
      raise exception 'Bad evidence file';
    end if;
    perform 1 from storage.objects where bucket_id = 'evidence' and name = f ->> 'path';
    if not found then raise exception 'File % was not uploaded', f ->> 'name'; end if;
  end loop;
  v_hash := evidence_hash(p_files);

  update milestones set
    evidence_files = p_files,
    evidence_fingerprint = v_hash,
    advisor_signed = false,
    advisor_signed_at = null
  where campaign_id = p_campaign and id = p_milestone and status = 'locked';
  if not found then raise exception 'Evidence can only change before the vote opens'; end if;
  return v_hash;
end $$;

-- 4. The campaign's advisor co-signs the file set they reviewed, named by its hash.
create function cosign_evidence(p_campaign text, p_milestone text, p_advisor text, p_hash text, p_signed boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from campaigns c join profiles p on p.id = c.advisor_id
    where c.id = p_campaign and p.id = p_advisor and p.role = 'advisor';
  if not found then raise exception 'Only the campaign''s advisor can co-sign its evidence'; end if;
  update milestones set
    advisor_signed = p_signed,
    advisor_signed_at = case when p_signed then 'Signed ' || to_char(now() at time zone 'Asia/Colombo', 'DD Mon, HH24:MI') end
  where campaign_id = p_campaign and id = p_milestone and status = 'locked' and evidence_fingerprint = p_hash;
  if not found then raise exception 'The evidence changed since you opened it. Reload and review it again.'; end if;
end $$;

-- 5. Opening the vote uses the stored, co-signed evidence; the browser's file list and flag are ignored.
create or replace function submit_milestone_proof(
  p_campaign text, p_milestone text, p_files jsonb, p_fingerprint text,
  p_advisor_signed boolean, p_voting_days int
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_voting_days not in (3, 5, 7) then raise exception 'Voting window must be 3, 5 or 7 days'; end if;
  update milestones set
    status = 'voting',
    voting_days = p_voting_days,
    has_vote = true,
    closes_in_label = case when has_vote then closes_in_label else 'Closes in ' || p_voting_days || ' days' end
  where campaign_id = p_campaign and id = p_milestone and status = 'locked'
    and advisor_signed and jsonb_array_length(evidence_files) > 0 and evidence_fingerprint = p_fingerprint;
  if not found then raise exception 'The vote needs evidence the advisor has co-signed'; end if;
end $$;

-- The old co-sign flipped the flag for anyone; it is replaced by cosign_evidence.
revoke execute on function toggle_advisor_approval from anon, authenticated;

revoke all on function evidence_hash, save_evidence, cosign_evidence from public;
grant execute on function save_evidence, cosign_evidence to anon, authenticated;
