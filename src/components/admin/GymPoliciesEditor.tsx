import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CalendarOff,
  CheckCircle2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { CustomDatePicker } from '../ui/CustomDatePicker';
import { CustomTimePicker } from '../ui/CustomTimePicker';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { DEFAULT_GYM_POLICIES, OPERATING_DAY_ROWS } from '../../data/gymPolicies';
import { useManagedMembershipPlans } from '../../lib/managedPlansUtils';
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
  const shouldReduceMotion = useReducedMotion();
  const { user, profile, isDemoOverride, staffPermissions } = useAuth();
  const { policies, isLiveFromFirestore, savePolicies } = useGymPolicies();
  const { effectivePlans } = useManagedMembershipPlans();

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

    setSaving(true);
    try {
      const actorName = profile?.displayName || user?.displayName || 'Authorized Staff';
      await savePolicies(
        {
          ...draft,
          clientApp: draft.clientApp || DEFAULT_GYM_POLICIES.clientApp,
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
      className="rounded-xl border border-[#262626] bg-[#161616] p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#242424] pb-4">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-white">
            {mode === 'hours'
              ? 'Operating Hours, Weekly Days & Holiday Closures'
              : 'Gym Policies, Rules & Floor Guidelines'}
          </h2>
          <p className="mt-1 text-xs text-[#A3A3A3]">
            {mode === 'hours'
              ? 'Displayed consistently across the Website Contact page, Opening Hours grid, Footer, and Member Portal.'
              : 'Connected live to Member Gym Information, Floor Guidelines, Group Classes, and Checkout eligibility.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-lg border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] ${
              isLiveFromFirestore
                ? 'border-[#2E2E2E] bg-[#121212] text-[#D4D4D4]'
                : 'border-[#262626] bg-[#121212] text-[#A3A3A3]'
            }`}
          >
            {isLiveFromFirestore ? 'Live Firestore Sync' : 'Official Defaults'}
          </span>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#121212] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Load Defaults</span>
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {statusMsg && (
          <motion.div
            key="policies-status-msg"
            initial={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
            }
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
            }
          >
            <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-800/60 bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-300">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={1.75} />
                <span className="leading-snug">{statusMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusMsg('')}
                aria-label="Dismiss message"
                className="shrink-0 text-emerald-400/70 hover:text-emerald-200 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {errorMsg && (
          <motion.div
            key="policies-error-msg"
            initial={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
            }
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
            }
          >
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]">
              <span className="leading-snug">{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg('')}
                aria-label="Dismiss error"
                className="shrink-0 text-[#FCA5A5]/70 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {showHours && (
        <>
          {/* Quick Opening / Closing Window & Weekly Operating Days */}
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-3">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                  Standard Opening Hour
                </label>
                <CustomTimePicker
                  value={draft.defaultOpeningTime || '06:00'}
                  onChange={(val) => setDraft({ ...draft, defaultOpeningTime: val })}
                  ariaLabel="Standard opening hour"
                />
              </div>
              <div className="lg:col-span-3">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
                  Standard Closing Hour
                </label>
                <CustomTimePicker
                  value={draft.defaultClosingTime || '23:00'}
                  onChange={(val) => setDraft({ ...draft, defaultClosingTime: val })}
                  ariaLabel="Standard closing hour"
                />
              </div>
              <div className="lg:col-span-6 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyDefaultTimesToDays(false)}
                  className="h-9 rounded-lg border border-[#2D2D2D] bg-[#161616] px-3.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:border-[#444444] transition-colors cursor-pointer"
                >
                  Apply to Mon–Sat
                </button>
                <button
                  type="button"
                  onClick={() => applyDefaultTimesToDays(true)}
                  className="h-9 rounded-lg border border-[#2D2D2D] bg-[#161616] px-3.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:border-[#444444] transition-colors cursor-pointer"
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
          <div className="space-y-3 border-t border-[#242424] pt-5">
            <div className="flex items-center gap-2">
              <CalendarOff className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <h3 className="text-[13px] font-semibold tracking-tight text-white">
                Holiday Closures
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-center">
              <div className="sm:col-span-3">
                <CustomDatePicker
                  value={newHolidayDate}
                  onChange={setNewHolidayDate}
                  ariaLabel="Holiday closure date"
                  allowClear
                />
              </div>
              <input
                type="text"
                value={newHolidayTitle}
                onChange={(e) => setNewHolidayTitle(e.target.value)}
                placeholder="Holiday title (e.g. Diwali Closure)"
                maxLength={100}
                className="sm:col-span-4 h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
              />
              <input
                type="text"
                value={newHolidayNote}
                onChange={(e) => setNewHolidayNote(e.target.value)}
                placeholder="Optional member note"
                maxLength={240}
                className="sm:col-span-3 h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
              />
              <button
                type="button"
                onClick={addHolidayClosure}
                className="sm:col-span-2 inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-[#2E2E2E] bg-[#161616] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:border-[#444444] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Closure</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 empty:hidden">
              <AnimatePresence initial={false}>
                {(draft.holidayClosures || []).map((holiday) => (
                  <motion.div
                    key={holiday.id}
                    layout
                    initial={
                      shouldReduceMotion
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.96, y: -4 }
                    }
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.95, y: -4 }
                    }
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                    }
                    className="flex items-start justify-between gap-3 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">
                        {holiday.title} ·{' '}
                        <span className="text-[#EF4444] tabular-nums">{holiday.dateIso}</span>
                      </p>
                      {holiday.note && <p className="text-[#A3A3A3] mt-0.5">{holiday.note}</p>}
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
                      className="shrink-0 text-[#8A8A8A] hover:text-[#EF4444] transition-colors cursor-pointer"
                      aria-label={`Remove ${holiday.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Special Opening Hours */}
          <div className="space-y-3 border-t border-[#242424] pt-5">
            <h3 className="text-[13px] font-semibold tracking-tight text-white">
              Special Opening Hours &amp; Seasonal Timings
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
              <input
                type="text"
                value={newSpecialLabel}
                onChange={(e) => setNewSpecialLabel(e.target.value)}
                placeholder="Label (e.g. Republic Day Hours)"
                maxLength={100}
                className="sm:col-span-3 h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
              />
              <input
                type="text"
                value={newSpecialRange}
                onChange={(e) => setNewSpecialRange(e.target.value)}
                placeholder="Date / Range (e.g. 26 Jan)"
                maxLength={80}
                className="sm:col-span-3 h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
              />
              <input
                type="text"
                value={newSpecialHours}
                onChange={(e) => setNewSpecialHours(e.target.value)}
                placeholder="Hours (e.g. 7:00 AM – 1:00 PM)"
                maxLength={80}
                className="sm:col-span-3 h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
              />
              <button
                type="button"
                onClick={addSpecialHoursEntry}
                className="sm:col-span-3 inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-[#2E2E2E] bg-[#161616] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:border-[#444444] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Add Special Timing</span>
              </button>
              <input
                type="text"
                value={newSpecialNote}
                onChange={(e) => setNewSpecialNote(e.target.value)}
                placeholder="Optional note (e.g. Morning batch only, no group classes)"
                maxLength={240}
                className="sm:col-span-12 h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 empty:hidden">
              <AnimatePresence initial={false}>
                {(draft.specialHours || []).map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={
                      shouldReduceMotion
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.96, y: -4 }
                    }
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.95, y: -4 }
                    }
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                    }
                    className="flex items-start justify-between gap-3 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">
                        {item.label} ({item.dateOrRange}) —{' '}
                        <span className="text-[#D4D4D4] tabular-nums">{item.hours}</span>
                      </p>
                      {item.note && <p className="text-[#A3A3A3] mt-0.5">{item.note}</p>}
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
                      className="shrink-0 text-[#8A8A8A] hover:text-[#EF4444] transition-colors cursor-pointer"
                      aria-label={`Remove ${item.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Female-Specific / Ladies-Only Batch Timing */}
          <div className="space-y-4 border-t border-[#202020] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[13px] font-semibold tracking-tight text-white">
                  Female-Specific / Restricted Batch Timing
                </h3>
                <p className="text-[11px] text-[#8E8E8E]">
                  Applies strictly to selected discounted plans — NOT to general memberships.
                </p>
              </div>
              <CustomCheckbox
                checked={draft.ladiesRestriction.enabled}
                onChange={(checked) =>
                  setDraft({
                    ...draft,
                    ladiesRestriction: {
                      ...draft.ladiesRestriction,
                      enabled: checked,
                    },
                  })
                }
                label="Enforce Time Window Restriction"
              />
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
                {effectivePlans.map((plan) => {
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
            <h3 className="text-[13px] font-semibold tracking-tight text-white">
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
            <h3 className="text-[13px] font-semibold tracking-tight text-white">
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
            <h3 className="text-[13px] font-semibold tracking-tight text-white">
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
          className="inline-flex h-9 items-center justify-center rounded-lg bg-[#DC2626] px-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer disabled:opacity-50"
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
