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
    await user.click(screen.getByRole('link', { name: 'Open admin console ›' }));
    expect(screen.getByText('1 advisor request waiting for a decision')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Advisors' }));

    const requests = screen.getByRole('heading', { name: 'Advisor requests' }).closest('section')!;
    expect(within(requests).getByText('Dr. Asha Wickrama')).toBeInTheDocument();
    expect(within(requests).getByText(/Senior Lecturer · Faculty of IT/)).toBeInTheDocument();
    await user.click(within(requests).getByRole('button', { name: 'Approve as advisor' }));

    expect(screen.getByText('Dr. Asha Wickrama is now an advisor.')).toBeInTheDocument();
    expect(within(requests).getByText('No requests are waiting.')).toBeInTheDocument();
    expect(within(requests).getByText('Approved')).toBeInTheDocument();
  });

  it('an admin can reject a request', async () => {
    const user = userEvent.setup();
    renderAt('/profile');
    await user.click(screen.getByRole('button', { name: 'Request to be an advisor' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send request' }));

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Proven Admin' }));
    await user.click(screen.getByRole('link', { name: 'Open admin console ›' }));
    await user.click(screen.getByRole('link', { name: 'Advisors' }));
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.getByText('Rejected')).toBeInTheDocument();
  });

  it('shows platform counts on the admin overview', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Proven Admin' }));
    await user.click(screen.getByRole('link', { name: 'Open admin console ›' }));

    const glance = screen.getByRole('heading', { name: 'Platform at a glance' }).closest('section')!;
    for (const label of ['Projects', 'Contributed', 'Locked in escrow', 'Distributed', 'Advisors', 'Contributors', 'Clubs', 'Open votes']) {
      expect(within(glance).getByText(label)).toBeInTheDocument();
    }
  });
});
