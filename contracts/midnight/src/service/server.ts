// Proven vote service – HTTP API for the web app. Run with `yarn serve`.
//
//   GET  /health
//   POST /commitment                                  { secretKey }
//   POST /campaigns/:cid/deploy                       (admin)
//   POST /campaigns/:cid/backers                      { secretKey } or { commitment }  (admin, or open on the local network)
//   POST /campaigns/:cid/milestones/:mid/open         (admin)
//   POST /campaigns/:cid/milestones/:mid/vote         { secretKey, choice: "approve" | "reject" }
//   POST /campaigns/:cid/close                        (admin)
//   GET  /campaigns/:cid/result
//
// Admin calls need the header `x-admin-token`.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import pino from 'pino';
import { WebSocket } from 'ws';

import { getConfig } from '../config.js';
import { HttpError, parseKey, VoteService } from './voteService.js';

// @ts-expect-error WebSocket global for the indexer's GraphQL subscriptions
globalThis.WebSocket = WebSocket;

const LOCAL_SEED = '0000000000000000000000000000000000000000000000000000000000000001';
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export type ServiceOptions = {
  port: number;
  /** 127.0.0.1 by default; set VOTE_HOST=0.0.0.0 so phones on the same Wi-Fi can reach it. */
  host?: string;
  adminToken: string;
  openRegistration: boolean;
  corsOrigin: string;
  storePath: string;
};

export function optionsFromEnv(): ServiceOptions {
  const network = process.env['MIDNIGHT_NETWORK'] ?? 'local';
  return {
    port: Number(process.env['VOTE_PORT'] ?? 8787),
    host: process.env['VOTE_HOST'] ?? '127.0.0.1',
    adminToken: process.env['VOTE_ADMIN_TOKEN'] ?? randomBytes(16).toString('hex'),
    openRegistration: process.env['VOTE_OPEN_REGISTRATION'] === '1' || network === 'local',
    corsOrigin: process.env['VOTE_CORS_ORIGIN'] ?? '*',
    storePath: process.env['VOTE_STORE'] ?? path.resolve(process.cwd(), `vote-service.${network}.json`),
  };
}

export async function startServer(opts: ServiceOptions) {
  const logger = pino({ level: process.env['LOG_LEVEL'] ?? 'info', transport: { target: 'pino-pretty' } });
  const network = process.env['MIDNIGHT_NETWORK'] ?? 'local';
  const seed = network === 'local' ? LOCAL_SEED : process.env[`MIDNIGHT_${network.toUpperCase()}_SEED`];
  if (!seed) throw new Error(`Set MIDNIGHT_${network.toUpperCase()}_SEED for the fee-paying wallet`);

  const service = new VoteService(getConfig(), { kind: 'seed', value: seed }, opts.storePath, logger);
  await service.start();

  const isAdmin = (req: IncomingMessage) => {
    const given = Buffer.from(String(req.headers['x-admin-token'] ?? ''));
    const want = Buffer.from(opts.adminToken);
    return given.length === want.length && timingSafeEqual(given, want);
  };
  const requireAdmin = (req: IncomingMessage) => {
    if (!isAdmin(req)) throw new HttpError(401, 'Admin token required');
  };

  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', opts.corsOrigin);
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-admin-token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') return void res.writeHead(204).end();

    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const parts = url.pathname.split('/').filter(Boolean);
      const body = req.method === 'POST' ? await readJson(req) : {};

      if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true, network });
      if (req.method === 'POST' && url.pathname === '/commitment') {
        return send(res, 200, { commitment: service.commitment(parseKey(body['secretKey'], 'secretKey')) });
      }
      if (parts[0] !== 'campaigns' || !parts[1] || !ID.test(parts[1])) throw new HttpError(404, 'Not found');
      const cid = parts[1];
      const route = `${req.method} ${parts.slice(2, 3).join('/')}${parts[3] ? `/:mid/${parts[4] ?? ''}` : ''}`;
      const mid = parts[3];
      if (mid !== undefined && !ID.test(mid)) throw new HttpError(400, 'Bad milestone id');

      switch (route) {
        case 'POST deploy':
          requireAdmin(req);
          return send(res, 200, await service.deployCampaign(cid));
        case 'POST backers': {
          if (!opts.openRegistration) requireAdmin(req);
          const commitment = parseKey(
            body['commitment'] ?? service.commitment(parseKey(body['secretKey'], 'secretKey')),
            'commitment',
          );
          return send(res, 200, await service.registerBacker(cid, commitment));
        }
        case 'POST milestones/:mid/open':
          requireAdmin(req);
          return send(res, 200, await service.openVote(cid, mid!));
        case 'POST milestones/:mid/vote': {
          const choice = body['choice'];
          if (choice !== 'approve' && choice !== 'reject') throw new HttpError(400, 'choice must be "approve" or "reject"');
          return send(res, 200, await service.castVote(cid, mid!, parseKey(body['secretKey'], 'secretKey'), choice === 'approve'));
        }
        case 'POST close':
          requireAdmin(req);
          return send(res, 200, await service.closeVote(cid));
        case 'GET result':
          return send(res, 200, await service.status(cid));
        default:
          throw new HttpError(404, 'Not found');
      }
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      logger.error(e);
      return send(res, 500, { error: 'Something went wrong in the vote service' });
    }
  });

  const host = opts.host ?? '127.0.0.1';
  await new Promise<void>((resolve) => server.listen(opts.port, host, resolve));
  logger.info(`Vote service on http://${host}:${opts.port} (${network})`);
  if (!process.env['VOTE_ADMIN_TOKEN']) logger.info(`Admin token for this run: ${opts.adminToken}`);

  return {
    url: `http://127.0.0.1:${opts.port}`,
    close: async () => {
      await new Promise((r) => server.close(r));
      await service.stop();
    },
  };
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new HttpError(413, 'Body too large');
  }
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch {
    /* fall through */
  }
  throw new HttpError(400, 'Body must be a JSON object');
}
