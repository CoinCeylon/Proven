// Proven vote service: wraps the Midnight vote contract for the web app.
// Runs on the demo laptop next to the proof server. One wallet pays the fees;
// every call goes through a queue because one wallet can only build one tx at a time.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { deployContract, submitCallTx } from '@midnight-ntwrk/midnight-js-contracts';
import { ContractState, type ContractAddress } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';
import type { EnvironmentConfiguration } from '@midnight-ntwrk/testkit-js';
import type { Logger } from 'pino';

import type { NetworkConfig } from '../config.js';
import { buildProviders, type VoteProviders } from '../providers.js';
import { buildWallet, syncWallet, type MidnightWalletProvider, type WalletSecret } from '../wallet.js';
import { CompiledVoteContract, ledger, pureCircuits, VoteState, voteZkConfigPath } from '../../contracts/vote.js';

/** The agreed team interface: what the relayer carries to Cardano. */
export type VoteResult = {
  campaignId: string;
  milestoneId: string;
  yesVotes: number;
  noVotes: number;
  passed: boolean;
  /** Hash of the Midnight transaction that closed the vote (the contract address while the vote is open). */
  proofRef: string;
};

export type VoteStatus = VoteResult & {
  state: 'setup' | 'open' | 'closed';
  backerCount: number;
  contractAddress: string;
  /** Hash of the closeVote transaction, once the vote is closed. This is the escrow's `midnight_tx_id`. */
  closeTxHash: string | null;
};

/** The current (or last) vote per campaign. Milestone ids are hashed on-chain, so keep the readable one. */
type VoteRecord = { milestoneId: string; closeTxHash?: string };

type Stored = {
  organizerKey: string;
  campaigns: Record<string, string>;
  votes?: Record<string, VoteRecord>;
  /** Commitments registered per campaign, so backing twice from one browser counts once. */
  backers?: Record<string, string[]>;
};

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const sha = (s: string) => new Uint8Array(createHash('sha256').update(s).digest());
const STATE_NAMES = { [VoteState.SETUP]: 'setup', [VoteState.OPEN]: 'open', [VoteState.CLOSED]: 'closed' } as const;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function parseKey(value: unknown, name: string): Uint8Array {
  if (typeof value !== 'string' || !/^[0-9a-fA-F]{64}$/.test(value)) {
    throw new HttpError(400, `${name} must be 64 hex characters (32 bytes)`);
  }
  return new Uint8Array(Buffer.from(value, 'hex'));
}

export class VoteService {
  private wallet!: MidnightWalletProvider;
  private providers!: VoteProviders;
  private queue: Promise<unknown> = Promise.resolve();
  private stored: Stored;

  constructor(
    private readonly config: NetworkConfig,
    private readonly secret: WalletSecret,
    private readonly storePath: string,
    private readonly logger: Logger,
  ) {
    this.stored = existsSync(storePath)
      ? (JSON.parse(readFileSync(storePath, 'utf8')) as Stored)
      : { organizerKey: hex(randomBytes(32)), campaigns: {} };
    this.save();
  }

  async start(): Promise<void> {
    const c = this.config;
    const env: EnvironmentConfiguration = {
      walletNetworkId: c.networkId,
      networkId: c.networkId,
      indexer: c.indexer,
      indexerWS: c.indexerWS,
      node: c.node,
      nodeWS: c.nodeWS,
      faucet: c.faucet,
      proofServer: c.proofServer,
    };
    this.wallet = await buildWallet(this.logger, env, this.secret);
    await this.wallet.start(false);
    await syncWallet(this.logger, this.wallet.wallet, 10 * 60_000);
    this.providers = buildProviders(this.wallet, voteZkConfigPath, c);
    // Private states live in memory per run; restore the organizer for known contracts.
    for (const address of Object.values(this.stored.campaigns)) await this.setOrganizer(address);
  }

  async stop(): Promise<void> {
    await this.wallet?.stop();
  }

  /** Commitment for a backer key (what goes into the Merkle tree). */
  commitment(secretKey: Uint8Array): string {
    return hex(pureCircuits.backerCommitment(secretKey));
  }

  deployCampaign(campaignId: string) {
    return this.serial(async () => {
      if (this.stored.campaigns[campaignId]) return { contractAddress: this.stored.campaigns[campaignId] };
      const deployed = await deployContract(this.providers, {
        compiledContract: CompiledVoteContract,
        privateStateId: 'organizer',
        initialPrivateState: { secretKey: this.organizerKey() },
        args: [sha(campaignId)],
      } as never);
      const address = deployed.deployTxData.public.contractAddress;
      this.stored.campaigns[campaignId] = address;
      this.save();
      await this.setOrganizer(address);
      this.logger.info(`Campaign ${campaignId} vote contract: ${address}`);
      return { contractAddress: address };
    });
  }

