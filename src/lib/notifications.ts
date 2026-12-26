/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AnnouncementRecord,
  OperationalAttachmentRef,
  SupportRequestStatus,
  UnifiedSupportRequestCategory,
} from '../types/platform';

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
  requesterType?: 'member' | 'staff';
  requesterRole?: string;
  subject: string;
  category: UnifiedSupportRequestCategory;
  description: string;
  status: SupportRequestStatus;
  staffResponse?: string;
  internalNotes?: string;
  decisionReason?: string;
  additionalNote?: string;
  assignedToUid?: string;
  assignedToName?: string;
  attachments?: OperationalAttachmentRef[];
  createdAtIso: string;
  updatedAtIso?: string;
  closedAtIso?: string;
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
  unreadServerId?: string;
}

export const DEFAULT_ANNOUNCEMENT_RECORDS: AnnouncementRecord[] = [];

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
