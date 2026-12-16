/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, LifeBuoy, RefreshCcw, ShieldAlert } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from '../../../context/RouterContext';
import { db } from '../../../lib/firebase';
import { MembershipOrder } from '../../../types/platform';

export const CheckoutFailedPage: React.FC = () => {
  const { navigate } = useRouter();
  const [failedOrder, setFailedOrder] = useState<MembershipOrder | null>(null);
  const [failureReason, setFailureReason] = useState<string>(
    'Your payment verification was cancelled or did not complete. No membership charges have been applied.'
  );

  useEffect(() => {
    try {
      const storedReason = sessionStorage.getItem('gymrev_last_failure_reason');
      if (storedReason) {
        setFailureReason(storedReason);
      }
      const orderId = sessionStorage.getItem('gymrev_last_order_id');
      if (orderId) {
        getDoc(doc(db, 'membershipOrders', orderId))
          .then((snap) => {
            if (snap.exists()) {
              const d = snap.data() as MembershipOrder;
              setFailedOrder({
                orderId: String(d.orderId || snap.id),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || ''),
                planId: String(d.planId || ''),
                planName: String(d.planName || ''),
                durationLabel: String(d.durationLabel || ''),
                priceDisplay: String(d.priceDisplay || ''),
                amountInr: Number(d.amountInr || 0),
                paymentMethod: d.paymentMethod || 'upi',
                autoPayConsent: Boolean(d.autoPayConsent),
                status: d.status || 'failed',
                paymentId: d.paymentId ? String(d.paymentId) : undefined,
                transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
                referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
                createdAtIso: '',
              });
            }
          })
          .catch(() => {});
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#080808] text-[#FFFFFF] py-16 px-6 flex items-center justify-center">
      <div className="w-full max-w-xl rounded-3xl border border-[#242424] bg-[#111111] p-8 sm:p-10 shadow-2xl space-y-8">
        <div className="text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#451417] bg-[#19090A]">
            <AlertTriangle className="h-8 w-8 text-[#DC2626]" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#19090A] border border-[#DC2626]/40 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>PAYMENT FAILED OR DECLINED</span>
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
            Transaction Could Not Be Completed
          </h1>
          <p className="text-sm text-[#A1A1A1] max-w-md mx-auto">
            {failureReason}
          </p>
        </div>

        {failedOrder && (
          <div className="rounded-2xl border border-[#202020] bg-[#0B0B0B] p-5 space-y-2.5 text-xs">
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Order Reference</span>
              <span className="font-mono text-[#FCA5A5]">{failedOrder.orderId}</span>
            </div>
            <div className="flex justify-between pb-2 border-b border-[#1A1A1A]">
              <span className="text-[#8E8E8E]">Plan</span>
              <span className="font-semibold text-white">{failedOrder.planName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E8E8E]">Attempted Amount</span>
              <span className="font-mono text-white">₹{failedOrder.amountInr.toLocaleString('en-IN')}</span>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] py-4 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
          >
            <RefreshCcw className="h-4 w-4" />
            <span>Retry Payment</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/membership')}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#303030] bg-[#181818] py-3.5 font-display text-xs font-semibold uppercase tracking-wider text-[#D4D4D4] hover:text-white hover:border-[#DC2626] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to Membership Plans</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/member/support')}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#222] bg-[#111] py-3.5 font-display text-xs font-semibold uppercase tracking-wider text-[#8E8E8E] hover:text-white cursor-pointer"
          >
            <LifeBuoy className="h-4 w-4 text-[#DC2626]" />
            <span>Contact Front-Desk Support</span>
          </button>
        </div>
      </div>
    </div>
  );
};
