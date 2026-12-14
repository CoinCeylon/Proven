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
const rowOf = (text: string) => screen.getAllByText(text)[0].closest('li')!;

describe('Admin console (preview data)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAdminMock();
  });
  afterEach(() => vi.unstubAllEnvs());

  it('hides the admin pages from a signed-in non-admin and says so', async () => {
    const user = userEvent.setup();
    renderAt('/admin');
    expect(screen.getByRole('heading', { level: 1, name: 'Admin console' })).toBeInTheDocument();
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
    await user.click(screen.getByRole('link', { name: 'Open admin console ›' }));

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Advisors' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Activity' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Discover' })).not.toBeInTheDocument();
    await user.click(within(nav).getByRole('link', { name: 'Exit admin' }));
    expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Discover' })).toBeInTheDocument();
  });

  it('shows health and alerts to the admin', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await switchTo(user, 'Proven Admin');
    await user.click(screen.getByRole('link', { name: 'Open admin console ›' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Admin console' })).toBeInTheDocument();
    expect(screen.getByText('Preview data.')).toBeInTheDocument();
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByText('1 advisor linked a wallet and waits for the registry')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Campaigns and milestones' })).toBeInTheDocument();
  });

  it('adds a linked advisor to the registry and logs it', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await switchTo(user, 'Proven Admin');
    await user.click(screen.getByRole('link', { name: 'Open admin console ›' }));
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
