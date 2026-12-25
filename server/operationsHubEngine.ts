/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  buildDeleteWrite,
  buildSetWrite,
  buildUpdateWrite,
  fsCommit,
  fsGetDoc,
  fsListCollection,
  isValidFirestoreDocId,
  SERVER_TIMESTAMP,
  type FirestoreCommitWrite,
} from './firestoreRest.ts';
import { hasActorStaffPermission, type VerifiedActorContext } from './requestAuth.ts';

const OWNER_EMAIL = 'vikramakhade10@gmail.com';
const ALLOWED_ATTACHMENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
]);
const MAX_ATTACHMENT_BYTES = 550 * 1024; // 550 KB binary -> ~735 KB base64
const MAX_NOTIFICATION_BATCH = 80;

export interface AttachmentPayloadInput {
  attachmentId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  dataBase64?: string;
  url?: string;
}

export interface StoredAttachmentRef {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedByUid?: string;
  uploadedByName?: string;
  uploadedAtIso?: string;
}

export class OperationsHubError extends Error {
  statusCode: number;
  errorCode: string;

  constructor(statusCode: number, errorCode: string, message: string) {
    super(message);
    this.name = 'OperationsHubError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function hashDedupeId(prefix: string, dedupeKey: string): string {
  const hash = crypto.createHash('sha256').update(dedupeKey).digest('hex').slice(0, 32);
  return `${prefix}_${hash}`;
}

function sanitizeAttachmentRefs(raw: unknown): StoredAttachmentRef[] {
  if (!Array.isArray(raw)) return [];
  const out: StoredAttachmentRef[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const attachmentId = cleanText(rec.attachmentId, 128);
    const fileName = cleanText(rec.fileName, 160);
    const mimeType = cleanText(rec.mimeType, 100);
    const url = cleanText(rec.url, 600);
    const sizeBytes = typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes) ? Math.max(1, Math.min(MAX_ATTACHMENT_BYTES, Math.round(rec.sizeBytes))) : 0;
    if (!fileName || !url || !isValidFirestoreDocId(attachmentId || 'att')) continue;
    // Block javascript: or data: HTML/SVG vectors
    if (!url.startsWith('/api/operational/attachments/') && !url.startsWith('https://')) {
      continue;
    }
    out.push({
      attachmentId: attachmentId || makeId('att'),
      fileName,
      mimeType: ALLOWED_ATTACHMENT_TYPES.has(mimeType) ? mimeType : 'application/octet-stream',
      sizeBytes: sizeBytes || 1024,
      url,
      uploadedByUid: cleanText(rec.uploadedByUid, 128) || undefined,
      uploadedByName: cleanText(rec.uploadedByName, 80) || undefined,
      uploadedAtIso: cleanText(rec.uploadedAtIso, 40) || undefined,
    });
  }
  return out;
}

export async function uploadOperationalAttachment(params: {
  actor: VerifiedActorContext;
  fileName: string;
  mimeType: string;
  dataBase64: string;
}): Promise<StoredAttachmentRef> {
  const mimeType = cleanText(params.mimeType, 100).toLowerCase();
  if (!ALLOWED_ATTACHMENT_TYPES.has(mimeType)) {
    throw new OperationsHubError(
      400,
      'INVALID_ATTACHMENT_TYPE',
      'Only JPG, PNG, WebP images, PDF documents, and plain text notes are permitted.'
    );
  }
  const safeName = cleanText(params.fileName, 160).replace(/[\\/]/g, '_') || 'attachment';
  let base64 = typeof params.dataBase64 === 'string' ? params.dataBase64.trim() : '';
  const dataPrefixIdx = base64.indexOf('base64,');
  if (base64.startsWith('data:') && dataPrefixIdx >= 0) {
    base64 = base64.slice(dataPrefixIdx + 7);
  }
  if (!base64 || base64.length > 800000 || !/^[A-Za-z0-9+/=\s]+$/.test(base64)) {
    throw new OperationsHubError(400, 'INVALID_ATTACHMENT_DATA', 'Invalid or oversized attachment payload (max 550 KB).');
  }
  const cleanedBase64 = base64.replace(/\s+/g, '');
  const buf = Buffer.from(cleanedBase64, 'base64');
  if (buf.length < 1 || buf.length > MAX_ATTACHMENT_BYTES) {
    throw new OperationsHubError(400, 'ATTACHMENT_TOO_LARGE', 'Attachment exceeds 550 KB maximum file size.');
  }

  const attachmentId = makeId('att');
  const nowIso = new Date().toISOString();
  await fsCommit(
    [
      buildSetWrite(
        'operationalAttachments',
        attachmentId,
        {
          attachmentId,
          contentType: mimeType,
          dataBase64: cleanedBase64,
          sizeBytes: buf.length,
          fileName: safeName,
          uploadedBy: params.actor.uid,
          createdAt: SERVER_TIMESTAMP,
        },
        { exists: false }
      ),
    ],
    (params.actor.idToken || "")
  );

  return {
    attachmentId,
    fileName: safeName,
    mimeType,
    sizeBytes: buf.length,
    url: `/api/operational/attachments/${attachmentId}`,
    uploadedByUid: params.actor.uid,
    uploadedAtIso: nowIso,
  };
}

export async function getOperationalAttachmentPayload(params: {
  actor: VerifiedActorContext;
  attachmentId: string;
}): Promise<{ contentType: string; fileName: string; buffer: Buffer }> {
  const id = cleanText(params.attachmentId, 128);
  if (!isValidFirestoreDocId(id)) {
    throw new OperationsHubError(400, 'INVALID_ID', 'Invalid attachment identifier.');
  }
  const doc = await fsGetDoc<{
    attachmentId: string;
    contentType: string;
    dataBase64: string;
    fileName: string;
  }>('operationalAttachments', id, (params.actor.idToken || ""));
  if (!doc) {
    throw new OperationsHubError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
  }
  return {
    contentType: doc.data.contentType || 'application/octet-stream',
    fileName: doc.data.fileName || 'attachment',
    buffer: Buffer.from(doc.data.dataBase64 || '', 'base64'),
  };
}

