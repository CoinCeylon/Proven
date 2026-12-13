import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Campaign } from '@/data/types';
import { formatRs } from '@/lib/format';
import { MilestoneBar } from './MilestoneBar';
import { Pagination } from './Pagination';

const CONTRIBUTIONS_PER_PAGE = 3;

/** The projects this person contributed to, a few at a time. */
export function ContributedProjects({ campaigns }: { campaigns: Campaign[] }) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(campaigns.length / CONTRIBUTIONS_PER_PAGE));
  const current = Math.min(page, pageCount);
  const shown = campaigns.slice((current - 1) * CONTRIBUTIONS_PER_PAGE, current * CONTRIBUTIONS_PER_PAGE);

  return (
    <section>
      <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">Your contributed projects</h2>
      {campaigns.length === 0 ? (
        <div className="proven-surface mt-3 rounded-[24px] p-6 text-center">
          <p className="text-[17px] font-extrabold">No contributions yet</p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] text-[var(--muted)]">
            When you contribute to a project, it shows up here with its milestones, so you can follow every payment.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[var(--lime)] px-5 text-[14px] font-extrabold text-[var(--lime-ink)]"
          >
            Discover projects
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-3 flex flex-col gap-3">
            {shown.map((campaign) => (
              <li key={campaign.id}>
                <article className="proven-surface proven-card-host rounded-[24px] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-[18px] font-extrabold">
                        <Link to={`/campaigns/${campaign.id}`} className="proven-card-link">
                          {campaign.title}
                        </Link>
                      </h3>
                      <p className="mt-0.5 text-[14px] text-[var(--muted)]">
                        {campaign.clubName} · Your contribution{' '}
                        <b className="text-[var(--text)]">{formatRs(campaign.userBackedLkr)}</b>
                      </p>
                    </div>
                    <span className="rounded-full bg-[var(--lime-tint)] px-3 py-1 text-[12px] font-bold text-[var(--lime)]">
                      Active
                    </span>
                  </div>
                  <MilestoneBar
                    milestones={campaign.milestones}
                    ariaLabel={`Milestones for ${campaign.title}`}
                    className="mt-3.5"
                  />
                </article>
              </li>
            ))}
          </ul>
          <Pagination page={current} pageCount={pageCount} onChange={setPage} label="Contributed projects pages" />
        </>
      )}
    </section>
  );
}
