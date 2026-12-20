/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BusinessProfileSettings, MembershipOrder } from '../types/platform';

export interface ReceiptExtraOptions {
  referenceNumber?: string;
  recordedByName?: string;
  businessProfile?: Pick<BusinessProfileSettings, 'gymName' | 'address' | 'contactNumber' | 'email'>;
}

function escapeHtml(raw?: string | number | null): string {
  const s = raw == null ? '' : String(raw);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getReceiptBadgeStyle(status: MembershipOrder['status']): {
  label: string;
  bg: string;
  color: string;
  border: string;
} {
  switch (status) {
    case 'verified':
      return { label: 'Verified Paid', bg: '#064E3B', color: '#6EE7B7', border: '#047857' };
    case 'refunded':
      return { label: 'Refunded', bg: '#3B0D14', color: '#FCA5A5', border: '#7F1D1D' };
    case 'rejected':
      return { label: 'Rejected', bg: '#3B0D14', color: '#FCA5A5', border: '#7F1D1D' };
    case 'failed':
      return { label: 'Payment Failed', bg: '#3B0D14', color: '#FCA5A5', border: '#7F1D1D' };
    case 'expired':
      return { label: 'Expired', bg: '#262626', color: '#D4D4D4', border: '#404040' };
    case 'cancelled':
      return { label: 'Cancelled', bg: '#262626', color: '#D4D4D4', border: '#404040' };
    case 'initiated':
      return { label: 'Initiated', bg: '#452704', color: '#FCD34D', border: '#92400E' };
    case 'awaiting_member_submission':
      return { label: 'Awaiting Submission', bg: '#452704', color: '#FCD34D', border: '#92400E' };
    default:
      return { label: 'Pending Verification', bg: '#452704', color: '#FCD34D', border: '#92400E' };
  }
}

export function generateMembershipReceiptHtml(
  order: MembershipOrder,
  receiptNumber: string,
  extra?: ReceiptExtraOptions
): string {
  const rawDate = order.paymentDateIso || order.createdAtIso;
  const verifiedDate = rawDate
    ? new Date(rawDate).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN');

  const gymNameRaw = (extra?.businessProfile?.gymName || 'GYM REVOLUTION').trim();
  const gymNameEscaped = escapeHtml(gymNameRaw);
  const gymAddressEscaped = escapeHtml(
    extra?.businessProfile?.address || 'SP Ring Road, New Shahibaug'
  );
  const gymContactLine = [extra?.businessProfile?.contactNumber, extra?.businessProfile?.email]
    .filter(Boolean)
    .map((val) => escapeHtml(val))
    .join(' &middot; ');

  const resolvedReceiptNo = escapeHtml(order.receiptNumber || receiptNumber);
  const badge = getReceiptBadgeStyle(order.status);
  const refNo = escapeHtml(extra?.referenceNumber || order.referenceNumber || order.transactionRef || order.paymentId || '');
  const recordedBy = escapeHtml(extra?.recordedByName || order.recordedByName || '');
  const refundAmt = Number(order.refundedAmountInr || 0);
  const methodLabel = escapeHtml((order.paymentMethod || 'upi').replace(/_/g, ' '));

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${gymNameEscaped} - Official Receipt ${resolvedReceiptNo}</title>
  <style>
    body { background-color: #080808; color: #FFFFFF; font-family: system-ui, -apple-system, sans-serif; padding: 40px; margin: 0; }
    .receipt-card { max-width: 680px; margin: 0 auto; background: #111111; border: 1px solid #2B2B2B; border-radius: 16px; padding: 40px; box-shadow: 0 20px 40px rgba(0,0,0,0.8); }
    .header { border-bottom: 2px solid #DC2626; padding-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .brand { font-size: 24px; font-weight: 900; letter-spacing: 0.1em; color: #FFFFFF; text-transform: uppercase; font-family: monospace; }
    .brand span { color: #DC2626; }
    .badge { display: inline-block; background: ${badge.bg}; color: ${badge.color}; border: 1px solid ${badge.border}; padding: 6px 12px; border-radius: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; }
    .meta { margin-top: 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; font-size: 13px; color: #A1A1A1; }
    .meta strong { color: #FFFFFF; display: block; font-size: 14px; margin-top: 4px; word-break: break-word; }
    .table { width: 100%; margin-top: 32px; border-collapse: collapse; }
    .table th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #8E8E8E; border-bottom: 1px solid #262626; padding-bottom: 12px; }
    .table td { padding: 16px 0; border-bottom: 1px solid #1C1C1C; font-size: 14px; }
    .total-row { display: flex; justify-content: space-between; align-items: center; margin-top: 24px; padding-top: 24px; border-top: 2px solid #262626; font-size: 18px; font-weight: bold; }
    .total-amount { color: #DC2626; font-size: 24px; font-family: monospace; }
    .refund-box { margin-top: 16px; padding: 12px 16px; border-radius: 10px; border: 1px solid #5C1A20; background: #1C0A0C; font-size: 12px; color: #FCA5A5; }
    .footer { margin-top: 40px; text-align: center; font-size: 11px; color: #666666; border-top: 1px solid #1A1A1A; padding-top: 20px; }
    @media print {
      body { background: #FFFFFF; color: #000000; padding: 0; }
      .receipt-card { background: #FFFFFF; border: none; box-shadow: none; color: #000000; }
      .brand { color: #000000; }
      .meta { color: #555555; }
      .meta strong { color: #000000; }
      .table th { color: #555555; border-bottom: 1px solid #CCCCCC; }
      .table td { border-bottom: 1px solid #EEEEEE; color: #000000; }
    }
  </style>
</head>
<body>
  <div class="receipt-card">
    <div class="header">
      <div>
        <div class="brand">${gymNameEscaped}</div>
        <p style="font-size: 12px; color: #8E8E8E; margin: 4px 0 0 0;">${gymAddressEscaped} &middot; Official Membership Receipt</p>
      </div>
      <div style="text-align: right;">
        <span class="badge">${escapeHtml(badge.label)}</span>
        <p style="font-size: 11px; color: #8E8E8E; text-align: right; margin: 6px 0 0 0;">Receipt #${resolvedReceiptNo}</p>
      </div>
    </div>

    <div class="meta">
      <div>
        <span>Member Name</span>
        <strong>${escapeHtml(order.memberName)}</strong>
      </div>
      <div>
        <span>Member ID</span>
        <strong style="font-family: monospace;">${escapeHtml(order.uid)}</strong>
      </div>
      <div>
        <span>Payment Date</span>
        <strong>${escapeHtml(verifiedDate)}</strong>
      </div>
      <div>
        <span>Order Reference</span>
        <strong style="font-family: monospace;">${escapeHtml(order.orderId)}</strong>
      </div>
      <div>
        <span>Payment Method</span>
        <strong style="text-transform: uppercase;">${methodLabel}</strong>
      </div>
      ${
        refNo
          ? `<div><span>Transaction / Reference ID</span><strong style="font-family: monospace;">${refNo}</strong></div>`
          : ''
      }
      ${
        recordedBy
          ? `<div><span>Recorded By Staff</span><strong>${recordedBy}</strong></div>`
          : ''
      }
    </div>

    <table class="table">
      <thead>
        <tr>
          <th>Membership Tier Description</th>
          <th>Duration</th>
          <th style="text-align: right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${escapeHtml(order.planName)}</strong>
            <div style="font-size: 11px; color: #8E8E8E; margin-top: 2px;">${gymNameEscaped} Full Floor &amp; Facility Access</div>
          </td>
          <td>${escapeHtml(order.durationLabel)}</td>
          <td style="text-align: right; font-family: monospace;">₹${Number(order.amountInr || 0).toLocaleString('en-IN')}</td>
        </tr>
      </tbody>
    </table>

    <div class="total-row">
      <span>${order.status === 'verified' ? 'Total Paid Amount' : 'Recorded Order Amount'}</span>
      <span class="total-amount">₹${Number(order.amountInr || 0).toLocaleString('en-IN')}</span>
    </div>

    ${
      refundAmt > 0 || order.status === 'refunded'
        ? `<div class="refund-box">
            <strong>Refund / Reversal Recorded:</strong> ₹${refundAmt.toLocaleString('en-IN')}
            ${order.refundReason ? ` &mdash; ${escapeHtml(order.refundReason)}` : ''}
           </div>`
        : ''
    }

    <div class="footer">
      <p>${gymNameEscaped} &middot; Authorized Electronic Receipt &middot; Valid for club entry &amp; locker privileges.</p>
      ${gymContactLine ? `<p>${gymContactLine}</p>` : ''}
      <p>Thank you for training with discipline.</p>
    </div>
  </div>
</body>
</html>
  `;
}

export function downloadOrderReceipt(
  order: MembershipOrder,
  extra?: ReceiptExtraOptions
): void {
  const receiptNum =
    order.receiptNumber || `REC-${order.orderId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`;
  const html = generateMembershipReceiptHtml(order, receiptNum, extra);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gym-revolution-receipt-${order.orderId}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
