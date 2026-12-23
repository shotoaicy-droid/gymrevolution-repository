import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarOff, CheckCircle2, Clock, ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { EditorSectionOverlay } from '../../../components/layout/EditorSectionOverlay';
import { PageHero } from '../../../components/layout/PageHero';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import { OPERATING_DAY_ROWS } from '../../../data/gymPolicies';
import { buildPhoneHref, buildWhatsappHref } from '../../../lib/businessSettingsUtils';
import { db } from '../../../lib/firebase';
import { useManagedMembershipPlans } from '../../../lib/managedPlansUtils';
import { WebsiteSectionKey } from '../../../types/website';

type FormMode = 'inquiry' | 'trial';

interface InterestOption {
  value: string;
  label: string;
  planId?: string;
}

interface ContactPageProps {
  editorMode?: boolean;
  onEditSection?: (key: WebsiteSectionKey) => void;
  onOpenContentTab?: (tab: 'about_contact') => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({
  editorMode = false,
  onEditSection,
  onOpenContentTab,
}) => {
  const { profile } = useAuth();
  const { policies, businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const globalFeatures = activeContent.globalSettings.behaviour.features;
  const { effectivePlans, loading: plansLoading } = useManagedMembershipPlans({
    onlyPublicVisible: true,
  });

  const interestOptions: InterestOption[] = useMemo(() => {
    const planOptions: InterestOption[] = effectivePlans.map((p) => {
      const label = `${p.tierName} (${p.priceDisplay})`;
      return { value: label, label, planId: p.id };
    });
    return [
      ...planOptions,
      { value: 'Trial Visit & Facility Tour', label: 'Trial Visit & Facility Tour' },
      {
        value: 'Personal Training / General Inquiry',
        label: 'Personal Training / General Inquiry',
      },
    ];
  }, [effectivePlans]);

  const defaultInquiryInterest =
    interestOptions[0]?.value || 'Personal Training / General Inquiry';

  const [formMode, setFormMode] = useState<FormMode>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('type') === 'trial' ? 'trial' : 'inquiry';
  });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [interestPlan, setInterestPlan] = useState(() =>
    formMode === 'trial' ? 'Trial Visit & Facility Tour' : defaultInquiryInterest
  );
  const [preferredWindow, setPreferredWindow] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedSummary, setSubmittedSummary] = useState<{
    refId: string;
    mode: FormMode;
    name: string;
  } | null>(null);

  const submitLockRef = useRef(false);
  const hasEditedInterestRef = useRef(false);

  useEffect(() => {
    if (profile) {
      setName((prev) => prev || profile.displayName || '');
      setEmail((prev) => prev || profile.email || '');
      setPhone((prev) => prev || profile.phone || '');
    }
  }, [profile]);

  useEffect(() => {
    if (formMode === 'inquiry' && !hasEditedInterestRef.current && interestOptions.length > 0) {
      setInterestPlan(interestOptions[0].value);
    }
  }, [formMode, interestOptions]);

  const selectedInterestOption = useMemo(
    () => interestOptions.find((opt) => opt.value === interestPlan),
    [interestOptions, interestPlan]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || submitLockRef.current) return;

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (cleanPhone.length < 7 || phoneDigits.length < 7) {
      setErrorMsg('Please provide a valid phone number.');
      return;
    }
    if (formMode === 'inquiry' && message.trim().length < 5) {
      setErrorMsg('Please enter your inquiry message.');
      return;
    }

    if (editorMode) {
      setErrorMsg('');
      setSubmittedSummary({
        refId: 'editor_preview',
        mode: formMode,
        name: cleanName,
      });
      return;
    }

    setErrorMsg('');
    submitLockRef.current = true;
    setSubmitting(true);
    const enquiryId = `enq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const combinedMessage = [
      formMode === 'trial' && preferredWindow ? `Preferred Visit Window: ${preferredWindow}` : '',
      message.trim(),
    ]
      .filter(Boolean)
      .join(' | ');

    const payload: Record<string, unknown> = {
      enquiryId,
      name: cleanName.slice(0, 80),
      phone: cleanPhone.slice(0, 24),
      email: cleanEmail.slice(0, 160),
      interest: (
        interestPlan || (formMode === 'trial' ? 'Trial Visit Request' : 'General Inquiry')
      ).slice(0, 120),
      source: formMode === 'trial' ? 'Website Contact Trial' : 'Website Contact Form',
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (selectedInterestOption?.planId) {
      payload.interestedPlanId = selectedInterestOption.planId.slice(0, 64);
    }
    if (combinedMessage) {
      payload.message = combinedMessage.slice(0, 600);
    }

    try {
      await setDoc(doc(db, 'enquiries', enquiryId), payload);
      setSubmittedSummary({ refId: enquiryId, mode: formMode, name: cleanName });
      setName('');
      setEmail('');
      setPhone('');
      setPreferredWindow('');
      setMessage('');
    } catch {
      setErrorMsg('Unable to submit your enquiry right now. Please try again or call the front desk.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHero
        title="Contact & Inquiry"
        subtitle="Reach out with membership questions, request a trial visit, or check club hours and location details."
        breadcrumbCurrent="Contact"
      />

      <section className="py-14 sm:py-20 bg-[#090909]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EditorSectionOverlay
            editorMode={editorMode}
            label="Contact Details, Hours & Enquiry Page"
            actionLabel="Edit Contact Details & Hours"
            onEdit={() => onOpenContentTab?.('about_contact')}
            secondaryAction={
              onEditSection
                ? { label: 'Edit Contact Form Copy', onClick: () => onEditSection('contact') }
                : undefined
            }
          />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Left Column: Live Business Contact Info, Operating Hours & Special Closures */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl border border-[#303030] bg-[#171717] p-6 space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                    {businessProfile.gymName}
                  </h2>
                  {businessProfile.tagline && (
                    <p className="mt-1 text-xs text-[#8E8E8E]">{businessProfile.tagline}</p>
                  )}
                </div>

                <div className="flex items-start gap-3.5">
                  <MapPin className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#B8B8B8]">
                      Facility Address
                    </p>
                    <p className="mt-1 text-sm text-[#FFFFFF]">{businessProfile.address}</p>
                    {businessProfile.addressLandmark && (
                      <p className="mt-1 text-xs text-[#8E8E8E]">
                        {businessProfile.addressLandmark}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <Phone className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#B8B8B8]">
                      Phone
                    </p>
                    <a
                      href={buildPhoneHref(businessProfile.contactNumber)}
                      className="mt-1 block text-sm text-[#FFFFFF] hover:text-[#E32636] transition-colors"
                    >
                      {businessProfile.contactNumber}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <Mail className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#B8B8B8]">
                      Email
                    </p>
                    <p className="mt-1 text-sm text-[#FFFFFF] break-all">
                      {businessProfile.email}
                    </p>
                  </div>
                </div>

                {(businessProfile.instagramUrl ||
                  (businessProfile.facebookUrl &&
                    businessProfile.facebookUrl !== 'https://www.facebook.com/') ||
                  businessProfile.websiteUrl) && (
                  <div className="pt-3 border-t border-[#262626] flex flex-wrap items-center gap-2">
                    {businessProfile.instagramUrl && (
                      <a
                        href={businessProfile.instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#303030] bg-[#0B0B0B] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#E32636] transition-colors"
                      >
                        <span>{businessProfile.instagramHandle || 'Instagram'}</span>
                        <ExternalLink className="h-3 w-3 text-[#E32636]" />
                      </a>
                    )}
                    {businessProfile.facebookUrl &&
                      businessProfile.facebookUrl !== 'https://www.facebook.com/' && (
                        <a
                          href={businessProfile.facebookUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#303030] bg-[#0B0B0B] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#E32636] transition-colors"
                        >
                          <span>Facebook</span>
                          <ExternalLink className="h-3 w-3 text-[#E32636]" />
                        </a>
                      )}
                    {businessProfile.websiteUrl && (
                      <a
                        href={businessProfile.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#303030] bg-[#0B0B0B] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#E32636] transition-colors"
                      >
                        <span>Website</span>
                        <ExternalLink className="h-3 w-3 text-[#E32636]" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#303030] bg-[#171717] p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-[#E32636]" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                    Facility Operating Hours
                  </h2>
                </div>
                <ul className="space-y-2.5 text-sm">
                  {OPERATING_DAY_ROWS.map((row) => {
                    const isOpen =
                      !policies.weeklyOperatingDays ||
                      policies.weeklyOperatingDays.includes(
                        row.day as (typeof policies.weeklyOperatingDays)[number]
                      );
                    return (
                      <li
                        key={row.key}
                        className="flex items-center justify-between gap-4 border-b border-[#262626] pb-2 last:border-b-0 last:pb-0"
                      >
                        <span className="text-[#FFFFFF] font-medium">{row.day}</span>
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            !isOpen
                              ? 'text-[#F87171]'
                              : row.key === 'sunday'
                              ? 'text-[#E32636]'
                              : 'text-[#E5E5E5]'
                          }`}
                        >
                          {isOpen ? policies.operatingHours[row.key] : 'Closed'}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                {((policies.specialHours && policies.specialHours.length > 0) ||
                  (policies.holidayClosures && policies.holidayClosures.length > 0)) && (
                  <div className="pt-3 border-t border-[#262626] space-y-2.5">
                    {policies.specialHours?.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-lg border border-[#303030] bg-[#0B0B0B] px-3 py-2 text-xs"
                      >
                        <p className="font-semibold text-white">
                          {entry.label} · {entry.hours}
                        </p>
                        <p className="text-[11px] text-[#8E8E8E]">
                          {entry.dateOrRange}
                          {entry.note ? ` — ${entry.note}` : ''}
                        </p>
                      </div>
                    ))}
                    {policies.holidayClosures?.map((holiday) => (
                      <div
                        key={holiday.id}
                        className="flex items-start gap-2 rounded-lg border border-[#7F1D1D]/50 bg-[#1B0A0C] px-3 py-2 text-xs"
                      >
                        <CalendarOff className="h-4 w-4 text-[#EF3340] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold text-white">
                            Holiday Closure: {holiday.title} ({holiday.dateIso})
                          </p>
                          {holiday.note && (
                            <p className="text-[11px] text-[#FCA5A5]">{holiday.note}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {businessProfile.googleMapsUrl && (
                <div className="rounded-xl border border-[#303030] bg-[#171717] p-6 space-y-3">
                  <h2 className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                    Directions &amp; Visit Info
                  </h2>
                  <p className="text-xs text-[#B8B8B8] leading-relaxed">
                    {businessProfile.description}
                  </p>
                  <a
                    href={businessProfile.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#E11D2E] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] transition-colors"
                  >
                    <span>Open Google Maps Directions</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>

            {/* Right Column: Interactive Inquiry / Trial Request Form */}
            <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#171717] p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#303030] pb-5 mb-6">
                <div>
                  <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                    {formMode === 'inquiry' ? 'General & Membership Inquiry' : 'Trial Visit Request'}
                  </h2>
                  <p className="text-xs text-[#B8B8B8] mt-1">
                    Requests go directly to the {businessProfile.gymName} reception &amp; membership desk.
                  </p>
                </div>

                <div
                  className="inline-flex rounded-lg border border-[#303030] bg-[#090909] p-1 self-start"
                  role="group"
                  aria-label="Select form mode"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFormMode('inquiry');
                      hasEditedInterestRef.current = false;
                      setInterestPlan(defaultInquiryInterest);
                      setSubmittedSummary(null);
                      setErrorMsg('');
                    }}
                    className={`px-3.5 py-2 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                      formMode === 'inquiry'
                        ? 'bg-[#E32636] text-[#FFFFFF]'
                        : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                    }`}
                  >
                    Inquiry
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormMode('trial');
                      hasEditedInterestRef.current = false;
                      setInterestPlan('Trial Visit & Facility Tour');
                      setSubmittedSummary(null);
                      setErrorMsg('');
                    }}
                    className={`px-3.5 py-2 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                      formMode === 'trial'
                        ? 'bg-[#E32636] text-[#FFFFFF]'
                        : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                    }`}
                  >
                    Trial Visit
                  </button>
                </div>
              </div>

              {!globalFeatures.onlineEnquiryForms && !editorMode ? (
                <div className="rounded-xl border border-[#303030] bg-[#090909] p-6 space-y-4">
                  <p className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                    Direct Front-Desk Enquiries
                  </p>
                  <p className="text-sm text-[#B8B8B8] leading-relaxed">
                    Online enquiry submission is currently paused by club management. Please call or visit {businessProfile.gymName} directly to arrange a facility tour or discuss memberships.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <a
                      href={buildPhoneHref(businessProfile.contactNumber)}
                      className="inline-flex items-center gap-2 rounded-md bg-[#E32636] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors"
                    >
                      <Phone className="w-4 h-4" aria-hidden="true" />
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
                          className="inline-flex items-center gap-2 rounded-md border border-[#303030] bg-[#171717] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E32636] transition-colors"
                        >
                          <span>WhatsApp Reception</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                  </div>
                </div>
              ) : submittedSummary ? (
                <div className="py-6 space-y-5">
                  <div className="flex items-start gap-3 rounded-lg border border-[#E32636] bg-[#090909] p-5">
                    <CheckCircle2 className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" />
                    <div className="text-sm text-[#B8B8B8] space-y-1.5">
                      <p className="font-semibold uppercase tracking-wide text-[#FFFFFF]">
                        {submittedSummary.mode === 'trial' ? 'Trial Visit Request' : 'Enquiry'} Logged ({submittedSummary.refId})
                      </p>
                      <p>
                        Thank you, {submittedSummary.name}. Your request has been saved for the{' '}
                        {businessProfile.gymName} front desk team, and a staff member will follow up
                        with you shortly.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedSummary(null);
                      setName('');
                      setEmail('');
                      setPhone('');
                      setPreferredWindow('');
                      setMessage('');
                    }}
                    className="rounded-md border border-[#303030] bg-[#090909] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E32636] cursor-pointer"
                  >
                    Submit Another Enquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Enter your full name"
                      className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder="you@example.com"
                        className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-phone" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                        Phone Number
                      </label>
                      <input
                        id="contact-phone"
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
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="contact-interest" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8]">
                        Interested Membership Plan / Topic
                      </label>
                      {plansLoading && (
                        <span className="text-[11px] text-[#8E8E8E]">Syncing plans...</span>
                      )}
                    </div>
                    <select
                      id="contact-interest"
                      value={interestPlan}
                      onChange={(e) => {
                        hasEditedInterestRef.current = true;
                        setInterestPlan(e.target.value);
                      }}
                      className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] focus:outline-none focus:border-[#E32636]"
                    >
                      {interestOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {formMode === 'trial' && (
                    <div>
                      <label htmlFor="contact-window" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                        Preferred Visit Timeframe (Subject to Club Hours)
                      </label>
                      <select
                        id="contact-window"
                        value={preferredWindow}
                        onChange={(e) => setPreferredWindow(e.target.value)}
                        className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] focus:outline-none focus:border-[#E32636]"
                      >
                        <option value="">Select a general preference</option>
                        <option value="Morning">Morning Session</option>
                        <option value="Afternoon">Midday / Afternoon</option>
                        <option value="Evening">Evening Session</option>
                        <option value="Weekend">Weekend Tour</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                      {formMode === 'trial' ? 'Goals or Questions (Optional)' : 'Message / Inquiry'}
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder={
                        formMode === 'trial'
                          ? 'Let the team know if you want a facility tour, class trial, or coach intro.'
                          : 'Ask about memberships, personal training, or club hours.'
                      }
                      className="w-full rounded-lg border border-[#303030] bg-[#090909] p-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
                    />
                  </div>

                  {errorMsg && (
                    <p role="alert" className="text-xs font-semibold text-[#E32636]">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto rounded-md bg-[#E32636] px-7 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {submitting
                      ? 'Submitting...'
                      : formMode === 'trial'
                      ? 'Submit Trial Request'
                      : 'Send Inquiry'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
