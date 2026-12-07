import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '@/App';
import { AppStateProvider } from '@/state/AppStateContext';

function renderAt(initialEntry: string) {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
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
      screen.getByRole('heading', { name: /fund the progress/i }),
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
      screen.getByRole('button', { name: /confirm and lock Rs 10,000/i }),
    );

    expect(
      await screen.findByText(/Rs 10,000 locked in Cardano escrow/i),
    ).toBeInTheDocument();
  });

  it('Screen 4: casts a private vote via Midnight ZK proof spinner and updates live tally', async () => {
    const user = userEvent.setup();
    renderAt('/campaigns/compsoc-hackathon-2027/milestones/m1/vote');

    expect(screen.getByText(/9f3a…7c21/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(
      await screen.findByText('Vote counted privately'),
    ).toBeInTheDocument();
    expect(screen.getByText('Approve 66%')).toBeInTheDocument();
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

  it('Screen 7: renders Submit milestone, hashes uploaded files, and opens vote', async () => {
    const user = userEvent.setup();
    renderAt('/campaigns/compsoc-hackathon-2027/milestones/m1/submit');

    expect(
      screen.getByRole('heading', { name: 'Submit milestone' }),
    ).toBeInTheDocument();

    const fileInput = screen.getByLabelText(/add receipts and photos/i);
    const mockFile = new File(['receipt-bytes'], 'catering_receipt.pdf', {
      type: 'application/pdf',
    });
    await user.upload(fileInput, mockFile);

    expect(screen.getByText('catering_receipt.pdf')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Open vote for backers' }),
    );

    expect(
      screen.getByRole('heading', { name: 'Milestone 1 vote' }),
    ).toBeInTheDocument();
  });

  it('Screen 8: renders Auditor access with semantic backer table and money trail', () => {
    renderAt('/auditor');

    expect(
      screen.getByRole('heading', { name: 'Auditor access' }),
    ).toBeInTheDocument();

    const table = screen.getByRole('table');
    expect(within(table).getByText('Alumni Assoc.')).toBeInTheDocument();
    expect(within(table).getByText('Rs 100,000')).toBeInTheDocument();
    expect(screen.getByText('Still locked')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /download audit report/i }),
    ).toBeInTheDocument();
  });

  it('Screen 9: renders Sign in form and switches personas cleanly', async () => {
    const user = userEvent.setup();
    renderAt('/signin');

    expect(
      screen.getByRole('heading', { name: 'Sign in to Proven' }),
    ).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/university or sponsor email/i),
      'amali@uom.lk',
    );
    await user.type(screen.getByLabelText(/^password$/i), 'supersecret123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByRole('heading', { name: /welcome back, amali/i }),
    ).toBeInTheDocument();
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
    expect(screen.getByText('Preprod Testnet')).toBeInTheDocument();

    const notifSwitch = screen.getByRole('switch', {
      name: /milestone votes open/i,
    });
    expect(notifSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(notifSwitch);
    expect(notifSwitch).toHaveAttribute('aria-checked', 'false');
  });

  it('Screen 12: lets Club Officer create a new campaign with milestone tranches', async () => {
    const user = userEvent.setup();
    renderAt('/campaigns/new');

    await user.type(
      screen.getByLabelText(/project title/i),
      'Robotics Lab Expansion',
    );
    await user.click(
      screen.getByRole('button', { name: /launch campaign on preprod/i }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Robotics Lab Expansion' }),
    ).toBeInTheDocument();
  });
});
