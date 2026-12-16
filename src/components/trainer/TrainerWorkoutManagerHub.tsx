/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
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
import {
  AdvancedWorkoutPlan,
  GymContentRecord,
  MemberWorkoutProgressRecord,
  WorkoutDaySchedule,
  WorkoutExerciseItem,
} from '../../types/platform';
import { MemberDirectoryRow } from '../../modules/staff/types/staffPortal';
import { SAMPLE_ADVANCED_WORKOUT_PLANS } from '../../data/gymSeedData';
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
  const { user, profile } = useAuth();
  const [localPlans, setLocalPlans] = useState<AdvancedWorkoutPlan[]>(
    externalPlans ?? SAMPLE_ADVANCED_WORKOUT_PLANS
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
    <div className="space-y-8">
      {/* Top Banner Toolbar */}
      <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
              COACHING STUDIO &amp; ATHLETE ASSIGNMENTS
            </span>
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white mt-1">
              Workout Builder &amp; Member Tracking
            </h2>
            <p className="text-xs text-[#A1A1A1] mt-1">
              Build custom workout sequences, schedule training frequencies, assign to athletes, and monitor completed sessions in real-time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'plans'
                  ? 'bg-[#E11D2E] text-white shadow-lg shadow-[#E11D2E]/25'
                  : 'border border-[#2A2A2A] bg-[#161616] text-[#A1A1A1] hover:text-white'
              }`}
            >
              Workout Plans ({plans.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('assignments')}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'assignments'
                  ? 'bg-[#E11D2E] text-white shadow-lg shadow-[#E11D2E]/25'
                  : 'border border-[#2A2A2A] bg-[#161616] text-[#A1A1A1] hover:text-white'
              }`}
            >
              Member Assignments ({plans.filter((p) => p.assignmentType === 'specific').length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('progress')}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'progress'
                  ? 'bg-[#E11D2E] text-white shadow-lg shadow-[#E11D2E]/25'
                  : 'border border-[#2A2A2A] bg-[#161616] text-[#A1A1A1] hover:text-white'
              }`}
            >
              Athlete Progress ({progressRecords.length})
            </button>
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
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E11D2E] bg-[#1A0A0C] hover:bg-[#E11D2E]/20 px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-all cursor-pointer"
              >
                <Users className="h-4 w-4 text-[#EF3340]" />
                <span>Assign Workout</span>
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#E11D2E]/30 transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Create Workout Plan</span>
              </button>
            )}
          </div>
        </div>

        {activeTab === 'plans' && (
          <div className="flex flex-wrap items-center gap-3 border-t border-[#1C1C1C] pt-4">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search plan title, category, or athlete name..."
                className="w-full h-10 rounded-xl border border-[#262626] bg-[#090909] pl-9 pr-3 text-xs text-white"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-xl border border-[#262626] bg-[#090909] px-3 text-xs text-white"
            >
              <option value="all">All Categories</option>
              {TRAINING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={assignmentFilter}
              onChange={(e) => setAssignmentFilter(e.target.value)}
              className="h-10 rounded-xl border border-[#262626] bg-[#090909] px-3 text-xs text-white"
            >
              <option value="all">All Assignments</option>
              <option value="specific">Individual Member</option>
              <option value="all_members">All Club Members</option>
            </select>
          </div>
        )}
      </div>

      {/* TAB 1: WORKOUT PLANS GRID */}
      {activeTab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredPlans.map((p) => {
            const memberProgress = progressRecords.find((r) => r.planId === p.planId);
            const isCompleted = p.status === 'completed' || memberProgress?.status === 'completed';

            return (
              <div
                key={p.planId}
                className="rounded-2xl border border-[#242424] bg-[#111111] p-6 sm:p-8 flex flex-col justify-between shadow-xl hover:border-[#383838] transition-all"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-[#1E1E1E] border border-[#2E2E2E] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#EF3340]">
                      {p.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-[#0A0A0A] border border-[#262626] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#A1A1A1] flex items-center gap-1">
                        <Users className="h-3 w-3 text-[#EF3340]" />
                        <span>
                          {p.assignmentType === 'specific' && p.assignedMemberName
                            ? `Assigned: ${p.assignedMemberName}`
                            : p.assignmentType.toUpperCase()}
                        </span>
                      </span>
                      <span
                        className={`rounded px-2.5 py-1 text-[10px] font-bold uppercase ${
                          isCompleted
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800'
                            : 'bg-[#181818] text-[#D4D4D4] border border-[#282828]'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold uppercase tracking-wide text-white">
                      {p.title}
                    </h3>
                    <p className="text-xs text-[#9E9E9E] mt-1.5 line-clamp-2">
                      {p.description}
                    </p>
                  </div>

                  {p.trainingObjectives && (
                    <p className="text-[11px] text-[#C4C4C4]">
                      <strong className="text-white">Objective:</strong> {p.trainingObjectives} &middot;{' '}
                      <span className="text-[#EF3340] font-semibold">{p.trainingLevel || 'All Levels'}</span>
                    </p>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs text-[#B8B8B8] pt-2 border-t border-[#1A1A1A]">
                    <div className="flex items-center gap-2">
                      <Dumbbell className="h-4 w-4 text-[#EF3340]" />
                      <span>{p.exercises.length} Exercises</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-[#EF3340]" />
                      <span>{p.scheduleFrequency}</span>
                    </div>
                    {p.estimatedDuration && (
                      <div className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-[#EF3340]" />
                        <span>{p.estimatedDuration}</span>
                      </div>
                    )}
                  </div>

                  {p.scheduledDays && p.scheduledDays.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {p.scheduledDays.map((d) => (
                        <span
                          key={d}
                          className="rounded bg-[#1A0A0C] border border-[#EF3340]/30 px-2 py-0.5 text-[10px] font-semibold text-[#FCA5A5]"
                        >
                          {d.slice(0, 3)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-8 pt-4 border-t border-[#1C1C1C] flex items-center justify-between text-xs text-[#8E8E8E]">
                  <span>
                    By {p.trainerName} &middot; {new Date(p.createdAtIso).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewPlanData(p);
                        setPreviewModalOpen(true);
                      }}
                      className="rounded-lg border border-[#262626] bg-[#161616] px-2.5 py-1 text-[11px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer flex items-center gap-1"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#EF3340]" />
                      <span>Preview</span>
                    </button>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openScheduleEditor(p)}
                          className="rounded-lg border border-[#262626] bg-[#161616] px-2.5 py-1 text-[11px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer flex items-center gap-1"
                        >
                          <Calendar className="h-3.5 w-3.5 text-[#EF3340]" />
                          <span>Schedule</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(p)}
                          className="rounded-lg border border-[#262626] bg-[#161616] px-2.5 py-1 text-[11px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer flex items-center gap-1"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#EF3340]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(p.planId)}
                          title="Delete workout plan"
                          className="rounded border border-[#3E1A1E] bg-[#1C0A0D] p-1.5 text-[#FCA5A5] hover:bg-[#2A0E13] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: MEMBER PROGRESS & ACTIVITY TRACKER */}
      {activeTab === 'progress' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <Activity className="h-5 w-5 text-[#EF3340]" />
              <span>Athlete Completion &amp; Session Logs ({progressRecords.length})</span>
            </h3>
            <p className="text-xs text-[#A1A1A1]">
              Live member workout execution data, including completed sets/exercises, sessions logged, feedback notes, and difficulty ratings.
            </p>

            {progressRecords.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#8E8E8E]">
                No member workout logs recorded yet. Once members start checking off exercises and completing sessions, their progress will appear here in real-time.
              </div>
            ) : (
              <div className="divide-y divide-[#1E1E1E] rounded-xl border border-[#202020] bg-[#0A0A0A] overflow-hidden">
                {progressRecords.map((prog) => {
                  const targetPlan = plans.find((p) => p.planId === prog.planId);
                  const totalCount = targetPlan ? targetPlan.exercises.length : 1;
                  const completedCount = prog.completedExerciseIds ? prog.completedExerciseIds.length : 0;
                  const pct = Math.round((completedCount / totalCount) * 100);

                  return (
                    <div key={prog.progressId} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white text-sm">
                            {prog.memberName || 'Athlete'}
                          </span>
                          <span className="rounded bg-[#1E0C0E] border border-[#EF3340]/40 px-2 py-0.5 text-[10px] font-bold uppercase text-[#EF3340]">
                            {prog.planTitle || targetPlan?.title || 'Assigned Plan'}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              prog.status === 'completed'
                                ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                                : 'bg-amber-950/80 text-amber-400 border border-amber-800'
                            }`}
                          >
                            {prog.status === 'completed' ? 'Session Complete' : 'In Progress'}
                          </span>
                        </div>

                        <p className="text-[11px] text-[#8E8E8E]">
                          Progress: <strong className="text-white">{completedCount}</strong> of {totalCount} exercises ({pct}%) &middot;{' '}
                          {prog.completedSessionsCount || 0} completed session(s) logged
                        </p>

                        {prog.sessionNotes && (
                          <div className="rounded-lg bg-[#141414] border border-[#242424] p-2.5 text-[11px] text-[#D4D4D4] italic">
                            <strong className="text-[#EF3340] not-italic mr-1">Athlete Feedback:</strong>
                            {prog.sessionNotes}
                          </div>
                        )}

                        {prog.difficultyFeedback && (
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <span className="text-[#8E8E8E]">Reported Difficulty:</span>
                            <span className="font-bold uppercase text-[#FCA5A5] bg-[#1E0A0D] px-2 py-0.5 rounded border border-[#EF3340]/30">
                              {prog.difficultyFeedback.replace('_', ' ')}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right space-y-1">
                          <span className="text-[10px] text-[#7A7A7A] block">
                            Last Activity: {prog.lastActivityIso ? new Date(prog.lastActivityIso).toLocaleString() : 'Recent'}
                          </span>
                          <div className="w-32 h-2 rounded-full bg-[#202020] overflow-hidden ml-auto">
                            <div
                              className={`h-full ${pct === 100 ? 'bg-emerald-500' : 'bg-[#EF3340]'}`}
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
                          className="rounded-lg border border-[#262626] bg-[#1A1A1A] px-3 py-2 text-[11px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer flex items-center gap-1"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#EF3340]" />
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

      {/* CREATE / EDIT WORKOUT MODAL */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-10 shadow-2xl my-auto space-y-6">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2.5 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-[#202020] pb-5">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">COACH WORKOUT BUILDER</span>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white mt-1">
                {editingPlanId ? 'Edit Workout Plan & Assignments' : 'Create & Assign Workout Plan'}
              </h2>
            </div>

            {successMsg && (
              <div className="rounded-xl border border-emerald-900 bg-emerald-950/40 p-4 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handlePublishWorkout} className="space-y-6">
              {/* Title & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Workout Plan Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. 12-Week Hypertrophy & Power Block"
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  >
                    {TRAINING_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Training Level & Objectives */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Training Level</label>
                  <select
                    value={trainingLevel}
                    onChange={(e) => setTrainingLevel(e.target.value as typeof trainingLevel)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  >
                    <option value="Beginner">Beginner (Foundations &amp; Form)</option>
                    <option value="Intermediate">Intermediate (Progressive Overload)</option>
                    <option value="Advanced">Advanced (High Volume / Intensity)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Primary Objective</label>
                  <select
                    value={trainingObjectives}
                    onChange={(e) => setTrainingObjectives(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  >
                    {TRAINING_OBJECTIVES.map((obj) => (
                      <option key={obj} value={obj}>
                        {obj}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Goals, periodization, and athletic breakdown of this workout plan..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              {/* Scheduling Section */}
              <div className="rounded-2xl border border-[#262626] bg-[#141414] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-sm font-bold uppercase text-white flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#EF3340]" />
                    <span>Workout Schedule &amp; Training Days</span>
                  </h4>
                  <span className="text-[10px] text-[#8E8E8E]">Select days active in the gym</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {ALL_DAYS.map((day) => {
                    const isSelected = scheduledDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleScheduledDay(day)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#E11D2E] text-white shadow-md shadow-[#E11D2E]/25'
                            : 'bg-[#0E0E0E] text-[#8E8E8E] border border-[#2A2A2A] hover:text-white'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#8E8E8E] mb-1">Frequency</label>
                    <input
                      type="text"
                      value={scheduleFrequency}
                      onChange={(e) => setScheduleFrequency(e.target.value)}
                      placeholder="e.g. 3 Days / Week"
                      className="w-full rounded-xl border border-[#262626] bg-[#0E0E0E] p-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#8E8E8E] mb-1">Duration / Session</label>
                    <input
                      type="text"
                      value={estimatedDuration}
                      onChange={(e) => setEstimatedDuration(e.target.value)}
                      placeholder="e.g. 45 - 60 min"
                      className="w-full rounded-xl border border-[#262626] bg-[#0E0E0E] p-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#8E8E8E] mb-1">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-xl border border-[#262626] bg-[#0E0E0E] p-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#8E8E8E] mb-1">End Date (Optional)</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full rounded-xl border border-[#262626] bg-[#0E0E0E] p-2.5 text-xs text-white"
                    />
                  </div>
                </div>

                {calculatedRestDays.length > 0 && (
                  <p className="text-[11px] text-[#A1A1A1]">
                    <strong className="text-white">Scheduled Rest Days:</strong> {calculatedRestDays.join(', ')}
                  </p>
                )}
              </div>

              {/* Member Assignment Section */}
              <div className="rounded-2xl border border-[#262626] bg-[#141414] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-sm font-bold uppercase text-white flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-[#EF3340]" />
                    <span>Member Assignment &amp; Target</span>
                  </h4>
                  <span className="text-[10px] text-[#8E8E8E]">Target athlete or group</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Assignment Type</label>
                    <select
                      value={assignmentType}
                      onChange={(e) => setAssignmentType(e.target.value as 'all' | 'specific' | 'group')}
                      className="w-full rounded-xl border border-[#262626] bg-[#0E0E0E] p-3 text-xs text-white"
                    >
                      <option value="all">All Eligible Members</option>
                      <option value="specific">Specific Individual Member</option>
                      <option value="group">Selected Member Group</option>
                    </select>
                  </div>

                  {assignmentType === 'specific' && (
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Select Member</label>
                      <select
                        value={selectedMemberUid}
                        onChange={(e) => setSelectedMemberUid(e.target.value)}
                        required={assignmentType === 'specific'}
                        className="w-full rounded-xl border border-[#262626] bg-[#0E0E0E] p-3 text-xs text-white"
                      >
                        <option value="">-- Choose Athlete from Roster --</option>
                        {members.map((m) => (
                          <option key={m.uid} value={m.uid}>
                            {m.displayName} ({m.phone || m.email}) &middot; Goal: {m.preferredGoal || 'General'}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {selectedMemberExistingPlan && (
                  <div className="rounded-xl border border-amber-900/60 bg-amber-950/30 p-3.5 text-xs text-amber-300 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                    <span>
                      Notice: This member currently has an active plan (<strong>{selectedMemberExistingPlan.title}</strong>). Assigning this new workout plan will update their primary program.
                    </span>
                  </div>
                )}
              </div>

              {/* Exercises Builder */}
              <div className="rounded-2xl border border-[#262626] bg-[#161616] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-sm font-bold uppercase tracking-wide text-white flex items-center gap-2">
                      <Dumbbell className="h-4 w-4 text-[#EF3340]" />
                      <span>Exercises in this Plan ({exercises.length})</span>
                    </h4>
                    <p className="text-[10px] text-[#8E8E8E] mt-0.5">
                      Use the up/down arrows to reorder custom sequencing.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExercisePickerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer shadow-md shadow-[#E11D2E]/25"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>+ Pick from Gym Exercise Library</span>
                    </button>
                  </div>
                </div>

                {/* Exercises list */}
                {exercises.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#2B2B2B] p-8 text-center text-xs text-[#8E8E8E]">
                    No exercises added to this plan yet. Click &quot;+ Pick from Gym Exercise Library&quot; or add a custom movement below.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                    {exercises.map((ex, i) => (
                      <div
                        key={ex.exerciseId}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#111111] p-3.5 text-xs hover:border-[#383838] transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="h-6 w-6 rounded-full bg-[#1A1A1A] text-[#EF3340] font-bold flex items-center justify-center shrink-0">
                            {i + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-bold text-white truncate">{ex.name}</p>
                              {ex.targetMuscleGroup && (
                                <span className="rounded bg-[#1A1A1A] px-2 py-0.5 text-[10px] font-semibold text-[#8E8E8E]">
                                  {ex.targetMuscleGroup}
                                </span>
                              )}
                              {ex.mediaUrl && (
                                <span className="inline-flex items-center gap-1 rounded bg-[#1E0C0E] border border-[#E11D2E]/40 px-2 py-0.5 text-[10px] font-bold uppercase text-[#EF3340]">
                                  <Video className="h-3 w-3" />
                                  <span>Video Demo</span>
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#A1A1A1] mt-0.5">
                              {ex.sets} Sets &times; {ex.repetitions} &middot; Rest: {ex.restDuration}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center">
                          <button
                            type="button"
                            disabled={i === 0}
                            onClick={() => moveExercise(i, 'up')}
                            className="p-1 rounded bg-[#1E1E1E] text-white hover:bg-[#333] disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={i === exercises.length - 1}
                            onClick={() => moveExercise(i, 'down')}
                            className="p-1 rounded bg-[#1E1E1E] text-white hover:bg-[#333] disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveExercise(ex.exerciseId)}
                            className="p-1 rounded bg-[#1F0A0D] text-[#FCA5A5] hover:bg-[#2A0E13] cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick Custom Exercise Adder */}
                <div className="border-t border-[#222] pt-4 space-y-3">
                  <p className="text-[11px] font-bold uppercase text-[#EF3340]">+ Add Custom Exercise</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={newExName}
                      onChange={(e) => setNewExName(e.target.value)}
                      placeholder="Exercise Name..."
                      className="rounded-xl border border-[#262626] bg-[#121212] p-2.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={newExReps}
                      onChange={(e) => setNewExReps(e.target.value)}
                      placeholder="Reps (e.g. 10 - 12)"
                      className="rounded-xl border border-[#262626] bg-[#121212] p-2.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={newExRest}
                      onChange={(e) => setNewExRest(e.target.value)}
                      placeholder="Rest (e.g. 60s)"
                      className="rounded-xl border border-[#262626] bg-[#121212] p-2.5 text-xs text-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={newExInstructions}
                    onChange={(e) => setNewExInstructions(e.target.value)}
                    placeholder="Execution Instructions &amp; Form Tips..."
                    className="w-full rounded-xl border border-[#262626] bg-[#121212] p-2.5 text-xs text-white"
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
                    className="rounded-xl bg-[#222] hover:bg-[#333] px-4 py-2.5 text-xs font-semibold uppercase text-white transition-colors cursor-pointer"
                  >
                    + Add Custom Exercise to Plan
                  </button>
                </div>
              </div>

              {/* Staff Instructions & Notes */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Staff Instructions &amp; Safety Protocols</label>
                <textarea
                  rows={2}
                  value={trainerInstructions}
                  onChange={(e) => setTrainerInstructions(e.target.value)}
                  placeholder="Special instructions, progressive overload guidance, or injury adaptations..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              {/* Status */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Plan Status</label>
                <select
                  value={planStatus}
                  onChange={(e) => setPlanStatus(e.target.value as typeof planStatus)}
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                >
                  <option value="published">Published &amp; Active</option>
                  <option value="draft">Save as Draft</option>
                  <option value="completed">Completed / Archived</option>
                </select>
              </div>

              {/* Footer Actions */}
              <div className="pt-4 border-t border-[#202020] flex flex-wrap items-center justify-between gap-3">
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
                  className="rounded-xl border border-[#2A2A2A] bg-[#161616] hover:bg-[#202020] px-5 py-3 text-xs font-semibold uppercase text-white cursor-pointer flex items-center gap-1.5"
                >
                  <Eye className="h-4 w-4 text-[#EF3340]" />
                  <span>Preview Full Plan</span>
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="rounded-xl bg-[#1A1A1A] px-5 py-3 text-xs font-semibold uppercase text-[#A1A1A1] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || exercises.length === 0 || !title.trim()}
                    className="rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-8 py-3 font-display text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 shadow-lg shadow-[#E11D2E]/25"
                  >
                    {saving ? 'Saving...' : editingPlanId ? 'Update Workout Plan' : 'Publish & Assign Workout'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EXERCISE LIBRARY PICKER MODAL */}
      {exercisePickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-8 shadow-2xl my-auto space-y-5">
            <div className="flex items-center justify-between border-b border-[#222] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">GYM LIBRARY</span>
                <h3 className="font-display text-xl font-bold uppercase text-white mt-0.5">
                  Select Exercises from Database
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExercisePickerOpen(false)}
                className="rounded-xl bg-black/80 border border-[#333] p-2 text-[#A1A1A1] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Search in picker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search exercise name, target muscle..."
                className="w-full h-10 rounded-xl border border-[#262626] bg-[#0E0E0E] px-3 text-xs text-white"
              />
              <select
                value={pickerCategory}
                onChange={(e) => setPickerCategory(e.target.value)}
                className="w-full h-10 rounded-xl border border-[#262626] bg-[#0E0E0E] px-3 text-xs text-white"
              >
                <option value="all">All Muscle Groups</option>
                {['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio', 'Mobility', 'Full Body'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* List */}
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {filteredPickerExercises.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#8E8E8E]">
                  No exercises match your filter. You can create new exercise guides in the Exercise Studio.
                </div>
              ) : (
                filteredPickerExercises.map((ex) => {
                  const alreadyAdded = exercises.some((e) => e.name === ex.title);

                  return (
                    <div
                      key={ex.contentId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#242424] bg-[#141414] p-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {(ex.coverImage || ex.imageUrl) && (
                          <div className="h-12 w-16 rounded overflow-hidden bg-black shrink-0">
                            <SmartMediaImage
                              src={ex.coverImage || ex.imageUrl}
                              alt={ex.title}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-white truncate">{ex.title}</p>
                          <p className="text-[11px] text-[#8E8E8E] truncate">
                            {ex.category} &middot; Muscle: {ex.targetMuscleGroup || 'General'} &middot; {ex.equipment || 'Standard'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddFromLibrary(ex)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-bold uppercase transition-all cursor-pointer shrink-0 ${
                          alreadyAdded
                            ? 'bg-[#1C1C1C] border border-[#333] text-[#A1A1A1]'
                            : 'bg-[#E11D2E] text-white hover:bg-[#DC2626]'
                        }`}
                      >
                        {alreadyAdded ? 'Added (+1)' : '+ Add to Plan'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-3 border-t border-[#222] flex justify-end">
              <button
                type="button"
                onClick={() => setExercisePickerOpen(false)}
                className="rounded-xl bg-[#222] hover:bg-[#333] px-5 py-2.5 text-xs font-semibold uppercase text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WORKOUT PLAN PREVIEW MODAL */}
      {previewModalOpen && previewPlanData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-10 shadow-2xl my-auto space-y-6">
            <button
              type="button"
              onClick={() => setPreviewModalOpen(false)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2.5 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-2 border-b border-[#222] pb-5">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#1E0C0E] border border-[#EF3340]/40 px-3 py-1 text-[10px] font-bold uppercase text-[#EF3340]">
                  {previewPlanData.category}
                </span>
                <span className="rounded bg-[#1A1A1A] border border-[#2C2C2C] px-3 py-1 text-[10px] font-semibold text-white">
                  {previewPlanData.trainingLevel || 'All Levels'}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                {previewPlanData.title}
              </h2>
              <p className="text-xs text-[#A1A1A1] leading-relaxed">{previewPlanData.description}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#161616] rounded-2xl border border-[#222] p-4 text-xs">
              <div>
                <span className="text-[#8E8E8E] block uppercase text-[10px]">Objective</span>
                <span className="font-bold text-white mt-0.5 block">{previewPlanData.trainingObjectives || 'Strength'}</span>
              </div>
              <div>
                <span className="text-[#8E8E8E] block uppercase text-[10px]">Frequency</span>
                <span className="font-bold text-white mt-0.5 block">{previewPlanData.scheduleFrequency}</span>
              </div>
              <div>
                <span className="text-[#8E8E8E] block uppercase text-[10px]">Duration</span>
                <span className="font-bold text-white mt-0.5 block">{previewPlanData.estimatedDuration || '60 min'}</span>
              </div>
              <div>
                <span className="text-[#8E8E8E] block uppercase text-[10px]">Assigned Staff</span>
                <span className="font-bold text-white mt-0.5 block">{previewPlanData.trainerName}</span>
              </div>
            </div>

            {previewPlanData.trainerInstructions && (
              <div className="rounded-2xl border border-[#262626] bg-[#161616] p-4 text-xs text-[#D4D4D4]">
                <strong className="text-[#EF3340] uppercase tracking-wider block mb-1">Coach Instructions:</strong>
                <p className="leading-relaxed">{previewPlanData.trainerInstructions}</p>
              </div>
            )}

            <div className="space-y-3">
              <h4 className="font-display text-sm font-bold uppercase text-white">
                Exercises &amp; Sequences ({previewPlanData.exercises.length})
              </h4>
              <div className="space-y-3">
                {previewPlanData.exercises.map((ex, idx) => (
                  <div key={ex.exerciseId} className="rounded-xl border border-[#242424] bg-[#141414] p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-white text-sm">
                        {idx + 1}. {ex.name}
                      </p>
                      <span className="text-[#EF3340] font-bold">
                        {ex.sets} Sets &times; {ex.repetitions} (Rest: {ex.restDuration})
                      </span>
                    </div>
                    {ex.instructions && (
                      <p className="text-[#A1A1A1] text-[11px] leading-relaxed">
                        <strong>Execution:</strong> {ex.instructions}
                      </p>
                    )}
                    {ex.mediaUrl && (
                      <div className="mt-2 pt-2 border-t border-[#202020]">
                        <SmartVideoPlayer src={ex.mediaUrl} title={ex.name} className="aspect-video max-h-48 w-full" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#222] flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="rounded-xl bg-[#222] hover:bg-[#333] px-6 py-2.5 text-xs font-semibold uppercase text-white"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WORKOUT SCHEDULE EDITOR MODAL */}
      {scheduleModalOpen && schedulingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-10 shadow-2xl my-auto space-y-6">
            <button
              type="button"
              onClick={() => setScheduleModalOpen(false)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2.5 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-[#202020] pb-5">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">WEEKLY SCHEDULE EDITOR</span>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white mt-1">
                Schedule: {schedulingPlan.title}
              </h2>
              <p className="text-xs text-[#A1A1A1] mt-1">
                Organize training sessions, rest days, and day-specific movements for this workout program.
              </p>
            </div>

            {successMsg && (
              <div className="rounded-xl border border-emerald-900 bg-emerald-950/40 p-4 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="space-y-4">
              {daySchedules.map((daySch, dayIndex) => (
                <div
                  key={daySch.dayKey}
                  className={`rounded-2xl border p-5 space-y-4 transition-all ${
                    daySch.isRestDay
                      ? 'border-[#222] bg-[#0C0C0C] opacity-75'
                      : 'border-[#262626] bg-[#161616]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="font-display text-sm font-bold uppercase tracking-wider text-[#EF3340] w-28">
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
                        className="rounded-xl border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white min-w-[240px] disabled:opacity-50"
                      />
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-[#D4D4D4]">
                        <input
                          type="checkbox"
                          checked={daySch.isRestDay}
                          onChange={(e) => {
                            const next = [...daySchedules];
                            next[dayIndex].isRestDay = e.target.checked;
                            if (e.target.checked) {
                              next[dayIndex].label = 'Rest Day';
                              next[dayIndex].exercises = [];
                            } else {
                              next[dayIndex].label = `${daySch.dayKey} Training Session`;
                            }
                            setDaySchedules(next);
                          }}
                          className="rounded border-[#333] bg-[#0A0A0A] text-[#EF3340] h-4 w-4"
                        />
                        <span className="font-semibold uppercase tracking-wider">Rest Day</span>
                      </label>
                    </div>
                  </div>

                  {!daySch.isRestDay && (
                    <div className="space-y-3 pl-0 sm:pl-28">
                      <input
                        type="text"
                        value={daySch.instructions || ''}
                        onChange={(e) => {
                          const next = [...daySchedules];
                          next[dayIndex].instructions = e.target.value;
                          setDaySchedules(next);
                        }}
                        placeholder="Day-specific coaching instructions (e.g. Focus on tempo and deep stretch)..."
                        className="w-full rounded-xl border border-[#262626] bg-[#101010] p-2.5 text-xs text-white"
                      />

                      {/* Exercises assigned to this day */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase text-[#A1A1A1]">
                            Exercises ({daySch.exercises.length})
                          </span>
                          <select
                            onChange={(e) => {
                              const selId = e.target.value;
                              if (!selId) return;
                              const matchEx = schedulingPlan.exercises.find((ex) => ex.exerciseId === selId);
                              if (matchEx) {
                                const next = [...daySchedules];
                                next[dayIndex].exercises.push({ ...matchEx });
                                setDaySchedules(next);
                              }
                              e.target.value = '';
                            }}
                            className="rounded-lg border border-[#262626] bg-[#101010] px-3 py-1 text-xs text-white cursor-pointer"
                          >
                            <option value="">+ Add exercise from plan</option>
                            {schedulingPlan.exercises.map((ex) => (
                              <option key={ex.exerciseId} value={ex.exerciseId}>
                                {ex.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {daySch.exercises.length === 0 ? (
                          <p className="text-[11px] text-[#7A7A7A] italic">No exercises added for this day yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {daySch.exercises.map((exItem, exIdx) => (
                              <div
                                key={exItem.exerciseId + exIdx}
                                className="flex items-center justify-between gap-2 rounded-xl border border-[#222] bg-[#111111] px-3 py-2 text-xs"
                              >
                                <span className="font-bold text-white truncate">
                                  {exIdx + 1}. {exItem.name} ({exItem.sets} Sets &times; {exItem.repetitions})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [...daySchedules];
                                    next[dayIndex].exercises = next[dayIndex].exercises.filter((_, idx) => idx !== exIdx);
                                    setDaySchedules(next);
                                  }}
                                  className="text-[#DC2626] hover:text-red-400 p-1"
                                  title="Remove from day"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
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

            <div className="pt-4 border-t border-[#202020] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="rounded-xl bg-[#1A1A1A] px-5 py-3 text-xs font-semibold uppercase text-[#A1A1A1] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveSchedule()}
                className="rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-8 py-3 font-display text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 shadow-lg shadow-[#E11D2E]/25"
              >
                {saving ? 'Saving...' : 'Save Weekly Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: MEMBER ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                  <Users className="h-5 w-5 text-[#EF3340]" />
                  <span>Individual Member Workout Assignments ({plans.filter((p) => p.assignmentType === 'specific').length})</span>
                </h3>
                <p className="text-xs text-[#A1A1A1]">
                  Manage active, upcoming, paused, and completed workout assignments assigned to specific club members.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={assignmentStatusFilter}
                  onChange={(e) => setAssignmentStatusFilter(e.target.value as typeof assignmentStatusFilter)}
                  className="h-10 rounded-xl border border-[#262626] bg-[#090909] px-3 text-xs text-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">Active / Published</option>
                  <option value="completed">Completed</option>
                  <option value="draft">Paused / Draft</option>
                </select>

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
                  className="inline-flex items-center gap-2 rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#E11D2E]/30 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Assign Workout</span>
                </button>
              </div>
            </div>

            {plans.filter((p) => p.assignmentType === 'specific').length === 0 ? (
              <div className="py-12 text-center text-xs text-[#8E8E8E] border border-dashed border-[#262626] rounded-2xl">
                No member workout assignments found. Click &quot;Assign Workout&quot; to link a training plan to a member.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                {plans
                  .filter((p) => p.assignmentType === 'specific')
                  .filter((p) => assignmentStatusFilter === 'all' || p.status === assignmentStatusFilter)
                  .map((p) => {
                    const assignedMember = members.find((m) => m.uid === p.memberId);
                    const memberProg = progressRecords.find((r) => r.planId === p.planId);

                    return (
                      <div
                        key={p.planId}
                        className="rounded-2xl border border-[#262626] bg-[#141414] p-6 space-y-4 shadow-xl"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-[#1E0C0E] border border-[#EF3340]/40 px-2.5 py-1 text-[10px] font-bold uppercase text-[#EF3340]">
                            {p.category}
                          </span>
                          <span
                            className={`rounded px-2.5 py-1 text-[10px] font-bold uppercase ${
                              p.status === 'published'
                                ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800'
                                : 'bg-amber-950/60 text-amber-300 border border-amber-800'
                            }`}
                          >
                            {p.status === 'published' ? 'Active Assignment' : p.status}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-white font-bold text-sm">
                            <Users className="h-4 w-4 text-[#EF3340]" />
                            <span>{p.assignedMemberName || assignedMember?.displayName || 'Gym Athlete'}</span>
                            {assignedMember && (
                              <span className="text-[10px] text-[#8E8E8E] font-normal">
                                ({assignedMember.membershipStatus})
                              </span>
                            )}
                          </div>
                          <h4 className="font-display text-base font-bold uppercase text-white">
                            {p.title}
                          </h4>
                          <p className="text-xs text-[#9E9E9E] line-clamp-2">{p.description}</p>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-[#0E0E0E] rounded-xl border border-[#202020] p-3">
                          <div>
                            <span className="text-[10px] uppercase text-[#8E8E8E] block">Start Date</span>
                            <span className="font-bold text-white">{p.startDate || 'Immediate'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase text-[#8E8E8E] block">End Date</span>
                            <span className="font-bold text-white">{p.endDate || 'Ongoing'}</span>
                          </div>
                        </div>

                        {p.trainerInstructions && (
                          <p className="text-[11px] text-[#C4C4C4] italic">
                            <strong className="text-[#EF3340] not-italic font-semibold">Instructions:</strong> {p.trainerInstructions}
                          </p>
                        )}

                        <div className="pt-3 border-t border-[#202020] flex items-center justify-between text-xs">
                          <span className="text-[#8E8E8E]">
                            Progress: <strong className="text-white">{memberProg?.completedExerciseIds?.length || 0}</strong> / {p.exercises.length}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewPlanData(p);
                                setPreviewModalOpen(true);
                              }}
                              className="rounded-lg border border-[#262626] bg-[#1A1A1A] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer"
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(p.planId)}
                              className="rounded-lg border border-[#3E1A1E] bg-[#1C0A0D] px-3 py-1.5 text-[11px] font-semibold uppercase text-[#FCA5A5] hover:bg-[#2A0E13] cursor-pointer"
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

      {/* WORKOUT ASSIGNMENT MODAL */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-lg bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-8 shadow-2xl my-auto space-y-6">
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-[#222] pb-4">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">COACHING ASSIGNMENT STUDIO</span>
              <h3 className="font-display text-xl font-bold uppercase text-white mt-0.5">
                Assign Workout to Member
              </h3>
              <p className="text-xs text-[#8E8E8E] mt-1">
                Link a structured training plan directly to a member&apos;s account. It will immediately appear in their Member Workout portal.
              </p>
            </div>

            {successMsg && (
              <div className="rounded-xl border border-emerald-900 bg-emerald-950/40 p-3.5 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleAssignWorkoutToMember} className="space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">
                  Select Member / Athlete
                </label>
                <select
                  required
                  value={assignMemberUid}
                  onChange={(e) => setAssignMemberUid(e.target.value)}
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                >
                  <option value="">-- Choose Member from Roster --</option>
                  {members.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.email || m.phone}) &middot; Status: {m.membershipStatus}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">
                  Select Workout Plan
                </label>
                <select
                  required
                  value={assignPlanId}
                  onChange={(e) => setAssignPlanId(e.target.value)}
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                >
                  <option value="">-- Choose Workout Plan --</option>
                  {plans.map((p) => (
                    <option key={p.planId} value={p.planId}>
                      {p.title} ({p.category} &middot; {p.exercises.length} exercises)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Start Date</label>
                  <input
                    type="date"
                    required
                    value={assignStartDate}
                    onChange={(e) => setAssignStartDate(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">End Date (Optional)</label>
                  <input
                    type="date"
                    value={assignEndDate}
                    onChange={(e) => setAssignEndDate(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">
                  Personal Coaching Instructions (Optional)
                </label>
                <textarea
                  rows={2}
                  value={assignInstructions}
                  onChange={(e) => setAssignInstructions(e.target.value)}
                  placeholder="Special instructions or targets for this specific athlete..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              <div className="pt-3 border-t border-[#222] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="rounded-xl bg-[#1A1A1A] px-5 py-2.5 text-xs font-semibold uppercase text-[#A1A1A1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !assignMemberUid || !assignPlanId}
                  className="rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 cursor-pointer shadow-lg shadow-[#E11D2E]/25"
                >
                  {saving ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WORKOUT PROGRESS DETAILS MODAL */}
      {progressDetailModalOpen && selectedProgressRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-10 shadow-2xl my-auto space-y-6">
            <button
              type="button"
              onClick={() => setProgressDetailModalOpen(false)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2.5 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {(() => {
              const targetPlan = plans.find((p) => p.planId === selectedProgressRecord.planId);
              const totalCount = targetPlan ? targetPlan.exercises.length : 1;
              const completedCount = selectedProgressRecord.completedExerciseIds ? selectedProgressRecord.completedExerciseIds.length : 0;
              const pct = Math.round((completedCount / totalCount) * 100);

              return (
                <div className="space-y-6">
                  <div className="border-b border-[#202020] pb-5 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">ATHLETE PROGRESS AUDIT</span>
                    <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                      Progress Details: {selectedProgressRecord.memberName || 'Athlete'}
                    </h2>
                    <p className="text-xs text-[#A1A1A1]">
                      Assigned Plan: <strong className="text-white">{selectedProgressRecord.planTitle || targetPlan?.title || 'Workout Program'}</strong>
                    </p>
                  </div>

                  {/* Overview Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#161616] rounded-2xl border border-[#222] p-4">
                    <div>
                      <span className="text-[#8E8E8E] block uppercase text-[10px]">Assignment Status</span>
                      <span className="font-bold text-white mt-0.5 block uppercase">{selectedProgressRecord.status}</span>
                    </div>
                    <div>
                      <span className="text-[#8E8E8E] block uppercase text-[10px]">Overall Completion</span>
                      <span className="font-bold text-[#EF3340] mt-0.5 block">{pct}% ({completedCount} / {totalCount} exercises)</span>
                    </div>
                    <div>
                      <span className="text-[#8E8E8E] block uppercase text-[10px]">Completed Sessions</span>
                      <span className="font-bold text-white mt-0.5 block">{selectedProgressRecord.completedSessionsCount || 1} Sessions Logged</span>
                    </div>
                    <div>
                      <span className="text-[#8E8E8E] block uppercase text-[10px]">Last Activity</span>
                      <span className="font-bold text-white mt-0.5 block tabular-nums">
                        {selectedProgressRecord.lastActivityIso ? new Date(selectedProgressRecord.lastActivityIso).toLocaleDateString() : 'Recent'}
                      </span>
                    </div>
                  </div>

                  {/* Exercise-Level Completion Breakdown */}
                  {targetPlan && (
                    <div className="space-y-3">
                      <h4 className="font-display text-sm font-bold uppercase text-white flex items-center gap-2">
                        <Dumbbell className="h-4 w-4 text-[#EF3340]" />
                        <span>Exercise-Level Completion Breakdown</span>
                      </h4>
                      <div className="space-y-2">
                        {targetPlan.exercises.map((ex, i) => {
                          const isDone = selectedProgressRecord.completedExerciseIds?.includes(ex.exerciseId);
                          return (
                            <div
                              key={ex.exerciseId}
                              className={`flex items-center justify-between p-3.5 rounded-xl border text-xs ${
                                isDone
                                  ? 'border-emerald-900/60 bg-emerald-950/20 text-emerald-300'
                                  : 'border-[#262626] bg-[#161616] text-[#A1A1A1]'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <span className={`h-6 w-6 rounded-full font-bold flex items-center justify-center shrink-0 ${isDone ? 'bg-emerald-600 text-white' : 'bg-[#222] text-[#8E8E8E]'}`}>
                                  {isDone ? '✓' : i + 1}
                                </span>
                                <div>
                                  <p className="font-bold text-white">{ex.name}</p>
                                  <p className="text-[11px] text-[#8E8E8E]">{ex.sets} Sets &times; {ex.repetitions} &middot; Rest: {ex.restDuration}</p>
                                </div>
                              </div>
                              <span className={`rounded px-2.5 py-1 text-[10px] font-bold uppercase ${isDone ? 'bg-emerald-900 text-emerald-200' : 'bg-[#222] text-[#8E8E8E]'}`}>
                                {isDone ? 'Completed' : 'Pending'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Member Feedback & Difficulty */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-[#262626] bg-[#161616] p-4 space-y-2">
                      <h5 className="font-display text-xs font-bold uppercase text-white">Athlete Feedback &amp; Notes</h5>
                      <p className="text-xs text-[#C4C4C4] italic">
                        {selectedProgressRecord.sessionNotes || 'No session feedback notes provided yet by the member.'}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#262626] bg-[#161616] p-4 space-y-2">
                      <h5 className="font-display text-xs font-bold uppercase text-white">Reported Difficulty Rating</h5>
                      <p className="text-xs font-bold uppercase text-[#EF3340]">
                        {selectedProgressRecord.difficultyFeedback ? selectedProgressRecord.difficultyFeedback.replace('_', ' ') : 'Moderate'}
                      </p>
                    </div>
                  </div>

                  {/* Trainer Feedback / Private Notes Input */}
                  <div className="rounded-2xl border border-[#262626] bg-[#161616] p-5 space-y-3">
                    <h4 className="font-display text-sm font-bold uppercase text-white">Private Trainer Coaching Notes &amp; Feedback</h4>
                    <textarea
                      rows={3}
                      value={coachFeedbackInput}
                      onChange={(e) => setCoachFeedbackInput(e.target.value)}
                      placeholder="Add private coach feedback or adjustments for this athlete..."
                      className="w-full rounded-xl border border-[#262626] bg-[#101010] p-3 text-xs text-white"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleSaveCoachFeedback(selectedProgressRecord)}
                        disabled={!coachFeedbackInput.trim()}
                        className="rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 cursor-pointer"
                      >
                        Save Coach Note
                      </button>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div className="pt-4 border-t border-[#222] flex items-center justify-between">
                    {targetPlan && canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          setProgressDetailModalOpen(false);
                          handleOpenEdit(targetPlan);
                        }}
                        className="rounded-xl bg-[#222] hover:bg-[#333] px-5 py-3 font-semibold uppercase text-white text-xs cursor-pointer flex items-center gap-1.5"
                      >
                        <Edit3 className="h-4 w-4 text-[#EF3340]" />
                        <span>Adjust Workout Plan</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setProgressDetailModalOpen(false)}
                      className="rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-6 py-3 font-semibold uppercase text-white text-xs cursor-pointer ml-auto"
                    >
                      Close Audit
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
