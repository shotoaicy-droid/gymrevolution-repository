import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  IdCard,
  KeyRound,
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
import { LiveGymLogo } from '../../../components/ui/LiveGymLogo';
import { resolveWebsiteAssetUrl } from '../../../lib/websiteAssets';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useRouter } from '../../../context/RouterContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import { db } from '../../../lib/firebase';
import { getStaffRoleLabel, mapRawRoleToStaffPortalRole } from '../../../lib/permissions';
import { normalizePhoneE164Client } from '../../../lib/memberActivationService';
import { appendRedirectParam, isAttendanceQrRedirect } from '../../../lib/safeRedirect';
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

function getSafeRedirectPath(searchStr: string): string | null {
  try {
    const raw = new URLSearchParams(searchStr).get('redirect') || '';
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
    return raw;
  } catch {
    return null;
  }
}

const RECAPTCHA_CONTAINER_ID = 'gymrev-recaptcha-container';

interface BrandPanelContent {
  image: string;
  imageAlt: string;
  eyebrow: string;
  line1: string;
  line2: string;
  highlight: string;
  description: string;
  ctaLabel: string;
  ctaPrompt: string;
  ctaTarget: AuthTab;
}

const BRAND_PANEL_MAP: Record<Exclude<AuthTab, 'activate'>, BrandPanelContent> = {
  signin: {
    image: '/src/assets/images/muscle_building_floor_1795623790016.jpg',
    imageAlt: 'Gym Revolution athlete training on the gym floor',
    eyebrow: 'MEMBER ACCESS',
    line1: 'TRAIN HARD.',
    line2: 'STAY',
    highlight: 'CONSISTENT.',
    description:
      'Access your membership, attendance history, classes, and personalized coaching inside one athletic dashboard.',
    ctaPrompt: 'New to Gym Revolution?',
    ctaLabel: 'Create Account',
    ctaTarget: 'signup',
  },
  signup: {
    image: '/src/assets/images/hero_gym_floor_1795614767619.jpg',
    imageAlt: 'Gym Revolution strength floor and squat racks',
    eyebrow: 'NEW MEMBERSHIP',
    line1: 'BUILT FOR',
    line2: 'REAL',
    highlight: 'RESULTS.',
    description:
      'Join Ahmedabad’s dedicated strength and conditioning club. Create your account in under a minute.',
    ctaPrompt: 'Already have an account?',
    ctaLabel: 'Sign In',
    ctaTarget: 'signin',
  },
  claim: {
    image: '/src/assets/images/facility_strength_machines.jpg',
    imageAlt: 'Gym Revolution commercial strength machines',
    eyebrow: 'PASS ACTIVATION',
    line1: 'LINK YOUR',
    line2: 'CLUB',
    highlight: 'PASS.',
    description:
      'Already registered at our front desk? Connect your physical membership ID to unlock online access without repurchasing.',
    ctaPrompt: 'Need to sign in first?',
    ctaLabel: 'Sign In',
    ctaTarget: 'signin',
  },
};

