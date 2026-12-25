/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  Edit3,
  Eye,
  Flame,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { CustomDatePicker } from '../ui/CustomDatePicker';
import { CustomSelect } from '../ui/CustomSelect';
import {
  AdvancedWorkoutPlan,
  GymContentRecord,
  MemberWorkoutProgressRecord,
  WorkoutDaySchedule,
  WorkoutExerciseItem,
} from '../../types/platform';
import { MemberDirectoryRow } from '../../modules/staff/types/staffPortal';
import { SmartMediaImage, SmartVideoPlayer } from '../ui/SmartVideoPlayer';
import { VideoSourceInput } from '../ui/VideoSourceInput';
import {
  getLocalWorkoutProgress,
  saveMemberWorkoutProgress,
  WORKOUT_PROGRESS_EVENT,
} from '../../lib/workoutProgressService';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { StaffPortalRole } from '../../types/platform';

interface TrainerWorkoutManagerHubProps {
  plans?: AdvancedWorkoutPlan[];
  members?: MemberDirectoryRow[];
  gymContent?: GymContentRecord[];
  canManage?: boolean;
  staffRole?: StaffPortalRole;
  currentStaffUid?: string;
  currentStaffName?: string;
  onSavePlan?: (plan: AdvancedWorkoutPlan) => Promise<void>;
  onDeletePlan?: (planId: string) => Promise<void>;
}

const DEFAULT_DAYS = ['Monday', 'Wednesday', 'Friday'];
const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const TRAINING_CATEGORIES = [
  'Hypertrophy & Strength',
  'Conditioning & Fat Loss',
  'Functional & Mobility',
  'Powerlifting & Olympic',
  'Rehabilitation & Prehab',
  'General Fitness',
];

const TRAINING_OBJECTIVES = [
  'Build Muscle Hypertrophy',
  'Maximum Strength & Power',
  'Fat Loss & Conditioning',
  'Athletic Performance',
  'Core & Postural Stability',
  'Joint Mobility & Recovery',
];

