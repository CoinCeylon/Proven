// Wallet sign-in. The browser signs "Proven sign-in. Address: <addr>. Session: <sha256 of a random token>.
// Issued: <ISO time>" with its CIP-30 wallet. This function checks that signature, finds the profile for the
// address (or makes a new contributor profile), and opens a 7-day session for the token. The browser then
// sends the token as x-user-token, and the database functions check it (see 20261214170000_user_sessions).
import { addressBytes, verifySignedMessage } from './cose.ts';

const SESSION_DAYS = 7;
const MAX_AGE_MS = 10 * 60 * 1000;
const MESSAGE = /^Proven sign-in\. Address: (addr_test1[0-9a-z]+)\. Session: ([0-9a-f]{64})\. Issued: (\S+)$/;

const cors = {
  'Access-Control-Allow-Origin': '*',
  // The app's session headers are allowed too, so a browser that still holds an old session can sign in.
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-user-token, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const rest = (path: string, init: RequestInit = {}) =>
  fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', ...init.headers },
  });

const PROFILE_COLUMNS =
  'id,name,initials,email,role,affiliation,club_id,wallet_provider,wallet_address,balance_ada,midnight_commitment_ready,nullifiers_used';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });

  let body: { message?: string; signature?: string; key?: string; provider?: string };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'Send JSON' });
  }
  const { message = '', signature = '', key = '' } = body;
  const provider = body.provider === 'Eternl' ? 'Eternl' : 'Lace';

  const parts = MESSAGE.exec(message);
  if (!parts) return reply(400, { error: 'Unexpected sign-in message.' });
  const [, address, tokenHash, issued] = parts;
  const age = Date.now() - Date.parse(issued);
  if (!(age > -60_000 && age < MAX_AGE_MS)) return reply(400, { error: 'This sign-in request expired. Try again.' });

  try {
    addressBytes(address);
    await verifySignedMessage(address, message, signature, key);
  } catch (e) {
    return reply(401, { error: e instanceof Error ? e.message : 'The signature could not be checked.' });
  }

  // The wallet is the account: its profile, or a new contributor profile.
  const found = await rest(`profiles?select=${PROFILE_COLUMNS}&wallet_address=eq.${encodeURIComponent(address)}&order=sort,created_at&limit=1`);
  let [profile] = (await found.json()) as Record<string, unknown>[];
  if (!profile) {
    const tail = address.slice(-10).toLowerCase();
    const created = await rest('profiles', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        id: `user-w-${tail}`,
        name: `Wallet …${address.slice(-6)}`,
        initials: 'W',
        email: `${tail}@wallet`,
        role: 'backer',
        affiliation: `${provider} wallet · Preprod`,
        wallet_provider: provider,
        wallet_address: address,
      }),
    });
    if (!created.ok) return reply(500, { error: `Could not create the profile: ${(await created.text()).slice(0, 160)}` });
    [profile] = await created.json();
  }

  const session = await rest('user_sessions', {
    method: 'POST',
    body: JSON.stringify({
      token_hash: tokenHash,
      profile_id: profile.id,
      expires_at: new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString(),
    }),
  });
  if (!session.ok) return reply(409, { error: 'This sign-in was already used. Try again.' });

  return reply(200, { profile, expiresAt: Date.now() + SESSION_DAYS * 86_400_000 });
});
