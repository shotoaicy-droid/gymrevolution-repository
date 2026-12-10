import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RotateCcw, ShieldCheck, Smartphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { DEFAULT_GYM_POLICIES, OPERATING_DAY_ROWS } from '../../data/gymPolicies';
import { MEMBERSHIP_PLANS } from '../../data/membershipData';
import { GymFacilityPolicies } from '../../types/platform';

export const GymPoliciesEditor: React.FC = () => {
  const { user, isDemoOverride, staffPermissions } = useAuth();
  const { policies, isLiveFromFirestore, savePolicies } = useGymPolicies();

  const [draft, setDraft] = useState<GymFacilityPolicies>(policies);
  const [classesInput, setClassesInput] = useState(policies.groupClassesList.join(', '));
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setDraft(policies);
    setClassesInput(policies.groupClassesList.join(', '));
  }, [policies]);

  const canManagePolicies = (Boolean(user) || isDemoOverride) && staffPermissions.manageSettings;
  if (!canManagePolicies) return null;

  const toggleRestrictedPlan = (planId: string) => {
    setDraft((prev) => {
      const exists = prev.ladiesRestriction.planIds.includes(planId);
      const nextIds = exists
        ? prev.ladiesRestriction.planIds.filter((id) => id !== planId)
        : [...prev.ladiesRestriction.planIds, planId];
      return {
        ...prev,
        ladiesRestriction: {
          ...prev.ladiesRestriction,
          planIds: nextIds,
        },
      };
    });
  };

  const handleResetDefaults = () => {
    setDraft(DEFAULT_GYM_POLICIES);
    setClassesInput(DEFAULT_GYM_POLICIES.groupClassesList.join(', '));
    setStatusMsg('Default facility policies loaded into editor. Click Publish Facility Policies to save.');
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');

    const parsedClasses = classesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    if (parsedClasses.length === 0) {
      setErrorMsg('Please list at least one group fitness class.');
      return;
    }

    if (
      Number.isNaN(draft.ladiesRestriction.startHour24) ||
      Number.isNaN(draft.ladiesRestriction.endHour24) ||
      draft.ladiesRestriction.endHour24 <= draft.ladiesRestriction.startHour24
    ) {
      setErrorMsg('Restricted batch end hour (24h) must be greater than the start hour.');
      return;
    }

    if (!draft.clientApp.downloadUrl.trim().startsWith('https://')) {
      setErrorMsg('Client App Download URL must start with https://');
      return;
    }

    setSaving(true);
    try {
      await savePolicies(
        {
          ...draft,
          groupClassesList: parsedClasses,
        },
        user?.uid || 'preview_staff'
      );
      setStatusMsg(
        'Facility rules, operating hours, restricted plan timing, and floor guidelines published across website and Member Space.'
      );
    } catch {
      setErrorMsg('Unable to save facility policies. Verify your admin or staff permissions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[#242424] bg-[#121212] p-6 sm:p-8 space-y-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#202020] pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF3340]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>CENTRAL POLICY &amp; RULES MANAGEMENT</span>
          </div>
          <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold uppercase text-[#FFFFFF]">
            Gym Rules, Hours &amp; Floor Guidelines
          </h2>
          <p className="mt-1 text-xs text-[#8E8E8E]">
            Updates saved here synchronize live across the public website, Gym Information, Membership cards, Checkout, Member Attendance, and Group Classes.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`rounded-lg border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
              isLiveFromFirestore
                ? 'border-[#065F46] bg-[#062E22] text-[#34D399]'
                : 'border-[#303030] bg-[#171717] text-[#B8B8B8]'
            }`}
          >
            {isLiveFromFirestore ? 'Live Firestore Policy' : 'Using Official Defaults'}
          </span>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#0B0B0B] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Load Defaults</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#065F46] bg-[#062E22] px-4 py-3 text-xs text-[#6EE7B7]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[#7F1D1D] bg-[#2D0F12] px-4 py-3 text-xs text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}

      {/* Rules Header */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
            Rules Page Title
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={draft.rulesTitle}
            onChange={(e) => setDraft({ ...draft, rulesTitle: e.target.value })}
            className="h-11 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3.5 text-sm text-white focus:border-[#E11D2E] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
            Rules Page Subtitle
          </label>
          <input
            type="text"
            required
            maxLength={300}
            value={draft.rulesSubtitle}
            onChange={(e) => setDraft({ ...draft, rulesSubtitle: e.target.value })}
            className="h-11 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3.5 text-sm text-white focus:border-[#E11D2E] focus:outline-none"
          />
        </div>
      </div>

      {/* 1. Facility Operating Hours */}
      <div className="space-y-3 border-t border-[#202020] pt-6">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#EF3340]" />
          <h3 className="font-display text-base font-bold uppercase text-white">
            Facility Operating Hours
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {OPERATING_DAY_ROWS.map((row) => (
            <div key={row.key}>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                {row.day}
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={draft.operatingHours[row.key]}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    operatingHours: {
                      ...draft.operatingHours,
                      [row.key]: e.target.value,
                    },
                  })
                }
                className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 2. Membership Requirement & Group Classes */}
      <div className="space-y-4 border-t border-[#202020] pt-6">
        <h3 className="font-display text-base font-bold uppercase text-white">
          Membership Access &amp; Group Classes
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
              Active Membership Requirement Notice
            </label>
            <textarea
              rows={3}
              required
              maxLength={600}
              value={draft.membershipRequirement}
              onChange={(e) => setDraft({ ...draft, membershipRequirement: e.target.value })}
              className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
              Daily Group Fitness Classes (comma separated)
            </label>
            <input
              type="text"
              required
              value={classesInput}
              onChange={(e) => setClassesInput(e.target.value)}
              placeholder="Zumba, Aerobics, Power Yoga"
              className="h-11 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3.5 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-[#7A7A7A]">
              Displayed in Gym Rules &amp; Group Class Eligibility notices.
            </p>
          </div>
        </div>
      </div>

      {/* 3. Restricted Membership Timing (Ladies-Only Afternoon Batch) */}
      <div className="space-y-4 border-t border-[#202020] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold uppercase text-white">
              Restricted Membership Batch Timing
            </h3>
            <p className="text-[11px] text-[#8E8E8E]">
              Applies strictly to selected discounted plans — NOT to general memberships.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white">
            <input
              type="checkbox"
              checked={draft.ladiesRestriction.enabled}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  ladiesRestriction: {
                    ...draft.ladiesRestriction,
                    enabled: e.target.checked,
                  },
                })
              }
              className="h-4 w-4 accent-[#E11D2E]"
            />
            <span>Enforce Time Window Restriction</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Policy Card Title
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={draft.ladiesRestriction.title}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  ladiesRestriction: { ...draft.ladiesRestriction, title: e.target.value },
                })
              }
              className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Display Window Label
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={draft.ladiesRestriction.windowLabel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  ladiesRestriction: { ...draft.ladiesRestriction, windowLabel: e.target.value },
                })
              }
              className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                Start (24h)
              </label>
              <input
                type="number"
                min={0}
                max={23}
                required
                value={draft.ladiesRestriction.startHour24}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    ladiesRestriction: {
                      ...draft.ladiesRestriction,
                      startHour24: Number(e.target.value),
                    },
                  })
                }
                className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                End (24h)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                required
                value={draft.ladiesRestriction.endHour24}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    ladiesRestriction: {
                      ...draft.ladiesRestriction,
                      endHour24: Number(e.target.value),
                    },
                  })
                }
                className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1.5">
            Restricted Membership Plans Carrying This Timing Condition
          </label>
          <div className="flex flex-wrap gap-2">
            {MEMBERSHIP_PLANS.map((plan) => {
              const selected = draft.ladiesRestriction.planIds.includes(plan.id);
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => toggleRestrictedPlan(plan.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#DC2626] bg-[#1E0A0C] text-white'
                      : 'border-[#262626] bg-[#0B0B0B] text-[#8E8E8E] hover:text-white'
                  }`}
                >
                  {plan.tierName}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
            Restriction Policy Copy
          </label>
          <textarea
            rows={2}
            required
            maxLength={600}
            value={draft.ladiesRestriction.summary}
            onChange={(e) =>
              setDraft({
                ...draft,
                ladiesRestriction: { ...draft.ladiesRestriction, summary: e.target.value },
              })
            }
            className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
          />
        </div>
      </div>

      {/* 4. Standard Gym Floor Guidelines */}
      <div className="space-y-4 border-t border-[#202020] pt-6">
        <h3 className="font-display text-base font-bold uppercase text-white">
          Standard Gym Floor Guidelines (One Rule Per Line)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Footwear &amp; Attire
            </label>
            <textarea
              rows={4}
              required
              maxLength={1200}
              value={draft.floorGuidelines.footwear}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  floorGuidelines: { ...draft.floorGuidelines, footwear: e.target.value },
                })
              }
              className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Hygiene &amp; Towels
            </label>
            <textarea
              rows={4}
              required
              maxLength={1200}
              value={draft.floorGuidelines.hygiene}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  floorGuidelines: { ...draft.floorGuidelines, hygiene: e.target.value },
                })
              }
              className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Equipment Care
            </label>
            <textarea
              rows={4}
              required
              maxLength={1200}
              value={draft.floorGuidelines.equipment}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  floorGuidelines: { ...draft.floorGuidelines, equipment: e.target.value },
                })
              }
              className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Food &amp; Substances
            </label>
            <textarea
              rows={4}
              required
              maxLength={1200}
              value={draft.floorGuidelines.substances}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  floorGuidelines: { ...draft.floorGuidelines, substances: e.target.value },
                })
              }
              className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* 5. Client App Download Link */}
      <div className="space-y-4 border-t border-[#202020] pt-6">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[#EF3340]" />
          <h3 className="font-display text-base font-bold uppercase text-white">
            Client App Tracking &amp; Download Link
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Tracking Policy Note
            </label>
            <input
              type="text"
              required
              maxLength={600}
              value={draft.clientApp.trackingNote}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  clientApp: { ...draft.clientApp, trackingNote: e.target.value },
                })
              }
              className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Button Label
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={draft.clientApp.buttonLabel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  clientApp: { ...draft.clientApp, buttonLabel: e.target.value },
                })
              }
              className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              External Download URL (https://...)
            </label>
            <input
              type="url"
              required
              maxLength={300}
              value={draft.clientApp.downloadUrl}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  clientApp: { ...draft.clientApp, downloadUrl: e.target.value },
                })
              }
              className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex h-11 items-center justify-center rounded-xl bg-[#E11D2E] px-6 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
      >
        {saving ? 'Publishing Policies...' : 'Publish Facility Policies'}
      </button>
    </form>
  );
};