export const SignInPage: React.FC<SignInPageProps> = ({ initialTab = 'signin' }) => {
  const { navigate, currentPath, currentSearch, selectedPlan } = useRouter();
  const { businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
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

  const [tab, setTab] = useState<AuthTab>(initialInviteToken ? 'activate' : initialTab);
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
  const [prefillActivateMemberId, setPrefillActivateMemberId] = useState('');
  const [prefillActivatePhone, setPrefillActivatePhone] = useState('');
  const [activateRedirectNotice, setActivateRedirectNotice] = useState<string | null>(null);

  // Create-Account fields
  const [fullName, setFullName] = useState('');
  const [signupMemberId, setSignupMemberId] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);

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
    const requestedTab = new URLSearchParams(currentSearch || '').get('tab')?.toLowerCase();
    setTab(
      initialInviteToken
        ? 'activate'
        : requestedTab === 'activate'
          ? 'activate'
          : currentPath === '/signup'
            ? 'signup'
            : initialTab
    );
    const nextRole = getInitialSignInRole();
    setSignInRole(nextRole);
    setUserPickedMemberRole(false);
    setRoleMismatchFor(null);
    setForgotMode(false);
    clearAuthError();
    setLocalError(null);
    setResetSent(false);
  }, [currentPath, currentSearch, initialTab, clearAuthError, initialInviteToken]);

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
    const normalizedQrTarget = isAttendanceQrRedirect(redirectTarget)
      ? redirectTarget!.startsWith('/attendance')
        ? redirectTarget!
        : `/attendance${
            redirectTarget!.includes('?')
              ? redirectTarget!.slice(redirectTarget!.indexOf('?'))
              : '?source=entrance_qr'
          }`
      : null;

    // Explicit Staff / Admin toggle takes precedence unless explicitly redirecting to plans or checkout
    if (
      signInRole === 'staff_admin' &&
      redirectTarget !== '/checkout' &&
      redirectTarget !== '/membership'
    ) {
      if (roleLoading) return;
      if (role === 'admin' || role === 'staff') {
        navigate(normalizedQrTarget || '/staff');
      } else {
        setRoleMismatchFor('staff_admin');
      }
      return;
    }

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

    // If user scanned attendance QR or came with explicit attendance redirect, return them there directly
    if (
      redirectTarget &&
      (redirectTarget.startsWith('/member/attendance') || redirectTarget.startsWith('/attendance'))
    ) {
      if (profile?.profileCompleted && profile?.waiverAccepted) {
        navigate(redirectTarget);
        return;
      }
    }

    // Default / Member role selected
    if (!userPickedMemberRole) {
      if (role === 'admin' || role === 'staff') {
        navigate('/staff');
        return;
      }
    }

    // Member routing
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
    if (next === tab && !forgotMode) return;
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

    // Sync URL without disturbing redirect params or triggering scroll jump
    const redirectSuffix = currentSearch || '';
    if (next === 'signin' && currentPath !== '/signin') {
      window.history.replaceState({}, '', `/signin${redirectSuffix}`);
    } else if (next === 'signup' && currentPath !== '/signup') {
      window.history.replaceState({}, '', `/signup${redirectSuffix}`);
    }
  };

  const openActivateWithPrefill = (memberIdValue = '', phoneValue = '', notice?: string) => {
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
    if (signInRole === 'member' && !normalizedLoginPhone) {
      setLocalError(
        'Please enter a valid 10-digit mobile number (or include country code, e.g. +91).'
      );
      return;
    }
    const trimmedUsername = loginUsername.trim();
    if (trimmedUsername && !/^[a-zA-Z0-9_.-]{2,40}$/.test(trimmedUsername)) {
      setLocalError(
        'Username may only contain letters, numbers, dots, underscores, or hyphens (2-40 characters).'
      );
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
        ? { memberId: trimmedMemberId || undefined, phone: normalizedLoginPhone || undefined }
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

    // Email + Password registration (username is optional)
    const trimmedUsername = signupUsername.trim();
    if (trimmedUsername && !/^[a-zA-Z0-9_.-]{2,40}$/.test(trimmedUsername)) {
      setLocalError(
        'Username may only contain letters, numbers, dots, underscores, or hyphens (2-40 characters).'
      );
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

  // Panel flip state:
  //   signin / claim -> Branding panel on LEFT (45%), Form panel on RIGHT (55%)
  //   signup         -> Form panel on LEFT (55%), Branding panel on RIGHT (45%)
  const isFlipped = tab === 'signup';
  const BRAND_SLIDES: Exclude<AuthTab, 'activate'>[] = ['signin', 'signup', 'claim'];
  const activeSlideIndex = tab === 'signin' ? 0 : tab === 'signup' ? 1 : 2;

  const inputBaseClass =
    'h-10.5 w-full rounded-lg border border-white/[0.1] bg-[#111111] pl-9.5 pr-3.5 text-sm text-[#FFFFFF] placeholder:text-[#666666] transition-colors duration-200 hover:border-white/[0.2] focus:border-[#E33232] focus:bg-[#141414] focus:outline-none';
  const labelClass =
    'block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5';

  // Contextual navigation links — understated links & subtle Claim Pass row beneath each form (NO tabs)
  const renderContextualLinks = (current: AuthTab) => {
    if (current === 'signin' || current === 'signup') {
      return (
        <div className="mt-3 border-t border-white/[0.08] pt-3 space-y-2">
          <button
            type="button"
            onClick={() => switchTab('claim')}
            className="group flex w-full items-center justify-between gap-3 rounded-lg border border-white/[0.09] bg-[#131313] hover:border-[#E33232]/50 hover:bg-[#1A1616] px-3 py-2 text-left transition-colors duration-200 cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#E33232]/30 bg-[#E33232]/10 text-[#E33232]">
                <KeyRound className="h-3 w-3" />
              </span>
              <span className="text-xs text-[#D4D4D4] truncate">
                {current === 'signin' ? 'Already have a pass?' : 'Have a membership pass?'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E33232] shrink-0">
              <span>Claim Pass</span>
              <ArrowRight className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => openActivateWithPrefill()}
            className="group flex w-full items-center justify-between gap-3 rounded-lg border border-white/[0.09] bg-[#131313] hover:border-[#E33232]/50 hover:bg-[#1A1616] px-3 py-2 text-left transition-colors duration-200 cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#E33232]/30 bg-[#E33232]/10 text-[#E33232]">
                <IdCard className="h-3 w-3" />
              </span>
              <span className="text-xs text-[#D4D4D4] truncate">Already have a Member ID?</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E33232] shrink-0">
              <span>Activate</span>
              <ArrowRight className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5" />
            </span>
          </button>

          <p className="md:hidden text-center text-xs text-[#8E8E8E]">
            {current === 'signin' ? (
              <>
                New to Gym Revolution?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('signup')}
                  className="font-medium text-[#D4D4D4] hover:text-[#E33232] underline underline-offset-4 decoration-white/20 hover:decoration-[#E33232] transition-colors cursor-pointer"
                >
                  Create an account.
                </button>
              </>
            ) : (
              <>
                Already a member?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('signin')}
                  className="font-medium text-[#D4D4D4] hover:text-[#E33232] underline underline-offset-4 decoration-white/20 hover:decoration-[#E33232] transition-colors cursor-pointer"
                >
                  Sign in.
                </button>
              </>
            )}
          </p>
        </div>
      );
    }

    return (
      <div className="mt-5 border-t border-white/[0.08] pt-4 space-y-1.5 text-center text-xs text-[#8E8E8E]">
        <p className="md:hidden">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => switchTab('signin')}
            className="font-medium text-[#D4D4D4] hover:text-[#E33232] underline underline-offset-4 decoration-white/20 hover:decoration-[#E33232] transition-colors cursor-pointer"
          >
            Sign in.
          </button>
        </p>
        <p>
          New here?{' '}
          <button
            type="button"
            onClick={() => switchTab('signup')}
            className="font-medium text-[#D4D4D4] hover:text-[#E33232] underline underline-offset-4 decoration-white/20 hover:decoration-[#E33232] transition-colors cursor-pointer"
          >
            Create an account.
          </button>
        </p>
      </div>
    );
  };

  const isSpecialScreen = Boolean(
    tab === 'activate' ||
      (user && pendingInvite) ||
      (user && roleMismatchFor) ||
      (user && !isVerifiedUser && tab !== 'claim') ||
      otpPendingPhone ||
      forgotMode
  );

  return (
    <div className="relative min-h-screen bg-[#0A0A0A] text-[#FFFFFF] flex flex-col justify-center overflow-x-clip px-4 py-3 sm:px-6 sm:py-3.5 lg:px-8">
      {/* Subtle ambient background glow matching Gym Revolution identity */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_65%_50%_at_50%_0%,rgba(227,50,50,0.09),transparent_65%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_50%_45%_at_50%_100%,rgba(227,50,50,0.05),transparent_70%)]"
      />

      {/* Invisible reCAPTCHA mount point for Firebase Phone OTP */}
      <div id={RECAPTCHA_CONTAINER_ID} />

      <div className="relative z-10 w-full max-w-[1220px] mx-auto">
        {/* Top Minimal Back Action */}
        <div className="mb-3 flex items-center justify-end">
          <button
            type="button"
            onClick={() => navigate(user && role === 'member' ? '/member' : '/')}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#161616] px-3.5 py-1.5 text-xs font-medium text-[#D4D4D4] hover:border-[#E33232] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{user && role === 'member' ? 'Member Dashboard' : 'Back to website'}</span>
          </button>
        </div>

        {/* Selected Plan Banner (preserved when entering via plan selection) */}
        <SelectedPlanBanner allowClear className="mb-2.5" />

        {/* Centered Sliding Split-Screen Container */}
        <div className="relative w-full overflow-hidden rounded-[24px] border border-white/[0.09] bg-[#181818] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.92)] md:min-h-[610px] lg:min-h-[640px]">
          {/* =================================================================
              BRANDING / WELCOME PANEL
              Mobile: Compact header card at top
              Tablet (42%) & Desktop (45%): Slides smoothly left <-> right
             ================================================================= */}
          <div
            className={`relative overflow-hidden md:absolute md:inset-y-0 md:left-0 md:z-20 md:w-[42%] lg:w-[45%] transition-[transform,border-radius] duration-[680ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isFlipped
                ? 'md:translate-x-[138.095%] lg:translate-x-[122.222%] md:rounded-l-[28px]'
                : 'md:translate-x-0 md:rounded-r-[28px]'
            }`}
          >
            {/* Synchronized horizontal sliding gym background strip (no fade flash) */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                style={{ transform: `translate3d(-${activeSlideIndex * (100 / 3)}%, 0, 0)` }}
                className="flex h-full w-[300%] transition-transform duration-[680ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none will-change-transform"
              >
                {BRAND_SLIDES.map((slideKey) => {
                  const slide = BRAND_PANEL_MAP[slideKey];
                  const dynamicImg =
                    slideKey === 'signin'
                      ? activeContent.sections.about.images?.[0]?.imageUrl ||
                        activeContent.sections.about.imageUrl
                      : slideKey === 'signup'
                      ? activeContent.sections.hero.backgroundImageUrl
                      : activeContent.sections.facilities.items?.[0]?.imageUrl;
                  return (
                    <div key={slideKey} className="relative h-full w-1/3 shrink-0 overflow-hidden">
                      <img
                        src={resolveWebsiteAssetUrl(dynamicImg) || resolveWebsiteAssetUrl(slide.image)}
                        alt={slide.imageAlt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center grayscale contrast-115 brightness-[0.42]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Black + Athletic Red layered overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0A0A0A]/90 via-[#150808]/78 to-[#E33232]/28"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-transparent to-[#0A0A0A]/65"
            />
            {/* Subtle edge accent lines facing the form panel */}
            <div
              aria-hidden="true"
              className={`pointer-events-none hidden md:block absolute inset-y-8 right-0 w-[1.5px] bg-gradient-to-b from-transparent via-[#E33232]/65 to-transparent transition-opacity duration-500 ${
                isFlipped ? 'opacity-0' : 'opacity-100'
              }`}
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none hidden md:block absolute inset-y-8 left-0 w-[1.5px] bg-gradient-to-b from-transparent via-[#E33232]/65 to-transparent transition-opacity duration-500 ${
                isFlipped ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Foreground Branding Content */}
            <div className="relative z-10 flex h-full flex-col justify-between p-6 sm:p-9 lg:p-12">
              {/* Brand Emblem */}
              <div className="flex items-center gap-3">
                {!businessProfile.logoUrl || businessProfile.logoUrl.includes('gr-logo-symbol') ? (
                  <LiveGymLogo
                    mode="always"
                    alt={`${businessProfile.gymName} Logo`}
                    className="h-11 w-11 md:h-[52px] md:w-[52px] shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]"
                  />
                ) : (
                  <img
                    src={businessProfile.logoUrl}
                    alt={`${businessProfile.gymName} Logo`}
                    className="h-10 w-10 md:h-12 md:w-12 object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]"
                  />
                )}
                <div className="leading-none">
                  <p className="font-display text-sm md:text-base font-bold uppercase tracking-wider text-white">
                    {businessProfile.gymName}
                  </p>
                  <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.26em] text-[#E33232]">
                    AHMEDABAD
                  </p>
                </div>
              </div>

              {/* Dynamic Mode Headline & Supporting Copy — slides horizontally in sync */}
              <div className="my-6 md:my-auto py-2 overflow-hidden">
                <div
                  style={{ transform: `translate3d(-${activeSlideIndex * (100 / 3)}%, 0, 0)` }}
                  className="flex w-[300%] items-center transition-transform duration-[680ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none will-change-transform"
                >
                  {BRAND_SLIDES.map((slideKey) => {
                    const slide = BRAND_PANEL_MAP[slideKey];
                    const isSlideActive = tab === slideKey;
                    return (
                      <div
                        key={slideKey}
                        aria-hidden={!isSlideActive}
                        inert={!isSlideActive}
                        className="w-1/3 shrink-0 pr-2"
                      >
                        <div className="inline-flex items-center gap-2 mb-3">
                          <span className="h-1.5 w-1.5 bg-[#E33232]" aria-hidden="true" />
                          <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E33232]">
                            {slide.eyebrow}
                          </span>
                        </div>

                        <h1 className="font-display text-3xl sm:text-4xl lg:text-[54px] font-bold uppercase leading-[0.98] tracking-tight text-white">
                          <span className="block">{slide.line1}</span>
                          <span className="block">
                            {slide.line2}{' '}
                            <span className="text-[#E33232]">{slide.highlight}</span>
                          </span>
                        </h1>

                        <p className="mt-3 md:mt-4 max-w-sm text-xs sm:text-sm leading-relaxed text-[#D4D4D8]">
                          {slide.description}
                        </p>

                        {/* Clean ghost CTA button inside branding panel (hidden on mobile where links handle switching) */}
                        <div className="hidden md:block mt-7">
                          <p className="text-[11px] uppercase tracking-[0.14em] text-[#A3A3A3] mb-2.5">
                            {slide.ctaPrompt}
                          </p>
                          <button
                            type="button"
                            onClick={() => switchTab(slide.ctaTarget)}
                            className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/[0.04] hover:border-[#E33232] hover:bg-[#E33232] px-6 py-2.5 font-display text-xs font-bold uppercase tracking-[0.14em] text-white transition-all duration-200 cursor-pointer"
                          >
                            <span>{slide.ctaLabel}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* =================================================================
              AUTHENTICATION FORM PANEL
              Tablet (58%) & Desktop (55%): Slides smoothly opposite the brand panel
             ================================================================= */}
          <div
            className={`relative z-10 w-full md:w-[58%] lg:w-[55%] md:min-h-[610px] lg:min-h-[640px] flex items-center justify-center bg-[#181818] p-6 sm:px-9 sm:py-7 lg:px-12 lg:py-8 transition-transform duration-[680ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isFlipped
                ? 'md:translate-x-0'
                : 'md:translate-x-[72.414%] lg:translate-x-[81.818%]'
            }`}
          >
            <div className="w-full max-w-[490px] overflow-hidden">
              {isSpecialScreen ? (
                <div>

                  {/* Pending Admin-Issued Staff Invitation Prompt */}
                  {tab === 'activate' ? (
                    <ActivateMembershipPanel
                      initialInviteToken={initialInviteToken}
                      initialMemberId={prefillActivateMemberId}
                      initialPhone={prefillActivatePhone}
                      redirectNotice={activateRedirectNotice}
                      onSwitchToSignIn={() => switchTab('signin')}
                      onSwitchToManualClaim={() => switchTab('claim')}
                    />
                  ) : user && pendingInvite ? (
                    <div className="space-y-5">
                      <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E33232]">
                        <ShieldCheck className="h-4 w-4" />
                        <span>Staff Invitation</span>
                      </div>
                      <h2 className="font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                        ACTIVATE STAFF ACCESS
                      </h2>
                      <p className="text-xs leading-relaxed text-[#A3A3A3]">
                        An administrator invited{' '}
                        <span className="text-[#FFFFFF]">{pendingInvite.email}</span> to join GYM
                        REVOLUTION as{' '}
                        <span className="font-semibold uppercase text-[#E33232]">
                          {getStaffRoleLabel(mapRawRoleToStaffPortalRole(pendingInvite.role))} (Staff
                          Portal)
                        </span>
                        .
                      </p>
                      <div className="flex flex-col gap-3 pt-2">
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => void handleAcceptInvite()}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#E33232] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <span>Accept &amp; Open Staff Portal</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/member')}
                          className="h-11 w-full rounded-lg border border-white/[0.1] bg-[#242424] text-xs font-semibold uppercase tracking-wider text-[#B8B8B8] hover:text-[#FFFFFF] cursor-pointer"
                        >
                          Continue as Member Instead
                        </button>
                      </div>
                    </div>
                  ) : user && roleMismatchFor ? (
                    /* Signed-in account lacks the requested Staff/Admin authorization */
                    <div className="space-y-5">
                      <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E33232]">
                        <ShieldAlert className="h-4 w-4" />
                        <span>Authorization Check</span>
                      </div>
                      <h2 className="font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                        STAFF / ADMIN ACCESS REQUIRED
                      </h2>
                      <p className="text-xs leading-relaxed text-[#A3A3A3]">
                        You signed in as{' '}
                        <span className="text-[#FFFFFF]">
                          {profile?.email || profile?.phone || 'this account'}
                        </span>
                        , which currently holds{' '}
                        <span className="font-semibold uppercase text-[#E33232]">{role}</span>{' '}
                        permissions. Staff and Administrator access requires club management
                        authorization.
                      </p>
                      <div className="flex flex-col gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => navigate('/member')}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#E33232] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer"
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
                          className="h-11 w-full rounded-lg border border-white/[0.1] bg-[#242424] text-xs font-semibold uppercase tracking-wider text-[#B8B8B8] hover:text-[#FFFFFF] cursor-pointer disabled:opacity-50"
                        >
                          Sign Out &amp; Use Another Account
                        </button>
                      </div>
                    </div>
                  ) : user && !isVerifiedUser && tab !== 'claim' ? (
                    /* Unverified Email Prompt before accessing protected onboarding/checkout */
                    <div className="space-y-5">
                      <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E33232]">
                        <Mail className="h-4 w-4" />
                        <span>Email Verification Required</span>
                      </div>
                      <h2 className="font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                        VERIFY YOUR EMAIL ADDRESS
                      </h2>
                      <p className="text-xs leading-relaxed text-[#A3A3A3]">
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
                        . Open the email (check spam/promotions if needed), click the link, then
                        press <span className="text-[#FFFFFF] font-medium">I&apos;ve Verified</span>{' '}
                        below.
                      </p>

                      {(displayError || verificationNotice) && (
                        <div
                          role="alert"
                          className="rounded-lg border border-[#E33232]/40 bg-[#E33232]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                        >
                          {displayError || verificationNotice}
                        </div>
                      )}

                      {verificationSent && !displayError && !verificationNotice && (
                        <div className="flex items-center gap-2 rounded-lg border border-white/[0.14] bg-[#242424] px-3.5 py-2.5 text-xs text-white">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E33232]" />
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
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#E33232] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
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
                          className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#242424] text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E33232] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {verificationSent ? 'VERIFICATION LINK RESENT' : 'RESEND VERIFICATION EMAIL'}
                        </button>

                        {getSafeRedirectPath(currentSearch) === '/membership' && (
                          <button
                            type="button"
                            onClick={() => navigate('/membership')}
                            className="h-11 w-full rounded-lg border border-white/[0.1] bg-[#1C1C1C] text-xs font-semibold uppercase tracking-wider text-[#D4D4D4] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                          >
                            Browse Membership Plans While Waiting
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => void signInWithGoogle()}
                          className="h-11 w-full rounded-lg border border-white/[0.1] bg-[#1C1C1C] text-xs font-semibold uppercase tracking-wider text-[#B8B8B8] hover:border-[#E33232] hover:text-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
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
                  ) : otpPendingPhone ? (
                    /* Shared Phone OTP Verification Step */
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
                  ) : forgotMode ? (
                    /* FORGOT PASSWORD VIEW */
                    <div>
                      <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-[#FFFFFF]">
                        RESET PASSWORD.
                      </h2>
                      <p className="mt-1.5 text-sm text-[#A3A3A3]">
                        Enter your registered email address to receive a password reset link.
                      </p>

                      <form onSubmit={handleResetSubmit} className="mt-6 space-y-4">
                        <div>
                          <label htmlFor="reset-email" className={labelClass}>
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
                              className={inputBaseClass}
                            />
                          </div>
                        </div>

                        {displayError && (
                          <p
                            role="alert"
                            className="rounded-lg border border-[#E33232]/40 bg-[#E33232]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                          >
                            {displayError}
                          </p>
                        )}

                        {resetSent && (
                          <div className="flex items-center gap-2 rounded-lg border border-white/[0.14] bg-[#242424] px-3.5 py-2.5 text-xs text-[#FFFFFF]">
                            <CheckCircle2 className="h-4 w-4 text-[#E33232] shrink-0" />
                            <span>Reset email sent. Check your inbox.</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={authBusy}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#E33232] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <span>{authBusy ? 'SENDING...' : 'SEND RESET LINK'}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>

                      <div className="mt-5 border-t border-white/[0.08] pt-4 text-center text-xs text-[#8E8E8E]">
                        <button
                          type="button"
                          onClick={() => {
                            clearAuthError();
                            setLocalError(null);
                            setForgotMode(false);
                          }}
                          className="font-medium text-[#D4D4D4] hover:text-[#E33232] underline underline-offset-4 decoration-white/20 hover:decoration-[#E33232] transition-colors cursor-pointer"
                        >
                          Back to Sign In.
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div
                  style={{ transform: `translate3d(-${activeSlideIndex * (100 / 3)}%, 0, 0)` }}
                  className="flex w-[300%] items-start md:items-center transition-transform duration-[680ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none will-change-transform"
                >
                  {/* Slide 0: Sign In */}
                  <div
                    aria-hidden={tab !== 'signin'}
                    inert={tab !== 'signin'}
                    className={`w-1/3 shrink-0 px-0.5 ${tab === 'signin' ? '' : 'max-md:max-h-0 max-md:overflow-hidden'}`}
                  >
                    <div>
                      <h2 className="font-display text-2xl lg:text-[26px] font-bold uppercase tracking-wide text-[#FFFFFF] leading-tight">
                        WELCOME <span className="text-[#E33232]">BACK.</span>
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#A3A3A3]">
                        Sign in to manage your membership and continue your fitness journey.
                      </p>

                      {/* Role Selector for Sign In */}
                      <div className="mt-3">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5">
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
                            className={`flex items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                              signInRole === 'member'
                                ? 'border-[#E33232] bg-[#E33232]/12 text-[#FFFFFF]'
                                : 'border-white/[0.1] bg-[#242424]/70 text-[#A3A3A3] hover:text-[#FFFFFF]'
                            }`}
                          >
                            <User className="h-3.5 w-3.5 text-[#E33232]" />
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
                            className={`flex items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                              signInRole === 'staff_admin'
                                ? 'border-[#E33232] bg-[#E33232]/12 text-[#FFFFFF]'
                                : 'border-white/[0.1] bg-[#242424]/70 text-[#A3A3A3] hover:text-[#FFFFFF]'
                            }`}
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-[#E33232]" />
                            <span>Staff / Admin</span>
                          </button>
                        </div>

                        {signInRole !== 'member' && (
                          <p className="mt-2 rounded-lg border border-white/[0.08] bg-[#111111] px-3 py-1.5 text-[11px] leading-relaxed text-[#A3A3A3]">
                            Staff (coaching &amp; front-desk) and Administrator portals require
                            verified management authorization or an admin-issued staff invitation.
                          </p>
                        )}
                      </div>

                      <form onSubmit={handleEmailSignIn} className="mt-4 space-y-3.5">
                        {signInRole === 'member' && (
                          <>
                            <div>
                              <div className="mb-1 flex items-center justify-between gap-2">
                                <label htmlFor="signin-member-id" className={labelClass}>
                                  MEMBER ID (IF ASSIGNED)
                                </label>
                                <button
                                  type="button"
                                  onClick={() => openActivateWithPrefill(loginMemberId, loginPhone)}
                                  className="text-[11px] font-medium text-[#E33232] hover:text-white transition-colors cursor-pointer"
                                >
                                  No password yet? Activate
                                </button>
                              </div>
                              <div className="relative">
                                <IdCard className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                                <input
                                  id="signin-member-id"
                                  type="text"
                                  autoComplete="off"
                                  maxLength={64}
                                  value={loginMemberId}
                                  onChange={(e) => setLoginMemberId(e.target.value.toUpperCase())}
                                  placeholder="e.g. GR-2026-A7K9P2"
                                  className={`${inputBaseClass} font-mono uppercase tracking-wider`}
                                />
                              </div>
                            </div>
                            <div>
                              <label htmlFor="signin-phone" className={labelClass}>
                                MOBILE NUMBER
                              </label>
                              <div className="relative">
                                <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                                <input
                                  id="signin-phone"
                                  type="tel"
                                  autoComplete="tel"
                                  maxLength={24}
                                  value={loginPhone}
                                  onChange={(e) => setLoginPhone(e.target.value)}
                                  placeholder="+91 97272 52239"
                                  className={`${inputBaseClass} tabular-nums`}
                                />
                              </div>
                            </div>
                          </>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label htmlFor="signin-username" className={labelClass}>
                              USERNAME (OPTIONAL)
                            </label>
                            <div className="relative">
                              <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="signin-username"
                                type="text"
                                autoComplete="username"
                                maxLength={40}
                                value={loginUsername}
                                onChange={(e) => setLoginUsername(e.target.value)}
                                placeholder="e.g. aarav_patel"
                                className={inputBaseClass}
                              />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="signin-email" className={labelClass}>
                              EMAIL ADDRESS
                            </label>
                            <div className="relative">
                              <AtSign className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="signin-email"
                                type="email"
                                autoComplete="email"
                                value={loginEmail}
                                onChange={(e) => setLoginEmail(e.target.value)}
                                placeholder="name@example.com"
                                className={inputBaseClass}
                              />
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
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
                              className="text-[11px] font-medium text-[#E33232] hover:text-[#FFFFFF] transition-colors cursor-pointer"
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
                              className={`${inputBaseClass} pr-10`}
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
                            className="h-4 w-4 rounded border-[#333333] accent-[#E33232] cursor-pointer"
                          />
                          <span className="text-xs text-[#D4D4D4]">Remember Me</span>
                        </label>

                        {lockoutSecondsRemaining > 0 && (
                          <div
                            role="alert"
                            className="rounded-lg border border-[#E33232]/40 bg-[#E33232]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5] tabular-nums"
                          >
                            Too many attempts. Wait {lockoutSecondsRemaining}s before retrying.
                          </div>
                        )}

                        {displayError && lockoutSecondsRemaining === 0 && (
                          <div
                            role="alert"
                            className="rounded-lg border border-[#E33232]/40 bg-[#E33232]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5] space-y-2"
                          >
                            <p>{displayError}</p>
                            {showProviderFallback && (
                              <button
                                type="button"
                                disabled={authBusy}
                                onClick={() => void signInWithGoogle()}
                                className="inline-flex items-center gap-1.5 font-semibold text-[#FFFFFF] underline underline-offset-4 hover:text-[#E33232] cursor-pointer"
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
                          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E33232] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] active:bg-[#B91C1C] transition-colors cursor-pointer disabled:opacity-50 shadow-[0_10px_28px_-12px_rgba(227,50,50,0.65)]"
                        >
                          <span>{authBusy ? 'SIGNING IN...' : 'SIGN IN'}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>

                      {/* Google Sign-In Option */}
                      <div className="my-2.5 flex items-center gap-3 text-[10px] uppercase tracking-[0.16em] text-[#666666]">
                        <span className="h-px flex-1 bg-white/[0.08]" />
                        <span>OR</span>
                        <span className="h-px flex-1 bg-white/[0.08]" />
                      </div>

                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void signInWithGoogle()}
                        className="flex h-10.5 w-full items-center justify-center gap-2.5 rounded-lg border border-white/[0.12] bg-[#242424] text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E33232] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <span>Continue with Google</span>
                      </button>

                      {/* Instant Demo Sign-In Box */}
                      {showDemoPortalSwitcher && (
                        <div className="mt-2.5 rounded-lg border border-white/[0.08] bg-[#111111] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#E33232]">
                            Demo
                          </span>
                          <div className="flex items-center gap-1.5 flex-1 justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                const redirectTarget = getSafeRedirectPath(currentSearch);
                                setDemoRole('member', 'receptionist');
                                navigate(
                                  selectedPlan ||
                                    redirectTarget === '/checkout' ||
                                    redirectTarget === '/membership'
                                    ? '/membership'
                                    : redirectTarget || '/member'
                                );
                              }}
                              className="rounded-md border border-white/[0.1] bg-[#1C1C1C] hover:border-[#E33232] px-2.5 py-1 text-center text-[10px] font-semibold text-white transition-colors cursor-pointer"
                            >
                              Member
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDemoRole('staff', 'receptionist');
                                navigate('/staff');
                              }}
                              className="rounded-md border border-white/[0.1] bg-[#1C1C1C] hover:border-[#E33232] px-2.5 py-1 text-center text-[10px] font-semibold text-white transition-colors cursor-pointer"
                            >
                              Reception
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDemoRole('admin', 'owner');
                                navigate('/staff');
                              }}
                              className="rounded-md border border-white/[0.1] bg-[#1C1C1C] hover:border-[#E33232] px-2.5 py-1 text-center text-[10px] font-semibold text-white transition-colors cursor-pointer"
                            >
                              Owner
                            </button>
                          </div>
                        </div>
                      )}

                      {renderContextualLinks('signin')}
                    </div>
                  </div>

                  {/* Slide 1: Create Account */}
                  <div
                    aria-hidden={tab !== 'signup'}
                    inert={tab !== 'signup'}
                    className={`w-1/3 shrink-0 px-0.5 ${tab === 'signup' ? '' : 'max-md:max-h-0 max-md:overflow-hidden'}`}
                  >
                    <div>
                      <h2 className="font-display text-2xl lg:text-[26px] font-bold uppercase tracking-wide text-[#FFFFFF] leading-tight">
                        YOUR FITNESS JOURNEY{' '}
                        <span className="text-[#E33232]">STARTS HERE.</span>
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#A3A3A3]">
                        Create your Gym Revolution account and take the first step towards becoming
                        stronger.
                      </p>
                      <p className="mt-1 text-[10px] text-[#7A7A7A]">
                        Creates a Member account. Staff members sign in after receiving an
                        administrator invitation.
                      </p>

                      {/* Method Toggle: Email & Password vs Mobile OTP */}
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            clearAuthError();
                            setLocalError(null);
                            setRegisterMethod('email');
                          }}
                          className={`flex items-center justify-center gap-2 rounded-lg border py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            registerMethod === 'email'
                              ? 'border-[#E33232] bg-[#E33232]/12 text-[#FFFFFF]'
                              : 'border-white/[0.1] bg-[#242424]/70 text-[#A3A3A3] hover:text-[#FFFFFF]'
                          }`}
                        >
                          <AtSign className="h-3.5 w-3.5 text-[#E33232]" />
                          <span>Email &amp; Password</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            clearAuthError();
                            setLocalError(null);
                            setRegisterMethod('otp');
                          }}
                          className={`flex items-center justify-center gap-2 rounded-lg border py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            registerMethod === 'otp'
                              ? 'border-[#E33232] bg-[#E33232]/12 text-[#FFFFFF]'
                              : 'border-white/[0.1] bg-[#242424]/70 text-[#A3A3A3] hover:text-[#FFFFFF]'
                          }`}
                        >
                          <Smartphone className="h-3.5 w-3.5 text-[#E33232]" />
                          <span>Mobile OTP</span>
                        </button>
                      </div>

                      <form onSubmit={handleCreateAccount} className="mt-4 space-y-3.5">
                        <div>
                          <label htmlFor="signup-name" className={labelClass}>
                            FULL NAME
                          </label>
                          <div className="relative">
                            <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                            <input
                              id="signup-name"
                              type="text"
                              autoComplete="name"
                              maxLength={80}
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Enter your full name"
                              className={inputBaseClass}
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="signup-member-id" className={labelClass}>
                            EXISTING MEMBER ID (OPTIONAL)
                          </label>
                          <div className="relative">
                            <IdCard className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                            <input
                              id="signup-member-id"
                              type="text"
                              autoComplete="off"
                              maxLength={64}
                              value={signupMemberId}
                              onChange={(e) => setSignupMemberId(e.target.value.toUpperCase())}
                              placeholder="Enter to activate your existing membership"
                              className={`${inputBaseClass} font-mono uppercase tracking-wider`}
                            />
                          </div>
                          <p className="mt-1 text-[10px] leading-relaxed text-[#7A7A7A]">
                            Existing members are routed to activation instead of creating a duplicate account.
                          </p>
                        </div>

                        {registerMethod === 'email' ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label htmlFor="signup-username" className={labelClass}>
                                USERNAME (OPTIONAL)
                              </label>
                              <div className="relative">
                                <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                                <input
                                  id="signup-username"
                                  type="text"
                                  autoComplete="username"
                                  maxLength={40}
                                  value={signupUsername}
                                  onChange={(e) => setSignupUsername(e.target.value)}
                                  placeholder="e.g. aarav_patel"
                                  className={inputBaseClass}
                                />
                              </div>
                            </div>

                            <div>
                              <label htmlFor="signup-phone" className={labelClass}>
                                MOBILE NUMBER (OPTIONAL)
                              </label>
                              <div className="relative">
                                <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                                <input
                                  id="signup-phone"
                                  type="tel"
                                  autoComplete="tel"
                                  maxLength={24}
                                  value={signupPhone}
                                  onChange={(e) => setSignupPhone(e.target.value)}
                                  placeholder="+91 97272 52239"
                                  className={`${inputBaseClass} tabular-nums`}
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <label htmlFor="signup-phone" className={labelClass}>
                              MOBILE NUMBER
                            </label>
                            <div className="relative">
                              <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="signup-phone"
                                type="tel"
                                autoComplete="tel"
                                maxLength={24}
                                value={signupPhone}
                                onChange={(e) => setSignupPhone(e.target.value)}
                                placeholder="+91 97272 52239"
                                className={`${inputBaseClass} tabular-nums`}
                              />
                            </div>
                          </div>
                        )}

                        {registerMethod === 'email' ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label htmlFor="signup-email" className={labelClass}>
                                EMAIL ADDRESS
                              </label>
                              <div className="relative">
                                <AtSign className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                                <input
                                  id="signup-email"
                                  type="email"
                                  autoComplete="email"
                                  maxLength={160}
                                  value={signupEmail}
                                  onChange={(e) => setSignupEmail(e.target.value)}
                                  placeholder="name@example.com"
                                  className={inputBaseClass}
                                />
                              </div>
                            </div>

                            <div>
                              <label htmlFor="signup-password" className={labelClass}>
                                CREATE PASSWORD
                              </label>
                              <div className="relative">
                                <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                                <input
                                  id="signup-password"
                                  type={showSignupPassword ? 'text' : 'password'}
                                  autoComplete="new-password"
                                  value={signupPassword}
                                  onChange={(e) => setSignupPassword(e.target.value)}
                                  placeholder="Min 6 characters"
                                  className={`${inputBaseClass} pr-9`}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowSignupPassword((prev) => !prev)}
                                  aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B6B6B] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                                >
                                  {showSignupPassword ? (
                                    <EyeOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <label htmlFor="signup-email" className={labelClass}>
                              EMAIL ADDRESS (OPTIONAL)
                            </label>
                            <div className="relative">
                              <AtSign className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="signup-email"
                                type="email"
                                autoComplete="email"
                                maxLength={160}
                                value={signupEmail}
                                onChange={(e) => setSignupEmail(e.target.value)}
                                placeholder="name@example.com"
                                className={inputBaseClass}
                              />
                            </div>
                          </div>
                        )}

                        {displayError && (
                          <div
                            role="alert"
                            className="rounded-lg border border-[#E33232]/40 bg-[#E33232]/10 px-3 py-2 text-xs text-[#FCA5A5] space-y-1.5"
                          >
                            <p>{displayError}</p>
                            {showProviderFallback && (
                              <button
                                type="button"
                                disabled={authBusy}
                                onClick={() => void signInWithGoogle()}
                                className="inline-flex items-center gap-1.5 font-semibold text-[#FFFFFF] underline underline-offset-4 hover:text-[#E33232] cursor-pointer"
                              >
                                <span>Continue with Google instead</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        <p className="text-[10px] leading-snug text-[#7A7A7A]">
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
                          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E33232] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] active:bg-[#B91C1C] transition-colors cursor-pointer disabled:opacity-50 shadow-[0_10px_28px_-12px_rgba(227,50,50,0.65)]"
                        >
                          <span>{authBusy ? 'PROCESSING...' : 'CREATE ACCOUNT'}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>

                      <div className="my-2.5 flex items-center gap-3 text-[10px] uppercase tracking-[0.16em] text-[#666666]">
                        <span className="h-px flex-1 bg-white/[0.08]" />
                        <span>OR</span>
                        <span className="h-px flex-1 bg-white/[0.08]" />
                      </div>

                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void signInWithGoogle()}
                        className="flex h-10.5 w-full items-center justify-center gap-2.5 rounded-lg border border-white/[0.12] bg-[#242424] text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E33232] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <span>Continue with Google</span>
                      </button>

                      {renderContextualLinks('signup')}
                    </div>
                  </div>

                  {/* Slide 2: Claim Pass */}
                  <div
                    aria-hidden={tab !== 'claim'}
                    inert={tab !== 'claim'}
                    className={`w-1/3 shrink-0 px-0.5 ${tab === 'claim' ? '' : 'max-md:max-h-0 max-md:overflow-hidden'}`}
                  >
                    <div>
                      <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-[#FFFFFF] leading-tight">
                        YOUR MEMBERSHIP.{' '}
                        <span className="text-[#E33232]">YOUR ACCESS.</span>
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#A3A3A3]">
                        Activate your Gym Revolution membership pass and connect it to your account.
                      </p>

                      {claimSubmitted ? (
                        <div className="mt-6 rounded-xl border border-white/[0.12] bg-[#1C1C1C] p-6 text-center space-y-4">
                          <CheckCircle2 className="mx-auto h-11 w-11 text-[#E33232]" />
                          <h3 className="font-display text-xl font-bold uppercase text-white">
                            Claim Request Submitted
                          </h3>
                          <p className="text-xs leading-relaxed text-[#D4D4D4]">
                            Your claim for member ID{' '}
                            <span className="font-mono font-bold text-white">{claimMemberId}</span>{' '}
                            has been routed to the GYM REVOLUTION staff verification desk. Our team
                            will verify your physical records and activate your online member
                            dashboard shortly.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setClaimSubmitted(false);
                              switchTab('signin');
                            }}
                            className="mt-2 inline-flex h-11 items-center justify-center rounded-lg bg-[#E33232] px-6 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] transition-colors cursor-pointer"
                          >
                            Return to Sign In
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleClaimSubmit} className="mt-6 space-y-4">
                          <div>
                            <label htmlFor="claim-name" className={labelClass}>
                              FULL NAME
                            </label>
                            <div className="relative">
                              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="claim-name"
                                type="text"
                                required
                                value={claimName}
                                onChange={(e) => setClaimName(e.target.value)}
                                placeholder="Enter your full name"
                                className={inputBaseClass}
                              />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="claim-member-id" className={labelClass}>
                              EXISTING GYM MEMBER ID / PASS
                            </label>
                            <div className="relative">
                              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="claim-member-id"
                                type="text"
                                required
                                value={claimMemberId}
                                onChange={(e) => setClaimMemberId(e.target.value)}
                                placeholder="Member ID or barcode"
                                className={`${inputBaseClass} font-mono`}
                              />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="claim-phone" className={labelClass}>
                              MOBILE NUMBER (REGISTERED OFFLINE)
                            </label>
                            <div className="relative">
                              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="claim-phone"
                                type="tel"
                                required
                                value={claimPhone}
                                onChange={(e) => setClaimPhone(e.target.value)}
                                placeholder="+91 98250 44333"
                                className={`${inputBaseClass} tabular-nums`}
                              />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="claim-email" className={labelClass}>
                              EMAIL ADDRESS (OPTIONAL)
                            </label>
                            <div className="relative">
                              <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
                              <input
                                id="claim-email"
                                type="email"
                                value={claimEmail}
                                onChange={(e) => setClaimEmail(e.target.value)}
                                placeholder="name@example.com"
                                className={inputBaseClass}
                              />
                            </div>
                          </div>

                          {displayError && (
                            <p
                              role="alert"
                              className="rounded-lg border border-[#E33232]/40 bg-[#E33232]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                            >
                              {displayError}
                            </p>
                          )}

                          <button
                            type="submit"
                            disabled={claimSubmitting}
                            className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#E33232] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] active:bg-[#B91C1C] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <span>
                              {claimSubmitting ? 'SUBMITTING...' : 'VERIFY MY MEMBERSHIP'}
                            </span>
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </form>
                      )}

                      {renderContextualLinks('claim')}
                    </div>
                  </div>
                </div>
              )}
            </div>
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
            className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#181818] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-[#242424] text-[#A3A3A3] hover:text-[#FFFFFF] cursor-pointer"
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
                    Gym Staff and Administrator access is issued strictly by authorized management
                    invitation.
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
