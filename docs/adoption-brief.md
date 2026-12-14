# Proven: adoption brief

**Fund the progress, not the promise.** Crowdfunding for university clubs where backers' money waits in a Cardano escrow and is paid out one milestone at a time, only after the backers vote yes, in private on Midnight.

Team Genesis Block, University of Moratuwa · UniHack 2026 (CoinCeylon) · Live on Cardano Preprod: https://proven-mauve.vercel.app

---

## 1. Who it is for

| Who | What they need | What Proven gives them |
|---|---|---|
| **Club treasurers** (hackathons, competitions, research groups, outreach camps) | Raise money from more people than the usual few sponsors, and be believed | A public campaign with milestones; each payout comes with evidence the backers saw and approved |
| **Backers** (students, staff, alumni, small local sponsors) | Know the money is used as promised, and get it back if it is not | Money locked in an escrow nobody can take from; a private yes/no on each milestone; automatic refunds of what is left if a milestone fails |
| **Staff advisors** | Oversight without signing every expense by hand | Approve the campaign once, co-sign each milestone's evidence by its hash, in the app |
| **Faculty and student union finance offices** | An audit trail for money raised under the university's name | Every step is a public transaction; an auditor view shows the money trail |

The first users are clubs at the University of Moratuwa, where the team studies and already knows the clubs, the advisors and how money moves today.

## 2. The problem today

A club's fundraising usually goes into one person's account up front. Backers find out how it was spent, if at all, after the event. Staff sign-off on every expense is slow, so it gets skipped. Most backers give small amounts and never ask. The result: people give less, and good clubs pay for the few that misuse funds.

Proven changes what a backer is asked to trust. Instead of a person, they trust rules they can check: the escrow releases only a milestone's share, only after a vote, and refunds the rest when a milestone fails or its deadline passes.

## 3. Why blockchain, and why these two chains

- **Cardano holds the money.** The escrow is an Aiken validator. A release needs the relayer and the club's staff advisor; a refund can only pay the backers. Advisors must be on an on-chain registry that only the admins can change, in public. Nobody, including the Proven team, can move the money anywhere else.
- **Midnight keeps the vote private.** Backers vote with zero-knowledge proofs: anyone can check the count, nobody can see who voted what, and a nullifier stops double votes. In a small community where everyone knows the treasurer, a public vote would be a social vote, not an honest one.
- **Real, checkable proof.** A full campaign ran end to end on Preprod: created, backed, milestone 1 released to the club, milestone 2 rejected and refunded ([transactions in the README](../README.md#end-to-end-run-on-preprod)).

## 4. How adoption happens

**Phase 1: pilot (first semester).** 3–5 clubs at the University of Moratuwa with an event already planned, each with its staff advisor on board. Testnet first, then real money once audited (see section 7). The team runs the relayer and the vote service and onboards each club in person: wallet setup, the first campaign, the first evidence upload.

**Phase 2: the university.** Work with the student union and the finance office so Proven becomes an accepted way to raise money for student activities: advisors registered by the university, campaign approval matching the existing approval rules, and the auditor view used for the year-end report.

**Phase 3: other universities.** Each university runs its own advisor registry, so it controls who can approve campaigns without trusting another campus. Clubs that work across universities (inter-university hackathons, competitions) are the bridge.

**What makes it spread:** a backer who got a refund from a failed milestone, or watched a milestone pass with evidence attached, is the best advert. Every campaign page is public and shareable, and every milestone result reaches every backer.

## 5. Making wallets easy enough

Wallets are the biggest barrier, so the app is built to lower it:

- Sign in with a wallet only: no email, no password. The wallet signature opens a session that the server checks.
- One screen per step, plain language ("Contribute to this project", "Review evidence and vote"), readable light and dark themes, installable on a phone as a PWA.
- Amounts are shown in rupees as well as test ADA, because that is how students think about money.
- For the pilot, the team helps each first-time backer install Lace and get funded.

## 6. How Proven sustains itself

The costs are small: Cardano transaction fees, which are cents per payment, and hosting for the relayer, the vote service and the database, which costs a few dollars a month today on one server. Options, in order of preference:

1. **University or student-union funded**, as part of how student activities are administered. It replaces manual paperwork and gives the finance office an audit trail.
2. **A small fee on released milestones** (for example 1%), paid only when backers approve a payout, so Proven earns only when clubs deliver.
3. **Sponsored campaigns**: companies that already sponsor student events fund through Proven and get a public record of what their money paid for.

## 7. What must happen before real money

We are honest about what the prototype is:

- **Not audited, testnet only.** The escrow and the vote contract need a security audit before mainnet.
- **The relayer holds the advisor's signing key** so it can co-sign releases. Next: the advisor signs each release in their own wallet, as they already do for campaign creation.
- **The vote service builds the zero-knowledge proof**, so whoever runs it could link a vote to a voter. Next: build the proof on the voter's device.
- **Midnight runs as a standalone network on our server.** Next: Midnight's public network.
- **Amounts in rupees are converted at today's rate**, while the chain holds ADA. Clubs need a clear rule for price changes between pledge and payout.

The [README](../README.md#honest-limitations) lists every known gap.

## 8. How we will measure it

- Clubs running a campaign through Proven, and how many run a second one.
- Backers per campaign and repeat backers across campaigns.
- Share of milestones approved, rejected and refunded, and the time from evidence upload to payout.
- Advisor time per campaign, compared with today's manual sign-off.
- Wallet setup success rate for first-time backers, and where they drop off.

## 9. Team

Genesis Block, University of Moratuwa: Nimsara (Midnight, relayer, app data), Anjana (Cardano escrow, admin console), Trishan (web app).
