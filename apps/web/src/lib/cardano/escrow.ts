import { blockfrostKey } from './config';
import { activeWallet } from './wallet';

export class ContributeError extends Error {}

/**
 * Pays `lovelace` into the campaign's escrow from the connected wallet and returns the tx hash.
 * The campaign is found on chain by its slug, so the escrow's datum must carry the app's campaign id.
 */
export async function contributeToCampaign(campaignId: string, lovelace: bigint): Promise<string> {
  const wallet = activeWallet();
  if (!wallet) throw new ContributeError('Connect your wallet first.');

  const [{ BlockfrostProvider }, escrow] = await Promise.all([import('@meshsdk/core'), import('@proven/escrow')]);
  const provider = new BlockfrostProvider(blockfrostKey);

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
      evaluator: provider,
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
  return wallet.submitTx(signed);
}

export function explorerTxUrl(txHash: string): string {
  return `https://preprod.cardanoscan.io/transaction/${txHash}`;
}
