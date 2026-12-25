/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { User } from 'firebase/auth';
import {
  AnnouncementAcknowledgementRecord,
  AnnouncementRecord,
  OperationalAttachmentRef,
  OperationalNotificationRecord,
  StaffPermissionSet,
  StaffPortalRole,
  StaffTaskHistoryRecord,
  StaffTaskPriority,
  StaffTaskRecord,
  StaffTaskStatus,
  SupportRequestHistoryRecord,
  SupportRequestStatus,
  UnifiedSupportRequestCategory,
} from '../types/platform';
import { SharedSupportTicketRecord } from './notifications';

export const STAFF_TASKS_STORAGE_KEY = 'gymrev_staff_tasks';
export const STAFF_TASK_HISTORY_STORAGE_KEY = 'gymrev_staff_task_history';
export const ANNOUNCEMENT_ACKS_STORAGE_KEY = 'gymrev_announcement_acks';
export const REQUEST_HISTORY_STORAGE_KEY = 'gymrev_support_request_history';
export const OPS_NOTIFICATIONS_STORAGE_KEY = 'gymrev_ops_notifications';

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
]);
export const MAX_ATTACHMENT_SIZE_BYTES = 550 * 1024;

export const TASK_CATEGORY_OPTIONS = [
  'Opening / Closing',
  'Equipment Check',
  'Floor Supervision',
  'Member Follow-Up',
  'Inventory Audit',
  'Cleaning & Hygiene',
  'Admin & Front Desk',
  'Operations',
] as const;

export const STAFF_REQUEST_CATEGORIES = [
  'Leave Request',
  'Attendance Correction',
  'Equipment / Maintenance',
  'Technical Issue',
  'Work Assistance',
  'Other Operational',
] as const;

export const MEMBER_REQUEST_CATEGORIES = [
  'Membership',
  'Payment',
  'Attendance',
  'Workout',
  'Account',
  'Equipment',
  'General enquiry',
] as const;

export function getAllowedRequestStatuses(
  category: string,
  requesterType: 'member' | 'staff'
): SupportRequestStatus[] {
  if (
    requesterType === 'staff' &&
    (category === 'Leave Request' || category === 'Attendance Correction')
  ) {
    return ['Submitted', 'Pending Review', 'Under Review', 'Approved', 'Rejected', 'Closed'];
  }
  if (requesterType === 'staff') {
    return ['Submitted', 'Pending Review', 'Under Review', 'In Progress', 'Approved', 'Rejected', 'Resolved', 'Closed'];
  }
  return ['Submitted', 'Pending Review', 'Under Review', 'In Progress', 'Resolved', 'Closed', 'Approved', 'Rejected'];
}

export function isAnnouncementActive(
  ann: AnnouncementRecord,
  nowMs: number = Date.now()
): { isActive: boolean; isExpired: boolean; isScheduled: boolean; isArchived: boolean } {
  const isArchived = ann.status === 'archived';
  const publishMs = ann.publishDateIso
    ? new Date(ann.publishDateIso.length <= 10 ? `${ann.publishDateIso}T00:00:00` : ann.publishDateIso).getTime()
    : 0;
  const expiryMs = ann.expiryDateIso
    ? new Date(ann.expiryDateIso.length <= 10 ? `${ann.expiryDateIso}T23:59:59` : ann.expiryDateIso).getTime()
    : NaN;

  const isScheduled =
    !isArchived &&
    (ann.status === 'scheduled' || (Number.isFinite(publishMs) && publishMs > nowMs));
  const isExpired = !isArchived && Number.isFinite(expiryMs) && expiryMs < nowMs;
  const isActive = !isArchived && !isScheduled && !isExpired;
  return { isActive, isExpired, isScheduled, isArchived };
}

export function isAnnouncementVisibleToUser(
  ann: AnnouncementRecord,
  context: {
    viewerType: 'staff' | 'member';
    uid: string;
    staffRole?: StaffPortalRole;
    memberStatus?: string;
    memberPlanId?: string;
    canManageAnnouncements?: boolean;
  },
  nowMs: number = Date.now()
): boolean {
  const lifecycle = isAnnouncementActive(ann, nowMs);
  if (context.viewerType === 'staff' && context.canManageAnnouncements) {
    return true;
  }
  if (!lifecycle.isActive) return false;

  if (context.viewerType === 'staff') {
    if (ann.audience === 'all_staff' || ann.audience === 'staff_only') return true;
    if (ann.audience === 'trainers_only') return context.staffRole === 'trainer';
    if (ann.audience === 'staff_roles') {
      return Boolean(context.staffRole && ann.targetRoles?.includes(context.staffRole));
    }
    if (ann.audience === 'selected_staff') {
      return Boolean(context.uid && ann.targetUserIds?.includes(context.uid));
    }
    // Staff can also view general member announcements if needed on staff board, or keep staff-focused:
    return ann.audience === 'all_members' && context.staffRole !== 'trainer';
  }

  // Member viewer
  if (ann.audience === 'all_members') return true;
  if (ann.audience === 'active_members') {
    return context.memberStatus === 'active' || context.memberStatus === 'expiring_soon';
  }
  if (ann.audience === 'member_groups') {
    return Boolean(context.memberPlanId && ann.targetPlanIds?.includes(context.memberPlanId));
  }
  return false;
}

