import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { RouteMessage } from '@/components/RouteMessage';
import { CalloutCard } from '@/components/CalloutCard';
import { CheckIcon, ChevronLeftIcon } from '@/components/Icons';
import { StickyActionBar } from '@/components/StickyActionBar';
import type { Campaign, WalletMethod } from '@/data/types';
import { formatNumber, formatRs } from '@/lib/format';
import { cardanoEnabled, MIN_CONTRIBUTION_ADA } from '@/lib/cardano/config';
import { getAdaRate, lkrToLovelace, minimumLkr, type AdaRate } from '@/lib/cardano/price';
import { explorerTxUrl } from '@/lib/cardano/escrow';
import { liveVotingEnabled, registerAsBacker } from '@/lib/midnightVote';
import { useAppState } from '@/state/useAppState';

const PRESET_AMOUNTS = [1_000, 2_500, 5_000, 10_000];

export function BackProjectScreen() {
  const { id } = useParams();
  const { campaigns } = useAppState();
  const campaign = campaigns.find((item) => item.id === id);

  if (!campaign) {
    return <RouteMessage title="Campaign unavailable" message="This contribution link does not match a campaign." />;
  }
  if (campaign.approval && campaign.approval !== 'live') {
    return <RouteMessage title="Not open for contributions" message="This campaign is waiting for its staff advisor's approval." />;
  }
  return <BackingForm key={campaign.id} campaign={campaign} />;
}

