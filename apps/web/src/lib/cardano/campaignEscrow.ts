// Puts a campaign on Cardano (issue #23). The escrow's create transaction needs the club's and the
// advisor's signatures: the treasurer builds and signs it first, the advisor co-signs and submits.
import type { Campaign, EscrowDraft } from '@/data/types';
import { connectWallet, signPartially, type Cip30Api } from '@/lib/cip30';
import { chainProvider } from './escrow';
import { getAdaRate, lkrToLovelace } from './price';
import { activeWallet, activeWalletName, connectCardanoWallet } from './wallet';

/** How long the advisor has to co-sign. Well inside Preprod's time horizon for scripts. */
export const CO_SIGN_WINDOW_MS = 12 * 60 * 60 * 1000;

export class EscrowError extends Error {}

/** The signed-in wallet, as Mesh (for UTxOs) and as raw CIP-30 (for a witness set on its own). */
async function wallets(): Promise<{ mesh: NonNullable<ReturnType<typeof activeWallet>>; api: Cip30Api }> {
  const name = activeWalletName() ?? 'lace';
  if (!activeWallet()) await connectCardanoWallet(name);
  return { mesh: activeWallet()!, api: await connectWallet(name) };
}

async function keyHashOf(addressBech32: string): Promise<string> {
  const { deserializeAddress } = await import('@meshsdk/core');
  return deserializeAddress(addressBech32).pubKeyHash;
}

/** What is missing before the treasurer can sign, or null. */
export function escrowSetupProblem(campaign: Campaign): string | null {
  if (!campaign.fundingDeadlineAt || campaign.milestones.some((m) => !m.deadlineAt)) {
    return 'This campaign has no saved deadlines. Create it again to put it on Cardano.';
  }
  if (campaign.fundingDeadlineAt <= Date.now()) return 'The funding deadline has passed. Create the campaign again.';
  return null;
}

/** Treasurer: builds the create transaction from the club wallet and signs it. Nothing is sent yet. */
export async function signClubEscrow(campaign: Campaign, advisorPkh: string): Promise<EscrowDraft> {
  const problem = escrowSetupProblem(campaign);
  if (problem) throw new EscrowError(problem);

  const escrow = await import('@proven/escrow');
  const { provider, evaluator } = await chainProvider();
  const { mesh, api } = await wallets();
  const { lkrPerAda } = await getAdaRate();
  const goalLovelace = lkrToLovelace(campaign.goalLkr, lkrPerAda);

  const registry = await escrow.findRegistry(provider);
  if (!registry.datum.advisors.includes(advisorPkh)) {
    throw new EscrowError("The advisor's wallet is not in the advisor registry yet. Ask a Proven admin to add it.");
  }
  const changeAddress = await mesh.getChangeAddress();
  const now = Date.now();
  const fundingDeadline = campaign.fundingDeadlineAt!;
  let built;
  try {
    built = await escrow.buildCreateCampaignTx(
      { fetcher: provider, evaluator, walletUtxos: await mesh.getUtxos(), changeAddress, now },
      {
        campaignId: campaign.id,
        clubPkh: await keyHashOf(changeAddress),
        advisorPkh,
        relayerPkh: registry.datum.relayer,
        goal: goalLovelace,
        fundingDeadline,
        tranches: campaign.milestones.map((m) => m.sharePercent),
        deadlines: campaign.milestones.map((m) => m.deadlineAt!),
        registry,
        validForMs: CO_SIGN_WINDOW_MS,
      },
    );
  } catch (e) {
    throw new EscrowError(e instanceof Error ? e.message : 'Could not build the escrow transaction.');
  }

  let clubWitness: string;
  try {
    clubWitness = await signPartially(api, built.unsignedTx);
  } catch {
    throw new EscrowError('The escrow was not signed in the wallet.');
  }
  return {
    clubPkh: await keyHashOf(changeAddress),
    advisorPkh,
    goalLovelace,
    tokenName: built.tokenName!,
    unsignedTx: built.unsignedTx,
    clubWitness,
    validUntil: Math.min(fundingDeadline, now + CO_SIGN_WINDOW_MS),
  };
}

/** Advisor: co-signs the club's transaction and sends it. Returns the tx hash and the escrow address. */
export async function coSignAndSubmit(draft: EscrowDraft): Promise<{ txHash: string; escrowAddress: string }> {
  if (draft.validUntil <= Date.now()) {
    throw new EscrowError('The club’s signature expired. Ask the treasurer to sign the escrow again.');
  }
  const escrow = await import('@proven/escrow');
  const { mesh, api } = await wallets();
  if ((await keyHashOf(await mesh.getChangeAddress())) !== draft.advisorPkh) {
    throw new EscrowError('Switch your wallet to the one you linked as advisor, then try again.');
  }
  let advisorWitness: string;
  try {
    advisorWitness = await signPartially(api, draft.unsignedTx);
  } catch {
    throw new EscrowError('The escrow was not signed in the wallet.');
  }
  const signed = escrow.addWitnesses(draft.unsignedTx, [draft.clubWitness, advisorWitness]);
  try {
    return { txHash: await api.submitTx(signed), escrowAddress: escrow.escrowAddress() };
  } catch (e) {
    const info = (e as { info?: string })?.info ?? (e instanceof Error ? e.message : '');
    throw new EscrowError(`Cardano refused the escrow transaction${info ? `: ${info}` : ''}.`);
  }
}
