import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { shortAddress } from '@/lib/accounts';
import { AppStateProvider } from '@/state/AppStateContext';

vi.mock('@/lib/cardano/config', async (original) => ({
  ...(await original<typeof import('@/lib/cardano/config')>()),
  cardanoEnabled: true,
}));
const walletMock = vi.hoisted(() => ({
  isWalletConnected: vi.fn(() => false),
  disconnectWallet: vi.fn(),
  connectCardanoWallet: vi.fn(),
  confirmWalletOwnership: vi.fn(async () => {}),
}));
vi.mock('@/lib/cardano/wallet', () => walletMock);


function renderAt(path = '/') {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppStateProvider>,
  );
}

describe('wallet sign-in popup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Signed out, and no role test accounts.
    vi.stubEnv('VITE_TEST_ACCOUNTS', '');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('starts signed out, with no demo accounts anywhere', () => {
    renderAt('/');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText(/demo/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Test accounts')).not.toBeInTheDocument();
  });

  it('opens a popup from the header, and not a page of its own', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    const dialog = screen.getByRole('dialog', { name: 'Sign in' });
    expect(within(dialog).getByRole('button', { name: 'Connect Lace' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Connect Eternl' })).toBeInTheDocument();
    expect(within(dialog).queryByText('Test accounts')).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a signed-out visit to the dashboard shows the front page, whose button opens the same popup', async () => {
    const user = userEvent.setup();
    renderAt('/dashboard');

    expect(screen.getByRole('heading', { level: 1, name: /fund the progress/i })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Connect wallet' })[0]);
    expect(screen.getByRole('dialog', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('a new wallet becomes a contributor, shown by name and role in the menu button', async () => {
    const address = 'addr_test1qnewwallet9xyz42abcd';
    walletMock.connectCardanoWallet.mockResolvedValue({ name: 'lace', address, balanceAda: 77 });
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await user.click(screen.getByRole('button', { name: 'Connect Lace' }));

    expect(walletMock.connectCardanoWallet).toHaveBeenCalledWith('lace');
    expect(walletMock.confirmWalletOwnership).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const menu = await screen.findByRole('button', { name: /account menu/i });
    expect(menu).toHaveTextContent('Wallet …42abcd');
    expect(menu).toHaveTextContent('Contributor');
    expect(shortAddress(address)).toBe('addr_test1qne…abcd');
  });

  it('a known wallet opens its own profile, back on the page it asked for', async () => {
    // Nethmi's address in the mock data.
    walletMock.connectCardanoWallet.mockResolvedValue({ name: 'eternl', address: 'addr_test1qr9m21e8c4k0p7v3n5s8x2j4k8p', balanceAda: 640 });
    const user = userEvent.setup();
    renderAt('/dashboard');

    await user.click(screen.getAllByRole('button', { name: 'Connect wallet' })[0]);
    await user.click(screen.getByRole('button', { name: 'Connect Eternl' }));

    expect(walletMock.connectCardanoWallet).toHaveBeenCalledWith('eternl');
    expect(await screen.findByRole('heading', { name: /welcome back, nethmi/i })).toBeInTheDocument();
  });

  it('shows the wallet error inside the popup', async () => {
    walletMock.connectCardanoWallet.mockRejectedValue(new Error('Switch your wallet to the Preprod test network, then connect again.'));
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await user.click(screen.getByRole('button', { name: 'Connect Lace' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/switch your wallet to the preprod/i);
    expect(screen.getByRole('dialog', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('stays signed out when the signature is cancelled', async () => {
    walletMock.connectCardanoWallet.mockResolvedValue({ name: 'lace', address: 'addr_test1qr9m21e8c4k0p7v3n5s8x2j4k8p', balanceAda: 640 });
    walletMock.confirmWalletOwnership.mockRejectedValueOnce(new Error('Sign-in was cancelled in your wallet.'));
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await user.click(screen.getByRole('button', { name: 'Connect Lace' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in was cancelled in your wallet.');
    expect(screen.getByRole('dialog', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /account menu/i })).not.toBeInTheDocument();
  });

  it('lists role test accounts only when switched on', async () => {
    vi.stubEnv('VITE_TEST_ACCOUNTS', 'on');
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'Switch wallet' }));
    expect(within(screen.getByRole('dialog')).getByText('Test accounts')).toBeInTheDocument();
  });
});
