import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Phone, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { useRouter } from '../../context/RouterContext';
import { useWebsiteContent } from '../../context/WebsiteContentContext';
import { buildPhoneHref, buildWhatsappHref } from '../../lib/businessSettingsUtils';
import { db } from '../../lib/firebase';
import { useManagedMembershipPlans } from '../../lib/managedPlansUtils';

interface ModalInterestOption {
  value: string;
  label: string;
  planId?: string;
}

export const InquiryModal: React.FC = () => {
  const { inquiryModal, closeInquiryModal } = useRouter();
  const { profile } = useAuth();
  const { businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const globalFeatures = activeContent.globalSettings.behaviour.features;
  const { effectivePlans, loading: plansLoading } = useManagedMembershipPlans({
    onlyPublicVisible: true,
  });

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedInterest, setSelectedInterest] = useState('');
  const [goalNote, setGoalNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [submittedSummary, setSubmittedSummary] = useState<{
    refId: string;
    name: string;
  } | null>(null);

  const interestOptions: ModalInterestOption[] = useMemo(() => {
    const planOptions: ModalInterestOption[] = effectivePlans.map((p) => {
      const label = `${p.tierName} (${p.priceDisplay})`;
      return { value: label, label, planId: p.id };
    });
    return [
      ...planOptions,
      { value: 'Trial Visit & Facility Tour', label: 'Trial Visit & Facility Tour' },
      { value: 'Personal Training / General Inquiry', label: 'Personal Training / General Inquiry' },
    ];
  }, [effectivePlans]);

  useEffect(() => {
    if (!inquiryModal) return;
    setErrorMsg('');
    setSubmittedSummary(null);
    submitLockRef.current = false;

    if (profile) {
      setFullName((prev) => prev || profile.displayName || '');
      setEmail((prev) => prev || profile.email || '');
      setPhone((prev) => prev || profile.phone || '');
    }

    if (inquiryModal.planId) {
      const matched = effectivePlans.find((p) => p.id === inquiryModal.planId);
      if (matched) {
        setSelectedInterest(`${matched.tierName} (${matched.priceDisplay})`);
      } else {
        setSelectedInterest(inquiryModal.subjectLabel || 'Personal Training / General Inquiry');
      }
    } else if (inquiryModal.mode === 'trial') {
      setSelectedInterest(inquiryModal.subjectLabel || 'Trial Visit & Facility Tour');
    } else if (inquiryModal.subjectLabel) {
      setSelectedInterest(inquiryModal.subjectLabel);
    } else if (effectivePlans.length > 0) {
      setSelectedInterest(`${effectivePlans[0].tierName} (${effectivePlans[0].priceDisplay})`);
    } else {
      setSelectedInterest('Personal Training / General Inquiry');
    }

    setGoalNote(
      inquiryModal.subjectLabel
        ? `Interested in: ${inquiryModal.subjectLabel}`
        : profile?.preferredGoal
        ? `Interested in: ${profile.preferredGoal}`
        : ''
    );
  }, [inquiryModal, profile, effectivePlans]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && inquiryModal) {
        closeInquiryModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inquiryModal, closeInquiryModal]);

  if (!inquiryModal) return null;

  const heading =
    inquiryModal.mode === 'trial'
      ? 'Request a Trial Visit'
      : inquiryModal.mode === 'membership'
      ? 'Membership Inquiry'
      : 'Send an Inquiry';

  const matchedOption = interestOptions.find((opt) => opt.value === selectedInterest);
  const resolvedPlanId =
    matchedOption?.planId ||
    (!matchedOption && inquiryModal.planId && selectedInterest === inquiryModal.subjectLabel
      ? inquiryModal.planId
      : undefined);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || submitLockRef.current) return;

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const trimmedNote = goalNote.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, '');

    if (trimmedName.length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (trimmedPhone.length < 7 || phoneDigits.length < 7) {
      setErrorMsg('Please enter a valid phone number.');
      return;
    }

    setErrorMsg('');
    submitLockRef.current = true;
    setSubmitting(true);
    const enquiryId = `enq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const sourceLabel =
      inquiryModal.mode === 'trial'
        ? 'Website Trial Modal'
        : inquiryModal.mode === 'membership'
        ? 'Website Pricing Modal'
        : 'Website Inquiry Modal';

    const payload: Record<string, unknown> = {
      enquiryId,
      name: trimmedName.slice(0, 80),
      phone: trimmedPhone.slice(0, 24),
      interest: (selectedInterest || inquiryModal.subjectLabel || heading).slice(0, 120),
      source: sourceLabel,
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (trimmedEmail) {
      payload.email = trimmedEmail.slice(0, 160);
    }
    if (resolvedPlanId) {
      payload.interestedPlanId = resolvedPlanId.slice(0, 64);
    }
    if (trimmedNote) {
      payload.message = trimmedNote.slice(0, 600);
    }

    try {
      await setDoc(doc(db, 'enquiries', enquiryId), payload);
      setSubmittedSummary({ refId: enquiryId, name: trimmedName });
      setFullName('');
      setEmail('');
      setPhone('');
      setGoalNote('');
    } catch {
      setErrorMsg('Unable to submit your enquiry right now. Please try again.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/85 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inquiry-modal-title"
      onClick={closeInquiryModal}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#303030] bg-[#171717] p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#303030] pb-4">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E32636]">
              {businessProfile.gymName} Front Desk
            </p>
            <h2
              id="inquiry-modal-title"
              className="text-2xl font-display font-bold uppercase text-[#FFFFFF] mt-1"
            >
              {heading}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeInquiryModal}
            aria-label="Close dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#303030] text-[#B8B8B8] hover:bg-[#090909] hover:text-[#FFFFFF] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!globalFeatures.onlineEnquiryForms ? (
          <div className="py-6 space-y-4">
            <p className="text-sm text-[#B8B8B8] leading-relaxed">
              Online enquiry submissions are temporarily paused. Call or visit{' '}
              <span className="font-semibold text-white">{businessProfile.gymName}</span> directly to discuss packages or schedule a tour.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href={buildPhoneHref(businessProfile.contactNumber)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#E32636] px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-white hover:bg-[#B91C2B] transition-colors"
              >
                <Phone className="h-4 w-4" />
                <span>Call {businessProfile.contactNumber}</span>
              </a>
              {globalFeatures.showWhatsappCta &&
                (businessProfile.whatsappNumber || businessProfile.contactNumber) && (
                  <a
                    href={buildWhatsappHref(
                      businessProfile.whatsappNumber || businessProfile.contactNumber
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#303030] bg-[#090909] px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-white hover:border-[#E32636] transition-colors"
                  >
                    <span>WhatsApp Reception</span>
                  </a>
                )}
            </div>
          </div>
        ) : submittedSummary ? (
          <div className="py-6 space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-[#E32636] bg-[#090909] p-4">
              <CheckCircle2 className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" />
              <div className="text-sm text-[#B8B8B8] space-y-1">
                <p className="font-semibold uppercase tracking-wide text-[#FFFFFF]">
                  Enquiry logged ({submittedSummary.refId})
                </p>
                <p>
                  Thank you, {submittedSummary.name}. Your enquiry has been sent to the {businessProfile.gymName} front desk team. We will contact you shortly.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeInquiryModal}
                className="px-5 py-2.5 rounded-lg bg-[#E32636] text-[#FFFFFF] text-xs font-semibold uppercase tracking-wide hover:bg-[#B91C2B] transition-colors whitespace-nowrap cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            {inquiryModal.subjectLabel && (
              <div className="rounded-lg border border-[#303030] bg-[#090909] px-3.5 py-2.5 text-xs text-[#B8B8B8]">
                Selected Topic:{' '}
                <span className="font-semibold text-[#FFFFFF]">{inquiryModal.subjectLabel}</span>
              </div>
            )}

            <div>
              <label htmlFor="modal-name" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                Full Name *
              </label>
              <input
                id="modal-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Your full name"
                className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="modal-phone" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                  Phone Number *
                </label>
                <input
                  id="modal-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="+91 00000 00000"
                  className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
                />
              </div>
              <div>
                <label htmlFor="modal-email" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                  Email Address (Optional)
                </label>
                <input
                  id="modal-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="you@example.com"
                  className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
                />
              </div>
            </div>

            {inquiryModal.mode !== 'trial' && (
              <div>
                <label htmlFor="modal-interest" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                  Interested Plan / Topic
                </label>
                {plansLoading && effectivePlans.length === 0 ? (
                  <div className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 flex items-center text-xs text-[#9E9E9E]">
                    Loading available membership plans...
                  </div>
                ) : (
                  <select
                    id="modal-interest"
                    value={selectedInterest}
                    onChange={(e) => {
                      setSelectedInterest(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] focus:outline-none focus:border-[#E32636]"
                  >
                    {interestOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {selectedInterest &&
                      !interestOptions.some((opt) => opt.value === selectedInterest) && (
                        <option value={selectedInterest}>{selectedInterest}</option>
                      )}
                  </select>
                )}
                {!plansLoading && effectivePlans.length === 0 && (
                  <p className="mt-1.5 text-[11px] text-[#9E9E9E]">
                    No membership plans are currently published online. Submit your inquiry below and our front desk will share options.
                  </p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="modal-notes" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                Training Goals / Preferred Visit Window
              </label>
              <textarea
                id="modal-notes"
                rows={3}
                value={goalNote}
                onChange={(e) => {
                  setGoalNote(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Share what you would like to focus on or your preferred time to visit."
                className="w-full rounded-lg border border-[#303030] bg-[#090909] p-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs font-semibold text-[#E32636]">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeInquiryModal}
                className="px-4 py-2.5 rounded-lg border border-[#303030] text-xs font-semibold uppercase tracking-wide text-[#B8B8B8] hover:text-[#FFFFFF] hover:border-[#FFFFFF] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-lg bg-[#E32636] text-xs font-semibold uppercase tracking-wide text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Enquiry'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
