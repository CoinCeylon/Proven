// Makes a Proven admin on the hosted Supabase project: a Supabase Auth user (email + password)
// linked to a profile with the admin role. Admin rights can only be given here, with the service
// key, never from the app.
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service key> \
//     node supabase/add-admin.mjs <email> "<full name>" [wallet address]
//   The wallet address (addr_test1...) makes signing in with that wallet open the admin profile.
//
// Or reuse the relayer's settings: node --env-file=services/relayer/.env supabase/add-admin.mjs ...
// Set ADMIN_PASSWORD to choose the password; otherwise one is made and printed once.
// For the local database use `node supabase/local/dev.mjs admin <email> <password>` instead.
import { randomBytes } from 'node:crypto';

const [email, name, wallet] = process.argv.slice(2);
const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!email || !name || !url || !key) {
  console.log('Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node supabase/add-admin.mjs <email> "<full name>" [wallet address]');
  process.exit(1);
}
const password = process.env.ADMIN_PASSWORD || randomBytes(12).toString('base64url');
const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };

async function call(method, path, body) {
  const res = await fetch(`${url}${path}`, { method, headers: { ...headers, prefer: 'return=representation' }, body: body && JSON.stringify(body) });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw Object.assign(new Error(`${method} ${path}: ${res.status} ${data?.msg ?? data?.message ?? text}`), { status: res.status });
  return data;
}

async function authUser() {
  try {
    return await call('POST', '/auth/v1/admin/users', { email, password, email_confirm: true });
  } catch (error) {
    if (error.status !== 422) throw error;
    // Already registered: find it and set the password.
    const { users } = await call('GET', '/auth/v1/admin/users?per_page=1000');
    const user = users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (!user) throw error;
    return call('PUT', `/auth/v1/admin/users/${user.id}`, { password });
  }
}

const user = await authUser();
const initials = name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0].toUpperCase()).join('').slice(0, 2) || 'AD';
const existing = await call('GET', `/rest/v1/profiles?email=eq.${encodeURIComponent(email.toLowerCase())}&select=id`);
// With a wallet address, signing in with that wallet opens this admin profile.
const profile = { role: 'admin', club_id: null, auth_user_id: user.id, ...(wallet ? { wallet_address: wallet } : {}) };

if (existing.length > 0) {
  await call('PATCH', `/rest/v1/profiles?id=eq.${encodeURIComponent(existing[0].id)}`, profile);
  console.log(`Profile ${existing[0].id} is now an admin.`);
} else {
  const id = `user-admin-${email.split('@')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`;
  await call('POST', '/rest/v1/profiles', {
    id,
    name,
    initials,
    email: email.toLowerCase(),
    affiliation: 'Proven team',
    wallet_provider: 'Lace',
    wallet_address: '',
    ...profile,
  });
  console.log(`Made admin profile ${id}.`);
}
console.log(`Sign in on /admin with ${email}${process.env.ADMIN_PASSWORD ? '' : ` and this password (shown once): ${password}`}`);