export function computeTaskDeadlineState(
  task: Pick<StaffTaskRecord, 'status' | 'dueDateIso' | 'dueTime'>,
  nowMs: number = Date.now()
): { isOverdue: boolean; isDueSoon: boolean; dueTimestampMs: number | null } {
  if (task.status === 'completed' || task.status === 'cancelled' || !task.dueDateIso) {
    return { isOverdue: false, isDueSoon: false, dueTimestampMs: null };
  }
  const timePart = task.dueTime && /^\d{2}:\d{2}/.test(task.dueTime) ? `${task.dueTime.slice(0, 5)}:00` : '23:59:59';
  const parsedMs = new Date(`${task.dueDateIso.slice(0, 10)}T${timePart}`).getTime();
  if (Number.isNaN(parsedMs)) {
    return { isOverdue: false, isDueSoon: false, dueTimestampMs: null };
  }
  const diff = parsedMs - nowMs;
  return {
    isOverdue: diff < 0,
    isDueSoon: diff >= 0 && diff <= 24 * 60 * 60 * 1000,
    dueTimestampMs: parsedMs,
  };
}

export function canStaffViewRequest(
  ticket: SharedSupportTicketRecord,
  context: {
    uid: string;
    staffRole: StaffPortalRole;
    staffPermissions: StaffPermissionSet;
  }
): boolean {
  if (context.staffRole === 'owner' || context.staffPermissions.manageSupportRequests) {
    return true;
  }
  if (ticket.uid === context.uid) return true;
  if (ticket.assignedToUid && ticket.assignedToUid === context.uid) return true;
  const requesterType = ticket.requesterType === 'staff' ? 'staff' : 'member';
  if (context.staffRole === 'receptionist' && requesterType === 'member') {
    return true;
  }
  return false;
}

export function readStoredOpsArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function writeStoredOpsArray<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

async function getAuthHeaders(user: User): Promise<Record<string, string>> {
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf('base64,');
      resolve(idx >= 0 ? res.slice(idx + 7) : res);
    };
    reader.onerror = () => reject(new Error('Unable to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadOperationalAttachmentClient(params: {
  user: User | null;
  file: File;
}): Promise<{ success: boolean; attachment?: OperationalAttachmentRef; error?: string }> {
  const { user, file } = params;
  const mimeType = (file.type || '').toLowerCase();
  if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(mimeType)) {
    return {
      success: false,
      error: 'Only JPG, PNG, WebP images, PDF documents, and TXT files are allowed.',
    };
  }
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return {
      success: false,
      error: 'File exceeds the 550 KB upload limit. Please compress or attach a smaller file.',
    };
  }

  const base64 = await fileToBase64(file);
  if (!user) {
    // Demo mode inline safe local preview URL (never SVG/HTML because ALLOWED_ATTACHMENT_TYPES already filtered it)
    const demoId = `demo_att_${Date.now().toString(36)}`;
    const dataUrl = `data:${mimeType};base64,${base64}`;
    return {
      success: true,
      attachment: {
        attachmentId: demoId,
        fileName: file.name.slice(0, 140),
        mimeType,
        sizeBytes: file.size,
        url: dataUrl,
        uploadedAtIso: new Date().toISOString(),
      },
    };
  }

  const headers = await getAuthHeaders(user);
  const res = await fetch('/api/operational/attachments', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      fileName: file.name,
      mimeType,
      dataBase64: base64,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Attachment upload failed.' };
  }
  return { success: true, attachment: data.attachment };
}

