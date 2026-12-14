// Makes a Proven admin on the hosted Supabase project: the profile for a wallet gets the admin role.
// Admin rights can only be given here, with the service key, never from the app. The admin then signs
// in with that wallet (no password), and signs a message to unlock changes in /admin.
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service key> \
//     node supabase/add-admin.mjs <addr_test1... wallet address> "<full name>" <email>
//
// Or reuse the relayer's settings: node --env-file=services/relayer/.env supabase/add-admin.mjs ...
// The wallet's profile is used if it exists (it is made when the wallet signs in), otherwise one is made.
// For the local database use `node supabase/local/dev.mjs admin <wallet address> "<full name>" <email>`.

const [wallet, name, email] = process.argv.slice(2);
const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!wallet?.startsWith('addr_test1') || !name || !email || !url || !key) {
  console.log('Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node supabase/add-admin.mjs <addr_test1... wallet address> "<full name>" <email>');
  process.exit(1);
}
const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };

async function call(method, path, body) {
  const res = await fetch(`${url}${path}`, { method, headers: { ...headers, prefer: 'return=representation' }, body: body && JSON.stringify(body) });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${data?.msg ?? data?.message ?? text}`);
  return data;
}

const initials = name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0].toUpperCase()).join('').slice(0, 2) || 'AD';
const existing = await call('GET', `/rest/v1/profiles?wallet_address=eq.${encodeURIComponent(wallet)}&select=id&order=created_at&limit=1`);

if (existing.length > 0) {
  // The email is only for reference. Keep the wallet profile's own email if this one is taken.
  const taken = await call('GET', `/rest/v1/profiles?email=eq.${encodeURIComponent(email.toLowerCase())}&select=id`);
  const sameEmail = taken.length === 0 || taken[0].id === existing[0].id;
  await call('PATCH', `/rest/v1/profiles?id=eq.${encodeURIComponent(existing[0].id)}`, {
    role: 'admin',
    club_id: null,
    name,
    initials,
    ...(sameEmail ? { email: email.toLowerCase() } : {}),
  });
  console.log(`Profile ${existing[0].id} is now an admin.`);
} else {
  const id = `user-admin-${email.split('@')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`;
  const [old] = await call('GET', `/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=id`);
  if (old) {
    // An admin made before wallet sign-in (email only) keeps its profile and gets the wallet.
    await call('PATCH', `/rest/v1/profiles?id=eq.${encodeURIComponent(id)}`, {
      role: 'admin',
      club_id: null,
      name,
      initials,
      wallet_provider: 'Lace',
      wallet_address: wallet,
    });
    console.log(`Admin profile ${id} now signs in with this wallet.`);
    console.log('Sign in with that wallet, open /admin and choose "Sign with wallet". The relayer must be running.');
    process.exit(0);
  }
  await call('POST', '/rest/v1/profiles', {
    id,
    name,
    initials,
    email: email.toLowerCase(),
    role: 'admin',
    affiliation: 'Proven team',
    wallet_provider: 'Lace',
    wallet_address: wallet,
  });
  console.log(`Made admin profile ${id}.`);
}
console.log('Sign in with that wallet, open /admin and choose "Sign with wallet". The relayer must be running.');
