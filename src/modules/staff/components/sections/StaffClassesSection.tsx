/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Globe,
  History,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { CustomCheckbox } from '../../../../components/ui/CustomCheckbox';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import {
  SAMPLE_SCHEDULE_SESSIONS,
  SCHEDULE_CHANGE_EVENT,
  getStoredScheduleSessions,
  parseScheduleCapacity,
  saveStoredScheduleSessions,
} from '../../../../data/scheduleData';
import {
  ClassEngineStateResponse,
  fetchClassWaitlistState,
  formatPromotionCountdown,
  leaveClassWaitlistApi,
  setGlobalPromotionConfigApi,
  staffCancelEntireClassApi,
  staffUpdateClassSettingsApi,
  syncScheduleAndBookingsWithServer,
} from '../../../../lib/classWaitlistService';
import {
  ClassLiveSummary,
  ClassPromotionHistoryRecord,
  ScheduleSession,
} from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffClassesSectionProps extends StaffPortalSharedProps {
  onCancelBooking: (bookingId: string, classId?: string) => Promise<void>;
  onAddScheduleClass?: (session: ScheduleSession) => Promise<void>;
  onRemoveScheduleClass?: (session: ScheduleSession) => Promise<void>;
  onResetScheduleClasses?: () => Promise<void>;
  onUpdateScheduleClass?: (session: ScheduleSession) => Promise<void>;
  onCancelEntireClassInDb?: (classId: string) => Promise<void>;
}

