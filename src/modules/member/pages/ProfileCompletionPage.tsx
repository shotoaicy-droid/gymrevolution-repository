import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Lock,
  Mail,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { SelectedPlanBanner } from '../../../components/auth/SelectedPlanBanner';
import { useAuth } from '../../../context/AuthContext';
import { useRouter } from '../../../context/RouterContext';
import { uploadWebsiteImageToCloud } from '../../../lib/videoMedia';

const GOAL_OPTIONS = [
  'Strength Training',
  'Muscle Building',
  'Weight Loss & Conditioning',
  'Yoga & Mobility',
  'Group Fitness',
  'Personal Training',
];

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 200;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unsupported'));
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export const ProfileCompletionPage: React.FC = () => {
  const { navigate, selectedPlan } = useRouter();
  const {
    user,
    profile,
    healthDisclosure,
    isVerifiedUser,
    loading,
    authBusy,
    resendEmailVerification,
    saveProfileCompletion,
    saveHealthDisclosure,
  } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [preferredGoal, setPreferredGoal] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  // Separate Health & Safety Disclosure State
  const [hasConditions, setHasConditions] = useState(false);
  const [conditionsSummary, setConditionsSummary] = useState('');
  const [injuries, setInjuries] = useState('');
  const [medications, setMedications] = useState('');
  const [healthConsent, setHealthConsent] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/signin');
    }
  }, [loading, user, navigate]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setPhotoURL(profile.photoURL || '');
      setDateOfBirth(profile.dateOfBirth || '');
      setPreferredGoal(profile.preferredGoal || '');
      setEmergencyContactName(profile.emergencyContactName || '');
      setEmergencyContactPhone(profile.emergencyContactPhone || '');
    }
  }, [profile]);

  useEffect(() => {
    if (healthDisclosure) {
      setHasConditions(healthDisclosure.hasConditions);
      setConditionsSummary(healthDisclosure.conditionsSummary || '');
      setInjuries(healthDisclosure.injuries || '');
      setMedications(healthDisclosure.medications || '');
      setHealthConsent(healthDisclosure.consentGiven);
    }
  }, [healthDisclosure]);

  if (loading || !user || !profile) {
    return (
      <section className="min-h-[70vh] bg-[#090909] flex items-center justify-center px-4">
        <div className="h-8 w-8 rounded-full border-2 border-[#303030] border-t-[#E11D2E] animate-spin" />
      </section>
    );
  }

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid JPG, PNG, or WebP image file.');
      return;
    }
    try {
      setErrorMsg(null);
      const res = await uploadWebsiteImageToCloud(file, { maxWidth: 400 });
      if (res?.mediaUrl) {
        setPhotoURL(res.mediaUrl);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not upload image to Firebase Storage. Please try again.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isVerifiedUser) {
      setErrorMsg('Please verify your email address (check your inbox) before continuing.');
      return;
    }
    if (!displayName.trim()) {
      setErrorMsg('Full name is required.');
      return;
    }
    if (!emergencyContactName.trim() || !emergencyContactPhone.trim()) {
      setErrorMsg('Please provide an emergency contact name and mobile number.');
      return;
    }
    if (!healthConsent) {
      setErrorMsg('Please confirm the Health & Safety consent checkbox to continue.');
      return;
    }

    setSaving(true);
    try {
      await saveProfileCompletion({
        displayName: displayName.trim(),
        phone: phone.trim(),
        photoURL,
        dateOfBirth: dateOfBirth.trim(),
        emergencyContactName: emergencyContactName.trim(),
        emergencyContactPhone: emergencyContactPhone.trim(),
        preferredGoal,
      });

      await saveHealthDisclosure({
        hasConditions,
        conditionsSummary: hasConditions ? conditionsSummary.trim() : 'None reported',
        injuries: hasConditions ? injuries.trim() : '',
        medications: hasConditions ? medications.trim() : '',
        consentGiven: true,
      });

      navigate('/onboarding/waiver');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save profile details. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="min-h-screen bg-[#090909] py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Step Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242424] pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#EF3340]">
              Step 2 of 4 &middot; Profile Completion
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-bold uppercase tracking-wide text-[#FFFFFF]">
              COMPLETE YOUR MEMBER PROFILE
            </h1>
            <p className="mt-1 text-xs text-[#A1A1A1]">
              Add emergency details and confidential health disclosures before reviewing gym rules.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/member')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#303030] bg-[#141414] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#B8B8B8] hover:text-[#FFFFFF] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Skip for Now</span>
          </button>
        </div>

        <SelectedPlanBanner />

        {!isVerifiedUser && (
          <div className="rounded-xl border border-[#451417] bg-[#19090A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Mail className="h-4 w-4 text-[#EF3340] shrink-0 mt-0.5" />
              <div className="text-xs text-[#FCA5A5]">
                <p className="font-semibold text-[#FFFFFF]">Email Verification Required</p>
                <p className="mt-0.5">
                  Verify the link sent to <span className="text-[#FFFFFF]">{user.email}</span> and
                  refresh before saving your profile &amp; health records.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={authBusy}
              onClick={async () => {
                const ok = await resendEmailVerification();
                if (ok) setVerificationSent(true);
              }}
              className="shrink-0 rounded-lg border border-[#EF3340] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#E11D2E] transition-colors cursor-pointer"
            >
              {verificationSent ? 'Link Sent' : 'Resend Email'}
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Card 1: Personal & Emergency Contact */}
          <div className="rounded-2xl border border-[#242424] bg-[#121212] p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-[#1F1F1F] pb-3">
              <UserCheck className="h-4 w-4 text-[#EF3340]" />
              <h2 className="font-display text-lg font-bold uppercase tracking-wide text-[#FFFFFF]">
                Member &amp; Emergency Details
              </h2>
            </div>

            {/* Optional Profile Photo Upload */}
            <div className="flex flex-wrap items-center gap-4">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName || 'Member avatar'}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-full object-cover border border-[#303030]"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#303030] bg-[#1A1A1A] text-xs font-bold uppercase text-[#8E8E8E]">
                  Photo
                </div>
              )}
              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-2 rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:border-[#E11D2E] transition-colors cursor-pointer">
                  <Camera className="h-3.5 w-3.5 text-[#EF3340]" />
                  <span>Upload Profile Photo (Optional)</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="sr-only"
                  />
                </label>
                {photoURL && (
                  <button
                    type="button"
                    onClick={() => setPhotoURL('')}
                    className="ml-3 text-[11px] text-[#8E8E8E] hover:text-[#EF3340] cursor-pointer"
                  >
                    Remove
                  </button>
                )}
                <p className="text-[11px] text-[#7A7A7A]">
                  Optional avatar used on your member profile and front-desk check-in view.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pc-name"
                  className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                >
                  FULL NAME
                </label>
                <input
                  id="pc-name"
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#2A2A2A] bg-[#181818] px-3.5 text-sm text-[#FFFFFF] focus:border-[#E11D2E] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="pc-phone"
                  className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                >
                  MOBILE NUMBER
                </label>
                <input
                  id="pc-phone"
                  type="tel"
                  maxLength={24}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 97272 52239"
                  className="h-11 w-full rounded-lg border border-[#2A2A2A] bg-[#181818] px-3.5 text-sm text-[#FFFFFF] focus:border-[#E11D2E] focus:outline-none tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="pc-dob"
                  className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                >
                  DATE OF BIRTH (FOR ELIGIBILITY, OPTIONAL)
                </label>
                <input
                  id="pc-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#2A2A2A] bg-[#181818] px-3.5 text-sm text-[#FFFFFF] focus:border-[#E11D2E] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="pc-goal"
                  className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                >
                  PRIMARY TRAINING GOAL
                </label>
                <select
                  id="pc-goal"
                  value={preferredGoal}
                  onChange={(e) => setPreferredGoal(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#2A2A2A] bg-[#181818] px-3 text-sm text-[#FFFFFF] focus:border-[#E11D2E] focus:outline-none"
                >
                  <option value="">Select goal (optional)</option>
                  {GOAL_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pc-em-name"
                  className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                >
                  EMERGENCY CONTACT NAME
                </label>
                <input
                  id="pc-em-name"
                  type="text"
                  required
                  maxLength={80}
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="Family member or guardian"
                  className="h-11 w-full rounded-lg border border-[#2A2A2A] bg-[#181818] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="pc-em-phone"
                  className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                >
                  EMERGENCY CONTACT MOBILE NUMBER
                </label>
                <input
                  id="pc-em-phone"
                  type="tel"
                  required
                  maxLength={24}
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="+91 98000 00000"
                  className="h-11 w-full rounded-lg border border-[#2A2A2A] bg-[#181818] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Separate, Restricted Health & Safety Information */}
          <div className="rounded-2xl border border-[#3A1B1D] bg-[#120D0E] p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2A191A] pb-4">
              <div>
                <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF3340]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Isolated Confidential Record</span>
                </div>
                <h2 className="mt-1 font-display text-lg font-bold uppercase tracking-wide text-[#FFFFFF]">
                  HEALTH &amp; SAFETY DISCLOSURE
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#3A1B1D] bg-[#1A0D0F] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#B8B8B8]">
                <ShieldAlert className="h-3.5 w-3.5 text-[#EF3340]" />
                Restricted Access Only
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#B8B8B8]">
              <strong className="text-[#FFFFFF]">Why we ask:</strong> Relevant injury or medical
              disclosures help keep your exercise programming safe and prepare our facility in an
              emergency. This section is stored separately from your public or general member
              profile and restricted strictly to you and authorized personnel. You can review or
              update it anytime in Member Profile Settings.
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setHasConditions(false)}
                className={`rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  !hasConditions
                    ? 'border-[#E11D2E] bg-[#E11D2E]/15 text-[#FFFFFF]'
                    : 'border-[#2A2A2A] bg-[#161616] text-[#A1A1A1] hover:text-[#FFFFFF]'
                }`}
              >
                No injuries or conditions affecting exercise
              </button>
              <button
                type="button"
                onClick={() => setHasConditions(true)}
                className={`rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  hasConditions
                    ? 'border-[#E11D2E] bg-[#E11D2E]/15 text-[#FFFFFF]'
                    : 'border-[#2A2A2A] bg-[#161616] text-[#A1A1A1] hover:text-[#FFFFFF]'
                }`}
              >
                I have an injury or condition to disclose
              </button>
            </div>

            {hasConditions && (
              <div className="space-y-4 pt-2">
                <div>
                  <label
                    htmlFor="hs-conditions"
                    className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                  >
                    MEDICAL CONDITIONS (CARDIAC, RESPIRATORY, BLOOD PRESSURE, ETC.)
                  </label>
                  <textarea
                    id="hs-conditions"
                    rows={2}
                    maxLength={600}
                    value={conditionsSummary}
                    onChange={(e) => setConditionsSummary(e.target.value)}
                    placeholder="Describe any relevant medical considerations..."
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#181818] p-3 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hs-injuries"
                    className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                  >
                    RECENT OR RECURRING INJURIES / SURGERIES
                  </label>
                  <textarea
                    id="hs-injuries"
                    rows={2}
                    maxLength={600}
                    value={injuries}
                    onChange={(e) => setInjuries(e.target.value)}
                    placeholder="e.g. Knee ligament strain, lower back soreness..."
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#181818] p-3 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hs-meds"
                    className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3] mb-1.5"
                  >
                    MEDICATIONS OR ALLERGIES (OPTIONAL)
                  </label>
                  <input
                    id="hs-meds"
                    type="text"
                    maxLength={400}
                    value={medications}
                    onChange={(e) => setMedications(e.target.value)}
                    placeholder="Optional notes for emergency personnel"
                    className="h-11 w-full rounded-lg border border-[#2A2A2A] bg-[#181818] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#5C5C5C] focus:border-[#E11D2E] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <label className="flex items-start gap-3 pt-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={healthConsent}
                onChange={(e) => setHealthConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#333333] accent-[#E11D2E] cursor-pointer shrink-0"
              />
              <span className="text-xs leading-relaxed text-[#D4D4D4]">
                I consent to GYM REVOLUTION securely storing this confidential Health &amp; Safety
                information for emergency readiness and safe exercise guidance, accessible only to
                authorized personnel.
              </span>
            </label>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#451417] bg-[#19090A] px-4 py-3 text-xs text-[#FCA5A5]"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-[#8E8E8E] inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#EF3340]" />
              <span>
                Next: Digital Waiver &amp; Gym Rules{' '}
                {selectedPlan ? '→ Checkout' : ''}
              </span>
            </p>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#E11D2E] px-7 font-display text-sm font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
            >
              <span>{saving ? 'SAVING PROFILE...' : 'SAVE & CONTINUE TO WAIVER'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};
