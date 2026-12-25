/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useRouter } from '../../../context/RouterContext';
import {
  evaluateEffectiveMembershipStatus,
  fetchMembershipLifecycleState,
  formatMembershipStatusLabel,
  getMembershipStatusBadgeClass,
} from '../../../lib/membershipLifecycleService';
import { appendRedirectParam } from '../../../lib/safeRedirect';
import type { MembershipLifecycleStatus } from '../../../types/platform';

type ApprovalGateState =
  | { kind: 'checking' }
  | {
      kind: 'blocked';
      status: MembershipLifecycleStatus;
      reason: string;
      needsOnboarding: boolean;
    };

/**
 * Unified Common Entrance QR Gate (`/attendance`).
 *
 * Single permanent QR entry point used by visitors, members, and staff:
 * 1. Never auto-records attendance on page open.
 * 2. Unauthenticated visitors -> `/signin?redirect=...` preserving query params.
 * 3. Registered Staff (incl. Trainers) -> `/staff/front-desk?tab=staff_shift&...`.
 * 4. Approved Members (`active` / `expiring_soon`) -> onboarding (if needed, preserving QR URL) -> `/member/attendance?...`.
 * 5. Visitors / newly registered / unapproved accounts -> clear approval-required screen (never opens attendance check-in).
 */
