import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '@/App';
import { ContributedProjects } from '@/components/ContributedProjects';
import { Pagination } from '@/components/Pagination';
import { INITIAL_CAMPAIGNS } from '@/data/mockData';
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

describe('contributed projects on the dashboard', () => {
  it('lists the projects a contributor paid into, with no separate page', () => {
    renderAt('/dashboard');
    const section = screen.getByRole('heading', { name: 'Your contributed projects' }).closest('section')!;
    expect(within(section).getAllByRole('article')).toHaveLength(2);
    expect(within(section).getAllByText(/your contribution/i)).toHaveLength(2);
    expect(screen.queryByRole('link', { name: /backed projects/i })).not.toBeInTheDocument();
  });

  it('the old backed-projects page is gone', () => {
    renderAt('/backed');
    expect(screen.getByRole('heading', { name: 'Page unavailable' })).toBeInTheDocument();
  });

  it('says so nicely when there are no contributions yet', () => {
    render(
      <MemoryRouter>
        <ContributedProjects campaigns={[]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('No contributions yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Discover projects' })).toHaveAttribute('href', '/');
  });

  it('shows three projects a page and pages through the rest', async () => {
    const user = userEvent.setup();
    const some = INITIAL_CAMPAIGNS.slice(0, 1)[0];
    const five = Array.from({ length: 5 }, (_, i) => ({ ...some, id: `p${i}`, title: `Project ${i + 1}`, userBackedLkr: 1000 }));
    render(
      <MemoryRouter>
        <ContributedProjects campaigns={five} />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByText('Project 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByText('Project 5')).toBeInTheDocument();
    expect(screen.queryByText('Project 1')).not.toBeInTheDocument();
  });
});

describe('Pagination', () => {
  function Harness() {
    const [page, setPage] = useState(1);
    return (
      <>
        <p>Showing {page}</p>
        <Pagination page={page} pageCount={3} onChange={setPage} label="Pages" />
      </>
    );
  }

  it('moves between pages and disables the ends', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Showing 2')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Page 2 of 3');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('renders nothing for a single page', () => {
    render(<Pagination page={1} pageCount={1} onChange={() => {}} label="Pages" />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
