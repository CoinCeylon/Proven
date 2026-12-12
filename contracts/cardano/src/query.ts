import type { Asset, IFetcher, UTxO } from "@meshsdk/core";
import { ESCROW_POLICY_ID, NETWORK_ID, escrowAddress } from "./blueprint.ts";
import { datumFromCbor, milestoneDeadlinePassed, totalRaised, type EscrowDatum } from "./datum.ts";
import { PROVEN_KEYS, matchesKeys, type CampaignKeys } from "./keys.ts";

/** Escrow UTxO with its decoded datum. */
export interface CampaignUtxo {
  utxo: UTxO;
  datum: EscrowDatum;
  /** Campaign token name (hex). Policy id is ESCROW_POLICY_ID. */
  tokenName: string;
  /** Locked lovelace, deposit included. */
  lovelace: bigint;
}

export function lovelaceOf(amount: Asset[]): bigint {
  const entry = amount.find((asset) => asset.unit === "lovelace");
  return entry ? BigInt(entry.quantity) : 0n;
}

/** Copy of `amount` with new lovelace. */
export function withLovelace(amount: Asset[], lovelace: bigint): Asset[] {
  const others = amount.filter((asset) => asset.unit !== "lovelace");
  return [{ unit: "lovelace", quantity: lovelace.toString() }, ...others];
}

/** Full asset unit of a campaign token. */
export function campaignUnit(tokenName: string): string {
  return ESCROW_POLICY_ID + tokenName;
}

/** Null unless the UTxO holds exactly one campaign token and an escrow datum. */
export function toCampaignUtxo(utxo: UTxO, networkId: number = NETWORK_ID): CampaignUtxo | null {
  const tokens = utxo.output.amount.filter((asset) => asset.unit.startsWith(ESCROW_POLICY_ID));
  if (tokens.length !== 1 || tokens[0].quantity !== "1" || !utxo.output.plutusData) {
    return null;
  }
  try {
    return {
      utxo,
      datum: datumFromCbor(utxo.output.plutusData, networkId),
      tokenName: tokens[0].unit.slice(ESCROW_POLICY_ID.length),
      lovelace: lovelaceOf(utxo.output.amount),
    };
  } catch {
    return null;
  }
}

/** All campaigns at the escrow address. */
export async function listCampaigns(fetcher: IFetcher, networkId: number = NETWORK_ID): Promise<CampaignUtxo[]> {
  const utxos = await fetcher.fetchAddressUTxOs(escrowAddress(networkId));
  return utxos
    .map((utxo) => toCampaignUtxo(utxo, networkId))
    .filter((campaign): campaign is CampaignUtxo => campaign !== null);
}

/**
 * The campaign holding this token. Store the token name when the campaign is
 * created. Only campaigns that name the trusted keys count.
 */
export async function findCampaignByToken(
  fetcher: IFetcher,
  tokenName: string,
  expected: CampaignKeys = PROVEN_KEYS,
  networkId: number = NETWORK_ID
): Promise<CampaignUtxo> {
  // Blockfrost's asset-filtered endpoint lags behind, so filter here.
  const campaign = (await listCampaigns(fetcher, networkId)).find((found) => found.tokenName === tokenName);
  if (!campaign) {
    throw new Error(`No open campaign holds token ${tokenName}.`);
  }
  if (!matchesKeys(campaign.datum, expected)) {
    throw new Error(`The campaign with token ${tokenName} does not use the trusted relayer and advisor keys.`);
  }
  return campaign;
}

/**
 * Finds a campaign by slug. Anyone can mint a campaign with any keys, so only
 * campaigns that name the trusted relayer and advisor count (PROVEN_KEYS by
 * default). Throws unless exactly one matches.
 */
export async function findCampaign(
  fetcher: IFetcher,
  campaignId: string,
  expected: CampaignKeys = PROVEN_KEYS,
  networkId: number = NETWORK_ID
): Promise<CampaignUtxo> {
  const matches = await trustedCampaigns(fetcher, campaignId, expected, networkId);
  if (matches.length === 0) {
    throw new Error(`No escrow found for campaign "${campaignId}".`);
  }
  if (matches.length > 1) {
    throw new Error(`Found ${matches.length} escrows for campaign "${campaignId}". Look it up by token.`);
  }
  return matches[0];
}

async function trustedCampaigns(
  fetcher: IFetcher,
  campaignId: string,
  expected: CampaignKeys,
  networkId: number
): Promise<CampaignUtxo[]> {
  return (await listCampaigns(fetcher, networkId)).filter(
    ({ datum }) => datum.campaignId === campaignId && matchesKeys(datum, expected)
  );
}

/**
 * Trusted campaigns with backers that are past their current milestone
 * deadline. Anyone may refund them. One with no backers needs the club.
 */
export async function campaignsDueForRefund(
  fetcher: IFetcher,
  expected: CampaignKeys = PROVEN_KEYS,
  now: number = Date.now(),
  networkId: number = NETWORK_ID
): Promise<CampaignUtxo[]> {
  return (await listCampaigns(fetcher, networkId)).filter(
    ({ datum }) => matchesKeys(datum, expected) && totalRaised(datum) > 0n && milestoneDeadlinePassed(datum, now)
  );
}

export type EscrowStatus =
  | { open: true; campaign: CampaignUtxo; /** 1-based. */ waitingOn: number }
  | { open: false };

/** Where a campaign's escrow stands. Not open also covers one never created. */
export async function escrowStatus(
  fetcher: IFetcher,
  campaignId: string,
  expected: CampaignKeys = PROVEN_KEYS,
  networkId: number = NETWORK_ID
): Promise<EscrowStatus> {
  const matches = await trustedCampaigns(fetcher, campaignId, expected, networkId);
  if (matches.length === 0) return { open: false };
  if (matches.length > 1) {
    throw new Error(`Found ${matches.length} escrows for campaign "${campaignId}".`);
  }
  return { open: true, campaign: matches[0], waitingOn: matches[0].datum.currentTranche + 1 };
}

/** Polls until the tx is on chain. */
export async function waitForTx(
  fetcher: IFetcher,
  txHash: string,
  { attempts = 60, intervalMs = 5_000 } = {}
): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      if (await fetcher.fetchTxInfo(txHash)) {
        return;
      }
    } catch {
      // Not indexed yet.
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Timed out waiting for transaction ${txHash}.`);
}

export function explorerTxUrl(txHash: string): string {
  return `https://preprod.cardanoscan.io/transaction/${txHash}`;
}
