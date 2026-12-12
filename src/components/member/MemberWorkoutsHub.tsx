/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  History,
  Info,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  User,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AdvancedWorkoutPlan, MemberWorkoutProgressRecord, WorkoutExerciseItem, WorkoutHistoryEntry } from '../../types/platform';
import { SAMPLE_ADVANCED_WORKOUT_PLANS } from '../../data/gymSeedData';
import { SmartVideoPlayer } from '../ui/SmartVideoPlayer';
import {
  getLocalWorkoutProgress,
  logCompletedWorkoutSession,
  saveMemberWorkoutProgress,
  WORKOUT_PROGRESS_EVENT,
} from '../../lib/workoutProgressService';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';

interface MemberWorkoutsHubProps {
  currentMemberUid?: string;
  currentMemberName?: string;
  assignedTrainerId?: string;
  onStartSession?: (plan: AdvancedWorkoutPlan) => void;
}

const WORKOUT_PLANS_STORAGE_KEY = 'gymrev_workout_plans';

export const MemberWorkoutsHub: React.FC<MemberWorkoutsHubProps> = ({
  currentMemberUid,
  currentMemberName,
  assignedTrainerId,
}) => {
  const { user, profile } = useAuth();
  const effectiveUid = currentMemberUid || user?.uid || 'preview_member';
  const effectiveName = currentMemberName || profile?.displayName || user?.displayName || 'Gym Athlete';

  // Plans state
  const [allPlans, setAllPlans] = useState<AdvancedWorkoutPlan[]>(() => {
    try {
      const raw = localStorage.getItem(WORKOUT_PLANS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return SAMPLE_ADVANCED_WORKOUT_PLANS;
  });

  // Progress records state
  const [progressRecords, setProgressRecords] = useState<MemberWorkoutProgressRecord[]>(() =>
    getLocalWorkoutProgress().filter((r) => r.uid === effectiveUid)
  );

  // Active workout plan for execution modal
  const [activePlan, setActivePlan] = useState<AdvancedWorkoutPlan | null>(null);

  // Live session execution tracker: completed sets per exercise
  const [completedSets, setCompletedSets] = useState<Record<string, number>>({});
  const [sessionStatus, setSessionStatus] = useState<'running' | 'paused'>('running');
  const [sessionTimerSeconds, setSessionTimerSeconds] = useState(0);
  const [restTimerSeconds, setRestTimerSeconds] = useState(60);
  const [restTimerRunning, setRestTimerRunning] = useState(false);
  const [exerciseWeights, setExerciseWeights] = useState<Record<string, string>>({});
  const [exerciseNotes, setExerciseNotes] = useState<Record<string, string>>({});
  const [skippedExercises, setSkippedExercises] = useState<string[]>([]);

  useEffect(() => {
    let interval: any;
    if (activePlan && sessionStatus === 'running') {
      interval = setInterval(() => {
        setSessionTimerSeconds((t) => t + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [activePlan, sessionStatus]);

  useEffect(() => {
    let interval: any;
    if (restTimerRunning && restTimerSeconds > 0) {
      interval = setInterval(() => {
        setRestTimerSeconds((s) => Math.max(0, s - 1));
      }, 1000);
    } else if (restTimerSeconds === 0) {
      setRestTimerRunning(false);
    }
    return () => clearInterval(interval);
  }, [restTimerRunning, restTimerSeconds]);

  const handleOpenSession = (plan: AdvancedWorkoutPlan) => {
    setActivePlan(plan);
    setSessionStatus('running');
    setSessionTimerSeconds(0);
    setRestTimerSeconds(60);
    setRestTimerRunning(false);
    setSkippedExercises([]);
  };

  const handleToggleSkipExercise = (exerciseId: string) => {
    setSkippedExercises((prev) =>
      prev.includes(exerciseId) ? prev.filter((id) => id !== exerciseId) : [...prev, exerciseId]
    );
  };

  // Session completion feedback modal state
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [sessionNotes, setSessionNotes] = useState('');
  const [difficultyFeedback, setDifficultyFeedback] = useState<'easy' | 'moderate' | 'challenging' | 'too_hard'>('moderate');
  const [submittingSession, setSubmittingSession] = useState(false);
  const [celebrationMsg, setCelebrationMsg] = useState('');

  // 1. Securely subscribe to Firestore workoutPlans matching Firestore rules (assignmentType == 'all' or memberId == effectiveUid)
  useEffect(() => {
    let unsubs: (() => void)[] = [];
    try {
      const qAll = query(collection(db, 'workoutPlans'), where('assignmentType', '==', 'all'));
      const unsubAll = onSnapshot(
        qAll,
        (snap) => {
          const rowsAll = snap.docs.map((d) => d.data() as AdvancedWorkoutPlan);
          setAllPlans((prev) => {
            const map = new Map<string, AdvancedWorkoutPlan>();
            [...rowsAll, ...prev].forEach((p) => map.set(p.planId, p));
            const merged = Array.from(map.values());
            try {
              localStorage.setItem(WORKOUT_PLANS_STORAGE_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        },
        () => {}
      );
      unsubs.push(unsubAll);

      if (effectiveUid) {
        const qMember = query(collection(db, 'workoutPlans'), where('memberId', '==', effectiveUid));
        const unsubMember = onSnapshot(
          qMember,
          (snap) => {
            const rowsMember = snap.docs.map((d) => d.data() as AdvancedWorkoutPlan);
            setAllPlans((prev) => {
              const map = new Map<string, AdvancedWorkoutPlan>();
              [...rowsMember, ...prev].forEach((p) => map.set(p.planId, p));
              const merged = Array.from(map.values());
              try {
                localStorage.setItem(WORKOUT_PLANS_STORAGE_KEY, JSON.stringify(merged));
              } catch {}
              return merged;
            });
          },
          () => {}
        );
        unsubs.push(unsubMember);
      }
    } catch {
      // Fall back to local cache or sample plans
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [effectiveUid]);

  // 2. Subscribe to Firestore memberWorkoutProgress for this user
  useEffect(() => {
    const handleProgressEvent = (e: Event) => {
      const custom = e as CustomEvent<MemberWorkoutProgressRecord[]>;
      if (Array.isArray(custom.detail)) {
        setProgressRecords(custom.detail.filter((r) => r.uid === effectiveUid));
      }
    };
    window.addEventListener(WORKOUT_PROGRESS_EVENT, handleProgressEvent);

    let unsub: (() => void) | undefined;
    if (user && effectiveUid) {
      try {
        const q = query(
          collection(db, 'memberWorkoutProgress'),
          where('uid', '==', effectiveUid)
        );
        unsub = onSnapshot(
          q,
          (snap) => {
            if (!snap.empty) {
              const rows = snap.docs.map((d) => d.data() as MemberWorkoutProgressRecord);
              setProgressRecords(rows);
            }
          },
          () => {
            // Graceful fallback
          }
        );
      } catch {
        // ignore
      }
    }

    return () => {
      window.removeEventListener(WORKOUT_PROGRESS_EVENT, handleProgressEvent);
      if (unsub) unsub();
    };
  }, [user, effectiveUid]);

  // Filter plans targeted to this member (universal 'all', or specifically assigned to this member)
  const myAssignedPlans = allPlans.filter((p) => {
    if (p.assignmentType === 'all') return true;
    if (p.memberId && p.memberId === effectiveUid) return true;
    if (p.assignedMemberIds && p.assignedMemberIds.includes(effectiveUid)) return true;
    return false;
  });

  const displayPlans = myAssignedPlans.length > 0 ? myAssignedPlans : allPlans.slice(0, 3);
  const todayWorkout = displayPlans[0];

  // Helper: get progress record for a plan
  const getPlanProgress = (planId: string) => {
    return progressRecords.find((r) => r.planId === planId);
  };

  // Toggle single exercise completion
  const handleToggleExercise = async (plan: AdvancedWorkoutPlan, exerciseId: string) => {
    const currentProg = getPlanProgress(plan.planId);
    const currentCompleted = currentProg?.completedExerciseIds || [];
    const isDone = currentCompleted.includes(exerciseId);

    const nextCompleted = isDone
      ? currentCompleted.filter((id) => id !== exerciseId)
      : [...currentCompleted, exerciseId];

    const isFullyCompleted = nextCompleted.length === plan.exercises.length;

    await saveMemberWorkoutProgress({
      progressId: currentProg?.progressId || `prog_${effectiveUid}_${plan.planId}`,
      uid: effectiveUid,
      memberName: effectiveName,
      planId: plan.planId,
      planTitle: plan.title,
      trainerId: plan.trainerId,
      completedExerciseIds: nextCompleted,
      status: isFullyCompleted ? 'completed' : 'in_progress',
      completedAtIso: isFullyCompleted ? new Date().toISOString() : undefined,
      exerciseWeights,
      exerciseNotes,
      completedSets,
      skippedExercises,
    });
  };

  // Toggle sets counter for live session runner
  const handleToggleSet = (exerciseId: string, setIndex: number, maxSets: number) => {
    setCompletedSets((prev) => {
      const current = prev[exerciseId] || 0;
      const next = current >= setIndex + 1 ? setIndex : setIndex + 1;
      return { ...prev, [exerciseId]: Math.min(next, maxSets) };
    });
  };

  // Open finish session modal
  const handlePromptFinishSession = (plan: AdvancedWorkoutPlan) => {
    setActivePlan(plan);
    setSessionNotes('');
    setDifficultyFeedback('moderate');
    setFinishModalOpen(true);
  };

  // Submit complete session with all persisted execution details
  const handleSubmitSessionCompleted = async () => {
    if (!activePlan) return;
    setSubmittingSession(true);

    try {
      const currentProg = getPlanProgress(activePlan.planId);
      const completedIds = currentProg?.completedExerciseIds || [];

      // Save full progress state first
      await saveMemberWorkoutProgress({
        progressId: currentProg?.progressId || `prog_${effectiveUid}_${activePlan.planId}`,
        uid: effectiveUid,
        memberName: effectiveName,
        planId: activePlan.planId,
        planTitle: activePlan.title,
        trainerId: activePlan.trainerId,
        completedExerciseIds: completedIds.length > 0 ? completedIds : activePlan.exercises.map((e) => e.exerciseId),
        status: 'completed',
        completedAtIso: new Date().toISOString(),
        sessionNotes: sessionNotes.trim() || undefined,
        difficultyFeedback,
        exerciseWeights,
        exerciseNotes,
        completedSets,
        skippedExercises,
        durationSeconds: sessionTimerSeconds,
      });

      // Log session history entry
      await logCompletedWorkoutSession(
        effectiveUid,
        activePlan.planId,
        activePlan.exercises.length,
        completedIds.length > 0 ? completedIds.length : activePlan.exercises.length,
        {
          memberName: effectiveName,
          planTitle: activePlan.title,
          trainerId: activePlan.trainerId,
          sessionNotes: sessionNotes.trim() || undefined,
          difficultyFeedback,
        }
      );

      setCelebrationMsg(`Workout session logged! Progress and stats safely persisted to Firestore.`);
      setTimeout(() => {
        setFinishModalOpen(false);
        setActivePlan(null);
        setCelebrationMsg('');
      }, 1200);
    } finally {
      setSubmittingSession(false);
    }
  };

  // Calculate today's stats
  const todayProgress = todayWorkout ? getPlanProgress(todayWorkout.planId) : null;
  const todayExercisesDone = todayProgress?.completedExerciseIds?.length || 0;
  const todayTotalExercises = todayWorkout ? todayWorkout.exercises.length : 1;
  const todayPct = Math.round((todayExercisesDone / todayTotalExercises) * 100);

  // Overall workout history across all plans
  const allHistoryEntries: (WorkoutHistoryEntry & { planTitle: string })[] = [];
  progressRecords.forEach((prog) => {
    if (prog.history && Array.isArray(prog.history)) {
      prog.history.forEach((h) => {
        allHistoryEntries.push({
          ...h,
          planTitle: prog.planTitle || 'Assigned Workout Plan',
        });
      });
    }
  });
  allHistoryEntries.sort((a, b) => b.completedAtIso.localeCompare(a.completedAtIso));

  return (
    <div className="space-y-10">
      {/* TODAY'S FEATURED WORKOUT BANNER */}
      {todayWorkout && (
        <div className="relative rounded-3xl border border-[#262626] bg-[#121212] p-8 sm:p-10 overflow-hidden shadow-2xl">
          <div className="absolute top-0 right-0 w-96 h-96 bg-[#DC2626]/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-4 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#1A0A0B] border border-[#DC2626]/40 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#DC2626]">
                <Flame className="h-3.5 w-3.5" />
                <span>TODAY&apos;S ASSIGNED PROGRAM</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
                {todayWorkout.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#A1A1A1] leading-relaxed">
                {todayWorkout.description}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3">
                  <p className="text-[10px] uppercase text-[#8E8E8E]">Category</p>
                  <p className="text-xs font-bold text-white mt-0.5 truncate">{todayWorkout.category}</p>
                </div>
                <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3">
                  <p className="text-[10px] uppercase text-[#8E8E8E]">Exercises</p>
                  <p className="text-xs font-bold text-white mt-0.5">{todayWorkout.exercises.length} Movements</p>
                </div>
                <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3">
                  <p className="text-[10px] uppercase text-[#8E8E8E]">Frequency</p>
                  <p className="text-xs font-bold text-white mt-0.5 truncate">{todayWorkout.scheduleFrequency}</p>
                </div>
                <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3">
                  <p className="text-[10px] uppercase text-[#8E8E8E]">Completion</p>
                  <p className="text-xs font-bold text-[#DC2626] mt-0.5">
                    {todayProgress?.status === 'completed' ? 'Done (100%)' : `${todayPct}% Done`}
                  </p>
                </div>
              </div>

              {todayWorkout.scheduledDays && todayWorkout.scheduledDays.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[#A1A1A1]">
                  <span className="font-semibold text-white">Training Days:</span>
                  {todayWorkout.scheduledDays.map((d) => (
                    <span key={d} className="rounded bg-[#1C0A0D] border border-[#DC2626]/30 px-2 py-0.5 text-[10px] font-bold uppercase text-[#FCA5A5]">
                      {d}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenSession(todayWorkout)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C2B] px-8 py-4 font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#DC2626]/30 transition-all cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{todayProgress?.status === 'completed' ? 'Review Daily Workout' : 'Start Workout Session'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ASSIGNED WORKOUT PLANS LIST */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="font-display text-xl font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Dumbbell className="h-5 w-5 text-[#DC2626]" />
              <span>Assigned Workout Programs ({displayPlans.length})</span>
            </h2>
            <p className="text-xs text-[#8E8E8E] mt-0.5">Customized training routines provided by your GYM REVOLUTION coaches</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {displayPlans.map((plan) => {
            const prog = getPlanProgress(plan.planId);
            const isCompleted = prog?.status === 'completed' || plan.status === 'completed';
            const doneCount = prog?.completedExerciseIds?.length || 0;
            const pct = Math.round((doneCount / plan.exercises.length) * 100);

            return (
              <div
                key={plan.planId}
                className="rounded-2xl border border-[#202020] bg-[#111111] p-6 sm:p-8 flex flex-col justify-between group hover:border-[#DC2626]/70 transition-all shadow-xl"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="rounded bg-[#1E1E1E] border border-[#2E2E2E] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
                      {plan.category}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${
                        isCompleted
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : doneCount > 0
                          ? 'bg-amber-950 text-amber-400 border border-amber-800'
                          : 'bg-[#1C1C1C] text-[#A1A1A1] border border-[#303030]'
                      }`}
                    >
                      {isCompleted ? 'Completed' : doneCount > 0 ? `${pct}% Completed` : 'New Plan'}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold uppercase tracking-wide text-white group-hover:text-[#DC2626] transition-colors">
                      {plan.title}
                    </h3>
                    <p className="text-xs text-[#9E9E9E] mt-1.5 line-clamp-2 leading-relaxed">
                      {plan.description}
                    </p>
                  </div>

                  {plan.trainingObjectives && (
                    <p className="text-[11px] text-[#A1A1A1]">
                      <strong className="text-white">Goal:</strong> {plan.trainingObjectives}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-[#B8B8B8]">
                    <div className="flex items-center gap-2">
                      <Dumbbell className="h-4 w-4 text-[#DC2626]" />
                      <span>{plan.exercises.length} Exercises</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-[#DC2626]" />
                      <span>{plan.scheduleFrequency}</span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-[10px] text-[#8E8E8E]">
                      <span>Progress: {doneCount} of {plan.exercises.length} movements</span>
                      <span className="font-bold text-[#DC2626]">{pct}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#202020] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          pct === 100 ? 'bg-emerald-500' : 'bg-[#DC2626]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-4 border-t border-[#1C1C1C] flex items-center justify-between">
                  <span className="text-xs text-[#8E8E8E]">
                    Coach: <strong className="text-white">{plan.trainerName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenSession(plan)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C1C1C] hover:bg-[#DC2626] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
                  >
                    <span>Open Plan</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PREVIOUS WORKOUT HISTORY SECTION */}
      {allHistoryEntries.length > 0 && (
        <div className="rounded-3xl border border-[#202020] bg-[#111111] p-6 sm:p-8 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <History className="h-5 w-5 text-[#DC2626]" />
              <span>Workout Session History ({allHistoryEntries.length})</span>
            </h3>
            <span className="text-[10px] font-semibold text-[#8E8E8E] uppercase tracking-wider">
              Persisted &amp; Visible to Coaching Staff
            </span>
          </div>

          <div className="divide-y divide-[#1E1E1E] rounded-xl border border-[#242424] bg-[#0A0A0A] overflow-hidden">
            {allHistoryEntries.slice(0, 5).map((hist) => (
              <div key={hist.entryId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white">{hist.planTitle}</span>
                    <span className="rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800 px-2 py-0.5 text-[10px] font-bold uppercase">
                      Completed
                    </span>
                    {hist.difficultyFeedback && (
                      <span className="rounded bg-[#1A0A0D] text-[#FCA5A5] border border-[#DC2626]/30 px-2 py-0.5 text-[10px] font-semibold uppercase">
                        {hist.difficultyFeedback.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#8E8E8E]">
                    {hist.completedExerciseCount} of {hist.totalExercises} exercises completed
                  </p>
                  {hist.notes && (
                    <p className="text-[11px] text-[#D4D4D4] italic">
                      &quot;{hist.notes}&quot;
                    </p>
                  )}
                </div>

                <div className="text-right text-[11px] text-[#7A7A7A] shrink-0">
                  <span>{new Date(hist.completedAtIso).toLocaleDateString()} &middot; {new Date(hist.completedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACTIVE WORKOUT SESSION / EXERCISE EXECUTION MODAL */}
      {activePlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-10 shadow-2xl my-auto space-y-6">
            <button
              type="button"
              onClick={() => setActivePlan(null)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2.5 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Plan Header */}
            <div className="border-b border-[#202020] pb-6">
              <div className="flex flex-wrap items-center gap-2.5 mb-2">
                <span className="rounded bg-[#DC2626] px-2.5 py-1 text-[10px] font-bold uppercase text-white">
                  {activePlan.category}
                </span>
                <span className="text-xs text-[#8E8E8E]">
                  Coached by <strong>{activePlan.trainerName}</strong>
                </span>
                {activePlan.trainingLevel && (
                  <span className="rounded bg-[#1A1A1A] border border-[#282828] px-2 py-0.5 text-[10px] text-[#B8B8B8]">
                    {activePlan.trainingLevel}
                  </span>
                )}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
                {activePlan.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#A1A1A1] mt-2 leading-relaxed">
                {activePlan.description}
              </p>

              {activePlan.trainerInstructions && (
                <div className="mt-4 rounded-xl border border-[#262626] bg-[#161616] p-4 text-xs text-[#D4D4D4] leading-relaxed">
                  <strong className="text-[#DC2626] uppercase tracking-wider block mb-1">Trainer Instructions &amp; Safety:</strong>
                  {activePlan.trainerInstructions}
                </div>
              )}
            </div>

            {/* Session Stopwatch & Rest Timer Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#161616] rounded-2xl border border-[#262626] p-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#8E8E8E] block">Session Timer</span>
                  <span className="font-display text-lg font-bold text-white tabular-nums">
                    {Math.floor(sessionTimerSeconds / 60).toString().padStart(2, '0')}:{(sessionTimerSeconds % 60).toString().padStart(2, '0')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSessionStatus((s) => (s === 'running' ? 'paused' : 'running'))}
                    className="rounded-xl border border-[#333] bg-[#222] px-3 py-1.5 font-bold uppercase text-white hover:bg-[#333] cursor-pointer"
                  >
                    {sessionStatus === 'running' ? 'Pause Session' : 'Resume Session'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t sm:border-t-0 sm:border-l border-[#262626] pt-3 sm:pt-0 sm:pl-4">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#8E8E8E] block">Rest Timer</span>
                  <span className={`font-display text-lg font-bold tabular-nums ${restTimerSeconds === 0 ? 'text-emerald-400' : 'text-[#DC2626]'}`}>
                    00:{restTimerSeconds.toString().padStart(2, '0')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRestTimerRunning((r) => !r)}
                    className="rounded-xl bg-[#DC2626] hover:bg-[#B91C2B] px-3 py-1.5 font-bold uppercase text-white cursor-pointer"
                  >
                    {restTimerRunning ? 'Pause' : 'Start (60s)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRestTimerRunning(false);
                      setRestTimerSeconds(60);
                    }}
                    className="rounded-xl border border-[#333] bg-[#222] px-2.5 py-1.5 font-bold uppercase text-[#A1A1A1] hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>

            {/* Exercises List with Interactive Tracker */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white">
                  Workout Exercises ({activePlan.exercises.length})
                </h3>
                <span className="text-xs text-[#8E8E8E]">
                  Checked movements persist to your record
                </span>
              </div>

              <div className="space-y-4 max-h-[52vh] overflow-y-auto pr-1">
                {activePlan.exercises.map((ex, idx) => {
                  const planProg = getPlanProgress(activePlan.planId);
                  const isDone = planProg?.completedExerciseIds?.includes(ex.exerciseId) || false;
                  const currentDoneSets = completedSets[ex.exerciseId] || 0;

                  return (
                    <div
                      key={ex.exerciseId}
                      className={`rounded-2xl border p-5 sm:p-6 transition-all ${
                        isDone
                          ? 'border-emerald-900/60 bg-emerald-950/15'
                          : 'border-[#262626] bg-[#161616]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleExercise(activePlan, ex.exerciseId)}
                            className={`flex h-8 w-8 items-center justify-center rounded-xl border shrink-0 transition-all cursor-pointer mt-0.5 ${
                              isDone
                                ? 'bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-600/30'
                                : 'bg-[#121212] border-[#333] text-transparent hover:border-[#DC2626]'
                            }`}
                            aria-label={`Mark ${ex.name} as complete`}
                          >
                            <CheckCircle2 className={`h-5 w-5 ${isDone ? 'text-white' : 'opacity-0'}`} />
                          </button>
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-[#DC2626]">
                              Movement {idx + 1}
                            </span>
                            <h4 className="font-display text-lg font-bold uppercase text-white mt-0.5 truncate">
                              {ex.name}
                            </h4>
                            <p className="text-xs text-[#9E9E9E] mt-0.5 leading-relaxed">{ex.description}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-start">
                          <div className="rounded-xl border border-[#262626] bg-[#121212] px-3.5 py-1.5 text-right">
                            <p className="text-[9px] uppercase text-[#8E8E8E]">Target Sets</p>
                            <p className="text-xs font-bold text-white">{ex.sets} &times; {ex.repetitions}</p>
                          </div>
                          <div className="rounded-xl border border-[#262626] bg-[#121212] px-3.5 py-1.5 text-right">
                            <p className="text-[9px] uppercase text-[#8E8E8E]">Rest</p>
                            <p className="text-xs font-bold text-[#DC2626]">{ex.restDuration}</p>
                          </div>
                        </div>
                      </div>

                      {/* Interactive Sets Tracker checklist */}
                      <div className="mt-4 pt-3 border-t border-[#222] flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-[#A1A1A1] font-semibold">Track Sets:</span>
                          <div className="flex gap-1.5">
                            {Array.from({ length: ex.sets || 3 }).map((_, sIdx) => {
                              const setDone = currentDoneSets > sIdx;
                              return (
                                <button
                                  key={sIdx}
                                  type="button"
                                  onClick={() => handleToggleSet(ex.exerciseId, sIdx, ex.sets)}
                                  className={`h-7 px-2.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                    setDone
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-[#121212] border border-[#2B2B2B] text-[#8E8E8E] hover:text-white hover:border-[#DC2626]'
                                  }`}
                                >
                                  Set {sIdx + 1} {setDone ? '✓' : ''}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleExercise(activePlan, ex.exerciseId)}
                          className={`text-[11px] font-bold uppercase transition-colors cursor-pointer ${
                            isDone ? 'text-emerald-400 hover:text-emerald-300' : 'text-[#DC2626] hover:text-white'
                          }`}
                        >
                          {isDone ? '✓ Exercise Completed' : 'Mark Exercise Complete'}
                        </button>
                      </div>

                      {/* Weight Used & Personal Notes */}
                      <div className="mt-3 pt-3 border-t border-[#222] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#8E8E8E] mb-1">Weight / Resistance Used</label>
                          <input
                            type="text"
                            value={exerciseWeights[ex.exerciseId] || ''}
                            onChange={(e) => setExerciseWeights({ ...exerciseWeights, [ex.exerciseId]: e.target.value })}
                            placeholder="e.g. 60 kg / 135 lbs"
                            className="w-full rounded-xl border border-[#262626] bg-[#121212] p-2.5 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#8E8E8E] mb-1">Personal Notes (Optional)</label>
                          <input
                            type="text"
                            value={exerciseNotes[ex.exerciseId] || ''}
                            onChange={(e) => setExerciseNotes({ ...exerciseNotes, [ex.exerciseId]: e.target.value })}
                            placeholder="e.g. Felt strong on set 2..."
                            className="w-full rounded-xl border border-[#262626] bg-[#121212] p-2.5 text-xs text-white"
                          />
                        </div>
                      </div>

                      <div className="mt-3 pt-3 border-t border-[#222] flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => handleToggleSkipExercise(ex.exerciseId)}
                          className={`text-[11px] font-semibold uppercase tracking-wider ${skippedExercises.includes(ex.exerciseId) ? 'text-amber-400' : 'text-[#8E8E8E] hover:text-white'}`}
                        >
                          {skippedExercises.includes(ex.exerciseId) ? '⚠ Exercise Skipped' : 'Skip Exercise'}
                        </button>
                      </div>

                      <div className="mt-3 pt-3 border-t border-[#222] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#C4C4C4]">
                        {ex.instructions && (
                          <div>
                            <strong className="text-white uppercase tracking-wider text-[10px] block mb-0.5">Instructions:</strong>
                            <p className="leading-relaxed text-[11px]">{ex.instructions}</p>
                          </div>
                        )}
                        {ex.notes && (
                          <div>
                            <strong className="text-white uppercase tracking-wider text-[10px] block mb-0.5">Trainer Cue:</strong>
                            <p className="italic text-[#A1A1A1] leading-relaxed text-[11px]">{ex.notes}</p>
                          </div>
                        )}
                      </div>

                      {/* Video Player */}
                      {ex.mediaUrl && (
                        <div className="mt-3 pt-3 border-t border-[#222] space-y-1.5">
                          <strong className="text-[#DC2626] uppercase tracking-wider text-[10px] block">
                            Form &amp; Demo Video
                          </strong>
                          <SmartVideoPlayer src={ex.mediaUrl} title={ex.name} className="aspect-video w-full max-h-64" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-4 border-t border-[#202020] flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-[#8E8E8E]">
                Completed Movements: <strong className="text-white">{getPlanProgress(activePlan.planId)?.completedExerciseIds?.length || 0}</strong> of {activePlan.exercises.length}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActivePlan(null)}
                  className="rounded-xl bg-[#222] px-5 py-3 text-xs font-semibold uppercase text-white hover:bg-[#333]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => handlePromptFinishSession(activePlan)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C2B] px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#DC2626]/25 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Log Completed Workout Session</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FINISH WORKOUT SESSION MODAL */}
      {finishModalOpen && activePlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-lg bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-8 shadow-2xl my-auto space-y-5">
            <button
              type="button"
              onClick={() => setFinishModalOpen(false)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-[#222] pb-4">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#DC2626]">WORKOUT LOG ENTRY</span>
              <h3 className="font-display text-xl font-bold uppercase text-white mt-0.5">
                Complete Workout Session
              </h3>
              <p className="text-xs text-[#8E8E8E] mt-1">
                Log your session for {activePlan.title}. Your progress is saved to Firestore and visible to your assigned coaches.
              </p>
            </div>

            {celebrationMsg && (
              <div className="rounded-xl border border-emerald-900 bg-emerald-950/40 p-3.5 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{celebrationMsg}</span>
              </div>
            )}

            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">
                  Session Difficulty Rating
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['easy', 'moderate', 'challenging', 'too_hard'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficultyFeedback(lvl)}
                      className={`rounded-xl py-2 px-1 text-center font-bold uppercase text-[10px] tracking-wider transition-all cursor-pointer ${
                        difficultyFeedback === lvl
                          ? 'bg-[#DC2626] text-white shadow-md shadow-[#DC2626]/30'
                          : 'bg-[#161616] border border-[#262626] text-[#8E8E8E] hover:text-white'
                      }`}
                    >
                      {lvl.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">
                  Member Feedback &amp; Difficulties (Optional)
                </label>
                <textarea
                  rows={3}
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                  placeholder="e.g. Increased bench press by 5kg. Lower back felt slight fatigue on squats..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              <div className="pt-3 border-t border-[#222] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFinishModalOpen(false)}
                  className="rounded-xl bg-[#1A1A1A] px-5 py-2.5 text-xs font-semibold uppercase text-[#A1A1A1]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingSession}
                  onClick={handleSubmitSessionCompleted}
                  className="rounded-xl bg-[#DC2626] hover:bg-[#B91C2B] px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 cursor-pointer shadow-lg shadow-[#DC2626]/25"
                >
                  {submittingSession ? 'Saving...' : 'Confirm & Save Log'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