export const AttendanceQrGatePage: React.FC = () => {
  const { user, loading, role, roleLoading, profile, membership, signOutUser } = useAuth();
  const { currentSearch, navigate } = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [checkVersion, setCheckVersion] = useState(0);
  const [gateState, setGateState] = useState<ApprovalGateState>({ kind: 'checking' });

  const safeSearch = useMemo(() => {
    const raw = currentSearch || '';
    if (!raw) return '?source=entrance_qr';
    return raw.startsWith('?') ? raw : `?${raw}`;
  }, [currentSearch]);

  const gateReturnPath = useMemo(() => `/attendance${safeSearch}`, [safeSearch]);
  const queryParams = useMemo(() => new URLSearchParams(safeSearch), [safeSearch]);
  const qrToken = queryParams.get('token') || '';
  const sourceParam = queryParams.get('source') || 'entrance_qr';

  const buildBlockedReason = useCallback(
    (status: MembershipLifecycleStatus, expiryDateIso?: string, suspensionReason?: string): string => {
      switch (status) {
        case 'pending_verification':
          return 'Your account and membership request are currently pending verification. Attendance access will unlock automatically once approved by Gym Revolution.';
        case 'suspended':
          return suspensionReason
            ? `Your membership is currently suspended (${suspensionReason}). Please contact the front desk to review or reinstate attendance access.`
            : 'Your membership is currently suspended. Please contact the front desk before using attendance check-in.';
        case 'cancelled':
          return 'Your membership has been cancelled. Activate a membership plan to regain gym attendance access.';
        case 'expired':
          return `Your membership expired${expiryDateIso ? ` on ${expiryDateIso}` : ''}. Renew your membership to restore attendance check-in access.`;
        case 'inactive':
        default:
          return 'Your account is registered, but attendance check-in is only available after your membership is activated and approved by Gym Revolution.';
      }
    },
    []
  );

  useEffect(() => {
    if (loading) return;

    if (!user) {
      navigate(appendRedirectParam('/signin', gateReturnPath));
      return;
    }

    if (roleLoading) return;

    // Staff / Management / Trainer accounts route directly to the primary Staff Attendance QR Check-In workspace
    if (role === 'admin' || role === 'staff') {
      const forwardParams = new URLSearchParams();
      forwardParams.set('source', sourceParam);
      if (qrToken) forwardParams.set('token', qrToken);
      forwardParams.set('qr_scan', '1');
      navigate(`/staff/staff-attendance?${forwardParams.toString()}`);
      return;
    }

    if (role !== 'member') {
      return;
    }

    let cancelled = false;
    setGateState((prev) => (checkVersion > 0 ? prev : { kind: 'checking' }));

    const verifyMemberApproval = async () => {
      try {
        const serverState = await fetchMembershipLifecycleState(user.uid);
        if (cancelled) return;

        const effectiveStatus: MembershipLifecycleStatus = evaluateEffectiveMembershipStatus({
          rawStatus: serverState?.memberRecord?.status || membership?.status,
          expiryDateIso: serverState?.memberRecord?.expiryDateIso || membership?.expiryDateIso,
          expiryAtMs: serverState?.memberRecord?.expiryAtMs ?? membership?.expiryAtMs,
          timezone: serverState?.config?.timezone || membership?.timezone,
          expiringSoonDays: serverState?.config?.expiringSoonDays ?? 7,
        });

        const approved = effectiveStatus === 'active' || effectiveStatus === 'expiring_soon';
        const needsOnboarding = !profile?.profileCompleted || !profile?.waiverAccepted;

        if (!approved) {
          setGateState({
            kind: 'blocked',
            status: effectiveStatus,
            reason: buildBlockedReason(
              effectiveStatus,
              serverState?.memberRecord?.expiryDateIso || membership?.expiryDateIso,
              serverState?.memberRecord?.suspensionReason || membership?.suspensionReason
            ),
            needsOnboarding,
          });
          return;
        }

        // Approved member: finish required onboarding steps while preserving the QR destination
        if (!profile?.profileCompleted) {
          navigate(appendRedirectParam('/onboarding/profile', gateReturnPath));
          return;
        }
        if (!profile?.waiverAccepted) {
          navigate(appendRedirectParam('/onboarding/waiver', gateReturnPath));
          return;
        }

        navigate(`/member/attendance${safeSearch}`);
      } catch {
        if (cancelled) return;
        const fallbackStatus: MembershipLifecycleStatus = evaluateEffectiveMembershipStatus({
          rawStatus: membership?.status,
          expiryDateIso: membership?.expiryDateIso,
          expiryAtMs: membership?.expiryAtMs,
          timezone: membership?.timezone,
        });
        const approved = fallbackStatus === 'active' || fallbackStatus === 'expiring_soon';
        const needsOnboarding = !profile?.profileCompleted || !profile?.waiverAccepted;

        if (!approved) {
          setGateState({
            kind: 'blocked',
            status: fallbackStatus,
            reason: buildBlockedReason(
              fallbackStatus,
              membership?.expiryDateIso,
              membership?.suspensionReason
            ),
            needsOnboarding,
          });
          return;
        }

        if (!profile?.profileCompleted) {
          navigate(appendRedirectParam('/onboarding/profile', gateReturnPath));
          return;
        }
        if (!profile?.waiverAccepted) {
          navigate(appendRedirectParam('/onboarding/waiver', gateReturnPath));
          return;
        }
        navigate(`/member/attendance${safeSearch}`);
      } finally {
        if (!cancelled) {
          setRechecking(false);
        }
      }
    };

    void verifyMemberApproval();

    return () => {
      cancelled = true;
    };
  }, [
    loading,
    user,
    roleLoading,
    role,
    profile?.profileCompleted,
    profile?.waiverAccepted,
    membership?.status,
    membership?.expiryDateIso,
    membership?.expiryAtMs,
    membership?.timezone,
    membership?.suspensionReason,
    safeSearch,
    gateReturnPath,
    sourceParam,
    qrToken,
    checkVersion,
    buildBlockedReason,
    navigate,
  ]);

  const isDenied =
    !loading &&
    Boolean(user) &&
    !roleLoading &&
    role !== 'admin' &&
    role !== 'staff' &&
    role !== 'member';

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
      navigate(appendRedirectParam('/signin', gateReturnPath));
    } finally {
      setSigningOut(false);
    }
  };

  const handleRecheckStatus = () => {
    setRechecking(true);
    setCheckVersion((v) => v + 1);
  };

  if (isDenied) {
    return (
      <div className="min-h-screen bg-[#09090B] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-red-500/35 bg-[#141417] p-7 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-full bg-red-500/15 border border-red-500/35 flex items-center justify-center mx-auto text-red-400">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-black uppercase tracking-tight">Access Denied</h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Your account ({user?.email || user?.uid}) does not have permission to access Gym Revolution attendance.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex-1 px-4 py-2.5 rounded-xl border border-zinc-700 text-xs font-bold uppercase tracking-wider text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              Back Home
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#E50914] hover:bg-red-600 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {signingOut ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!loading && Boolean(user) && !roleLoading && role === 'member' && gateState.kind === 'blocked') {
    const isPending = gateState.status === 'pending_verification';
    const isSuspended = gateState.status === 'suspended';

    return (
      <div className="min-h-screen bg-[#09090B] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-[#141417] p-6 sm:p-8 space-y-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400 shrink-0">
                <Clock className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E50914]">
                  Gym Entrance QR
                </p>
                <h1 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white">
                  {isPending
                    ? 'Membership Approval Pending'
                    : isSuspended
                    ? 'Attendance Access Paused'
                    : 'Attendance Requires Active Membership'}
                </h1>
              </div>
            </div>
            <span
              className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider shrink-0 ${getMembershipStatusBadgeClass(
                gateState.status
              )}`}
            >
              {formatMembershipStatusLabel(gateState.status)}
            </span>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-4 space-y-2">
            <p className="text-sm text-zinc-200 leading-relaxed">{gateState.reason}</p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Signed in as{' '}
              <span className="text-white font-semibold">
                {profile?.displayName || user?.email || 'Member Account'}
              </span>
              {user?.email ? ` (${user.email})` : ''}. No attendance entry was recorded.
            </p>
          </div>

          <div className="space-y-2.5 text-xs text-zinc-300">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>New visitors:</strong> Choose a membership plan to start your approval, or visit the front desk if paying offline.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>Already a gym member?</strong> Claim your existing physical gym pass so staff can verify and link your account.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {isSuspended ? (
              <button
                type="button"
                onClick={() => navigate('/member/support')}
                className="sm:col-span-2 px-4 py-3 rounded-xl bg-[#E50914] hover:bg-red-600 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Contact Front Desk</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/membership')}
                className="sm:col-span-2 px-4 py-3 rounded-xl bg-[#E50914] hover:bg-red-600 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>{isPending ? 'View Membership Status' : 'View Membership Plans'}</span>
              </button>
            )}

            {!isSuspended && (
              <button
                type="button"
                onClick={() => navigate(appendRedirectParam('/signin?tab=claim', gateReturnPath))}
                className="px-4 py-2.5 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-200 cursor-pointer"
              >
                Claim Existing Pass
              </button>
            )}

            {gateState.needsOnboarding && !isSuspended && (
              <button
                type="button"
                onClick={() =>
                  navigate(
                    appendRedirectParam(
                      !profile?.profileCompleted ? '/onboarding/profile' : '/onboarding/waiver',
                      gateReturnPath
                    )
                  )
                }
                className="px-4 py-2.5 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-200 cursor-pointer"
              >
                Complete Profile
              </button>
            )}

            <button
              type="button"
              disabled={rechecking}
              onClick={handleRecheckStatus}
              className="px-4 py-2.5 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-200 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rechecking ? 'animate-spin' : ''}`} />
              <span>{rechecking ? 'Checking...' : 'Check Status'}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/member')}
              className="px-4 py-2.5 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-200 cursor-pointer"
            >
              Account Dashboard
            </button>
          </div>

          <div className="pt-2 border-t border-zinc-800 flex items-center justify-between gap-3 text-xs text-zinc-400">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Back to Website
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
            >
              {signingOut ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-[#141417] p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/35 flex items-center justify-center mx-auto text-[#E50914]">
          <QrCode className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-black uppercase tracking-tight">Gym Revolution Attendance</h1>
          <p className="text-xs text-zinc-400">
            Verifying your account and membership status before opening attendance...
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 pt-2 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#E50914]" />
          <span>Please wait</span>
        </div>
      </div>
    </div>
  );
};
