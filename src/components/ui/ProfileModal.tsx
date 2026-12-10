import React, { useEffect, useState } from 'react';
import { CheckCircle2, LogOut, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from '../../context/RouterContext';

const GOAL_OPTIONS = [
  'Strength',
  'Muscle Building',
  'Weight Loss & Conditioning',
  'Yoga & Mobility',
  'Group Fitness',
  'Personal Training',
];

export const ProfileModal: React.FC = () => {
  const {
    user,
    profile,
    profileModalOpen,
    closeProfileModal,
    updateProfilePreferences,
    signOutUser,
    authBusy,
  } = useAuth();
  const { openInquiryModal } = useRouter();

  const [displayName, setDisplayName] = useState('');
  const [preferredGoal, setPreferredGoal] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (profileModalOpen && profile) {
      setDisplayName(profile.displayName || '');
      setPreferredGoal(profile.preferredGoal || '');
      setPhone(profile.phone || '');
      setStatusMessage('');
      setErrorMessage('');
    }
  }, [profileModalOpen, profile]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && profileModalOpen) {
        closeProfileModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [profileModalOpen, closeProfileModal]);

  if (!profileModalOpen || !user || !profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (trimmedName.length < 1) {
      setErrorMessage('Please enter your display name.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await updateProfilePreferences({
        displayName: trimmedName,
        preferredGoal,
        phone: phone.trim(),
      });
      setStatusMessage('Profile preferences saved.');
    } catch {
      setErrorMessage('Could not update your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/85 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={closeProfileModal}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#303030] bg-[#171717] p-6 sm:p-8 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#303030] pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-full object-cover border border-[#303030] shrink-0"
              />
            ) : (
              <div className="h-12 w-12 rounded-full bg-[#090909] border border-[#303030] flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-[#E32636]" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#E32636]">
                Visitor Profile
              </p>
              <h2
                id="profile-modal-title"
                className="text-xl sm:text-2xl font-display font-bold uppercase text-[#FFFFFF] truncate"
              >
                {profile.displayName}
              </h2>
              <p className="text-xs text-[#B8B8B8] truncate">{profile.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeProfileModal}
            aria-label="Close profile dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#303030] text-[#B8B8B8] hover:bg-[#090909] hover:text-[#FFFFFF] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              maxLength={80}
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-goal"
                className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5"
              >
                Training Focus
              </label>
              <select
                id="profile-goal"
                value={preferredGoal}
                onChange={(e) => setPreferredGoal(e.target.value)}
                className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3 text-sm text-[#FFFFFF] focus:outline-none focus:border-[#E32636]"
              >
                <option value="">Select a focus</option>
                {GOAL_OPTIONS.map((goal) => (
                  <option key={goal} value={goal}>
                    {goal}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="profile-phone"
                className="block text-xs font-medium uppercase tracking-wide text-[#B8B8B8] mb-1.5"
              >
                Phone Number (Optional)
              </label>
              <input
                id="profile-phone"
                type="tel"
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 00000 00000"
                className="w-full h-11 rounded-lg border border-[#303030] bg-[#090909] px-3.5 text-sm text-[#FFFFFF] placeholder:text-[#737373] focus:outline-none focus:border-[#E32636]"
              />
            </div>
          </div>

          {errorMessage && (
            <p role="alert" className="text-xs font-semibold text-[#E32636]">
              {errorMessage}
            </p>
          )}

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-[#303030] bg-[#090909] px-3.5 py-2.5 text-xs text-[#FFFFFF]">
              <CheckCircle2 className="w-4 h-4 text-[#E32636] shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#303030]">
            <button
              type="button"
              onClick={() => void signOutUser()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#303030] text-xs font-semibold uppercase tracking-wide text-[#B8B8B8] hover:text-[#FFFFFF] hover:border-[#E32636] transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  closeProfileModal();
                  openInquiryModal({
                    mode: 'trial',
                    subjectLabel: preferredGoal || 'Trial Visit',
                  });
                }}
                className="px-4 py-2.5 rounded-lg border border-[#303030] text-xs font-semibold uppercase tracking-wide text-[#FFFFFF] hover:border-[#FFFFFF] transition-colors whitespace-nowrap cursor-pointer"
              >
                Request Trial
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#E32636] text-xs font-semibold uppercase tracking-wide text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
