import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { CalloutCard } from '@/components/CalloutCard';
import { CheckIcon, ChevronLeftIcon } from '@/components/Icons';
import { StickyActionBar } from '@/components/StickyActionBar';
import type { WalletMethod } from '@/data/types';
import { formatNumber, formatRs } from '@/lib/format';
import { liveVotingEnabled, registerAsBacker } from '@/lib/midnightVote';
import { useAppState } from '@/state/useAppState';

const PRESET_AMOUNTS = [1_000, 2_500, 5_000, 10_000];

export function BackProjectScreen() {
  const { id } = useParams();
  const { campaigns, currentUser, backCampaign } = useAppState();
  const campaign = campaigns.find((c) => c.id === id) ?? campaigns[0];

  const [amount, setAmount] = useState(5_000);
  const [customEditing, setCustomEditing] = useState(false);
  const [method, setMethod] = useState<WalletMethod>('lace');
  const [submitting, setSubmitting] = useState(false);
  const [lockedAmount, setLockedAmount] = useState<number | null>(null);
  const [backError, setBackError] = useState<string | null>(null);
  const qrDialogRef = useRef<HTMLDialogElement>(null);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleConfirm() {
    if (amount <= 0 || submitting) return;
    setSubmitting(true);
    setBackError(null);
    if (liveVotingEnabled) {
      // Until the relayer watches Cardano deposits, backing registers the voter directly.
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
      title="Back this project"
      hideMobileBrandHeader
      hasMobileActionBar
    >
      <div className="flex items-center gap-3.5">
        <Link
          to={`/campaigns/${campaign.id}`}
          aria-label="Back"
          className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)] transition-transform active:scale-[0.97]"
        >
          <ChevronLeftIcon />
        </Link>
        <div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] lg:text-[28px]">
            Back this project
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
          className="proven-surface mt-7 max-w-[560px] rounded-[28px] p-6"
        >
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--lime-tint)] text-[var(--lime)]">
            <CheckIcon width={20} height={20} />
          </div>
          <h2 className="mt-4 text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em]">
            {formatRs(lockedAmount)} locked in Cardano escrow
          </h2>
          <p className="mt-2 text-[15px] leading-[1.45] text-[var(--muted)]">
            Paid via {method === 'lace' ? 'Lace wallet' : 'Campus wallet'}. Your
            anonymous voting commitment has been queued for Midnight.
          </p>
          <StickyActionBar>
            <Link
              to={`/campaigns/${campaign.id}`}
              className="flex h-[58px] w-full items-center justify-center rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97]"
            >
              View campaign
            </Link>
          </StickyActionBar>
        </section>
      ) : (
        <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[var(--muted)]">
                Amount
              </span>
              <button
                type="button"
                onClick={() => setCustomEditing((v) => !v)}
                className="min-h-[36px] cursor-pointer px-2 text-[13px] font-bold text-[var(--lime)]"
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
              aria-label="Preset backing amounts"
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
                    <span className="mt-0.5 block truncate text-[13px] text-[var(--muted)]">
                      {currentUser
                        ? `${currentUser.balanceAda} tADA · Preprod`
                        : 'Cardano testnet'}
                    </span>
                  </span>
                </label>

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
                    <span className="mt-0.5 block text-[13px] text-[var(--muted)]">
                      No crypto knowledge needed
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>
          </div>

          <aside className="proven-surface rounded-[28px] p-5 lg:sticky lg:top-24 lg:p-6">
            <div className="mb-4 hidden border-b border-[var(--border-subtle)] pb-4 lg:block">
              <div className="text-[13px] font-semibold text-[var(--muted)]">
                Escrow summary
              </div>
              <div className="mt-1 text-[28px] font-extrabold tracking-[-0.03em]">
                {formatRs(amount)}
              </div>
              <div className="mt-0.5 text-[14px] text-[var(--muted)]">
                {method === 'lace' ? 'Lace wallet' : 'Campus wallet'} · 1
                backer, 1 vote
              </div>
            </div>

            <CalloutCard
              variant="midnight"
              icon="shield"
              title="Your vote stays private"
            >
              Your deposit is recorded on Cardano. How you vote stays private on
              Midnight. One backer, one vote.
            </CalloutCard>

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
                onClick={() => qrDialogRef.current?.showModal()}
                className="mx-auto mb-2 flex min-h-[36px] cursor-pointer items-center justify-center px-3 text-[13px] font-medium text-[var(--muted)] underline decoration-[rgba(162,176,164,0.4)] underline-offset-4 hover:text-[var(--text)]"
              >
                or scan the QR code at the event
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="flex h-[58px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[var(--lime)] text-[17px] font-extrabold text-[var(--lime-ink)] transition-transform active:scale-[0.97] disabled:opacity-80"
              >
                {submitting ? (
                  <>
                    <progress
                      aria-label="Locking funds in Cardano escrow"
                      className="loading-spinner"
                    />
                    <span>Locking funds…</span>
                  </>
                ) : (
                  <span>Confirm and lock {formatRs(amount)}</span>
                )}
              </button>
            </StickyActionBar>
          </aside>
        </div>
      )}

      <dialog ref={qrDialogRef} className="proven-dialog" aria-labelledby="qr-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="qr-title" className="text-[20px] font-extrabold">
            Event QR payment
          </h2>
          <form method="dialog">
            <button
              type="submit"
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-[var(--surface-2)] px-3 text-[14px] font-bold text-[var(--text)]"
            >
              Close
            </button>
          </form>
        </div>
        <p className="mt-2 text-[14px] text-[var(--muted)]">
          Scan at the venue to open Proven and lock {formatRs(amount)} for{' '}
          {campaign.title}.
        </p>
        <div className="mt-4 flex justify-center rounded-[20px] bg-white p-5">
          <svg
            role="img"
            aria-label={`QR code for ${campaign.title}`}
            width="160"
            height="160"
            viewBox="0 0 21 21"
            fill="#0E140F"
          >
            <rect width="21" height="21" fill="#ffffff" />
            <path d="M1,1h7v7h-7z M2,2v5h5v-5z M3,3h3v3h-3z M13,1h7v7h-7z M14,2v5h5v-5z M15,3h3v3h-3z M1,13h7v7h-7z M2,14v5h5v-5z M3,15h3v3h-3z M9,2h2v2h-2z M9,6h2v4h-2z M2,9h4v2h-4z M8,10h4v2h-4z M13,10h3v2h-3z M18,10h2v3h-2z M10,13h2v3h-2z M14,14h3v3h-3z M18,16h2v4h-2z M11,18h5v2h-5z" />
          </svg>
        </div>
      </dialog>
    </AppShell>
  );
}
