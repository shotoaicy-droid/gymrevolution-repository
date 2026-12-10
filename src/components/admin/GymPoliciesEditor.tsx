import React, { useEffect, useState } from 'react';
import {
  CalendarOff,
  CheckCircle2,
  Clock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { DEFAULT_GYM_POLICIES, OPERATING_DAY_ROWS } from '../../data/gymPolicies';
import { MEMBERSHIP_PLANS } from '../../data/membershipData';
import { ALL_WEEKDAYS, formatOperatingHoursCompact } from '../../lib/businessSettingsUtils';
import {
  GymFacilityPolicies,
  GymHolidayClosure,
  GymSpecialHoursEntry,
  WeekdayKey,
} from '../../types/platform';

interface GymPoliciesEditorProps {
  mode?: 'hours' | 'policies' | 'all';
  onSavedAudit?: (
    section: 'operating_hours' | 'policies',
    summary: string
  ) => Promise<void> | void;
}

function format24hToDisplay(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const GymPoliciesEditor: React.FC<GymPoliciesEditorProps> = ({
  mode = 'all',
  onSavedAudit,
}) => {
  const { user, profile, isDemoOverride, staffPermissions } = useAuth();
  const { policies, isLiveFromFirestore, savePolicies } = useGymPolicies();

  const [draft, setDraft] = useState<GymFacilityPolicies>(policies);
  const [classesInput, setClassesInput] = useState(policies.groupClassesList.join(', '));
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Quick-add holiday closure state
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayTitle, setNewHolidayTitle] = useState('');
  const [newHolidayNote, setNewHolidayNote] = useState('');

  // Quick-add special hours state
  const [newSpecialLabel, setNewSpecialLabel] = useState('');
  const [newSpecialRange, setNewSpecialRange] = useState('');
  const [newSpecialHours, setNewSpecialHours] = useState('');
  const [newSpecialNote, setNewSpecialNote] = useState('');

  useEffect(() => {
    setDraft(policies);
    setClassesInput(policies.groupClassesList.join(', '));
  }, [policies]);

  const canManagePolicies = (Boolean(user) || isDemoOverride) && staffPermissions.manageSettings;
  if (!canManagePolicies) return null;

  const showHours = mode === 'hours' || mode === 'all';
  const showPolicies = mode === 'policies' || mode === 'all';

  const openDays: WeekdayKey[] = draft.weeklyOperatingDays || [...ALL_WEEKDAYS];

  const toggleOperatingDay = (day: WeekdayKey) => {
    setDraft((prev) => {
      const current = prev.weeklyOperatingDays || [...ALL_WEEKDAYS];
      const next = current.includes(day)
        ? current.filter((d) => d !== day)
        : ALL_WEEKDAYS.filter((d) => d === day || current.includes(d));
      return {
        ...prev,
        weeklyOperatingDays: next,
      };
    });
  };

  const applyDefaultTimesToDays = (includeSunday: boolean) => {
    const openStr = format24hToDisplay(draft.defaultOpeningTime || '06:00');
    const closeStr = format24hToDisplay(draft.defaultClosingTime || '23:00');
    const formatted = `${openStr} – ${closeStr}`;
    setDraft((prev) => ({
      ...prev,
      operatingHours: {
        monday: formatted,
        tuesday: formatted,
        wednesday: formatted,
        thursday: formatted,
        friday: formatted,
        saturday: formatted,
        sunday: includeSunday ? formatted : prev.operatingHours.sunday,
      },
    }));
    setStatusMsg(
      includeSunday
        ? `Applied ${formatted} to all 7 days in editor. Save to publish.`
        : `Applied ${formatted} to Monday–Saturday in editor. Save to publish.`
    );
  };

  const addHolidayClosure = () => {
    if (!newHolidayDate.trim() || !newHolidayTitle.trim()) {
      setErrorMsg('Provide both date and holiday name before adding a closure.');
      return;
    }
    setErrorMsg('');
    const nextItem: GymHolidayClosure = {
      id: `hol_${Date.now().toString(36)}`,
      dateIso: newHolidayDate.trim(),
      title: newHolidayTitle.trim().slice(0, 100),
      note: newHolidayNote.trim() ? newHolidayNote.trim().slice(0, 240) : undefined,
    };
    setDraft((prev) => ({
      ...prev,
      holidayClosures: [...(prev.holidayClosures || []), nextItem],
    }));
    setNewHolidayDate('');
    setNewHolidayTitle('');
    setNewHolidayNote('');
  };

  const addSpecialHoursEntry = () => {
    if (!newSpecialLabel.trim() || !newSpecialHours.trim()) {
      setErrorMsg('Provide a label and timing window for special opening hours.');
      return;
    }
    setErrorMsg('');
    const nextItem: GymSpecialHoursEntry = {
      id: `sph_${Date.now().toString(36)}`,
      label: newSpecialLabel.trim().slice(0, 100),
      dateOrRange: (newSpecialRange.trim() || 'Upcoming Dates').slice(0, 80),
      hours: newSpecialHours.trim().slice(0, 80),
      note: newSpecialNote.trim() ? newSpecialNote.trim().slice(0, 240) : undefined,
    };
    setDraft((prev) => ({
      ...prev,
      specialHours: [...(prev.specialHours || []), nextItem],
    }));
    setNewSpecialLabel('');
    setNewSpecialRange('');
    setNewSpecialHours('');
    setNewSpecialNote('');
  };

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
    setStatusMsg('Default facility settings loaded into editor. Click Save to publish.');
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
      const actorName = profile?.displayName || user?.displayName || 'Authorized Staff';
      await savePolicies(
        {
          ...draft,
          groupClassesList: parsedClasses,
        },
        user?.uid || 'preview_staff',
        actorName
      );
      if (onSavedAudit) {
        await onSavedAudit(
          mode === 'hours' ? 'operating_hours' : 'policies',
          mode === 'hours'
            ? `Updated club operating hours (${formatOperatingHoursCompact(draft)}, ${openDays.length}/7 days open)`
            : 'Published updated gym rules, policies, cancellation terms, and floor guidelines'
        );
      }
      setStatusMsg(
        mode === 'hours'
          ? 'Operating hours, weekly open days, holiday closures, and restricted timing published across website & member space.'
          : 'Gym rules, cancellation & attendance policies, member instructions, and floor guidelines published.'
      );
    } catch {
      setErrorMsg('Unable to save facility settings. Verify your owner or manager permissions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[#242424] bg-[#111111] p-6 sm:p-7 space-y-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#202020] pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF3340]">
            {mode === 'hours' ? (
              <Clock className="h-3.5 w-3.5" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            <span>
              {mode === 'hours'
                ? 'OPERATING SCHEDULE & SPECIAL TIMINGS'
                : 'CENTRAL POLICY, RULES & MEMBER INFORMATION'}
            </span>
          </div>
          <h2 className="mt-1 font-display text-xl font-bold uppercase text-[#FFFFFF]">
            {mode === 'hours'
              ? 'Operating Hours, Weekly Days & Holiday Closures'
              : 'Gym Policies, Rules & Floor Guidelines'}
          </h2>
          <p className="mt-1 text-xs text-[#8E8E8E]">
            {mode === 'hours'
              ? 'Displayed consistently across the Website Contact page, Opening Hours grid, Footer, and Member Gym Hub.'
              : 'Connected live to Member Gym Information, Floor Guidelines, Group Classes, and Checkout eligibility.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`rounded-lg border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
              isLiveFromFirestore
                ? 'border-[#065F46] bg-[#062E22] text-[#34D399]'
                : 'border-[#303030] bg-[#171717] text-[#B8B8B8]'
            }`}
          >
            {isLiveFromFirestore ? 'Live Firestore Sync' : 'Official Defaults'}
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

      {showHours && (
        <>
          {/* Quick Opening / Closing Window & Weekly Operating Days */}
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-3">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                  Standard Opening Hour
                </label>
                <input
                  type="time"
                  value={draft.defaultOpeningTime || '06:00'}
                  onChange={(e) => setDraft({ ...draft, defaultOpeningTime: e.target.value })}
                  className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white"
                />
              </div>
              <div className="lg:col-span-3">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                  Standard Closing Hour
                </label>
                <input
                  type="time"
                  value={draft.defaultClosingTime || '23:00'}
                  onChange={(e) => setDraft({ ...draft, defaultClosingTime: e.target.value })}
                  className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white"
                />
              </div>
              <div className="lg:col-span-6 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyDefaultTimesToDays(false)}
                  className="h-10 rounded-xl border border-[#2D2D2D] bg-[#161616] px-3.5 text-[11px] font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
                >
                  Apply to Mon–Sat
                </button>
                <button
                  type="button"
                  onClick={() => applyDefaultTimesToDays(true)}
                  className="h-10 rounded-xl border border-[#2D2D2D] bg-[#161616] px-3.5 text-[11px] font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
                >
                  Apply to All 7 Days
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] mb-2">
                Weekly Operating Days ({openDays.length} Days Open)
              </label>
              <div className="flex flex-wrap gap-2">
                {ALL_WEEKDAYS.map((day) => {
                  const active = openDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleOperatingDay(day)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                        active
                          ? 'border-[#DC2626] bg-[#1E0A0C] text-white'
                          : 'border-[#262626] bg-[#0B0B0B] text-[#7A7A7A] line-through'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              {OPERATING_DAY_ROWS.map((row) => {
                const isDayOpen = openDays.includes(row.day as WeekdayKey);
                return (
                  <div key={row.key}>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                      {row.day} {!isDayOpen && '(Marked Closed)'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      disabled={!isDayOpen}
                      value={isDayOpen ? draft.operatingHours[row.key] : 'Closed'}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          operatingHours: {
                            ...draft.operatingHours,
                            [row.key]: e.target.value,
                          },
                        })
                      }
                      className="h-10 w-full rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none disabled:opacity-50"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Holiday Closures */}
          <div className="space-y-3 border-t border-[#202020] pt-6">
            <div className="flex items-center gap-2">
              <CalendarOff className="h-4 w-4 text-[#EF3340]" />
              <h3 className="font-display text-base font-bold uppercase text-white">
                Holiday Closures
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
              <input
                type="date"
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
                className="sm:col-span-3 h-10 rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-white"
              />
              <input
                type="text"
                value={newHolidayTitle}
                onChange={(e) => setNewHolidayTitle(e.target.value)}
                placeholder="Holiday title (e.g. Diwali Closure)"
                maxLength={100}
                className="sm:col-span-4 h-10 rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-white"
              />
              <input
                type="text"
                value={newHolidayNote}
                onChange={(e) => setNewHolidayNote(e.target.value)}
                placeholder="Optional member note"
                maxLength={240}
                className="sm:col-span-3 h-10 rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-white"
              />
              <button
                type="button"
                onClick={addHolidayClosure}
                className="sm:col-span-2 inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-[#303030] bg-[#181818] px-3 font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Closure</span>
              </button>
            </div>
            {(draft.holidayClosures || []).length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {(draft.holidayClosures || []).map((holiday) => (
                  <div
                    key={holiday.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#2C2C2C] bg-[#0B0B0B] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {holiday.title} · <span className="text-[#EF3340]">{holiday.dateIso}</span>
                      </p>
                      {holiday.note && <p className="text-[#8E8E8E] mt-0.5">{holiday.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          holidayClosures: (prev.holidayClosures || []).filter(
                            (item) => item.id !== holiday.id
                          ),
                        }))
                      }
                      className="text-[#8E8E8E] hover:text-[#EF3340] cursor-pointer"
                      aria-label={`Remove ${holiday.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Special Opening Hours */}
          <div className="space-y-3 border-t border-[#202020] pt-6">
            <h3 className="font-display text-base font-bold uppercase text-white">
              Special Opening Hours &amp; Seasonal Timings
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
              <input
                type="text"
                value={newSpecialLabel}
                onChange={(e) => setNewSpecialLabel(e.target.value)}
                placeholder="Label (e.g. Republic Day Hours)"
                maxLength={100}
                className="sm:col-span-3 h-10 rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-white"
              />
              <input
                type="text"
                value={newSpecialRange}
                onChange={(e) => setNewSpecialRange(e.target.value)}
                placeholder="Date / Range (e.g. 26 Jan)"
                maxLength={80}
                className="sm:col-span-3 h-10 rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-white"
              />
              <input
                type="text"
                value={newSpecialHours}
                onChange={(e) => setNewSpecialHours(e.target.value)}
                placeholder="Hours (e.g. 7:00 AM – 1:00 PM)"
                maxLength={80}
                className="sm:col-span-3 h-10 rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-white"
              />
              <button
                type="button"
                onClick={addSpecialHoursEntry}
                className="sm:col-span-3 inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-[#303030] bg-[#181818] px-3 font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Special Timing</span>
              </button>
              <input
                type="text"
                value={newSpecialNote}
                onChange={(e) => setNewSpecialNote(e.target.value)}
                placeholder="Optional note (e.g. Morning batch only, no group classes)"
                maxLength={240}
                className="sm:col-span-12 h-9 rounded-xl border border-[#242424] bg-[#0B0B0B] px-3 text-white"
              />
            </div>
            {(draft.specialHours || []).length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {(draft.specialHours || []).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#2C2C2C] bg-[#0B0B0B] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {item.label} ({item.dateOrRange}) —{' '}
                        <span className="text-[#FACC15]">{item.hours}</span>
                      </p>
                      {item.note && <p className="text-[#8E8E8E] mt-0.5">{item.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          specialHours: (prev.specialHours || []).filter(
                            (entry) => entry.id !== item.id
                          ),
                        }))
                      }
                      className="text-[#8E8E8E] hover:text-[#EF3340] cursor-pointer"
                      aria-label={`Remove ${item.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Female-Specific / Ladies-Only Batch Timing */}
          <div className="space-y-4 border-t border-[#202020] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold uppercase text-white">
                  Female-Specific / Restricted Batch Timing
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

          <div className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-4 text-xs text-[#B8B8B8]">
            <span className="font-bold uppercase tracking-wider text-white">Live Website Summary: </span>
            <span>{formatOperatingHoursCompact(draft)}</span>
          </div>
        </>
      )}

      {showPolicies && (
        <>
          {/* Rules Header */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Rules Section Title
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
                Rules Section Subtitle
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

          {/* Membership Conditions & Group Classes */}
          <div className="space-y-4 border-t border-[#202020] pt-6">
            <h3 className="font-display text-base font-bold uppercase text-white">
              Membership Conditions &amp; Group Classes
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                  Membership Conditions &amp; Eligibility Notice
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
                  Displayed in Member Gym Information &amp; Group Class eligibility cards.
                </p>
              </div>
            </div>
          </div>

          {/* Cancellation Policy, Attendance Rules, Member Instructions, Facility Info */}
          <div className="space-y-4 border-t border-[#202020] pt-6">
            <h3 className="font-display text-base font-bold uppercase text-white">
              Policies, Instructions &amp; Facility Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                  Cancellation &amp; Freeze Policy
                </label>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={draft.cancellationPolicy || ''}
                  onChange={(e) => setDraft({ ...draft, cancellationPolicy: e.target.value })}
                  className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                  Attendance &amp; Check-In Rules
                </label>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={draft.attendanceRulesText || ''}
                  onChange={(e) => setDraft({ ...draft, attendanceRulesText: e.target.value })}
                  className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                  Member Instructions
                </label>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={draft.memberInstructions || ''}
                  onChange={(e) => setDraft({ ...draft, memberInstructions: e.target.value })}
                  className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                  General Facility Information
                </label>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={draft.generalFacilityInfo || ''}
                  onChange={(e) => setDraft({ ...draft, generalFacilityInfo: e.target.value })}
                  className="w-full rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Standard Gym Floor Guidelines */}
          <div className="space-y-4 border-t border-[#202020] pt-6">
            <h3 className="font-display text-base font-bold uppercase text-white">
              Gym Rules &amp; Floor Guidelines (One Rule Per Line)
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

          {/* Client App Download Link */}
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
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#202020] pt-4">
        <p className="text-[11px] text-[#7A7A7A]">
          {policies.updatedAtIso
            ? `Last published by ${policies.updatedByName || 'Staff'} on ${new Date(
                policies.updatedAtIso
              ).toLocaleString()}`
            : 'Ready to publish changes to live facility settings.'}
        </p>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-[#E11D2E] px-6 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
        >
          {saving
            ? 'Saving Changes...'
            : mode === 'hours'
            ? 'Publish Operating Hours'
            : 'Publish Gym Policies'}
        </button>
      </div>
    </form>
  );
};
