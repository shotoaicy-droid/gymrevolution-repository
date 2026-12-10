/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../../../context/AuthContext';
import { useRouter } from '../../../context/RouterContext';
import { db } from '../../../lib/firebase';
import {
  activateMembershipAfterVerification,
  completeSandboxPaymentOnBackend,
  fetchBackendOrderStatus,
  markOrderFailedInFirestore,
  simulateBackendWebhook,
} from '../../../lib/paymentService';
import { MembershipOrder } from '../../../types/platform';

export const CheckoutPendingPage: React.FC = () => {
  const { user } = useAuth();
  const { navigate, clearSelectedPlan } = useRouter();
  const [checking, setChecking] = useState(false);
  const [processingSandbox, setProcessingSandbox] = useState(false);
  const [order, setOrder] = useState<MembershipOrder | null>(null);
  const [isLiveMerchant, setIsLiveMerchant] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const reconcileFromBackend = useCallback(
    async (targetOrder: MembershipOrder): Promise<boolean> => {
      if (!user) return false;
      const backend = await fetchBackendOrderStatus(targetOrder.orderId);
      if (typeof backend.isLiveMerchant === 'boolean') {
        setIsLiveMerchant(backend.isLiveMerchant);
      }
      if (backend.exists && backend.order) {
        const bStatus = String(backend.order.status || '');
        if (bStatus === 'verified') {
          await activateMembershipAfterVerification({
            uid: user.uid,
            orderId: targetOrder.orderId,
            paymentId: String(backend.order.razorpayPaymentId || `pay_wh_${Date.now()}`),
            planId: targetOrder.planId,
            planName: targetOrder.planName,
            durationLabel: targetOrder.durationLabel,
            priceDisplay: targetOrder.priceDisplay,
            amountInr: targetOrder.amountInr,
            autoPayConsent: targetOrder.autoPayConsent,
            startDateIso: backend.order.startDateIso,
            expiryDateIso: backend.order.expiryDateIso,
          });
          clearSelectedPlan();
          navigate('/checkout/success');
          return true;
        }
        if (bStatus === 'failed' || bStatus === 'cancelled') {
          await markOrderFailedInFirestore(
            targetOrder.orderId,
            backend.order.razorpayPaymentId,
            user.uid,
            targetOrder.planId,
            backend.order.failureReason
          );
          try {
            if (backend.order.failureReason) {
              sessionStorage.setItem(
                'gymrev_last_failure_reason',
                String(backend.order.failureReason)
              );
            }
          } catch {
            // Ignore storage failure
          }
          navigate('/checkout/failed');
          return true;
        }
      }
      return false;
    },
    [user, clearSelectedPlan, navigate]
  );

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
          status: (d.status as MembershipOrder['status']) || 'pending_verification',
          razorpayOrderId: d.razorpayOrderId ? String(d.razorpayOrderId) : undefined,
          razorpayPaymentId: d.razorpayPaymentId ? String(d.razorpayPaymentId) : undefined,
          createdAtIso: d.createdAt?.toDate
            ? d.createdAt.toDate().toISOString()
            : d.createdAtIso || new Date().toISOString(),
        };

        setOrder(parsedOrder);

        const st = String(parsedOrder.status || '');
        if (st === 'verified') {
          clearSelectedPlan();
          navigate('/checkout/success');
          return;
        }
        if (st === 'failed' || st === 'cancelled') {
          navigate('/checkout/failed');
          return;
        }

        // Also check backend webhook/order ledger on load
        void reconcileFromBackend(parsedOrder);
      },
      () => {
        // Non-blocking snapshot error
      }
    );

    return () => unsub();
  }, [user, navigate, clearSelectedPlan, reconcileFromBackend]);

  const handleVerifyStatus = async () => {
    if (!order) return;
    setChecking(true);
    setErrorMsg(null);
    setStatusNote(null);
    try {
      // 1. Check Express backend reconciliation ledger (webhook & gateway verification)
      const handledByBackend = await reconcileFromBackend(order);
      if (handledByBackend) return;

      // 2. Fallback check against Firestore server state (e.g. front-desk approval)
      const snap = await getDoc(doc(db, 'membershipOrders', order.orderId));
      if (snap.exists()) {
        const d = snap.data() as MembershipOrder;
        const st = String(d.status || '');
        if (st === 'verified') {
          clearSelectedPlan();
          navigate('/checkout/success');
          return;
        }
        if (st === 'failed' || st === 'cancelled') {
          navigate('/checkout/failed');
          return;
        }
      }

      setStatusNote(
        order.paymentMethod === 'front_desk'
          ? 'Payment is awaiting verification by our front-desk team.'
          : 'Gateway confirmation is still pending. If you completed payment, retry checking in a few seconds.'
      );
    } catch {
      setErrorMsg('Unable to reach verification server right now.');
    } finally {
      setChecking(false);
    }
  };

  const handleSandboxComplete = async () => {
    if (!order || !user || processingSandbox) return;
    setProcessingSandbox(true);
    setErrorMsg(null);
    try {
      const verifyResult = await completeSandboxPaymentOnBackend({
        orderId: order.orderId,
        uid: user.uid,
        planId: order.planId,
        memberName: order.memberName,
        memberContact: order.memberContact,
        paymentMethod: order.paymentMethod,
      });

      if (verifyResult.success) {
        await activateMembershipAfterVerification({
          uid: user.uid,
          orderId: order.orderId,
          paymentId: verifyResult.paymentId,
          planId: order.planId,
          planName: order.planName,
          durationLabel: order.durationLabel,
          priceDisplay: order.priceDisplay,
          amountInr: order.amountInr,
          autoPayConsent: order.autoPayConsent,
          startDateIso: verifyResult.startDateIso,
          expiryDateIso: verifyResult.expiryDateIso,
        });
        clearSelectedPlan();
        navigate('/checkout/success');
      } else {
        setErrorMsg(verifyResult.error || 'Sandbox payment verification failed.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to verify sandbox payment.');
    } finally {
      setProcessingSandbox(false);
    }
  };

  const handleSandboxFailWebhook = async () => {
    if (!order || !user || processingSandbox) return;
    setProcessingSandbox(true);
    setErrorMsg(null);
    try {
      const sim = await simulateBackendWebhook({
        eventType: 'payment.failed',
        orderId: order.orderId,
        uid: user.uid,
      });
      const failReason =
        sim?.orderStateAfterEvent?.failureReason || 'Payment was declined by issuing bank (Simulated).';
      await markOrderFailedInFirestore(
        order.orderId,
        sim?.orderStateAfterEvent?.razorpayPaymentId,
        user.uid,
        order.planId,
        failReason
      );
      try {
        sessionStorage.setItem('gymrev_last_failure_reason', failReason);
      } catch {
        // Ignore
      }
      navigate('/checkout/failed');
    } catch {
      setErrorMsg('Failed to dispatch payment.failed webhook test.');
    } finally {
      setProcessingSandbox(false);
    }
  };

  const showSandboxControls =
    order && order.paymentMethod !== 'front_desk' && !isLiveMerchant;

  return (
    <div className="min-h-screen bg-[#080808] text-[#FFFFFF] py-16 px-6 flex items-center justify-center">
      <div className="w-full max-w-xl rounded-3xl border border-[#242424] bg-[#111111] p-8 sm:p-10 shadow-2xl space-y-8">
        <div className="text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#3E1B1D] bg-[#1C0A0B]">
            <Loader2 className="h-8 w-8 text-[#DC2626] animate-spin" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1C0A0B] border border-[#DC2626]/40 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
            <Clock className="h-3.5 w-3.5" />
            <span>PAYMENT IN PROGRESS</span>
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
            Verifying Transaction
          </h1>
          <p className="text-sm text-[#A1A1A1] max-w-md mx-auto">
            {order?.paymentMethod === 'front_desk'
              ? 'Your membership reservation has been logged. Please complete payment at the GYM REVOLUTION reception desk for instant activation.'
              : 'Your payment order is awaiting secure server-side signature & webhook verification. Your membership will activate automatically upon confirmation.'}
          </p>
        </div>

        {order && (
          <div className="rounded-2xl border border-[#202020] bg-[#0B0B0B] p-5 space-y-3 text-xs">
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Selected Plan</span>
              <span className="font-bold text-white">{order.planName}</span>
            </div>
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Amount</span>
              <span className="font-mono text-white">
                ₹{order.amountInr.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Payment Method</span>
              <span className="uppercase text-[#D4D4D4]">
                {order.paymentMethod.replace('_', ' ')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E8E8E]">Order Reference</span>
              <span className="font-mono text-[#EF3340]">{order.orderId}</span>
            </div>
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
            disabled={checking || processingSandbox}
            onClick={() => void handleVerifyStatus()}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] py-4 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking Server Status...' : 'Check Payment Status'}</span>
          </button>

          {showSandboxControls && (
            <div className="rounded-2xl border border-[#262626] bg-[#0B0B0B] p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#A1A1A1]">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <CreditCard className="h-3.5 w-3.5 text-[#DC2626]" />
                  Razorpay Sandbox Verification
                </span>
                <span className="text-[10px] text-[#8E8E8E]">Server HMAC Mode</span>
              </div>
              <p className="text-[11px] text-[#8E8E8E] leading-relaxed">
                Live Razorpay merchant keys are not active yet. Use the server-signed test actions below to test end-to-end payment verification and webhook failure handling.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={checking || processingSandbox}
                  onClick={() => void handleSandboxComplete()}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#047857] bg-[#064E3B]/40 py-3 px-3 font-display text-[11px] font-bold uppercase tracking-wider text-[#6EE7B7] hover:bg-[#064E3B]/70 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{processingSandbox ? 'Verifying...' : 'Authorize Test Payment'}</span>
                </button>
                <button
                  type="button"
                  disabled={checking || processingSandbox}
                  onClick={() => void handleSandboxFailWebhook()}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#5C1A20] bg-[#1C0A0C] py-3 px-3 font-display text-[11px] font-bold uppercase tracking-wider text-[#FCA5A5] hover:bg-[#2A0E12] cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Simulate Failed Payment</span>
                </button>
              </div>
            </div>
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