function queueNotificationWrites(
  writes: FirestoreCommitWrite[],
  recipients: Array<{ uid: string; role: string }>,
  payload: {
    dedupeKeyPrefix: string;
    sourceType: 'announcement' | 'task' | 'request';
    sourceId: string;
    eventType: string;
    title: string;
    detail: string;
    priority: 'normal' | 'important' | 'urgent';
    targetRoute: string;
    targetSection: string;
  }
): void {
  const seen = new Set<string>();
  const nowIso = new Date().toISOString();
  let count = 0;
  for (const r of recipients) {
    const uid = cleanText(r.uid, 128);
    if (!uid || !isValidFirestoreDocId(uid) || seen.has(uid)) continue;
    seen.add(uid);
    count += 1;
    if (count > MAX_NOTIFICATION_BATCH) break;
    const dedupeKey = `${payload.dedupeKeyPrefix}_${uid}`.slice(0, 180);
    const notificationId = hashDedupeId('onotif', dedupeKey);
    writes.push(
      buildSetWrite('operationalNotifications', notificationId, {
        notificationId,
        dedupeKey,
        recipientUid: uid,
        recipientRole: cleanText(r.role, 32) || 'member',
        sourceType: payload.sourceType,
        sourceId: payload.sourceId,
        eventType: payload.eventType,
        title: cleanText(payload.title, 160),
        detail: cleanText(payload.detail, 500),
        priority: payload.priority,
        read: false,
        targetRoute: cleanText(payload.targetRoute, 128) || '/staff',
        targetSection: cleanText(payload.targetSection, 64) || 'dashboard',
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
        updatedAt: SERVER_TIMESTAMP,
      })
    );
  }
}

async function resolveManagementRecipients(
  idToken = "",
  options?: { includeReceptionist?: boolean; permKey?: 'manageTasks' | 'manageSupportRequests' | 'sendAnnouncements' }
): Promise<Array<{ uid: string; role: string }>> {
  const staffDocs = await fsListCollection<{ uid?: string; role?: string; active?: boolean; email?: string }>(
    'staffRoles',
    idToken,
    { pageSize: 200, maxPages: 3 }
  ).catch(() => []);
  let managerAllowed = true;
  if (options?.permKey) {
    const permsDoc = await fsGetDoc<{ permissions?: Record<string, unknown> }>(
      'gymSettings',
      'managerPermissions',
      idToken
    ).catch(() => null);
    if (permsDoc?.data?.permissions && typeof permsDoc.data.permissions[options.permKey] === 'boolean') {
      managerAllowed = permsDoc.data.permissions[options.permKey] === true;
    }
  }
  const out: Array<{ uid: string; role: string }> = [];
  for (const doc of staffDocs) {
    const uid = cleanText(doc.data.uid || doc.id, 128);
    const role = cleanText(doc.data.role, 32).toLowerCase();
    const active = doc.data.active !== false;
    if (!uid || !active) continue;
    if (role === 'owner' || role === 'admin' || doc.data.email?.toLowerCase() === OWNER_EMAIL) {
      out.push({ uid, role: 'owner' });
    } else if (role === 'manager' && managerAllowed) {
      out.push({ uid, role: 'manager' });
    } else if (options?.includeReceptionist && (role === 'receptionist' || role === 'staff')) {
      out.push({ uid, role: 'receptionist' });
    }
  }
  return out;
}

async function resolveAnnouncementRecipients(
  params: {
    audience: string;
    targetRoles?: string[];
    targetUserIds?: string[];
    targetPlanIds?: string[];
    actorUid: string;
  },
  idToken = ""
): Promise<Array<{ uid: string; role: string }>> {
  const { audience, targetRoles = [], targetUserIds = [], targetPlanIds = [], actorUid } = params;
  const recipients: Array<{ uid: string; role: string }> = [];

  if (audience === 'selected_staff') {
    for (const uid of targetUserIds) {
      if (uid && uid !== actorUid) recipients.push({ uid, role: 'staff' });
    }
    return recipients;
  }

  if (audience === 'all_staff' || audience === 'staff_roles' || audience === 'staff_only' || audience === 'trainers_only') {
    const staffDocs = await fsListCollection<{ uid?: string; role?: string; active?: boolean }>(
      'staffRoles',
      idToken,
      { pageSize: 200, maxPages: 3 }
    ).catch(() => []);
    for (const doc of staffDocs) {
      const uid = cleanText(doc.data.uid || doc.id, 128);
      if (!uid || uid === actorUid || doc.data.active === false) continue;
      const roleRaw = cleanText(doc.data.role, 32).toLowerCase();
      const role = roleRaw === 'admin' ? 'owner' : roleRaw === 'staff' ? 'receptionist' : roleRaw || 'receptionist';
      if (audience === 'trainers_only' && role !== 'trainer') continue;
      if (audience === 'staff_roles' && !targetRoles.includes(role)) continue;
      recipients.push({ uid, role });
    }
    return recipients;
  }

  // Member audiences: resolve via memberships collection
  const memberships = await fsListCollection<{ uid?: string; planId?: string; status?: string }>(
    'memberships',
    idToken,
    { pageSize: 250, maxPages: 4 }
  ).catch(() => []);

  for (const m of memberships) {
    const uid = cleanText(m.data.uid || m.id, 128);
    if (!uid || uid === actorUid) continue;
    const status = cleanText(m.data.status, 32).toLowerCase();
    if (audience === 'active_members' && status !== 'active' && status !== 'expiring_soon') {
      continue;
    }
    if (audience === 'member_groups') {
      const planId = cleanText(m.data.planId, 64);
      if (targetPlanIds.length > 0 && !targetPlanIds.includes(planId)) continue;
    }
    recipients.push({ uid, role: 'member' });
  }
  return recipients;
}

