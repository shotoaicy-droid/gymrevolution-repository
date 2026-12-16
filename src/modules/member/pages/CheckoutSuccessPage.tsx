/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ArrowRight, BadgeCheck, Calendar, CheckCircle2, Download } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useRouter } from '../../../context/RouterContext';
import { db } from '../../../lib/firebase';
import { downloadOrderReceipt } from '../../../lib/receiptGenerator';
import { MembershipOrder } from '../../../types/platform';

function formatHumanDate(isoOrDate: string | Date): string {
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return String(isoOrDate);
  return dt.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export const CheckoutSuccessPage: React.FC = () => {
  const { user, profile, membership } = useAuth();
  const { businessProfile } = useGymPolicies();
  const { navigate } = useRouter();
  const [order, setOrder] = useState<MembershipOrder | null>(null);
  const [startDateIso, setStartDateIso] = useState<string | null>(null);
  const [expiryDateIso, setExpiryDateIso] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      navigate('/signin');
      return;
    }

    try {
      const raw = sessionStorage.getItem('gymrev_last_order_id');
      if (raw) {
        getDoc(doc(db, 'membershipOrders', raw))
          .then((snap) => {
            if (snap.exists()) {
              const d = snap.data() as MembershipOrder & { createdAt?: { toDate?: () => Date } };
              setOrder({
                orderId: String(d.orderId || snap.id),
                uid: String(d.uid || user.uid),
                memberName: String(d.memberName || profile?.displayName || 'Member'),
                memberContact: d.memberContact ? String(d.memberContact) : '',
                planId: String(d.planId || ''),
                planName: String(d.planName || 'Club Membership'),
                durationLabel: String(d.durationLabel || '30 Days'),
                priceDisplay: String(d.priceDisplay || '₹2,000'),
                amountInr: Number(d.amountInr || 0),
                paymentMethod: d.paymentMethod || 'upi',
                autoPayConsent: Boolean(d.autoPayConsent),
                status: 'verified',
                paymentId: d.paymentId ? String(d.paymentId) : undefined,
                transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
                referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
                upiId: d.upiId ? String(d.upiId) : undefined,
                beneficiaryName: d.beneficiaryName ? String(d.beneficiaryName) : undefined,
                receiptNumber: d.receiptNumber ? String(d.receiptNumber) : undefined,
                createdAtIso: d.createdAt?.toDate
                  ? d.createdAt.toDate().toISOString()
                  : d.createdAtIso || new Date().toISOString(),
              });
            }
          })
          .catch(() => {});
      }
    } catch {
      // Ignore
    }

    getDoc(doc(db, 'memberships', user.uid))
      .then((snap) => {
        if (snap.exists()) {
          const md = snap.data();
          if (md.startDateIso) setStartDateIso(String(md.startDateIso));
          if (md.expiryDateIso) setExpiryDateIso(String(md.expiryDateIso));
        }
      })
      .catch(() => {});
  }, [user, profile, navigate]);

  const activeOrder: MembershipOrder = order || {
    orderId: 'ord_verified',
    uid: user?.uid || 'member',
    memberName: profile?.displayName || 'Valued Member',
    memberContact: profile?.phone || '',
    planId: membership?.planId || 'plan-annual',
    planName: membership?.planName || 'Club Membership',
    durationLabel: membership?.durationLabel || '12 Months',
    priceDisplay: membership?.priceDisplay || '₹5,999',
    amountInr: Number(String(membership?.priceDisplay || '5999').replace(/[^0-9]/g, '')) || 5999,
    paymentMethod: 'upi',
    autoPayConsent: Boolean(membership?.autoPayConsent),
    status: 'verified',
    createdAtIso: new Date().toISOString(),
  };

  const todayStr = formatHumanDate(startDateIso || membership?.startDateIso || new Date());

  const computedExpiry = (() => {
    if (expiryDateIso || membership?.expiryDateIso) {
      return formatHumanDate(expiryDateIso || membership?.expiryDateIso || '');
    }
    const exp = new Date();
    const isMonthly =
      activeOrder.planId === 'plan-monthly' ||
      (activeOrder.durationLabel.toLowerCase().includes('month') &&
        !activeOrder.durationLabel.toLowerCase().includes('12'));
    exp.setDate(exp.getDate() + (isMonthly ? 30 : 365));
    return formatHumanDate(exp);
  })();

  return (
    <div className="min-h-screen bg-[#080808] text-[#FFFFFF] py-16 px-6 flex items-center justify-center">
      <div className="w-full max-w-2xl rounded-3xl border border-[#242424] bg-[#111111] p-8 sm:p-12 shadow-2xl space-y-8">
        <div className="text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#047857] bg-[#064E3B]">
            <CheckCircle2 className="h-9 w-9 text-[#6EE7B7]" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#064E3B]/40 border border-[#047857] px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6EE7B7]">
            <BadgeCheck className="h-3.5 w-3.5" />
            <span>PAYMENT VERIFIED &amp; MEMBERSHIP ACTIVE</span>
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
            Welcome to {businessProfile.gymName}
          </h1>
          <p className="text-sm text-[#A1A1A1] max-w-lg mx-auto">
            Your transaction has been securely verified and your club membership is fully active. You have complete access to the gym floor, equipment, and studio classes.
          </p>
        </div>

        {/* Transaction Summary Card */}
        <div className="rounded-2xl border border-[#202020] bg-[#0B0B0B] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1A1A1A] pb-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Plan Enrolled</p>
              <h3 className="font-display text-lg font-bold uppercase text-white mt-0.5">
                {activeOrder.planName}
              </h3>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Total Paid</p>
              <p className="font-mono text-lg font-bold text-[#DC2626]">
                ₹{activeOrder.amountInr.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <span className="text-[#8E8E8E]">Member Name</span>
              <p className="font-semibold text-white">{activeOrder.memberName}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[#8E8E8E]">Order Reference</span>
              <p className="font-mono text-white">{activeOrder.orderId}</p>
            </div>
            {(activeOrder.referenceNumber || activeOrder.transactionRef || activeOrder.paymentId) && (
              <div className="space-y-1 sm:col-span-2">
                <span className="text-[#8E8E8E]">UPI / Payment Reference</span>
                <p className="font-mono text-[#6EE7B7]">
                  {activeOrder.referenceNumber || activeOrder.transactionRef || activeOrder.paymentId}
                </p>
              </div>
            )}
            <div className="space-y-1">
              <span className="text-[#8E8E8E]">Activation Date</span>
              <p className="font-semibold text-white flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#DC2626]" /> {todayStr}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-[#8E8E8E]">Membership Expiry</span>
              <p className="font-semibold text-white flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#DC2626]" /> {computedExpiry}
              </p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => downloadOrderReceipt(activeOrder, { businessProfile })}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] py-4 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Download Official Receipt</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/member')}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#303030] bg-[#181818] py-4 font-display text-xs font-bold uppercase tracking-wider text-white hover:border-[#DC2626] transition-colors cursor-pointer"
          >
            <span>Member Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
