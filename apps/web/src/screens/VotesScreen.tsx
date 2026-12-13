import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { formatRs } from '@/lib/format';
import { useAppState } from '@/state/useAppState';

export function VotesScreen() {
  const { campaigns } = useAppState();
  const ballots = campaigns.flatMap((campaign) =>
    campaign.milestones.flatMap((milestone) =>
      milestone.status === 'voting' && milestone.voteSummary
        ? [{ campaign, milestone, summary: milestone.voteSummary }]
        : [],
    ),
  );

  return (
    <AppShell title="Votes" showBottomNav>
      <div className="desktop-votes max-w-3xl">
        <h1 className="text-4xl font-extrabold tracking-tight">Votes</h1>
        <p className="mt-2 max-w-2xl text-base text-[var(--muted)]">
          Review milestone evidence and decide whether a project should receive its next payment.
        </p>

        <h2 className="mt-7 text-xl font-bold">Open ballots</h2>
        {ballots.length ? (
          <ul className="desktop-vote-list mt-3 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {ballots.map(({ campaign, milestone, summary }) => (
              <li key={milestone.id}>
                <Link
                  to={`/campaigns/${campaign.id}/milestones/${milestone.id}/vote`}
                  className="desktop-vote-row flex min-h-20 flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-4 hover:bg-[var(--surface)]"
                >
                  <div>
                    <div className="font-bold">{milestone.title}</div>
                    <div className="text-sm text-[var(--muted)]">{campaign.title}</div>
                  </div>
                  <div className="desktop-vote-status text-sm sm:text-right">
                    <div className="font-bold text-[var(--amber)]">
                      {summary.userVote ? 'Vote recorded' : summary.closesInLabel}
                    </div>
                    <div className="desktop-vote-amount text-[var(--muted)]">{formatRs(milestone.amountLkr)} at stake</div>
                  </div>
                  <span className="hidden rounded-lg border border-[var(--desktop-line)] px-3 py-2 text-sm font-bold text-[var(--lime)] lg:inline">
                    Review ballot
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl border border-[var(--border-subtle)] p-4 text-[var(--muted)]">
            No milestones are open for voting. Check Updates for new ballots.
          </p>
        )}
      </div>
    </AppShell>
  );
}