export async function saveAnnouncementServer(params: {
  actor: VerifiedActorContext;
  actorName: string;
  announcementId?: string;
  title: string;
  message: string;
  audience: string;
  targetRoles?: string[];
  targetUserIds?: string[];
  targetPlanIds?: string[];
  priority: 'normal' | 'important' | 'urgent';
  pinned?: boolean;
  requiresAcknowledgement?: boolean;
  attachments?: StoredAttachmentRef[];
  publishDateIso: string;
  expiryDateIso?: string;
  status: 'published' | 'scheduled' | 'archived';
}): Promise<Record<string, unknown>> {
  const canSend =
    params.actor.role === 'owner' || hasActorStaffPermission(params.actor, 'sendAnnouncements');
  if (!canSend) {
    throw new OperationsHubError(403, 'UNAUTHORIZED', 'Only Owner or permitted Managers can manage announcements.');
  }

  const title = cleanText(params.title, 140);
  const message = cleanText(params.message, 4000);
  if (!title || !message) {
    throw new OperationsHubError(400, 'INVALID_INPUT', 'Announcement title and description are required.');
  }

  const validAudiences = new Set([
    'all_staff',
    'staff_roles',
    'selected_staff',
    'all_members',
    'active_members',
    'member_groups',
    'staff_only',
    'trainers_only',
  ]);
  const audience = validAudiences.has(params.audience) ? params.audience : 'all_staff';
  const priority: 'normal' | 'important' | 'urgent' =
    params.priority === 'urgent' || params.priority === 'important' ? params.priority : 'normal';
  const status: 'published' | 'scheduled' | 'archived' =
    params.status === 'archived' || params.status === 'scheduled' ? params.status : 'published';

  const targetRoles = Array.isArray(params.targetRoles)
    ? params.targetRoles.map((r) => cleanText(r, 24).toLowerCase()).filter(Boolean).slice(0, 8)
    : [];
  const targetUserIds = Array.isArray(params.targetUserIds)
    ? params.targetUserIds.map((u) => cleanText(u, 128)).filter((u) => isValidFirestoreDocId(u)).slice(0, 100)
    : [];
  const targetPlanIds = Array.isArray(params.targetPlanIds)
    ? params.targetPlanIds.map((p) => cleanText(p, 64)).filter(Boolean).slice(0, 30)
    : [];

  const attachments = sanitizeAttachmentRefs(params.attachments);
  const nowIso = new Date().toISOString();
  const publishDateIso = cleanText(params.publishDateIso, 40) || nowIso.slice(0, 10);
  const expiryDateIso = cleanText(params.expiryDateIso, 40) || undefined;
  const isUpdate = Boolean(params.announcementId && isValidFirestoreDocId(params.announcementId));
  const announcementId = isUpdate ? cleanText(params.announcementId, 128) : makeId('ann');

  const existing = isUpdate
    ? await fsGetDoc<Record<string, any>>('announcements', announcementId, (params.actor.idToken || ""))
    : null;
  if (isUpdate && !existing) {
    throw new OperationsHubError(404, 'ANNOUNCEMENT_NOT_FOUND', 'Announcement not found.');
  }

  const writes: FirestoreCommitWrite[] = [];
  const docPayload: Record<string, unknown> = {
    announcementId,
    title,
    message,
    audience,
    targetRoles,
    targetUserIds,
    targetPlanIds,
    priority,
    pinned: Boolean(params.pinned),
    requiresAcknowledgement: Boolean(params.requiresAcknowledgement),
    attachments,
    authorId: existing?.data?.authorId || params.actor.uid,
    authorName: existing?.data?.authorName || cleanText(params.actorName, 80) || params.actor.role,
    publishDateIso,
    ...(expiryDateIso ? { expiryDateIso } : {}),
    status,
    createdAtIso: existing?.data?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
    ...(status === 'archived' ? { archivedAtIso: nowIso } : {}),
    updatedAt: SERVER_TIMESTAMP,
  };

  if (existing) {
    writes.push(
      buildUpdateWrite(
        'announcements',
        announcementId,
        docPayload,
        { exists: true },
        expiryDateIso ? undefined : ['expiryDateIso']
      )
    );
  } else {
    writes.push(
      buildSetWrite(
        'announcements',
        announcementId,
        {
          ...docPayload,
          createdAt: SERVER_TIMESTAMP,
        },
        { exists: false }
      )
    );
  }

  const shouldNotify = status === 'published' && (!existing || existing.data.status !== 'published');
  if (shouldNotify) {
    const recipients = await resolveAnnouncementRecipients(
      {
        audience,
        targetRoles,
        targetUserIds,
        targetPlanIds,
        actorUid: params.actor.uid,
      },
      (params.actor.idToken || "")
    );
    queueNotificationWrites(writes, recipients, {
      dedupeKeyPrefix: `ann_${announcementId}`,
      sourceType: 'announcement',
      sourceId: announcementId,
      eventType: priority === 'urgent' ? 'urgent_announcement' : 'new_announcement',
      title: priority === 'urgent' ? `Urgent: ${title}` : title,
      detail: message.slice(0, 200),
      priority,
      targetRoute: '/staff/announcements',
      targetSection: 'announcements',
    });
  }

  await fsCommit(writes, (params.actor.idToken || ""));

  return {
    ...docPayload,
    createdAtIso: existing?.data?.createdAtIso || nowIso,
  };
}

export async function archiveOrDeleteAnnouncementServer(params: {
  actor: VerifiedActorContext;
  announcementId: string;
  mode: 'archive' | 'unarchive' | 'delete';
}): Promise<void> {
  const canManage =
    params.actor.role === 'owner' || hasActorStaffPermission(params.actor, 'sendAnnouncements');
  if (!canManage) {
    throw new OperationsHubError(403, 'UNAUTHORIZED', 'Unauthorized to modify announcements.');
  }
  const id = cleanText(params.announcementId, 128);
  if (!isValidFirestoreDocId(id)) {
    throw new OperationsHubError(400, 'INVALID_ID', 'Invalid announcement ID.');
  }

  if (params.mode === 'delete') {
    await fsCommit([buildDeleteWrite('announcements', id)], (params.actor.idToken || ""));
    return;
  }

  const nowIso = new Date().toISOString();
  await fsCommit(
    [
      buildUpdateWrite(
        'announcements',
        id,
        {
          status: params.mode === 'archive' ? 'archived' : 'published',
          ...(params.mode === 'archive' ? { archivedAtIso: nowIso } : {}),
          updatedAtIso: nowIso,
          updatedAt: SERVER_TIMESTAMP,
        },
        { exists: true }
      ),
    ],
    (params.actor.idToken || "")
  );
}

