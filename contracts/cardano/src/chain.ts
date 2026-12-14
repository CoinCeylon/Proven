// Cardano side of the relayer (services/relayer). `prepare` builds and checks a
// settlement without sending it; `submit` signs and sends it. The rest serves
// the admin console: wallet health, deadline refunds and registry changes.
import {
  BlockfrostProvider,
  MeshWallet,
  deserializeAddress,
  type IEvaluator,
  type IFetcher,
  type ISubmitter,
  type UTxO,
} from "@meshsdk/core";
import { buildRefundTx, pickCollateral, type TxContext } from "./builders.ts";
import type { Payout } from "./datum.ts";
import { openVoteProblem } from "./datum.ts";
import type { CampaignKeys } from "./keys.ts";
import { escrowAddress } from "./blueprint.ts";
import { campaignsDueForRefund, escrowStatus, explorerTxUrl, findCampaign, lovelaceOf, toCampaignUtxo } from "./query.ts";
import {
  addWitnesses,
  buildRegistryUpdateTx,
  findRegistry,
  withAdvisor,
  withoutAdvisor,
  type RegistryDatum,
} from "./registry.ts";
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
  /** Only settle campaigns with one of these advisors. The registry already checked them at creation. */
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

export interface ChainHealth {
  address: string;
  lovelace: bigint;
  /** The wallet has a pure-ADA UTxO of 5 tADA or more. */
  collateral: boolean;
}

export interface DueRefund {
  campaignId: string;
  tokenName: string;
  /** 1-based milestone whose deadline passed. */
  milestoneNumber: number;
  lovelace: bigint;
  backerCount: number;
}

export interface RecheckResult {
  settled: boolean;
  detail: string;
}

export interface RegistryChange {
  kind: "add" | "remove";
  keyHash: string;
  /** Admin key hashes that will sign. */
  signers: string[];
}

export type ContributionCheck = { ok: true; lovelace: bigint } | { ok: false; reason: string };

/**
 * Checks a transaction's outputs for a payment into a campaign's escrow. The output must be at the
 * escrow address, hold the campaign token (only the escrow can mint one), name the campaign, and list
 * the backer's payment key among its backers.
 */
export function contributionCheck(outputs: UTxO[], campaignId: string, backerAddress: string): ContributionCheck {
  const escrow = outputs
    .filter((utxo) => utxo.output.address === escrowAddress())
    .map((utxo) => toCampaignUtxo(utxo))
    .find((campaign) => campaign?.datum.campaignId === campaignId);
  if (!escrow) return { ok: false, reason: "The transaction does not pay into this campaign's escrow." };
  const backerKey = keyHashOf(backerAddress);
  const backer = backerKey && escrow.datum.backers.find((b) => keyHashOf(b.address) === backerKey);
  if (!backer) return { ok: false, reason: "The escrow does not list this wallet as a backer." };
  return { ok: true, lovelace: backer.lovelace };
}

