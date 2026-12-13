// Proven – private milestone vote, end to end on the local Midnight network.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { WebSocket } from 'ws';
import { randomBytes } from 'node:crypto';
import { deployContract, submitCallTx } from '@midnight-ntwrk/midnight-js-contracts';
import { ContractState, type ContractAddress } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';
import type { EnvironmentConfiguration } from '@midnight-ntwrk/testkit-js';
import pino from 'pino';

import { getConfig } from '../config.js';
import { type MidnightWalletProvider, syncWallet, buildWallet } from '../wallet.js';
import { buildProviders, type VoteProviders } from '../providers.js';
import { CompiledVoteContract, ledger, pureCircuits, VoteState, voteZkConfigPath } from '../../contracts/vote.js';

// @ts-expect-error WebSocket global assignment for apollo
globalThis.WebSocket = WebSocket;

const logger = pino({ level: process.env['LOG_LEVEL'] ?? 'info', transport: { target: 'pino-pretty' } });
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

// Alice (pre-funded on the local devnet) pays the fees; who votes is decided by the private state.
const ALICE_LOCAL_SEED = '0000000000000000000000000000000000000000000000000000000000000001';
const key = () => new Uint8Array(randomBytes(32));
const organizer = key();
const backers = { b1: key(), b2: key(), b3: key() };
const stranger = key();
const campaignId = new Uint8Array(randomBytes(32));
const milestone1 = new Uint8Array(randomBytes(32));

describe('Proven private vote (local)', () => {
  let wallet: MidnightWalletProvider;
  let providers: VoteProviders;
  let address: ContractAddress;
  const config = getConfig();

  async function readLedger() {
    const read = await providers.publicDataProvider.queryContractState(address);
    expect(read).not.toBeNull();
    return ledger(read!.contractState.deserialize({ v9: ContractState }).data);
  }

  async function call(as: string, circuitId: string, args: unknown[]) {
    return submitCallTx(providers, {
      compiledContract: CompiledVoteContract,
      contractAddress: address,
      privateStateId: as,
      circuitId,
      args,
    } as never);
  }

  beforeAll(async () => {
    const envConfig: EnvironmentConfiguration = {
      walletNetworkId: config.networkId,
      networkId: config.networkId,
      indexer: config.indexer,
      indexerWS: config.indexerWS,
      node: config.node,
      nodeWS: config.nodeWS,
      faucet: config.faucet,
      proofServer: config.proofServer,
    };
    wallet = await buildWallet(logger, envConfig, { kind: 'seed', value: ALICE_LOCAL_SEED });
    await wallet.start(false);
    await syncWallet(logger, wallet.wallet, 10 * 60_000);
    providers = buildProviders(wallet, voteZkConfigPath, config);
  });

  afterAll(async () => {
    if (wallet) await wallet.stop();
  });

  it('deploys with the organizer key', async () => {
    const deployed = await deployContract(providers, {
      compiledContract: CompiledVoteContract,
      privateStateId: 'organizer',
      initialPrivateState: { secretKey: organizer },
      args: [campaignId],
    } as never);
    address = deployed.deployTxData.public.contractAddress;
    logger.info(`Vote contract deployed at: ${address}`);

    const states = providers.privateStateProvider.forContract(address);
    for (const [id, sk] of Object.entries(backers)) await states.set(id, { secretKey: sk });
    await states.set('stranger', { secretKey: stranger });

    const s = await readLedger();
    expect(hex(s.campaignId)).toEqual(hex(campaignId));
    expect(s.state).toEqual(VoteState.SETUP);
  });

  it('registers three backers', async () => {
    for (const sk of Object.values(backers)) {
      await call('organizer', 'registerBacker', [pureCircuits.backerCommitment(sk)]);
    }
    expect((await readLedger()).backerCount).toEqual(3n);
  });

  it('rejects registration by a non-organizer', async () => {
    await expect(call('b1', 'registerBacker', [pureCircuits.backerCommitment(stranger)])).rejects.toThrow(/only the organizer/);
    expect((await readLedger()).backerCount).toEqual(3n);
  });

  it('opens the vote for milestone 1', async () => {
    await call('organizer', 'openVote', [milestone1]);
    const s = await readLedger();
    expect(s.state).toEqual(VoteState.OPEN);
    expect(hex(s.milestoneId)).toEqual(hex(milestone1));
  });

  it('counts three private votes (2 yes, 1 no)', async () => {
    await call('b1', 'castVote', [true]);
    await call('b2', 'castVote', [true]);
    await call('b3', 'castVote', [false]);
    const s = await readLedger();
    expect(s.yesVotes).toEqual(2n);
    expect(s.noVotes).toEqual(1n);
    expect(s.nullifiers.size()).toEqual(3n);
  });

  it('blocks a second vote from the same backer', async () => {
    await expect(call('b1', 'castVote', [true])).rejects.toThrow(/already voted/);
    expect((await readLedger()).yesVotes).toEqual(2n);
  });

  it('blocks a vote from someone who is not a backer', async () => {
    // The witness refuses to build a path; the runtime wraps that error, so check the whole cause chain.
    const err = await call('stranger', 'castVote', [true]).then(() => null, (e: unknown) => e);
    let chain = '';
    for (let e = err as { message?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) chain += ` ${e.message}`;
    expect(chain).toMatch(/registered backer/);
    expect((await readLedger()).yesVotes).toEqual(2n);
  });

  it('closes the vote and publishes the result', async () => {
    await call('organizer', 'closeVote', []);
    const s = await readLedger();
    expect(s.state).toEqual(VoteState.CLOSED);
    expect(s.passed).toBe(true); // 2 of 3 backers = 67% >= 60%

    // The shape the relayer sends to Cardano (agreed team interface).
    const result = {
      campaignId: hex(s.campaignId),
      milestoneId: hex(s.milestoneId),
      yesVotes: Number(s.yesVotes),
      noVotes: Number(s.noVotes),
      passed: s.passed,
      proofRef: address,
    };
    console.log(`VoteResult: ${JSON.stringify(result)}`);
    expect(result).toMatchObject({ yesVotes: 2, noVotes: 1, passed: true });
  });
});