export async function acknowledgeAnnouncementServer(params: {
  actor: VerifiedActorContext;
  actorName: string;
  announcementId: string;
}): Promise<Record<string, unknown>> {
  const announcementId = cleanText(params.announcementId, 128);
  if (!isValidFirestoreDocId(announcementId)) {
    throw new OperationsHubError(400, 'INVALID_ID', 'Invalid announcement ID.');
  }
  const ackId = `${announcementId}_${params.actor.uid}`.slice(0, 128);
  const nowIso = new Date().toISOString();
  const payload = {
    ackId,
    announcementId,
    uid: params.actor.uid,
    userName: cleanText(params.actorName, 80) || params.actor.email || 'User',
    userRole: params.actor.role,
    acknowledgedAtIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
  };
  await fsCommit([buildSetWrite('announcementAcknowledgements', ackId, payload)], (params.actor.idToken || ""));
  return {
    ackId,
    announcementId,
    uid: params.actor.uid,
    userName: payload.userName,
    userRole: payload.userRole,
    acknowledgedAtIso: nowIso,
  };
}

export async function createStaffTaskServer(params: {
  actor: VerifiedActorContext;
  actorName: string;
  title: string;
  instructions: string;
  category: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  dueDateIso: string;
  dueTime?: string;
  assigneeUids: string[];
  assigneeNames?: string[];
  attachments?: StoredAttachmentRef[];
  branchId?: string;
}): Promise<Record<string, unknown>> {
  const canManage = params.actor.role === 'owner' || hasActorStaffPermission(params.actor, 'manageTasks');
  if (!canManage) {
    throw new OperationsHubError(403, 'UNAUTHORIZED', 'Only Owner or permitted Managers can assign tasks.');
  }

  const title = cleanText(params.title, 160);
  const instructions = cleanText(params.instructions, 4000);
  const category = cleanText(params.category, 64) || 'Operations';
  const dueDateIso = cleanText(params.dueDateIso, 40);
  if (!title || !instructions || !dueDateIso) {
    throw new OperationsHubError(400, 'INVALID_INPUT', 'Task title, instructions, and due date are required.');
  }

  const assigneeUids = Array.from(
    new Set(
      (Array.isArray(params.assigneeUids) ? params.assigneeUids : [])
        .map((u) => cleanText(u, 128))
        .filter((u) => isValidFirestoreDocId(u))
    )
  ).slice(0, 50);
  if (assigneeUids.length === 0) {
    throw new OperationsHubError(400, 'NO_ASSIGNEES', 'Please assign the task to at least one staff member.');
  }

  const priority =
    params.priority === 'low' || params.priority === 'high' || params.priority === 'urgent'
      ? params.priority
      : 'normal';
  const dueTime = cleanText(params.dueTime, 16) || undefined;
  const assigneeNames = Array.isArray(params.assigneeNames)
    ? params.assigneeNames.map((n) => cleanText(n, 80)).filter(Boolean).slice(0, 50)
    : [];
  const attachments = sanitizeAttachmentRefs(params.attachments);
  const taskId = makeId('tsk');
  const historyId = makeId('thist');
  const nowIso = new Date().toISOString();
  const actorName = cleanText(params.actorName, 80) || params.actor.role;

  const taskDoc: Record<string, unknown> = {
    taskId,
    title,
    instructions,
    category,
    priority,
    status: 'not_started',
    dueDateIso,
    ...(dueTime ? { dueTime } : {}),
    assigneeUids,
    assigneeNames,
    createdByUid: params.actor.uid,
    createdByName: actorName,
    createdByRole: params.actor.role,
    attachments,
    proofAttachments: [],
    ...(params.branchId ? { branchId: cleanText(params.branchId, 128) } : {}),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
    updatedAt: SERVER_TIMESTAMP,
  };

  const historyDoc = {
    historyId,
    taskId,
    taskTitle: title,
    action: 'created',
    actorUid: params.actor.uid,
    actorName,
    actorRole: params.actor.role,
    assigneeUids,
    nextStatus: 'not_started',
    note: `Task created and assigned to ${assigneeNames.length ? assigneeNames.join(', ') : `${assigneeUids.length} staff member(s)`}.`,
    timestampIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
  };

  const writes: FirestoreCommitWrite[] = [
    buildSetWrite('staffTasks', taskId, taskDoc, { exists: false }),
    buildSetWrite('staffTaskHistory', historyId, historyDoc, { exists: false }),
  ];

  queueNotificationWrites(
    writes,
    assigneeUids.map((uid) => ({ uid, role: 'staff' })),
    {
      dedupeKeyPrefix: `task_assigned_${taskId}`,
      sourceType: 'task',
      sourceId: taskId,
      eventType: 'task_assigned',
      title: `New Task Assigned: ${title}`,
      detail: `Due ${dueDateIso}${dueTime ? ` at ${dueTime}` : ''} · Priority: ${priority.toUpperCase()} · Assigned by ${actorName}`,
      priority: priority === 'urgent' ? 'urgent' : priority === 'high' ? 'important' : 'normal',
      targetRoute: '/staff/tasks',
      targetSection: 'tasks',
    }
  );

  await fsCommit(writes, (params.actor.idToken || ""));

  return {
    task: { ...taskDoc, createdAtIso: nowIso, updatedAtIso: nowIso },
    history: { ...historyDoc },
  };
}

