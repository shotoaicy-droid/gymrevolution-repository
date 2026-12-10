import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { PageHero } from '../../../components/layout/PageHero';
import { SampleNotice } from '../../../components/ui/SampleNotice';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { SITE_CONFIG } from '../../../data/siteConfig';
import { db } from '../../../lib/firebase';

type FormMode = 'inquiry' | 'trial';

const PUBLIC_INTEREST_OPTIONS = [
  'Annual Membership (₹5,999)',
  'Female Annual Offer (₹4,999)',
  'Monthly Membership (₹2,500)',
  '3-Month Term Pass (₹4,500)',
  'Couple Membership (₹10,999)',
  'Group of 4 Membership (₹19,999)',
  'Trial Visit & Facility Tour',
  'Personal Training / General Inquiry',
];

export const ContactPage: React.FC = () => {
  const { profile } = useAuth();
  const { policies } = useGymPolicies();
  const [formMode, setFormMode] = useState<FormMode>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('type') === 'trial' ? 'trial' : 'inquiry';
  });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [interestPlan, setInterestPlan] = useState(() =>
    formMode === 'trial' ? 'Trial Visit & Facility Tour' : 'Annual Membership (₹5,999)'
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

  useEffect(() => {
    if (profile) {
      setName((prev) => prev || profile.displayName || '');
      setEmail((prev) => prev || profile.email || '');
      setPhone((prev) => prev || profile.phone || '');
    }
  }, [profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (cleanPhone.length < 7) {
      setErrorMsg('Please provide a valid phone number.');
      return;
    }
    if (formMode === 'inquiry' && message.trim().length < 5) {
      setErrorMsg('Please enter your inquiry message.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    const enquiryId = `enq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const combinedMessage = [
      formMode === 'trial' && preferredWindow ? `Preferred Visit Window: ${preferredWindow}` : '',
      message.trim(),
    ]
      .filter(Boolean)
      .join(' | ');

    try {
      await setDoc(doc(db, 'enquiries', enquiryId), {
        enquiryId,
        name: cleanName.slice(0, 80),
        phone: cleanPhone.slice(0, 24),
        email: cleanEmail.slice(0, 160),
        interest: (interestPlan || (formMode === 'trial' ? 'Trial Visit Request' : 'General Inquiry')).slice(0, 120),
        source: formMode === 'trial' ? 'Website Contact Trial' : 'Website Contact Form',
        message: combinedMessage ? combinedMessage.slice(0, 600) : undefined,
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmittedSummary({ refId: enquiryId, mode: formMode, name: cleanName });
    } catch {
      setErrorMsg('Unable to submit your enquiry right now. Please try again or call the front desk.');
    } finally {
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
          <SampleNotice
            title="Club Location Placeholders"
            message="Static street address and phone lines below are placeholders pending final confirmation. Your inquiry or trial submission on the right logs directly to the GYM REVOLUTION front desk."
            className="mb-10"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Left Column: Contact Info, Hours & Map Placeholder */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl border border-[#303030] bg-[#171717] p-6 space-y-5">
                <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                  Club Contact Details
                </h2>

                <div className="flex items-start gap-3.5">
                  <MapPin className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#B8B8B8]">
                      {SITE_CONFIG.contact.addressLabel}
                    </p>
                    <p className="mt-1 text-sm text-[#FFFFFF]">
                      {SITE_CONFIG.contact.addressValue}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <Phone className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#B8B8B8]">
                      Phone
                    </p>
                    <p className="mt-1 text-sm text-[#FFFFFF]">
                      {SITE_CONFIG.contact.phoneValue}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <Mail className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#B8B8B8]">
                      Email
                    </p>
                    <p className="mt-1 text-sm text-[#FFFFFF]">
                      {SITE_CONFIG.contact.emailValue}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#303030] bg-[#171717] p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Clock className="w-5 h-5 text-[#E32636]" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                    Facility Operating Hours
                  </h2>
                </div>
                <ul className="space-y-3 text-sm">
                  <li className="flex items-center justify-between gap-4 border-b border-[#303030] pb-2.5">
                    <span className="text-[#FFFFFF] font-medium">Monday – Saturday</span>
                    <span className="text-xs text-[#E5E5E5] tabular-nums">{policies.operatingHours.monday}</span>
                  </li>
                  <li className="flex items-center justify-between gap-4">
                    <span className="text-[#FFFFFF] font-medium">Sunday</span>
                    <span className="text-xs text-[#E32636] font-semibold tabular-nums">{policies.operatingHours.sunday}</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-[#303030] bg-[#171717] p-6">
                <h2 className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                  Location Map Slot
                </h2>
                <p className="mt-2 text-sm text-[#B8B8B8] leading-relaxed">
                  {SITE_CONFIG.contact.mapStatusNote}
                </p>
              </div>
            </div>

            {/* Right Column: Interactive Inquiry / Trial Request Form */}
            <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#171717] p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#303030] pb-5 mb-6">
                <div>
                  <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                    {formMode === 'inquiry' ? 'General & Membership Inquiry' : 'Trial Visit Request'}
                  </h2>
                  <p className="text-xs text-[#B8B8B8] mt-1">
                    Requests go directly to the GYM REVOLUTION reception &amp; membership desk.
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
                      setInterestPlan('Annual Membership (₹5,999)');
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

              {submittedSummary ? (
                <div className="py-6 space-y-5">
                  <div className="flex items-start gap-3 rounded-lg border border-[#E32636] bg-[#090909] p-5">
                    <CheckCircle2 className="w-5 h-5 text-[#E32636] shrink-0 mt-0.5" />
                    <div className="text-sm text-[#B8B8B8] space-y-1.5">
                      <p className="font-semibold uppercase tracking-wide text-[#FFFFFF]">
                        {submittedSummary.mode === 'trial' ? 'Trial Visit Request' : 'Enquiry'} Logged ({submittedSummary.refId})
                      </p>
                      <p>
                        Thank you, {submittedSummary.name}. Your request has been saved for the GYM REVOLUTION
                        front desk team, and a staff member will follow up with you shortly.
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
                      onChange={(e) => setName(e.target.value)}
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
                        onChange={(e) => setEmail(e.target.value)}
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
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 00000 00000"
                        className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-interest" className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5">
                      Interested Membership Plan / Topic
                    </label>
                    <select
                      id="contact-interest"
                      value={interestPlan}
                      onChange={(e) => setInterestPlan(e.target.value)}
                      className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] focus:outline-none focus:border-[#E32636]"
                    >
                      {PUBLIC_INTEREST_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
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
                      onChange={(e) => setMessage(e.target.value)}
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
