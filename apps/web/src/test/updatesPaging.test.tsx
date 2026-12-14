import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { AppStateProvider } from '@/state/AppStateContext';

// Give the feed 25 updates so it spans three pages.
vi.mock('@/data/mockData', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/data/mockData')>();
  const extra = Array.from({ length: 21 }, (_, i) => ({
    ...original.INITIAL_UPDATES[0],
    id: `extra-${i}`,
    title: `Extra update ${i + 1}`,
    href: undefined,
  }));
  return { ...original, INITIAL_UPDATES: [...original.INITIAL_UPDATES, ...extra] };
});

describe('Updates paging', () => {
  it('shows ten updates a page', async () => {
    const user = userEvent.setup();
    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={['/updates']}>
          <AppRoutes />
        </MemoryRouter>
      </AppStateProvider>,
    );
    const nav = () => screen.getByRole('navigation', { name: 'Updates pages' });
    expect(screen.getAllByRole('article')).toHaveLength(10);
    expect(nav()).toHaveTextContent('Page 1 of 3');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getAllByRole('article')).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Unread' }));
    expect(nav()).toHaveTextContent('Page 1');
  });
});