export const TrainerWorkoutManagerHub: React.FC<TrainerWorkoutManagerHubProps> = ({
  plans: externalPlans,
  members = [],
  gymContent = [],
  canManage = true,
  staffRole,
  currentStaffUid,
  currentStaffName,
  onSavePlan,
  onDeletePlan,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const { user, profile } = useAuth();
  const [localPlans, setLocalPlans] = useState<AdvancedWorkoutPlan[]>(
    externalPlans ?? []
  );

  useEffect(() => {
    if (externalPlans) {
      setLocalPlans(externalPlans);
    }
  }, [externalPlans]);

  const plans = externalPlans ?? localPlans;

  // Active view tab
  const [activeTab, setActiveTab] = useState<'plans' | 'assignments' | 'progress'>('plans');

  // Search & Filter for plans
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [assignmentFilter, setAssignmentFilter] = useState('all');

  const assignedMemberIdSet = React.useMemo(
    () => new Set(members.map((m) => m.uid)),
    [members]
  );

  // Member progress tracking state
  const [progressRecords, setProgressRecords] = useState<MemberWorkoutProgressRecord[]>(() =>
    getLocalWorkoutProgress()
  );

  // Subscribe to live workout progress from Firestore (scoped for trainers)
  useEffect(() => {
    const filterVisibleProgress = (rows: MemberWorkoutProgressRecord[]) => {
      if (staffRole !== 'trainer' || !currentStaffUid) return rows;
      return rows.filter(
        (r) => r.trainerId === currentStaffUid || assignedMemberIdSet.has(r.uid)
      );
    };

    const handleProgressEvent = (e: Event) => {
      const custom = e as CustomEvent<MemberWorkoutProgressRecord[]>;
      if (Array.isArray(custom.detail)) {
        setProgressRecords(filterVisibleProgress(custom.detail));
      }
    };
    window.addEventListener(WORKOUT_PROGRESS_EVENT, handleProgressEvent);

    let unsub: (() => void) | undefined;
    try {
      const progressQuery =
        staffRole === 'trainer' && currentStaffUid
          ? query(collection(db, 'memberWorkoutProgress'), where('trainerId', '==', currentStaffUid))
          : collection(db, 'memberWorkoutProgress');

      unsub = onSnapshot(
        progressQuery,
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as MemberWorkoutProgressRecord);
          rows.sort((a, b) => (b.lastActivityIso || '').localeCompare(a.lastActivityIso || ''));
          setProgressRecords(filterVisibleProgress(rows));
        },
        () => {
          // Graceful fallback to local records if rules or offline
          setProgressRecords((prev) => filterVisibleProgress(prev));
        }
      );
    } catch {
      // Ignore listener attachment error in preview
    }

    return () => {
      window.removeEventListener(WORKOUT_PROGRESS_EVENT, handleProgressEvent);
      if (unsub) unsub();
    };
  }, [staffRole, currentStaffUid, assignedMemberIdSet]);

  // Modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewPlanData, setPreviewPlanData] = useState<AdvancedWorkoutPlan | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [schedulingPlan, setSchedulingPlan] = useState<AdvancedWorkoutPlan | null>(null);
  const [daySchedules, setDaySchedules] = useState<WorkoutDaySchedule[]>([]);
  const [progressDetailModalOpen, setProgressDetailModalOpen] = useState(false);
  const [selectedProgressRecord, setSelectedProgressRecord] = useState<MemberWorkoutProgressRecord | null>(null);
  const [coachFeedbackInput, setCoachFeedbackInput] = useState('');

  const handleSaveCoachFeedback = async (prog: MemberWorkoutProgressRecord) => {
    if (!coachFeedbackInput.trim()) return;
    const nowIso = new Date().toISOString();
    const coachLabel = currentStaffName || profile?.displayName || user?.displayName || 'Coach';
    const updated: MemberWorkoutProgressRecord = {
      ...prog,
      sessionNotes: prog.sessionNotes
        ? `${prog.sessionNotes}\nCoach Note (${coachLabel}): ${coachFeedbackInput.trim()}`
        : `Coach Note (${coachLabel}): ${coachFeedbackInput.trim()}`,
      lastActivityIso: nowIso,
      updatedAtIso: nowIso,
    };
    await saveMemberWorkoutProgress(updated);
    setProgressRecords((prev) => prev.map((r) => (r.progressId === prog.progressId ? updated : r)));
    setSelectedProgressRecord(updated);
    setCoachFeedbackInput('');
  };

  const openScheduleEditor = (plan: AdvancedWorkoutPlan) => {
    setSchedulingPlan(plan);
    if (plan.daySchedules && plan.daySchedules.length > 0) {
      setDaySchedules(JSON.parse(JSON.stringify(plan.daySchedules)));
    } else {
      const defaultDays: WorkoutDaySchedule[] = ALL_DAYS.map((day) => ({
        dayKey: day,
        label: day === 'Saturday' || day === 'Sunday' ? 'Rest Day' : `${day} Training Session`,
        isRestDay: day === 'Saturday' || day === 'Sunday',
        exercises: day === 'Saturday' || day === 'Sunday' ? [] : plan.exercises.slice(0, 3),
        instructions: 'Focus on proper form and progressive overload.',
      }));
      setDaySchedules(defaultDays);
    }
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async () => {
    if (!schedulingPlan) return;
    setSaving(true);
    try {
      const updatedPlan: AdvancedWorkoutPlan = {
        ...schedulingPlan,
        daySchedules,
        createdAtIso: new Date().toISOString(),
      };
      if (onSavePlan) {
        await onSavePlan(updatedPlan);
      } else {
        setLocalPlans((prev) => prev.map((p) => (p.planId === updatedPlan.planId ? updatedPlan : p)));
      }
      setSuccessMsg('Weekly workout schedule successfully updated!');
      setTimeout(() => {
        setScheduleModalOpen(false);
        setSuccessMsg('');
      }, 700);
    } finally {
      setSaving(false);
    }
  };

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignMemberUid, setAssignMemberUid] = useState('');
  const [assignPlanId, setAssignPlanId] = useState('');
  const [assignStartDate, setAssignStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [assignEndDate, setAssignEndDate] = useState('');
  const [assignInstructions, setAssignInstructions] = useState('');
  const [assignmentStatusFilter, setAssignmentStatusFilter] = useState<'all' | 'published' | 'completed' | 'draft'>('all');

  const handleAssignWorkoutToMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignMemberUid || !assignPlanId) return;
    setSaving(true);

    const targetPlan = plans.find((p) => p.planId === assignPlanId);
    const targetMember = members.find((m) => m.uid === assignMemberUid);
    if (!targetPlan) {
      setSaving(false);
      return;
    }

    const assignedPlan: AdvancedWorkoutPlan = {
      ...targetPlan,
      planId: `assign_${Date.now().toString(36)}`,
      assignmentType: 'specific',
      memberId: assignMemberUid,
      assignedMemberIds: [assignMemberUid],
      assignedMemberName: targetMember?.displayName || 'Athlete',
      startDate: assignStartDate,
      endDate: assignEndDate || undefined,
      trainerInstructions: assignInstructions.trim() || targetPlan.trainerInstructions,
      status: 'published',
      createdAtIso: new Date().toISOString(),
    };

    try {
      if (onSavePlan) {
        await onSavePlan(assignedPlan);
      } else {
        setLocalPlans((prev) => [assignedPlan, ...prev]);
      }
      setSuccessMsg(`Workout successfully assigned to ${targetMember?.displayName || 'Member'}!`);
      setTimeout(() => {
        setAssignModalOpen(false);
        setSuccessMsg('');
      }, 700);
    } finally {
      setSaving(false);
    }
  };

  // Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(TRAINING_CATEGORIES[0]);
  const [trainingLevel, setTrainingLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [trainingObjectives, setTrainingObjectives] = useState(TRAINING_OBJECTIVES[0]);
  const [scheduleFrequency, setScheduleFrequency] = useState('3 Days / Week');
  const [scheduledDays, setScheduledDays] = useState<string[]>(DEFAULT_DAYS);
  const [estimatedDuration, setEstimatedDuration] = useState('45 - 60 min');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [trainerInstructions, setTrainerInstructions] = useState('');
  const [assignmentType, setAssignmentType] = useState<'all' | 'specific' | 'group'>('all');
  const [selectedMemberUid, setSelectedMemberUid] = useState<string>('');
  const [planStatus, setPlanStatus] = useState<'new' | 'in_progress' | 'completed' | 'draft' | 'published'>('published');

  // Exercises builder in modal
  const [exercises, setExercises] = useState<WorkoutExerciseItem[]>([]);

  // Custom single exercise inputs
  const [newExName, setNewExName] = useState('');
  const [newExDesc, setNewExDesc] = useState('');
  const [newExSets, setNewExSets] = useState<number>(3);
  const [newExReps, setNewExReps] = useState('10 - 12');
  const [newExRest, setNewExRest] = useState('60 - 90s');
  const [newExInstructions, setNewExInstructions] = useState('');
  const [newExMediaUrl, setNewExMediaUrl] = useState('');

  // Exercise library search inside picker
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCategory, setPickerCategory] = useState('all');

  const [successMsg, setSuccessMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Filter available exercises from GymContent (type === 'exercise' and not archived)
  const availableGymExercises = gymContent.filter(
    (c) => c.type === 'exercise' && c.status !== 'archived'
  );

  const filteredPickerExercises = availableGymExercises.filter((ex) => {
    const q = pickerSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      ex.title.toLowerCase().includes(q) ||
      (ex.targetMuscleGroup && ex.targetMuscleGroup.toLowerCase().includes(q)) ||
      (ex.equipment && ex.equipment.toLowerCase().includes(q));
    const matchCat = pickerCategory === 'all' || ex.category === pickerCategory;
    return matchQ && matchCat;
  });

  // Check if selected member already has an active plan
  const selectedMemberExistingPlan = selectedMemberUid
    ? plans.find(
        (p) =>
          p.planId !== editingPlanId &&
          (p.memberId === selectedMemberUid ||
            (p.assignedMemberIds && p.assignedMemberIds.includes(selectedMemberUid))) &&
          p.status === 'published'
      )
    : null;

  const toggleScheduledDay = (day: string) => {
    setScheduledDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const calculatedRestDays = ALL_DAYS.filter((d) => !scheduledDays.includes(d));

  // Open Create Mode
  const handleOpenCreate = () => {
    setEditingPlanId(null);
    setTitle('');
    setDescription('');
    setCategory('Hypertrophy & Strength');
    setTrainingLevel('Intermediate');
    setTrainingObjectives('Build Muscle Hypertrophy');
    setScheduleFrequency('3 Days / Week');
    setScheduledDays(DEFAULT_DAYS);
    setEstimatedDuration('45 - 60 min');
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate('');
    setTrainerInstructions('');
    setAssignmentType('all');
    setSelectedMemberUid('');
    setPlanStatus('published');
    setExercises([]);
    setSuccessMsg('');
    setCreateModalOpen(true);
  };

  // Open Edit Mode
  const handleOpenEdit = (plan: AdvancedWorkoutPlan) => {
    setEditingPlanId(plan.planId);
    setTitle(plan.title);
    setDescription(plan.description);
    setCategory(plan.category);
    setTrainingLevel(plan.trainingLevel || 'Intermediate');
    setTrainingObjectives(plan.trainingObjectives || 'Build Muscle Hypertrophy');
    setScheduleFrequency(plan.scheduleFrequency || '3 Days / Week');
    setScheduledDays(plan.scheduledDays || DEFAULT_DAYS);
    setEstimatedDuration(plan.estimatedDuration || '45 - 60 min');
    setStartDate(plan.startDate || new Date().toISOString().slice(0, 10));
    setEndDate(plan.endDate || '');
    setTrainerInstructions(plan.trainerInstructions || '');
    setAssignmentType(plan.assignmentType);
    setSelectedMemberUid(plan.memberId || plan.assignedMemberIds?.[0] || '');
    setPlanStatus(plan.status);
    setExercises([...plan.exercises]);
    setSuccessMsg('');
    setCreateModalOpen(true);
  };

  // Add exercise from Gym Library
  const handleAddFromLibrary = (gymEx: GymContentRecord) => {
    const item: WorkoutExerciseItem = {
      exerciseId: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: gymEx.title,
      description: gymEx.description || 'Follow standard execution.',
      sets: 3,
      repetitions: gymEx.duration ? gymEx.duration.replace(/[^0-9-]/g, '') || '10 - 12' : '10 - 12',
      restDuration: '60 - 90 seconds',
      instructions:
        gymEx.steps && gymEx.steps.length > 0
          ? gymEx.steps.join(' · ')
          : gymEx.description || 'Controlled eccentric tempo.',
      notes: gymEx.trainerNotes || undefined,
      precautions: gymEx.safetyTips && gymEx.safetyTips.length > 0 ? gymEx.safetyTips[0] : undefined,
      targetMuscleGroup: gymEx.targetMuscleGroup,
      equipment: gymEx.equipment,
      mediaUrl: gymEx.videoUrl || gymEx.coverImage || gymEx.imageUrl,
    };
    setExercises((prev) => [...prev, item]);
  };

  // Add custom manual exercise
  const handleAddCustomExercise = () => {
    if (!newExName.trim()) return;
    const item: WorkoutExerciseItem = {
      exerciseId: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: newExName.trim(),
      description: newExDesc.trim() || 'Standard execution.',
      sets: Number(newExSets) || 3,
      repetitions: newExReps.trim() || '10',
      restDuration: newExRest.trim() || '60 seconds',
      instructions: newExInstructions.trim() || 'Follow controlled form.',
      ...(newExMediaUrl.trim() ? { mediaUrl: newExMediaUrl.trim().slice(0, 600) } : {}),
    };
    setExercises((prev) => [...prev, item]);
    setNewExName('');
    setNewExDesc('');
    setNewExInstructions('');
    setNewExMediaUrl('');
  };

  // Reordering exercises
  const moveExercise = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= exercises.length) return;
    const next = [...exercises];
    const temp = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = temp;
    setExercises(next);
  };

  const handleRemoveExercise = (exerciseId: string) => {
    setExercises((prev) => prev.filter((e) => e.exerciseId !== exerciseId));
  };

  // Save / Publish
  const handlePublishWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !title.trim() || exercises.length === 0) return;
    setSaving(true);

    const planId = editingPlanId || `plan_${Date.now().toString(36)}`;
    const selectedMember = members.find((m) => m.uid === selectedMemberUid);

    const newPlan: AdvancedWorkoutPlan = {
      planId,
      title: title.trim(),
      description: description.trim() || 'Structured gym training block.',
      category,
      trainingObjectives,
      trainingLevel,
      trainerName:
        currentStaffName || profile?.displayName || user?.displayName || 'GYM REVOLUTION Staff',
      trainerId: currentStaffUid || user?.uid || 'preview_trainer',
      exercises,
      scheduleFrequency,
      scheduledDays,
      restDays: calculatedRestDays,
      estimatedDuration,
      startDate,
      endDate: endDate || undefined,
      trainerInstructions: trainerInstructions.trim() || undefined,
      assignmentType,
      memberId: assignmentType === 'specific' ? selectedMemberUid : undefined,
      assignedMemberIds:
        assignmentType === 'specific' && selectedMemberUid ? [selectedMemberUid] : undefined,
      assignedMemberName:
        assignmentType === 'specific' ? selectedMember?.displayName : undefined,
      status: planStatus,
      createdAtIso: new Date().toISOString(),
    };

    try {
      if (onSavePlan) {
        await onSavePlan(newPlan);
      } else {
        setLocalPlans((prev) => [newPlan, ...prev.filter((p) => p.planId !== planId)]);
      }
      setSuccessMsg('Workout plan successfully published & assigned to member(s)!');
      setTimeout(() => {
        setCreateModalOpen(false);
        setSuccessMsg('');
      }, 700);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (planId: string) => {
    if (!canManage) return;
    if (onDeletePlan) {
      await onDeletePlan(planId);
    } else {
      setLocalPlans((prev) => prev.filter((p) => p.planId !== planId));
    }
  };

  // Filter plans list
  const filteredPlans = plans.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      (p.assignedMemberName && p.assignedMemberName.toLowerCase().includes(q));
    const matchCat = categoryFilter === 'all' || p.category === categoryFilter;
    const matchAss =
      assignmentFilter === 'all' ||
      (assignmentFilter === 'specific' && p.assignmentType === 'specific') ||
      (assignmentFilter === 'all_members' && p.assignmentType === 'all');
    return matchQ && matchCat && matchAss;
  });

  return (
    <div className="space-y-5">
      {/* Top Banner Toolbar */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Dumbbell className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Workout Builder &amp; Member Tracking</span>
            </h2>
            <p className="text-xs text-[#A3A3A3]">
              Build custom workout sequences, schedule training frequencies, assign to athletes, and monitor completed sessions in real-time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Workout builder views"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#262626] bg-[#101010] p-1"
            >
              {(
                [
                  { id: 'plans' as const, label: `Workout Plans (${plans.length})` },
                  {
                    id: 'assignments' as const,
                    label: `Member Assignments (${plans.filter((p) => p.assignmentType === 'specific').length})`,
                  },
                  { id: 'progress' as const, label: `Athlete Progress (${progressRecords.length})` },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                      active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="workout-builder-subtab-pill"
                        className="absolute inset-0 bg-[#DC2626]"
                        style={{ borderRadius: 6 }}
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                        }
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setAssignMemberUid('');
                  setAssignPlanId(plans[0]?.planId || '');
                  setAssignStartDate(new Date().toISOString().slice(0, 10));
                  setAssignEndDate('');
                  setAssignInstructions('');
                  setAssignModalOpen(true);
                }}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
              >
                <Users className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Assign Workout</span>
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Create Workout Plan</span>
              </button>
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {activeTab === 'plans' && (
            <motion.div
              key="workout-plans-filters"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0, overflow: 'hidden' }}
              animate={{ opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0, overflow: 'hidden' }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#262626] pt-4">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search plan title, category, or athlete name..."
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] pl-8 pr-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="w-44">
                  <CustomSelect
                    value={categoryFilter}
                    onChange={setCategoryFilter}
                    ariaLabel="Filter plans by category"
                    options={[
                      { value: 'all', label: 'All Categories' },
                      ...TRAINING_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
                    ]}
                  />
                </div>

                <div className="w-44">
                  <CustomSelect
                    value={assignmentFilter}
                    onChange={setAssignmentFilter}
                    ariaLabel="Filter plans by assignment"
                    align="right"
                    options={[
                      { value: 'all', label: 'All Assignments' },
                      { value: 'specific', label: 'Individual Member' },
                      { value: 'all_members', label: 'All Club Members' },
                    ]}
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Animated Inner Tab Content */}
      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={`workout-tab-${activeTab}`}
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
      {/* TAB 1: WORKOUT PLANS GRID */}
      {activeTab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPlans.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#262626] bg-[#161616] p-12 text-center text-xs text-[#737373]">
              No workout plans match the current filters.
            </div>
          ) : (
            filteredPlans.map((p) => {
              const memberProgress = progressRecords.find((r) => r.planId === p.planId);
              const isCompleted = p.status === 'completed' || memberProgress?.status === 'completed';

              return (
                <div
                  key={p.planId}
                  className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-col justify-between hover:border-[#343434] transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded bg-[#121212] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4]">
                        {p.category}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#121212] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] inline-flex items-center gap-1">
                          <Users className="h-3 w-3 text-[#737373]" strokeWidth={1.75} />
                          <span>
                            {p.assignmentType === 'specific' && p.assignedMemberName
                              ? `Assigned: ${p.assignedMemberName}`
                              : p.assignmentType.toUpperCase()}
                          </span>
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                            isCompleted
                              ? 'bg-[#0B2218] text-[#6EE7B7] border-[#164E35]'
                              : 'bg-[#121212] text-[#D4D4D4] border-[#262626]'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-[15px] font-semibold tracking-tight text-white">
                        {p.title}
                      </h3>
                      <p className="text-xs text-[#A3A3A3] mt-1 line-clamp-2">
                        {p.description}
                      </p>
                    </div>

                    {p.trainingObjectives && (
                      <p className="text-xs text-[#A3A3A3]">
                        <span className="text-[#737373]">Objective:</span>{' '}
                        <span className="text-[#D4D4D4]">{p.trainingObjectives}</span> &middot;{' '}
                        <span className="text-white font-medium">{p.trainingLevel || 'All Levels'}</span>
                      </p>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs text-[#A3A3A3] pt-2 border-t border-[#262626]">
                      <div className="flex items-center gap-1.5">
                        <Dumbbell className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                        <span>{p.exercises.length} Exercises</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                        <span>{p.scheduleFrequency}</span>
                      </div>
                      {p.estimatedDuration && (
                        <div className="flex items-center gap-1.5">
                          <Activity className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                          <span>{p.estimatedDuration}</span>
                        </div>
                      )}
                    </div>

                    {p.scheduledDays && p.scheduledDays.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {p.scheduledDays.map((d) => (
                          <span
                            key={d}
                            className="rounded bg-[#121212] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold text-[#D4D4D4]"
                          >
                            {d.slice(0, 3)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-3 border-t border-[#262626] flex flex-wrap items-center justify-between gap-2 text-xs text-[#737373]">
                    <span>
                      By {p.trainerName} &middot; {new Date(p.createdAtIso).toLocaleDateString()}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewPlanData(p);
                          setPreviewModalOpen(true);
                        }}
                        className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5E5E5] hover:border-[#404040] hover:text-white cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                        <span>Preview</span>
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openScheduleEditor(p)}
                            className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5E5E5] hover:border-[#404040] hover:text-white cursor-pointer inline-flex items-center gap-1"
                          >
                            <Calendar className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                            <span>Schedule</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5E5E5] hover:border-[#404040] hover:text-white cursor-pointer inline-flex items-center gap-1"
                          >
                            <Edit3 className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(p.planId)}
                            title="Delete workout plan"
                            className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] p-1.5 text-[#A3A3A3] hover:border-[#DC2626] hover:text-[#FCA5A5] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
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
      )}

      {/* TAB 2: MEMBER PROGRESS & ACTIVITY TRACKER */}
      {activeTab === 'progress' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Athlete Completion &amp; Session Logs ({progressRecords.length})</span>
              </h3>
              <p className="text-xs text-[#A3A3A3]">
                Live member workout execution data, including completed sets/exercises, sessions logged, feedback notes, and difficulty ratings.
              </p>
            </div>

            {progressRecords.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#737373]">
                No member workout logs recorded yet. Once members start checking off exercises and completing sessions, their progress will appear here in real-time.
              </div>
            ) : (
              <div className="divide-y divide-[#262626] rounded-lg border border-[#262626] bg-[#121212] overflow-hidden">
                {progressRecords.map((prog) => {
                  const targetPlan = plans.find((p) => p.planId === prog.planId);
                  const totalCount = targetPlan ? targetPlan.exercises.length : 1;
                  const completedCount = prog.completedExerciseIds ? prog.completedExerciseIds.length : 0;
                  const pct = Math.round((completedCount / totalCount) * 100);

                  return (
                    <div key={prog.progressId} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white">
                            {prog.memberName || 'Athlete'}
                          </span>
                          <span className="rounded bg-[#1A1A1A] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold text-[#D4D4D4]">
                            {prog.planTitle || targetPlan?.title || 'Assigned Plan'}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                              prog.status === 'completed'
                                ? 'bg-[#0B2218] text-[#6EE7B7] border-[#164E35]'
                                : 'bg-[#1B1306] text-[#FCD34D] border-[#4B3714]'
                            }`}
                          >
                            {prog.status === 'completed' ? 'Session Complete' : 'In Progress'}
                          </span>
                        </div>

                        <p className="text-xs text-[#A3A3A3]">
                          Progress: <strong className="text-white">{completedCount}</strong> of {totalCount} exercises ({pct}%) &middot;{' '}
                          {prog.completedSessionsCount || 0} completed session(s) logged
                        </p>

                        {prog.sessionNotes && (
                          <div className="rounded-lg bg-[#161616] border border-[#262626] p-2.5 text-xs text-[#D4D4D4] italic">
                            <span className="text-[#A3A3A3] not-italic font-semibold mr-1">Athlete Feedback:</span>
                            {prog.sessionNotes}
                          </div>
                        )}

                        {prog.difficultyFeedback && (
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="text-[#737373]">Reported Difficulty:</span>
                            <span className="font-semibold uppercase text-[#D4D4D4] bg-[#1A1A1A] px-2 py-0.5 rounded border border-[#262626] text-[11px]">
                              {prog.difficultyFeedback.replace('_', ' ')}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right space-y-1">
                          <span className="text-[11px] text-[#737373] block">
                            Last Activity: {prog.lastActivityIso ? new Date(prog.lastActivityIso).toLocaleString() : 'Recent'}
                          </span>
                          <div className="w-32 h-1.5 rounded-full bg-[#262626] overflow-hidden ml-auto">
                            <div
                              className={`h-full rounded-full ${pct === 100 ? 'bg-[#10B981]' : 'bg-[#DC2626]'}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProgressRecord(prog);
                            setCoachFeedbackInput('');
                            setProgressDetailModalOpen(true);
                          }}
                          className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] hover:border-[#404040] hover:text-white cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                          <span>Progress Details</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: MEMBER ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                  <span>Individual Member Workout Assignments ({plans.filter((p) => p.assignmentType === 'specific').length})</span>
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Manage active, upcoming, paused, and completed workout assignments assigned to specific club members.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-44">
                  <CustomSelect
                    value={assignmentStatusFilter}
                    onChange={(val) => setAssignmentStatusFilter(val as typeof assignmentStatusFilter)}
                    ariaLabel="Filter assignments by status"
                    align="right"
                    options={[
                      { value: 'all', label: 'All Statuses' },
                      { value: 'published', label: 'Active / Published' },
                      { value: 'completed', label: 'Completed' },
                      { value: 'draft', label: 'Paused / Draft' },
                    ]}
                  />
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setAssignMemberUid('');
                      setAssignPlanId(plans[0]?.planId || '');
                      setAssignStartDate(new Date().toISOString().slice(0, 10));
                      setAssignEndDate('');
                      setAssignInstructions('');
                      setAssignModalOpen(true);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Assign Workout</span>
                  </button>
                )}
              </div>
            </div>

            {plans.filter((p) => p.assignmentType === 'specific').length === 0 ? (
              <div className="py-10 text-center text-xs text-[#737373] border border-dashed border-[#262626] rounded-xl">
                No member workout assignments found. Click &quot;Assign Workout&quot; to link a training plan to a member.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {plans
                  .filter((p) => p.assignmentType === 'specific')
                  .filter((p) => assignmentStatusFilter === 'all' || p.status === assignmentStatusFilter)
                  .map((p) => {
                    const assignedMember = members.find((m) => m.uid === p.memberId);
                    const memberProg = progressRecords.find((r) => r.planId === p.planId);

                    return (
                      <div
                        key={p.planId}
                        className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-[#1A1A1A] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4]">
                            {p.category}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                              p.status === 'published'
                                ? 'bg-[#0B2218] text-[#6EE7B7] border-[#164E35]'
                                : 'bg-[#1B1306] text-[#FCD34D] border-[#4B3714]'
                            }`}
                          >
                            {p.status === 'published' ? 'Active Assignment' : p.status}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-white font-semibold text-xs">
                            <Users className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                            <span>{p.assignedMemberName || assignedMember?.displayName || 'Gym Athlete'}</span>
                            {assignedMember && (
                              <span className="text-[11px] text-[#737373] font-normal">
                                ({assignedMember.membershipStatus})
                              </span>
                            )}
                          </div>
                          <h4 className="text-[15px] font-semibold tracking-tight text-white">
                            {p.title}
                          </h4>
                          <p className="text-xs text-[#A3A3A3] line-clamp-2">{p.description}</p>
                        </div>

                        <div className="grid grid-cols-2 gap-px overflow-hidden text-xs bg-[#262626] rounded-lg border border-[#262626]">
                          <div className="bg-[#161616] p-2.5">
                            <span className="text-[11px] uppercase tracking-[0.06em] text-[#737373] block font-semibold">Start Date</span>
                            <span className="font-semibold text-white tabular-nums">{p.startDate || 'Immediate'}</span>
                          </div>
                          <div className="bg-[#161616] p-2.5">
                            <span className="text-[11px] uppercase tracking-[0.06em] text-[#737373] block font-semibold">End Date</span>
                            <span className="font-semibold text-white tabular-nums">{p.endDate || 'Ongoing'}</span>
                          </div>
                        </div>

                        {p.trainerInstructions && (
                          <p className="text-xs text-[#A3A3A3] italic">
                            <span className="text-[#D4D4D4] not-italic font-semibold">Instructions:</span> {p.trainerInstructions}
                          </p>
                        )}

                        <div className="pt-3 border-t border-[#262626] flex items-center justify-between text-xs">
                          <span className="text-[#A3A3A3] tabular-nums">
                            Progress: <strong className="text-white">{memberProg?.completedExerciseIds?.length || 0}</strong> / {p.exercises.length}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewPlanData(p);
                                setPreviewModalOpen(true);
                              }}
                              className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5E5E5] hover:border-[#404040] hover:text-white cursor-pointer"
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(p.planId)}
                              className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FCA5A5] hover:border-[#DC2626] cursor-pointer"
                            >
                              End Assignment
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}
      </motion.div>
      </AnimatePresence>

      {/* CREATE / EDIT WORKOUT MODAL */}
      <AnimatePresence>
        {createModalOpen && (
          <motion.div
            key="workout-create-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setCreateModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#161616] border border-[#262626] rounded-xl p-5 sm:p-6 my-auto space-y-5"
            >
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <h2 className="text-[15px] font-semibold tracking-tight text-white">
                {editingPlanId ? 'Edit Workout Plan & Assignments' : 'Create & Assign Workout Plan'}
              </h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                aria-label="Close modal"
                className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {successMsg && (
              <div className="rounded-lg border border-[#164E35] bg-[#0B2218] p-3 text-xs text-[#6EE7B7] flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handlePublishWorkout} className="space-y-4">
              {/* Title & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Workout Plan Title <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. 12-Week Hypertrophy & Power Block"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Category <span className="text-[#EF4444]">*</span>
                  </label>
                  <CustomSelect
                    value={category}
                    onChange={setCategory}
                    ariaLabel="Workout category"
                    options={TRAINING_CATEGORIES.map((c) => ({ value: c, label: c }))}
                  />
                </div>
              </div>

              {/* Training Level & Objectives */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Training Level
                  </label>
                  <CustomSelect
                    value={trainingLevel}
                    onChange={(val) => setTrainingLevel(val as typeof trainingLevel)}
                    ariaLabel="Training level"
                    options={[
                      { value: 'Beginner', label: 'Beginner (Foundations & Form)' },
                      { value: 'Intermediate', label: 'Intermediate (Progressive Overload)' },
                      { value: 'Advanced', label: 'Advanced (High Volume / Intensity)' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Primary Objective
                  </label>
                  <CustomSelect
                    value={trainingObjectives}
                    onChange={setTrainingObjectives}
                    ariaLabel="Primary objective"
                    options={TRAINING_OBJECTIVES.map((obj) => ({ value: obj, label: obj }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Goals, periodization, and athletic breakdown of this workout plan..."
                  className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                />
              </div>

              {/* Scheduling Section */}
              <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                    <span>Workout Schedule &amp; Training Days</span>
                  </h4>
                  <span className="text-[11px] text-[#737373]">Select days active in the gym</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ALL_DAYS.map((day) => {
                    const isSelected = scheduledDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleScheduledDay(day)}
                        className={`rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#161616] text-[#A3A3A3] border border-[#262626] hover:text-white'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373] mb-1.5">Frequency</label>
                    <input
                      type="text"
                      value={scheduleFrequency}
                      onChange={(e) => setScheduleFrequency(e.target.value)}
                      placeholder="3 Days / Week"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373] mb-1.5">Duration</label>
                    <input
                      type="text"
                      value={estimatedDuration}
                      onChange={(e) => setEstimatedDuration(e.target.value)}
                      placeholder="45 - 60 min"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373] mb-1.5">Start Date</label>
                    <CustomDatePicker
                      value={startDate}
                      onChange={setStartDate}
                      placeholder="Start date"
                      ariaLabel="Plan start date"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373] mb-1.5">End Date</label>
                    <CustomDatePicker
                      value={endDate}
                      onChange={setEndDate}
                      placeholder="Optional"
                      ariaLabel="Plan end date"
                      align="right"
                      allowClear
                    />
                  </div>
                </div>

                {calculatedRestDays.length > 0 && (
                  <p className="text-xs text-[#A3A3A3]">
                    <span className="text-[#737373]">Scheduled Rest Days:</span> {calculatedRestDays.join(', ')}
                  </p>
                )}
              </div>

              {/* Member Assignment Section */}
              <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] flex items-center gap-2">
                    <UserCheck className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                    <span>Member Assignment &amp; Target</span>
                  </h4>
                  <span className="text-[11px] text-[#737373]">Target athlete or group</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Assignment Type
                    </label>
                    <CustomSelect
                      value={assignmentType}
                      onChange={(val) => setAssignmentType(val as 'all' | 'specific' | 'group')}
                      ariaLabel="Assignment type"
                      options={[
                        { value: 'all', label: 'All Eligible Members' },
                        { value: 'specific', label: 'Specific Individual Member' },
                        { value: 'group', label: 'Selected Member Group' },
                      ]}
                    />
                  </div>

                  {assignmentType === 'specific' && (
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                        Select Member <span className="text-[#EF4444]">*</span>
                      </label>
                      <CustomSelect
                        value={selectedMemberUid}
                        onChange={setSelectedMemberUid}
                        placeholder="Choose athlete from roster..."
                        ariaLabel="Select member"
                        align="right"
                        options={[
                          { value: '', label: 'Choose athlete from roster...' },
                          ...members.map((m) => ({
                            value: m.uid,
                            label: `${m.displayName} (${m.phone || m.email})`,
                          })),
                        ]}
                      />
                    </div>
                  )}
                </div>

                {selectedMemberExistingPlan && (
                  <div className="rounded-lg border border-[#4B3714] bg-[#1B1306] p-3 text-xs text-[#FCD34D] flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                    <span>
                      Notice: This member currently has an active plan (<strong>{selectedMemberExistingPlan.title}</strong>). Assigning this new workout plan will update their primary program.
                    </span>
                  </div>
                )}
              </div>

              {/* Exercises Builder */}
              <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] flex items-center gap-2">
                      <Dumbbell className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                      <span>Exercises in this Plan ({exercises.length})</span>
                    </h4>
                    <p className="text-xs text-[#737373] mt-0.5">
                      Use the up/down arrows to reorder custom sequencing.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExercisePickerOpen(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Pick from Exercise Library</span>
                  </button>
                </div>

                {/* Exercises list */}
                {exercises.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#262626] p-6 text-center text-xs text-[#737373]">
                    No exercises added to this plan yet. Pick from the library or add a custom movement below.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {exercises.map((ex, i) => (
                      <div
                        key={ex.exerciseId}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#262626] bg-[#161616] p-3 text-xs"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="h-6 w-6 rounded-full bg-[#1E1E1E] text-[#D4D4D4] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                            {i + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-white truncate">{ex.name}</p>
                              {ex.targetMuscleGroup && (
                                <span className="rounded bg-[#121212] border border-[#262626] px-2 py-0.5 text-[11px] text-[#A3A3A3]">
                                  {ex.targetMuscleGroup}
                                </span>
                              )}
                              {ex.mediaUrl && (
                                <span className="inline-flex items-center gap-1 rounded bg-[#121212] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#D4D4D4]">
                                  <Video className="h-3 w-3 text-[#737373]" strokeWidth={1.75} />
                                  <span>Video Demo</span>
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#A3A3A3] mt-0.5">
                              {ex.sets} Sets &times; {ex.repetitions} &middot; Rest: {ex.restDuration}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 self-end sm:self-center">
                          <button
                            type="button"
                            disabled={i === 0}
                            onClick={() => moveExercise(i, 'up')}
                            className="p-1.5 rounded-md bg-[#1E1E1E] text-[#D4D4D4] hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            disabled={i === exercises.length - 1}
                            onClick={() => moveExercise(i, 'down')}
                            className="p-1.5 rounded-md bg-[#1E1E1E] text-[#D4D4D4] hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveExercise(ex.exerciseId)}
                            className="p-1.5 rounded-md bg-[#1E1E1E] text-[#A3A3A3] hover:text-[#FCA5A5] cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick Custom Exercise Adder */}
                <div className="border-t border-[#262626] pt-3 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                    Add Custom Exercise
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={newExName}
                      onChange={(e) => setNewExName(e.target.value)}
                      placeholder="Exercise Name..."
                      className="h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newExReps}
                      onChange={(e) => setNewExReps(e.target.value)}
                      placeholder="Reps (e.g. 10 - 12)"
                      className="h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newExRest}
                      onChange={(e) => setNewExRest(e.target.value)}
                      placeholder="Rest (e.g. 60s)"
                      className="h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={newExInstructions}
                    onChange={(e) => setNewExInstructions(e.target.value)}
                    placeholder="Execution Instructions & Form Tips..."
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                  <VideoSourceInput
                    compact
                    value={newExMediaUrl}
                    onChange={setNewExMediaUrl}
                    label="Exercise Demo Video (Optional — Gallery, YouTube, or Link)"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomExercise}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors cursor-pointer"
                  >
                    Add Custom Exercise to Plan
                  </button>
                </div>
              </div>

              {/* Staff Instructions & Notes */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                  Staff Instructions &amp; Safety Protocols
                </label>
                <textarea
                  rows={2}
                  value={trainerInstructions}
                  onChange={(e) => setTrainerInstructions(e.target.value)}
                  placeholder="Special instructions, progressive overload guidance, or injury adaptations..."
                  className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                />
              </div>

              {/* Status */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                  Plan Status
                </label>
                <CustomSelect
                  value={planStatus}
                  onChange={(val) => setPlanStatus(val as typeof planStatus)}
                  ariaLabel="Plan status"
                  options={[
                    { value: 'published', label: 'Published & Active' },
                    { value: 'draft', label: 'Save as Draft' },
                    { value: 'completed', label: 'Completed / Archived' },
                  ]}
                />
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-[#262626] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const tempPlan: AdvancedWorkoutPlan = {
                      planId: 'temp_preview',
                      title: title.trim() || 'Untitled Workout Plan',
                      description: description.trim() || 'Sample description',
                      category,
                      trainingObjectives,
                      trainingLevel,
                      trainerName: currentStaffName || 'GYM REVOLUTION Staff',
                      trainerId: currentStaffUid || 'preview_trainer',
                      exercises,
                      scheduleFrequency,
                      scheduledDays,
                      restDays: calculatedRestDays,
                      estimatedDuration,
                      startDate,
                      endDate: endDate || undefined,
                      trainerInstructions: trainerInstructions.trim() || undefined,
                      assignmentType,
                      status: planStatus,
                      createdAtIso: new Date().toISOString(),
                    };
                    setPreviewPlanData(tempPlan);
                    setPreviewModalOpen(true);
                  }}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Eye className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                  <span>Preview Full Plan</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || exercises.length === 0 || !title.trim()}
                    className="h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Saving...' : editingPlanId ? 'Update Workout Plan' : 'Publish & Assign Workout'}
                  </button>
                </div>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EXERCISE LIBRARY PICKER MODAL */}
      <AnimatePresence>
        {exercisePickerOpen && (
          <motion.div
            key="exercise-picker-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setExercisePickerOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white">
                    Select Exercises from Database
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">Gym exercise library</p>
                </div>
                <button
                  type="button"
                  onClick={() => setExercisePickerOpen(false)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {/* Search in picker */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="search"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search exercise name, target muscle..."
                  className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                />
                <CustomSelect
                  value={pickerCategory}
                  onChange={setPickerCategory}
                  ariaLabel="Filter by muscle group"
                  align="right"
                  options={[
                    { value: 'all', label: 'All Muscle Groups' },
                    ...['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio', 'Mobility', 'Full Body'].map(
                      (c) => ({ value: c, label: c })
                    ),
                  ]}
                />
              </div>

              {/* List */}
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {filteredPickerExercises.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#737373]">
                    No exercises match your filter. You can create new exercise guides in the Exercise Studio.
                  </div>
                ) : (
                  filteredPickerExercises.map((ex) => {
                    const alreadyAdded = exercises.some((e) => e.name === ex.title);

                    return (
                      <div
                        key={ex.contentId}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#262626] bg-[#121212] p-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {(ex.coverImage || ex.imageUrl) && (
                            <div className="h-11 w-16 rounded overflow-hidden bg-black shrink-0">
                              <SmartMediaImage
                                src={ex.coverImage || ex.imageUrl}
                                alt={ex.title}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{ex.title}</p>
                            <p className="text-xs text-[#A3A3A3] truncate">
                              {ex.category} &middot; Muscle: {ex.targetMuscleGroup || 'General'} &middot; {ex.equipment || 'Standard'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddFromLibrary(ex)}
                          className={`rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer shrink-0 ${
                            alreadyAdded
                              ? 'bg-[#1E1E1E] border border-[#2E2E2E] text-[#A3A3A3]'
                              : 'bg-[#DC2626] text-white hover:bg-[#EF4444]'
                          }`}
                        >
                          {alreadyAdded ? 'Added (+1)' : 'Add to Plan'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-3 border-t border-[#262626] flex justify-end">
                <button
                  type="button"
                  onClick={() => setExercisePickerOpen(false)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* WORKOUT PLAN PREVIEW MODAL */}
      <AnimatePresence>
        {previewModalOpen && previewPlanData && (
          <motion.div
            key="plan-preview-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setPreviewModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#161616] border border-[#262626] rounded-xl p-5 sm:p-6 my-auto space-y-5"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#262626] pb-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#121212] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4]">
                      {previewPlanData.category}
                    </span>
                    <span className="rounded bg-[#121212] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold text-[#A3A3A3]">
                      {previewPlanData.trainingLevel || 'All Levels'}
                    </span>
                  </div>
                  <h2 className="text-[15px] font-semibold tracking-tight text-white">
                    {previewPlanData.title}
                  </h2>
                  <p className="text-xs text-[#A3A3A3] leading-relaxed">{previewPlanData.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden bg-[#262626] rounded-xl border border-[#262626] text-xs">
                <div className="bg-[#121212] p-3">
                  <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Objective</span>
                  <span className="font-semibold text-white mt-0.5 block">{previewPlanData.trainingObjectives || 'Strength'}</span>
                </div>
                <div className="bg-[#121212] p-3">
                  <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Frequency</span>
                  <span className="font-semibold text-white mt-0.5 block">{previewPlanData.scheduleFrequency}</span>
                </div>
                <div className="bg-[#121212] p-3">
                  <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Duration</span>
                  <span className="font-semibold text-white mt-0.5 block">{previewPlanData.estimatedDuration || '60 min'}</span>
                </div>
                <div className="bg-[#121212] p-3">
                  <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Assigned Staff</span>
                  <span className="font-semibold text-white mt-0.5 block">{previewPlanData.trainerName}</span>
                </div>
              </div>

              {previewPlanData.trainerInstructions && (
                <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 text-xs text-[#D4D4D4]">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] block mb-1">
                    Coach Instructions
                  </span>
                  <p className="leading-relaxed">{previewPlanData.trainerInstructions}</p>
                </div>
              )}

              <div className="space-y-2.5">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                  Exercises &amp; Sequences ({previewPlanData.exercises.length})
                </h4>
                <div className="space-y-2.5">
                  {previewPlanData.exercises.map((ex, idx) => (
                    <div key={ex.exerciseId} className="rounded-lg border border-[#262626] bg-[#121212] p-3.5 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-white">
                          {idx + 1}. {ex.name}
                        </p>
                        <span className="text-[#D4D4D4] font-semibold tabular-nums">
                          {ex.sets} Sets &times; {ex.repetitions} (Rest: {ex.restDuration})
                        </span>
                      </div>
                      {ex.instructions && (
                        <p className="text-[#A3A3A3] text-xs leading-relaxed">
                          <strong className="text-[#D4D4D4]">Execution:</strong> {ex.instructions}
                        </p>
                      )}
                      {ex.mediaUrl && (
                        <div className="mt-2 pt-2 border-t border-[#262626]">
                          <SmartVideoPlayer src={ex.mediaUrl} title={ex.name} className="aspect-video max-h-48 w-full" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#262626] flex justify-end">
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer"
                >
                  Close Preview
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* WORKOUT SCHEDULE EDITOR MODAL */}
      <AnimatePresence>
        {scheduleModalOpen && schedulingPlan && (
          <motion.div
            key="schedule-editor-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setScheduleModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#161616] border border-[#262626] rounded-xl p-5 sm:p-6 my-auto space-y-5"
            >
              <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h2 className="text-[15px] font-semibold tracking-tight text-white">
                    Schedule: {schedulingPlan.title}
                  </h2>
                  <p className="text-xs text-[#A3A3A3]">
                    Organize training sessions, rest days, and day-specific movements for this workout program.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {successMsg && (
                <div className="rounded-lg border border-[#164E35] bg-[#0B2218] p-3 text-xs text-[#6EE7B7] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="space-y-3">
                {daySchedules.map((daySch, dayIndex) => (
                  <div
                    key={daySch.dayKey}
                    className={`rounded-xl border p-4 space-y-3 transition-colors ${
                      daySch.isRestDay
                        ? 'border-[#262626] bg-[#101010] opacity-75'
                        : 'border-[#262626] bg-[#121212]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] w-24">
                          {daySch.dayKey}
                        </span>
                        <input
                          type="text"
                          value={daySch.label}
                          onChange={(e) => {
                            const next = [...daySchedules];
                            next[dayIndex].label = e.target.value;
                            setDaySchedules(next);
                          }}
                          disabled={daySch.isRestDay}
                          placeholder="e.g. Chest and Triceps"
                          className="h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white min-w-[220px] disabled:opacity-50 focus:border-[#DC2626] focus:outline-none"
                        />
                      </div>

                      <CustomCheckbox
                        checked={daySch.isRestDay}
                        onChange={(checked) => {
                          const next = [...daySchedules];
                          next[dayIndex].isRestDay = checked;
                          if (checked) {
                            next[dayIndex].label = 'Rest Day';
                            next[dayIndex].exercises = [];
                          } else {
                            next[dayIndex].label = `${daySch.dayKey} Training Session`;
                          }
                          setDaySchedules(next);
                        }}
                        label={
                          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4]">
                            Rest Day
                          </span>
                        }
                      />
                    </div>

                    {!daySch.isRestDay && (
                      <div className="space-y-3 pl-0 sm:pl-24">
                        <input
                          type="text"
                          value={daySch.instructions || ''}
                          onChange={(e) => {
                            const next = [...daySchedules];
                            next[dayIndex].instructions = e.target.value;
                            setDaySchedules(next);
                          }}
                          placeholder="Day-specific coaching instructions (e.g. Focus on tempo and deep stretch)..."
                          className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                        />

                        {/* Exercises assigned to this day */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                              Exercises ({daySch.exercises.length})
                            </span>
                            <div className="w-56">
                              <CustomSelect
                                value=""
                                placeholder="+ Add exercise from plan"
                                ariaLabel={`Add exercise to ${daySch.dayKey}`}
                                align="right"
                                onChange={(selId) => {
                                  if (!selId) return;
                                  const matchEx = schedulingPlan.exercises.find((ex) => ex.exerciseId === selId);
                                  if (matchEx) {
                                    const next = [...daySchedules];
                                    next[dayIndex].exercises.push({ ...matchEx });
                                    setDaySchedules(next);
                                  }
                                }}
                                options={schedulingPlan.exercises.map((ex) => ({
                                  value: ex.exerciseId,
                                  label: ex.name,
                                }))}
                              />
                            </div>
                          </div>

                          {daySch.exercises.length === 0 ? (
                            <p className="text-xs text-[#737373] italic">No exercises added for this day yet.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {daySch.exercises.map((exItem, exIdx) => (
                                <div
                                  key={exItem.exerciseId + exIdx}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-[#262626] bg-[#161616] px-3 py-2 text-xs"
                                >
                                  <span className="font-semibold text-white truncate">
                                    {exIdx + 1}. {exItem.name} ({exItem.sets} Sets &times; {exItem.repetitions})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...daySchedules];
                                      next[dayIndex].exercises = next[dayIndex].exercises.filter((_, idx) => idx !== exIdx);
                                      setDaySchedules(next);
                                    }}
                                    className="text-[#A3A3A3] hover:text-[#FCA5A5] p-1 cursor-pointer"
                                    title="Remove from day"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#262626] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#404040] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveSchedule()}
                  className="h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Weekly Schedule'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* WORKOUT ASSIGNMENT MODAL */}
      <AnimatePresence>
        {assignModalOpen && (
          <motion.div
            key="assign-workout-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setAssignModalOpen(false)}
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
              className="relative w-full max-w-lg bg-[#161616] border border-[#262626] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white">
                    Assign Workout to Member
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Link a structured training plan directly to a member&apos;s account.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {successMsg && (
                <div className="rounded-lg border border-[#164E35] bg-[#0B2218] p-3 text-xs text-[#6EE7B7] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleAssignWorkoutToMember} className="space-y-3.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Select Member / Athlete <span className="text-[#EF4444]">*</span>
                  </label>
                  <CustomSelect
                    value={assignMemberUid}
                    onChange={setAssignMemberUid}
                    placeholder="Choose member from roster..."
                    ariaLabel="Select member"
                    options={[
                      { value: '', label: 'Choose member from roster...' },
                      ...members.map((m) => ({
                        value: m.uid,
                        label: `${m.displayName} (${m.email || m.phone}) — ${m.membershipStatus}`,
                      })),
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Select Workout Plan <span className="text-[#EF4444]">*</span>
                  </label>
                  <CustomSelect
                    value={assignPlanId}
                    onChange={setAssignPlanId}
                    placeholder="Choose workout plan..."
                    ariaLabel="Select workout plan"
                    options={[
                      { value: '', label: 'Choose workout plan...' },
                      ...plans.map((p) => ({
                        value: p.planId,
                        label: `${p.title} (${p.category} · ${p.exercises.length} exercises)`,
                      })),
                    ]}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Start Date <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomDatePicker
                      value={assignStartDate}
                      onChange={setAssignStartDate}
                      placeholder="Select start date"
                      ariaLabel="Assignment start date"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      End Date <span className="normal-case tracking-normal text-[#737373] font-normal">(optional)</span>
                    </label>
                    <CustomDatePicker
                      value={assignEndDate}
                      onChange={setAssignEndDate}
                      placeholder="Optional end date"
                      ariaLabel="Assignment end date"
                      align="right"
                      allowClear
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Personal Coaching Instructions <span className="normal-case tracking-normal text-[#737373] font-normal">(optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={assignInstructions}
                    onChange={(e) => setAssignInstructions(e.target.value)}
                    placeholder="Special instructions or targets for this specific athlete..."
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="pt-3 border-t border-[#262626] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignModalOpen(false)}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !assignMemberUid || !assignPlanId}
                    className="h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Assigning...' : 'Confirm Assignment'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* WORKOUT PROGRESS DETAILS MODAL */}
      <AnimatePresence>
        {progressDetailModalOpen && selectedProgressRecord && (
          <motion.div
            key="progress-detail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setProgressDetailModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#161616] border border-[#262626] rounded-xl p-5 sm:p-6 my-auto space-y-5"
            >
              {(() => {
                const targetPlan = plans.find((p) => p.planId === selectedProgressRecord.planId);
                const totalCount = targetPlan ? targetPlan.exercises.length : 1;
                const completedCount = selectedProgressRecord.completedExerciseIds ? selectedProgressRecord.completedExerciseIds.length : 0;
                const pct = Math.round((completedCount / totalCount) * 100);

                return (
                  <div className="space-y-5">
                    <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                      <div className="space-y-0.5">
                        <h2 className="text-[15px] font-semibold tracking-tight text-white">
                          Progress Details: {selectedProgressRecord.memberName || 'Athlete'}
                        </h2>
                        <p className="text-xs text-[#A3A3A3]">
                          Assigned Plan: <strong className="text-white">{selectedProgressRecord.planTitle || targetPlan?.title || 'Workout Program'}</strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setProgressDetailModalOpen(false)}
                        aria-label="Close modal"
                        className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>

                    {/* Overview Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden text-xs bg-[#262626] rounded-xl border border-[#262626]">
                      <div className="bg-[#121212] p-3">
                        <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Assignment Status</span>
                        <span className="font-semibold text-white mt-0.5 block uppercase">{selectedProgressRecord.status}</span>
                      </div>
                      <div className="bg-[#121212] p-3">
                        <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Completion</span>
                        <span className="font-semibold text-white mt-0.5 block tabular-nums">{pct}% ({completedCount}/{totalCount})</span>
                      </div>
                      <div className="bg-[#121212] p-3">
                        <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Sessions Logged</span>
                        <span className="font-semibold text-white mt-0.5 block tabular-nums">{selectedProgressRecord.completedSessionsCount || 1}</span>
                      </div>
                      <div className="bg-[#121212] p-3">
                        <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Last Activity</span>
                        <span className="font-semibold text-white mt-0.5 block tabular-nums">
                          {selectedProgressRecord.lastActivityIso ? new Date(selectedProgressRecord.lastActivityIso).toLocaleDateString() : 'Recent'}
                        </span>
                      </div>
                    </div>

                    {/* Exercise-Level Completion Breakdown */}
                    {targetPlan && (
                      <div className="space-y-2.5">
                        <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] flex items-center gap-2">
                          <Dumbbell className="h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
                          <span>Exercise-Level Completion Breakdown</span>
                        </h4>
                        <div className="space-y-2">
                          {targetPlan.exercises.map((ex, i) => {
                            const isDone = selectedProgressRecord.completedExerciseIds?.includes(ex.exerciseId);
                            return (
                              <div
                                key={ex.exerciseId}
                                className={`flex items-center justify-between p-3 rounded-lg border text-xs ${
                                  isDone
                                    ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                    : 'border-[#262626] bg-[#121212] text-[#A3A3A3]'
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <span className={`h-6 w-6 rounded-full font-semibold flex items-center justify-center shrink-0 tabular-nums ${isDone ? 'bg-[#10B981] text-black' : 'bg-[#1E1E1E] text-[#A3A3A3]'}`}>
                                    {isDone ? '✓' : i + 1}
                                  </span>
                                  <div>
                                    <p className="font-semibold text-white">{ex.name}</p>
                                    <p className="text-xs text-[#A3A3A3]">{ex.sets} Sets &times; {ex.repetitions} &middot; Rest: {ex.restDuration}</p>
                                  </div>
                                </div>
                                <span className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${isDone ? 'bg-[#164E35] text-[#6EE7B7]' : 'bg-[#1E1E1E] text-[#A3A3A3]'}`}>
                                  {isDone ? 'Completed' : 'Pending'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Member Feedback & Difficulty */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-1.5">
                        <h5 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Athlete Feedback &amp; Notes</h5>
                        <p className="text-xs text-[#D4D4D4] italic">
                          {selectedProgressRecord.sessionNotes || 'No session feedback notes provided yet by the member.'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-1.5">
                        <h5 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Reported Difficulty Rating</h5>
                        <p className="text-xs font-semibold uppercase text-white">
                          {selectedProgressRecord.difficultyFeedback ? selectedProgressRecord.difficultyFeedback.replace('_', ' ') : 'Moderate'}
                        </p>
                      </div>
                    </div>

                    {/* Trainer Feedback / Private Notes Input */}
                    <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
                      <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                        Private Trainer Coaching Notes &amp; Feedback
                      </h4>
                      <textarea
                        rows={3}
                        value={coachFeedbackInput}
                        onChange={(e) => setCoachFeedbackInput(e.target.value)}
                        placeholder="Add private coach feedback or adjustments for this athlete..."
                        className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleSaveCoachFeedback(selectedProgressRecord)}
                          disabled={!coachFeedbackInput.trim()}
                          className="h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white disabled:opacity-50 cursor-pointer"
                        >
                          Save Coach Note
                        </button>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="pt-3 border-t border-[#262626] flex items-center justify-between">
                      {targetPlan && canManage && (
                        <button
                          type="button"
                          onClick={() => {
                            setProgressDetailModalOpen(false);
                            handleOpenEdit(targetPlan);
                          }}
                          className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                          <span>Adjust Workout Plan</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setProgressDetailModalOpen(false)}
                        className="h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer ml-auto"
                      >
                        Close Audit
                      </button>
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
