// Light local Supabase: Postgres + PostgREST behind the same /rest/v1 path supabase-js uses.
// For when the hosted project is not ready, or the demo laptop is offline. No Docker needed.
// Live refresh between phones (Realtime) is not included: reload to see other phones' changes.
// Admins sign in with a wallet signature; the relayer checks it. Make a local admin with the `admin` command.
//
//   node supabase/local/dev.mjs setup                     # create the database, apply migrations + seed, write apps/web/.env.local
//   node supabase/local/dev.mjs start                     # run it (Ctrl+C stops everything)
//   node supabase/local/dev.mjs reset                     # delete the local database and set it up again
//   node supabase/local/dev.mjs admin <wallet address> "<name>" <email>  # make a local admin for a wallet
//
// Needs: postgres (initdb, pg_ctl, psql) and postgrest on PATH (brew install postgresql postgrest).
// LOCAL_DB_HOST=0.0.0.0 lets phones on the same Wi-Fi reach it.
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SUPA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(SUPA, '.local');
const PGDATA = path.join(DIR, 'pgdata');
const PG_PORT = 54322;
const REST_PORT = 54320; // PostgREST, internal
const API_PORT = 54321; // what the app talks to
const HOST = process.env.LOCAL_DB_HOST ?? '127.0.0.1';
const ENV_FILE = path.resolve(SUPA, '..', 'apps', 'web', '.env.local');

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stderr || r.stdout}`);
  }
  return r.stdout;
}

const psql = (args) => run('psql', ['-h', DIR, '-p', String(PG_PORT), '-U', 'postgres', '-q', '-v', 'ON_ERROR_STOP=1', ...args]);

function secrets() {
  const file = path.join(DIR, 'secrets.json');
  if (!existsSync(file)) {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({ jwtSecret: randomBytes(32).toString('hex'), authenticatorPassword: randomBytes(16).toString('hex') }),
      { mode: 0o600 },
    );
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

function signJwt(secret, claims) {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}

function anonKey(secret) {
  return signJwt(secret, { role: 'anon', iss: 'proven-local', iat: Math.floor(Date.now() / 1000) });
}

const sqlText = (text) => `'${String(text).replaceAll("'", "''")}'`;

/** Makes the profile for this wallet an admin (or creates it). No password: the wallet signs in. */
function addAdmin(wallet, name, email) {
  if (!wallet?.startsWith('addr_test1') || !name || !email) {
    console.log('Usage: node supabase/local/dev.mjs admin <addr_test1... wallet address> "<full name>" <email>');
    process.exit(1);
  }
  if (!existsSync(PGDATA)) setup();
  startPg();
  const initials = name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0].toUpperCase()).join('').slice(0, 2) || 'AD';
  const id = `user-admin-${email.split('@')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`;
  psql([
    '-c',
    `update profiles set role = 'admin', club_id = null, name = ${sqlText(name)}, email = ${sqlText(email.toLowerCase())}
       where wallet_address = ${sqlText(wallet)};
     insert into profiles (id, name, initials, email, role, affiliation, wallet_provider, wallet_address)
       select ${sqlText(id)}, ${sqlText(name)}, ${sqlText(initials)}, ${sqlText(email.toLowerCase())}, 'admin', 'Proven team', 'Lace', ${sqlText(wallet)}
       where not exists (select 1 from profiles where wallet_address = ${sqlText(wallet)});`,
  ]);
  console.log(`The wallet ${wallet.slice(0, 16)}… is now an admin. Sign in with it, then unlock changes on /admin.`);
}

const pgRunning = () => spawnSync('pg_ctl', ['-D', PGDATA, 'status'], { encoding: 'utf8' }).status === 0;

function startPg() {
  if (pgRunning()) return;
  run('pg_ctl', ['-D', PGDATA, '-o', `-p ${PG_PORT} -k ${DIR} -c listen_addresses=localhost`, '-l', path.join(DIR, 'postgres.log'), '-w', 'start']);
}

function lanIp() {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return '127.0.0.1';
}

