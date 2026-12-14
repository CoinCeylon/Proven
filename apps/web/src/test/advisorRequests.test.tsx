import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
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

describe('advisor requests', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAdminMock();
  });

  it('a user asks from the profile page and an admin approves it', async () => {
    const user = userEvent.setup();
    renderAt('/profile');

    await user.click(screen.getByRole('button', { name: 'Request to be an advisor' }));
    const dialog = screen.getByRole('dialog', { name: 'Request to be an advisor' });
    expect(within(dialog).getByLabelText('Name')).not.toHaveValue('');
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Dr. Asha Wickrama');
    await user.type(within(dialog).getByLabelText('Position and faculty'), 'Senior Lecturer · Faculty of IT');
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Request sent')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request to be an advisor' })).not.toBeInTheDocument();

    // The admin sees the details and approves.
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Proven Admin' }));
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));
    expect(screen.getByText(/1 request waiting/)).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Advisors' }));

    const requests = screen.getByRole('heading', { name: 'Advisor requests' }).closest('section')!;
    const table = within(requests).getByRole('table');
    expect(within(table).getByText('Dr. Asha Wickrama')).toBeInTheDocument();
    expect(within(table).getByText('Waiting')).toBeInTheDocument();
    await user.click(within(requests).getByRole('button', { name: 'Show request from Dr. Asha Wickrama' }));
    await user.click(within(requests).getByRole('button', { name: 'Approve as advisor' }));

    expect(screen.getByText('Dr. Asha Wickrama is now an advisor.')).toBeInTheDocument();
    expect(within(requests).getByText('No requests are waiting.')).toBeInTheDocument();
    expect(within(table).getByText('Approved')).toBeInTheDocument();
  }, 20_000);

  it('an admin can reject a request', async () => {
    const user = userEvent.setup();
    renderAt('/profile');
    await user.click(screen.getByRole('button', { name: 'Request to be an advisor' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send request' }));

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Proven Admin' }));
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));
    await user.click(screen.getByRole('link', { name: 'Advisors' }));
    const requests = screen.getByRole('heading', { name: 'Advisor requests' }).closest('section')!;
    await user.click(within(requests).getByRole('button', { name: /^Show request from/ }));
    await user.click(within(requests).getByRole('button', { name: 'Reject' }));
    expect(within(within(requests).getByRole('table')).getByText('Rejected')).toBeInTheDocument();
  });

  it('a user asks for a club and an admin approves it, which makes them its treasurer', async () => {
    const user = userEvent.setup();
    renderAt('/profile');

    await user.click(screen.getByRole('button', { name: 'Request a new club' }));
    const dialog = screen.getByRole('dialog', { name: 'Request a new club' });
    await user.type(within(dialog).getByLabelText('Club name'), 'Robotics Club');
    await user.type(within(dialog).getByLabelText('Faculty'), 'Faculty of Engineering');
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByText('Request sent').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Proven Admin' }));
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));
    await user.click(screen.getByRole('link', { name: 'Advisors' }));

    const requests = screen.getByRole('heading', { name: 'Club requests' }).closest('section')!;
    expect(within(requests).getByText('Robotics Club')).toBeInTheDocument();
    await user.click(within(requests).getByRole('button', { name: 'Show request for Robotics Club' }));
    await user.click(within(requests).getByRole('button', { name: 'Approve club' }));
    expect(screen.getByText('Robotics Club was added.')).toBeInTheDocument();
    expect(within(requests).getByText('No club requests are waiting.')).toBeInTheDocument();

    // The admin has no way to add a club by hand.
    expect(screen.queryByRole('button', { name: 'Add club' })).not.toBeInTheDocument();
  });

  it('keeps the users list closed until asked, and searches it', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Proven Admin' }));
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));
    await user.click(screen.getByRole('link', { name: 'Advisors' }));

    const users = screen.getByRole('heading', { name: 'Users' }).closest('section')!;
    expect(within(users).queryByRole('table')).not.toBeInTheDocument();
    await user.click(within(users).getByRole('button', { name: /Show users/ }));
    const table = within(users).getByRole('table');
    expect(within(table).getByText('Dr. Nadeesha Perera')).toBeInTheDocument();
    await user.type(within(users).getByPlaceholderText('Search users'), 'nadeesha');
    expect(within(within(users).getByRole('table')).queryByText('Dr. Roshan Fernando')).not.toBeInTheDocument();
    expect(within(within(users).getByRole('table')).getByText('Dr. Nadeesha Perera')).toBeInTheDocument();
  });

  it('shows platform counts on the admin overview', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Proven Admin' }));
    await user.click(screen.getByRole('link', { name: 'Access admin panel' }));

    const glance = screen.getByRole('heading', { name: 'Platform at a glance' }).closest('section')!;
    for (const label of ['Projects', 'Contributed', 'Locked in escrow', 'Distributed', 'Advisors', 'Contributors', 'Clubs', 'Open votes']) {
      expect(within(glance).getByText(label)).toBeInTheDocument();
    }
  });
});
