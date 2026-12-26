/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  ClipboardCheck,
  Users,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Filter,
  DollarSign,
  QrCode,
  Shield,
  Activity,
  ArrowUpRight,
  Eye,
  Check,
  X,
  FileText,
  ChevronRight,
  TrendingUp,
  Building2,
  Lock
} from 'lucide-react';
import {
  StaffPortalSharedProps,
  MemberDirectoryRow,
  formatInr
} from '../../types/staffPortal';
import {
  PhysicalMemberRecord,
  EnquiryRecord,
  AttendanceRecord,
  PaymentTransactionRecord,
  MembershipClaimRequest
} from '../../../../types/platform';

type DateFilterRange = 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom';
type FrontDeskVisibilityTab = 'overview' | 'registrations' | 'attendance' | 'enquiries' | 'payments' | 'receptionist_activity' | 'occupancy';

export interface FrontDeskManagementVisibilitySectionProps extends StaffPortalSharedProps {
  onOpenMemberProfile?: (uid: string) => void;
  onOpenFinanceSection?: () => void;
}

export const FrontDeskManagementVisibilitySection: React.FC<FrontDeskManagementVisibilitySectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  physicalMembers,
  enquiries,
  attendanceRecords,
  paymentTransactions,
  membershipClaims,
  staffRoles,
  onOpenMemberProfile,
  onOpenFinanceSection,
  onSetStatus,
  onSetError
}) => {
  const isOwnerOrManager = staffRole === 'owner' || staffRole === 'manager';
  const canSeeFinance = staffRole === 'owner' || (staffRole === 'manager' && (staffPermissions.verifyPayments || staffPermissions.viewFinancialReports));

  const [activeTab, setActiveTab] = useState<FrontDeskVisibilityTab>('overview');
  const [dateRange, setDateRange] = useState<DateFilterRange>('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');

  // Date filtering logic
  const dateFilteredItems = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfDay - 86400000;
    const startOfWeek = startOfDay - now.getDay() * 86400000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const matchesDate = (isoString?: string) => {
      if (!isoString) return dateRange === 'today';
      const time = new Date(isoString).getTime();
      if (Number.isNaN(time)) return true;
      if (dateRange === 'today') return time >= startOfDay;
      if (dateRange === 'yesterday') return time >= startOfYesterday && time < startOfDay;
      if (dateRange === 'this_week') return time >= startOfWeek;
      if (dateRange === 'this_month') return time >= startOfMonth;
      return true;
    };

    return {
      members: (physicalMembers || []).filter((m) => matchesDate(m.createdAtIso || m.startDateIso)),
      enquiries: (enquiries || []).filter((e) => matchesDate(e.createdAtIso)),
      attendance: (attendanceRecords || []).filter((a) => matchesDate(a.checkInAtIso)),
      payments: (paymentTransactions || []).filter((p) => matchesDate(p.createdAtIso)),
      claims: (membershipClaims || []).filter((c) => matchesDate(c.submittedAtIso))
    };
  }, [physicalMembers, enquiries, attendanceRecords, paymentTransactions, membershipClaims, dateRange]);

  // Statistics calculation
  const stats = useMemo(() => {
    const mems = dateFilteredItems.members;
    const enqs = dateFilteredItems.enquiries;
    const atts = dateFilteredItems.attendance;
    const pays = dateFilteredItems.payments;

    const totalRegistrations = mems.length;
    const verifiedMembers = mems.filter((m) => m.accountStatus === 'active').length;
    const pendingVerifications = mems.filter((m) => m.accountStatus === 'verification_pending' || m.accountStatus === 'invitation_pending').length;
    const renewals = mems.filter((m) => (m.membershipType || '').toLowerCase().includes('renewal')).length;

    const newEnquiries = enqs.length;
    const pendingEnquiries = enqs.filter((e) => e.status === 'new' || e.status === 'contacted').length;
    const convertedEnquiries = enqs.filter((e) => e.status === 'converted').length;

    const todaysCheckIns = atts.filter((a) => a.checkInAtIso).length;
    const currentOccupancy = atts.filter((a) => !a.departureAtIso).length;

    const paymentSubmissions = pays.length;
    const pendingUpi = pays.filter((p) => p.status === 'pending').length;
    const successfulPayments = pays.filter((p) => p.status === 'captured').length;
    const rejectedPayments = pays.filter((p) => p.status === 'failed').length;

    return {
      totalRegistrations,
      verifiedMembers,
      pendingVerifications,
      renewals,
      newEnquiries,
      pendingEnquiries,
      convertedEnquiries,
      todaysCheckIns,
      currentOccupancy,
      paymentSubmissions,
      pendingUpi,
      successfulPayments,
      rejectedPayments
    };
  }, [dateFilteredItems]);

  // Receptionist Activity & Accountability Audit Trail
  const receptionistActivities = useMemo(() => {
    const list: Array<{
      id: string;
      staffName: string;
      staffId: string;
      actionType: string;
      description: string;
      targetId: string;
      targetName: string;
      timestampIso: string;
      previousValue?: string;
      updatedValue?: string;
      status: string;
    }> = [];

    (physicalMembers || []).forEach((m) => {
      if (m.invitedByName) {
        list.push({
          id: `act_reg_${m.memberId}`,
          staffName: m.invitedByName,
          staffId: m.linkedUid || 'staff_rec',
          actionType: 'Member Registration',
          description: `Registered new member profile for ${m.fullName}`,
          targetId: m.memberId,
          targetName: m.fullName,
          timestampIso: m.createdAtIso || new Date().toISOString(),
          previousValue: 'None',
          updatedValue: `Plan: ${m.planName} (${m.accountStatus})`,
          status: 'Success'
        });
      }
    });

    (paymentTransactions || []).forEach((p) => {
      if (p.recordedByName || p.verifiedByName) {
        list.push({
          id: `act_pay_${p.paymentId || p.orderId}`,
          staffName: p.verifiedByName || p.recordedByName || 'Front Desk Staff',
          staffId: p.verifiedByUid || p.recordedByUid || 'staff_rec',
          actionType: 'Payment & UTR Verification',
          description: `Processed payment of ${formatInr(p.amountInr)} via ${p.method}`,
          targetId: p.paymentId || p.orderId,
          targetName: p.memberName || 'Gym Member',
          timestampIso: p.createdAtIso || new Date().toISOString(),
          previousValue: p.status === 'pending' ? 'Pending' : 'Unverified',
          updatedValue: p.status.toUpperCase(),
          status: p.status === 'failed' ? 'Failed' : 'Captured'
        });
      }
    });

    (enquiries || []).forEach((e) => {
      if (e.assignedStaffName || e.name) {
        list.push({
          id: `act_enq_${e.enquiryId}`,
          staffName: e.assignedStaffName || 'Receptionist',
          staffId: e.assignedStaffId || 'staff_rec',
          actionType: 'Enquiry & Lead Management',
          description: `Handled enquiry for ${e.name} regarding ${e.interest || 'Membership'}`,
          targetId: e.enquiryId,
          targetName: e.name,
          timestampIso: e.createdAtIso || new Date().toISOString(),
          previousValue: 'new',
          updatedValue: e.status,
          status: e.status
        });
      }
    });

    return list.sort((a, b) => new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime());
  }, [physicalMembers, paymentTransactions, enquiries]);

  const filteredActivities = useMemo(() => {
    if (selectedStaffFilter === 'all') return receptionistActivities;
    return receptionistActivities.filter((a) => a.staffId === selectedStaffFilter || a.staffName.toLowerCase().includes(selectedStaffFilter.toLowerCase()));
  }, [receptionistActivities, selectedStaffFilter]);

  if (!isOwnerOrManager) {
    return (
      <div className="rounded-xl border border-[#303030] bg-[#121212] p-8 text-center">
        <Lock className="mx-auto h-12 w-12 text-[#DC2626]" />
        <h2 className="mt-4 text-lg font-bold text-white">Management Authorization Required</h2>
        <p className="mt-2 text-sm text-[#A3A3A3]">
          Complete Front Desk Operational Visibility and Audit Trails are restricted to Gym Owners and authorized Managers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Date Range Filter */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#303030] bg-[#181818] p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-[#DC2626]" />
            <h2 className="text-xl font-bold tracking-tight text-white">Front Desk Operations & Audit Visibility</h2>
          </div>
          <p className="text-xs text-[#A3A3A3] mt-1">
            Real-time management transparency into reception workflows, member registrations, attendance, payments, and staff accountability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#303030] bg-[#101010] p-1 text-xs">
            {(['today', 'yesterday', 'this_week', 'this_month'] as DateFilterRange[]).map((r) => (
              <button
                key={r}
                onClick={() => setDateRange(r)}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors uppercase text-[10px] tracking-wider ${
                  dateRange === r ? 'bg-[#DC2626] text-white' : 'text-[#A3A3A3] hover:text-white'
                }`}
              >
                {r.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
          <div className="flex items-center justify-between text-[#A3A3A3]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Registrations</span>
            <Users className="h-4 w-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 text-2xl font-black text-white tabular-nums">{stats.totalRegistrations}</p>
          <p className="mt-1 text-[11px] text-[#737373]">
            <span className="text-emerald-400 font-semibold">{stats.verifiedMembers}</span> verified
          </p>
        </div>

        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
          <div className="flex items-center justify-between text-[#A3A3A3]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Pending Verify</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-black text-amber-400 tabular-nums">{stats.pendingVerifications}</p>
          <p className="mt-1 text-[11px] text-[#737373]">Requires staff action</p>
        </div>

        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
          <div className="flex items-center justify-between text-[#A3A3A3]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Check-Ins</span>
            <QrCode className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-black text-white tabular-nums">{stats.todaysCheckIns}</p>
          <p className="mt-1 text-[11px] text-[#737373]">
            <span className="text-emerald-400 font-semibold">{stats.currentOccupancy}</span> currently in gym
          </p>
        </div>

        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
          <div className="flex items-center justify-between text-[#A3A3A3]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Enquiries</span>
            <TrendingUp className="h-4 w-4 text-blue-500" />
          </div>
          <p className="mt-2 text-2xl font-black text-white tabular-nums">{stats.newEnquiries}</p>
          <p className="mt-1 text-[11px] text-[#737373]">
            <span className="text-blue-400 font-semibold">{stats.convertedEnquiries}</span> converted
          </p>
        </div>

        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
          <div className="flex items-center justify-between text-[#A3A3A3]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Payments</span>
            <DollarSign className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-black text-white tabular-nums">{stats.paymentSubmissions}</p>
          <p className="mt-1 text-[11px] text-[#737373]">
            <span className="text-amber-400 font-semibold">{stats.pendingUpi}</span> pending UPI
          </p>
        </div>

        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
          <div className="flex items-center justify-between text-[#A3A3A3]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Exceptions</span>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </div>
          <p className="mt-2 text-2xl font-black text-red-400 tabular-nums">{stats.rejectedPayments}</p>
          <p className="mt-1 text-[11px] text-[#737373]">Failed/Rejected items</p>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#303030] pb-3">
        {[
          { id: 'overview', label: 'Overview & Stats', icon: Activity },
          { id: 'registrations', label: 'Registrations & Verifications', icon: Users },
          { id: 'attendance', label: 'Attendance & QR Logs', icon: QrCode },
          { id: 'enquiries', label: 'Enquiries & Leads', icon: TrendingUp },
          { id: 'payments', label: 'Payment & Revenue', icon: DollarSign },
          { id: 'receptionist_activity', label: 'Receptionist Activity & Accountability', icon: Shield },
          { id: 'occupancy', label: 'Live Occupancy & Flow', icon: Building2 }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as FrontDeskVisibilityTab)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
                isActive
                  ? 'bg-[#DC2626] text-white shadow-md'
                  : 'bg-[#181818] text-[#A3A3A3] hover:bg-[#202020] hover:text-white border border-[#303030]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content Rendering */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Recent Front Desk Activity Feed</h3>
            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {filteredActivities.slice(0, 8).map((act) => (
                <div key={act.id} className="flex items-start justify-between gap-3 rounded-lg border border-[#303030] bg-[#121212] p-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{act.staffName}</span>
                      <span className="rounded bg-[#202020] px-1.5 py-0.5 text-[10px] text-[#A3A3A3]">{act.actionType}</span>
                    </div>
                    <p className="text-[#A3A3A3] mt-1">{act.description}</p>
                    <span className="text-[10px] text-[#737373] mt-1 block">
                      {new Date(act.timestampIso).toLocaleString()}
                    </span>
                  </div>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    act.status === 'Success' || act.status === 'Captured' || act.status === 'converted'
                      ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                      : 'bg-amber-950 text-amber-400 border border-amber-800'
                  }`}>
                    {act.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Pending Management Attention</h3>
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-900/50 bg-amber-950/20 p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-amber-300">Pending Account Verifications</p>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">{stats.pendingVerifications} members awaiting verification.</p>
                </div>
                <button
                  onClick={() => setActiveTab('registrations')}
                  className="rounded bg-amber-600 hover:bg-amber-500 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  Review
                </button>
              </div>

              <div className="rounded-lg border border-blue-900/50 bg-blue-950/20 p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-blue-300">Pending UPI Payments</p>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">{stats.pendingUpi} payment receipts requiring UTR verification.</p>
                </div>
                <button
                  onClick={() => setActiveTab('payments')}
                  className="rounded bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  Verify
                </button>
              </div>

              <div className="rounded-lg border border-emerald-900/50 bg-emerald-950/20 p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-emerald-300">Active Gym Occupancy</p>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">{stats.currentOccupancy} members currently checked in.</p>
                </div>
                <button
                  onClick={() => setActiveTab('occupancy')}
                  className="rounded bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  Monitor
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'registrations' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Member Registrations & Verifications</h3>
            <span className="text-xs text-[#A3A3A3]">Showing {dateFilteredItems.members.length} records</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#303030] text-[#737373] uppercase tracking-wider">
                <tr>
                  <th className="pb-3 font-semibold">Member</th>
                  <th className="pb-3 font-semibold">Plan</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold">Registered / Invited By</th>
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {dateFilteredItems.members.map((m) => (
                  <tr key={m.memberId} className="hover:bg-[#202020]/50">
                    <td className="py-3 font-medium text-white">
                      <div>{m.fullName}</div>
                      <div className="text-[10px] text-[#737373]">{m.phone} | {m.email}</div>
                    </td>
                    <td className="py-3 text-[#A3A3A3]">{m.planName || 'Standard Membership'}</td>
                    <td className="py-3">
                      <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        m.accountStatus === 'active'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : 'bg-amber-950 text-amber-400 border border-amber-800'
                      }`}>
                        {m.accountStatus || 'Pending'}
                      </span>
                    </td>
                    <td className="py-3 text-[#A3A3A3]">{m.invitedByName || 'Front Desk Staff'}</td>
                    <td className="py-3 text-[#737373]">{new Date(m.createdAtIso || m.startDateIso || '').toLocaleDateString()}</td>
                    <td className="py-3 text-right">
                      {onOpenMemberProfile && (
                        <button
                          onClick={() => onOpenMemberProfile(m.linkedUid || m.memberId)}
                          className="rounded bg-[#2A2A2A] hover:bg-[#333] text-white px-2.5 py-1 text-[11px] font-medium"
                        >
                          View Profile
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Attendance & Reception QR Audit Logs</h3>
            <span className="text-xs text-[#A3A3A3]">Total Records: {dateFilteredItems.attendance.length}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#303030] text-[#737373] uppercase tracking-wider">
                <tr>
                  <th className="pb-3 font-semibold">Member</th>
                  <th className="pb-3 font-semibold">Check-In Time</th>
                  <th className="pb-3 font-semibold">Check-Out Time</th>
                  <th className="pb-3 font-semibold">Method</th>
                  <th className="pb-3 font-semibold">Responsible Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {dateFilteredItems.attendance.map((att) => (
                  <tr key={att.recordId} className="hover:bg-[#202020]/50">
                    <td className="py-3 font-medium text-white">
                      <div>{att.memberName || 'Gym Member'}</div>
                      <div className="text-[10px] text-[#737373]">{att.uid}</div>
                    </td>
                    <td className="py-3 text-[#A3A3A3]">{att.checkInAtIso ? new Date(att.checkInAtIso).toLocaleTimeString() : '-'}</td>
                    <td className="py-3 text-[#A3A3A3]">
                      {att.departureAtIso ? new Date(att.departureAtIso).toLocaleTimeString() : <span className="text-emerald-400 font-semibold">Active in Gym</span>}
                    </td>
                    <td className="py-3">
                      <span className="rounded bg-[#222] px-2 py-0.5 text-[10px] text-[#A3A3A3] uppercase">{att.checkInMethod || 'QR Scan'}</span>
                    </td>
                    <td className="py-3 text-[#737373]">{att.recordedBy || 'Automated / Reception'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'enquiries' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Enquiry & Lead Tracking</h3>
            <span className="text-xs text-[#A3A3A3]">Total Enquiries: {dateFilteredItems.enquiries.length}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#303030] text-[#737373] uppercase tracking-wider">
                <tr>
                  <th className="pb-3 font-semibold">Visitor</th>
                  <th className="pb-3 font-semibold">Interested Plan</th>
                  <th className="pb-3 font-semibold">Source</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold">Assigned Staff</th>
                  <th className="pb-3 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {dateFilteredItems.enquiries.map((enq) => (
                  <tr key={enq.enquiryId} className="hover:bg-[#202020]/50">
                    <td className="py-3 font-medium text-white">
                      <div>{enq.name}</div>
                      <div className="text-[10px] text-[#737373]">{enq.phone} | {enq.email}</div>
                    </td>
                    <td className="py-3 text-[#A3A3A3]">{enq.interest || 'General Enquiry'}</td>
                    <td className="py-3 text-[#A3A3A3]">{enq.source || 'Walk-in'}</td>
                    <td className="py-3">
                      <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        enq.status === 'converted'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : 'bg-blue-950 text-blue-400 border border-blue-800'
                      }`}>
                        {enq.status}
                      </span>
                    </td>
                    <td className="py-3 text-[#A3A3A3]">{enq.assignedStaffName || 'Unassigned'}</td>
                    <td className="py-3 text-[#737373]">{new Date(enq.createdAtIso).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Front Desk Payment & Revenue Visibility</h3>
            {canSeeFinance && onOpenFinanceSection && (
              <button
                onClick={onOpenFinanceSection}
                className="rounded bg-[#DC2626] hover:bg-red-700 text-white px-3 py-1.5 text-xs font-semibold"
              >
                Open Finance Ledger
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#303030] text-[#737373] uppercase tracking-wider">
                <tr>
                  <th className="pb-3 font-semibold">Member</th>
                  <th className="pb-3 font-semibold">Amount</th>
                  <th className="pb-3 font-semibold">Method</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold">Recorded / Verified By</th>
                  <th className="pb-3 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {dateFilteredItems.payments.map((p) => (
                  <tr key={p.paymentId || p.orderId} className="hover:bg-[#202020]/50">
                    <td className="py-3 font-medium text-white">{p.memberName || 'Member'}</td>
                    <td className="py-3 font-bold text-emerald-400 tabular-nums">{formatInr(p.amountInr)}</td>
                    <td className="py-3 uppercase text-[#A3A3A3]">{p.method}</td>
                    <td className="py-3">
                      <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        p.status === 'captured'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : 'bg-amber-950 text-amber-400 border border-amber-800'
                      }`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 text-[#A3A3A3]">{p.verifiedByName || p.recordedByName || 'Reception Staff'}</td>
                    <td className="py-3 text-[#737373]">{new Date(p.createdAtIso).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'receptionist_activity' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">Receptionist Activity & Accountability Audit Trail</h3>
              <p className="text-xs text-[#A3A3A3] mt-0.5">Immutable server-logged actions performed by front desk receptionists.</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedStaffFilter}
                onChange={(e) => setSelectedStaffFilter(e.target.value)}
                className="rounded-lg border border-[#303030] bg-[#101010] px-3 py-1.5 text-xs text-white"
              >
                <option value="all">All Receptionists & Staff</option>
                {(staffRoles || []).map((s) => (
                  <option key={s.uid} value={s.uid}>{s.displayName} ({s.role})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#303030] text-[#737373] uppercase tracking-wider">
                <tr>
                  <th className="pb-3 font-semibold">Staff Member</th>
                  <th className="pb-3 font-semibold">Action Performed</th>
                  <th className="pb-3 font-semibold">Details</th>
                  <th className="pb-3 font-semibold">Previous vs Updated</th>
                  <th className="pb-3 font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {filteredActivities.map((act) => (
                  <tr key={act.id} className="hover:bg-[#202020]/50">
                    <td className="py-3 font-medium text-white">
                      <div>{act.staffName}</div>
                      <div className="text-[10px] text-[#737373]">ID: {act.staffId}</div>
                    </td>
                    <td className="py-3">
                      <span className="rounded bg-[#252525] px-2 py-0.5 text-[10px] font-semibold text-white">{act.actionType}</span>
                    </td>
                    <td className="py-3 text-[#A3A3A3]">{act.description}</td>
                    <td className="py-3 font-mono text-[11px] text-[#737373]">
                      <div>Prev: {act.previousValue}</div>
                      <div className="text-emerald-400">New: {act.updatedValue}</div>
                    </td>
                    <td className="py-3 text-[#737373]">{new Date(act.timestampIso).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'occupancy' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Live Gym Occupancy & Peak Flow</h3>
            <span className="rounded bg-emerald-950 px-2.5 py-1 text-xs font-bold text-emerald-400 border border-emerald-800">
              {stats.currentOccupancy} Active in Facility
            </span>
          </div>
          <div className="rounded-xl border border-[#303030] bg-[#121212] p-6 text-center space-y-3">
            <Building2 className="mx-auto h-12 w-12 text-[#DC2626]" />
            <h4 className="text-base font-bold text-white">Real-Time Facility Density Monitor</h4>
            <p className="text-xs text-[#A3A3A3] max-w-md mx-auto">
              Gym occupancy is calculated automatically from active member check-ins without counting duplicate entries. Owners and managers have instant visibility into peak hours and visit distributions.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
