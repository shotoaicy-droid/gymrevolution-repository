/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../../../context/AuthContext';
import { useRouter } from '../../../context/RouterContext';
import { db } from '../../../lib/firebase';
import {
  buildAppSpecificUpiUri,
  buildUpiPaymentUri,
  cancelOrderOnBackend,
  DEFAULT_UPI_PAYMENT_SETTINGS,
  fetchBackendOrderStatus,
  fetchOwnerUpiConfig,
  formatOrderStatusLabel,
  isValidUpiId,
  isValidUpiUtr,
  markUpiAwaitingSubmissionOnBackend,
  normalizeOrderStatus,
  submitUpiProofOnBackend,
} from '../../../lib/paymentService';
import { MembershipOrder, UpiPaymentSettings } from '../../../types/platform';

export const CheckoutPendingPage: React.FC = () => {
  const { user } = useAuth();
  const { navigate, clearSelectedPlan } = useRouter();
  const [checking, setChecking] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [order, setOrder] = useState<MembershipOrder | null>(null);
  const [upiConfig, setUpiConfig] = useState<UpiPaymentSettings>(DEFAULT_UPI_PAYMENT_SETTINGS);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [utrInput, setUtrInput] = useState('');
  const [proofNotes, setProofNotes] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const awaitingMarkedRef = useRef<string>('');

  const reconcileFromBackend = useCallback(
    async (targetOrder: MembershipOrder): Promise<boolean> => {
      if (!user) return false;
      const backend = await fetchBackendOrderStatus(targetOrder.orderId);
      if (backend.exists && backend.order) {
        const bStatus = String(backend.order.status || '');
        if (bStatus === 'verified') {
          clearSelectedPlan();
          navigate('/checkout/success');
          return true;
        }
        if (bStatus === 'failed' || bStatus === 'cancelled' || bStatus === 'rejected' || bStatus === 'expired') {
          try {
            sessionStorage.setItem('gymrev_last_failure_status', bStatus);
            const reasonText =
              backend.order.rejectedReason ||
              backend.order.failureReason ||
              (bStatus === 'expired'
                ? 'This UPI payment session expired before UTR submission.'
                : bStatus === 'rejected'
                ? 'Payment proof could not be verified by staff.'
                : '');
            if (reasonText) {
              sessionStorage.setItem('gymrev_last_failure_reason', String(reasonText));
            }
          } catch {
            // Ignore storage failure
          }
          navigate('/checkout/failed');
          return true;
        }
        setOrder((prev) => ({
          ...(prev || targetOrder),
          ...backend.order,
        }));
      }
      return false;
    },
    [user, clearSelectedPlan, navigate]
  );

  useEffect(() => {
    let mounted = true;
    fetchOwnerUpiConfig()
      .then((cfg) => {
        if (mounted) setUpiConfig(cfg);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/signin');
      return;
    }

    let orderId = '';
    try {
      orderId = sessionStorage.getItem('gymrev_last_order_id') || '';
    } catch {
      orderId = '';
    }

    if (!orderId) return;

    const orderRef = doc(db, 'membershipOrders', orderId);
    const unsub = onSnapshot(
      orderRef,
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data() as MembershipOrder & { createdAt?: { toDate?: () => Date } };
        const parsedOrder: MembershipOrder = {
          orderId: String(d.orderId || snap.id),
          uid: String(d.uid || user.uid),
          memberName: String(d.memberName || ''),
          memberContact: d.memberContact ? String(d.memberContact) : '',
          planId: String(d.planId || ''),
          planName: String(d.planName || ''),
          durationLabel: String(d.durationLabel || ''),
          priceDisplay: String(d.priceDisplay || ''),
          amountInr: Number(d.amountInr || 0),
          paymentMethod: d.paymentMethod || 'upi',
          autoPayConsent: Boolean(d.autoPayConsent),
          status: normalizeOrderStatus(d.status),
          paymentId: d.paymentId ? String(d.paymentId) : undefined,
          transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
          upiId: d.upiId ? String(d.upiId) : undefined,
          beneficiaryName: d.beneficiaryName ? String(d.beneficiaryName) : undefined,
          upiSubmittedAtIso: d.upiSubmittedAtIso ? String(d.upiSubmittedAtIso) : undefined,
          expiresAtIso: d.expiresAtIso ? String(d.expiresAtIso) : undefined,
          referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
          failureReason: d.failureReason ? String(d.failureReason) : undefined,
          rejectedReason: d.rejectedReason ? String(d.rejectedReason) : undefined,
          createdAtIso: d.createdAt?.toDate
            ? d.createdAt.toDate().toISOString()
            : d.createdAtIso || new Date().toISOString(),
        };

        setOrder(parsedOrder);
        if (parsedOrder.referenceNumber && !utrInput) {
          setUtrInput(parsedOrder.referenceNumber);
        }

        const st = String(parsedOrder.status || '');
        if (st === 'verified') {
          clearSelectedPlan();
          navigate('/checkout/success');
          return;
        }
        if (st === 'failed' || st === 'cancelled' || st === 'rejected' || st === 'expired') {
          try {
            sessionStorage.setItem('gymrev_last_failure_status', st);
            const reasonText =
              parsedOrder.rejectedReason ||
              parsedOrder.failureReason ||
              (st === 'expired'
                ? 'This UPI payment session expired before UTR submission.'
                : st === 'rejected'
                ? 'Payment proof could not be verified by staff.'
                : '');
            if (reasonText) {
              sessionStorage.setItem('gymrev_last_failure_reason', reasonText);
            }
          } catch {
            // Ignore
          }
          navigate('/checkout/failed');
          return;
        }

        void reconcileFromBackend(parsedOrder);
      },
      () => {
        // Non-blocking snapshot error
      }
    );

    return () => unsub();
  }, [user, navigate, clearSelectedPlan, reconcileFromBackend, utrInput]);

  // Move 'initiated' Direct UPI order into 'awaiting_member_submission' once payment screen loads
  useEffect(() => {
    if (!user || !order) return;
    if (order.paymentMethod !== 'upi' || order.status !== 'initiated') return;
    if (awaitingMarkedRef.current === order.orderId) return;
    awaitingMarkedRef.current = order.orderId;
    void markUpiAwaitingSubmissionOnBackend({
      orderId: order.orderId,
      uid: user.uid,
    }).then((res) => {
      if (res.success && res.status) {
        setOrder((prev) => (prev ? { ...prev, status: res.status! } : prev));
      }
    });
  }, [user, order?.orderId, order?.paymentMethod, order?.status]);

  const effectiveUpiId = useMemo(() => {
    const candidate = order?.upiId || upiConfig.upiId || '';
    return isValidUpiId(candidate) ? candidate : '';
  }, [order?.upiId, upiConfig.upiId]);

  const effectiveBeneficiary =
    order?.beneficiaryName || upiConfig.beneficiaryName || 'GYM REVOLUTION';

  const upiUri = useMemo(() => {
    if (!order || order.paymentMethod !== 'upi' || !effectiveUpiId) return '';
    return buildUpiPaymentUri({
      upiId: effectiveUpiId,
      beneficiaryName: effectiveBeneficiary,
      amountInr: order.amountInr,
      transactionRef: order.transactionRef || order.orderId,
      description: `${upiConfig.description || 'GYM REVOLUTION'} - ${order.planName}`.slice(0, 80),
    });
  }, [order, effectiveUpiId, effectiveBeneficiary, upiConfig.description]);

  const appUpiUris = useMemo(() => {
    if (!order || order.paymentMethod !== 'upi' || !effectiveUpiId) {
      return { gpay: '', phonepe: '', paytm: '', bhim: '', generic: '' };
    }
    const params = {
      upiId: effectiveUpiId,
      beneficiaryName: effectiveBeneficiary,
      amountInr: order.amountInr,
      transactionRef: order.transactionRef || order.orderId,
      description: `${upiConfig.description || 'GYM REVOLUTION'} - ${order.planName}`.slice(0, 80),
    };
    return {
      gpay: buildAppSpecificUpiUri('gpay', params),
      phonepe: buildAppSpecificUpiUri('phonepe', params),
      paytm: buildAppSpecificUpiUri('paytm', params),
      bhim: buildAppSpecificUpiUri('bhim', params),
      generic: buildUpiPaymentUri(params),
    };
  }, [order, effectiveUpiId, effectiveBeneficiary, upiConfig.description]);

  useEffect(() => {
    let active = true;
    if (!upiUri) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: 260,
      margin: 2,
      color: {
        dark: '#09090B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  const handleCopy = (label: string, value: string) => {
    if (!value || !navigator.clipboard) return;
    void navigator.clipboard.writeText(value).then(() => {
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 2000);
    });
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !user || submittingProof) return;

    const cleanUtr = utrInput.trim();
    if (!isValidUpiUtr(cleanUtr)) {
      setErrorMsg('Enter a valid 12-digit UPI UTR / Transaction Reference ID (6-40 alphanumeric characters).');
      return;
    }

    setSubmittingProof(true);
    setErrorMsg(null);
    setStatusNote(null);
    try {
      const res = await submitUpiProofOnBackend({
        orderId: order.orderId,
        referenceNumber: cleanUtr,
        notes: proofNotes.trim() || undefined,
        uid: user.uid,
      });

      if (res.alreadyVerified || res.status === 'verified') {
        clearSelectedPlan();
        navigate('/checkout/success');
        return;
      }

      setOrder((prev) =>
        prev
          ? {
              ...prev,
              referenceNumber: res.referenceNumber || cleanUtr,
              upiSubmittedAtIso: res.upiSubmittedAtIso || new Date().toISOString(),
              status: 'pending_verification',
            }
          : prev
      );
      setStatusNote(
        res.message ||
          'UTR reference submitted. Your payment remains awaiting staff verification until confirmed against the bank statement.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to submit UPI transaction reference.');
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleVerifyStatus = async () => {
    if (!order) return;
    setChecking(true);
    setErrorMsg(null);
    setStatusNote(null);
    try {
      const handledByBackend = await reconcileFromBackend(order);
      if (handledByBackend) return;

      const snap = await getDoc(doc(db, 'membershipOrders', order.orderId));
      if (snap.exists()) {
        const d = snap.data() as MembershipOrder;
        const st = String(d.status || '');
        if (st === 'verified') {
          clearSelectedPlan();
          navigate('/checkout/success');
          return;
        }
        if (st === 'failed' || st === 'cancelled' || st === 'rejected' || st === 'expired') {
          try {
            sessionStorage.setItem('gymrev_last_failure_status', st);
          } catch {
            // Ignore
          }
          navigate('/checkout/failed');
          return;
        }
      }

      setStatusNote(
        order.paymentMethod === 'front_desk'
          ? 'Payment is awaiting confirmation by our front-desk team.'
          : order.referenceNumber
          ? 'Your UTR has been logged and is awaiting verification by GYM REVOLUTION staff.'
          : 'Complete the UPI transfer using the UPI app intent or QR code above, then submit your 12-digit UTR reference.'
      );
    } catch {
      setErrorMsg('Unable to reach verification server right now.');
    } finally {
      setChecking(false);
    }
  };

  const handleCancelPaymentAttempt = async () => {
    if (!order || !user || cancelling) return;
    setCancelling(true);
    setErrorMsg(null);
    try {
      const res = await cancelOrderOnBackend({
        orderId: order.orderId,
        uid: user.uid,
        reason: 'Cancelled by member before verification',
      });
      if (!res.success) {
        setErrorMsg(res.error || 'Unable to cancel this payment attempt right now.');
        return;
      }
      try {
        sessionStorage.setItem('gymrev_last_failure_status', 'cancelled');
        sessionStorage.setItem(
          'gymrev_last_failure_reason',
          'You cancelled this Direct UPI payment attempt. No membership charges were processed.'
        );
      } catch {
        // Ignore
      }
      navigate('/checkout/failed');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to cancel payment attempt.');
    } finally {
      setCancelling(false);
    }
  };

  const isDirectUpi = order?.paymentMethod === 'upi';
  const utrSubmitted = Boolean(order?.referenceNumber);

  return (
    <div className="min-h-screen bg-[#080808] text-[#FFFFFF] py-12 sm:py-16 px-4 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-2xl rounded-3xl border border-[#242424] bg-[#111111] p-6 sm:p-10 shadow-2xl space-y-7">
        <div className="text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1C0A0B] border border-[#DC2626]/40 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
            <Clock className="h-3.5 w-3.5" />
            <span>
              {utrSubmitted
                ? 'UTR SUBMITTED · AWAITING STAFF VERIFICATION'
                : isDirectUpi
                ? 'DIRECT UPI PAYMENT · PENDING'
                : 'FRONT-DESK VERIFICATION · PENDING'}
            </span>
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
            {isDirectUpi ? 'Complete Direct UPI Payment' : 'Front-Desk Verification Pending'}
          </h1>
          <p className="text-sm text-[#A1A1A1] max-w-lg mx-auto">
            {isDirectUpi
              ? 'Scan the QR code below or open your UPI app to transfer the exact membership fee, then submit your 12-digit UTR number. Your pass activates once staff confirms the receipt.'
              : 'Your membership order has been logged. Please complete payment at the GYM REVOLUTION reception desk for activation.'}
          </p>
        </div>

        {order && (
          <div className="rounded-2xl border border-[#202020] bg-[#0B0B0B] p-5 space-y-2.5 text-xs">
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Selected Plan</span>
              <span className="font-bold text-white">
                {order.planName} ({order.durationLabel})
              </span>
            </div>
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Exact Payable Amount</span>
              <span className="font-mono text-base font-bold text-[#FFFFFF]">
                ₹{order.amountInr.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Order / Payment ID</span>
              <span className="font-mono text-[#D4D4D8]">
                {order.orderId}
                {order.paymentId ? ` · ${order.paymentId}` : ''}
              </span>
            </div>
            {order.transactionRef && (
              <div className="flex justify-between items-center pb-2 border-b border-[#1A1A1A]">
                <span className="text-[#8E8E8E]">Transaction Reference</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[#EF4444]">{order.transactionRef}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('ref', order.transactionRef || '')}
                    className="rounded border border-[#2A2A2E] bg-[#161618] px-2 py-0.5 text-[10px] text-[#D4D4D8] hover:text-white cursor-pointer"
                  >
                    {copiedField === 'ref' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Verification Status</span>
              <span className="font-semibold uppercase text-[#FCD34D]">
                {formatOrderStatusLabel(order.status)}
              </span>
            </div>
            {order.expiresAtIso && (
              <div className="flex justify-between">
                <span className="text-[#8E8E8E]">Payment Window Expires</span>
                <span className="font-mono text-[#D4D4D8]">
                  {new Date(order.expiresAtIso).toLocaleString()}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Direct UPI QR Code & App Intent */}
        {isDirectUpi && effectiveUpiId && (
          <div className="rounded-2xl border border-[#27272A] bg-[#0B0B0B] p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-5 flex flex-col items-center justify-center">
                {qrDataUrl ? (
                  <div className="rounded-2xl bg-white p-3 shadow-lg">
                    <img
                      src={qrDataUrl}
                      alt={`Direct UPI QR for ${effectiveBeneficiary}`}
                      className="h-44 w-44 object-contain"
                    />
                  </div>
                ) : (
                  <div className="h-48 w-48 rounded-2xl border border-[#242428] bg-[#141416] flex items-center justify-center text-xs text-[#8E8E93]">
                    Generating UPI QR...
                  </div>
                )}
                <p className="mt-2.5 text-[10px] uppercase tracking-wider text-[#8E8E93]">
                  Scan with GPay / PhonePe / Paytm
                </p>
              </div>

              <div className="sm:col-span-7 space-y-3 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                    Beneficiary Name
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold uppercase text-white">
                    {effectiveBeneficiary}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                    Official Business UPI ID
                  </p>
                  <div className="mt-1 flex items-center gap-2 rounded-lg border border-[#27272A] bg-[#121215] px-3 py-2">
                    <span className="font-mono text-white truncate flex-1">{effectiveUpiId}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('upi', effectiveUpiId)}
                      className="inline-flex items-center gap-1 rounded border border-[#2E2E34] bg-[#1C1C20] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#E4E4E7] hover:border-white cursor-pointer"
                    >
                      {copiedField === 'upi' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy UPI</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>



                {upiUri && (
                  <div className="pt-2 space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                      Choose UPI Application to Pay:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <a
                        href={appUpiUris.gpay || upiUri}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2A2A2E] bg-[#141416] hover:border-[#DC2626] px-3 py-2.5 text-[11px] font-semibold text-white transition-colors"
                      >
                        <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Google Pay</span>
                      </a>
                      <a
                        href={appUpiUris.phonepe || upiUri}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2A2A2E] bg-[#141416] hover:border-[#DC2626] px-3 py-2.5 text-[11px] font-semibold text-white transition-colors"
                      >
                        <Smartphone className="h-3.5 w-3.5 text-purple-400" />
                        <span>PhonePe</span>
                      </a>
                      <a
                        href={appUpiUris.paytm || upiUri}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2A2A2E] bg-[#141416] hover:border-[#DC2626] px-3 py-2.5 text-[11px] font-semibold text-white transition-colors"
                      >
                        <Smartphone className="h-3.5 w-3.5 text-sky-400" />
                        <span>Paytm</span>
                      </a>
                      <a
                        href={appUpiUris.bhim || upiUri}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2A2A2E] bg-[#141416] hover:border-[#DC2626] px-3 py-2.5 text-[11px] font-semibold text-white transition-colors"
                      >
                        <Smartphone className="h-3.5 w-3.5 text-[#DC2626]" />
                        <span>BHIM / Other</span>
                      </a>
                    </div>
                    <a
                      href={upiUri}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] px-4 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors"
                    >
                      <Smartphone className="h-4 w-4" />
                      <span>Launch Default UPI App / Intent</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* UTR Submission Form & Confirmation Question */}
            <form
              onSubmit={(e) => void handleSubmitUtr(e)}
              className="border-t border-[#1E1E22] pt-5 space-y-3.5"
            >
              <div className="rounded-xl border border-[#27272A] bg-[#141417] p-4 space-y-1.5">
                <p className="font-display text-sm font-bold uppercase text-white">
                  Did you complete the payment?
                </p>
                <p className="text-xs text-[#A1A1AA]">
                  Once you have successfully transferred ₹{order?.amountInr.toLocaleString('en-IN')} via your UPI app, enter your 12-digit UTR or UPI reference number below to submit for verification.
                </p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="upi-utr-input"
                  className="text-[11px] font-bold uppercase tracking-wider text-[#FFFFFF] flex items-center gap-1.5"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#DC2626]" />
                  <span>Submit Payment Proof (12-Digit UTR / UPI Ref No.)</span>
                </label>
                {utrSubmitted && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Recorded</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  id="upi-utr-input"
                  type="text"
                  maxLength={40}
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="Enter 12-digit UTR (e.g. 421985412367)"
                  className="sm:col-span-8 h-11 rounded-xl border border-[#2E2E34] bg-[#121215] px-3.5 font-mono text-xs text-white focus:border-[#DC2626] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingProof}
                  className="sm:col-span-4 h-11 rounded-xl border border-[#DC2626] bg-[#220B0D] hover:bg-[#DC2626] px-4 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submittingProof
                    ? 'Saving UTR...'
                    : utrSubmitted
                    ? 'Update UTR'
                    : 'Submit UTR'}
                </button>
              </div>
              <input
                type="text"
                maxLength={140}
                value={proofNotes}
                onChange={(e) => setProofNotes(e.target.value)}
                placeholder="Optional note (e.g. Paid via Google Pay from HDFC account)"
                className="h-10 w-full rounded-xl border border-[#222226] bg-[#101012] px-3.5 text-xs text-[#D4D4D8] focus:border-[#DC2626] focus:outline-none"
              />
            </form>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-[#451417] bg-[#19090A] p-4 text-xs text-[#FCA5A5] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusNote && (
          <div className="rounded-xl border border-[#593D10] bg-[#211808] p-4 text-xs text-[#FCD34D] text-center">
            {statusNote}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={checking || submittingProof || cancelling}
            onClick={() => void handleVerifyStatus()}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] py-4 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking Verification Status...' : 'Check Verification Status'}</span>
          </button>

          {order && (
            <button
              type="button"
              disabled={cancelling || checking || submittingProof}
              onClick={() => void handleCancelPaymentAttempt()}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#2C2C2C] bg-[#161616] hover:border-[#DC2626] py-3 font-display text-xs font-semibold uppercase tracking-wider text-[#D4D4D8] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <XCircle className="h-4 w-4 text-[#EF4444]" />
              <span>{cancelling ? 'Cancelling Attempt...' : 'Cancel Payment Attempt'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('/member')}
            className="w-full flex items-center justify-center gap-1.5 text-xs text-[#8E8E8E] hover:text-white pt-2 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Member Dashboard</span>
          </button>
        </div>
      </div>
    </div>
  );
};