export async function updateStaffTaskManagementServer(params: {
  actor: VerifiedActorContext;
  actorName: string;
  taskId: string;
  title?: string;
  instructions?: string;
  category?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  dueDateIso?: string;
  dueTime?: string;
  assigneeUids?: string[];
  assigneeNames?: string[];
  attachments?: StoredAttachmentRef[];
  cancelTask?: boolean;
  cancelledReason?: string;
}): Promise<Record<string, unknown>> {
  const canManage = params.actor.role === 'owner' || hasActorStaffPermission(params.actor, 'manageTasks');
  if (!canManage) {
    throw new OperationsHubError(403, 'UNAUTHORIZED', 'Only Owner or permitted Managers can edit or reassign tasks.');
  }

  const taskId = cleanText(params.taskId, 128);
  const existing = await fsGetDoc<Record<string, any>>('staffTasks', taskId, (params.actor.idToken || ""));
  if (!existing) {
    throw new OperationsHubError(404, 'TASK_NOT_FOUND', 'Task not found.');
  }

  const prev = existing.data;
  const prevAssignees: string[] = Array.isArray(prev.assigneeUids) ? prev.assigneeUids.map(String) : [];
  const nextAssignees = Array.isArray(params.assigneeUids)
    ? Array.from(new Set(params.assigneeUids.map((u) => cleanText(u, 128)).filter((u) => isValidFirestoreDocId(u)))).slice(0, 50)
    : prevAssignees;

  if (nextAssignees.length === 0) {
    throw new OperationsHubError(400, 'NO_ASSIGNEES', 'Task must remain assigned to at least one staff member.');
  }

  const nextTitle = cleanText(params.title, 160) || prev.title;
  const nextStatus = params.cancelTask ? 'cancelled' : prev.status;
  const nowIso = new Date().toISOString();
  const actorName = cleanText(params.actorName, 80) || params.actor.role;

  const updates: Record<string, unknown> = {
    title: nextTitle,
    instructions: cleanText(params.instructions, 4000) || prev.instructions,
    category: cleanText(params.category, 64) || prev.category,
    priority:
      params.priority === 'low' || params.priority === 'normal' || params.priority === 'high' || params.priority === 'urgent'
        ? params.priority
        : prev.priority,
    dueDateIso: cleanText(params.dueDateIso, 40) || prev.dueDateIso,
    assigneeUids: nextAssignees,
    assigneeNames: Array.isArray(params.assigneeNames)
      ? params.assigneeNames.map((n) => cleanText(n, 80)).filter(Boolean)
      : prev.assigneeNames || [],
    status: nextStatus,
    updatedAtIso: nowIso,
    updatedAt: SERVER_TIMESTAMP,
  };
  if (typeof params.dueTime === 'string') {
    updates.dueTime = cleanText(params.dueTime, 16);
  }
  if (Array.isArray(params.attachments)) {
    updates.attachments = sanitizeAttachmentRefs(params.attachments);
  }
  if (params.cancelTask) {
    updates.cancelledReason = cleanText(params.cancelledReason, 400) || 'Cancelled by management';
  }

  const isReassigned =
    nextAssignees.some((uid) => !prevAssignees.includes(uid)) ||
    prevAssignees.some((uid) => !nextAssignees.includes(uid));
  const action = params.cancelTask ? 'cancelled' : isReassigned ? 'reassigned' : 'edited';
  const historyId = makeId('thist');
  const historyDoc = {
    historyId,
    taskId,
    taskTitle: nextTitle,
    action,
    actorUid: params.actor.uid,
    actorName,
    actorRole: params.actor.role,
    assigneeUids: nextAssignees,
    previousStatus: prev.status,
    nextStatus,
    note: params.cancelTask
      ? `Task cancelled: ${updates.cancelledReason}`
      : isReassigned
      ? `Task reassigned to ${((updates.assigneeNames as string[]) || []).join(', ') || `${nextAssignees.length} staff member(s)`}.`
      : 'Task instructions or schedule updated.',
    timestampIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
  };

  const writes: FirestoreCommitWrite[] = [
    buildUpdateWrite('staffTasks', taskId, updates, { exists: true }),
    buildSetWrite('staffTaskHistory', historyId, historyDoc, { exists: false }),
  ];

  const newlyAssigned = nextAssignees.filter((uid) => !prevAssignees.includes(uid));
  if (!params.cancelTask && newlyAssigned.length > 0) {
    queueNotificationWrites(
      writes,
      newlyAssigned.map((uid) => ({ uid, role: 'staff' })),
      {
        dedupeKeyPrefix: `task_reassigned_${taskId}_${nowIso.slice(0, 13)}`,
        sourceType: 'task',
        sourceId: taskId,
        eventType: 'task_assigned',
        title: `Task Assigned: ${nextTitle}`,
        detail: `Due ${String(updates.dueDateIso)} · Assigned by ${actorName}`,
        priority: updates.priority === 'urgent' ? 'urgent' : 'important',
        targetRoute: '/staff/tasks',
        targetSection: 'tasks',
      }
    );
  }

  await fsCommit(writes, (params.actor.idToken || ""));
  return { task: { ...prev, ...updates }, history: historyDoc };
}