export async function openOperationalAttachmentClient(params: {
  user: User | null;
  attachment: OperationalAttachmentRef;
}): Promise<{ success: boolean; blobUrl?: string; error?: string }> {
  const { user, attachment } = params;
  if (attachment.url.startsWith('data:')) {
    return { success: true, blobUrl: attachment.url };
  }
  if (!user) {
    return { success: false, error: 'Sign in required to download stored attachments.' };
  }
  const token = await user.getIdToken();
  const res = await fetch(attachment.url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    return { success: false, error: 'Could not load attachment from server.' };
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  return { success: true, blobUrl };
}

export async function saveAnnouncementClient(params: {
  user: User;
  actorName: string;
  announcementId?: string;
  title: string;
  message: string;
  audience: AnnouncementRecord['audience'];
  targetRoles?: StaffPortalRole[];
  targetUserIds?: string[];
  targetPlanIds?: string[];
  priority: AnnouncementRecord['priority'];
  pinned?: boolean;
  requiresAcknowledgement?: boolean;
  attachments?: OperationalAttachmentRef[];
  publishDateIso: string;
  expiryDateIso?: string;
  status: AnnouncementRecord['status'];
}): Promise<{ success: boolean; announcement?: AnnouncementRecord; error?: string }> {
  const headers = await getAuthHeaders(params.user);
  const res = await fetch('/api/announcements/save', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Failed to save announcement.' };
  }
  return { success: true, announcement: data.announcement };
}

export async function updateAnnouncementStatusClient(params: {
  user: User;
  announcementId: string;
  mode: 'archive' | 'unarchive' | 'delete';
}): Promise<{ success: boolean; error?: string }> {
  const headers = await getAuthHeaders(params.user);
  const res = await fetch('/api/announcements/status', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      announcementId: params.announcementId,
      mode: params.mode,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Failed to update announcement status.' };
  }
  return { success: true };
}

export async function acknowledgeAnnouncementClient(params: {
  user: User;
  actorName: string;
  announcementId: string;
}): Promise<{ success: boolean; acknowledgement?: AnnouncementAcknowledgementRecord; error?: string }> {
  const headers = await getAuthHeaders(params.user);
  const res = await fetch('/api/announcements/acknowledge', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      actorName: params.actorName,
      announcementId: params.announcementId,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Failed to acknowledge announcement.' };
  }
  return { success: true, acknowledgement: data.acknowledgement };
}

export async function createStaffTaskClient(params: {
  user: User;
  actorName: string;
  title: string;
  instructions: string;
  category: string;
  priority: StaffTaskPriority;
  dueDateIso: string;
  dueTime?: string;
  assigneeUids: string[];
  assigneeNames: string[];
  attachments?: OperationalAttachmentRef[];
  branchId?: string;
}): Promise<{ success: boolean; task?: StaffTaskRecord; history?: StaffTaskHistoryRecord; error?: string }> {
  const headers = await getAuthHeaders(params.user);
  const res = await fetch('/api/tasks/create', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Failed to assign task.' };
  }
  return { success: true, task: data.task, history: data.history };
}

export async function manageStaffTaskClient(params: {
  user: User;
  actorName: string;
  taskId: string;
  title?: string;
  instructions?: string;
  category?: string;
  priority?: StaffTaskPriority;
  dueDateIso?: string;
  dueTime?: string;
  assigneeUids?: string[];
  assigneeNames?: string[];
  attachments?: OperationalAttachmentRef[];
  cancelTask?: boolean;
  cancelledReason?: string;
}): Promise<{ success: boolean; task?: StaffTaskRecord; history?: StaffTaskHistoryRecord; error?: string }> {
  const headers = await getAuthHeaders(params.user);
  const res = await fetch('/api/tasks/manage', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Failed to update task.' };
  }
  return { success: true, task: data.task, history: data.history };
}

export async function updateStaffTaskProgressClient(params: {
  user: User;
  actorName: string;
  taskId: string;
  status: Extract<StaffTaskStatus, 'not_started' | 'in_progress' | 'completed'>;
  completionNotes?: string;
  proofAttachments?: OperationalAttachmentRef[];
}): Promise<{ success: boolean; task?: StaffTaskRecord; history?: StaffTaskHistoryRecord; error?: string }> {
  const headers = await getAuthHeaders(params.user);
  const res = await fetch('/api/tasks/progress', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Failed to update task status.' };
  }
  return { success: true, task: data.task, history: data.history };
}

export async function checkTaskDeadlinesClient(user: User): Promise<void> {
  try {
    const headers = await getAuthHeaders(user);
    await fetch('/api/tasks/check-deadlines', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
  } catch {
    // Non-blocking background deadline scan
  }
}

export async function submitOperationalRequestClient(params: {
  user: User;
  requesterName: string;
  subject: string;
  category: UnifiedSupportRequestCategory | string;
  description: string;
  attachments?: OperationalAttachmentRef[];
}): Promise<{
  success: boolean;
  ticket?: SharedSupportTicketRecord;
  history?: SupportRequestHistoryRecord;
  error?: string;
}> {
  const headers = await getAuthHeaders(params.user);
  const res = await fetch('/api/requests/submit', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      requesterName: params.requesterName,
      subject: params.subject,
      category: params.category,
      description: params.description,
      attachments: params.attachments,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Failed to submit request.' };
  }
  return { success: true, ticket: data.ticket, history: data.history };
}

export async function updateOperationalRequestClient(params: {
  user: User;
  actorName: string;
  ticketId: string;
  status?: SupportRequestStatus;
  staffResponse?: string;
  internalNotes?: string;
  decisionReason?: string;
  assignedToUid?: string;
  assignedToName?: string;
  additionalNote?: string;
  attachments?: OperationalAttachmentRef[];
}): Promise<{
  success: boolean;
  ticket?: SharedSupportTicketRecord;
  history?: SupportRequestHistoryRecord;
  error?: string;
}> {
  const headers = await getAuthHeaders(params.user);
  const res = await fetch('/api/requests/update', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, error: data?.error || 'Failed to update request.' };
  }
  return { success: true, ticket: data.ticket, history: data.history };
}

export async function markOperationalNotificationsReadClient(
  user: User,
  notificationIds: string[]
): Promise<void> {
  if (!notificationIds.length) return;
  try {
    const headers = await getAuthHeaders(user);
    await fetch('/api/operational/notifications/read', {
      method: 'POST',
      headers,
      body: JSON.stringify({ notificationIds }),
    });
  } catch {
    // Non-blocking read sync
  }
}

export function formatOpsDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatOpsDate(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
