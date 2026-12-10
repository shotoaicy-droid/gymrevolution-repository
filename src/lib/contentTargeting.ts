/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GymContentRecord,
  ManagedMembershipPlan,
  MembershipRecord,
  OtherResourceType,
  ScheduleSession,
  StaffRoleRecord,
} from '../types/platform';

export interface GroupOptionItem {
  token: string;
  label: string;
  groupKind: 'Membership Status' | 'Membership Tier' | 'Class & Studio Batch' | 'Trainer Roster';
}

export const OTHER_RESOURCE_TYPE_LABELS: Record<OtherResourceType, string> = {
  pdf: 'PDF Document',
  diet_sheet: 'Diet & Nutrition Sheet',
  workout_plan: 'Workout Plan Sheet',
  checklist: 'Training Checklist',
  document: 'Club Document',
  image: 'Infographic / Chart',
  external_link: 'External Resource Link',
};

export function slugifyGroupToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function buildAvailableGroupOptions(params: {
  managedPlans?: ManagedMembershipPlan[];
  scheduleSessions?: ScheduleSession[];
  staffRoles?: StaffRoleRecord[];
}): GroupOptionItem[] {
  const options: GroupOptionItem[] = [
    {
      token: 'status:active_members',
      label: 'All Active Members',
      groupKind: 'Membership Status',
    },
  ];

  const seenTokens = new Set<string>(['status:active_members']);

  for (const plan of params.managedPlans || []) {
    if (!plan.planId) continue;
    const token = `plan:${plan.planId}`;
    if (!seenTokens.has(token)) {
      seenTokens.add(token);
      options.push({
        token,
        label: `${plan.tierName} (${plan.durationLabel})`,
        groupKind: 'Membership Tier',
      });
    }
  }

  for (const session of params.scheduleSessions || []) {
    if (!session.className) continue;
    const slug = slugifyGroupToken(session.className);
    if (!slug) continue;
    const token = `batch:${slug}`;
    if (!seenTokens.has(token)) {
      seenTokens.add(token);
      options.push({
        token,
        label: `${session.className} (${session.category})`,
        groupKind: 'Class & Studio Batch',
      });
    }
  }

  // Ensure standard real GYM REVOLUTION studio batches are always selectable
  const baselineBatches = [
    'Yoga & Power Yoga',
    'Zumba & Dance Fitness',
    'Aerobics & Floor Activities',
    'Women-Only Hours',
  ];
  for (const batchName of baselineBatches) {
    const token = `batch:${slugifyGroupToken(batchName)}`;
    if (!seenTokens.has(token)) {
      seenTokens.add(token);
      options.push({
        token,
        label: batchName,
        groupKind: 'Class & Studio Batch',
      });
    }
  }

  for (const staff of params.staffRoles || []) {
    if (staff.active && staff.role === 'trainer') {
      const token = `trainer:${staff.uid}`;
      if (!seenTokens.has(token)) {
        seenTokens.add(token);
        options.push({
          token,
          label: `Trainer: ${staff.displayName}`,
          groupKind: 'Trainer Roster',
        });
      }
    }
  }

  return options;
}

export function getMemberGroupTokens(params: {
  membership?: MembershipRecord | null;
  enrolledGroupIds?: string[];
}): string[] {
  const tokens = new Set<string>();
  const { membership, enrolledGroupIds } = params;
  if (membership) {
    if (membership.status === 'active') {
      tokens.add('status:active_members');
    }
    if (membership.planId) {
      tokens.add(`plan:${membership.planId}`);
    }
    if (membership.assignedTrainerId) {
      tokens.add(`trainer:${membership.assignedTrainerId}`);
    }
  }
  for (const g of enrolledGroupIds || []) {
    if (g && typeof g === 'string') {
      tokens.add(g);
    }
  }
  return Array.from(tokens);
}

export function canMemberViewContent(
  item: GymContentRecord,
  uid: string | undefined,
  memberGroupTokens: string[],
  isStaff: boolean
): boolean {
  if (isStaff) return true;
  if (item.status !== 'published') return false;
  if (item.visibility === 'staff_only') return false;
  if (item.visibility === 'all') return true;
  if (!uid) return false;

  if (item.visibility === 'specific') {
    return Array.isArray(item.assignedMemberIds) && item.assignedMemberIds.includes(uid);
  }

  if (item.visibility === 'group') {
    if (!Array.isArray(item.assignedGroupIds) || item.assignedGroupIds.length === 0) {
      return false;
    }
    return item.assignedGroupIds.some((g) => memberGroupTokens.includes(g));
  }

  return false;
}

export function isAnnouncementExpired(item: GymContentRecord, nowMs = Date.now()): boolean {
  if (item.type !== 'announcement' || !item.expiresAtIso) return false;
  const parsed = Date.parse(item.expiresAtIso);
  if (Number.isNaN(parsed)) return false;
  // If date-only YYYY-MM-DD, expire at end of that day UTC/local
  if (/^\d{4}-\d{2}-\d{2}$/.test(item.expiresAtIso.trim())) {
    const endOfDay = Date.parse(`${item.expiresAtIso.trim()}T23:59:59`);
    return !Number.isNaN(endOfDay) && endOfDay < nowMs;
  }
  return parsed < nowMs;
}

export function sortAnnouncementsLatestPinned(items: GymContentRecord[]): GymContentRecord[] {
  const priorityScore = (p?: GymContentRecord['priority']) =>
    p === 'urgent' ? 3 : p === 'important' ? 2 : 1;

  return [...items].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    const pDiff = priorityScore(b.priority) - priorityScore(a.priority);
    if (pDiff !== 0) return pDiff;
    return (b.publishedAtIso || '').localeCompare(a.publishedAtIso || '');
  });
}

export function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return dt.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}