export async function updateStaffTaskProgressServer(params: {
  actor: VerifiedActorContext;
  actorName: string;
  taskId: string;
  status: 'not_started' | 'in_progress' | 'completed';
  completionNotes?: string;
  proofAttachments?: StoredAttachmentRef[];
}): Promise<Record<string, unknown>> {
  const taskId = cleanText(params.taskId, 128);
  const existing = await fsGetDoc<Record<string, any>>('staffTasks', taskId, (params.actor.idToken || ""));
  if (!existing) {
    throw new OperationsHubError(404, 'TASK_NOT_FOUND', 'Task not found.');
  }

  const prev = existing.data;
  const assignees: string[] = Array.isArray(prev.assigneeUids) ? prev.assigneeUids.map(String) : [];
  const isAssignee = assignees.includes(params.actor.uid);
  const canManage = params.actor.role === 'owner' || hasActorStaffPermission(params.actor, 'manageTasks');
  if (!isAssignee && !canManage) {
    throw new OperationsHubError(403, 'UNAUTHORIZED', 'Only assigned staff members or management can update this task.');
  }
  if (prev.status === 'cancelled') {
    throw new OperationsHubError(400, 'TASK_CANCELLED', 'Cancelled tasks cannot be updated.');
  }

  const nextStatus =
    params.status === 'in_progress' || params.status === 'completed' ? params.status : 'not_started';
  const nowIso = new Date().toISOString();
  const actorName = cleanText(params.actorName, 80) || params.actor.role;
  const completionNotes = cleanText(params.completionNotes, 2000);
  const proofAttachments = Array.isArray(params.proofAttachments)
    ? sanitizeAttachmentRefs(params.proofAttachments)
    : prev.proofAttachments || [];

  const updates: Record<string, unknown> = {
    status: nextStatus,
    ...(completionNotes ? { completionNotes } : {}),
    proofAttachments,
    updatedAtIso: nowIso,
    updatedAt: SERVER_TIMESTAMP,
  };
  if (nextStatus === 'completed') {
    updates.completedByUid = params.actor.uid;
    updates.completedByName = actorName;
    updates.completedAtIso = nowIso;
  }

  const historyId = makeId('thist');
  const historyDoc = {
    historyId,
    taskId,
    taskTitle: prev.title,
    action: nextStatus === 'completed' ? 'completed' : 'status_changed',
    actorUid: params.actor.uid,
    actorName,
    actorRole: params.actor.role,
    assigneeUids: assignees,
    previousStatus: prev.status,
    nextStatus,
    note: completionNotes || `Status updated to ${nextStatus.replace('_', ' ')}`,
    timestampIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
  };

  const writes: FirestoreCommitWrite[] = [
    buildUpdateWrite('staffTasks', taskId, updates, { exists: true }),
    buildSetWrite('staffTaskHistory', historyId, historyDoc, { exists: false }),
  ];

  // Notify creator & management when staff completes task
  if (nextStatus === 'completed' && prev.status !== 'completed') {
    const managers = await resolveManagementRecipients((params.actor.idToken || ""), { permKey: 'manageTasks' });
    const recipients = [
      ...(prev.createdByUid ? [{ uid: String(prev.createdByUid), role: 'manager' }] : []),
      ...managers,
    ].filter((r) => r.uid !== params.actor.uid);

    queueNotificationWrites(writes, recipients, {
      dedupeKeyPrefix: `task_completed_${taskId}_${nowIso.slice(0, 13)}`,
      sourceType: 'task',
      sourceId: taskId,
      eventType: 'task_completed',
      title: `Task Completed: ${prev.title}`,
      detail: `${actorName} completed this task${completionNotes ? ` — "${completionNotes.slice(0, 120)}"` : ''}`,
      priority: 'normal',
      targetRoute: '/staff/tasks',
      targetSection: 'tasks',
    });
  }

  await fsCommit(writes, (params.actor.idToken || ""));
  return { task: { ...prev, ...updates }, history: historyDoc };
}

export async function scanTaskDeadlineNotificationsServer(params: {
  actor: VerifiedActorContext;
}): Promise<{ generated: number }> {
  const tasks = await fsListCollection<Record<string, any>>('staffTasks', (params.actor.idToken || ""), {
    pageSize: 200,
    maxPages: 2,
  }).catch(() => []);

  const nowMs = Date.now();
  const todayKey = new Date(nowMs).toISOString().slice(0, 10);
  const writes: FirestoreCommitWrite[] = [];

  for (const doc of tasks) {
    const t = doc.data;
    if (!t || t.status === 'completed' || t.status === 'cancelled' || !t.dueDateIso) continue;
    const dueStr = t.dueTime ? `${t.dueDateIso}T${t.dueTime}:00` : `${t.dueDateIso}T23:59:59`;
    const dueMs = new Date(dueStr).getTime();
    if (Number.isNaN(dueMs)) continue;

    const assignees: Array<{ uid: string; role: string }> = Array.isArray(t.assigneeUids)
      ? t.assigneeUids.map((uid: string) => ({ uid: String(uid), role: 'staff' }))
      : [];

    const diffMs = dueMs - nowMs;
    if (diffMs < 0) {
      const recipients = [
        ...assignees,
        ...(t.createdByUid ? [{ uid: String(t.createdByUid), role: 'manager' }] : []),
      ];
      queueNotificationWrites(writes, recipients, {
        dedupeKeyPrefix: `task_overdue_${t.taskId}_${todayKey}`,
        sourceType: 'task',
        sourceId: t.taskId,
        eventType: 'task_overdue',
        title: `Overdue Task: ${t.title}`,
        detail: `Due on ${t.dueDateIso}${t.dueTime ? ` at ${t.dueTime}` : ''}. Immediate attention required.`,
        priority: 'urgent',
        targetRoute: '/staff/tasks',
        targetSection: 'tasks',
      });
    } else if (diffMs <= 24 * 60 * 60 * 1000) {
      queueNotificationWrites(writes, assignees, {
        dedupeKeyPrefix: `task_due_soon_${t.taskId}_${t.dueDateIso}`,
        sourceType: 'task',
        sourceId: t.taskId,
        eventType: 'task_deadline_approaching',
        title: `Task Due Soon: ${t.title}`,
        detail: `Deadline approaching (${t.dueDateIso}${t.dueTime ? ` ${t.dueTime}` : ''}).`,
        priority: 'important',
        targetRoute: '/staff/tasks',
        targetSection: 'tasks',
      });
    }
  }

  if (writes.length > 0) {
    // Firestore commit limit is 500 writes
    await fsCommit(writes.slice(0, 450), (params.actor.idToken || ""));
  }
  return { generated: writes.length };
}