export const StaffClassesSection: React.FC<StaffClassesSectionProps> = ({
  staffRole,
  currentStaffUid,
  currentStaffName,
  staffPermissions,
  classBookings,
  scheduleSessions,
  onCancelBooking,
  onAddScheduleClass,
  onRemoveScheduleClass,
  onResetScheduleClasses,
  onUpdateScheduleClass,
  onCancelEntireClassInDb,
  onSetStatus,
  onSetError,
}) => {
  const [classes, setClasses] = useState<ScheduleSession[]>(() =>
    scheduleSessions.length > 0 ? scheduleSessions : getStoredScheduleSessions()
  );
  const [dayFilter, setDayFilter] = useState('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingClassSession, setEditingClassSession] = useState<ScheduleSession | null>(null);
  const [classToRemove, setClassToRemove] = useState<ScheduleSession | null>(null);
  const [classToCancelSession, setClassToCancelSession] = useState<ScheduleSession | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [inspectedClassId, setInspectedClassId] = useState<string | null>(null);

  // Live Waitlist & Promotion Engine State
  const [classSummaries, setClassSummaries] = useState<ClassLiveSummary[]>([]);
  const [promotionHistory, setPromotionHistory] = useState<ClassPromotionHistoryRecord[]>([]);
  const [globalWindowInput, setGlobalWindowInput] = useState<string>('900');
  const [globalWindowSynced, setGlobalWindowSynced] = useState<boolean>(false);
  const [globalSaving, setGlobalSaving] = useState<boolean>(false);
  const [engineNowMs, setEngineNowMs] = useState<number>(() => Date.now());
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);

  // Per-class edit capacity & promotion window controls inside Queue & Settings modal
  const [editCapacityInput, setEditCapacityInput] = useState<string>('20');
  const [editWindowSecondsInput, setEditWindowSecondsInput] = useState<string>('900');
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Form fields for adding a class
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ScheduleSession['category']>('Conditioning');
  const [newDay, setNewDay] = useState<ScheduleSession['day']>('Monday');
  const [newTimeLabel, setNewTimeLabel] = useState('6:30 PM – 7:30 PM');
  const [newCoach, setNewCoach] = useState('Certified Coach');
  const [newDuration, setNewDuration] = useState('60 min');
  const [newCapacity, setNewCapacity] = useState('20');
  const [newPromoWindowSeconds, setNewPromoWindowSeconds] = useState('900');
  const [newDescription, setNewDescription] = useState('');
  const [newPublicVisible, setNewPublicVisible] = useState(true);

  useEffect(() => {
    if (scheduleSessions.length > 0) {
      setClasses(scheduleSessions);
    }
  }, [scheduleSessions]);

  // Sync with cross-tab / cross-component schedule events
  useEffect(() => {
    const handleScheduleChange = (e: Event) => {
      const customEvent = e as CustomEvent<ScheduleSession[]>;
      if (customEvent.detail) {
        setClasses(customEvent.detail);
      }
    };
    window.addEventListener(SCHEDULE_CHANGE_EVENT, handleScheduleChange);
    return () => window.removeEventListener(SCHEDULE_CHANGE_EVENT, handleScheduleChange);
  }, []);

  const applyEngineState = (state: ClassEngineStateResponse | null) => {
    if (!state) return;
    setServerOffsetMs(state.serverNowMs - Date.now());
    setClassSummaries(state.classes || []);
    setPromotionHistory(state.promotionHistory || []);
    if (!globalWindowSynced && typeof state.globalPromotionWindowSeconds === 'number') {
      setGlobalWindowInput(String(state.globalPromotionWindowSeconds));
      setGlobalWindowSynced(true);
    }
  };

  useEffect(() => {
    let active = true;
    const doSync = async () => {
      const state = await syncScheduleAndBookingsWithServer({
        sessions: classes,
        bookings: classBookings,
      });
      if (active) applyEngineState(state);
    };
    void doSync();

    const poll = setInterval(async () => {
      const state = await fetchClassWaitlistState();
      if (active) applyEngineState(state);
    }, 4000);

    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [classes, classBookings]);

  const hasActivePromotedOffer = classSummaries.some((c) => Boolean(c.activePromotion));
  useEffect(() => {
    if (!hasActivePromotedOffer) return;
    const ticker = setInterval(() => {
      setEngineNowMs(Date.now());
    }, 1000);
    return () => clearInterval(ticker);
  }, [hasActivePromotedOffer]);

  const refreshEngineNow = async () => {
    const state = await fetchClassWaitlistState();
    applyEngineState(state);
  };

  const days = ['All', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const normalizedCoachName = (currentStaffName || '').trim().toLowerCase();
  const visibleClasses =
    staffRole === 'trainer'
      ? classes.filter((c) => {
          const lbl = (c.trainerLabel || '').trim().toLowerCase();
          return (
            Boolean(normalizedCoachName) &&
            (lbl.includes(normalizedCoachName) || normalizedCoachName.includes(lbl))
          );
        })
      : classes;
  const filteredClasses = visibleClasses.filter((c) => dayFilter === 'All' || c.day === dayFilter);

  const inspectedSummary = inspectedClassId
    ? classSummaries.find((sum) => sum.classId === inspectedClassId) || null
    : null;
  const inspectedSession = inspectedClassId
    ? classes.find((c) => c.id === inspectedClassId) || null
    : null;

  useEffect(() => {
    if (inspectedSummary) {
      setEditCapacityInput(String(inspectedSummary.maxCapacity));
      setEditWindowSecondsInput(String(inspectedSummary.promotionWindowSeconds));
    } else if (inspectedSession) {
      setEditCapacityInput(
        String(parseScheduleCapacity(inspectedSession.sampleCapacityLabel, inspectedSession.maxCapacity))
      );
      setEditWindowSecondsInput(String(inspectedSession.promotionWindowSeconds || 900));
    }
  }, [inspectedClassId]);

  const openCreateClassModal = () => {
    setEditingClassSession(null);
    setNewTitle('');
    setNewCategory('Conditioning');
    setNewDay('Monday');
    setNewTimeLabel('6:30 PM – 7:30 PM');
    setNewCoach('Certified Coach');
    setNewDuration('60 min');
    setNewCapacity('20');
    setNewPromoWindowSeconds('900');
    setNewDescription('');
    setNewPublicVisible(true);
    setCreateOpen(true);
  };

  const openEditClassModal = (cls: ScheduleSession) => {
    const live = classSummaries.find((s) => s.classId === cls.id);
    const maxCap = live?.maxCapacity ?? parseScheduleCapacity(cls.sampleCapacityLabel, cls.maxCapacity);
    const promoWin = live?.promotionWindowSeconds ?? cls.promotionWindowSeconds ?? 900;
    setEditingClassSession(cls);
    setNewTitle(cls.className);
    setNewCategory(cls.category);
    setNewDay(cls.day);
    setNewTimeLabel(cls.slotLabel);
    setNewCoach(cls.trainerLabel);
    setNewDuration(cls.durationLabel);
    setNewCapacity(String(maxCap));
    setNewPromoWindowSeconds(String(promoWin));
    setNewDescription(cls.description || '');
    setNewPublicVisible(cls.publicVisible !== false);
    setCreateOpen(true);
  };

  const handleSaveClassForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffPermissions.manageClasses) {
      onSetError('Your role does not currently include class schedule management permission.');
      return;
    }
    if (!newTitle.trim() || !newTimeLabel.trim()) {
      onSetError('Please enter both a class title and time slot.');
      return;
    }
    const parsedCap = Math.max(1, Number.parseInt(newCapacity, 10) || 20);
    const parsedWin = Math.max(10, Number.parseInt(newPromoWindowSeconds, 10) || 900);

    if (editingClassSession) {
      const updatedSession: ScheduleSession = {
        ...editingClassSession,
        className: newTitle.trim(),
        category: newCategory,
        day: newDay,
        slotLabel: newTimeLabel.trim(),
        trainerLabel: newCoach.trim() || 'Gym Revolution Staff',
        durationLabel: newDuration.trim() || '60 min',
        sampleCapacityLabel: `${parsedCap} spots`,
        maxCapacity: parsedCap,
        promotionWindowSeconds: parsedWin,
        description:
          newDescription.trim() || 'High-energy studio fitness session at Gym Revolution.',
        publicVisible: newPublicVisible,
      };
      const nextClasses = classes.map((c) => (c.id === updatedSession.id ? updatedSession : c));
      setClasses(nextClasses);
      saveStoredScheduleSessions(nextClasses);
      if (onUpdateScheduleClass) {
        await onUpdateScheduleClass(updatedSession);
      }
      await staffUpdateClassSettingsApi({
        classId: updatedSession.id,
        maxCapacity: parsedCap,
        promotionWindowSeconds: parsedWin,
        actorUid: currentStaffUid,
        actorRole: staffRole,
      });
      setCreateOpen(false);
      setEditingClassSession(null);
      onSetStatus(`Updated "${updatedSession.className}" (${updatedSession.day} · ${updatedSession.slotLabel}).`);
      await refreshEngineNow();
      return;
    }

    const item: ScheduleSession = {
      id: `cls_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      className: newTitle.trim(),
      category: newCategory,
      day: newDay,
      slotLabel: newTimeLabel.trim(),
      trainerLabel: newCoach.trim() || 'Gym Revolution Staff',
      durationLabel: newDuration.trim() || '60 min',
      sampleCapacityLabel: `${parsedCap} spots`,
      maxCapacity: parsedCap,
      promotionWindowSeconds: parsedWin,
      status: 'active',
      description: newDescription.trim() || 'High-energy studio fitness session at Gym Revolution.',
      isSample: false,
      publicVisible: newPublicVisible,
    };

    if (onAddScheduleClass) {
      await onAddScheduleClass(item);
    } else {
      const updated = [item, ...classes];
      setClasses(updated);
      saveStoredScheduleSessions(updated);
      onSetStatus(`Added "${item.className}" to the ${item.day} schedule.`);
    }
    setCreateOpen(false);
    setNewTitle('');
    setNewDescription('');
    setNewPublicVisible(true);
    await refreshEngineNow();
  };

  const handleTogglePublicVisible = async (cls: ScheduleSession) => {
    if (!staffPermissions.manageClasses) return;
    const nextVisible = cls.publicVisible === false;
    const updatedSession: ScheduleSession = { ...cls, publicVisible: nextVisible };
    const nextClasses = classes.map((c) => (c.id === cls.id ? updatedSession : c));
    setClasses(nextClasses);
    saveStoredScheduleSessions(nextClasses);
    if (onUpdateScheduleClass) {
      await onUpdateScheduleClass(updatedSession);
    }
    onSetStatus(
      nextVisible
        ? `"${cls.className}" (${cls.day}) is now visible on the public website schedule.`
        : `"${cls.className}" (${cls.day}) hidden from the public website schedule.`
    );
  };

  const handleConfirmRemoveClass = async () => {
    if (!classToRemove) return;
    if (!staffPermissions.manageClasses) {
      onSetError('Your role does not currently include class schedule management permission.');
      setClassToRemove(null);
      return;
    }
    const target = classToRemove;
    setClassToRemove(null);
    if (onRemoveScheduleClass) {
      await onRemoveScheduleClass(target);
    } else {
      const updated = classes.filter((c) => c.id !== target.id);
      setClasses(updated);
      saveStoredScheduleSessions(updated);
      onSetStatus(`Removed "${target.className}" from the ${target.day} schedule.`);
    }
    await refreshEngineNow();
  };

  const handleConfirmCancelEntireClass = async () => {
    if (!classToCancelSession) return;
    if (!staffPermissions.manageClasses) {
      onSetError('Your role does not currently include class schedule management permission.');
      setClassToCancelSession(null);
      return;
    }
    const target = classToCancelSession;
    setClassToCancelSession(null);
    const res = await staffCancelEntireClassApi({
      classId: target.id,
      reason: cancelReason.trim() || undefined,
      actorUid: currentStaffUid,
      actorRole: staffRole,
    });
    setCancelReason('');
    if (!res.success) {
      onSetError(res.error || 'Unable to cancel class.');
      return;
    }
    const nextClasses = classes.map((c) =>
      c.id === target.id ? { ...c, status: 'cancelled' as const } : c
    );
    setClasses(nextClasses);
    saveStoredScheduleSessions(nextClasses);
    if (onCancelEntireClassInDb) {
      await onCancelEntireClassInDb(target.id);
    }
    onSetStatus(
      `Cancelled "${target.className}". ${res.cancelledBookingsCount || 0} booking(s) and ${res.cancelledWaitlistCount || 0} waitlist entry(s) were cancelled and members notified.`
    );
    await refreshEngineNow();
  };

  const handleReopenClass = async (cls: ScheduleSession) => {
    if (!staffPermissions.manageClasses) return;
    const res = await staffUpdateClassSettingsApi({
      classId: cls.id,
      status: 'active',
      actorUid: currentStaffUid,
      actorRole: staffRole,
    });
    if (!res.success) {
      onSetError(res.error || 'Unable to reopen class.');
      return;
    }
    const reopenedSession: ScheduleSession = { ...cls, status: 'active' };
    const nextClasses = classes.map((c) => (c.id === cls.id ? reopenedSession : c));
    setClasses(nextClasses);
    saveStoredScheduleSessions(nextClasses);
    if (onUpdateScheduleClass) {
      await onUpdateScheduleClass(reopenedSession);
    }
    onSetStatus(`Reopened "${cls.className}" for bookings.`);
    await refreshEngineNow();
  };

  const handleSaveClassSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedClassId || !staffPermissions.manageClasses) return;
    const cap = Math.max(1, Number.parseInt(editCapacityInput, 10) || 1);
    const win = Math.max(5, Number.parseInt(editWindowSecondsInput, 10) || 900);
    setSettingsSaving(true);
    try {
      const res = await staffUpdateClassSettingsApi({
        classId: inspectedClassId,
        maxCapacity: cap,
        promotionWindowSeconds: win,
        actorUid: currentStaffUid,
        actorRole: staffRole,
      });
      if (!res.success) {
        onSetError(res.error || 'Unable to update class settings.');
        return;
      }
      let updatedSession: ScheduleSession | null = null;
      const nextClasses = classes.map((c) => {
        if (c.id !== inspectedClassId) return c;
        updatedSession = {
          ...c,
          maxCapacity: cap,
          promotionWindowSeconds: win,
          sampleCapacityLabel: `${cap} spots`,
        };
        return updatedSession;
      });
      setClasses(nextClasses);
      saveStoredScheduleSessions(nextClasses);
      if (updatedSession && onUpdateScheduleClass) {
        await onUpdateScheduleClass(updatedSession);
      }
      const promotedCount = res.promotedEntries?.length || 0;
      onSetStatus(
        promotedCount > 0
          ? `Updated capacity (${cap}) & window (${win}s). Automatically promoted ${promotedCount} member(s) from the waitlist!`
          : `Updated capacity (${cap} spots) and promotion window (${win}s).`
      );
      await refreshEngineNow();
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleSaveGlobalPromotionWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffPermissions.manageClasses) return;
    const win = Math.max(10, Math.min(86400, Number.parseInt(globalWindowInput, 10) || 900));
    setGlobalSaving(true);
    try {
      const res = await setGlobalPromotionConfigApi(win, {
        actorUid: currentStaffUid,
        actorRole: staffRole,
      });
      if (!res.success) {
        onSetError(res.error || 'Unable to update default promotion acceptance window.');
        return;
      }
      setGlobalWindowInput(String(res.globalPromotionWindowSeconds || win));
      onSetStatus(`Default promotion acceptance window set to ${win} seconds.`);
      await refreshEngineNow();
    } finally {
      setGlobalSaving(false);
    }
  };

  const handleRemoveWaitlistMember = async (classId: string, uid: string, entryId: string) => {
    if (!staffPermissions.manageClasses) return;
    const res = await leaveClassWaitlistApi({ classId, uid, entryId });
    if (res.success) {
      onSetStatus(
        res.wasPromoted
          ? 'Removed active promotion offer and promoted next waitlisted member.'
          : 'Removed member from waitlist queue and updated positions.'
      );
      await refreshEngineNow();
    }
  };

  const handleResetToDefaultSchedule = async () => {
    if (!staffPermissions.manageClasses) {
      onSetError('Your role does not currently include class schedule management permission.');
      return;
    }
    if (onResetScheduleClasses) {
      await onResetScheduleClasses();
    } else {
      setClasses(SAMPLE_SCHEDULE_SESSIONS);
      saveStoredScheduleSessions(SAMPLE_SCHEDULE_SESSIONS);
      onSetStatus('Reset schedule back to official standard sessions.');
    }
    await refreshEngineNow();
  };

  // Merge Firestore reservations + server-confirmed reservations for accurate Staff table
  const mergedBookings = (() => {
    const map = new Map<
      string,
      {
        bookingId: string;
        classId?: string;
        classTitle: string;
        memberName: string;
        dayLabel: string;
        slotLabel: string;
        status: string;
      }
    >();
    classBookings.forEach((b) => {
      map.set(b.bookingId, {
        bookingId: b.bookingId,
        classId: b.classId,
        classTitle: b.classTitle,
        memberName: b.memberName,
        dayLabel: b.dayLabel,
        slotLabel: b.slotLabel,
        status: b.status,
      });
    });
    classSummaries.forEach((sum) => {
      sum.confirmedBookings.forEach((cb) => {
        if (!map.has(cb.bookingId)) {
          map.set(cb.bookingId, {
            bookingId: cb.bookingId,
            classId: sum.classId,
            classTitle: sum.className,
            memberName: cb.memberName,
            dayLabel: sum.day,
            slotLabel: sum.slotLabel,
            status: 'booked',
          });
        }
      });
    });
    return Array.from(map.values());
  })();

  const shouldReduceMotion = useReducedMotion();
  const activeClassesCount = classes.filter((c) => (c.status || 'active') !== 'cancelled').length;
  const todaysClassesCount = classes.filter(
    (c) =>
      c.day ===
        ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
          new Date().getDay()
        ] && (c.status || 'active') !== 'cancelled'
  ).length;
  const totalBookingsCount = mergedBookings.filter((b) => b.status === 'booked').length;
  const fullClassesCount = classes.filter((c) => {
    const live = classSummaries.find((s) => s.classId === c.id);
    const fallbackEnrolled = classBookings.filter(
      (b) => b.status === 'booked' && (b.classId === c.id || b.classTitle === c.className)
    ).length;
    const maxCap = live?.maxCapacity ?? parseScheduleCapacity(c.sampleCapacityLabel, c.maxCapacity);
    const confirmed = live ? live.confirmedCount : fallbackEnrolled;
    return confirmed >= maxCap && (c.status || 'active') !== 'cancelled';
  }).length;

  return (
    <div className="space-y-5">
      {/* Header Strip */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Group Classes &amp; Studio Schedule</span>
          </h2>
          <p className="text-xs text-[#A3A3A3]">
            Enforce class capacity, inspect FIFO waitlists, configure promotion acceptance windows, and manage cancellations.
          </p>
        </div>

        {staffPermissions.manageClasses && (
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={handleSaveGlobalPromotionWindow}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#262626] bg-[#121212] px-2.5"
            >
              <label
                htmlFor="global-promo-window"
                className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373] whitespace-nowrap"
              >
                Offer Window (s)
              </label>
              <input
                id="global-promo-window"
                type="number"
                min={10}
                max={86400}
                value={globalWindowInput}
                onChange={(e) => setGlobalWindowInput(e.target.value)}
                className="w-16 h-6 rounded border border-[#2A2A2A] bg-[#0F0F0F] px-2 text-xs text-white tabular-nums focus:border-[#DC2626] focus:outline-none"
              />
              <button
                type="submit"
                disabled={globalSaving}
                className="h-6 rounded bg-[#222222] px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] transition-colors hover:bg-[#2E2E2E] hover:text-white cursor-pointer disabled:opacity-50"
              >
                {globalSaving ? 'Saving' : 'Save'}
              </button>
            </form>
            <button
              type="button"
              onClick={handleResetToDefaultSchedule}
              title="Reset to default schedule"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={openCreateClassModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Add Class Slot</span>
            </button>
          </div>
        )}
      </div>

      {/* Class Overview KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
        <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
              Active Classes
            </p>
            <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
              {activeClassesCount}
            </p>
          </div>
          <Calendar className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </div>

        <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
              Today&apos;s Classes
            </p>
            <p
              className={`text-[20px] leading-tight font-semibold tabular-nums ${
                todaysClassesCount > 0 ? 'text-[#10B981]' : 'text-white'
              }`}
            >
              {todaysClassesCount}
            </p>
          </div>
          <Clock className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </div>

        <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
              Total Bookings
            </p>
            <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
              {totalBookingsCount}
            </p>
          </div>
          <Users className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </div>

        <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
              Classes at Capacity
            </p>
            <p
              className={`text-[20px] leading-tight font-semibold tabular-nums ${
                fullClassesCount > 0 ? 'text-[#F59E0B]' : 'text-white'
              }`}
            >
              {fullClassesCount}
            </p>
          </div>
          <AlertTriangle className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </div>
      </div>

      {/* Day Filter Toolbar */}
      <div
        role="tablist"
        aria-label="Filter classes by day"
        className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#262626] bg-[#121212] p-1"
      >
        {days.map((d) => {
          const active = dayFilter === d;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setDayFilter(d)}
              className={`relative rounded-lg px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="training-classes-day-pill"
                  className="absolute inset-0 bg-[#DC2626]"
                  style={{ borderRadius: 8 }}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                  }
                />
              )}
              <span className="relative z-10">{d}</span>
            </button>
          );
        })}
      </div>

      {/* Class Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredClasses.length === 0 ? (
          <div className="col-span-full rounded-xl border border-[#262626] bg-[#161616] p-8 text-center text-[#737373] text-xs">
            No classes scheduled for {dayFilter}. Use the &quot;Add Class Slot&quot; button above to schedule a new class.
          </div>
        ) : (
          filteredClasses.map((cls) => {
            const live = classSummaries.find((s) => s.classId === cls.id);
            const fallbackEnrolled = classBookings.filter(
              (b) =>
                b.status === 'booked' &&
                (b.classId === cls.id || (b.classTitle === cls.className && b.dayLabel === cls.day))
            ).length;
            const maxCap = live?.maxCapacity ?? parseScheduleCapacity(cls.sampleCapacityLabel, cls.maxCapacity);
            const confirmedCount = live ? live.confirmedCount : fallbackEnrolled;
            const waitlistCount = live?.waitlistCount ?? 0;
            const reservedCount = live?.reservedPromotionCount ?? 0;
            const isCancelled = (live?.status ?? cls.status) === 'cancelled';
            const activePromo = live?.activePromotion || null;

            return (
              <div
                key={cls.id}
                className={`rounded-xl border p-5 space-y-3 flex flex-col justify-between transition-colors ${
                  isCancelled
                    ? 'border-[#3E1A1E] bg-[#120B0C]'
                    : 'border-[#262626] bg-[#161616] hover:border-[#343434]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                      {cls.day} &middot; {cls.category}
                    </span>
                    {isCancelled ? (
                      <span className="rounded border border-[#5C1A20] bg-[#1C0A0C] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FCA5A5]">
                        Cancelled
                      </span>
                    ) : confirmedCount + reservedCount >= maxCap ? (
                      <span className="rounded border border-[#4B3714] bg-[#1B1306] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FCD34D]">
                        Full
                      </span>
                    ) : (
                      <span className="rounded border border-[#164E35] bg-[#0B2218] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6EE7B7]">
                        Open
                      </span>
                    )}
                  </div>
                  <h3 className="text-[15px] font-semibold tracking-tight text-white">{cls.className}</h3>
                  <div className="flex items-center gap-2 text-xs text-[#A3A3A3]">
                    <Clock className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                    <span className="text-[#E5E5E5] tabular-nums">{cls.slotLabel}</span>
                  </div>
                  <p className="text-xs text-[#A3A3A3]">
                    Lead: {cls.trainerLabel} &middot; {cls.durationLabel}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                        cls.publicVisible === false
                          ? 'border-[#262626] bg-[#121212] text-[#A3A3A3]'
                          : 'border-[#262626] bg-[#121212] text-[#D4D4D4]'
                      }`}
                    >
                      <Globe className="h-3 w-3 text-[#737373]" strokeWidth={1.75} />
                      <span>{cls.publicVisible === false ? 'Hidden on Website' : 'On Public Schedule'}</span>
                    </span>
                  </div>
                  {activePromo && (
                    <div className="rounded-lg border border-[#4B3714] bg-[#1A1205] px-2.5 py-1.5 text-xs text-[#FDE68A] flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Sparkles className="h-3 w-3 text-[#F59E0B] shrink-0" strokeWidth={1.75} />
                        <span className="truncate">Offer: {activePromo.memberName}</span>
                      </span>
                      <span className="font-mono font-semibold text-white tabular-nums shrink-0">
                        {formatPromotionCountdown(activePromo.offerExpiresAtMs, engineNowMs + serverOffsetMs)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="border-t border-[#262626] pt-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-[#D4D4D4] tabular-nums">
                      <Users className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                      <strong className="text-white">{confirmedCount}</strong> / {maxCap} booked
                    </span>
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        waitlistCount > 0 ? 'text-[#F59E0B]' : 'text-[#737373]'
                      }`}
                    >
                      {waitlistCount} waitlisted
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setInspectedClassId(cls.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5E5E5] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                    >
                      <Settings className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                      <span>Queue &amp; Settings</span>
                    </button>

                    {staffPermissions.manageClasses && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditClassModal(cls)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5E5E5] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                        >
                          <span>Edit Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTogglePublicVisible(cls)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                        >
                          {cls.publicVisible === false ? (
                            <Eye className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                          ) : (
                            <EyeOff className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                          )}
                          <span>{cls.publicVisible === false ? 'Show Live' : 'Hide Live'}</span>
                        </button>
                        {isCancelled ? (
                          <button
                            type="button"
                            onClick={() => void handleReopenClass(cls)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#164E35] bg-[#0B2218] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6EE7B7] hover:bg-[#113324] cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                            <span>Reopen</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setClassToCancelSession(cls)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4] transition-colors hover:border-[#F59E0B]/60 hover:text-[#FCD34D] cursor-pointer"
                          >
                            <XCircle className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                            <span>Cancel Class</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setClassToRemove(cls)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4] transition-colors hover:border-[#DC2626] hover:text-[#FCA5A5] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                          <span>Remove</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Live Member Class Reservations Table (Hidden from Trainers unless managing classes) */}
      {(staffRole !== 'trainer' || staffPermissions.manageClasses) && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Member Class Reservations ({mergedBookings.length})</span>
          </h3>

          {mergedBookings.length === 0 ? (
            <p className="text-xs text-[#737373]">No member class reservations recorded yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                    <th className="py-2.5 px-4">Class</th>
                    <th className="py-2.5 px-4">Member</th>
                    <th className="py-2.5 px-4">Day &amp; Slot</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]/70">
                  {mergedBookings.map((booking) => (
                    <tr key={booking.bookingId} className="hover:bg-[#181818]">
                      <td className="py-2.5 px-4 font-semibold text-white">{booking.classTitle}</td>
                      <td className="py-2.5 px-4 text-[#D4D4D4]">{booking.memberName}</td>
                      <td className="py-2.5 px-4 text-[#A3A3A3]">
                        {booking.dayLabel} ({booking.slotLabel})
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                            booking.status === 'booked'
                              ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                              : 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                          }`}
                        >
                          {booking.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {booking.status === 'booked' && staffPermissions.manageClasses ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onCancelBooking(booking.bookingId, booking.classId);
                              await refreshEngineNow();
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FCA5A5] hover:border-[#DC2626] cursor-pointer"
                          >
                            <XCircle className="h-3 w-3" strokeWidth={1.75} />
                            <span>Cancel</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#737373]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Promotion & Expiry History Log */}
      {(staffRole !== 'trainer' || staffPermissions.manageClasses) && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <History className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Waitlist Promotion &amp; Expiry Audit History ({promotionHistory.length})</span>
          </h3>

          {promotionHistory.length === 0 ? (
            <p className="text-xs text-[#737373]">
              Automatic waitlist promotion offers, acceptances, expirations, and cancellations will be logged here.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-4">Class</th>
                    <th className="py-2.5 px-4">Member</th>
                    <th className="py-2.5 px-4">Event</th>
                    <th className="py-2.5 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]/70">
                  {promotionHistory.slice(0, 25).map((item) => (
                    <tr key={item.historyId} className="hover:bg-[#181818]">
                      <td className="py-2.5 px-4 text-[#A3A3A3] tabular-nums">
                        {new Date(item.timestampMs).toLocaleTimeString()}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-white">{item.classTitle}</td>
                      <td className="py-2.5 px-4 text-[#D4D4D4]">{item.memberName}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                            item.event === 'accepted'
                              ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                              : item.event === 'offered'
                              ? 'border-[#4B3714] bg-[#1B1306] text-[#FCD34D]'
                              : 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                          }`}
                        >
                          {item.event.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-[#A3A3A3]">{item.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Queue & Settings Modal */}
      <AnimatePresence>
        {inspectedClassId && (
          <motion.div
            key="class-queue-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setInspectedClassId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white">
                    {inspectedSummary?.className || inspectedSession?.className}
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">Class capacity and FIFO waitlist queue</p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedClassId(null)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {staffPermissions.manageClasses && (
                <form
                  onSubmit={handleSaveClassSettings}
                  className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3 text-xs"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                    Capacity &amp; Promotion Window
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                        Max Capacity (Seats)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={editCapacityInput}
                        onChange={(e) => setEditCapacityInput(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-white tabular-nums focus:border-[#DC2626] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                        Promotion Window (Seconds)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={86400}
                        value={editWindowSecondsInput}
                        onChange={(e) => setEditWindowSecondsInput(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-white tabular-nums focus:border-[#DC2626] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={settingsSaving}
                      className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                    >
                      {settingsSaving ? 'Saving...' : 'Save Capacity & Window'}
                    </button>
                  </div>
                </form>
              )}

              {/* Active Promotion Offer */}
              {inspectedSummary?.activePromotion && (
                <div className="rounded-xl border border-[#4B3714] bg-[#1B1306] p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FCD34D]">
                      Active Promotion Seat Hold
                    </p>
                    <p className="font-semibold text-white mt-0.5">
                      {inspectedSummary.activePromotion.memberName}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    Expires in{' '}
                    {formatPromotionCountdown(
                      inspectedSummary.activePromotion.offerExpiresAtMs,
                      engineNowMs + serverOffsetMs
                    )}
                  </span>
                </div>
              )}

              {/* Waitlist Queue List */}
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                  FIFO Waitlist Queue ({inspectedSummary?.waitlistQueue.length || 0})
                </h4>
                {!inspectedSummary || inspectedSummary.waitlistQueue.length === 0 ? (
                  <p className="text-xs text-[#737373]">No members currently waiting for this class.</p>
                ) : (
                  <div className="divide-y divide-[#262626] rounded-xl border border-[#262626] bg-[#121212]">
                    {inspectedSummary.waitlistQueue.map((entry) => (
                      <div key={entry.entryId} className="p-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="mr-2 rounded border border-[#4B3714] bg-[#1B1306] px-2 py-0.5 text-[11px] font-semibold text-[#FCD34D] tabular-nums">
                            #{entry.waitlistPosition}
                          </span>
                          <span className="font-semibold text-white">{entry.memberName}</span>
                          <span className="ml-2 text-xs text-[#737373]">
                            Joined {new Date(entry.joinedAtMs).toLocaleTimeString()}
                          </span>
                        </div>
                        {staffPermissions.manageClasses && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleRemoveWaitlistMember(entry.classId, entry.uid, entry.entryId)
                            }
                            className="rounded border border-[#2E2E2E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FCA5A5] hover:border-[#DC2626] cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cancel Entire Class Confirmation Dialog */}
      <AnimatePresence>
        {classToCancelSession && (
          <motion.div
            key="cancel-class-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setClassToCancelSession(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white">
                    Cancel Entire Class Session?
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    All confirmed &amp; waitlisted members will be notified.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setClassToCancelSession(null)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <p className="text-xs text-[#D4D4D4] leading-relaxed">
                Cancelling <strong className="text-white">{classToCancelSession.className}</strong> ({classToCancelSession.day} &middot; {classToCancelSession.slotLabel}) will cancel all active bookings, clear the waitlist, and send class cancellation notifications.
              </p>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                  Reason <span className="normal-case tracking-normal text-[#737373] font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Coach unavailable / studio maintenance"
                  className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setClassToCancelSession(null)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                >
                  Keep Active
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmCancelEntireClass()}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
                >
                  Cancel Entire Class
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Remove Confirmation Dialog */}
      <AnimatePresence>
        {classToRemove && (
          <motion.div
            key="remove-class-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setClassToRemove(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white">
                    Remove Class from Schedule?
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Confirm slot deletion for staff &amp; members.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setClassToRemove(null)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <p className="text-xs text-[#D4D4D4] leading-relaxed">
                Are you sure you want to remove <strong className="text-white">{classToRemove.className}</strong> scheduled on{' '}
                <strong className="text-white">{classToRemove.day} ({classToRemove.slotLabel})</strong>?
                This will remove the slot from the weekly schedule.
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setClassToRemove(null)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRemoveClass}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
                >
                  Yes, Remove Class
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add / Edit Class Modal */}
      <AnimatePresence>
        {createOpen && (
          <motion.div
            key="class-form-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => {
              setCreateOpen(false);
              setEditingClassSession(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="studio-class-modal-title"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                <h3
                  id="studio-class-modal-title"
                  className="text-[15px] font-semibold tracking-tight text-white"
                >
                  {editingClassSession ? 'Edit Studio Class Slot' : 'Add Studio Class Slot'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(false);
                    setEditingClassSession(null);
                  }}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <form onSubmit={handleSaveClassForm} className="space-y-3.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Class Title <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Zumba & Dance Fitness, Power Yoga, Aerobics"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Category <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomSelect
                      value={newCategory}
                      onChange={(val) => setNewCategory(val as ScheduleSession['category'])}
                      ariaLabel="Class category"
                      options={[
                        { value: 'Conditioning', label: 'Conditioning (Zumba, Aerobics)' },
                        { value: 'Combat & Mobility', label: 'Combat & Mobility (Yoga)' },
                        { value: 'Strength', label: 'Strength (Women-Only, Lifting)' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Day of Week <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomSelect
                      value={newDay}
                      onChange={(val) => setNewDay(val as ScheduleSession['day'])}
                      ariaLabel="Day of week"
                      options={[
                        { value: 'Monday', label: 'Monday' },
                        { value: 'Tuesday', label: 'Tuesday' },
                        { value: 'Wednesday', label: 'Wednesday' },
                        { value: 'Thursday', label: 'Thursday' },
                        { value: 'Friday', label: 'Friday' },
                        { value: 'Saturday', label: 'Saturday' },
                        { value: 'Sunday', label: 'Sunday' },
                      ]}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Time Slot Label <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newTimeLabel}
                      onChange={(e) => setNewTimeLabel(e.target.value)}
                      placeholder="e.g. 6:30 PM – 7:30 PM"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white tabular-nums placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Lead Instructor
                    </label>
                    <input
                      type="text"
                      value={newCoach}
                      onChange={(e) => setNewCoach(e.target.value)}
                      placeholder="e.g. Master Yoga Coach"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Duration
                    </label>
                    <input
                      type="text"
                      value={newDuration}
                      onChange={(e) => setNewDuration(e.target.value)}
                      placeholder="60 min"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Max Capacity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={newCapacity}
                      onChange={(e) => setNewCapacity(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white tabular-nums focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Promo Window (s)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={86400}
                      value={newPromoWindowSeconds}
                      onChange={(e) => setNewPromoWindowSeconds(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white tabular-nums focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Description <span className="normal-case tracking-normal text-[#737373] font-normal">(optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Details about class pace, equipment needed or requirements..."
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-2.5">
                  <CustomCheckbox
                    checked={newPublicVisible}
                    onChange={setNewPublicVisible}
                    label={
                      <span className="text-xs text-[#D4D4D4]">
                        Show this class slot on public website schedule (/schedule)
                      </span>
                    }
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateOpen(false);
                      setEditingClassSession(null);
                    }}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
                  >
                    {editingClassSession ? 'Save Class Changes' : 'Add Class to Schedule'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
