// Proven relayer (R1).
//
//   pnpm start watch                    # settle every closed vote, checking every RELAYER_INTERVAL_S seconds
//   pnpm start once                     # one pass, then exit
//   pnpm start close <campaign> <milestone>   # close the vote on Midnight now, then settle it
//
// Env (see .env.example): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VOTE_SERVICE_URL, VOTE_ADMIN_TOKEN,
// RELAYER_CHAIN=dry-run (the only option until the Cardano builders are plugged in).
import { dryRunChain, supabaseData, voteServiceClient } from './adapters.ts';
import { settle, tick, type Deps } from './relayer.ts';
import type { EscrowChain } from './types.ts';

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Set ${name} (see services/relayer/.env.example)`);
  return v;
}

function chainFromEnv(): EscrowChain {
  const kind = process.env['RELAYER_CHAIN'] ?? 'dry-run';
  if (kind === 'dry-run') return dryRunChain();
  throw new Error(`RELAYER_CHAIN=${kind} is not available yet; only "dry-run" until the Cardano builders land`);
}

const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);

function deps(): Deps {
  return {
    votes: voteServiceClient(need('VOTE_SERVICE_URL'), process.env['VOTE_ADMIN_TOKEN']),
    chain: chainFromEnv(),
    data: supabaseData(need('SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY')),
    log,
  };
}

async function main(args: string[]) {
  const [cmd, campaignId, milestoneId] = args;
  const d = deps();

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

  if (cmd === 'close' && campaignId && milestoneId) {
    const status = await d.votes.close(campaignId);
    log(`closed ${campaignId}: ${status.yesVotes} yes / ${status.noVotes} no → ${status.passed ? 'passed' : 'failed'}`);
    const outcome = await settle(d, { campaignId, milestoneId, number: 0 });
    log(`${campaignId}/${milestoneId}: ${outcome.kind === 'skipped' ? `skipped (${outcome.reason})` : outcome.kind}`);
    return;
  }

  console.log('Usage: pnpm start watch | once | close <campaign> <milestone>');
  process.exitCode = 1;
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