export async function submitOperationalRequestServer(params: {
  actor: VerifiedActorContext;
  requesterName: string;
  subject: string;
  category: string;
  description: string;
  attachments?: StoredAttachmentRef[];
}): Promise<Record<string, unknown>> {
  const subject = cleanText(params.subject, 160);
  const description = cleanText(params.description, 3000);
  const category = cleanText(params.category, 64) || 'General enquiry';
  if (!subject || !description) {
    throw new OperationsHubError(400, 'INVALID_INPUT', 'Request title and description are required.');
  }

  const requesterType: 'member' | 'staff' = params.actor.role === 'member' ? 'member' : 'staff';
  const requesterName = cleanText(params.requesterName, 80) || params.actor.email || 'User';
  const attachments = sanitizeAttachmentRefs(params.attachments);
  const ticketId = makeId(requesterType === 'staff' ? 'req' : 'tkt');
  const historyId = makeId('rhist');
  const nowIso = new Date().toISOString();

  const requestDoc: Record<string, unknown> = {
    ticketId,
    uid: params.actor.uid,
    memberName: requesterName,
    requesterType,
    requesterRole: params.actor.role,
    subject,
    category,
    description,
    status: 'Submitted',
    attachments,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
    updatedAt: SERVER_TIMESTAMP,
  };

  const historyDoc = {
    historyId,
    requestId: ticketId,
    requesterUid: params.actor.uid,
    requesterType,
    action: 'submitted',
    actorUid: params.actor.uid,
    actorName: requesterName,
    actorRole: params.actor.role,
    nextStatus: 'Submitted',
    note: `${category} submitted by ${requesterName}`,
    timestampIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
  };

  const writes: FirestoreCommitWrite[] = [
    buildSetWrite('supportTickets', ticketId, requestDoc, { exists: false }),
    buildSetWrite('supportRequestHistory', historyId, historyDoc, { exists: false }),
  ];

  // Notify managers / owner; include receptionists ONLY for member-originated support requests
  const managers = await resolveManagementRecipients((params.actor.idToken || ""), {
    includeReceptionist: requesterType === 'member',
    permKey: 'manageSupportRequests',
  });
  const recipients = managers.filter((m) => m.uid !== params.actor.uid);

  queueNotificationWrites(writes, recipients, {
    dedupeKeyPrefix: `req_sub_${ticketId}`,
    sourceType: 'request',
    sourceId: ticketId,
    eventType: 'request_submitted',
    title: `New ${requesterType === 'staff' ? 'Staff' : 'Member'} Request: ${subject}`,
    detail: `${requesterName} (${category}) — ${description.slice(0, 140)}`,
    priority: category === 'Leave Request' || category === 'Equipment / Maintenance' ? 'important' : 'normal',
    targetRoute: '/staff/support-requests',
    targetSection: 'support-requests',
  });

  await fsCommit(writes, (params.actor.idToken || ""));
  return { ticket: requestDoc, history: historyDoc };
}

