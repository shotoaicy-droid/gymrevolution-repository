import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';

interface OtpVerificationPanelProps {
  phoneNumber: string;
  cooldownSeconds: number;
  lockoutSeconds: number;
  busy: boolean;
  error: string | null;
  errorCode: string | null;
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
  onEditNumber: () => void;
  onGoogleFallback?: () => Promise<void>;
}

export const OtpVerificationPanel: React.FC<OtpVerificationPanelProps> = ({
  phoneNumber,
  cooldownSeconds,
  lockoutSeconds,
  busy,
  error,
  errorCode,
  onVerify,
  onResend,
  onEditNumber,
  onGoogleFallback,
}) => {
  const [otp, setOtp] = useState('');
  const [verifiedNotice, setVerifiedNotice] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifiedNotice(false);
    await onVerify(otp);
  };

  const showGoogleFallback =
    errorCode === 'auth/operation-not-allowed' ||
    errorCode === 'auth/configuration-not-found' ||
    errorCode === 'auth/invalid-app-credential' ||
    errorCode === 'auth/captcha-check-failed';

  return (
    <div className="space-y-5">
      <div>
        <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF3340]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>SMS One-Time Verification</span>
        </div>
        <h2 className="mt-2 font-display text-2xl font-bold uppercase tracking-wide text-[#FFFFFF]">
          VERIFY MOBILE NUMBER
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#A1A1A1]">
          Enter the 6-digit SMS code sent to{' '}
          <span className="font-semibold text-[#FFFFFF] tabular-nums">{phoneNumber}</span>.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label
              htmlFor="otp-code-input"
              className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]"
            >
              6-DIGIT VERIFICATION CODE
            </label>
            <button
              type="button"
              onClick={onEditNumber}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#EF3340] hover:text-[#FFFFFF] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Edit number</span>
            </button>
          </div>
          <input
            id="otp-code-input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="h-12 w-full rounded-lg border border-[#262626] bg-[#161616] px-4 text-center font-mono text-xl font-bold tracking-[0.45em] text-[#FFFFFF] placeholder:text-[#454545] focus:border-[#E11D2E] focus:outline-none tabular-nums"
          />
        </div>

        {lockoutSeconds > 0 && (
          <div
            role="alert"
            className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5] tabular-nums"
          >
            Too many failed verification attempts. Try again in {lockoutSeconds}s.
          </div>
        )}

        {error && lockoutSeconds === 0 && (
          <div
            role="alert"
            className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5] space-y-2"
          >
            <p>{error}</p>
            {showGoogleFallback && onGoogleFallback && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onGoogleFallback()}
                className="inline-flex items-center gap-1.5 font-semibold text-[#FFFFFF] underline underline-offset-4 hover:text-[#EF3340] cursor-pointer"
              >
                <span>Continue with Google Sign-In instead</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {verifiedNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-[#262626] bg-[#161616] px-3.5 py-2.5 text-xs text-[#FFFFFF]">
            <CheckCircle2 className="h-4 w-4 text-[#EF3340] shrink-0" />
            <span>Mobile number verified. Redirecting...</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy || otp.length !== 6 || lockoutSeconds > 0}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D2E] font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] active:bg-[#B91C1C] transition-all cursor-pointer disabled:opacity-50"
        >
          <span>{busy ? 'VERIFYING...' : 'VERIFY & CONTINUE'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <div className="flex items-center justify-between gap-3 border-t border-[#1D1D1D] pt-4 text-xs">
        <span className="text-[#8E8E8E]">Didn&apos;t receive the SMS?</span>
        <button
          type="button"
          disabled={busy || cooldownSeconds > 0 || lockoutSeconds > 0}
          onClick={() => void onResend()}
          className="inline-flex items-center gap-1.5 font-medium text-[#EF3340] hover:text-[#FFFFFF] disabled:text-[#666666] transition-colors cursor-pointer disabled:cursor-not-allowed tabular-nums"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{cooldownSeconds > 0 ? `Resend OTP in ${cooldownSeconds}s` : 'Resend OTP'}</span>
        </button>
      </div>
    </div>
  );
};
