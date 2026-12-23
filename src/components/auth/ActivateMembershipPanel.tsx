import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  IdCard,
  Loader2,
  Lock,
  Phone,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { EmailAuthProvider, linkWithCredential, updateProfile } from 'firebase/auth';
import { OtpVerificationPanel } from './OtpVerificationPanel';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from '../../context/RouterContext';
import { auth } from '../../lib/firebase';
import {
  completeMemberActivation,
  lookupMemberForActivation,
  normalizePhoneE164Client,
  verifyActivationInvite,
} from '../../lib/memberActivationService';
import {
  getSafeRedirectPath,
  isAttendanceQrRedirect,
} from '../../lib/safeRedirect';

interface ActivateMembershipPanelProps {
  initialInviteToken?: string;
  initialMemberId?: string;
  initialPhone?: string;
  redirectNotice?: string | null;
  onSwitchToSignIn?: () => void;
  onSwitchToManualClaim?: () => void;
}

type ActivationStep =
  | 'invite_loading'
  | 'invite_invalid'
  | 'identify'
  | 'otp'
  | 'credentials'
  | 'success';

const ACTIVATE_RECAPTCHA_ID = 'gymrev-activate-recaptcha';

export const ActivateMembershipPanel: React.FC<ActivateMembershipPanelProps> = ({
  initialInviteToken,
  initialMemberId,
  initialPhone,
  redirectNotice,
  onSwitchToSignIn,
  onSwitchToManualClaim,
}) => {
  const { navigate, currentSearch } = useRouter();
  const {
    startPhoneOtp,
    verifyPhoneOtp,
    cancelPhoneOtp,
    authBusy,
    authError,
    authErrorCode,
    otpCooldownSeconds,
    lockoutSecondsRemaining,
    clearAuthError,
  } = useAuth();

  const [inviteToken, setInviteToken] = useState(initialInviteToken?.trim() || '');
  const [step, setStep] = useState<ActivationStep>(
    initialInviteToken?.trim() ? 'invite_loading' : 'identify'
  );

  // Identified member record (non-PII before OTP)
  const [memberId, setMemberId] = useState(
    initialInviteToken?.trim() ? '' : (initialMemberId || '').trim().toUpperCase()
  );
  const [memberNameHint, setMemberNameHint] = useState('');
  const [phoneInput, setPhoneInput] = useState(
    initialInviteToken?.trim() ? '' : (initialPhone || '').trim()
  );
  const [phoneMasked, setPhoneMasked] = useState('');
  const [inviteExpiresAtIso, setInviteExpiresAtIso] = useState('');
  const [inviteStatusMessage, setInviteStatusMessage] = useState('');

  // Optional email/password credential link after OTP verification
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [showLinkPassword, setShowLinkPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [activatedResult, setActivatedResult] = useState<{
    memberId: string;
    fullName: string;
    planName: string;
    membershipStatus: string;
    expiryDateIso: string;
  } | null>(null);

  // Validate invitation token immediately when arriving via invite URL
  useEffect(() => {
    const token = (initialInviteToken || '').trim();
    if (!token) return;
    setInviteToken(token);
    setStep('invite_loading');
    setLocalError(null);
    let cancelled = false;

    void verifyActivationInvite(token).then((res) => {
      if (cancelled) return;
      if (!res.success) {
        setInviteStatusMessage(
          res.error || 'This activation link is invalid or has been revoked.'
        );
        setStep('invite_invalid');
        return;
      }
      if (!res.valid) {
        if (res.status === 'activated') {
          setInviteStatusMessage(
            'This invitation has already been used to activate your online account. Please log in instead.'
          );
        } else if (res.status === 'cancelled') {
          setInviteStatusMessage(
            'This invitation was cancelled by gym reception. Please request a new invitation.'
          );
        } else {
          setInviteStatusMessage(
            'This invitation link has expired. Please contact gym reception for a new invitation.'
          );
        }
        setMemberId(res.memberId || '');
        setStep('invite_invalid');
        return;
      }
      setMemberId(res.memberId || '');
      setMemberNameHint(res.memberName || '');
      setPhoneMasked(res.phoneMasked || '');
      setInviteExpiresAtIso(res.expiresAtIso || '');
      setStep('identify');
    });

    return () => {
      cancelled = true;
    };
  }, [initialInviteToken]);

  // Sync prefilled Member ID and phone when redirected from Sign In / Create Account
  useEffect(() => {
    if (inviteToken) return;
    if (initialMemberId && initialMemberId.trim()) {
      setMemberId(initialMemberId.trim().toUpperCase());
    }
    if (initialPhone && initialPhone.trim()) {
      setPhoneInput(initialPhone.trim());
    }
  }, [initialMemberId, initialPhone, inviteToken]);

  const redirectAfterActivation = () => {
    const redirectTarget = getSafeRedirectPath(currentSearch);
    if (isAttendanceQrRedirect(redirectTarget)) {
      navigate(
        redirectTarget!.startsWith('/attendance')
          ? redirectTarget!
          : '/attendance?source=entrance_qr'
      );
      return;
    }
    if (redirectTarget) {
      navigate(redirectTarget);
      return;
    }
    navigate('/member');
  };

  const handleLookupAndSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || authBusy) return;
    clearAuthError();
    setLocalError(null);

    const normalizedPhone = normalizePhoneE164Client(phoneInput);
    if (!normalizedPhone) {
      setLocalError('Please enter your registered 10-digit mobile number (or include country code).');
      return;
    }

    if (inviteToken) {
      // Invitation mode: still verify OTP against the exact registered mobile number
      if (phoneMasked) {
        const last4 = normalizedPhone.slice(-4);
        if (!phoneMasked.endsWith(last4)) {
          setLocalError(
            `Please enter the mobile number registered with this membership (ending in ${phoneMasked.slice(-4)}).`
          );
          return;
        }
      }
      setBusy(true);
      try {
        const sent = await startPhoneOtp(normalizedPhone, ACTIVATE_RECAPTCHA_ID, memberNameHint);
        if (sent) {
          setStep('otp');
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Self-activation mode: verify Member ID + registered Mobile Number match
    const cleanedMemberId = memberId.trim().toUpperCase();
    if (!cleanedMemberId) {
      setLocalError('Please enter your gym-generated Member ID.');
      return;
    }

    setBusy(true);
    try {
      const lookup = await lookupMemberForActivation({
        memberId: cleanedMemberId,
        phone: normalizedPhone,
      });
      if (!lookup.success) {
        setLocalError(
          lookup.error ||
            'We could not verify those details. Please check your Member ID and registered mobile number or contact gym reception.'
        );
        return;
      }
      if (lookup.alreadyLinked) {
        setLocalError(
          'This gym membership is already activated online. Please go to Sign In to access your account.'
        );
        return;
      }
      if (!lookup.eligible || !lookup.phoneE164) {
        setLocalError('This membership is not currently eligible for online self-activation.');
        return;
      }
      setMemberId(lookup.memberId || cleanedMemberId);
      setPhoneMasked(lookup.phoneMasked || '');

      const sent = await startPhoneOtp(lookup.phoneE164, ACTIVATE_RECAPTCHA_ID);
      if (sent) {
        setStep('otp');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (code: string) => {
    clearAuthError();
    setLocalError(null);
    const verified = await verifyPhoneOtp(code);
    if (verified) {
      setStep('credentials');
    }
  };

  const handleResendOtp = async () => {
    clearAuthError();
    setLocalError(null);
    const normalizedPhone = normalizePhoneE164Client(phoneInput);
    if (!normalizedPhone) return;
    await startPhoneOtp(normalizedPhone, ACTIVATE_RECAPTCHA_ID, memberNameHint);
  };

  const handleCompleteActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setLocalError(null);
    clearAuthError();

    const current = auth.currentUser;
    if (!current) {
      setLocalError('Your verification session expired. Please verify your OTP again.');
      setStep('identify');
      return;
    }

    // Optional: let member attach email/password login credentials alongside verified Phone Auth
    const wantsEmailPassword = linkEmail.trim().length > 0 || linkPassword.length > 0;
    if (wantsEmailPassword) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(linkEmail.trim())) {
        setLocalError('Please enter a valid email address for password login, or leave both fields blank to continue with your verified mobile number.');
        return;
      }
      if (linkPassword.length < 6) {
        setLocalError('Password must be at least 6 characters long.');
        return;
      }
    }

    setBusy(true);
    try {
      if (wantsEmailPassword) {
        try {
          const cred = EmailAuthProvider.credential(linkEmail.trim(), linkPassword);
          await linkWithCredential(current, cred);
          if (memberNameHint && !current.displayName) {
            await updateProfile(current, { displayName: memberNameHint }).catch(() => {});
          }
          await current.getIdToken(true);
        } catch (linkErr: any) {
          const code = linkErr?.code || '';
          if (code === 'auth/email-already-in-use') {
            setLocalError(
              'That email address is already used by another account. Leave email/password blank to activate with your verified mobile number, or contact gym reception.'
            );
            return;
          }
          if (code === 'auth/provider-already-linked') {
            // Already linked — proceed safely
          } else {
            setLocalError(
              linkErr?.message || 'Could not save email/password credentials. Please try again.'
            );
            return;
          }
        }
      }

      const res = await completeMemberActivation({
        memberId: inviteToken ? undefined : memberId.trim().toUpperCase(),
        inviteToken: inviteToken || undefined,
        fullNameFallback: memberNameHint || undefined,
      });

      if (!res.success) {
        setLocalError(
          res.error || 'Could not link your existing gym membership record. Please contact gym reception.'
        );
        return;
      }

      setActivatedResult({
        memberId: res.memberId || memberId,
        fullName: res.fullName || memberNameHint || 'Member',
        planName: res.planName || 'Gym Membership',
        membershipStatus: res.membershipStatus || 'active',
        expiryDateIso: res.expiryDateIso || '',
      });
      setStep('success');
    } finally {
      setBusy(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="mt-6 space-y-4">
      {/* Hidden invisible reCAPTCHA container for Firebase Phone Auth */}
      <div id={ACTIVATE_RECAPTCHA_ID} />

      {step === 'invite_loading' && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#262626] bg-[#121214] p-8 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#EF3340]" />
          <p className="text-xs font-medium text-[#D4D4D8]">
            Validating your activation invitation...
          </p>
        </div>
      )}

      {step === 'invite_invalid' && (
        <div className="space-y-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-5 text-center">
          <AlertTriangle className="mx-auto h-9 w-9 text-amber-400" />
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Invitation Unavailable
          </h3>
          <p className="text-xs leading-relaxed text-[#E4E4E7]">{inviteStatusMessage}</p>
          {memberId && (
            <p className="text-[11px] text-[#A1A1AA]">
              Member ID: <span className="font-mono text-white">{memberId}</span>
            </p>
          )}
          <div className="flex flex-col gap-2 pt-2">
            {onSwitchToSignIn && (
              <button
                type="button"
                onClick={onSwitchToSignIn}
                className="h-11 w-full rounded-xl bg-[#E11D2E] font-display text-xs font-bold uppercase tracking-[0.12em] text-white hover:bg-[#DC2626] cursor-pointer"
              >
                Go to Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setInviteToken('');
                setLocalError(null);
                setStep('identify');
              }}
              className="h-10 w-full rounded-xl border border-white/15 bg-black/30 text-[11px] font-semibold uppercase tracking-wider text-white/80 hover:text-white cursor-pointer"
            >
              Try Self Activation with Member ID
            </button>
          </div>
        </div>
      )}

      {step === 'identify' && (
        <form onSubmit={handleLookupAndSendOtp} className="space-y-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#EF3340]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{inviteToken ? 'Staff Invitation Verified' : 'Existing Gym Member'}</span>
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide text-white">
              Activate Existing Membership
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#8E8E8E]">
              {inviteToken
                ? `Welcome${memberNameHint ? `, ${memberNameHint}` : ''}. Confirm your registered mobile number (${phoneMasked}) to receive a verification OTP and activate your account.`
                : 'Already train at Gym Revolution? Enter your gym-generated Member ID and registered mobile number to link your existing record without creating a duplicate account.'}
            </p>
          </div>

          {redirectNotice && !inviteToken && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
              {redirectNotice}
            </div>
          )}

          {inviteToken && inviteExpiresAtIso && (
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
              Single-use invitation valid until{' '}
              <span className="font-semibold">
                {new Date(inviteExpiresAtIso).toLocaleString()}
              </span>
              . OTP verification is still required.
            </div>
          )}

          <div>
            <label
              htmlFor="activate-member-id"
              className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]"
            >
              Gym Member ID
            </label>
            <div className="relative">
              <IdCard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
              <input
                id="activate-member-id"
                type="text"
                readOnly={Boolean(inviteToken)}
                maxLength={64}
                value={memberId}
                onChange={(e) => setMemberId(e.target.value.toUpperCase())}
                placeholder="e.g. GR-2026-A7K9P2"
                className={`h-11 w-full rounded-lg border border-[#262626] pl-10 pr-3.5 font-mono text-sm uppercase text-white placeholder:font-sans placeholder:normal-case placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none ${
                  inviteToken ? 'bg-[#111111] text-white/80 cursor-not-allowed' : 'bg-[#161616]'
                }`}
              />
            </div>
            <p className="mt-1 text-[10px] text-[#7A7A7A]">
              Member IDs are generated by Gym Revolution and cannot be changed during activation.
            </p>
          </div>

          <div>
            <label
              htmlFor="activate-phone"
              className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]"
            >
              Registered Mobile Number
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
              <input
                id="activate-phone"
                type="tel"
                autoComplete="tel"
                maxLength={24}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder={phoneMasked ? `Registered number (${phoneMasked})` : '+91 98765 43210'}
                className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 text-sm text-white placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none tabular-nums"
              />
            </div>
            <p className="mt-1 text-[10px] text-[#7A7A7A]">
              OTP will only be sent to the mobile number already stored on your gym record.
            </p>
          </div>

          {displayError && (
            <div
              role="alert"
              className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]"
            >
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || authBusy || otpCooldownSeconds > 0}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#DC2626] disabled:opacity-50 cursor-pointer"
          >
            {busy || authBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <Smartphone className="h-4 w-4" />
                <span>
                  {otpCooldownSeconds > 0
                    ? `Resend in ${otpCooldownSeconds}s`
                    : 'Verify & Send OTP'}
                </span>
              </>
            )}
          </button>

          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#A1A1AA]">
            Can&apos;t access your registered mobile number? Please visit or call gym reception (
            <a href="tel:+919727252239" className="text-[#EF3340] hover:underline">
              +91 97272 52239
            </a>
            ) for identity verification and an authorized number update.
            {onSwitchToManualClaim && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={onSwitchToManualClaim}
                  className="font-semibold text-white underline hover:text-[#EF3340] cursor-pointer"
                >
                  Submit manual claim request
                </button>
              </>
            )}
          </div>
        </form>
      )}

      {step === 'otp' && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              cancelPhoneOtp();
              setStep('identify');
            }}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <OtpVerificationPanel
            phoneNumber={phoneMasked || normalizePhoneE164Client(phoneInput)}
            busy={authBusy || busy}
            error={displayError}
            errorCode={authErrorCode}
            cooldownSeconds={otpCooldownSeconds}
            lockoutSeconds={lockoutSecondsRemaining}
            onVerify={handleVerifyOtp}
            onResend={handleResendOtp}
            onEditNumber={() => {
              cancelPhoneOtp();
              setStep('identify');
            }}
          />
        </div>
      )}

      {step === 'credentials' && (
        <form onSubmit={handleCompleteActivation} className="space-y-4">
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
            <div>
              <p className="font-semibold text-emerald-100">Mobile number verified</p>
              <p className="text-[11px] text-emerald-200/80">
                Member ID <span className="font-mono font-bold text-white">{memberId}</span> is
                ready to link to your login account.
              </p>
            </div>
          </div>

          <div>
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Finish Account Setup
            </h3>
            <p className="mt-1 text-xs text-[#8E8E8E]">
              Optionally add an email &amp; password so you can also sign in with email later, or
              leave blank to use your verified mobile number.
            </p>
          </div>

          <div>
            <label
              htmlFor="activate-email"
              className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]"
            >
              Email Address (Optional)
            </label>
            <div className="relative">
              <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
              <input
                id="activate-email"
                type="email"
                autoComplete="email"
                value={linkEmail}
                onChange={(e) => setLinkEmail(e.target.value)}
                placeholder="name@example.com"
                className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-3.5 text-sm text-white placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="activate-password"
              className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]"
            >
              Create Password (Optional)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B6B]" />
              <input
                id="activate-password"
                type={showLinkPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="h-11 w-full rounded-lg border border-[#262626] bg-[#161616] pl-10 pr-10 text-sm text-white placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowLinkPassword((p) => !p)}
                aria-label={showLinkPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6B6B] hover:text-white cursor-pointer"
              >
                {showLinkPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {displayError && (
            <div
              role="alert"
              className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]"
            >
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#DC2626] disabled:opacity-50 cursor-pointer"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Activating Account...</span>
              </>
            ) : (
              <>
                <span>Activate &amp; Link My Membership</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      )}

      {step === 'success' && activatedResult && (
        <div className="space-y-4 rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-6 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
          <h3 className="font-display text-xl font-bold uppercase text-white">
            Account Activated
          </h3>
          <p className="text-xs leading-relaxed text-[#D4D4D8]">
            Welcome, <span className="font-semibold text-white">{activatedResult.fullName}</span>.
            Your online account is now connected to Member ID{' '}
            <span className="font-mono font-bold text-white">{activatedResult.memberId}</span>.
          </p>
          <div className="rounded-lg border border-white/10 bg-black/30 p-3 text-left text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[#A1A1AA]">Plan</span>
              <span className="font-semibold text-white">{activatedResult.planName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A1A1AA]">Membership Status</span>
              <span className="font-semibold uppercase text-emerald-300">
                {activatedResult.membershipStatus.replace('_', ' ')}
              </span>
            </div>
            {activatedResult.expiryDateIso && (
              <div className="flex justify-between">
                <span className="text-[#A1A1AA]">Valid Until</span>
                <span className="font-semibold text-white tabular-nums">
                  {activatedResult.expiryDateIso}
                </span>
              </div>
            )}
          </div>
          {activatedResult.membershipStatus !== 'active' &&
            activatedResult.membershipStatus !== 'expiring_soon' && (
              <p className="text-[11px] text-amber-300">
                Your online account is active so you can view your details and renew, though
                check-in attendance requires an active membership.
              </p>
            )}
          <button
            type="button"
            onClick={redirectAfterActivation}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-white hover:bg-[#DC2626] cursor-pointer"
          >
            <span>
              {isAttendanceQrRedirect(getSafeRedirectPath(currentSearch))
                ? 'Continue to Attendance'
                : 'Open Member Portal'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
