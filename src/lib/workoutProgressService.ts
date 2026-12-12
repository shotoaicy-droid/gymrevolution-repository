/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { MemberWorkoutProgressRecord, WorkoutHistoryEntry } from '../types/platform';

export const WORKOUT_PROGRESS_STORAGE_KEY = 'gymrev_member_workout_progress';
export const WORKOUT_PROGRESS_EVENT = 'gymrev_workout_progress_changed';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined));
}

export function getLocalWorkoutProgress(): MemberWorkoutProgressRecord[] {
  try {
    const raw = localStorage.getItem(WORKOUT_PROGRESS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as MemberWorkoutProgressRecord[];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function saveLocalWorkoutProgress(records: MemberWorkoutProgressRecord[]): void {
  try {
    localStorage.setItem(WORKOUT_PROGRESS_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new CustomEvent(WORKOUT_PROGRESS_EVENT, { detail: records }));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Save or update member progress for a specific plan
 */
export async function saveMemberWorkoutProgress(
  record: Omit<MemberWorkoutProgressRecord, 'progressId' | 'updatedAtIso'> & {
    progressId?: string;
  }
): Promise<MemberWorkoutProgressRecord> {
  const nowIso = new Date().toISOString();
  const progressId = record.progressId || `prog_${record.uid}_${record.planId}`;

  const fullRecord: MemberWorkoutProgressRecord = {
    ...record,
    progressId,
    lastActivityIso: nowIso,
    updatedAtIso: nowIso,
  };

  // 1. Update local storage immediately for zero-lag UI & offline resilience
  const existing = getLocalWorkoutProgress();
  const next = [fullRecord, ...existing.filter((r) => r.progressId !== progressId)];
  saveLocalWorkoutProgress(next);

  // 2. Persist to Firestore
  try {
    const docRef = doc(db, 'memberWorkoutProgress', progressId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(
        docRef,
        stripUndefined({
          ...fullRecord,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      const { createdAt, ...rest } = fullRecord as any;
      await updateDoc(
        docRef,
        stripUndefined({
          ...rest,
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    console.warn('[workoutProgressService] Firestore sync error:', err);
  }

  return fullRecord;
}

/**
 * Log a completed workout session with exercise count, difficulty, and notes
 */
export async function logCompletedWorkoutSession(
  uid: string,
  planId: string,
  totalExercises: number,
  completedCount: number,
  options?: {
    memberName?: string;
    planTitle?: string;
    trainerId?: string;
    sessionNotes?: string;
    difficultyFeedback?: 'easy' | 'moderate' | 'challenging' | 'too_hard';
  }
): Promise<MemberWorkoutProgressRecord> {
  const existing = getLocalWorkoutProgress().find((r) => r.uid === uid && r.planId === planId);
  const nowIso = new Date().toISOString();

  const newHistoryEntry: WorkoutHistoryEntry = {
    entryId: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    completedAtIso: nowIso,
    completedExerciseCount: completedCount,
    totalExercises,
    notes: options?.sessionNotes?.trim() || undefined,
    difficultyFeedback: options?.difficultyFeedback,
  };

  const updatedHistory = existing?.history ? [newHistoryEntry, ...existing.history] : [newHistoryEntry];
  const newCompletedCount = (existing?.completedSessionsCount || 0) + 1;

  return saveMemberWorkoutProgress({
    progressId: existing?.progressId || `prog_${uid}_${planId}`,
    uid,
    planId,
    memberName: options?.memberName || existing?.memberName,
    planTitle: options?.planTitle || existing?.planTitle,
    trainerId: options?.trainerId || existing?.trainerId,
    completedExerciseIds: existing?.completedExerciseIds || [],
    completedSessionsCount: newCompletedCount,
    status: 'completed',
    completedAtIso: nowIso,
    sessionNotes: options?.sessionNotes?.trim() || undefined,
    difficultyFeedback: options?.difficultyFeedback,
    history: updatedHistory,
  });
}