  registerBacker(campaignId: string, commitment: Uint8Array) {
    return this.serial(async () => {
      // The contract counts every insert, and the 60% rule is out of all registered backers.
      // A second registration of the same key could never vote, so it would count as a "no".
      const known = this.stored.backers?.[campaignId] ?? [];
      const key = hex(commitment);
      if (known.includes(key)) return this.status(campaignId);
      await this.call(campaignId, 'organizer', 'registerBacker', [commitment]);
      this.stored.backers = { ...this.stored.backers, [campaignId]: [...known, key] };
      this.save();
      return this.status(campaignId);
    });
  }

  openVote(campaignId: string, milestoneId: string) {
    return this.serial(async () => {
      await this.call(campaignId, 'organizer', 'openVote', [sha(`${campaignId}:${milestoneId}`)]);
      this.stored.votes = { ...this.stored.votes, [campaignId]: { milestoneId } };
      this.save();
      return this.status(campaignId);
    });
  }

  castVote(campaignId: string, milestoneId: string, secretKey: Uint8Array, approve: boolean) {
    return this.serial(async () => {
      const s = await this.readLedger(campaignId);
      if (s.state !== VoteState.OPEN) throw new HttpError(409, 'Voting is not open for this campaign');
      if (hex(s.milestoneId) !== hex(sha(`${campaignId}:${milestoneId}`))) {
        throw new HttpError(409, 'Voting is open for a different milestone');
      }
      // One private-state slot per call; the key is not kept after the vote.
      const states = this.providers.privateStateProvider.forContract(this.address(campaignId));
      await states.set('voter', { secretKey });
      try {
        await this.call(campaignId, 'voter', 'castVote', [approve]);
      } catch (e) {
        throw new HttpError(409, plainVoteError(e));
      } finally {
        await states.remove('voter');
      }
      return this.status(campaignId);
    });
  }

  closeVote(campaignId: string) {
    return this.serial(async () => {
      const tx = await this.call(campaignId, 'organizer', 'closeVote', []);
      const vote = this.stored.votes?.[campaignId];
      if (vote) {
        vote.closeTxHash = tx.public.txHash;
        this.save();
      }
      return this.status(campaignId);
    });
  }

  /** Live tally and state; does not need the queue (read only). */
  async status(campaignId: string): Promise<VoteStatus> {
    const s = await this.readLedger(campaignId);
    const address = this.address(campaignId);
    const vote = this.stored.votes?.[campaignId];
    const state = STATE_NAMES[s.state];
    const closeTxHash = state === 'closed' ? (vote?.closeTxHash ?? null) : null;
    return {
      campaignId,
      milestoneId: vote?.milestoneId ?? hex(s.milestoneId),
      yesVotes: Number(s.yesVotes),
      noVotes: Number(s.noVotes),
      passed: s.passed,
      proofRef: closeTxHash ?? address,
      state,
      backerCount: Number(s.backerCount),
      contractAddress: address,
      closeTxHash,
    };
  }

  private organizerKey() {
    return new Uint8Array(Buffer.from(this.stored.organizerKey, 'hex'));
  }

  private async setOrganizer(address: ContractAddress) {
    await this.providers.privateStateProvider.forContract(address).set('organizer', { secretKey: this.organizerKey() });
  }

  private address(campaignId: string): ContractAddress {
    const a = this.stored.campaigns[campaignId];
    if (!a) throw new HttpError(404, `No vote contract for campaign ${campaignId}; deploy it first`);
    return a;
  }

  private async readLedger(campaignId: string) {
    const read = await this.providers.publicDataProvider.queryContractState(this.address(campaignId));
    if (!read) throw new HttpError(404, 'Vote contract not found on this network (was the local network reset?)');
    return ledger(read.contractState.deserialize({ v9: ContractState }).data);
  }

  private call(campaignId: string, as: string, circuitId: string, args: unknown[]): Promise<{ public: { txHash: string } }> {
    return submitCallTx(this.providers, {
      compiledContract: CompiledVoteContract,
      contractAddress: this.address(campaignId),
      privateStateId: as,
      circuitId,
      args,
    } as never);
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private save() {
    writeFileSync(this.storePath, JSON.stringify(this.stored, null, 2), { mode: 0o600 });
  }
}

/** Turn contract/runtime errors into words a backer can read. */
export function plainVoteError(e: unknown): string {
  let chain = '';
  for (let x = e as { message?: string; cause?: unknown } | undefined; x; x = x.cause as typeof x) chain += ` ${x.message}`;
  if (/already voted/.test(chain)) return 'You have already voted on this milestone.';
  if (/registered backer/.test(chain)) return 'This key is not a registered backer of this campaign.';
  if (/not open/.test(chain)) return 'Voting is not open.';
  return 'The vote could not be submitted. Please try again.';
}
