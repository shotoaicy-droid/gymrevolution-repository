/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { BarChart3, Download, ShieldAlert } from 'lucide-react';
import { formatInr, StaffPortalSharedProps } from '../../types/staffPortal';

export const StaffReportsSection: React.FC<StaffPortalSharedProps> = ({
  staffPermissions,
  members,
  orders,
  attendanceRecords,
  classBookings,
  enquiries,
}) => {
  const [reportTab, setReportTab] = useState<'overview' | 'memberships' | 'attendance' | 'financial' | 'enquiries'>('overview');

  useEffect(() => {
    if (reportTab === 'financial' && !staffPermissions.viewFinancialReports) {
      setReportTab('overview');
    } else if (reportTab === 'enquiries' && !staffPermissions.viewEnquiries) {
      setReportTab('overview');
    }
  }, [reportTab, staffPermissions.viewFinancialReports, staffPermissions.viewEnquiries]);

  if (!staffPermissions.viewReports) {
    return (
      <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#EF3340]" />
        <h2 className="font-display text-lg font-bold uppercase text-white">Reports Access Restricted</h2>
        <p className="text-xs text-[#FCA5A5]">
          Your role does not currently include permission to access analytics &amp; reports.
        </p>
      </div>
    );
  }

  const verifiedOrders = orders.filter((o) => o.status === 'verified');
  const totalRevenue = verifiedOrders.reduce((s, o) => s + (o.amountInr || 0), 0);
  const activeCount = members.filter((m) => m.membershipStatus === 'active').length;
  const retentionRate = members.length > 0 ? Math.round((activeCount / members.length) * 100) : 0;
  const convertedEnquiries = enquiries.filter((e) => e.status === 'converted').length;
  const conversionRate = enquiries.length > 0 ? Math.round((convertedEnquiries / enquiries.length) * 100) : 0;

  // Plan popularity breakdown
  const planMap = new Map<string, number>();
  members.forEach((m) => {
    const k = m.planName || 'Unassigned';
    planMap.set(k, (planMap.get(k) || 0) + 1);
  });
  const planRows = Array.from(planMap.entries()).sort((a, b) => b[1] - a[1]);

  // Payment methods breakdown
  const upiTotal = verifiedOrders.filter((o) => o.paymentMethod === 'upi').reduce((s, o) => s + o.amountInr, 0);
  const cardTotal = verifiedOrders.filter((o) => o.paymentMethod === 'card_gateway').reduce((s, o) => s + o.amountInr, 0);
  const deskTotal = verifiedOrders.filter((o) => o.paymentMethod === 'front_desk').reduce((s, o) => s + o.amountInr, 0);

  const exportSummaryCsv = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Total Registered Members', String(members.length)],
      ['Active Memberships', String(activeCount)],
      ['Active Rate %', `${retentionRate}%`],
      ['Total Attendance Logs', String(attendanceRecords.length)],
      ['Active Studio Bookings', String(classBookings.filter((b) => b.status === 'booked').length)],
      ['Total Enquiries', String(enquiries.length)],
      ['Enquiry Conversion Rate', `${conversionRate}%`],
    ];
    if (staffPermissions.viewFinancialReports) {
      rows.push(['Verified Revenue (INR)', String(totalRevenue)]);
    }
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gym-revolution-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#EF3340]" />
            <span>Club Analytics &amp; Operational Reports</span>
          </h2>
          <p className="text-xs text-[#8E8E8E] mt-0.5">
            Live summaries computed directly from registered members, attendance, bookings, and enquiry pipelines.
          </p>
        </div>

        <button
          type="button"
          onClick={exportSummaryCsv}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3.5 text-xs font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[#EF3340]" />
          <span>Export Summary CSV</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Overview', show: true },
          { id: 'memberships', label: 'Memberships & Plans', show: true },
          { id: 'attendance', label: 'Attendance & Classes', show: true },
          { id: 'financial', label: 'Financial Revenue', show: staffPermissions.viewFinancialReports },
          { id: 'enquiries', label: 'Lead Conversion', show: staffPermissions.viewEnquiries },
        ]
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportTab(t.id as typeof reportTab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                reportTab === t.id
                  ? 'bg-[#E11D2E] text-white'
                  : 'border border-[#262626] bg-[#141414] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {reportTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#8E8E8E]">Active Plan Ratio</p>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{retentionRate}%</p>
            <p className="text-xs text-[#7A7A7A]">{activeCount} of {members.length} profiles active</p>
          </div>
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#8E8E8E]">Check-Ins Recorded</p>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{attendanceRecords.length}</p>
            <p className="text-xs text-[#7A7A7A]">Member self-logs + desk + coaching logs</p>
          </div>
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#8E8E8E]">Lead Conversion Rate</p>
            <p className="font-display text-3xl font-bold text-[#EF3340] tabular-nums">{conversionRate}%</p>
            <p className="text-xs text-[#7A7A7A]">{convertedEnquiries} converted out of {enquiries.length}</p>
          </div>
        </div>
      )}

      {reportTab === 'memberships' && (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
          <h3 className="font-display text-lg font-bold uppercase text-white">Plan Popularity</h3>
          <div className="space-y-3">
            {planRows.map(([planName, count]) => {
              const pct = members.length > 0 ? Math.round((count / members.length) * 100) : 0;
              return (
                <div key={planName} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-white font-medium">{planName}</span>
                    <span className="font-mono text-[#A3A3A3] tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#1C1C1C] overflow-hidden">
                    <div className="h-full bg-[#E11D2E]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {planRows.length === 0 && <p className="text-xs text-[#8E8E8E]">No member plan records yet.</p>}
          </div>
        </div>
      )}

      {reportTab === 'attendance' && (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4 text-xs">
          <h3 className="font-display text-lg font-bold uppercase text-white">Check-In Channel Split</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Reception Desk QR</p>
              <p className="font-display text-2xl font-bold text-[#EF3340] tabular-nums mt-1">
                {
                  attendanceRecords.filter(
                    (a) => a.checkInMethod === 'reception_qr' || a.checkInMethod === 'qr_scan'
                  ).length
                }
              </p>
            </div>
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Online Check-In</p>
              <p className="font-display text-2xl font-bold text-[#10B981] tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'online').length}
              </p>
            </div>
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Front-Desk Assists</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'front_desk').length}
              </p>
            </div>
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Coaching Sessions</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'trainer_session').length}
              </p>
            </div>
          </div>
        </div>
      )}

      {reportTab === 'financial' && staffPermissions.viewFinancialReports && (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4 text-xs">
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Verified Collections Breakdown ({formatInr(totalRevenue)})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">UPI Payments</p>
              <p className="font-display text-2xl font-bold text-[#10B981] tabular-nums mt-1">
                {formatInr(upiTotal)}
              </p>
            </div>
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Card Gateway</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {formatInr(cardTotal)}
              </p>
            </div>
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Front Desk / Cash</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {formatInr(deskTotal)}
              </p>
            </div>
          </div>
        </div>
      )}

      {reportTab === 'enquiries' && staffPermissions.viewEnquiries && (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4 text-xs">
          <h3 className="font-display text-lg font-bold uppercase text-white">Enquiry Pipeline Distribution</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(['new', 'contacted', 'interested', 'converted', 'closed'] as const).map((s) => (
              <div key={s} className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-3 text-center">
                <p className="text-[10px] font-bold uppercase text-[#8E8E8E]">{s}</p>
                <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                  {enquiries.filter((e) => e.status === s).length}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
