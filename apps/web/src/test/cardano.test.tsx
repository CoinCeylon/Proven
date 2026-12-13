import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { lkrToLovelace, minimumLkr } from '@/lib/cardano/price';
import { AppStateProvider } from '@/state/AppStateContext';

const TX = 'a'.repeat(64);

vi.mock('@/lib/cardano/config', async (original) => ({
  ...(await original<typeof import('@/lib/cardano/config')>()),
  cardanoEnabled: true,
  blockfrostKey: 'preprodTest',
}));
const rateMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/cardano/price', async (original) => ({
  ...(await original<typeof import('@/lib/cardano/price')>()),
  getAdaRate: rateMock,
}));
const walletMock = vi.hoisted(() => ({
  isWalletConnected: vi.fn(() => false),
  connectCardanoWallet: vi.fn(async () => ({ name: 'lace', address: 'addr_test1qlace', balanceAda: 321 })),
}));
vi.mock('@/lib/cardano/wallet', () => walletMock);
const contribute = vi.hoisted(() => vi.fn());
vi.mock('@/lib/cardano/escrow', async (original) => ({
  ...(await original<typeof import('@/lib/cardano/escrow')>()),
  contributeToCampaign: contribute,
}));

function renderBack() {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={['/campaigns/compsoc-hackathon-2027/back']}>
        <AppRoutes />
      </MemoryRouter>
    </AppStateProvider>,
  );
}

describe('real Lace backing (Blockfrost key set)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rateMock.mockResolvedValue({ lkrPerAda: 200, live: true });
    walletMock.isWalletConnected.mockReturnValue(false);
    contribute.mockResolvedValue(TX);
  });

  it('connects Lace, pays the converted tADA and links the transaction', async () => {
    const user = userEvent.setup();
    renderBack();

    // Rs 5,000 at Rs 200 per ADA = 25 tADA.
    expect(await screen.findByText(/you pay about 25 tADA at Rs 200 per ADA/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /pay Rs 5,000 with lace/i }));

    expect(await screen.findByRole('heading', { name: 'Payment submitted' })).toBeInTheDocument();
    expect(walletMock.connectCardanoWallet).toHaveBeenCalledWith('lace');
    expect(contribute).toHaveBeenCalledWith('compsoc-hackathon-2027', 25_000_000n);
    expect(screen.getByRole('link', { name: /view transaction on cardanoscan/i })).toHaveAttribute(
      'href',
      `https://preprod.cardanoscan.io/transaction/${TX}`,
    );
  });

  it('blocks amounts under the 10 tADA escrow minimum', async () => {
    const user = userEvent.setup();
    rateMock.mockResolvedValue({ lkrPerAda: 400, live: true });
    renderBack();

    await user.click(await screen.findByRole('button', { name: '1,000' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 10 tADA.*Rs 4,000/i);
    expect(screen.getByRole('button', { name: /pay Rs 1,000 with lace/i })).toBeDisabled();
  });

  it('shows the wallet error and records nothing when the payment fails', async () => {
    const user = userEvent.setup();
    contribute.mockRejectedValue(new Error('The payment was not signed in the wallet.'));
    renderBack();

    await user.click(await screen.findByRole('button', { name: /pay Rs 5,000 with lace/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not signed in the wallet');
    expect(screen.queryByRole('heading', { name: 'Payment submitted' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /pay Rs 5,000 with lace/i })).toBeEnabled());
  });
});

describe('ADA conversion', () => {
  it('converts rupees to lovelace and finds the minimum', () => {
    expect(lkrToLovelace(1_000, 100)).toBe(10_000_000n);
    expect(lkrToLovelace(5_000, 180)).toBe(27_777_778n);
    expect(minimumLkr(183.4)).toBe(1_834);
  });
});