function writeEnv(key) {
  const host = HOST === '0.0.0.0' ? lanIp() : '127.0.0.1';
  const wanted = {
    VITE_SUPABASE_URL: `http://${host}:${API_PORT}`,
    VITE_SUPABASE_ANON_KEY: key,
    VITE_SUPABASE_REALTIME: 'off',
  };
  const lines = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8').split('\n').filter((l) => l && !Object.keys(wanted).some((k) => l.startsWith(`${k}=`))) : [];
  writeFileSync(ENV_FILE, [...lines, ...Object.entries(wanted).map(([k, v]) => `${k}=${v}`)].join('\n') + '\n');
  console.log(`Wrote ${path.relative(process.cwd(), ENV_FILE)} (app → ${wanted.VITE_SUPABASE_URL})`);
}

function setup() {
  const s = secrets();
  if (!existsSync(PGDATA)) {
    run('initdb', ['-D', PGDATA, '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8']);
    startPg();
    // Roles and defaults like hosted Supabase, so row-level security is what protects the tables.
    psql([
      '-c',
      `create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
       create role authenticator login noinherit password '${s.authenticatorPassword}';
       grant anon, authenticated, service_role to authenticator;
       grant usage on schema public to anon, authenticated, service_role;
       alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
       create publication supabase_realtime;`,
    ]);
    const migrations = readdirSync(path.join(SUPA, 'migrations')).filter((f) => f.endsWith('.sql')).sort();
    for (const f of migrations) psql(['-f', path.join(SUPA, 'migrations', f)]);
    psql(['-f', path.join(SUPA, 'seed.sql')]);
    console.log(`Database ready: ${migrations.length} migration(s) + seed.`);
  } else {
    startPg();
    console.log('Database already exists (use "reset" to start fresh).');
  }
  writeEnv(anonKey(s.jwtSecret));
}

function start() {
  if (!existsSync(PGDATA)) setup();
  const s = secrets();
  startPg();
  writeEnv(anonKey(s.jwtSecret));

  const conf = path.join(DIR, 'postgrest.conf');
  writeFileSync(
    conf,
    [
      `db-uri = "postgres://authenticator:${s.authenticatorPassword}@localhost:${PG_PORT}/postgres"`,
      'db-schemas = "public"',
      'db-anon-role = "anon"',
      `jwt-secret = "${s.jwtSecret}"`,
      'server-host = "127.0.0.1"',
      `server-port = ${REST_PORT}`,
    ].join('\n') + '\n',
    { mode: 0o600 },
  );
  const rest = spawn('postgrest', [conf], { stdio: ['ignore', 'ignore', 'inherit'] });

  // supabase-js calls <url>/rest/v1/...; PostgREST serves at /. Strip the prefix.
  const api = createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      // Reflect the requested headers, so x-admin-token and apikey pass the browser's check.
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
        'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*',
        'access-control-max-age': '600',
      });
      res.end();
      return;
    }
    if (!req.url?.startsWith('/rest/v1')) {
      res.writeHead(404, { 'access-control-allow-origin': '*' }).end('Only /rest/v1 is available locally');
      return;
    }
    const up = request(
      { host: '127.0.0.1', port: REST_PORT, method: req.method, path: req.url.slice('/rest/v1'.length) || '/', headers: req.headers },
      (r) => {
        res.writeHead(r.statusCode ?? 502, r.headers);
        r.pipe(res);
      },
    );
    up.on('error', () => res.writeHead(502).end('PostgREST is not running'));
    req.pipe(up);
  });
  api.listen(API_PORT, HOST, () => console.log(`Local Supabase API on http://${HOST}:${API_PORT} (Ctrl+C to stop)`));

  const stop = () => {
    api.close();
    rest.kill();
    spawnSync('pg_ctl', ['-D', PGDATA, '-m', 'fast', 'stop']);
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  rest.on('exit', (code) => {
    if (code) {
      console.error(`postgrest exited (${code})`);
      stop();
    }
  });
}

function reset() {
  if (existsSync(PGDATA) && pgRunning()) spawnSync('pg_ctl', ['-D', PGDATA, '-m', 'fast', 'stop']);
  rmSync(PGDATA, { recursive: true, force: true }); // only our own local database folder
  setup();
}

const cmd = process.argv[2];
if (cmd === 'setup') setup();
else if (cmd === 'start') start();
else if (cmd === 'reset') reset();
else if (cmd === 'admin') addAdmin(process.argv[3], process.argv[4], process.argv[5]);
else console.log('Usage: node supabase/local/dev.mjs setup|start|reset|admin <wallet address> "<name>" <email>');
