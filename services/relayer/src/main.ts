// Proven relayer (R1).
//
//   pnpm start watch                          # settle every closed vote, checking every RELAYER_INTERVAL_S seconds
//   pnpm start once                           # one pass, then exit
//   pnpm start open <campaign> <milestone>    # open the vote on Midnight, once the escrow can settle it
//   pnpm start close <campaign> <milestone>   # close the vote on Midnight now, then settle it
//   pnpm start check <campaign>               # where the escrow stands (for a milestone left pending)
//
// Env (see .env.example): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VOTE_SERVICE_URL, VOTE_ADMIN_TOKEN,
// RELAYER_CHAIN=dry-run|cardano and, for cardano, the CARDANO_* keys.
import { cardanoChain, dryRunChain, supabaseData, voteServiceClient } from './adapters.ts';
import { settle, tick, type Deps } from './relayer.ts';
import type { EscrowChain } from './types.ts';

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Set ${name} (see services/relayer/.env.example)`);
  return v;
}

const account = (name: string) => Number(process.env[name] ?? 0);

async function chainFromEnv(): Promise<EscrowChain> {
  const kind = process.env['RELAYER_CHAIN'] ?? 'dry-run';
  if (kind === 'dry-run') return dryRunChain();
  if (kind === 'cardano') {
    return cardanoChain({
      blockfrostKey: need('CARDANO_BLOCKFROST_KEY'),
      relayerMnemonic: need('CARDANO_RELAYER_MNEMONIC'),
      relayerAccount: account('CARDANO_RELAYER_ACCOUNT'),
      advisorMnemonic: process.env['CARDANO_ADVISOR_MNEMONIC'] || undefined,
      advisorAccount: account('CARDANO_ADVISOR_ACCOUNT'),
    });
  }
  throw new Error(`RELAYER_CHAIN=${kind} is unknown; use "dry-run" or "cardano"`);
}

const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);

async function deps(): Promise<Deps> {
  return {
    votes: voteServiceClient(need('VOTE_SERVICE_URL'), process.env['VOTE_ADMIN_TOKEN']),
    chain: await chainFromEnv(),
    data: supabaseData(need('SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY')),
    log,
  };
}

async function main(args: string[]) {
  const [cmd, campaignId, milestoneId] = args;
  const d = await deps();

  if (cmd === 'once') {
    const results = await tick(d);
    for (const [where, r] of results) log(`${where}: ${r instanceof Error ? `error: ${r.message}` : r.kind === 'skipped' ? `skipped (${r.reason})` : r.kind}`);
    if (results.size === 0) log('no milestones open for voting');
    return;
  }

  if (cmd === 'watch') {
    const every = Number(process.env['RELAYER_INTERVAL_S'] ?? 15) * 1000;
    log(`watching (chain: ${d.chain.name}, every ${every / 1000}s)`);
    for (;;) {
      await tick(d).catch((e) => log(`pass failed: ${e instanceof Error ? e.message : e}`));
      await new Promise((r) => setTimeout(r, every));
    }
  }

  if (cmd === 'check' && campaignId) {
    log(d.chain.status ? await d.chain.status(campaignId) : `${d.chain.name} cannot read the escrow`);
    return;
  }

  if ((cmd === 'open' || cmd === 'close') && campaignId && milestoneId) {
    const m = await d.data.milestone(campaignId, milestoneId);
    if (!m) throw new Error(`No milestone ${milestoneId} in campaign ${campaignId}`);

    if (cmd === 'open') {
      const problem = await d.chain.openVoteProblem?.(campaignId, m.number);
      if (problem) throw new Error(`Not opening the vote: ${problem}`);
      const status = await d.votes.open(campaignId, milestoneId);
      log(`opened ${campaignId}/${milestoneId} for ${status.backerCount} registered backers`);
      return;
    }

    const status = await d.votes.close(campaignId);
    log(`closed ${campaignId}: ${status.yesVotes} yes / ${status.noVotes} no → ${status.passed ? 'passed' : 'failed'}`);
    const outcome = await settle(d, m);
    log(`${campaignId}/${milestoneId}: ${outcome.kind === 'skipped' ? `skipped (${outcome.reason})` : outcome.kind}`);
    return;
  }

  console.log('Usage: pnpm start watch | once | open <campaign> <milestone> | close <campaign> <milestone> | check <campaign>');
  process.exitCode = 1;
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
