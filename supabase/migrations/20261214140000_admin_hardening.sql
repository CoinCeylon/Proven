-- set_wallet trusts the profile id the app sends, so anyone could point an admin profile at their own
-- wallet and then pass the wallet sign-in for it. An admin's wallet now changes only with the
-- add-admin script (service key).
create or replace function set_wallet(p_user text, p_provider text, p_address text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v profiles;
begin
  select * into v from profiles where id = p_user;
  if not found then raise exception 'Unknown profile'; end if;
  if v.role = 'admin' then raise exception 'An admin wallet is changed with the add-admin script'; end if;
  update profiles set wallet_provider = p_provider, wallet_address = left(p_address, 120) where id = p_user;
end $$;

-- Admins no longer use Supabase Auth, so this column is not used.
alter table profiles drop column auth_user_id;

-- The admin page no longer adds people by hand (people ask for a role, or sign in with their wallet).
drop function admin_add_person(jsonb);
