import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '@/App';
import { AppStateProvider } from '@/state/AppStateContext';

function renderAt(initialEntry: string, nextPath?: string) {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        {nextPath ? <Link to={nextPath}>Open test destination</Link> : null}
        <AppRoutes />
      </MemoryRouter>
    </AppStateProvider>,
  );
}

describe('Proven Web Application', () => {
  it('Screen 1: renders Discover with search and category filtering', async () => {
    const user = userEvent.setup();
    renderAt('/');

    expect(
      screen.getByRole('heading', { name: /discover student projects/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('CompSoc Hackathon Night 2027')).toBeInTheDocument();
    expect(screen.getByText('Solar Boat – Inter-Uni Race')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Research' }));
    expect(screen.getByText('Sinhala Speech Dataset')).toBeInTheDocument();
    expect(
      screen.queryByText('CompSoc Hackathon Night 2027'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All' }));
    const search = screen.getByRole('searchbox', {
      name: /search clubs and projects/i,
    });
    await user.type(search, 'Solar');
    expect(screen.getByText('Solar Boat – Inter-Uni Race')).toBeInTheDocument();
    expect(
      screen.queryByText('CompSoc Hackathon Night 2027'),
    ).not.toBeInTheDocument();
  });

  it('Screen 2: renders Campaign progress, milestones, and navigates to Back', () => {
    renderAt('/campaigns/compsoc-hackathon-2027');

    expect(
      screen.getByRole('heading', { name: 'CompSoc Hackathon Night 2027' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: /funded 68 percent/i }),
    ).toHaveAttribute('value', '68');
    expect(screen.getByText('Venue booked')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back this project' })).toHaveAttribute(
      'href',
      '/campaigns/compsoc-hackathon-2027/back',
    );
  });

  it('Screen 3: allows selecting preset amount, wallet method, and locking funds', async () => {
    const user = userEvent.setup();
    renderAt('/campaigns/compsoc-hackathon-2027/back');

    await user.click(screen.getByRole('button', { name: '10,000' }));
    await user.click(screen.getByLabelText(/campus wallet/i));
    await user.click(
      screen.getByRole('button', { name: /simulate backing Rs 10,000/i }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Demo backing recorded' }),
    ).toBeInTheDocument();
  });

  it('Screen 4: reviews and records a demo vote', async () => {
    const user = userEvent.setup();
    renderAt('/campaigns/compsoc-hackathon-2027/milestones/m1/vote');

    expect(screen.getByText(/9f3a…7c21/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(screen.getByText('Approve 64%')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cast demo vote' }));

    expect(
      await screen.findByText('Demo vote recorded'),
    ).toBeInTheDocument();
    expect(screen.getByText('Approve 66%')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Back to Updates' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.queryByRole('link', { name: /review ballot/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Claim Rs 2,500' })).toBeInTheDocument();
  });

  it('Screen 5: displays Updates feed, supports filtering, and lets the backer claim a refund', async () => {
    const user = userEvent.setup();
    renderAt('/updates');

    expect(screen.getByRole('heading', { name: 'Updates' })).toBeInTheDocument();
    const claimBtn = screen.getByRole('button', { name: 'Claim Rs 2,500' });
    await user.click(claimBtn);

    expect(screen.getByText('Claimed Rs 2,500')).toBeInTheDocument();
  });

  it('Screen 6: displays Club record with 3 of 3 delivered and past projects', () => {
    renderAt('/clubs/compsoc');

    expect(screen.getByRole('heading', { name: 'CompSoc' })).toBeInTheDocument();
    expect(screen.getByText('3 of 3')).toBeInTheDocument();
    expect(screen.getByText('Code Camp 2026')).toBeInTheDocument();
    expect(screen.getByText('Lab Server Fund')).toBeInTheDocument();
  });

  it('shows campaign links belonging to the selected club', () => {
    renderAt('/clubs/engsoc');
    expect(screen.getByRole('heading', { name: 'Engineering Society' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /solar boat – inter-uni race/i })).toHaveAttribute(
      'href', '/campaigns/solar-boat-race',
    );
    expect(screen.queryByRole('link', { name: /compsoc hackathon/i })).not.toBeInTheDocument();
  });

  it('Screen 7: saves evidence, gets advisor approval, and opens the matching ballot', async () => {
    const user = userEvent.setup();
    renderAt('/signin', '/campaigns/compsoc-hackathon-2027/milestones/m2/submit');
    await user.click(screen.getByRole('button', { name: /nethmi silva/i }));
    await user.click(screen.getByRole('link', { name: 'Open test destination' }));
    expect(screen.getByRole('heading', { name: 'Submit milestone' })).toBeInTheDocument();
    expect(screen.queryByText('venue_invoice.pdf')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save evidence for advisor' })).toBeDisabled();

    const fileInput = screen.getByLabelText(/add receipts and photos/i);
    const mockFile = new File(['receipt-bytes'], 'catering_receipt.pdf', {
      type: 'application/pdf',
    });
    await user.upload(fileInput, mockFile);

    expect(screen.getByText('catering_receipt.pdf')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save evidence for advisor' }));
    expect(screen.getByText('Evidence saved for advisor review.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Staff Advisor' }));
    const evidence = screen.getByText('Milestone 2: Event held').closest('li')!;
    await user.click(within(evidence).getByText('Review evidence files'));
    expect(within(evidence).getByRole('button', { name: 'Download catering_receipt.pdf' })).toBeInTheDocument();
    await user.click(within(evidence).getByRole('button', { name: 'Co-sign evidence' }));

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Club Treasurer' }));
    await user.click(screen.getByRole('link', { name: 'Open test destination' }));
    await user.click(screen.getByRole('button', { name: 'Open vote for backers' }));

    expect(screen.getByRole('heading', { name: 'Milestone 2 vote' })).toBeInTheDocument();
    expect(screen.getByText('Approve 0%')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Inspect files' }));
    expect(screen.getByRole('button', { name: 'Download catering_receipt.pdf' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Updates' }));
    expect(screen.getByRole('link', { name: 'Review ballot for Vote open: Milestone 2' })).toHaveAttribute(
      'href', '/campaigns/compsoc-hackathon-2027/milestones/m2/vote',
    );
  });

  it('Screen 8: renders Auditor access with semantic backer table and money trail', async () => {
    const user = userEvent.setup();
    renderAt('/signin', '/auditor');
    await user.click(screen.getByRole('button', { name: /dilhani jayawardena/i }));
    await user.click(screen.getByRole('link', { name: 'Open test destination' }));

    expect(
      screen.getByRole('heading', { name: 'Auditor access' }),
    ).toBeInTheDocument();

    const table = screen.getByRole('table');
    expect(within(table).getByText('Alumni Assoc.')).toBeInTheDocument();
    expect(within(table).getByText('Rs 100,000')).toBeInTheDocument();
    expect(screen.getByText('Still locked')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /print or save pdf/i }),
    ).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Filter backers' }), 'no matching record');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 0 of 5 ledger rows');
    expect(within(table).getByText('No ledger rows match this filter.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filter' }));
    expect(within(table).getByText('Alumni Assoc.')).toBeInTheDocument();
  });

  it('Screen 9: chooses a sample account without requesting credentials', async () => {
    const user = userEvent.setup();
    renderAt('/signin');
    expect(screen.getByRole('heading', { name: 'Choose a demo account' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: /kavindu perera/i }));
    expect(await screen.findByRole('heading', { name: /welcome back, kavindu/i })).toBeInTheDocument();
  });

  it('Screen 10: renders role-aware Dashboard and Advisor signature queue', async () => {
    const user = userEvent.setup();
    renderAt('/signin');

    await user.click(
      screen.getByRole('button', { name: /dr\. roshan fernando/i }),
    );

    expect(
      await screen.findByRole('heading', { name: /welcome back, dr\./i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /advisor signature queue/i }),
    ).toBeInTheDocument();
  });

  it('Screen 11: renders Profile & Wallet with notification toggles', async () => {
    const user = userEvent.setup();
    renderAt('/profile');

    expect(
      screen.getByRole('heading', { name: 'Kavindu Perera' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Demo wallet')).toBeInTheDocument();

    const notifSwitch = screen.getByRole('switch', {
      name: /milestone votes open/i,
    });
    expect(notifSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(notifSwitch);
    expect(notifSwitch).toHaveAttribute('aria-checked', 'false');
  });

  it('Screen 12: lets Club Officer create a new campaign with milestone tranches', async () => {
    const user = userEvent.setup();
    renderAt('/signin', '/campaigns/new');
    await user.click(screen.getByRole('button', { name: /nethmi silva/i }));
    await user.click(screen.getByRole('link', { name: 'Open test destination' }));

    await user.type(
      screen.getByLabelText(/project title/i),
      'Robotics Lab Expansion',
    );
    await user.click(
      screen.getByRole('button', { name: /send to advisor/i }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Robotics Lab Expansion' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Waiting for advisor approval')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back this project' })).not.toBeInTheDocument();

    // The advisor approves it in the Approvals tab, and then it can be backed.
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Staff Advisor' }));
    await user.click(screen.getAllByRole('link', { name: /approvals/i })[0]);
    const card = screen.getByRole('link', { name: 'Robotics Lab Expansion' }).closest('li')!;
    await user.click(within(card).getByRole('button', { name: 'Approve and publish' }));
    expect(screen.queryByRole('link', { name: 'Robotics Lab Expansion' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Backer' }));
    await user.click(screen.getByRole('link', { name: 'Discover' }));
    await user.click(screen.getByRole('link', { name: /robotics lab expansion/i }));
    expect(screen.getByRole('link', { name: 'Back this project' })).toBeInTheDocument();
  });

  it('hides a campaign waiting for its advisor from backers', () => {
    renderAt('/');
    expect(screen.queryByText('Code Camp for Rural Schools')).not.toBeInTheDocument();
  });

  it('lets the advisor reject a campaign only with a reason', async () => {
    const user = userEvent.setup();
    renderAt('/signin', '/approvals');
    await user.click(screen.getByRole('button', { name: /roshan fernando/i }));
    await user.click(screen.getByRole('link', { name: 'Open test destination' }));
    expect(screen.getByRole('heading', { name: 'Approvals' })).toBeInTheDocument();

    const card = screen.getByRole('link', { name: 'Code Camp for Rural Schools' }).closest('li')!;
    await user.click(within(card).getByRole('button', { name: 'Reject…' }));
    await user.click(within(card).getByRole('button', { name: 'Reject campaign' }));
    expect(screen.getByRole('link', { name: 'Code Camp for Rural Schools' })).toBeInTheDocument();

    await user.type(within(card).getByLabelText('Reason for the club'), 'Add a quote for the laptops.');
    await user.click(within(card).getByRole('button', { name: 'Reject campaign' }));
    expect(screen.getByText('No campaigns waiting for you.')).toBeInTheDocument();
    expect(screen.getByText('“Add a quote for the laptops.”')).toBeInTheDocument();
  });
  it('balances milestone shares and reconciles displayed payments to the funding goal', async () => {
    const user = userEvent.setup();
    renderAt('/signin', '/campaigns/new');
    await user.click(screen.getByRole('button', { name: /nethmi silva/i }));
    await user.click(screen.getByRole('link', { name: 'Open test destination' }));

    await user.type(screen.getByLabelText('Project title'), 'Campus workshop');
    await user.click(screen.getByRole('button', { name: 'Add milestone' }));
    expect(screen.getByRole('group', { name: 'Milestone 4' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove milestone 4' }));

    const goal = screen.getByRole('spinbutton', { name: 'Funding goal (LKR)' });
    await user.clear(goal);
    await user.type(goal, '10001');
    const share = within(screen.getByRole('group', { name: 'Milestone 1' })).getByRole('spinbutton', { name: 'Share (%)' });
    await user.clear(share);
    await user.type(share, '29');
    await user.click(screen.getByRole('button', { name: 'Send to advisor' }));
    expect(screen.getByRole('status')).toHaveTextContent('1% left to allocate');
    expect(share).toHaveFocus();

    await user.clear(share);
    await user.type(share, '30');
    await user.click(screen.getByRole('button', { name: 'Send to advisor' }));
    expect(await screen.findByRole('heading', { name: 'Campus workshop' })).toBeInTheDocument();
    expect(screen.getAllByText('Rs 3,000')).toHaveLength(2);
    expect(screen.getByText('Rs 4,001')).toBeInTheDocument();
  });

  it('shows the Votes queue and keeps the update and ballot on the same milestone', async () => {
    const user = userEvent.setup();
    renderAt('/votes');
    expect(screen.getByRole('heading', { name: 'Open ballots' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Updates' }));
    await user.click(screen.getByRole('link', { name: 'Review ballot for Vote open: Milestone 1' }));
    expect(screen.getByRole('heading', { name: 'Milestone 1 vote' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Venue booked' })).toBeInTheDocument();
  });

  it.each([
    ['/campaigns/missing/back', 'Campaign unavailable'],
    ['/campaigns/compsoc-hackathon-2027/milestones/missing/vote', 'Milestone unavailable'],
    ['/campaigns/compsoc-hackathon-2027/milestones/m2/vote', 'Voting is unavailable'],
    ['/auditor', 'This page requires a different role'],
  ])('resolves %s safely', (path, heading) => {
    renderAt(path);
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });
});