export async function updateOperationalRequestServer(params: {
  actor: VerifiedActorContext;
  actorName: string;
  ticketId: string;
  status?: string;
  staffResponse?: string;
  internalNotes?: string;
  decisionReason?: string;
  assignedToUid?: string;
  assignedToName?: string;
  additionalNote?: string;
  attachments?: StoredAttachmentRef[];
}): Promise<Record<string, unknown>> {
  const ticketId = cleanText(params.ticketId, 128);
  const existing = await fsGetDoc<Record<string, any>>('supportTickets', ticketId, (params.actor.idToken || ""));
  if (!existing) {
    throw new OperationsHubError(404, 'REQUEST_NOT_FOUND', 'Request not found.');
  }

  const prev = existing.data;
  const requesterType: 'member' | 'staff' = prev.requesterType === 'staff' ? 'staff' : 'member';
  const isOwnerOrPermittedManager =
    params.actor.role === 'owner' || hasActorStaffPermission(params.actor, 'manageSupportRequests');
  const isAssignee = Boolean(prev.assignedToUid && prev.assignedToUid === params.actor.uid);
  const isMemberTicketReceptionist =
    params.actor.role === 'receptionist' && requesterType === 'member';
  const canManageRequest = isOwnerOrPermittedManager || isAssignee || isMemberTicketReceptionist;
  const isRequester = prev.uid === params.actor.uid;

  if (!canManageRequest && !isRequester) {
    throw new OperationsHubError(403, 'UNAUTHORIZED', 'You do not have access to update this request.');
  }

  const nowIso = new Date().toISOString();
  const actorName = cleanText(params.actorName, 80) || params.actor.role;
  const writes: FirestoreCommitWrite[] = [];

  // Requester follow-up / clarification path (when not acting as manager)
  if (!canManageRequest && isRequester) {
    if (['Resolved', 'Closed', 'Rejected'].includes(String(prev.status))) {
      throw new OperationsHubError(400, 'REQUEST_CLOSED', 'Closed or resolved requests cannot accept follow-up additions.');
    }
    const additionalNote = cleanText(params.additionalNote, 1500);
    const attachments = Array.isArray(params.attachments)
      ? sanitizeAttachmentRefs(params.attachments)
      : prev.attachments || [];
    if (!additionalNote && attachments.length === (prev.attachments || []).length) {
      throw new OperationsHubError(400, 'EMPTY_UPDATE', 'Please add clarification notes or attachments.');
    }

    const updates: Record<string, unknown> = {
      ...(additionalNote
        ? {
            additionalNote: prev.additionalNote
              ? `${String(prev.additionalNote)}\n[${nowIso.slice(0, 10)}] ${additionalNote}`.slice(0, 1500)
              : additionalNote,
          }
        : {}),
      attachments,
      updatedAtIso: nowIso,
      updatedAt: SERVER_TIMESTAMP,
    };
    const historyId = makeId('rhist');
    const historyDoc = {
      historyId,
      requestId: ticketId,
      requesterUid: prev.uid,
      requesterType,
      ...(prev.assignedToUid ? { assignedToUid: prev.assignedToUid } : {}),
      action: 'clarification_added',
      actorUid: params.actor.uid,
      actorName,
      actorRole: params.actor.role,
      previousStatus: prev.status,
      nextStatus: prev.status,
      note: additionalNote || 'Requester attached supporting file(s).',
      timestampIso: nowIso,
      createdAt: SERVER_TIMESTAMP,
    };
    writes.push(buildUpdateWrite('supportTickets', ticketId, updates, { exists: true }));
    writes.push(buildSetWrite('supportRequestHistory', historyId, historyDoc, { exists: false }));
    await fsCommit(writes, (params.actor.idToken || ""));
    return { ticket: { ...prev, ...updates }, history: historyDoc };
  }

  // Management / Assignee update path
  const nextStatus = cleanText(params.status, 40) || prev.status;
  const nextReason =
    typeof params.decisionReason === 'string'
      ? cleanText(params.decisionReason, 1000)
      : prev.decisionReason || '';
  if ((nextStatus === 'Rejected' || nextStatus === 'Approved') && nextStatus !== prev.status && nextStatus === 'Rejected' && !nextReason) {
    throw new OperationsHubError(400, 'REASON_REQUIRED', 'Please provide a clear reason when rejecting a request.');
  }

  const updates: Record<string, unknown> = {
    status: nextStatus,
    updatedAtIso: nowIso,
    updatedAt: SERVER_TIMESTAMP,
  };
  if (typeof params.staffResponse === 'string') {
    updates.staffResponse = cleanText(params.staffResponse, 2000);
  }
  if (isOwnerOrPermittedManager && typeof params.internalNotes === 'string') {
    updates.internalNotes = cleanText(params.internalNotes, 2000);
  }
  if (nextReason) {
    updates.decisionReason = nextReason;
  }
  if (typeof params.assignedToUid === 'string') {
    updates.assignedToUid = cleanText(params.assignedToUid, 128);
    updates.assignedToName = cleanText(params.assignedToName, 80);
  }
  if (['Resolved', 'Closed', 'Rejected'].includes(nextStatus) && !prev.closedAtIso) {
    updates.closedAtIso = nowIso;
  }

  const action =
    nextStatus === 'Approved' && prev.status !== 'Approved'
      ? 'approved'
      : nextStatus === 'Rejected' && prev.status !== 'Rejected'
      ? 'rejected'
      : nextStatus === 'Resolved' && prev.status !== 'Resolved'
      ? 'resolved'
      : nextStatus === 'Closed' && prev.status !== 'Closed'
      ? 'closed'
      : typeof params.assignedToUid === 'string' && params.assignedToUid !== (prev.assignedToUid || '')
      ? 'assigned'
      : nextStatus !== prev.status
      ? 'status_updated'
      : typeof params.staffResponse === 'string' && params.staffResponse !== (prev.staffResponse || '')
      ? 'response_added'
      : 'internal_note_added';

  const historyId = makeId('rhist');
  const noteParts: string[] = [];
  if (action === 'assigned' && updates.assignedToName) {
    noteParts.push(`Assigned to ${String(updates.assignedToName)}`);
  }
  if (nextStatus !== prev.status) {
    noteParts.push(`Status changed from ${prev.status} to ${nextStatus}`);
  }
  if (nextReason && (action === 'approved' || action === 'rejected')) {
    noteParts.push(`Reason: ${nextReason}`);
  }
  if (typeof params.staffResponse === 'string' && params.staffResponse.trim() && params.staffResponse !== prev.staffResponse) {
    noteParts.push(`Response: ${cleanText(params.staffResponse, 280)}`);
  }

  const historyDoc = {
    historyId,
    requestId: ticketId,
    requesterUid: prev.uid,
    requesterType,
    ...(updates.assignedToUid || prev.assignedToUid
      ? { assignedToUid: String(updates.assignedToUid || prev.assignedToUid) }
      : {}),
    action,
    actorUid: params.actor.uid,
    actorName,
    actorRole: params.actor.role,
    previousStatus: prev.status,
    nextStatus,
    note: noteParts.join(' · ') || 'Updated request details.',
    timestampIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
  };

  writes.push(buildUpdateWrite('supportTickets', ticketId, updates, { exists: true }));
  writes.push(buildSetWrite('supportRequestHistory', historyId, historyDoc, { exists: false }));

  // Scoped notifications: assignee (if newly assigned) and requester (if status/response updated; NEVER leak internalNotes!)
  if (
    typeof params.assignedToUid === 'string' &&
    params.assignedToUid &&
    params.assignedToUid !== (prev.assignedToUid || '') &&
    params.assignedToUid !== params.actor.uid
  ) {
    queueNotificationWrites(writes, [{ uid: params.assignedToUid, role: 'staff' }], {
      dedupeKeyPrefix: `req_assign_${ticketId}_${nowIso.slice(0, 16)}`,
      sourceType: 'request',
      sourceId: ticketId,
      eventType: 'request_assigned',
      title: `Request Assigned: ${prev.subject}`,
      detail: `From ${prev.memberName} (${prev.category}) · Assigned by ${actorName}`,
      priority: 'important',
      targetRoute: '/staff/support-requests',
      targetSection: 'support-requests',
    });
  }

  if (prev.uid !== params.actor.uid && action !== 'internal_note_added') {
    const eventType =
      action === 'approved'
        ? 'request_approved'
        : action === 'rejected'
        ? 'request_rejected'
        : 'request_status_updated';
    const targetRoute = requesterType === 'staff' ? '/staff/support-requests' : '/member/support';
    queueNotificationWrites(
      writes,
      [{ uid: prev.uid, role: prev.requesterRole || requesterType }],
      {
        dedupeKeyPrefix: `req_upd_${ticketId}_${nextStatus}_${nowIso.slice(0, 16)}`,
        sourceType: 'request',
        sourceId: ticketId,
        eventType,
        title:
          action === 'approved'
            ? `Request Approved: ${prev.subject}`
            : action === 'rejected'
            ? `Request Rejected: ${prev.subject}`
            : `Request Update (${nextStatus}): ${prev.subject}`,
        detail: nextReason || cleanText(params.staffResponse, 200) || `Updated by ${actorName}`,
        priority: action === 'rejected' || action === 'approved' ? 'important' : 'normal',
        targetRoute,
        targetSection: 'support-requests',
      }
    );
  }

  await fsCommit(writes, (params.actor.idToken || ""));
  return { ticket: { ...prev, ...updates }, history: historyDoc };
}

export async function markOperationalNotificationsReadServer(params: {
  actor: VerifiedActorContext;
  notificationIds: string[];
}): Promise<{ updated: number }> {
  const nowIso = new Date().toISOString();
  const ids = Array.from(
    new Set(params.notificationIds.map((id) => cleanText(id, 128)).filter((id) => isValidFirestoreDocId(id)))
  ).slice(0, 100);
  if (ids.length === 0) return { updated: 0 };

  const writes: FirestoreCommitWrite[] = [];
  for (const id of ids) {
    const doc = await fsGetDoc<{ recipientUid?: string }>('operationalNotifications', id, (params.actor.idToken || "")).catch(
      () => null
    );
    if (!doc || doc.data.recipientUid !== params.actor.uid) continue;
    writes.push(
      buildUpdateWrite(
        'operationalNotifications',
        id,
        {
          read: true,
          readAtIso: nowIso,
          updatedAt: SERVER_TIMESTAMP,
        },
        { exists: true }
      )
    );
  }
  if (writes.length > 0) {
    await fsCommit(writes, (params.actor.idToken || ""));
  }
  return { updated: writes.length };
}
