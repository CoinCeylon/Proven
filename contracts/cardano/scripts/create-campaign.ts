/**
 * Puts an app campaign on Preprod: mints its escrow (club and advisor sign)
 * and deploys its Midnight vote contract.
 *
 *   npm run create-campaign -- <slug> --goal <tADA> [--percents 30,40,30]
 *     [--funding +2h] [--deadlines +1d,+2d,+3d]
 *
 * Times are +<n>m, +<n>h, +<n>d from now, or a date such as 2027-02-10T18:00.
 * The slug must be the campaign id in Supabase. Wallets come from contracts/.env
 * (account 1 club, 2 advisor, 3 relayer). Set VOTE_SERVICE_URL and
 * VOTE_ADMIN_TOKEN to deploy the vote contract too.
 */
import {
  ESCROW_POLICY_ID,
  PROVEN_ADVISOR_PKHS,
  PROVEN_RELAYER_PKH,
  buildCreateCampaignTx,
  escrowAddress,
  escrowStatus,
} from "../src/index.ts";
import { ACCOUNTS, ADA, context, mnemonic, provider, role, signAndSubmit, waitForOutput } from "./wallets.ts";

const UNITS: Record<string, number> = { m: 60_000, h: 3_600_000, d: 86_400_000 };

function parseTime(text: string, now: number): number {
  const relative = /^\+(\d+)([mhd])$/.exec(text);
  if (relative) return now + Number(relative[1]) * UNITS[relative[2]];
  const time = Date.parse(text);
  if (Number.isNaN(time)) throw new Error(`Cannot read the time "${text}". Use +30m, +2h, +7d or a date.`);
  return time;
}

function parseArgs(argv: string[]) {
  const [slug, ...rest] = argv;
  const flags: Record<string, string> = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (!rest[i].startsWith("--") || rest[i + 1] === undefined) throw new Error(`Unexpected argument "${rest[i]}".`);
    flags[rest[i].slice(2)] = rest[i + 1];
  }
  if (!slug || !flags.goal) {
    throw new Error("Usage: npm run create-campaign -- <slug> --goal <tADA> [--percents 30,40,30] [--funding +2h] [--deadlines +1d,+2d,+3d]");
  }
  return { slug, flags };
}

async function deployVoteContract(slug: string): Promise<void> {
  const url = process.env.VOTE_SERVICE_URL?.replace(/\/$/, "");
  const token = process.env.VOTE_ADMIN_TOKEN;
  if (!url || !token) {
    console.log("  VOTE_SERVICE_URL or VOTE_ADMIN_TOKEN is not set. Deploy the vote contract with:");
    console.log(`  curl -X POST -H "x-admin-token: <token>" <vote service>/campaigns/${slug}/deploy`);
    return;
  }
  const res = await fetch(`${url}/campaigns/${encodeURIComponent(slug)}/deploy`, {
    method: "POST",
    headers: { "x-admin-token": token },
  });
  const body = (await res.json().catch(() => ({}))) as { contractAddress?: string; error?: string };
  if (!res.ok) throw new Error(`Vote service ${res.status}: ${body.error ?? "no details"}`);
  console.log(`  vote contract: ${body.contractAddress}`);
}

async function main(): Promise<void> {
  const { slug, flags } = parseArgs(process.argv.slice(2));
  // Supabase ids are lower-case words with dashes; Midnight ids are at most 64 characters.
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) {
    throw new Error("The slug must be 1 to 64 lower-case letters, digits or dashes.");
  }
  if (!mnemonic) throw new Error("Set cardano_mnemonic in contracts/.env.");

  const now = Date.now();
  const tranches = (flags.percents ?? "30,40,30").split(",").map(Number);
  const fundingDeadline = parseTime(flags.funding ?? "+2h", now);
  const deadlines = flags.deadlines
    ? flags.deadlines.split(",").map((text) => parseTime(text, now))
    : tranches.map((_, i) => fundingDeadline + (i + 1) * UNITS.d);
  const goal = BigInt(Math.round(Number(flags.goal) * Number(ADA)));

  const words = mnemonic.split(/\s+/);
  const club = await role("club", ACCOUNTS.club, words);
  const advisor = await role("advisor", ACCOUNTS.advisor, words);
  const relayer = await role("relayer", ACCOUNTS.relayer, words);
  if (relayer.pkh !== PROVEN_RELAYER_PKH || !PROVEN_ADVISOR_PKHS.includes(advisor.pkh)) {
    throw new Error("These wallets are not the trusted relayer and advisor in src/keys.ts, so the app would ignore the campaign.");
  }

  const existing = await escrowStatus(provider, slug);
  if (existing.open) {
    throw new Error(`Campaign ${slug} already has an escrow (token ${existing.campaign.tokenName}).`);
  }

  console.log(`Creating ${slug}: goal ${flags.goal} tADA, milestones ${tranches.join("/")}%`);
  console.log(`  funding closes ${new Date(fundingDeadline).toISOString()}`);
  deadlines.forEach((time, i) => console.log(`  milestone ${i + 1} due ${new Date(time).toISOString()}`));

  const created = await buildCreateCampaignTx(await context(club), {
    campaignId: slug,
    clubPkh: club.pkh,
    advisorPkh: advisor.pkh,
    relayerPkh: relayer.pkh,
    goal,
    fundingDeadline,
    tranches,
    deadlines,
  });
  const txHash = await signAndSubmit("create (club and advisor sign)", created.unsignedTx, [club, advisor]);
  await waitForOutput(escrowAddress(), txHash);

  console.log("\nMidnight vote contract");
  await deployVoteContract(slug);

  console.log("\nStore in Supabase:");
  console.log(`  escrow address: ${escrowAddress()}`);
  console.log(`  token name:     ${created.tokenName}`);
  console.log(`  policy id:      ${ESCROW_POLICY_ID}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
