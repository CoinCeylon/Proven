import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { resetAdminMock } from '@/lib/adminData';
import { AppStateProvider } from '@/state/AppStateContext';

function renderAt(path: string) {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppStateProvider>,
  );
}

async function switchTo(user: ReturnType<typeof userEvent.setup>, role: string) {
  await user.click(screen.getByRole('button', { name: /account menu/i }));
  await user.click(screen.getByRole('button', { name: role }));
}

// The advisors list comes before the people list, so the first match is the advisor row.
const rowOf = (text: string) => screen.getAllByText(text)[0].closest('tr')!;

describe('Admin console (preview data)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAdminMock();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('shows admins, and only admins, a way into the admin panel beside the account menu', async () => {
    // A wide screen: the account menu sits in the top bar.
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const user = userEvent.setup();
    renderAt('/');
    expect(screen.queryByRole('link', { name: 'Access admin panel' })).not.toBeInTheDocument();

    await switchTo(user, 'Proven Admin');
    // The top bar and the dashboard card.
    const links = screen.getAllByRole('link', { name: 'Access admin panel' });
    expect(links).toHaveLength(2);

    await user.click(links[0]);
    expect(screen.getByRole('heading', { level: 1, name: 'Admin panel' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Access admin panel' })).not.toBeInTheDocument();
  });

  it('hides the admin pages from a signed-in non-admin and says so', async () => {
    const user = userEvent.setup();
    renderAt('/admin');
    expect(screen.getByRole('heading', { level: 1, name: 'Admin panel' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'This account is not an admin' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Campaigns and milestones' })).not.toBeInTheDocument();
    expect(screen.queryByText('Online')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Proven\s*Admin$/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Login as admin' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('asks a signed-out visitor to log in as admin', () => {
    vi.stubEnv('VITE_TEST_ACCOUNTS', '');
    renderAt('/admin');
    expect(screen.getByRole('heading', { name: 'Admin access' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Login as admin' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Campaigns and milestones' })).not.toBeInTheDocument();
  });

  it('puts the admin menu in the navigation on the admin pages', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await switchTo(user, 'Proven Admin');
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Advisors' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Activity' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Discover' })).not.toBeInTheDocument();
    await user.click(within(nav).getByRole('link', { name: 'Exit admin' }));
    expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Discover' })).toBeInTheDocument();
  });

  it('shows health and the campaigns to the admin', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await switchTo(user, 'Proven Admin');
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Admin panel' })).toBeInTheDocument();
    expect(screen.getByText('Preview data.')).toBeInTheDocument();
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Needs attention' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Campaigns and milestones' })).toBeInTheDocument();
  });

  it('searches, filters, sorts and expands the campaigns', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await switchTo(user, 'Proven Admin');
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));

    const section = screen.getByRole('region', { name: 'Campaigns and milestones' });
    // Campaign rows only: the header row has no link, and closed milestone rows are hidden.
    const titles = () =>
      within(section)
        .getAllByRole('row')
        .flatMap((row) => within(row).queryAllByRole('link').slice(0, 1))
        .map((link) => link.textContent);
    // Newest update first by default: the CompSoc vote opened most recently.
    expect(titles()).toEqual([
      'CompSoc Hackathon Night 2027',
      'Solar Boat – Inter-Uni Race',
      'Sinhala Speech Dataset',
      'Code Camp for Rural Schools',
    ]);

    await user.click(within(section).getByRole('button', { name: 'Campaign' }));
    expect(within(section).getByRole('columnheader', { name: 'Campaign' })).toHaveAttribute('aria-sort', 'ascending');
    expect(titles()[0]).toBe('Code Camp for Rural Schools');

    await user.selectOptions(within(section).getByLabelText('Filter by stage'), 'Voting');
    expect(titles()).toEqual(['CompSoc Hackathon Night 2027']);

    await user.selectOptions(within(section).getByLabelText('Filter by stage'), 'all');
    await user.type(within(section).getByPlaceholderText('Search campaign'), 'sinhala');
    expect(titles()).toEqual(['Sinhala Speech Dataset']);

    const toggle = within(section).getByRole('button', { name: 'Show milestones for Sinhala Speech Dataset' });
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(panel).not.toBeVisible();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toBeVisible();
  });

  it('fills the admin dashboard with what is happening on the platform', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await switchTo(user, 'Proven Admin');
    await user.click(screen.getAllByRole('link', { name: /dashboard/i })[0]);

    for (const name of ['Waiting for an advisor', 'Voting now', 'Live campaigns']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    const waiting = screen.getByRole('heading', { name: 'Waiting for an advisor' }).closest('section')!;
    expect(within(waiting).getByText('Code Camp for Rural Schools')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Access admin panel' })).toBeInTheDocument();
  });

  it('adds a linked advisor to the registry and logs it', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await switchTo(user, 'Proven Admin');
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));
    await user.click(screen.getByRole('link', { name: 'Advisors' }));

    const ownWallet = screen.getByRole('heading', { name: 'Your admin wallet' }).closest('section')!;
    expect(within(ownWallet).getByText('Registry admin')).toBeInTheDocument();
    await user.click(within(rowOf('Dr. Nadeesha Perera')).getByRole('button', { name: 'Add to registry' }));
    expect(within(rowOf('Dr. Nadeesha Perera')).getByText('Being added')).toBeInTheDocument();

    const change = rowOf('Add Dr. Nadeesha Perera');
    expect(within(change).getByText('Needs signatures')).toBeInTheDocument();
    await user.click(within(change).getByRole('button', { name: 'Sign with wallet' }));
    expect(screen.getByText('Signed. The registry is updated (preview).')).toBeInTheDocument();
    expect(within(rowOf('Dr. Nadeesha Perera')).getByText('In registry')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Activity' }));
    // The preview log already holds one earlier proposal.
    expect(screen.getAllByText('Proposed adding an advisor')).toHaveLength(2);
    expect(screen.getByText('Signed a registry change')).toBeInTheDocument();
  });

  it('lists the registered advisors publicly', () => {
    renderAt('/advisors');
    expect(screen.getByRole('heading', { level: 1, name: 'Advisor registry' })).toBeInTheDocument();
    expect(screen.getByText('Dr. Roshan Fernando')).toBeInTheDocument();
    expect(screen.queryByText('Dr. Nadeesha Perera')).not.toBeInTheDocument();
  });

  it('shows the advisor their registry status on Approvals', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await switchTo(user, 'Staff Advisor');
    await user.click(screen.getAllByRole('link', { name: /Approvals/ })[0]);
    expect(screen.getByRole('heading', { name: 'Your advisor wallet' })).toBeInTheDocument();
    expect(screen.getByText('In the advisor registry')).toBeInTheDocument();
  });
});
