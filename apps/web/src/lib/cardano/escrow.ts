import { blockfrostKey, cardanoProvider, koiosToken } from './config';
import { activeWallet } from './wallet';

export class ContributeError extends Error {}

/** Reads Preprod. Blockfrost also evaluates scripts; with Koios, Mesh's built-in evaluator does it. */
export async function chainProvider() {
  const mesh = await import('@meshsdk/core');
  const provider = cardanoProvider === 'blockfrost'
    ? new mesh.BlockfrostProvider(blockfrostKey)
    : koiosToken
      ? new mesh.KoiosProvider('preprod', koiosToken)
      : new mesh.KoiosProvider('https://preprod.koios.rest/api/v1');
  return { provider, evaluator: cardanoProvider === 'blockfrost' ? provider : undefined };
}

/**
 * Pays `lovelace` into the campaign's escrow from the connected wallet and returns the tx hash.
 * The campaign is found on chain by its slug, so the escrow's datum must carry the app's campaign id.
 */
export async function contributeToCampaign(campaignId: string, lovelace: bigint): Promise<string> {
  const wallet = activeWallet();
  if (!wallet) throw new ContributeError('Connect your wallet first.');

  const escrow = await import('@proven/escrow');
  const { provider, evaluator } = await chainProvider();

  let campaign;
  try {
    campaign = await escrow.findCampaign(provider, campaignId);
  } catch {
    throw new ContributeError('This campaign has no escrow on Preprod yet, so it cannot take real payments.');
  }

  const problem = escrow.contributionProblem(campaign.datum, lovelace);
  if (problem) throw new ContributeError(problem);

  const backerAddress = await wallet.getChangeAddress();
  const { unsignedTx } = await escrow.buildContributeTx(
    {
      fetcher: provider,
      evaluator,
      walletUtxos: await wallet.getUtxos(),
      changeAddress: backerAddress,
    },
    { campaign, backerAddress, lovelace },
  );

  let signed: string;
  try {
    signed = await wallet.signTx(unsignedTx, true);
  } catch {
    throw new ContributeError('The payment was not signed in the wallet.');
  }
  try {
    return await wallet.submitTx(signed);
  } catch (e) {
    // Every payment spends the campaign's one escrow output. If another backer's payment spent it first,
    // ours is refused; nothing left the wallet, and a new try builds on the new output.
    const now = await escrow.findCampaign(provider, campaignId).catch(() => null);
    const sameOutput = now?.utxo.input.txHash === campaign.utxo.input.txHash && now?.utxo.input.outputIndex === campaign.utxo.input.outputIndex;
    if (now && !sameOutput) {
      throw new ContributeError('Someone else paid into this campaign at the same moment. Nothing left your wallet. Please try again.');
    }
    throw new ContributeError(`The network refused the payment: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export function explorerTxUrl(txHash: string): string {
  return `https://preprod.cardanoscan.io/transaction/${txHash}`;
}