function BackingForm({ campaign }: { campaign: Campaign }) {
  const { currentUser, backCampaign, connectWallet } = useAppState();
  const [amount, setAmount] = useState(5_000);
  const [customEditing, setCustomEditing] = useState(false);
  const [method, setMethod] = useState<WalletMethod>('lace');
  const [submitting, setSubmitting] = useState(false);
  const [lockedAmount, setLockedAmount] = useState<number | null>(null);
  const [backError, setBackError] = useState<string | null>(null);
  const [rate, setRate] = useState<AdaRate | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [registerWarning, setRegisterWarning] = useState<string | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  // A real Lace payment converts rupees to tADA at the live price.
  const payOnChain = cardanoEnabled && method === 'lace';
  useEffect(() => {
    if (cardanoEnabled) void getAdaRate().then(setRate);
  }, []);
  const lovelace = rate ? lkrToLovelace(amount, rate.lkrPerAda) : null;
  const adaToPay = lovelace === null ? null : Number(lovelace) / 1_000_000;
  const belowMinimum = payOnChain && adaToPay !== null && adaToPay < MIN_CONTRIBUTION_ADA;
  const needsRate = payOnChain && rate === null;

  async function handlePayOnChain() {
    if (lovelace === null) return;
    setSubmitting(true);
    setBackError(null);
    try {
      const [{ isWalletConnected }, { contributeToCampaign }] = await Promise.all([
        import('@/lib/cardano/wallet'),
        import('@/lib/cardano/escrow'),
      ]);
      if (!isWalletConnected('lace')) await connectWallet('Lace');
      const hash = await contributeToCampaign(campaign.id, lovelace);
      backCampaign({ campaignId: campaign.id, amountLkr: amount, method, txHash: hash });
      setTxHash(hash);
      setLockedAmount(amount);
      if (liveVotingEnabled) {
        try {
          await registerAsBacker(campaign.id);
        } catch (e) {
          setRegisterWarning(e instanceof Error ? e.message : 'Could not register your private vote.');
        }
      }
    } catch (e) {
      setBackError(e instanceof Error ? e.message : 'The payment could not be sent. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirm() {
    if (!Number.isSafeInteger(amount) || amount <= 0 || submitting) return;
    if (payOnChain) {
      await handlePayOnChain();
      return;
    }
    setSubmitting(true);
    setBackError(null);
    if (liveVotingEnabled) {
      // Until the relayer watches Cardano deposits, contributing registers the voter directly.
      try {
        await registerAsBacker(campaign.id);
      } catch (e) {
        setBackError(e instanceof Error ? e.message : 'Could not register your private vote. Please try again.');
        setSubmitting(false);
        return;
      }
      backCampaign({ campaignId: campaign.id, amountLkr: amount, method });
      setSubmitting(false);
      setLockedAmount(amount);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      backCampaign({
        campaignId: campaign.id,
        amountLkr: amount,
        method,
      });
      setSubmitting(false);
      setLockedAmount(amount);
    }, 250);
  }

  return (
    <AppShell
      title="Contribute to this project"
      hideMobileBrandHeader
      hasMobileActionBar
    >
      <div className="desktop-flow-header flex items-center gap-3.5">
        <Link
          to={`/campaigns/${campaign.id}`}
          aria-label="Back"
          className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97]"
        >
          <ChevronLeftIcon />
        </Link>
        <div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] lg:text-[28px]">
            Contribute to this project
          </h1>
          <div className="mt-0.5 text-[14px] text-[var(--muted)]">
            {campaign.title}
          </div>
        </div>
      </div>

      {lockedAmount !== null ? (
        <section
          role="status"
          aria-live="polite"
          className="desktop-flow-receipt desktop-flow-panel proven-surface mt-7 max-w-[560px] rounded-[28px] p-6"
        >
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--lime-tint)] text-[var(--lime)]">
            <CheckIcon width={20} height={20} />
          </div>
          <h2 className="mt-4 text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em]">
            {txHash ? 'Payment submitted' : 'Contribution recorded'}
          </h2>
          <p className="mt-2 text-[15px] leading-[1.45] text-[var(--muted)]">
            {txHash
              ? `${formatRs(lockedAmount)} in test ADA is on its way to the ${campaign.title} escrow on Cardano Preprod. It counts once the relayer sees it on chain, usually within a minute.`
              : `${formatRs(lockedAmount)} was added to ${campaign.title} using the simulated ${method === 'lace' ? 'Lace wallet' : 'Campus wallet'}.`}
          </p>
          {txHash ? (
            <a
              href={explorerTxUrl(txHash)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block break-all text-[14px] font-bold text-[var(--lime)] underline"
            >
              View transaction on Cardanoscan
            </a>
          ) : null}
          {registerWarning ? (
            <p role="alert" className="mt-3 text-[14px] font-semibold text-[var(--coral)]">
              Your payment went through, but your private vote could not be registered: {registerWarning}
            </p>
          ) : null}
          <StickyActionBar>
            <Link
              to={`/campaigns/${campaign.id}`}
              className="desktop-flow-action flex h-[58px] w-full items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
            >
              View campaign
            </Link>
          </StickyActionBar>
        </section>
      ) : (
        <div className="desktop-flow-grid mt-7 grid grid-cols-1 gap-6">
          <div className="desktop-flow-panel desktop-backing-options">
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-semibold text-[var(--muted)]">
                Amount
              </span>
              <button
                type="button"
                onClick={() => setCustomEditing((v) => !v)}
                className="min-h-[36px] cursor-pointer px-2 text-[14px] font-bold text-[var(--lime)]"
              >
                {customEditing ? 'Done' : 'Custom amount'}
              </button>
            </div>

            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-[14px] font-bold text-[var(--muted)]">
                Rs
              </span>
              {customEditing ? (
                <>
                  <label htmlFor="custom-amount" className="visually-hidden">
                    Amount in Sri Lankan Rupees
                  </label>
                  <input
                    id="custom-amount"
                    type="number"
                    inputMode="numeric"
                    min={100}
                    step={100}
                    value={amount}
                    onChange={(e) =>
                      setAmount(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1 text-[44px] font-extrabold leading-none tracking-[-0.04em] text-[var(--text)]"
                  />
                </>
              ) : (
                <span className="text-[56px] font-extrabold leading-none tracking-[-0.04em]">
                  {formatNumber(amount)}
                </span>
              )}
            </div>

            <div
              role="group"
              aria-label="Preset contribution amounts"
              className="mt-4 flex gap-2"
            >
              {PRESET_AMOUNTS.map((preset) => {
                const active = amount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setAmount(preset);
                      setCustomEditing(false);
                    }}
                    className={`flex h-11 flex-1 cursor-pointer items-center justify-center rounded-full text-[15px] transition-transform active:scale-[0.97] ${
                      active
                        ? 'bg-[var(--text)] font-extrabold text-[var(--lime-ink)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--surface-2)] font-bold text-[var(--text)] hover:border-[var(--border-hover)]'
                    }`}
                  >
                    {formatNumber(preset)}
                  </button>
                );
              })}
            </div>

            <fieldset className="mt-7 border-0 p-0">
              <legend className="text-[20px] font-extrabold tracking-[-0.02em]">
                Pay with
              </legend>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                <label className="proven-choice-card flex min-h-[72px] cursor-pointer items-center gap-3.5 rounded-[24px] bg-[var(--surface)] px-4 py-2">
                  <input
                    type="radio"
                    name="wallet-method"
                    value="lace"
                    checked={method === 'lace'}
                    onChange={() => setMethod('lace')}
                    className="visually-hidden"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 flex-none items-center justify-center rounded-full ${
                      method === 'lace'
                        ? 'bg-[var(--lime)]'
                        : 'shadow-[inset_0_0_0_2px_var(--border-muted)]'
                    }`}
                  >
                    {method === 'lace' ? (
                      <i className="h-2 w-2 rounded-full bg-[var(--lime-ink)]" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-extrabold">
                      Lace wallet
                    </span>
                    <span className="mt-0.5 block truncate text-[14px] text-[var(--muted)]">
                      {currentUser
                        ? `${currentUser.balanceAda} tADA · Preprod`
                        : 'Cardano testnet'}
                    </span>
                  </span>
                </label>

                {/* Campus wallet only records pretend money, so it is offered only when Cardano is off. */}
                {cardanoEnabled ? null : (
                <label className="proven-choice-card flex min-h-[72px] cursor-pointer items-center gap-3.5 rounded-[24px] bg-[var(--surface)] px-4 py-2">
                  <input
                    type="radio"
                    name="wallet-method"
                    value="campus"
                    checked={method === 'campus'}
                    onChange={() => setMethod('campus')}
                    className="visually-hidden"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 flex-none items-center justify-center rounded-full ${
                      method === 'campus'
                        ? 'bg-[var(--lime)]'
                        : 'shadow-[inset_0_0_0_2px_var(--border-muted)]'
                    }`}
                  >
                    {method === 'campus' ? (
                      <i className="h-2 w-2 rounded-full bg-[var(--lime-ink)]" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-extrabold">
                      Campus wallet
                    </span>
                    <span className="mt-0.5 block text-[14px] text-[var(--muted)]">
                      No crypto knowledge needed
                    </span>
                  </span>
                </label>
                )}
              </div>
            </fieldset>
          </div>

          <aside className="desktop-flow-panel proven-surface rounded-[28px] p-5">
            <div className="mb-4 border-b border-[var(--border-subtle)] pb-4">
              <div className="text-[14px] font-semibold text-[var(--muted)]">
                Review your contribution
              </div>
              <div className="mt-1 text-[28px] font-extrabold tracking-[-0.03em]">
                {formatRs(amount)}
              </div>
              <div className="mt-0.5 text-[14px] text-[var(--muted)]">
                {campaign.title} via {method === 'lace' ? 'Lace wallet' : 'Campus wallet'}
              </div>
            </div>

            {payOnChain ? (
              <CalloutCard variant="midnight" icon="shield" title="Real Preprod payment">
                {adaToPay === null
                  ? 'Getting the current ADA price…'
                  : `You pay about ${formatNumber(Math.round(adaToPay * 100) / 100)} tADA at Rs ${formatNumber(Math.round(rate!.lkrPerAda * 100) / 100)} per ADA${rate!.live ? '' : ' (fixed rate)'}. Confirm it in Lace. This is test ADA only.`}
              </CalloutCard>
            ) : (
              <CalloutCard
                variant="midnight"
                icon="shield"
                title="Test transaction"
              >
                This records a test contribution. No funds will move.
              </CalloutCard>
            )}
            {belowMinimum ? (
              <p role="alert" className="mt-3 text-[14px] font-semibold text-[var(--amber)]">
                The escrow takes at least {MIN_CONTRIBUTION_ADA} tADA. Contribute at least {formatRs(minimumLkr(rate!.lkrPerAda))}.
              </p>
            ) : null}

            <StickyActionBar>
              {backError ? (
                <p
                  role="alert"
                  className="mb-2 rounded-[20px] bg-[color-mix(in_srgb,var(--coral)_14%,transparent)] px-4 py-3 text-[14px] font-semibold text-[var(--coral)]"
                >
                  {backError}
                </p>
              ) : null}
              <button
                type="button"
                disabled={!Number.isSafeInteger(amount) || amount <= 0 || submitting || belowMinimum || needsRate}
                onClick={handleConfirm}
                className="desktop-flow-action flex h-[58px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97] disabled:opacity-80"
              >
                {submitting ? (
                  <>
                    <progress
                      aria-label="Recording contribution"
                      className="loading-spinner"
                    />
                    <span>{payOnChain ? 'Waiting for Lace…' : 'Recording contribution…'}</span>
                  </>
                ) : payOnChain ? (
                  <span>Pay {formatRs(amount)} with Lace</span>
                ) : (
                  <span>Simulate contribution {formatRs(amount)}</span>
                )}
              </button>
            </StickyActionBar>
          </aside>
        </div>
      )}

    </AppShell>
  );
}
