// Cardano side of the relayer (services/relayer). `prepare` builds and checks a
// settlement without sending it; `submit` signs and sends it.
import {
  BlockfrostProvider,
  MeshWallet,
  deserializeAddress,
  type IEvaluator,
  type IFetcher,
  type ISubmitter,
  type UTxO,
} from "@meshsdk/core";
import type { Payout } from "./datum.ts";
import { openVoteProblem } from "./datum.ts";
import { PROVEN_ADVISOR_PKHS, type CampaignKeys } from "./keys.ts";
import { escrowStatus, explorerTxUrl, findCampaign } from "./query.ts";
import { buildSettlementTx, type VoteResult } from "./settlement.ts";

/** What the relayer needs from a wallet. MeshWallet fits. */
export interface Signer {
  getChangeAddress(): Promise<string>;
  getUtxos(): Promise<UTxO[]>;
  signTx(unsignedTx: string, partialSign?: boolean): Promise<string>;
}

export interface EscrowChainOptions {
  fetcher: IFetcher;
  submitter: ISubmitter;
  /** Defaults to Mesh's local evaluator. */
  evaluator?: IEvaluator;
  /** Signs every settlement and pays its fees. */
  relayer: Signer;
  /**
   * Demo shortcut: the advisor's key on the relayer, so a release can be signed
   * here. Without it a release is refused; a refund needs only the relayer.
   */
  advisor?: Signer;
  /** Advisors the relayer accepts. Defaults to PROVEN_ADVISOR_PKHS. */
  advisorPkhs?: readonly string[];
  now?: () => number;
}

export interface SettleRequest {
  campaignId: string;
  /** 1-based. */
  milestoneNumber: number;
  vote: VoteResult;
  evidenceHash?: string | null;
  /** Wallet addresses of the club's officers. The one with the club key gets paid. */
  clubAddresses?: string[];
}

export interface PreparedSettlement {
  kind: "release" | "refund";
  summary: string;
  payouts: Payout[];
  /** Signs with the relayer (and advisor for a release) and submits. */
  submit(): Promise<{ txHash: string }>;
}

const keyHashOf = (address: string): string | undefined => {
  try {
    return deserializeAddress(address).pubKeyHash || undefined;
  } catch {
    return undefined;
  }
};

const tada = (lovelace: bigint) => `${Number(lovelace) / 1_000_000} tADA`;

export function escrowChain(options: EscrowChainOptions) {
  const { fetcher, submitter, evaluator, relayer, advisor } = options;
  const now = options.now ?? Date.now;

  async function trustedKeys(): Promise<CampaignKeys> {
    const relayerPkh = keyHashOf(await relayer.getChangeAddress());
    // Without a key hash the lookup would accept any relayer.
    if (!relayerPkh) throw new Error("The relayer wallet has no payment key hash.");
    return { relayerPkh, advisorPkhs: options.advisorPkhs ?? PROVEN_ADVISOR_PKHS };
  }

  return {
    name: "cardano-preprod",

    async prepare(req: SettleRequest): Promise<PreparedSettlement> {
      const campaign = await findCampaign(fetcher, req.campaignId, await trustedKeys());
      const { datum } = campaign;
      const clubAddress = req.clubAddresses?.find((address) => keyHashOf(address) === datum.clubPkh);
      const relayerAddress = await relayer.getChangeAddress();

      const built = await buildSettlementTx(
        {
          fetcher,
          evaluator,
          walletUtxos: await relayer.getUtxos(),
          changeAddress: relayerAddress,
          network: "preprod",
          now: now(),
        },
        {
          campaign,
          vote: req.vote,
          milestoneNumber: req.milestoneNumber,
          clubAddress,
          evidenceHash: req.evidenceHash ?? undefined,
        }
      );

      const needsAdvisor = (built.requiredSigners ?? []).includes(datum.advisorPkh);
      if (needsAdvisor) {
        if (!advisor) {
          throw new Error(
            "A release needs the advisor's signature. Set the advisor key on the relayer (demo) or let the advisor sign in the app."
          );
        }
        if (keyHashOf(await advisor.getChangeAddress()) !== datum.advisorPkh) {
          throw new Error("The advisor key on the relayer is not this campaign's advisor.");
        }
      }

      const payouts = built.payouts ?? [];
      const paid = payouts.reduce((total, payout) => total + payout.lovelace, 0n);
      const summary =
        built.kind === "release"
          ? `release milestone ${built.milestone}: ${tada(paid)} to the club`
          : `refund (${built.reason}): ${tada(paid)} to ${payouts.length} backer(s)`;

      return {
        kind: built.kind,
        summary,
        payouts,
        async submit() {
          let tx = await relayer.signTx(built.unsignedTx, true);
          if (needsAdvisor) tx = await advisor!.signTx(tx, true);
          return { txHash: await submitter.submitTx(tx) };
        },
      };
    },

    /** Why a Midnight vote on this milestone should not open now, or null. */
    async openVoteProblem(campaignId: string, milestoneNumber: number): Promise<string | null> {
      const campaign = await findCampaign(fetcher, campaignId, await trustedKeys());
      return openVoteProblem(campaign.datum, milestoneNumber, now());
    },

    /** Where the escrow stands, in words. For checking a settlement left pending. */
    async status(campaignId: string): Promise<string> {
      const status = await escrowStatus(fetcher, campaignId, await trustedKeys());
      if (!status.open) {
        return `No open escrow for ${campaignId}: it was closed (last release or refund) or never created.`;
      }
      const { campaign, waitingOn } = status;
      return `Escrow for ${campaignId} is waiting on milestone ${waitingOn} with ${tada(campaign.lovelace)} locked (${explorerTxUrl(campaign.utxo.input.txHash)}).`;
    },
  };
}

export type EscrowChain = ReturnType<typeof escrowChain>;

export interface BlockfrostChainConfig {
  blockfrostKey: string;
  relayerMnemonic: string;
  relayerAccount?: number;
  /** Demo shortcut, see EscrowChainOptions.advisor. */
  advisorMnemonic?: string;
  advisorAccount?: number;
}

/** The relayer's chain on Preprod through Blockfrost, with wallets from mnemonics. */
export async function blockfrostChain(config: BlockfrostChainConfig): Promise<EscrowChain> {
  const provider = new BlockfrostProvider(config.blockfrostKey);
  const wallet = async (mnemonic: string, accountIndex: number) => {
    const meshWallet = new MeshWallet({
      networkId: 0,
      fetcher: provider,
      submitter: provider,
      key: { type: "mnemonic", words: mnemonic.trim().split(/\s+/) },
      accountIndex,
    });
    await meshWallet.init();
    return meshWallet;
  };
  return escrowChain({
    fetcher: provider,
    submitter: provider,
    evaluator: provider,
    relayer: await wallet(config.relayerMnemonic, config.relayerAccount ?? 0),
    advisor: config.advisorMnemonic ? await wallet(config.advisorMnemonic, config.advisorAccount ?? 0) : undefined,
  });
}
