import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-js';
import type { WitnessContext } from '@midnight-ntwrk/compact-runtime';
import path from 'node:path';

import { Contract, type Ledger } from './managed/vote/contract/index.js';

export { Contract, ledger, pureCircuits, VoteState, type Ledger } from './managed/vote/contract/index.js';

export type VotePrivateState = { readonly secretKey: Uint8Array };

export const witnesses = {
  localSecretKey: ({ privateState }: WitnessContext<Ledger, VotePrivateState>): [VotePrivateState, Uint8Array] => [
    privateState,
    privateState.secretKey,
  ],
  findBacker: ({ privateState, ledger }: WitnessContext<Ledger, VotePrivateState>, commitment: Uint8Array) => {
    const p = ledger.backers.findPathForLeaf(commitment);
    if (!p) throw new Error('This key is not a registered backer');
    return [privateState, p] as [VotePrivateState, typeof p];
  },
};

const currentDir = path.resolve(new URL(import.meta.url).pathname, '..');
export const voteZkConfigPath = path.resolve(currentDir, 'managed', 'vote');

export const CompiledVoteContract = CompiledContract.make('ProvenVote', Contract).pipe(
  CompiledContract.withWitnesses(witnesses as never),
  CompiledContract.withCompiledFileAssets(voteZkConfigPath),
);
