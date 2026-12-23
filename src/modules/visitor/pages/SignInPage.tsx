import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  IdCard,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ActivateMembershipPanel } from '../../../components/auth/ActivateMembershipPanel';
import { OtpVerificationPanel } from '../../../components/auth/OtpVerificationPanel';
import { SelectedPlanBanner } from '../../../components/auth/SelectedPlanBanner';
import muscleFloorImg from '../../../assets/images/muscle_building_floor_1795623790016.jpg';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useRouter } from '../../../context/RouterContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import { buildPhoneHref } from '../../../lib/businessSettingsUtils';
import { db } from '../../../lib/firebase';
import { getStaffRoleLabel, mapRawRoleToStaffPortalRole } from '../../../lib/permissions';
import { normalizePhoneE164Client } from '../../../lib/memberActivationService';
import {
  appendRedirectParam,
  getSafeRedirectPath,
  isAttendanceQrRedirect,
} from '../../../lib/safeRedirect';
import { MembershipClaimRequest } from '../../../types/platform';

interface SignInPageProps {
  initialTab?: 'signin' | 'signup' | 'activate';
}

type AuthTab = 'signin' | 'signup' | 'activate' | 'claim';
type RegisterMethod = 'email' | 'otp';
type SignInPortalRole = 'member' | 'staff_admin';
type LegalModalType = 'privacy' | 'terms' | null;

const CLAIMS_STORAGE_KEY = 'gymrev_membership_claims';
const CLAIMS_CHANGE_EVENT = 'gymrev_claims_changed';

function getInitialSignInRole(): SignInPortalRole {
  try {
    const param = (new URLSearchParams(window.location.search).get('role') || '').toLowerCase();
    if (
      param === 'owner' ||
      param === 'manager' ||
      param === 'receptionist' ||
      param === 'trainer' ||
      param === 'staff' ||
      param === 'admin'
    ) {
      return 'staff_admin';
    }
  } catch {
    // Ignore query parse failures
  }
  return 'member';
}

const RECAPTCHA_CONTAINER_ID = 'gymrev-recaptcha-container';

