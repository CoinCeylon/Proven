// Vote service end to end over HTTP, on the local Midnight network.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { startServer } from '../service/server.js';

const ADMIN = randomBytes(16).toString('hex');
const key = () => randomBytes(32).toString('hex');
const backers = [key(), key(), key()];
const cid = `test-${randomBytes(4).toString('hex')}`;
const mid = 'm1';

let app: Awaited<ReturnType<typeof startServer>>;

async function api(method: string, route: string, body?: unknown, admin = false) {
  const res = await fetch(`${app.url}${route}`, {
    method,
    headers: { 'content-type': 'application/json', ...(admin ? { 'x-admin-token': ADMIN } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as Record<string, unknown> };
}

describe('Vote service (local)', () => {
  beforeAll(async () => {
    app = await startServer({
      port: 8799,
      adminToken: ADMIN,
      openRegistration: true,
      corsOrigin: '*',
      storePath: path.join(mkdtempSync(path.join(tmpdir(), 'proven-vote-')), 'store.json'),
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('refuses admin calls without the token', async () => {
    const r = await api('POST', `/campaigns/${cid}/deploy`);
    expect(r.status).toBe(401);
  });

  it('deploys a vote contract for the campaign', async () => {
    const r = await api('POST', `/campaigns/${cid}/deploy`, {}, true);
    expect(r.status).toBe(200);
    expect(String(r.data['contractAddress']).length).toBeGreaterThan(0);
  });

  it('registers three backers', async () => {
    for (const secretKey of backers) {
      const r = await api('POST', `/campaigns/${cid}/backers`, { secretKey });
      expect(r.status).toBe(200);
    }
    const r = await api('GET', `/campaigns/${cid}/result`);
    expect(r.data['backerCount']).toBe(3);
  });

  it('counts a backer who registers twice only once', async () => {
    const r = await api('POST', `/campaigns/${cid}/backers`, { secretKey: backers[0] });
    expect(r.status).toBe(200);
    expect(r.data['backerCount']).toBe(3);
  });

  it('rejects a vote before the vote is open', async () => {
    const r = await api('POST', `/campaigns/${cid}/milestones/${mid}/vote`, { secretKey: backers[0], choice: 'approve' });
    expect(r.status).toBe(409);
  });

  it('opens the vote, takes 3 votes and blocks a repeat', async () => {
    expect((await api('POST', `/campaigns/${cid}/milestones/${mid}/open`, {}, true)).status).toBe(200);

    const choices = ['approve', 'approve', 'reject'];
    for (const [i, secretKey] of backers.entries()) {
      const r = await api('POST', `/campaigns/${cid}/milestones/${mid}/vote`, { secretKey, choice: choices[i] });
      expect(r.status).toBe(200);
    }
    const again = await api('POST', `/campaigns/${cid}/milestones/${mid}/vote`, { secretKey: backers[0], choice: 'approve' });
    expect(again.status).toBe(409);
    expect(again.data['error']).toMatch(/already voted/);

    const r = await api('GET', `/campaigns/${cid}/result`);
    expect(r.data).toMatchObject({ state: 'open', yesVotes: 2, noVotes: 1, milestoneId: mid });
  });

  it('rejects bad input', async () => {
    const r = await api('POST', `/campaigns/${cid}/milestones/${mid}/vote`, { secretKey: 'nope', choice: 'approve' });
    expect(r.status).toBe(400);
  });

  it('closes the vote and returns the VoteResult', async () => {
    const r = await api('POST', `/campaigns/${cid}/close`, {}, true);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ campaignId: cid, milestoneId: mid, yesVotes: 2, noVotes: 1, passed: true, state: 'closed' });
    // The relayer carries this to Cardano as the escrow's midnight_tx_id.
    expect(r.data['closeTxHash']).toMatch(/^[0-9a-f]{64}$/);
    expect(r.data['proofRef']).toBe(r.data['closeTxHash']);
    console.log(`VoteResult over HTTP: ${JSON.stringify(r.data)}`);
  });
});
