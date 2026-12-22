/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ScheduleSession } from '../types/platform.ts';

export const SCHEDULE_DAYS: ScheduleSession['day'][] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const SAMPLE_SCHEDULE_SESSIONS: ScheduleSession[] = [
  {
    id: 'sched-mon-zumba',
    day: 'Monday',
    slotLabel: '6:30 PM – 7:30 PM',
    className: 'Zumba & Dance Fitness',
    category: 'Conditioning',
    trainerLabel: 'Lead Dance Coach',
    durationLabel: '60 min',
    sampleCapacityLabel: '20 spots available',
    description: 'High-energy Zumba and dance fitness choreography running up to 3 times a week.',
    isSample: false,
  },
  {
    id: 'sched-tue-aerobics',
    day: 'Tuesday',
    slotLabel: '7:00 AM – 8:00 AM',
    className: 'Aerobics & Floor Cardio',
    category: 'Conditioning',
    trainerLabel: 'Floor Fitness Instructor',
    durationLabel: '60 min',
    sampleCapacityLabel: '18 spots available',
    description: 'Regular group cardio and floor aerobics batches combined with gym floor access.',
    isSample: false,
  },
  {
    id: 'sched-wed-zumba',
    day: 'Wednesday',
    slotLabel: '6:30 PM – 7:30 PM',
    className: 'Zumba & Dance Fitness',
    category: 'Conditioning',
    trainerLabel: 'Lead Dance Coach',
    durationLabel: '60 min',
    sampleCapacityLabel: '20 spots available',
    description: 'Mid-week active Zumba session for rhythmic endurance and fat loss.',
    isSample: false,
  },
  {
    id: 'sched-thu-aerobics',
    day: 'Thursday',
    slotLabel: '7:00 AM – 8:00 AM',
    className: 'Aerobics & Floor Cardio',
    category: 'Conditioning',
    trainerLabel: 'Floor Fitness Instructor',
    durationLabel: '60 min',
    sampleCapacityLabel: '18 spots available',
    description: 'Group cardio and endurance aerobics batch.',
    isSample: false,
  },
  {
    id: 'sched-fri-yoga',
    day: 'Friday',
    slotLabel: '7:15 (Morning / Evening Batch)',
    className: 'Yoga & Power Yoga',
    category: 'Combat & Mobility',
    trainerLabel: 'Master Yoga Instructor',
    durationLabel: '60 min',
    sampleCapacityLabel: '15 spots available',
    description: 'Friday Yoga & Power Yoga batch listed at 7:15 as per Gym Revolution official Instagram announcements.',
    isSample: false,
  },
  {
    id: 'sched-fri-zumba',
    day: 'Friday',
    slotLabel: '6:30 PM – 7:30 PM',
    className: 'Zumba & Dance Fitness',
    category: 'Conditioning',
    trainerLabel: 'Lead Dance Coach',
    durationLabel: '60 min',
    sampleCapacityLabel: '20 spots available',
    description: 'Third weekly Zumba & dance fitness session of the week.',
    isSample: false,
  },
  {
    id: 'sched-sat-womens',
    day: 'Saturday',
    slotLabel: '12:00 PM – 3:00 PM',
    className: 'Women-Only Gym Slot',
    category: 'Strength',
    trainerLabel: 'Dedicated Female Trainer',
    durationLabel: '180 min',
    sampleCapacityLabel: 'Open Session',
    description: 'Dedicated female-only gym slot running daily / weekly from 12:00 PM to 3:00 PM.',
    isSample: false,
  },
  {
    id: 'sched-sun-mobility',
    day: 'Sunday',
    slotLabel: '8:00 AM – 9:00 AM',
    className: 'Power Yoga & Recovery',
    category: 'Combat & Mobility',
    trainerLabel: 'Master Yoga Instructor',
    durationLabel: '60 min',
    sampleCapacityLabel: '15 spots available',
    description: 'Sunday morning recovery power yoga session.',
    isSample: false,
  },
];

export function parseScheduleCapacity(label?: string, explicitCapacity?: number): number {
  if (typeof explicitCapacity === 'number' && Number.isFinite(explicitCapacity) && explicitCapacity > 0) {
    return Math.floor(explicitCapacity);
  }
  if (label) {
    const match = label.match(/(\d+)/);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    if (label.toLowerCase().includes('open')) {
      return 30;
    }
  }
  return 20;
}

export const SCHEDULE_STORAGE_KEY = 'gymrev_schedule_sessions';
export const SCHEDULE_CHANGE_EVENT = 'gymrev_schedule_changed';

export function getStoredScheduleSessions(): ScheduleSession[] {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(SCHEDULE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((s: ScheduleSession) => ({
            ...s,
            maxCapacity: parseScheduleCapacity(s.sampleCapacityLabel, s.maxCapacity),
            status: s.status === 'cancelled' ? 'cancelled' : 'active',
            promotionWindowSeconds:
              typeof s.promotionWindowSeconds === 'number' && s.promotionWindowSeconds > 0
                ? s.promotionWindowSeconds
                : 900,
          }));
        }
      }
    }
  } catch {
    // fallback
  }
  return SAMPLE_SCHEDULE_SESSIONS.map((s) => ({
    ...s,
    maxCapacity: parseScheduleCapacity(s.sampleCapacityLabel, s.maxCapacity),
    status: 'active',
    promotionWindowSeconds: 900,
  }));
}

export function saveStoredScheduleSessions(sessions: ScheduleSession[]): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(sessions));
      window.dispatchEvent(new CustomEvent(SCHEDULE_CHANGE_EVENT, { detail: sessions }));
    }
  } catch {
    // ignore
  }
}