export const SignInPage: React.FC<SignInPageProps> = ({ initialTab = 'signin' }) => {
  const { navigate, currentPath, currentSearch, selectedPlan } = useRouter();
  const { businessProfile, policies } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const globalFeatures = activeContent.globalSettings.behaviour.features;
  const showDemoPortalSwitcher = activeContent.globalSettings.behaviour.showDemoPortalSwitcher;
  const {
    user,
    profile,
    role,
    isVerifiedUser,
    pendingInvite,
    loading,
    roleLoading,
    authBusy,
    authError,
    authErrorCode,
    otpPendingPhone,
    otpCooldownSeconds,
    lockoutSecondsRemaining,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    startPhoneOtp,
    verifyPhoneOtp,
    cancelPhoneOtp,
    sendPasswordReset,
    resendEmailVerification,
    refreshVerificationStatus,
    acceptStaffInvitation,
    signOutUser,
    setDemoRole,
  } = useAuth();

  const initialInviteToken = (() => {
    try {
      return new URLSearchParams(currentSearch || window.location.search).get('invite') || '';
    } catch {
      return '';
    }
  })();

  const [tab, setTab] = useState<AuthTab>(
    initialInviteToken ? 'activate' : initialTab
  );
  const [signInRole, setSignInRole] = useState<SignInPortalRole>(getInitialSignInRole);
  const [userPickedMemberRole, setUserPickedMemberRole] = useState(false);
  const [roleMismatchFor, setRoleMismatchFor] = useState<SignInPortalRole | null>(null);
  const [registerMethod, setRegisterMethod] = useState<RegisterMethod>('email');
  const [forgotMode, setForgotMode] = useState(false);

  // Sign-In fields
  const [loginMemberId, setLoginMemberId] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberDevice, setRememberDevice] = useState(true);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Create-Account fields
  const [fullName, setFullName] = useState('');
  const [signupMemberId, setSignupMemberId] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);

  // Prefill state when routing from Sign In / Create Account -> Activate Existing Membership
  const [prefillActivateMemberId, setPrefillActivateMemberId] = useState('');
  const [prefillActivatePhone, setPrefillActivatePhone] = useState('');
  const [activateRedirectNotice, setActivateRedirectNotice] = useState<string | null>(null);

  // Password Reset
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Existing Physical Member Claim
  const [claimName, setClaimName] = useState('');
  const [claimPhone, setClaimPhone] = useState('');
  const [claimMemberId, setClaimMemberId] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimSubmitted, setClaimSubmitted] = useState(false);
  const [claimSubmitting, setClaimSubmitting] = useState(false);

  const [localError, setLocalError] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (claimSubmitting) return;
    clearAuthError();
    setLocalError(null);
    if (!claimName.trim() || !claimPhone.trim() || !claimMemberId.trim()) {
      setLocalError('Please fill in your full name, mobile number, and existing gym Member ID.');
      return;
    }
    if (!user || !isVerifiedUser) {
      setLocalError(
        'Please sign in with a verified email account before submitting a membership claim so our staff can securely link your records.'
      );
      return;
    }

    const claimId = `claim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const submittedAtIso = new Date().toISOString();
    const record: MembershipClaimRequest = {
      claimId,
      memberId: claimMemberId.trim().slice(0, 64),
      fullName: claimName.trim().slice(0, 80),
      phone: claimPhone.trim().slice(0, 24),
      email: (claimEmail.trim() || user.email || '').slice(0, 160),
      uid: user.uid,
      status: 'pending',
      submittedAtIso,
    };

    setClaimSubmitting(true);
    try {
      await setDoc(doc(db, 'membershipClaims', claimId), {
        claimId,
        memberId: record.memberId,
        fullName: record.fullName,
        phone: record.phone,
        email: record.email,
        uid: user.uid,
        status: 'pending',
        submittedAtIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        const raw = window.localStorage.getItem(CLAIMS_STORAGE_KEY);
        const existing = raw ? (JSON.parse(raw) as MembershipClaimRequest[]) : [];
        const next = [record, ...(Array.isArray(existing) ? existing : [])];
        window.localStorage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent(CLAIMS_CHANGE_EVENT, { detail: next }));
      } catch {
        // Non-critical local cache sync
      }

      setClaimSubmitted(true);
    } catch (err: any) {
      setLocalError(
        err?.code === 'permission-denied'
          ? 'Unable to submit your claim right now due to account permissions. Please contact the front desk directly.'
          : 'Could not save your membership claim request. Please check your connection and try again.'
      );
    } finally {
      setClaimSubmitting(false);
    }
  };

  useEffect(() => {
    const requestedTab = (() => {
      try {
        return (new URLSearchParams(currentSearch || '').get('tab') || '').toLowerCase();
      } catch {
        return '';
      }
    })();
    if (requestedTab === 'claim') {
      setTab('claim');
    } else if (requestedTab === 'signup' || currentPath === '/signup') {
      setTab('signup');
    } else {
      setTab(initialTab);
    }
    const nextRole = getInitialSignInRole();
    setSignInRole(nextRole);
    setUserPickedMemberRole(false);
    setRoleMismatchFor(null);
    setForgotMode(false);
    clearAuthError();
    setLocalError(null);
    setResetSent(false);
  }, [currentPath, currentSearch, initialTab, clearAuthError]);

  // Role & Onboarding Redirect once authenticated (unless pending staff/trainer invite or email verification awaits confirmation)
  useEffect(() => {
    if (!user) {
      setRoleMismatchFor(null);
      return;
    }
    if (loading || authBusy || pendingInvite) return;
    if (tab === 'claim' || tab === 'activate') return;
    if (!isVerifiedUser) return;

    const redirectTarget = getSafeRedirectPath(currentSearch);
    const isQrEntry = isAttendanceQrRedirect(redirectTarget);
    const normalizedQrTarget = isQrEntry
      ? redirectTarget!.startsWith('/attendance')
        ? redirectTarget!
        : `/attendance${redirectTarget!.includes('?') ? redirectTarget!.slice(redirectTarget!.indexOf('?')) : '?source=entrance_qr'}`
      : null;

    // Explicit Staff / Admin toggle takes precedence unless explicitly redirecting to plans, checkout, or entrance QR gate
    if (
      signInRole === 'staff_admin' &&
      redirectTarget !== '/checkout' &&
      redirectTarget !== '/membership'
    ) {
      if (roleLoading) return;
      if (role === 'admin' || role === 'staff') {
        if (normalizedQrTarget) {
          navigate(normalizedQrTarget);
        } else {
          navigate('/staff');
        }
      } else {
        setRoleMismatchFor('staff_admin');
      }
      return;
    }

    // If user arrived via the Common Entrance QR, ALWAYS return through the QR gate
    // (after auth & verification) so staff go to shift check-in, approved members go to
    // attendance, and newly registered/unapproved visitors see the approval-required screen.
    if (normalizedQrTarget) {
      if (roleLoading) return;
      navigate(normalizedQrTarget);
      return;
    }

    // Always display Membership Plans screen before Checkout when joining, choosing a plan, or returning from checkout/membership intent
    if (
      redirectTarget === '/membership' ||
      redirectTarget === '/checkout' ||
      selectedPlan ||
      tab === 'signup'
    ) {
      navigate('/membership');
      return;
    }

    if (roleLoading && !userPickedMemberRole) {
      return;
    }

    // Default / Member role selected
    if (!userPickedMemberRole) {
      if (role === 'admin' || role === 'staff') {
        navigate('/staff');
        return;
      }
    }

    // Member routing (preserve any non-QR redirect target across onboarding)
    if (!profile?.profileCompleted) {
      navigate(appendRedirectParam('/onboarding/profile', redirectTarget));
      return;
    }
    if (!profile?.waiverAccepted) {
      navigate(appendRedirectParam('/onboarding/waiver', redirectTarget));
      return;
    }
    if (redirectTarget) {
      navigate(redirectTarget);
      return;
    }
    navigate('/member');
  }, [
    loading,
    roleLoading,
    authBusy,
    user,
    role,
    tab,
    signInRole,
    userPickedMemberRole,
    pendingInvite,
    isVerifiedUser,
    profile?.profileCompleted,
    profile?.waiverAccepted,
    selectedPlan,
    currentSearch,
    navigate,
  ]);

  const switchTab = (next: AuthTab) => {
    cancelPhoneOtp();
    clearAuthError();
    setLocalError(null);
    setRoleMismatchFor(null);
    setUserPickedMemberRole(false);
    setForgotMode(false);
    setResetSent(false);
    if (next !== 'activate') {
      setActivateRedirectNotice(null);
    }
    setTab(next);
    const redirectSuffix = currentSearch || '';
    if (next === 'signin' && currentPath !== '/signin') {
      navigate(`/signin${redirectSuffix}`);
    } else if (next === 'signup' && currentPath !== '/signup') {
      navigate(`/signup${redirectSuffix}`);
    }
  };

  const openActivateWithPrefill = (memberIdValue: string, phoneValue: string, notice?: string) => {
    cancelPhoneOtp();
    clearAuthError();
    setLocalError(null);
    setRoleMismatchFor(null);
    setForgotMode(false);
    setResetSent(false);
    setPrefillActivateMemberId(memberIdValue.trim().toUpperCase());
    setPrefillActivatePhone(phoneValue.trim());
    setActivateRedirectNotice(notice || null);
    setTab('activate');
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();
    setLocalError(null);
    const trimmedMemberId = loginMemberId.trim().toUpperCase();
    const rawLoginPhone = loginPhone.trim();
    const normalizedLoginPhone = rawLoginPhone ? normalizePhoneE164Client(rawLoginPhone) : '';

    if (signInRole === 'member') {
      if (!normalizedLoginPhone) {
        setLocalError(
          'Please enter a valid 10-digit mobile number (or include country code, e.g. +91).'
        );
        return;
      }
    }

    const trimmedUsername = loginUsername.trim();
    if (trimmedUsername && !/^[a-zA-Z0-9_.-]{2,40}$/.test(trimmedUsername)) {
      setLocalError('Username may only contain letters, numbers, dots, underscores, or hyphens (2-40 characters).');
      return;
    }
    if (!loginEmail.trim() || !loginEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (!loginPassword) {
      setLocalError('Please enter your password.');
      return;
    }
    await signInWithEmail(
      loginEmail,
      loginPassword,
      rememberDevice,
      trimmedUsername || undefined,
      signInRole === 'member'
        ? {
            memberId: trimmedMemberId || undefined,
            phone: normalizedLoginPhone || undefined,
          }
        : undefined
    );
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();
    setLocalError(null);

    const trimmedMemberId = signupMemberId.trim().toUpperCase();
    if (trimmedMemberId) {
      openActivateWithPrefill(
        trimmedMemberId,
        signupPhone,
        'Redirected to Activate Existing Membership so your existing gym record is linked without creating a duplicate account.'
      );
      return;
    }

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setLocalError('Please enter your full name.');
      return;
    }

    const normalizedSignupPhone = normalizePhoneE164Client(signupPhone);
    if (!normalizedSignupPhone) {
      setLocalError(
        'Please enter a valid 10-digit mobile number (or include country code, e.g. +91).'
      );
      return;
    }

    if (registerMethod === 'otp') {
      await startPhoneOtp(
        normalizedSignupPhone,
        RECAPTCHA_CONTAINER_ID,
        trimmedName,
        signupEmail.trim() || undefined
      );
      return;
    }

    // Email + Password registration (username is optional, mobile number is required)
    const trimmedUsername = signupUsername.trim();
    if (trimmedUsername && !/^[a-zA-Z0-9_.-]{2,40}$/.test(trimmedUsername)) {
      setLocalError('Username may only contain letters, numbers, dots, underscores, or hyphens (2-40 characters).');
      return;
    }
    const trimmedEmail = signupEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (signupPassword.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    await signUpWithEmail({
      displayName: trimmedName,
      username: trimmedUsername || undefined,
      email: trimmedEmail,
      phone: normalizedSignupPhone,
      password: signupPassword,
    });
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();
    setLocalError(null);
    setResetSent(false);
    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      setLocalError('Please enter your registered email address.');
      return;
    }
    const ok = await sendPasswordReset(resetEmail);
    if (ok) {
      setResetSent(true);
    }
  };

  const handleResendOtp = async () => {
    if (!otpPendingPhone) return;
    clearAuthError();
    await startPhoneOtp(
      otpPendingPhone,
      RECAPTCHA_CONTAINER_ID,
      tab === 'signup' ? fullName.trim() : undefined,
      tab === 'signup' ? signupEmail.trim() : undefined
    );
  };

  const handleAcceptInvite = async () => {
    const newRole = await acceptStaffInvitation();
    if (newRole) navigate('/staff');
  };

  const displayError = localError || authError;
  const showProviderFallback =
    authErrorCode === 'auth/operation-not-allowed' ||
    authErrorCode === 'auth/configuration-not-found' ||
    authErrorCode === 'auth/invalid-app-credential' ||
    authErrorCode === 'auth/captcha-check-failed';

  return (
    <div className="relative min-h-screen bg-[#080808] text-[#FFFFFF] overflow-x-hidden">
      {/* Full-Screen Background Athletic Image behind both brand showcase and authentication card */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <img
          src={muscleFloorImg}
          alt="Gym Revolution athlete lifting dumbbell on the training floor"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center grayscale contrast-115 brightness-[0.55] sm:brightness-[0.6]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080808]/90 via-[#080808]/55 to-[#080808]/65" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080808]/90 via-transparent to-[#080808]/50" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(220,38,38,0.18)_0%,transparent_52%)]" />
      </div>

      {/* Invisible reCAPTCHA mount point for Firebase Phone OTP */}
      <div id={RECAPTCHA_CONTAINER_ID} />

      <div className="relative z-10 grid min-h-screen grid-cols-1 md:grid-cols-2">
        {/* Left Brand & Facility Column */}
        <div className="relative flex flex-col justify-between px-6 py-6 sm:px-8 md:px-10 md:py-8 lg:px-14 lg:py-10 xl:px-16">
          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between gap-4">
            <a
              href={user && role === 'member' ? '/member' : '/'}
              onClick={(e) => {
                e.preventDefault();
                navigate(user && role === 'member' ? '/member' : '/');
              }}
              className="inline-flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-[#E11D2E]"
            >
              <img
                src={businessProfile.logoUrl}
                alt={`${businessProfile.gymName} Logo`}
                className="h-12 w-12 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              />
              <span className="flex flex-col leading-none">
                <span className="font-display text-base font-bold uppercase tracking-wider text-[#FFFFFF]">
                  {businessProfile.gymName}
                </span>
                <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.26em] text-[#A1A1AA]">
                  {activeContent.globalSettings.portals.memberPortal.portalTitle || 'MEMBER PORTAL'}
                </span>
              </span>
            </a>

            <button
              type="button"
              onClick={() => navigate(user && role === 'member' ? '/member' : '/')}
              className="inline-flex items-center gap-2 rounded-full border border-[#2F2F35] bg-[#131313]/85 backdrop-blur-sm px-4 py-2 text-xs font-medium text-[#D4D4D4] hover:border-[#FFFFFF] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{user && role === 'member' ? 'Member Dashboard' : 'Back to website'}</span>
            </button>
          </div>

          {/* Center Brand Copy */}
          <div className="relative z-10 my-10 max-w-[520px] lg:my-auto py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#EF3340]">
              {businessProfile.tagline || 'STRONGER · FITTER · BETTER'}
            </p>

            <h1 className="mt-4 font-display text-[40px] sm:text-[54px] xl:text-[62px] font-bold uppercase leading-[0.95] tracking-tight text-[#FFFFFF] drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]">
              <span className="block">YOUR FITNESS</span>
              <span className="block">
                JOURNEY <span className="text-[#EF3340]">STARTS HERE.</span>
              </span>
            </h1>

            <p className="mt-5 max-w-[460px] text-[15px] sm:text-base leading-relaxed text-[#D4D4D8]">
              Sign in or create your {businessProfile.gymName} account to manage your membership, track your
              attendance calendar, book classes, and train with certified coaches.
            </p>

            <SelectedPlanBanner allowClear className="mt-6" />

            <div className="mt-8 grid grid-cols-1 gap-6 border-t border-[#262626]/80 pt-7 sm:grid-cols-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
                  FACILITY ACCESS
                </p>
                <p className="mt-1.5 font-display text-sm font-bold leading-snug tracking-wide text-[#FFFFFF]">
                  {businessProfile.addressLandmark || businessProfile.address}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
                  OPERATING HOURS
                </p>
                <p className="mt-1.5 font-display text-sm font-bold tracking-wide text-[#FFFFFF] tabular-nums">
                  {policies.operatingHours.monday}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
                  QUICK SUPPORT
                </p>
                <a
                  href={buildPhoneHref(businessProfile.contactNumber)}
                  className="mt-1.5 inline-block font-display text-sm font-bold tracking-wide text-[#EF3340] hover:text-[#FFFFFF] transition-colors tabular-nums"
                >
                  {businessProfile.contactNumber}
                </a>
              </div>
            </div>
          </div>

          {/* Left Footer Legal Row */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 pt-4 text-[11px] text-[#A1A1AA]">
            <p>&copy; {new Date().getFullYear()} {businessProfile.gymName}. All rights reserved.</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setLegalModal('privacy')}
                className="hover:text-[#FFFFFF] transition-colors cursor-pointer"
              >
                Privacy Policy
              </button>
              <span aria-hidden="true">&bull;</span>
              <button
                type="button"
                onClick={() => setLegalModal('terms')}
                className="hover:text-[#FFFFFF] transition-colors cursor-pointer"
              >
                Terms &amp; Conditions
              </button>
            </div>
          </div>
        </div>

        {/* Right Auth Card Column */}
        <div className="relative z-10 flex items-center justify-center px-5 py-10 sm:px-10 lg:py-12">
          <div className="w-full max-w-[450px] rounded-2xl border border-[#2C2C32]/90 bg-[#0D0D0F]/80 backdrop-blur-md p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.75)]">
            {/* Pending Admin-Issued Staff Invitation Prompt */}
            {user && pendingInvite ? (
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF3340]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Staff Invitation</span>
                </div>
                <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                  ACTIVATE STAFF ACCESS
                </h2>
                <p className="text-xs leading-relaxed text-[#A1A1A1]">
                  An administrator invited <span className="text-[#FFFFFF]">{pendingInvite.email}</span>{' '}
                  to join GYM REVOLUTION as{' '}
                  <span className="font-semibold uppercase text-[#EF3340]">
                    {getStaffRoleLabel(mapRawRoleToStaffPortalRole(pendingInvite.role))} (Staff Portal)
                  </span>
                  .
                </p>
                <div className="flex flex-col gap-3 pt-2">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleAcceptInvite()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>Accept &amp; Open Staff Portal</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/member')}
                    className="h-11 w-full rounded-xl border border-[#262626] bg-[#161616] text-xs font-semibold uppercase tracking-wider text-[#B8B8B8] hover:text-[#FFFFFF] cursor-pointer"
                  >
                    Continue as Member Instead
                  </button>
                </div>
              </div>
            ) : user && roleMismatchFor ? (
              /* Signed-in account lacks the requested Staff/Admin authorization */
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF3340]">
                  <ShieldAlert className="h-4 w-4" />
                  <span>Authorization Check</span>
                </div>
                <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                  STAFF / ADMIN ACCESS REQUIRED
                </h2>
                <p className="text-xs leading-relaxed text-[#A1A1A1]">
                  You signed in as{' '}
                  <span className="text-[#FFFFFF]">
                    {profile?.email || profile?.phone || 'this account'}
                  </span>
                  , which currently holds{' '}
                  <span className="font-semibold uppercase text-[#EF3340]">{role}</span> permissions.
                  Staff and Administrator access requires club management authorization.
                </p>
                <div className="flex flex-col gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/member')}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer"
                  >
                    <span>Continue to Member Portal</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setRoleMismatchFor(null);
                      await signOutUser();
                    }}
                    className="h-11 w-full rounded-xl border border-[#262626] bg-[#161616] text-xs font-semibold uppercase tracking-wider text-[#B8B8B8] hover:text-[#FFFFFF] cursor-pointer disabled:opacity-50"
                  >
                    Sign Out &amp; Use Another Account
                  </button>
                </div>
              </div>
            ) : user && !isVerifiedUser && tab !== 'claim' ? (
              /* Unverified Email Prompt before accessing protected onboarding/checkout */
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF3340]">
                  <Mail className="h-4 w-4" />
                  <span>Email Verification Required</span>
                </div>
                <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                  VERIFY YOUR EMAIL ADDRESS
                </h2>
                <p className="text-xs leading-relaxed text-[#A1A1A1]">
                  We sent a verification link to{' '}
                  <span className="font-semibold text-[#FFFFFF]">{user.email}</span>
                  {profile?.username ? (
                    <>
                      {' '}
                      for username{' '}
                      <span className="font-mono font-semibold text-[#FFFFFF]">
                        @{profile.username}
                      </span>
                    </>
                  ) : null}
                  . Open the email (check spam/promotions if needed), click the link, then press{' '}
                  <span className="text-[#FFFFFF] font-medium">I&apos;ve Verified</span> below.
                </p>

                {(displayError || verificationNotice) && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                  >
                    {displayError || verificationNotice}
                  </div>
                )}

                {verificationSent && !displayError && !verificationNotice && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#143820] bg-[#0A1F11] px-3.5 py-2.5 text-xs text-[#4ADE80]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Verification email sent. Please check your inbox.</span>
                  </div>
                )}

                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      clearAuthError();
                      setLocalError(null);
                      setVerificationNotice(null);
                      const verified = await refreshVerificationStatus();
                      if (!verified) {
                        setVerificationNotice(
                          'Email is not verified yet. Please click the verification link in your inbox and try again.'
                        );
                      }
                    }}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>{authBusy ? 'CHECKING...' : "I'VE VERIFIED — CONTINUE"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      clearAuthError();
                      setLocalError(null);
                      setVerificationNotice(null);
                      const ok = await resendEmailVerification();
                      if (ok) setVerificationSent(true);
                    }}
                    className="h-11 w-full rounded-xl border border-[#2B2B2B] bg-[#161616] text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#EF3340] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {verificationSent ? 'VERIFICATION LINK RESENT' : 'RESEND VERIFICATION EMAIL'}
                  </button>

                  {getSafeRedirectPath(currentSearch) === '/membership' && (
                    <button
                      type="button"
                      onClick={() => navigate('/membership')}
                      className="h-11 w-full rounded-xl border border-[#262626] bg-[#111111] text-xs font-semibold uppercase tracking-wider text-[#D4D4D4] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                    >
                      Browse Membership Plans While Waiting
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void signInWithGoogle()}
                    className="h-11 w-full rounded-xl border border-[#262626] bg-[#111111] text-xs font-semibold uppercase tracking-wider text-[#B8B8B8] hover:border-[#E11D2E] hover:text-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Continue with Google Instead
                  </button>

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setVerificationSent(false);
                      setVerificationNotice(null);
                      await signOutUser();
                    }}
                    className="h-10 w-full text-xs font-medium text-[#8E8E8E] hover:text-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Sign Out &amp; Use Another Account
                  </button>
                </div>
              </div>
            ) : (
              <>
                {isAttendanceQrRedirect(getSafeRedirectPath(currentSearch)) && (
                  <div className="mb-4 rounded-xl border border-[#E11D2E]/35 bg-[#19090A] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#FCA5A5]">
                    <strong className="text-white uppercase tracking-wider text-[10px]">
                      Gym Entrance QR:
                    </strong>{' '}
                    Sign in to continue to attendance (Members &amp; Staff). New visitors can create an account below — attendance unlocks once your membership is approved.
                  </div>
                )}

                {/* Top Segmented Tab Switcher */}
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-3 rounded-xl border border-[#1E1E1E] bg-[#0B0B0B] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signin'}
                    onClick={() => switchTab('signin')}
                    className={`rounded-lg py-2.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] transition-colors cursor-pointer ${
                      tab === 'signin'
                        ? 'border border-[#2B2B2B] bg-[#1B1B1B] text-[#FFFFFF]'
                        : 'text-[#7A7A7A] hover:text-[#FFFFFF]'
                    }`}
                  >
                    SIGN IN
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signup'}
                    onClick={() => switchTab('signup')}
                    className={`rounded-lg py-2.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] transition-colors cursor-pointer ${
                      tab === 'signup'
                        ? 'border border-[#2B2B2B] bg-[#1B1B1B] text-[#FFFFFF]'
                        : 'text-[#7A7A7A] hover:text-[#FFFFFF]'
                    }`}
                  >
                    CREATE
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'activate' || tab === 'claim'}
                    onClick={() => switchTab('activate')}
                    className={`rounded-lg py-2.5 px-1 font-display text-[10px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                      tab === 'activate' || tab === 'claim'
                        ? 'border border-[#2B2B2B] bg-[#1B1B1B] text-[#FFFFFF]'
                        : 'text-[#7A7A7A] hover:text-[#FFFFFF]'
                    }`}
                  >
                    ACTIVATE ID
                  </button>
                </div>

                {/* OTP Verification Step (Shared for Sign In & Create Account) */}
                {tab === 'activate' ? (
                  <ActivateMembershipPanel
                    initialInviteToken={initialInviteToken}
                    initialMemberId={prefillActivateMemberId}
                    initialPhone={prefillActivatePhone}
                    redirectNotice={activateRedirectNotice}
                    onSwitchToSignIn={() => switchTab('signin')}
                    onSwitchToManualClaim={() => switchTab('claim')}
                  />
                ) : tab === 'claim' ? (
                  <div className="mt-6">
                    <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#FFFFFF]">
                      CLAIM EXISTING MEMBERSHIP
                    </h2>
                    <p className="mt-1 text-xs text-[#8E8E8E]">
                      Already have a valid physical gym membership? Enter your details and membership ID to link your online account without repurchasing.
                    </p>

                    {claimSubmitted ? (
                      <div className="mt-6 rounded-xl border border-[#143820] bg-[#0A1F11] p-6 text-center space-y-4">
                        <CheckCircle2 className="mx-auto h-12 w-12 text-[#4ADE80]" />
                        <h3 className="font-display text-lg font-bold uppercase text-white">
                          Claim Request Submitted Successfully
                        </h3>
                        <p className="text-xs leading-relaxed text-[#D4D4D4]">
                          Your claim for member ID <span className="font-mono font-bold text-white">{claimMemberId}</span> has been routed to the GYM REVOLUTION staff verification desk. Our team will verify your physical records and activate your online member dashboard shortly.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setClaimSubmitted(false);
                            switchTab('signin');
                          }}
                          className="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-[#E11D2E] px-6 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626]"
                        >
                          Return to Sign In
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleClaimSubmit} className="mt-5 space-y-4">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5">
                            FULL NAME
                          </label>
                          <input
                            type="text"
                            required
                            value={claimName}
                            onChange={(e) => setClaimName(e.target.value)}
                            placeholder="Enter your full name"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5">
                            EXISTING GYM MEMBER ID / PASS
                          </label>
                          <input
                            type="text"
                            required
                            value={claimMemberId}
                            onChange={(e) => setClaimMemberId(e.target.value)}
                            placeholder="Member ID or barcode"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] px-3.5 font-mono text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5">
                            MOBILE NUMBER (REGISTERED OFFLINE)
                          </label>
                          <input
                            type="tel"
                            required
                            value={claimPhone}
                            onChange={(e) => setClaimPhone(e.target.value)}
                            placeholder="+91 98250 44333"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5">
                            EMAIL ADDRESS (OPTIONAL)
                          </label>
                          <input
                            type="email"
                            value={claimEmail}
                            onChange={(e) => setClaimEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>

                        {displayError && (
                          <p role="alert" className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]">
                            {displayError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={claimSubmitting}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <span>{claimSubmitting ? 'SUBMITTING...' : 'VERIFY MY MEMBERSHIP'}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>
                    )}

                    <div className="mt-5 border-t border-[#1D1D1D] pt-4 text-center text-xs text-[#8E8E8E]">
                      Remembered your password?{' '}
                      <button
                        type="button"
                        onClick={() => switchTab('signin')}
                        className="font-medium text-[#EF3340] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                      >
                        Sign In
                      </button>
                    </div>
                  </div>
                ) : otpPendingPhone ? (
                  <div className="mt-6">
                    <OtpVerificationPanel
                      phoneNumber={otpPendingPhone}
                      cooldownSeconds={otpCooldownSeconds}
                      lockoutSeconds={lockoutSecondsRemaining}
                      busy={authBusy}
                      error={displayError}
                      errorCode={authErrorCode}
                      onVerify={async (code) => {
                        await verifyPhoneOtp(code);
                      }}
                      onResend={handleResendOtp}
                      onEditNumber={cancelPhoneOtp}
                      onGoogleFallback={async () => {
                        cancelPhoneOtp();
                        await signInWithGoogle();
                      }}
                    />
                  </div>
                ) : forgotMode ? (
                  /* FORGOT PASSWORD VIEW */
                  <div className="mt-6">
                    <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#FFFFFF]">
                      RESET PASSWORD
                    </h2>
                    <p className="mt-1 text-xs text-[#8E8E8E]">
                      Enter your registered email address to receive a password reset link.
                    </p>

                    <form onSubmit={handleResetSubmit} className="mt-6 space-y-4">
                      <div>
                        <label
                          htmlFor="reset-email"
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-2"
                        >
                          EMAIL ADDRESS
                        </label>
                        <div className="relative">
                          <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                          <input
                            id="reset-email"
                            type="email"
                            autoComplete="email"
                            value={resetEmail}
                            onChange={(e) => setResetEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>
                      </div>

                      {displayError && (
                        <p
                          role="alert"
                          className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                        >
                          {displayError}
                        </p>
                      )}

                      {resetSent && (
                        <div className="flex items-center gap-2 rounded-lg border border-[#262626] bg-[#161616] px-3.5 py-2.5 text-xs text-[#FFFFFF]">
                          <CheckCircle2 className="h-4 w-4 text-[#EF3340] shrink-0" />
                          <span>Reset email sent. Check your inbox.</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <span>{authBusy ? 'SENDING...' : 'SEND RESET LINK'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </form>

                    <div className="mt-5 border-t border-[#1D1D1D] pt-4 text-center text-xs text-[#8E8E8E]">
                      <button
                        type="button"
                        onClick={() => {
                          clearAuthError();
                          setLocalError(null);
                          setForgotMode(false);
                        }}
                        className="font-medium text-[#EF3340] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                      >
                        Back to Sign In
                      </button>
                    </div>
                  </div>
                ) : tab === 'signin' ? (
                  /* SIGN IN TAB — WELCOME BACK */
                  <div className="mt-6">
                    <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#FFFFFF]">
                      WELCOME BACK
                    </h2>
                    <p className="mt-1 text-xs text-[#8E8E8E]">
                      Your fitness journey continues here.
                    </p>

                    {/* Role Selector for Sign In */}
                    <div className="mt-5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-2">
                        SIGN IN AS
                      </p>
                      <div
                        role="radiogroup"
                        aria-label="Select sign-in role"
                        className="grid grid-cols-2 gap-2"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={signInRole === 'member'}
                          onClick={() => {
                            clearAuthError();
                            setLocalError(null);
                            setRoleMismatchFor(null);
                            setSignInRole('member');
                            setUserPickedMemberRole(true);
                          }}
                          className={`flex flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            signInRole === 'member'
                              ? 'border-[#E11D2E] bg-[#19090A] text-[#FFFFFF]'
                              : 'border-[#262626] bg-[#161616] text-[#8E8E8E] hover:text-[#FFFFFF]'
                          }`}
                        >
                          <User className="h-3.5 w-3.5 text-[#EF3340]" />
                          <span>Member</span>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={signInRole === 'staff_admin'}
                          onClick={() => {
                            clearAuthError();
                            setLocalError(null);
                            setRoleMismatchFor(null);
                            setSignInRole('staff_admin');
                            setUserPickedMemberRole(false);
                          }}
                          className={`flex flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            signInRole === 'staff_admin'
                              ? 'border-[#E11D2E] bg-[#19090A] text-[#FFFFFF]'
                              : 'border-[#262626] bg-[#161616] text-[#8E8E8E] hover:text-[#FFFFFF]'
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-[#EF3340]" />
                          <span>Staff / Admin</span>
                        </button>
                      </div>

                      {signInRole !== 'member' && (
                        <p className="mt-2.5 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 py-2 text-[11px] leading-relaxed text-[#A1A1A1]">
                          Staff (coaching &amp; front-desk) and Administrator portals require verified management authorization or an admin-issued staff invitation.
                        </p>
                      )}
                    </div>

                    <form onSubmit={handleEmailSignIn} className="mt-5 space-y-4">
                      {signInRole === 'member' && (
                        <>
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <label
                                htmlFor="signin-member-id"
                                className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]"
                              >
                                MEMBER ID
                              </label>
                              <button
                                type="button"
                                onClick={() => openActivateWithPrefill(loginMemberId, loginPhone)}
                                className="text-[11px] font-medium text-[#EF3340] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                              >
                                No password yet? Activate
                              </button>
                            </div>
                            <div className="relative">
                              <IdCard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="signin-member-id"
                                type="text"
                                autoComplete="off"
                                maxLength={40}
                                value={loginMemberId}
                                onChange={(e) => setLoginMemberId(e.target.value.toUpperCase())}
                                placeholder="e.g. GR-2026-A7K9P2"
                                className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 font-mono text-sm uppercase tracking-wider text-[#FFFFFF] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                              />
                            </div>
                            <p className="mt-1 text-[11px] text-[#7A7A7A]">
                              Required if you have a gym-assigned Member ID.
                            </p>
                          </div>

                          <div>
                            <label
                              htmlFor="signin-phone"
                              className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-2"
                            >
                              MOBILE NUMBER <span className="text-[#EF3340]">*</span>
                            </label>
                            <div className="relative">
                              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="signin-phone"
                                type="tel"
                                required
                                autoComplete="tel"
                                maxLength={24}
                                value={loginPhone}
                                onChange={(e) => setLoginPhone(e.target.value)}
                                placeholder="+91 97272 52239"
                                className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none tabular-nums"
                              />
                            </div>
                          </div>
                        </>
                      )}

                      <div>
                        <label
                          htmlFor="signin-username"
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-2"
                        >
                          USERNAME (OPTIONAL)
                        </label>
                        <div className="relative">
                          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                          <input
                            id="signin-username"
                            type="text"
                            autoComplete="username"
                            maxLength={40}
                            value={loginUsername}
                            onChange={(e) => setLoginUsername(e.target.value)}
                            placeholder="Optional — e.g. aarav_patel"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616]/90 pl-10 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="signin-email"
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-2"
                        >
                          EMAIL ADDRESS
                        </label>
                        <div className="relative">
                          <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                          <input
                            id="signin-email"
                            type="email"
                            autoComplete="email"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <label
                            htmlFor="signin-password"
                            className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]"
                          >
                            PASSWORD
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setResetEmail(loginEmail);
                              clearAuthError();
                              setLocalError(null);
                              setForgotMode(true);
                            }}
                            className="text-[11px] font-medium text-[#EF3340] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                          <input
                            id="signin-password"
                            type={showLoginPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="••••••••••••"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-10 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((prev) => !prev)}
                            aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6B6B] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                          >
                            {showLoginPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberDevice}
                          onChange={(e) => setRememberDevice(e.target.checked)}
                          className="h-4 w-4 rounded border-[#333333] accent-[#E11D2E] cursor-pointer"
                        />
                        <span className="text-xs text-[#D4D4D4]">Remember Me</span>
                      </label>

                      {lockoutSecondsRemaining > 0 && (
                        <div
                          role="alert"
                          className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5] tabular-nums"
                        >
                          Too many attempts. Wait {lockoutSecondsRemaining}s before retrying.
                        </div>
                      )}

                      {displayError && lockoutSecondsRemaining === 0 && (
                        <div
                          role="alert"
                          className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5] space-y-2"
                        >
                          <p>{displayError}</p>
                          {showProviderFallback && (
                            <button
                              type="button"
                              disabled={authBusy}
                              onClick={() => void signInWithGoogle()}
                              className="inline-flex items-center gap-1.5 font-semibold text-[#FFFFFF] underline underline-offset-4 hover:text-[#EF3340] cursor-pointer"
                            >
                              <span>Sign in with Google instead</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={authBusy || lockoutSecondsRemaining > 0}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] active:bg-[#B91C1C] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <span>{authBusy ? 'SIGNING IN...' : 'SIGN IN'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>

                      {signInRole === 'member' && (
                        <button
                          type="button"
                          onClick={() => openActivateWithPrefill(loginMemberId, loginPhone)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#262626] bg-[#0E0E0E] px-3 py-2 text-[11px] font-medium text-[#D4D4D4] hover:border-[#E11D2E] hover:text-white transition-colors cursor-pointer"
                        >
                          <IdCard className="h-3.5 w-3.5 text-[#EF3340] shrink-0" />
                          <span>Have a Gym Member ID but no password? Activate Existing Membership</span>
                          <ArrowRight className="h-3 w-3 shrink-0" />
                        </button>
                      )}
                    </form>

                    {/* Google Sign-In Option */}
                    <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.16em] text-[#666666]">
                      <span className="h-px flex-1 bg-[#1E1E1E]" />
                      <span>OR</span>
                      <span className="h-px flex-1 bg-[#1E1E1E]" />
                    </div>

                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signInWithGoogle()}
                      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#2A2A2A] bg-[#161616] text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E11D2E] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <span>Continue with Google</span>
                    </button>

                    {showDemoPortalSwitcher && (
                    <div className="mt-4 rounded-xl border border-[#262626] bg-[#0E0E0E] p-3.5 space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#EF3340]">
                        Instant Demo Sign-In (Skip Password)
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const redirectTarget = getSafeRedirectPath(currentSearch);
                            setDemoRole('member', 'receptionist');
                            navigate(
                              isAttendanceQrRedirect(redirectTarget)
                                ? redirectTarget!
                                : selectedPlan ||
                                  redirectTarget === '/checkout' ||
                                  redirectTarget === '/membership'
                                ? '/membership'
                                : redirectTarget || '/member'
                            );
                          }}
                          className="rounded-lg border border-[#333] bg-[#191919] hover:border-[#EF3340] px-2 py-2 text-center text-[11px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          Member
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const redirectTarget = getSafeRedirectPath(currentSearch);
                            setDemoRole('staff', 'receptionist');
                            navigate(
                              isAttendanceQrRedirect(redirectTarget) ? redirectTarget! : '/staff'
                            );
                          }}
                          className="rounded-lg border border-[#333] bg-[#191919] hover:border-[#EF3340] px-2 py-2 text-center text-[11px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          Reception
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const redirectTarget = getSafeRedirectPath(currentSearch);
                            setDemoRole('admin', 'owner');
                            navigate(
                              isAttendanceQrRedirect(redirectTarget) ? redirectTarget! : '/staff'
                            );
                          }}
                          className="rounded-lg border border-[#333] bg-[#191919] hover:border-[#EF3340] px-2 py-2 text-center text-[11px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          Owner
                        </button>
                      </div>
                    </div>
                    )}

                    <div className="mt-5 border-t border-[#1D1D1D] pt-4 text-center text-xs text-[#8E8E8E]">
                      New to Gym Revolution?{' '}
                      <button
                        type="button"
                        onClick={() => switchTab('signup')}
                        className="font-medium text-[#EF3340] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                      >
                        Create Account
                      </button>
                    </div>
                  </div>
                ) : (
                  /* CREATE ACCOUNT TAB — START YOUR FITNESS JOURNEY */
                  <div className="mt-6">
                    <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#FFFFFF]">
                      START YOUR FITNESS JOURNEY
                    </h2>
                    {!globalFeatures.onlineMembershipSignup ? (
                      <div className="mt-4 space-y-4 rounded-xl border border-[#262626] bg-[#121212] p-5">
                        <p className="text-xs leading-relaxed text-[#D4D4D4]">
                          New online self-signup is currently paused by club management. Please visit {businessProfile.gymName} reception or contact our front desk to register your membership.
                        </p>
                        <p className="text-[11px] leading-relaxed text-[#A3A3A3]">
                          Already registered offline with a Gym Member ID? Switch to{' '}
                          <button
                            type="button"
                            onClick={() => switchTab('activate')}
                            className="font-semibold text-[#EF3340] underline underline-offset-2 hover:text-white cursor-pointer"
                          >
                            Activate Existing Membership
                          </button>{' '}
                          to set up your online login.
                        </p>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <a
                            href={buildPhoneHref(businessProfile.contactNumber)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] transition-colors"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>Call Reception</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => navigate('/contact')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#1A1A1A] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] transition-colors cursor-pointer"
                          >
                            <span>Contact Us</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                    <>
                    <p className="mt-1 text-xs text-[#8E8E8E]">
                      Create your {businessProfile.gymName} account and take the first step towards a stronger
                      you.
                    </p>
                    <p className="mt-2 text-[11px] text-[#7A7A7A]">
                      Creates a Member account. Staff members sign in after receiving an administrator invitation.
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          clearAuthError();
                          setLocalError(null);
                          setRegisterMethod('email');
                        }}
                        className={`flex items-center justify-center gap-2 rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                          registerMethod === 'email'
                            ? 'border-[#E11D2E] bg-[#19090A] text-[#FFFFFF]'
                            : 'border-[#262626] bg-[#161616] text-[#8E8E8E] hover:text-[#FFFFFF]'
                        }`}
                      >
                        <AtSign className="h-3.5 w-3.5 text-[#EF3340]" />
                        <span>Email &amp; Password</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          clearAuthError();
                          setLocalError(null);
                          setRegisterMethod('otp');
                        }}
                        className={`flex items-center justify-center gap-2 rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                          registerMethod === 'otp'
                            ? 'border-[#E11D2E] bg-[#19090A] text-[#FFFFFF]'
                            : 'border-[#262626] bg-[#161616] text-[#8E8E8E] hover:text-[#FFFFFF]'
                        }`}
                      >
                        <Smartphone className="h-3.5 w-3.5 text-[#EF3340]" />
                        <span>Mobile OTP</span>
                      </button>
                    </div>

                    <form onSubmit={handleCreateAccount} className="mt-5 space-y-3.5">
                      <div>
                        <label
                          htmlFor="signup-name"
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                        >
                          FULL NAME
                        </label>
                        <div className="relative">
                          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                          <input
                            id="signup-name"
                            type="text"
                            autoComplete="name"
                            maxLength={80}
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Enter your full name"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="signup-member-id"
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                        >
                          MEMBER ID (IF EXISTING GYM MEMBER)
                        </label>
                        <div className="relative">
                          <IdCard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                          <input
                            id="signup-member-id"
                            type="text"
                            autoComplete="off"
                            maxLength={40}
                            value={signupMemberId}
                            onChange={(e) => setSignupMemberId(e.target.value.toUpperCase())}
                            placeholder="e.g. GR-2026-A7K9P2 (leave blank if new)"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 font-mono text-sm uppercase tracking-wider text-[#FFFFFF] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-[#7A7A7A]">
                          Already have a Gym Member ID? Entering it routes you straight to activation so no duplicate account is created.
                        </p>
                      </div>

                      {registerMethod === 'email' && (
                        <div>
                          <label
                            htmlFor="signup-username"
                            className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                          >
                            USERNAME (OPTIONAL)
                          </label>
                          <div className="relative">
                            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                            <input
                              id="signup-username"
                              type="text"
                              autoComplete="username"
                              maxLength={40}
                              value={signupUsername}
                              onChange={(e) => setSignupUsername(e.target.value)}
                              placeholder="Optional — e.g. aarav_patel"
                              className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616]/90 pl-10 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="signup-phone"
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                        >
                          MOBILE NUMBER <span className="text-[#EF3340]">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                          <input
                            id="signup-phone"
                            type="tel"
                            required
                            autoComplete="tel"
                            maxLength={24}
                            value={signupPhone}
                            onChange={(e) => setSignupPhone(e.target.value)}
                            placeholder="+91 97272 52239"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="signup-email"
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                        >
                          EMAIL ADDRESS {registerMethod === 'otp' ? '(OPTIONAL)' : ''}
                        </label>
                        <div className="relative">
                          <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                          <input
                            id="signup-email"
                            type="email"
                            autoComplete="email"
                            maxLength={160}
                            value={signupEmail}
                            onChange={(e) => setSignupEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                          />
                        </div>
                      </div>

                      {registerMethod === 'email' && (
                        <div>
                          <label
                            htmlFor="signup-password"
                            className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                          >
                            CREATE PASSWORD
                          </label>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                            <input
                              id="signup-password"
                              type={showSignupPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              value={signupPassword}
                              onChange={(e) => setSignupPassword(e.target.value)}
                              placeholder="Minimum 6 characters"
                              className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-10 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowSignupPassword((prev) => !prev)}
                              aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6B6B] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                            >
                              {showSignupPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      {displayError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5] space-y-2"
                        >
                          <p>{displayError}</p>
                          {showProviderFallback && (
                            <button
                              type="button"
                              disabled={authBusy}
                              onClick={() => void signInWithGoogle()}
                              className="inline-flex items-center gap-1.5 font-semibold text-[#FFFFFF] underline underline-offset-4 hover:text-[#EF3340] cursor-pointer"
                            >
                              <span>Continue with Google instead</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      <p className="text-[11px] leading-relaxed text-[#7A7A7A]">
                        By continuing, you agree to our{' '}
                        <button
                          type="button"
                          onClick={() => setLegalModal('terms')}
                          className="text-[#D4D4D4] underline underline-offset-2 hover:text-[#FFFFFF] cursor-pointer"
                        >
                          Terms and Conditions
                        </button>{' '}
                        and{' '}
                        <button
                          type="button"
                          onClick={() => setLegalModal('privacy')}
                          className="text-[#D4D4D4] underline underline-offset-2 hover:text-[#FFFFFF] cursor-pointer"
                        >
                          Privacy Policy
                        </button>
                        .
                      </p>

                      <button
                        type="submit"
                        disabled={authBusy || lockoutSecondsRemaining > 0}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] active:bg-[#B91C1C] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <span>{authBusy ? 'PROCESSING...' : 'CONTINUE'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </form>

                    <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.16em] text-[#666666]">
                      <span className="h-px flex-1 bg-[#1E1E1E]" />
                      <span>OR</span>
                      <span className="h-px flex-1 bg-[#1E1E1E]" />
                    </div>

                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signInWithGoogle()}
                      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#2A2A2A] bg-[#161616] text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E11D2E] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <span>Continue with Google</span>
                    </button>

                    <div className="mt-5 border-t border-[#1D1D1D] pt-4 text-center text-xs text-[#8E8E8E]">
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchTab('signin')}
                        className="font-medium text-[#EF3340] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                      >
                        Sign In
                      </button>
                    </div>
                    </>
                    )}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-center gap-2 border-t border-[#1A1A1A] pt-4 text-[11px] text-[#666666]">
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>Protected Member &amp; Staff Authentication</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Terms & Privacy Modal */}
      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#141414] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#242424] pb-3">
              <h3
                id="legal-modal-title"
                className="font-display text-lg font-bold uppercase tracking-wide text-[#FFFFFF]"
              >
                {legalModal === 'privacy' ? 'Privacy Policy' : 'Terms and Conditions'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#262626] text-[#8E8E8E] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#A3A3A3]">
              {legalModal === 'privacy' ? (
                <>
                  <p>
                    GYM REVOLUTION collects personal details (name, mobile number, email, and
                    emergency contact) solely to manage membership registration, studio access, and
                    safety readiness.
                  </p>
                  <p>
                    Health &amp; safety disclosures are isolated in restricted storage accessible
                    only to you and authorized gym administrators.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Account registration creates a GYM REVOLUTION digital account. Active gym floor
                    entry requires acceptance of the Gym Rules &amp; Waiver and a verified active
                    membership plan.
                  </p>
                  <p>
                    Gym Staff and Administrator access is issued strictly
                    by authorized management invitation.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
