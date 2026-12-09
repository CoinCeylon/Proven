# Midnight – private milestone vote

One backer, one vote per milestone, without revealing who voted which way.

- `contracts/vote.compact`: the Compact contract.
- `contracts/vote.ts`: the witnesses (the voter's secret key and their Merkle path) and the compiled contract.
- `src/test/vote.test.ts`: an end-to-end test on a local Midnight network.

## How it works

1. **Register:** after a backer's deposit is confirmed on Cardano, the organizer (the relayer, co-signed by the staff advisor) adds the backer's commitment `hash("proven:backer:", secretKey)` to a Merkle tree (`registerBacker`).
2. **Open:** the organizer opens a vote for a milestone (`openVote(milestoneId)`).
3. **Vote:** a backer proves, in zero knowledge, that their commitment is in the tree without revealing which one. They also burn a nullifier `hash("proven:nullifier:", secretKey, milestoneId)`, so a second vote on the same milestone fails (`castVote(approve)`).
4. **Close:** the organizer closes the vote. `passed` is true when at least 60% of all registered backers approved (`closeVote`).

The ledger then holds the team's `VoteResult`: `campaignId`, `milestoneId`, `yesVotes`, `noVotes` and `passed`. `proofRef` is the contract address.

**Privacy:** the public tally shows that someone voted yes or no, but not who.

**Trust:** the organizer key can register backers and open or close votes. It cannot see or change votes. Nothing on-chain forces a vote to close by a deadline yet.

## Run it

Requirements: Node 22.22 or newer (22 or 24, not 23), Docker (Docker Desktop or Colima), and Compact toolchain 0.36.1. To pin the toolchain, run `compact update 0.36.1`.

```bash
cd contracts/midnight
yarn install
yarn compile         # 4 circuits; castVote is k=14
yarn env:up          # local node, indexer and proof server
yarn wait:dust
yarn test:local      # 8 tests, about 4 minutes
yarn env:down        # always do this, or the old chain stalls next time
```

## Credits

The wallet, providers, config and DUST helper (`src/config.ts`, `src/providers.ts`, `src/wallet.ts`, `scripts/wait-for-dust.ts`), `compose.yml` and the test setup are adapted from [midnightntwrk/example-hello-world](https://github.com/midnightntwrk/example-hello-world) (Apache-2.0). The contract and the vote test are ours.
