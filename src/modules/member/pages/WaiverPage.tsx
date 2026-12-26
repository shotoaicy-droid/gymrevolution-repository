import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, FileText, Mail } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { SelectedPlanBanner } from '../../../components/auth/SelectedPlanBanner';
import { useAuth } from '../../../context/AuthContext';
import { useRouter } from '../../../context/RouterContext';
import { DEFAULT_GYM_LEGAL_CONTENT } from '../../../data/legalDocuments';
import { db } from '../../../lib/firebase';
import {
  appendRedirectParam,
  getSafeRedirectPath,
  isAttendanceQrRedirect,
} from '../../../lib/safeRedirect';
import { GymLegalContent } from '../../../types/platform';

type DocTab = 'rules' | 'waiver' | 'health';

export const WaiverPage: React.FC = () => {
  const { navigate, selectedPlan, currentSearch } = useRouter();
  const redirectTarget = getSafeRedirectPath(currentSearch);
  const {
    user,
    profile,
    waiverAgreement,
    isVerifiedUser,
    loading,
    authBusy,
    resendEmailVerification,
    refreshVerificationStatus,
    acceptWaiverAgreement,
  } = useAuth();

  const [legalDocs, setLegalDocs] = useState<GymLegalContent>(DEFAULT_GYM_LEGAL_CONTENT);
  const [activeDoc, setActiveDoc] = useState<DocTab>('rules');
  const [memberName, setMemberName] = useState('');
  const [acceptedAll, setAcceptedAll] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      navigate(appendRedirectParam('/signin', appendRedirectParam('/onboarding/waiver', redirectTarget)));
    }
  }, [loading, user, redirectTarget, navigate]);

  useEffect(() => {
    if (profile?.displayName) {
      setMemberName((prev) => prev || profile.displayName);
    }
  }, [profile?.displayName]);

  useEffect(() => {
    let active = true;
    getDoc(doc(db, 'gymSettings', 'legal'))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const d = snap.data();
        setLegalDocs({
          documentVersion: String(d.documentVersion || DEFAULT_GYM_LEGAL_CONTENT.documentVersion),
          gymRulesText: String(d.gymRulesText || DEFAULT_GYM_LEGAL_CONTENT.gymRulesText),
          liabilityWaiverText: String(
            d.liabilityWaiverText || DEFAULT_GYM_LEGAL_CONTENT.liabilityWaiverText
          ),
          healthDeclarationText: String(
            d.healthDeclarationText || DEFAULT_GYM_LEGAL_CONTENT.healthDeclarationText
          ),
        });
      })
      .catch(() => {
        // Fallback to DEFAULT_GYM_LEGAL_CONTENT if owner has not saved custom docs yet
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading || !user || !profile) {
    return (
      <section className="min-h-[70vh] bg-[#090909] flex items-center justify-center px-4">
        <div className="h-8 w-8 rounded-full border-2 border-[#303030] border-t-[#E11D2E] animate-spin" />
      </section>
    );
  }

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isVerifiedUser) {
      setErrorMsg('Please verify your account email or mobile number before accepting the waiver.');
      return;
    }
    if (!memberName.trim()) {
      setErrorMsg('Please enter your full name as digital confirmation.');
      return;
    }
    if (!acceptedAll) {
      setErrorMsg(
        'Please read the documents and check the acceptance box before continuing.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await acceptWaiverAgreement({
        memberName: memberName.trim(),
        documentVersion: legalDocs.documentVersion,
      });
      if (isAttendanceQrRedirect(redirectTarget)) {
        navigate(redirectTarget!);
      } else if (selectedPlan) {
        navigate('/checkout');
      } else {
        navigate('/membership');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not record agreement acceptance. Try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const docText =
    activeDoc === 'rules'
      ? legalDocs.gymRulesText
      : activeDoc === 'waiver'
      ? legalDocs.liabilityWaiverText
      : legalDocs.healthDeclarationText;

  return (
    <section className="min-h-screen bg-[#090909] py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242424] pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#EF3340]">
              Step 3 of 4 &middot; Required Agreements
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-bold uppercase tracking-wide text-[#FFFFFF]">
              DIGITAL WAIVER &amp; GYM RULES
            </h1>
            <p className="mt-1 text-xs text-[#A1A1A1]">
              Review the club rules, liability waiver, and health declaration prior to membership
              activation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(appendRedirectParam('/onboarding/profile', redirectTarget))}
            className="inline-flex items-center gap-2 rounded-lg border border-[#303030] bg-[#141414] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#B8B8B8] hover:text-[#FFFFFF] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Profile</span>
          </button>
        </div>

        <SelectedPlanBanner />

        {!isVerifiedUser && !waiverAgreement && (
          <div className="rounded-xl border border-[#451417] bg-[#19090A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Mail className="h-4 w-4 text-[#EF3340] shrink-0 mt-0.5" />
              <div className="text-xs text-[#FCA5A5]">
                <p className="font-semibold text-[#FFFFFF]">Email Verification Required</p>
                <p className="mt-0.5">
                  Verify the link sent to <span className="text-[#FFFFFF]">{user.email}</span> before
                  accepting the digital waiver.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setErrorMsg(null);
                  const verified = await refreshVerificationStatus();
                  if (!verified) {
                    setErrorMsg('Email is not verified yet. Please click the verification link in your inbox and try again.');
                  }
                }}
                className="rounded-lg bg-[#E11D2E] hover:bg-[#DC2626] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
              >
                {authBusy ? 'Checking...' : "I've Verified"}
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setErrorMsg(null);
                  const ok = await resendEmailVerification();
                  if (ok) setVerificationSent(true);
                }}
                className="rounded-lg border border-[#EF3340] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#E11D2E] transition-colors cursor-pointer disabled:opacity-50"
              >
                {verificationSent ? 'Link Sent' : 'Resend Email'}
              </button>
            </div>
          </div>
        )}

        {waiverAgreement ? (
          <div className="rounded-2xl border border-[#262626] bg-[#121212] p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-[#EF3340] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                  Agreement Already Accepted
                </h2>
                <p className="mt-1 text-xs text-[#A1A1A1]">
                  Signed digitally by <span className="text-[#FFFFFF]">{waiverAgreement.memberName}</span>{' '}
                  (Version {waiverAgreement.documentVersion}).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {isAttendanceQrRedirect(redirectTarget) ? (
                <button
                  type="button"
                  onClick={() => navigate(redirectTarget!)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#E11D2E] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#DC2626] cursor-pointer"
                >
                  <span>Continue to Attendance Check</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : selectedPlan ? (
                <button
                  type="button"
                  onClick={() => navigate('/checkout')}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#E11D2E] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#DC2626] cursor-pointer"
                >
                  <span>Continue to Checkout</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/membership')}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#E11D2E] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#DC2626] cursor-pointer"
                >
                  <span>Explore Membership Plans</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/member')}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#303030] bg-[#171717] px-5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#EF3340] cursor-pointer"
              >
                <span>Go to Member Dashboard</span>
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-[#242424] bg-[#121212] p-6 sm:p-7 space-y-5"
          >
            {/* Document Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-[#1F1F1F] pb-4">
              {(
                [
                  { id: 'rules', label: '1. Gym Rules & Regulations' },
                  { id: 'waiver', label: '2. Liability Waiver' },
                  { id: 'health', label: '3. Health & Safety Declaration' },
                ] as { id: DocTab; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveDoc(item.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    activeDoc === item.id
                      ? 'bg-[#E11D2E] text-[#FFFFFF]'
                      : 'border border-[#2A2A2A] bg-[#181818] text-[#B8B8B8] hover:text-[#FFFFFF]'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            {/* Full Scrollable Document Reader */}
            <div className="max-h-72 overflow-y-auto rounded-xl border border-[#262626] bg-[#0B0B0B] p-5 text-xs leading-relaxed text-[#D4D4D4] whitespace-pre-line">
              {docText}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label
                  htmlFor="waiver-name"
                  className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                >
                  MEMBER FULL NAME (DIGITAL SIGNATURE)
                </label>
                <input
                  id="waiver-name"
                  type="text"
                  required
                  maxLength={80}
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#2A2A2A] bg-[#181818] px-3.5 text-sm text-[#FFFFFF] focus:border-[#E11D2E] focus:outline-none"
                />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5">
                  ACCEPTANCE DATE &amp; VERSION
                </p>
                <div className="h-11 flex items-center justify-between rounded-lg border border-[#262626] bg-[#161616] px-3.5 text-xs text-[#D4D4D4] tabular-nums">
                  <span>{todayFormatted}</span>
                  <span className="text-[#8E8E8E]">{legalDocs.documentVersion}</span>
                </div>
              </div>
            </div>

            <label className="flex items-start gap-3 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedAll}
                onChange={(e) => setAcceptedAll(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#333333] accent-[#E11D2E] cursor-pointer shrink-0"
              />
              <span className="text-xs leading-relaxed text-[#D4D4D4]">
                I have read and agree to the GYM REVOLUTION Gym Rules and Regulations, Liability
                Waiver, and Health and Safety Declaration.
              </span>
            </label>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]"
              >
                {errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1F1F1F]">
              <button
                type="button"
                onClick={() => navigate('/member')}
                className="text-xs font-medium text-[#8E8E8E] hover:text-[#FFFFFF] cursor-pointer"
              >
                Save without activating a plan &rarr;
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#E11D2E] px-7 font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? 'RECORDING...'
                    : selectedPlan
                    ? 'ACCEPT & PROCEED TO CHECKOUT'
                    : 'ACCEPT & CHOOSE A PLAN'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
};
