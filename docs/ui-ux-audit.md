# Proven UI and UX audit

**7 December 2026**

Proven's strongest idea is that backers can see what a student club has promised, what it has delivered, and when funds can be released. The interface already has a distinct dark-green palette and a useful segmented milestone indicator. The main weakness is that money, evidence, status, and the next action compete for attention. Give those four elements a consistent reading order and resolve the demo's contradictory states before refining individual screens.

## Review scope

Reviewed the React app across its 13 user-facing route patterns, with both Votes entry points and an invalid backing link. Captured Chrome screens at 390 × 844 and 1440 × 900, checked initial page reflow at 320 px, and inspected the fixed action bar at 820 × 700. Cross-checked the implementation, demo data, and bundled eight-screen design export. All 12 existing tests passed. The review covers the local demo, with keyboard and screen-reader verification planned before claiming WCAG conformance.

- [Mobile baseline](ui-audit/mobile-baseline.jpg)
- [Desktop baseline](ui-audit/desktop-baseline.jpg)
- [Route definitions](../apps/web/src/App.tsx) and [existing flow tests](../apps/web/src/test/app.test.tsx)

## Priority findings

### P0 — Trust and correctness

- **Demo actions read as real transactions.** Backing reports funds locked on Cardano after a timer, the vote displays a proof generated from a random ID, and the event QR is a fixed illustration. The password entered in the demo sign-in is unused by the sign-in action. Add clear demo labeling where people commit to an action or see a receipt. Make persona entry the dedicated demo sign-in and hide the QR action until it can open a valid destination. Show transaction and privacy claims only when the underlying integration can substantiate them. [Backing flow](../apps/web/src/screens/BackProjectScreen.tsx#L32) · [Demo sign-in](../apps/web/src/screens/SignInScreen.tsx#L46) · [Demo state](../apps/web/src/state/AppStateContext.tsx#L176)
- **Links and status can point to the wrong milestone.** The seeded Updates item says “Vote open: Milestone 2” and opens the Milestone 1 ballot. Updates also shows Milestone 1 as released while Campaign shows it as voting. An invalid backing link displays the first campaign, and the vote screen substitutes a sample tally when the selected milestone has no tally. Use consistent campaign and milestone IDs, show an unavailable state for invalid links, and derive labels and allowed actions from a shared lifecycle. [Updates data](../apps/web/src/data/mockData.ts#L390) · [Backing route](../apps/web/src/screens/BackProjectScreen.tsx#L14) · [Voting route](../apps/web/src/screens/MilestoneVoteScreen.tsx#L30)
- **Role and approval cues imply controls the demo lacks.** The default Backer can open Auditor access by URL. A locked milestone can show sample receipts and an active “Open vote” action beside “Pending signature.” Clarify the intended permission matrix, gate actions in the demo accordingly, and tie evidence and approvals to the selected milestone. The production equivalents depend on authenticated authorization and actual evidence storage and verification. [Routes](../apps/web/src/App.tsx#L18) · [Evidence initialization](../apps/web/src/screens/SubmitMilestoneScreen.tsx#L28) · [Vote-opening action](../apps/web/src/screens/SubmitMilestoneScreen.tsx#L92)

### P1 — Navigation, decisions, and accessibility

- **Discover hides the product's differentiator.** Similar-looking cards show milestone segments beside the amount raised, which makes it easy to read milestone allocation as funding progress. Campaign cards need a one-line outcome, clearly labeled funding progress, and a separate “Next milestone” line. Keep the amount, deadline, club, and next action in the same places across cards. Add a result count and a reset action for filtered empty states. [Discover cards](../apps/web/src/screens/DiscoverScreen.tsx#L126)
- **Campaign puts money in several places.** On desktop, funding status and backing sit in separate right-column panels. On mobile, the fixed CTA has little funding context. Combine the funding goal, escrow status, deadline, and primary backing CTA into one summary. Make the milestone timeline the main content and keep script addresses and network details in a clearly labeled disclosure. [Campaign layout](../apps/web/src/screens/CampaignScreen.tsx#L54) · [Campaign actions](../apps/web/src/screens/CampaignScreen.tsx#L231)
- **Votes and evidence need clearer decision context.** The main Votes link opens a selected ballot and removes the mobile primary navigation. “Inspect files” exposes file names and fingerprints, but offers no way to review the actual files. Make Votes a queue of actionable ballots and past decisions. Put the deadline, eligibility, threshold, release amount, and available evidence before the decision. Give evidence files a preview or download when available and explain unavailable files. [Vote route](../apps/web/src/App.tsx#L27) · [Evidence details](../apps/web/src/screens/MilestoneVoteScreen.tsx#L95)
- **The sticky footer obscures controls at tablet width.** At 820 × 700, the fixed “Open vote for backers” bar overlaps the 3-, 5-, and 7-day choices even at the bottom of the scroll range. The shell reserves mobile footer space below 768 px, while the action bar remains fixed below 1024 px. Use one shared layout rule and reserve space for the actual bar, including when zoomed or when text wraps. [Shell spacing](../apps/web/src/components/AppShell.tsx#L75) · [Fixed action bar](../apps/web/src/components/StickyActionBar.tsx#L3)
- **Consequential actions have shallow recovery states.** Backing defaults to Rs 5,000 and Lace, then completes locally on confirm. Voting starts immediately on selecting Approve or Reject. Add explicit review of campaign, amount, wallet, and outcome before backing, and clear choice review before casting a vote. Preserve entered values on failure. Design pending, canceled, retryable error, and confirmed states for backing, voting, and refunds. [Backing confirmation](../apps/web/src/screens/BackProjectScreen.tsx#L32) · [Vote action](../apps/web/src/screens/MilestoneVoteScreen.tsx#L49) · [Refund action](../apps/web/src/screens/UpdatesScreen.tsx#L132)

### P2 — Visual polish and secondary screens

- **Panel and pill styles flatten the hierarchy.** The same dark surface and large radius wrap campaign cards, summaries, form sections, and milestone rows. Use a bordered surface for a distinct project or actionable summary. Use dividers for lists and timelines. Reserve pills for compact status and selected filters. Retain the Hanken Grotesk and IBM Plex Mono pairing, with mono confined to identifiers. [Design tokens](../apps/web/src/styles/tokens.css) · [Bundled Discover design](../Proven%20%E2%80%93%208%20App%20Screens-project/Main.dc.html)
- **Dashboard, Backed, and Updates overlap.** Put the role's actionable queue first on Dashboard, then its portfolio or summary. Let Backed focus on deposits and what happens next. Group Updates by time and give alerts explicit actions such as “Review milestone.” Keep the club's delivered record and add a clear current-project path from Club Record. [Dashboard](../apps/web/src/screens/DashboardScreen.tsx#L53) · [Updates](../apps/web/src/screens/UpdatesScreen.tsx#L82) · [Club record](../apps/web/src/screens/ClubRecordScreen.tsx#L117)
- **Creation, Profile, and Auditor need purpose-built layouts.** Use visible labels for milestone fields, date inputs and validation, per-milestone LKR amounts, and a way to remove an added milestone. In Profile, show wallet provider and connection status together with plainly labeled notification settings. In Auditor, distinguish the scope of CSV export from the active search, show a clear empty result, and label the print-based PDF action “Print or save PDF.” [Campaign builder](../apps/web/src/screens/CreateCampaignScreen.tsx#L240) · [Profile](../apps/web/src/screens/ProfileScreen.tsx#L90) · [Audit exports](../apps/web/src/screens/AuditorScreen.tsx#L30)

## Proposed design direction

Keep the dark-green brand and make the milestone timeline Proven's signature. Each row should answer what the club will deliver, how much funding the milestone controls, when it is due, and whether it needs the user to act. Use quieter backgrounds for supporting content and let status text and actions carry the contrast.

- Use `#0E140F` for the canvas, `#17201A` for panels, `#EEF3EA` for primary text, `#A2B0A4` for secondary text, `#C9F26B` for primary actions, and `#F4B942` for pending action. Keep existing semantic danger, success, and privacy variants. Check rendered combinations before adopting tokens.
- Set a common type scale with 32–40 px page titles, 20–24 px section titles, 16 px body text, and 13–14 px metadata. Use tabular figures and a consistent LKR format. Standardize spacing to 4, 8, 12, 16, 24, 32, and 48 px, with 12–16 px container radii.
- On desktop, align the campaign heading, timeline, and funding summary to one content grid. On mobile, keep the same reading order with a compact summary above milestones and a single bottom action that leaves the content reachable.
- Lead with language people can act on, such as “Review evidence,” “Voting closes 15 January,” and “Funds released.” Put contract addresses and fingerprints behind “Verification details.”

## Implementation plan

### 1. Make the demo internally consistent

Define the lifecycle and role matrix with the team. Cover funding open or closed, evidence missing or submitted, advisor approval pending or signed, ballot open or closed, and release or refund outcomes. Align fixtures, route parameters, labels, and action eligibility. Add demo indicators, missing-record views, and a real Votes index. Fix the tablet footer overlap in this pass.

**Accept when** the same milestone and status appear on Campaign, Votes, Dashboard, and Updates, missing IDs resolve safely, and the vote-duration controls remain usable at 820 px.

### 2. Set shared styles and rebuild the main journeys

Extend the existing tokens and shell. Standardize page headers, buttons, field labels, status labels, and empty or error states. Refine Discover and Campaign first, then apply the components to Backing and Vote. Show separate funding and milestone progress, review details before submission, and clear receipts after completion.

**Accept when** a backer can identify the project, money at stake, current milestone, and next action from Campaign, then reach a backing or vote confirmation with the correct project and milestone visible throughout.

### 3. Apply the patterns to role workflows

Move next actions to the top of each role's Dashboard. Refine Updates, Backed, and Club Record. Rework campaign allocation fields, evidence and co-sign controls, wallet settings, and the audit table and exports. Use one complete demo journey for each role.

**Accept when** an officer can create a valid campaign and submit evidence, an advisor can find and review the requested milestone, an auditor can identify export scope, and a backer can find open votes and pending refunds.

### 4. Verify the release

Keep the existing flow tests green and add coverage for the identified regressions, including incorrect deep links and mismatched statuses. Check 320, 390, 820, 1024, and 1440 px, with short mobile heights, zoom, and a mobile software keyboard. Include empty search results, long names and values, interrupted submissions, and repeated actions.

Check against WCAG 2.2 AA for text and control contrast, reflow, keyboard focus, form errors, announcements, and pointer target size. Use 44 × 44 CSS px as Proven's touch design target. WCAG 2.2 AA sets a 24 × 24 CSS px minimum with exceptions. Verify timers and result changes with a keyboard and screen reader, and check that fixed UI never covers focused controls. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

**Accept when** each role's main journey passes at desktop and mobile widths, focus stays visible and returns after dialogs, errors are actionable, and the WCAG checks have documented results.
