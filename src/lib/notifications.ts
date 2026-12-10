/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnnouncementRecord } from '../types/platform';

export const ANNOUNCEMENTS_STORAGE_KEY = 'gymrev_announcements';
export const ANNOUNCEMENTS_CHANGE_EVENT = 'gymrev_announcements_changed';

export const SUPPORT_TICKETS_STORAGE_KEY = 'gymrev_support_tickets';
export const SUPPORT_TICKETS_CHANGE_EVENT = 'gymrev_support_tickets_changed';

export const NOTIFICATIONS_STATE_CHANGE_EVENT = 'gymrev_notifications_state_changed';

export interface NotificationReadState {
  readIds: string[];
  dismissedIds: string[];
}

export interface SharedSupportTicketRecord {
  ticketId: string;
  uid: string;
  memberName: string;
  subject: string;
  category: 'Membership' | 'Payment' | 'Attendance' | 'Workout' | 'Account' | 'General enquiry';
  description: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  staffResponse?: string;
  createdAtIso: string;
}

export interface MemberNotificationItem {
  id: string;
  title: string;
  detail: string;
  category: 'security' | 'payment' | 'claim' | 'workout' | 'class' | 'announcement' | 'support' | 'membership' | 'expiry';
  priority: 'normal' | 'important' | 'urgent';
  timestampLabel: string;
  sortTime: number;
  targetRoute: string;
}

export const DEFAULT_ANNOUNCEMENT_RECORDS: AnnouncementRecord[] = [
  {
    announcementId: 'ann_default_1',
    title: 'Friday Power Yoga Batch & Weekly Studio Schedule',
    message:
      'Power Yoga meets Fridays at 7:15 alongside Zumba & Dance Fitness (up to 3 sessions weekly) and Group Aerobics batches. Reserve spots inside Group Classes.',
    audience: 'all_members',
    priority: 'important',
    authorId: 'club_management',
    authorName: 'Gym Revolution Studio',
    publishDateIso: '2025-12-05',
    status: 'published',
    createdAtIso: '2025-12-05T08:00:00.000Z',
  },
  {
    announcementId: 'ann_default_2',
    title: 'Dedicated Women-Only Training Hours (12:00 PM – 3:00 PM)',
    message:
      'Reminder: The main floor and Group Activity Studio host a dedicated Women-Only training slot daily from 12:00 PM to 3:00 PM.',
    audience: 'all_members',
    priority: 'normal',
    authorId: 'club_management',
    authorName: 'Club Operations',
    publishDateIso: '2025-12-03',
    status: 'published',
    createdAtIso: '2025-12-03T08:00:00.000Z',
  },
  {
    announcementId: 'ann_default_3',
    title: 'Annual Pass Renewal & Steam Recovery Hours',
    message:
      'Steam bath & recovery zones are sanitized between shifts. Visit the reception desk or Membership Plans page to renew active passes without interruption.',
    audience: 'active_members',
    priority: 'normal',
    authorId: 'club_management',
    authorName: 'Front Desk Team',
    publishDateIso: '2025-12-01',
    status: 'published',
    createdAtIso: '2025-12-01T08:00:00.000Z',
  },
];

export function getStoredAnnouncements(): AnnouncementRecord[] {
  try {
    const raw = localStorage.getItem(ANNOUNCEMENTS_STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_ANNOUNCEMENT_RECORDS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return DEFAULT_ANNOUNCEMENT_RECORDS;
    }
    return parsed as AnnouncementRecord[];
  } catch {
    return DEFAULT_ANNOUNCEMENT_RECORDS;
  }
}

export function saveStoredAnnouncements(records: AnnouncementRecord[]): void {
  try {
    localStorage.setItem(ANNOUNCEMENTS_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new CustomEvent(ANNOUNCEMENTS_CHANGE_EVENT, { detail: records }));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getStoredSupportTickets(): SharedSupportTicketRecord[] {
  try {
    const raw = localStorage.getItem(SUPPORT_TICKETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SharedSupportTicketRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveStoredSupportTickets(records: SharedSupportTicketRecord[]): void {
  try {
    localStorage.setItem(SUPPORT_TICKETS_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new CustomEvent(SUPPORT_TICKETS_CHANGE_EVENT, { detail: records }));
  } catch {
    // Ignore storage errors
  }
}

function getStorageKey(scopeKey: string): string {
  return `gymrev_notif_state_${scopeKey}`;
}

export function getNotificationReadState(scopeKey: string): NotificationReadState {
  if (!scopeKey) return { readIds: [], dismissedIds: [] };
  try {
    const raw = localStorage.getItem(getStorageKey(scopeKey));
    if (!raw) return { readIds: [], dismissedIds: [] };
    const parsed = JSON.parse(raw) as Partial<NotificationReadState>;
    return {
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds.map(String) : [],
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds.map(String) : [],
    };
  } catch {
    return { readIds: [], dismissedIds: [] };
  }
}

function writeNotificationReadState(scopeKey: string, state: NotificationReadState): NotificationReadState {
  const deduped: NotificationReadState = {
    readIds: Array.from(new Set(state.readIds)).slice(-200),
    dismissedIds: Array.from(new Set(state.dismissedIds)).slice(-200),
  };
  try {
    localStorage.setItem(getStorageKey(scopeKey), JSON.stringify(deduped));
    window.dispatchEvent(
      new CustomEvent(NOTIFICATIONS_STATE_CHANGE_EVENT, {
        detail: { scopeKey, state: deduped },
      })
    );
  } catch {
    // Ignore storage errors
  }
  return deduped;
}

export function markNotificationIdRead(scopeKey: string, id: string): NotificationReadState {
  const curr = getNotificationReadState(scopeKey);
  if (curr.readIds.includes(id)) return curr;
  return writeNotificationReadState(scopeKey, {
    ...curr,
    readIds: [...curr.readIds, id],
  });
}

export function markAllNotificationIdsRead(scopeKey: string, ids: string[]): NotificationReadState {
  const curr = getNotificationReadState(scopeKey);
  return writeNotificationReadState(scopeKey, {
    ...curr,
    readIds: [...curr.readIds, ...ids],
  });
}

export function dismissNotificationId(scopeKey: string, id: string): NotificationReadState {
  const curr = getNotificationReadState(scopeKey);
  return writeNotificationReadState(scopeKey, {
    readIds: curr.readIds.includes(id) ? curr.readIds : [...curr.readIds, id],
    dismissedIds: curr.dismissedIds.includes(id) ? curr.dismissedIds : [...curr.dismissedIds, id],
  });
}

export function clearReadNotificationIds(scopeKey: string, idsToDismiss: string[]): NotificationReadState {
  const curr = getNotificationReadState(scopeKey);
  return writeNotificationReadState(scopeKey, {
    ...curr,
    dismissedIds: [...curr.dismissedIds, ...idsToDismiss],
  });
}