export function escrowChain(options: EscrowChainOptions) {
  const { fetcher, submitter, evaluator, relayer, advisor } = options;
  const now = options.now ?? Date.now;

  async function trustedKeys(): Promise<CampaignKeys> {
    const relayerPkh = keyHashOf(await relayer.getChangeAddress());
    // Without a key hash the lookup would accept any relayer.
    if (!relayerPkh) throw new Error("The relayer wallet has no payment key hash.");
    return { relayerPkh, advisorPkhs: options.advisorPkhs };
  }

  async function relayerContext(): Promise<TxContext> {
    return {
      fetcher,
      evaluator,
      walletUtxos: await relayer.getUtxos(),
      changeAddress: await relayer.getChangeAddress(),
      network: "preprod",
      now: now(),
    };
  }

  return {
    name: "cardano-preprod",

    async prepare(req: SettleRequest): Promise<PreparedSettlement> {
      const campaign = await findCampaign(fetcher, req.campaignId, await trustedKeys());
      const { datum } = campaign;
      const clubAddress = req.clubAddresses?.find((address) => keyHashOf(address) === datum.clubPkh);

      const built = await buildSettlementTx(
        await relayerContext(),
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

    /** True when the campaign has an open escrow on chain. */
    async hasEscrow(campaignId: string): Promise<boolean> {
      return (await escrowStatus(fetcher, campaignId, await trustedKeys())).open;
    },

    /** Whether `txHash` paid into this campaign's escrow from `backerAddress`'s wallet. Null: not on chain yet. */
    async checkContribution(txHash: string, campaignId: string, backerAddress: string): Promise<ContributionCheck | null> {
      let outputs: UTxO[];
      try {
        outputs = await fetcher.fetchUTxOs(txHash);
      } catch {
        return null;
      }
      return contributionCheck(outputs, campaignId, backerAddress);
    },

    /** Whether a settlement left pending reached the chain: the escrow closed or moved past the milestone. */
    async recheck(campaignId: string, milestoneNumber: number): Promise<RecheckResult> {
      const status = await escrowStatus(fetcher, campaignId, await trustedKeys());
      if (!status.open) {
        return { settled: true, detail: "The escrow is closed: the last release or a refund went through." };
      }
      if (status.waitingOn > milestoneNumber) {
        return { settled: true, detail: `The escrow moved on to milestone ${status.waitingOn}.` };
      }
      return {
        settled: false,
        detail: `The escrow still waits on milestone ${status.waitingOn} with ${tada(status.campaign.lovelace)} locked.`,
      };
    },

    /** The relayer wallet: address, balance and collateral. */
    async health(): Promise<ChainHealth> {
      const utxos = await relayer.getUtxos();
      let collateral = true;
      try {
        pickCollateral(utxos);
      } catch {
        collateral = false;
      }
      return {
        address: await relayer.getChangeAddress(),
        lovelace: utxos.reduce((total, utxo) => total + lovelaceOf(utxo.output.amount), 0n),
        collateral,
      };
    },

    /** Campaigns with backers whose current milestone deadline passed. Anyone may refund them. */
    async dueForRefund(): Promise<DueRefund[]> {
      const due = await campaignsDueForRefund(fetcher, await trustedKeys(), now());
      return due.map(({ datum, tokenName, lovelace }) => ({
        campaignId: datum.campaignId,
        tokenName,
        milestoneNumber: datum.currentTranche + 1,
        lovelace,
        backerCount: datum.backers.length,
      }));
    },

    /** Refunds every backer of a campaign whose milestone deadline passed. Only the relayer signs. */
    async refundMissedDeadline(campaignId: string): Promise<{ txHash: string; milestoneNumber: number; payouts: Payout[] }> {
      const campaign = await findCampaign(fetcher, campaignId, await trustedKeys());
      const built = await buildRefundTx(await relayerContext(), { campaign, reason: "milestone-missed" });
      const tx = await relayer.signTx(built.unsignedTx, true);
      return {
        txHash: await submitter.submitTx(tx),
        milestoneNumber: campaign.datum.currentTranche + 1,
        payouts: built.payouts ?? [],
      };
    },

    /** The advisor registry as it is on chain. */
    async registry(): Promise<{ ref: string; datum: RegistryDatum }> {
      const { utxo, datum } = await findRegistry(fetcher);
      return { ref: `${utxo.input.txHash}#${utxo.input.outputIndex}`, datum };
    },

    /**
     * Builds a registry change for the admins to sign. The relayer pays the fee
     * and signs last, in submitWithWitnesses.
     */
    async prepareRegistryChange(change: RegistryChange): Promise<{ unsignedTx: string; validUntil: number }> {
      const registry = await findRegistry(fetcher);
      const next =
        change.kind === "add" ? withAdvisor(registry.datum, change.keyHash) : withoutAdvisor(registry.datum, change.keyHash);
      const validUntil = now() + 25 * 60 * 1000;
      const { unsignedTx } = await buildRegistryUpdateTx(await relayerContext(), {
        registry,
        next,
        signers: change.signers,
        note: `${change.kind} advisor ${change.keyHash}`,
        validUntil,
      });
      return { unsignedTx, validUntil };
    },

    /** Adds the admins' witness sets, signs with the relayer and sends. */
    async submitWithWitnesses(unsignedTx: string, witnessSets: string[]): Promise<{ txHash: string }> {
      const signed = await relayer.signTx(addWitnesses(unsignedTx, witnessSets), true);
      return { txHash: await submitter.submitTx(signed) };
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
