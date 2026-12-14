import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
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

describe('pages that need a signed-in wallet', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['/votes', 'Open ballots'],
    ['/auditor', 'Money trail'],
    ['/updates', 'Updates'],
  ])('sends a signed-out visit to %s to the front page, which asks for a wallet', async (path, hidden) => {
    vi.stubEnv('VITE_TEST_ACCOUNTS', '');
    const user = userEvent.setup();
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: /fund the progress/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: hidden })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Updates/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /download/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('keeps the Updates tab for a signed-in wallet', () => {
    renderAt('/');
    expect(screen.getAllByRole('link', { name: /^Updates/ }).length).toBeGreaterThan(0);
  });

  it('opens Votes for a signed-in wallet', () => {
    renderAt('/votes');
    expect(screen.getByRole('heading', { name: 'Open ballots' })).toBeInTheDocument();
  });

  it('tells a signed-in wallet with the wrong role to switch', () => {
    renderAt('/auditor');
    expect(screen.getByRole('heading', { name: 'This page requires a different role' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch wallet' })).toBeInTheDocument();
  });
});
