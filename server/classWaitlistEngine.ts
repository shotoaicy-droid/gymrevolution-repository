/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import { SAMPLE_SCHEDULE_SESSIONS, parseScheduleCapacity } from '../src/data/scheduleData.ts';
import type {
  ClassLiveSummary,
  ClassNotificationRecord,
  ClassPromotionHistoryRecord,
  ClassWaitlistEntry,
  ScheduleSession,
} from '../src/types/platform.ts';
import {
  SERVER_TIMESTAMP,
  assertValidDocId,
  buildDeleteWrite,
  buildSetWrite,
  buildUpdateWrite,
  fsCommit,
  fsErrorToHttp,
  fsGetDoc,
  fsListCollection,
  fsRunQuery,
  type FirestoreCommitWrite,
  type FirestoreDocResult,
} from './firestoreRest.ts';

export interface EngineClassConfig {
  classId: string;
  className: string;
  day: ScheduleSession['day'];
  slotLabel: string;
  category: ScheduleSession['category'];
  trainerLabel: string;
  durationLabel: string;
  sampleCapacityLabel: string;
  maxCapacity: number;
  promotionWindowSeconds: number;
  status: 'active' | 'cancelled';
  description: string;
  isSample: boolean;
  publicVisible: boolean;
}

export interface EngineBookingRecord {
  bookingId: string;
  classId: string;
  uid: string;
  memberName: string;
  classTitle: string;
  dayLabel: string;
  slotLabel: string;
  status: 'booked' | 'cancelled';
  membershipActive: boolean;
  createdAtMs: number;
  createdAtIso: string;
  updatedAtIso: string;
}

interface FirestoreClassBookingDoc {
  bookingId: string;
  classId?: string;
  uid: string;
  memberName: string;
  classTitle: string;
  dayLabel: string;
  slotLabel: string;
  status: 'booked' | 'cancelled' | 'waitlisted' | 'promoted' | 'expired';
  waitlistPosition?: number;
  offerExpiresAtIso?: string;
  promotedAtIso?: string;
  joinedAtIso?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface FirestoreClassScheduleDoc {
  id: string;
  day: ScheduleSession['day'];
  slotLabel: string;
  className: string;
  category: ScheduleSession['category'];
  trainerLabel: string;
  durationLabel: string;
  sampleCapacityLabel: string;
  maxCapacity?: number;
  promotionWindowSeconds?: number;
  status?: 'active' | 'cancelled';
  description?: string;
  isSample?: boolean;
  publicVisible?: boolean;
  branchId?: string;
  updatedBy?: string;
  updatedAt?: string;
}

interface FirestoreClassAvailabilityDoc {
  classId: string;
  confirmedCount: number;
  waitlistCount: number;
  updatedAt?: string;
}

const DEFAULT_PROMOTION_WINDOW_SECONDS = 900;

function clipStr(value: string | undefined, maxLen: number, fallback = ''): string {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  const finalVal = cleaned || fallback;
  return finalVal.length > maxLen ? finalVal.slice(0, maxLen) : finalVal;
}

function shortHash(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

function parseIsoMs(iso?: string, fallbackMs = 0): number {
  if (!iso) return fallbackMs;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : fallbackMs;
}

function defaultSessionsMap(): Map<string, EngineClassConfig> {
  const map = new Map<string, EngineClassConfig>();
  for (const s of SAMPLE_SCHEDULE_SESSIONS) {
    map.set(s.id, {
      classId: s.id,
      className: s.className,
      day: s.day,
      slotLabel: s.slotLabel,
      category: s.category,
      trainerLabel: s.trainerLabel,
      durationLabel: s.durationLabel,
      sampleCapacityLabel: s.sampleCapacityLabel,
      maxCapacity: parseScheduleCapacity(s.sampleCapacityLabel, s.maxCapacity),
      promotionWindowSeconds:
        typeof s.promotionWindowSeconds === 'number' && s.promotionWindowSeconds > 0
          ? s.promotionWindowSeconds
          : DEFAULT_PROMOTION_WINDOW_SECONDS,
      status: s.status === 'cancelled' ? 'cancelled' : 'active',
      description: s.description || '',
      isSample: Boolean(s.isSample),
      publicVisible: s.publicVisible !== false,
    });
  }
  return map;
}

function mapScheduleDocToConfig(
  doc: FirestoreDocResult<FirestoreClassScheduleDoc>,
  defaultWindowSec: number
): EngineClassConfig {
  const d = doc.data;
  const maxCap = parseScheduleCapacity(d.sampleCapacityLabel, d.maxCapacity);
  return {
    classId: d.id || doc.id,
    className: String(d.className || 'Studio Class'),
    day: d.day || 'Monday',
    slotLabel: String(d.slotLabel || ''),
    category: d.category || 'Conditioning',
    trainerLabel: String(d.trainerLabel || 'Certified Coach'),
    durationLabel: String(d.durationLabel || '60 min'),
    sampleCapacityLabel: String(d.sampleCapacityLabel || `${maxCap} spots`),
    maxCapacity: maxCap,
    promotionWindowSeconds:
      typeof d.promotionWindowSeconds === 'number' && d.promotionWindowSeconds >= 1
        ? d.promotionWindowSeconds
        : defaultWindowSec,
    status: d.status === 'cancelled' ? 'cancelled' : 'active',
    description: String(d.description || ''),
    isSample: Boolean(d.isSample),
    publicVisible: d.publicVisible !== false,
  };
}

class ClassWaitlistEngine {
  // Transient per-process in-flight promise serialization; persistent concurrency uses Firestore updateTime preconditions.
  private classLocks = new Map<string, Promise<void>>();

  private async withClassLock<T>(classId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.classLocks.get(classId) || Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    this.classLocks.set(classId, chained);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.classLocks.get(classId) === chained) {
        this.classLocks.delete(classId);
      }
    }
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  }

  private resolveDocClassId(
    b: FirestoreDocResult<FirestoreClassBookingDoc>,
    classesMap: Map<string, EngineClassConfig>
  ): string {
    if (b.data.classId && classesMap.has(b.data.classId)) {
      return b.data.classId;
    }
    if (b.data.classId && b.data.classId.trim()) {
      return b.data.classId.trim();
    }
    for (const cls of classesMap.values()) {
      if (
        cls.className === b.data.classTitle &&
        (!b.data.dayLabel || cls.day === b.data.dayLabel)
      ) {
        return cls.classId;
      }
    }
    return '';
  }

  private toEngineBookingRecord(
    doc: FirestoreDocResult<FirestoreClassBookingDoc>,
    resolvedClassId: string
  ): EngineBookingRecord {
    const d = doc.data;
    const createdAtIso =
      (typeof d.createdAt === 'string' && d.createdAt) || doc.createTime || new Date().toISOString();
    const updatedAtIso =
      (typeof d.updatedAt === 'string' && d.updatedAt) || doc.updateTime || createdAtIso;
    return {
      bookingId: d.bookingId || doc.id,
      classId: resolvedClassId,
      uid: d.uid,
      memberName: d.memberName || 'Member',
      classTitle: d.classTitle || 'Group Class',
      dayLabel: d.dayLabel || 'Monday',
      slotLabel: d.slotLabel || '',
      status: d.status === 'booked' ? 'booked' : 'cancelled',
      membershipActive: true,
      createdAtMs: parseIsoMs(createdAtIso, Date.now()),
      createdAtIso,
      updatedAtIso,
    };
  }

  private toWaitlistEntry(
    doc: FirestoreDocResult<FirestoreClassBookingDoc>,
    resolvedClassId: string
  ): ClassWaitlistEntry {
    const d = doc.data;
    const joinedAtIso =
      d.joinedAtIso ||
      (typeof d.createdAt === 'string' && d.createdAt) ||
      doc.createTime ||
      new Date().toISOString();
    const updatedAtIso =
      (typeof d.updatedAt === 'string' && d.updatedAt) || doc.updateTime || joinedAtIso;
    const joinedAtMs = parseIsoMs(joinedAtIso, Date.now());
    const promotedAtMs = d.promotedAtIso ? parseIsoMs(d.promotedAtIso) : undefined;
    const offerExpiresAtMs = d.offerExpiresAtIso ? parseIsoMs(d.offerExpiresAtIso) : undefined;

    return {
      entryId: d.bookingId || doc.id,
      classId: resolvedClassId,
      classTitle: d.classTitle || 'Group Class',
      dayLabel: d.dayLabel || 'Monday',
      slotLabel: d.slotLabel || '',
      uid: d.uid,
      memberName: d.memberName || 'Member',
      membershipActive: true,
      status: d.status === 'booked' ? 'accepted' : d.status,
      waitlistPosition:
        typeof d.waitlistPosition === 'number' && d.waitlistPosition >= 1 ? d.waitlistPosition : null,
      joinedAtMs,
      joinedAtIso,
      promotedAtMs,
      promotedAtIso: d.promotedAtIso,
      offerExpiresAtMs,
      offerExpiresAtIso: d.offerExpiresAtIso,
      updatedAtIso,
    };
  }

  private sortWaitlistDocsFifo(
    docs: FirestoreDocResult<FirestoreClassBookingDoc>[]
  ): FirestoreDocResult<FirestoreClassBookingDoc>[] {
    return [...docs].sort((a, b) => {
      const posA =
        typeof a.data.waitlistPosition === 'number' && a.data.waitlistPosition >= 1
          ? a.data.waitlistPosition
          : Number.MAX_SAFE_INTEGER;
      const posB =
        typeof b.data.waitlistPosition === 'number' && b.data.waitlistPosition >= 1
          ? b.data.waitlistPosition
          : Number.MAX_SAFE_INTEGER;
      if (posA !== posB) return posA - posB;
      const joinA = parseIsoMs(a.data.joinedAtIso || a.createTime, 0);
      const joinB = parseIsoMs(b.data.joinedAtIso || b.createTime, 0);
      if (joinA !== joinB) return joinA - joinB;
      return a.id.localeCompare(b.id);
    });
  }

  private async loadGlobalPromotionWindow(idToken?: string): Promise<number> {
    try {
      const cfg = await fsGetDoc<{ globalPromotionWindowSeconds?: number }>(
        'gymSettings',
        'classConfig',
        idToken
      );
      const val = cfg?.data?.globalPromotionWindowSeconds;
      if (typeof val === 'number' && Number.isFinite(val) && val >= 1) {
        return val;
      }
    } catch {
      // Fall back cleanly if classConfig hasn't been created or caller has no read access
    }
    return DEFAULT_PROMOTION_WINDOW_SECONDS;
  }

  private async loadClassesMap(
    idToken?: string,
    defaultWindowSec = DEFAULT_PROMOTION_WINDOW_SECONDS
  ): Promise<{
    classesMap: Map<string, EngineClassConfig>;
    scheduleDocsExistInFirestore: boolean;
  }> {
    try {
      const docs = await fsListCollection<FirestoreClassScheduleDoc>('classSchedule', idToken);
      if (docs.length > 0) {
        const classesMap = new Map<string, EngineClassConfig>();
        for (const doc of docs) {
          const cfg = mapScheduleDocToConfig(doc, defaultWindowSec);
          classesMap.set(cfg.classId, cfg);
        }
        return { classesMap, scheduleDocsExistInFirestore: true };
      }
    } catch {
      // Fall back to sample schedule if unseeded
    }
    return { classesMap: defaultSessionsMap(), scheduleDocsExistInFirestore: false };
  }

  private async loadAvailabilityMap(
    idToken?: string
  ): Promise<Map<string, FirestoreDocResult<FirestoreClassAvailabilityDoc>>> {
    const map = new Map<string, FirestoreDocResult<FirestoreClassAvailabilityDoc>>();
    try {
      const docs = await fsListCollection<FirestoreClassAvailabilityDoc>('classAvailability', idToken);
      for (const d of docs) {
        map.set(d.data.classId || d.id, d);
      }
    } catch {
      // Collection may be empty initially
    }
    return map;
  }

  private async loadUserBookings(
    uid: string,
    idToken: string
  ): Promise<FirestoreDocResult<FirestoreClassBookingDoc>[]> {
    return fsRunQuery<FirestoreClassBookingDoc>(
      {
        from: [{ collectionId: 'classBookings' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'uid' },
            op: 'EQUAL',
            value: { stringValue: uid },
          },
        },
      },
      idToken
    );
  }

  private async loadAllBookingsStaff(
    idToken: string
  ): Promise<FirestoreDocResult<FirestoreClassBookingDoc>[]> {
    return fsListCollection<FirestoreClassBookingDoc>('classBookings', idToken, {
      pageSize: 500,
      maxPages: 10,
    });
  }

  private hasConflictingSlotInUserDocs(
    userDocs: FirestoreDocResult<FirestoreClassBookingDoc>[],
    classId: string,
    dayLabel: string,
    slotLabel: string,
    classesMap: Map<string, EngineClassConfig>
  ): { classTitle: string } | undefined {
    const normDay = dayLabel.trim().toLowerCase();
    const normSlot = slotLabel.trim().toLowerCase();
    for (const doc of userDocs) {
      const resolvedId = this.resolveDocClassId(doc, classesMap);
      if (
        resolvedId !== classId &&
        doc.data.status === 'booked' &&
        (doc.data.dayLabel || '').trim().toLowerCase() === normDay &&
        (doc.data.slotLabel || '').trim().toLowerCase() === normSlot
      ) {
        return { classTitle: doc.data.classTitle || 'Another Class' };
      }
    }
    return undefined;
  }

  private buildSummaryForClass(params: {
    cls: EngineClassConfig;
    availabilityDoc?: FirestoreDocResult<FirestoreClassAvailabilityDoc> | null;
    staffClassBookings?: FirestoreDocResult<FirestoreClassBookingDoc>[];
  }): ClassLiveSummary {
    const { cls, availabilityDoc, staffClassBookings } = params;

    if (staffClassBookings) {
      const confirmedDocs = staffClassBookings
        .filter((d) => d.data.status === 'booked')
        .sort(
          (a, b) =>
            parseIsoMs(a.data.createdAt || a.createTime, 0) -
            parseIsoMs(b.data.createdAt || b.createTime, 0)
        );
      const waitlistedDocs = this.sortWaitlistDocsFifo(
        staffClassBookings.filter((d) => d.data.status === 'waitlisted')
      );
      const confirmedCount = confirmedDocs.length;
      const waitlistCount = waitlistedDocs.length;
      const availableSeats =
        cls.status === 'cancelled' ? 0 : Math.max(0, cls.maxCapacity - confirmedCount);

      return {
        classId: cls.classId,
        className: cls.className,
        day: cls.day,
        slotLabel: cls.slotLabel,
        maxCapacity: cls.maxCapacity,
        confirmedCount,
        reservedPromotionCount: 0,
        occupiedCount: confirmedCount,
        availableSeats,
        waitlistCount,
        isFull: cls.status === 'active' && availableSeats === 0,
        status: cls.status,
        promotionWindowSeconds: cls.promotionWindowSeconds,
        activePromotion: null,
        waitlistQueue: waitlistedDocs.map((d, idx) => ({
          ...this.toWaitlistEntry(d, cls.classId),
          waitlistPosition: d.data.waitlistPosition || idx + 1,
        })),
        confirmedBookings: confirmedDocs.map((d) => ({
          bookingId: d.data.bookingId || d.id,
          uid: d.data.uid,
          memberName: d.data.memberName || 'Member',
          bookedAtIso:
            (typeof d.data.createdAt === 'string' && d.data.createdAt) ||
            d.createTime ||
            new Date().toISOString(),
        })),
      };
    }

    const confirmedCount = Math.max(0, Math.floor(availabilityDoc?.data?.confirmedCount || 0));
    const waitlistCount = Math.max(0, Math.floor(availabilityDoc?.data?.waitlistCount || 0));
    const availableSeats =
      cls.status === 'cancelled' ? 0 : Math.max(0, cls.maxCapacity - confirmedCount);

    return {
      classId: cls.classId,
      className: cls.className,
      day: cls.day,
      slotLabel: cls.slotLabel,
      maxCapacity: cls.maxCapacity,
      confirmedCount,
      reservedPromotionCount: 0,
      occupiedCount: confirmedCount,
      availableSeats,
      waitlistCount,
      isFull: cls.status === 'active' && availableSeats === 0,
      status: cls.status,
      promotionWindowSeconds: cls.promotionWindowSeconds,
      activePromotion: null,
      waitlistQueue: [],
      confirmedBookings: [],
    };
  }

  /**
   * For staff mutations (staff booking cancel, capacity increase, class reopen):
   * Atomically promotes earliest waitlisted member(s) directly to `status: 'booked'`,
   * clears `waitlistPosition`, renumbers remaining waiting entries (`1..N`),
   * and writes authoritative `classAvailability/{classId}`.
   */
  private buildStaffReconcileAndFifoWrites(params: {
    cls: EngineClassConfig;
    allBookings: FirestoreDocResult<FirestoreClassBookingDoc>[];
    classesMap: Map<string, EngineClassConfig>;
    availabilityDoc?: FirestoreDocResult<FirestoreClassAvailabilityDoc> | null;
    excludeBookingIds?: Set<string>;
    nowIso: string;
  }): {
    writes: FirestoreCommitWrite[];
    promotedEntries: ClassWaitlistEntry[];
    finalConfirmedCount: number;
    finalWaitlistCount: number;
  } {
    const { cls, allBookings, classesMap, availabilityDoc, excludeBookingIds, nowIso } = params;
    const writes: FirestoreCommitWrite[] = [];
    const promotedEntries: ClassWaitlistEntry[] = [];

    const classDocs = allBookings.filter(
      (d) =>
        this.resolveDocClassId(d, classesMap) === cls.classId &&
        !(excludeBookingIds && excludeBookingIds.has(d.id))
    );

    const confirmedDocs = classDocs.filter((d) => d.data.status === 'booked');
    const waitlistedDocs = this.sortWaitlistDocsFifo(
      classDocs.filter((d) => d.data.status === 'waitlisted')
    );

    let confirmedCount = confirmedDocs.length;
    const promotedUidsThisPass = new Set(confirmedDocs.map((d) => d.data.uid));
    const remainingWaiting: FirestoreDocResult<FirestoreClassBookingDoc>[] = [];

    const openSeats = cls.status === 'active' ? Math.max(0, cls.maxCapacity - confirmedCount) : 0;
    let remainingOpen = openSeats;

    for (const candidate of waitlistedDocs) {
      if (remainingOpen <= 0 || cls.status === 'cancelled') {
        remainingWaiting.push(candidate);
        continue;
      }

      const memberOtherDocs = allBookings.filter(
        (d) => d.data.uid === candidate.data.uid && !(excludeBookingIds && excludeBookingIds.has(d.id))
      );
      const slotConflict = this.hasConflictingSlotInUserDocs(
        memberOtherDocs,
        cls.classId,
        cls.day,
        cls.slotLabel,
        classesMap
      );
      const alreadyConfirmed = promotedUidsThisPass.has(candidate.data.uid);

      if (alreadyConfirmed || slotConflict) {
        writes.push(
          buildUpdateWrite(
            'classBookings',
            candidate.id,
            {
              status: 'cancelled',
              updatedAt: SERVER_TIMESTAMP,
            },
            candidate.updateTime ? { updateTime: candidate.updateTime } : { exists: true },
            ['waitlistPosition']
          )
        );
        continue;
      }

      // Direct FIFO promotion to confirmed booking
      writes.push(
        buildUpdateWrite(
          'classBookings',
          candidate.id,
          {
            status: 'booked',
            promotedAtIso: nowIso,
            updatedAt: SERVER_TIMESTAMP,
          },
          candidate.updateTime ? { updateTime: candidate.updateTime } : { exists: true },
          ['waitlistPosition']
        )
      );
      promotedUidsThisPass.add(candidate.data.uid);
      confirmedCount += 1;
      remainingOpen -= 1;

      promotedEntries.push({
        ...this.toWaitlistEntry(candidate, cls.classId),
        status: 'accepted',
        waitlistPosition: null,
        promotedAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }

    // Renumber remaining waitlisted docs to 1..N
    remainingWaiting.forEach((doc, idx) => {
      const nextPos = idx + 1;
      if (doc.data.waitlistPosition !== nextPos) {
        writes.push(
          buildUpdateWrite(
            'classBookings',
            doc.id,
            {
              status: 'waitlisted',
              waitlistPosition: nextPos,
              updatedAt: SERVER_TIMESTAMP,
            },
            doc.updateTime ? { updateTime: doc.updateTime } : { exists: true }
          )
        );
      }
    });

    const finalWaitlistCount = remainingWaiting.length;
    const availabilityChanged =
      !availabilityDoc ||
      availabilityDoc.data.confirmedCount !== confirmedCount ||
      availabilityDoc.data.waitlistCount !== finalWaitlistCount;

    if (availabilityChanged) {
      writes.push(
        buildSetWrite(
          'classAvailability',
          cls.classId,
          {
            classId: cls.classId,
            confirmedCount,
            waitlistCount: finalWaitlistCount,
            updatedAt: SERVER_TIMESTAMP,
          },
          availabilityDoc?.updateTime ? { updateTime: availabilityDoc.updateTime } : undefined
        )
      );
    }

    return {
      writes,
      promotedEntries,
      finalConfirmedCount: confirmedCount,
      finalWaitlistCount,
    };
  }

  public async getState(
    input?: string | { uid?: string; idToken?: string; isStaff?: boolean }
  ): Promise<{
    serverNowMs: number;
    serverNowIso: string;
    globalPromotionWindowSeconds: number;
    classes: ClassLiveSummary[];
    userBookings: EngineBookingRecord[];
    userWaitlistEntries: ClassWaitlistEntry[];
    userNotifications: ClassNotificationRecord[];
    promotionHistory: ClassPromotionHistoryRecord[];
    persistedInFirestore: boolean;
  }> {
    const uid = typeof input === 'string' ? input : input?.uid;
    const idToken = typeof input === 'string' ? undefined : input?.idToken;
    const isStaff = typeof input === 'string' ? false : Boolean(input?.isStaff);

    const globalWindow = await this.loadGlobalPromotionWindow(idToken);
    const { classesMap } = await this.loadClassesMap(idToken, globalWindow);
    const availabilityMap = await this.loadAvailabilityMap(idToken);

    let allBookingsForStaff: FirestoreDocResult<FirestoreClassBookingDoc>[] | null = null;
    let userDocs: FirestoreDocResult<FirestoreClassBookingDoc>[] = [];

    if (idToken && isStaff) {
      try {
        allBookingsForStaff = await this.loadAllBookingsStaff(idToken);
        if (uid) {
          userDocs = allBookingsForStaff.filter((d) => d.data.uid === uid);
        }
      } catch {
        allBookingsForStaff = null;
      }
    }

    if (!allBookingsForStaff && idToken && uid) {
      try {
        userDocs = await this.loadUserBookings(uid, idToken);
      } catch {
        userDocs = [];
      }
    }

    const summaries: ClassLiveSummary[] = [];
    for (const cls of classesMap.values()) {
      const staffClassDocs = allBookingsForStaff
        ? allBookingsForStaff.filter((d) => this.resolveDocClassId(d, classesMap) === cls.classId)
        : undefined;
      summaries.push(
        this.buildSummaryForClass({
          cls,
          availabilityDoc: availabilityMap.get(cls.classId),
          staffClassBookings: staffClassDocs,
        })
      );
    }

    const userBookings = userDocs
      .filter((d) => d.data.status === 'booked' || d.data.status === 'cancelled')
      .map((d) => this.toEngineBookingRecord(d, this.resolveDocClassId(d, classesMap)))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const userWaitlistEntries = userDocs
      .filter((d) => d.data.status === 'waitlisted' || d.data.status === 'promoted')
      .map((d) => this.toWaitlistEntry(d, this.resolveDocClassId(d, classesMap)))
      .sort((a, b) => b.joinedAtMs - a.joinedAtMs);

    const promotionHistory: ClassPromotionHistoryRecord[] = [];
    if (allBookingsForStaff) {
      for (const d of allBookingsForStaff) {
        if (d.data.status === 'booked' && d.data.promotedAtIso) {
          const ts = parseIsoMs(d.data.promotedAtIso, Date.now());
          promotionHistory.push({
            historyId: `hist_${d.id}`,
            promotionId: d.id,
            classId: this.resolveDocClassId(d, classesMap),
            classTitle: d.data.classTitle || 'Group Class',
            uid: d.data.uid,
            memberName: d.data.memberName || 'Member',
            event: 'accepted',
            reason: 'Promoted FIFO from waitlist to confirmed booking',
            timestampMs: ts,
            timestampIso: d.data.promotedAtIso,
          });
        }
      }
      promotionHistory.sort((a, b) => b.timestampMs - a.timestampMs);
    }

    return {
      serverNowMs: Date.now(),
      serverNowIso: new Date().toISOString(),
      globalPromotionWindowSeconds: globalWindow,
      classes: summaries,
      userBookings,
      userWaitlistEntries,
      userNotifications: [],
      promotionHistory: promotionHistory.slice(0, 100),
      persistedInFirestore: true,
    };
  }

  public async syncSchedule(params: {
    sessions: ScheduleSession[];
    idToken?: string;
    actorUid?: string;
    isStaff?: boolean;
    canReconcileBookings?: boolean;
  }): Promise<void> {
    const { sessions, idToken, actorUid, isStaff, canReconcileBookings = true } = params;
    if (!idToken || !isStaff || !actorUid || !Array.isArray(sessions) || sessions.length === 0) {
      return;
    }

    const existingSchedule = await fsListCollection<FirestoreClassScheduleDoc>('classSchedule', idToken);
    const existingIds = new Set(existingSchedule.map((d) => d.id));
    const writes: FirestoreCommitWrite[] = [];

    // Seed missing default sessions only if Firestore classSchedule does not yet contain them
    if (existingIds.size === 0) {
      for (const s of sessions) {
        if (!s.id) continue;
        const cleanId = assertValidDocId(s.id, 'classId');
        const cap = parseScheduleCapacity(s.sampleCapacityLabel, s.maxCapacity);
        writes.push(
          buildSetWrite(
            'classSchedule',
            cleanId,
            {
              id: cleanId,
              day: s.day || 'Monday',
              slotLabel: clipStr(s.slotLabel, 64, '6:30 PM – 7:30 PM'),
              className: clipStr(s.className, 120, 'Group Class'),
              category: s.category || 'Conditioning',
              trainerLabel: clipStr(s.trainerLabel, 80, 'Certified Coach'),
              durationLabel: clipStr(s.durationLabel, 40, '60 min'),
              sampleCapacityLabel: clipStr(s.sampleCapacityLabel, 60, `${cap} spots`),
              maxCapacity: cap,
              promotionWindowSeconds:
                typeof s.promotionWindowSeconds === 'number' && s.promotionWindowSeconds >= 1
                  ? s.promotionWindowSeconds
                  : DEFAULT_PROMOTION_WINDOW_SECONDS,
              status: s.status === 'cancelled' ? 'cancelled' : 'active',
              description: clipStr(s.description, 600, ''),
              isSample: Boolean(s.isSample),
              publicVisible: s.publicVisible !== false,
              updatedBy: actorUid,
              updatedAt: SERVER_TIMESTAMP,
            },
            { exists: false }
          )
        );
      }
      if (writes.length > 0) {
        await fsCommit(writes, idToken);
      }
    }

    if (!canReconcileBookings) {
      return;
    }

    // Reconcile classAvailability counters from authoritative classBookings for staff
    const [globalWin, availabilityMap, allBookings] = await Promise.all([
      this.loadGlobalPromotionWindow(idToken),
      this.loadAvailabilityMap(idToken),
      this.loadAllBookingsStaff(idToken),
    ]);
    const { classesMap } = await this.loadClassesMap(idToken, globalWin);

    const reconcileWrites: FirestoreCommitWrite[] = [];
    const nowIso = new Date().toISOString();
    for (const cls of classesMap.values()) {
      const outcome = this.buildStaffReconcileAndFifoWrites({
        cls,
        allBookings,
        classesMap,
        availabilityDoc: availabilityMap.get(cls.classId),
        nowIso,
      });
      reconcileWrites.push(...outcome.writes);
    }

    if (reconcileWrites.length > 0) {
      // Firestore commit max is 500 writes
      await fsCommit(reconcileWrites.slice(0, 450), idToken);
    }
  }

  public async setGlobalConfig(params: {
    promotionWindowSeconds?: number;
    idToken?: string;
    actorUid?: string;
  }): Promise<{ globalPromotionWindowSeconds: number; persistedInFirestore: boolean }> {
    const win =
      typeof params.promotionWindowSeconds === 'number' &&
      Number.isFinite(params.promotionWindowSeconds) &&
      params.promotionWindowSeconds >= 1
        ? Math.min(86400, Math.floor(params.promotionWindowSeconds))
        : DEFAULT_PROMOTION_WINDOW_SECONDS;

    if (params.idToken && params.actorUid) {
      await fsCommit(
        [
          buildSetWrite('gymSettings', 'classConfig', {
            settingId: 'classConfig',
            globalPromotionWindowSeconds: win,
            updatedBy: params.actorUid,
            updatedAt: SERVER_TIMESTAMP,
          }),
        ],
        params.idToken
      );
    }
    return { globalPromotionWindowSeconds: win, persistedInFirestore: Boolean(params.idToken) };
  }

  public async upsertClassForTestOrSchedule(
    session: ScheduleSession,
    auth?: { idToken?: string; actorUid?: string; isStaff?: boolean }
  ): Promise<EngineClassConfig> {
    const cleanId = assertValidDocId(session.id, 'classId');
    return this.withClassLock(cleanId, async () => {
      if (!auth?.idToken || !auth?.actorUid) {
        throw new Error('Staff Firebase ID token is required to save class schedule.');
      }

      const maxCap = Math.min(500, Math.max(1, parseScheduleCapacity(session.sampleCapacityLabel, session.maxCapacity)));
      const windowSec =
        typeof session.promotionWindowSeconds === 'number' && session.promotionWindowSeconds >= 1
          ? Math.min(86400, session.promotionWindowSeconds)
          : DEFAULT_PROMOTION_WINDOW_SECONDS;

      const next: EngineClassConfig = {
        classId: cleanId,
        className: clipStr(session.className, 120, 'Studio Class'),
        day: session.day || 'Monday',
        slotLabel: clipStr(session.slotLabel, 64, '6:30 PM – 7:30 PM'),
        category: session.category || 'Conditioning',
        trainerLabel: clipStr(session.trainerLabel, 80, 'Certified Coach'),
        durationLabel: clipStr(session.durationLabel, 40, '60 min'),
        sampleCapacityLabel: clipStr(session.sampleCapacityLabel, 60, `${maxCap} spots`),
        maxCapacity: maxCap,
        promotionWindowSeconds: windowSec,
        status: session.status === 'cancelled' ? 'cancelled' : 'active',
        description: clipStr(session.description, 600, ''),
        isSample: Boolean(session.isSample),
        publicVisible: session.publicVisible !== false,
      };

      const writes: FirestoreCommitWrite[] = [
        buildSetWrite('classSchedule', cleanId, {
          id: cleanId,
          day: next.day,
          slotLabel: next.slotLabel,
          className: next.className,
          category: next.category,
          trainerLabel: next.trainerLabel,
          durationLabel: next.durationLabel,
          sampleCapacityLabel: next.sampleCapacityLabel,
          maxCapacity: next.maxCapacity,
          promotionWindowSeconds: next.promotionWindowSeconds,
          status: next.status,
          description: next.description,
          isSample: next.isSample,
          publicVisible: next.publicVisible,
          updatedBy: auth.actorUid,
          updatedAt: SERVER_TIMESTAMP,
        }),
      ];

      const availabilityDoc = await fsGetDoc<FirestoreClassAvailabilityDoc>(
        'classAvailability',
        cleanId,
        auth.idToken
      );

      if (next.status === 'active' && auth.isStaff) {
        const [globalWin, allBookings] = await Promise.all([
          this.loadGlobalPromotionWindow(auth.idToken),
          this.loadAllBookingsStaff(auth.idToken),
        ]);
        const { classesMap } = await this.loadClassesMap(auth.idToken, globalWin);
        classesMap.set(cleanId, next);
        const reconcile = this.buildStaffReconcileAndFifoWrites({
          cls: next,
          allBookings,
          classesMap,
          availabilityDoc,
          nowIso: new Date().toISOString(),
        });
        writes.push(...reconcile.writes);
      } else if (!availabilityDoc) {
        writes.push(
          buildSetWrite(
            'classAvailability',
            cleanId,
            {
              classId: cleanId,
              confirmedCount: 0,
              waitlistCount: 0,
              updatedAt: SERVER_TIMESTAMP,
            },
            { exists: false }
          )
        );
      }

      await fsCommit(writes, auth.idToken);
      return next;
    });
  }

  public async deleteClass(
    classId: string,
    auth?: { idToken?: string; isStaff?: boolean }
  ): Promise<void> {
    const cleanId = assertValidDocId(classId, 'classId');
    await this.withClassLock(cleanId, async () => {
      if (!auth?.idToken) {
        throw new Error('Staff Firebase ID token is required to delete classes.');
      }
      const writes: FirestoreCommitWrite[] = [buildDeleteWrite('classSchedule', cleanId)];
      const avail = await fsGetDoc('classAvailability', cleanId, auth.idToken);
      if (avail) {
        writes.push(buildDeleteWrite('classAvailability', cleanId));
      }
      await fsCommit(writes, auth.idToken);
    });
  }

  public async getBookingOwnerUid(bookingId: string, idToken?: string): Promise<string | undefined> {
    if (!idToken || !bookingId) return undefined;
    try {
      const cleanId = assertValidDocId(bookingId, 'bookingId');
      const doc = await fsGetDoc<FirestoreClassBookingDoc>('classBookings', cleanId, idToken);
      return doc?.data?.uid;
    } catch {
      return undefined;
    }
  }

  public async bookClass(params: {
    classId: string;
    uid: string;
    memberName: string;
    isVerified?: boolean;
    membershipActive: boolean;
    bookingId?: string;
    joinWaitlistIfFull?: boolean;
    idempotencyKey?: string;
    idToken?: string;
    isStaff?: boolean;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const cleanClassId = assertValidDocId(params.classId, 'classId');
    const {
      uid,
      memberName,
      isVerified = true,
      membershipActive,
      bookingId,
      joinWaitlistIfFull,
      idempotencyKey,
      idToken,
      isStaff = false,
    } = params;

    if (!idToken) {
      return {
        statusCode: 401,
        body: { success: false, errorCode: 'AUTH_REQUIRED', error: 'Firebase authorization token required.' },
      };
    }

    return this.withClassLock(cleanClassId, async () => {
      const deterministicId = bookingId
        ? assertValidDocId(bookingId, 'bookingId')
        : idempotencyKey
        ? `bkg_k_${shortHash(`${cleanClassId}:${uid}:${idempotencyKey}`)}`
        : this.createId('bkg');

      // 1. Check idempotent replay in Firestore
      const existingById = await fsGetDoc<FirestoreClassBookingDoc>('classBookings', deterministicId, idToken);
      if (existingById && existingById.data.uid === uid && existingById.data.status === 'booked') {
        const globalWin = await this.loadGlobalPromotionWindow(idToken);
        const { classesMap } = await this.loadClassesMap(idToken, globalWin);
        const cls = classesMap.get(cleanClassId);
        const availDoc = await fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken);
        return {
          statusCode: 200,
          body: {
            success: true,
            persistedInFirestore: true,
            idempotentReplay: true,
            status: 'booked',
            booking: this.toEngineBookingRecord(existingById, cleanClassId),
            summary: cls ? this.buildSummaryForClass({ cls, availabilityDoc: availDoc }) : undefined,
          },
        };
      }

      const globalWin = await this.loadGlobalPromotionWindow(idToken);
      const { classesMap } = await this.loadClassesMap(idToken, globalWin);
      const cls = classesMap.get(cleanClassId);
      if (!cls) {
        return { statusCode: 404, body: { success: false, errorCode: 'CLASS_NOT_FOUND', error: 'Class not found.' } };
      }
      if (cls.status === 'cancelled') {
        return {
          statusCode: 409,
          body: { success: false, errorCode: 'CLASS_CANCELLED', error: 'This class session has been cancelled by staff.' },
        };
      }
      if (!isVerified) {
        return {
          statusCode: 403,
          body: { success: false, errorCode: 'NOT_VERIFIED', error: 'Verified account required to reserve group classes.' },
        };
      }
      if (!membershipActive) {
        return {
          statusCode: 403,
          body: { success: false, errorCode: 'MEMBERSHIP_INACTIVE', error: 'Active membership required to book group classes.' },
        };
      }

      const [userDocs, availabilityDoc] = await Promise.all([
        this.loadUserBookings(uid, idToken),
        fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken),
      ]);

      const alreadyBookedDoc = userDocs.find(
        (d) => this.resolveDocClassId(d, classesMap) === cleanClassId && d.data.status === 'booked'
      );
      if (alreadyBookedDoc) {
        return {
          statusCode: 409,
          body: { success: false, errorCode: 'ALREADY_BOOKED', error: 'You already have a confirmed booking for this class.' },
        };
      }

      const slotConflict = this.hasConflictingSlotInUserDocs(
        userDocs,
        cleanClassId,
        cls.day,
        cls.slotLabel,
        classesMap
      );
      if (slotConflict) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'TIME_SLOT_CONFLICT',
            error: `You already have another confirmed booking (${slotConflict.classTitle}) at ${cls.day} · ${cls.slotLabel}.`,
          },
        };
      }

      // Compute confirmedCount authoritatively (staff reconciles from all classBookings; member uses classAvailability)
      let confirmedCount = Math.max(0, Math.floor(availabilityDoc?.data?.confirmedCount || 0));
      let waitlistCount = Math.max(0, Math.floor(availabilityDoc?.data?.waitlistCount || 0));
      let staffAllBookings: FirestoreDocResult<FirestoreClassBookingDoc>[] | undefined;

      if (isStaff) {
        staffAllBookings = await this.loadAllBookingsStaff(idToken);
        const classDocs = staffAllBookings.filter(
          (d) => this.resolveDocClassId(d, classesMap) === cleanClassId
        );
        confirmedCount = classDocs.filter((d) => d.data.status === 'booked').length;
        waitlistCount = classDocs.filter((d) => d.data.status === 'waitlisted').length;
      }

      const existingWaitlistDoc = userDocs.find(
        (d) =>
          this.resolveDocClassId(d, classesMap) === cleanClassId &&
          (d.data.status === 'waitlisted' || d.data.status === 'promoted')
      );

      if (confirmedCount >= cls.maxCapacity) {
        if (existingWaitlistDoc) {
          return {
            statusCode: 409,
            body: {
              success: false,
              errorCode: 'ALREADY_WAITLISTED',
              error: 'You are already on the waitlist for this class.',
            },
          };
        }
        if (joinWaitlistIfFull) {
          return this.joinWaitlist(params);
        }
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'CLASS_FULL',
            error: `${cls.className} has reached maximum capacity (${cls.maxCapacity}/${cls.maxCapacity}). Join the waitlist to be promoted automatically if a spot opens.`,
            summary: this.buildSummaryForClass({ cls, availabilityDoc }),
          },
        };
      }

      const nowIso = new Date().toISOString();
      const writes: FirestoreCommitWrite[] = [];
      let finalDocId = deterministicId;
      let nextConfirmed = confirmedCount + 1;
      let nextWaitlist = waitlistCount;

      if (existingWaitlistDoc) {
        // Seats opened up and waitlisted user is claiming their seat -> upgrade existing doc atomically
        finalDocId = existingWaitlistDoc.id;
        nextWaitlist = Math.max(0, waitlistCount - 1);
        writes.push(
          buildUpdateWrite(
            'classBookings',
            finalDocId,
            {
              status: 'booked',
              promotedAtIso: nowIso,
              updatedAt: SERVER_TIMESTAMP,
            },
            existingWaitlistDoc.updateTime ? { updateTime: existingWaitlistDoc.updateTime } : { exists: true },
            ['waitlistPosition']
          )
        );
      } else {
        writes.push(
          buildSetWrite(
            'classBookings',
            finalDocId,
            {
              bookingId: finalDocId,
              classId: cleanClassId,
              uid,
              memberName: clipStr(memberName, 80, 'Gym Member'),
              classTitle: clipStr(cls.className, 120, 'Group Class'),
              dayLabel: clipStr(cls.day, 40, 'Monday'),
              slotLabel: clipStr(cls.slotLabel, 40, ''),
              status: 'booked',
              createdAt: SERVER_TIMESTAMP,
              updatedAt: SERVER_TIMESTAMP,
            },
            { exists: false }
          )
        );
      }

      writes.push(
        buildSetWrite(
          'classAvailability',
          cleanClassId,
          {
            classId: cleanClassId,
            confirmedCount: nextConfirmed,
            waitlistCount: nextWaitlist,
            updatedAt: SERVER_TIMESTAMP,
          },
          availabilityDoc?.updateTime ? { updateTime: availabilityDoc.updateTime } : { exists: false }
        )
      );

      try {
        await fsCommit(writes, idToken);
      } catch (err) {
        const mapped = fsErrorToHttp(err);
        return {
          statusCode: mapped.statusCode,
          body: {
            success: false,
            errorCode: mapped.statusCode === 409 ? 'CONCURRENT_BOOKING_CONFLICT' : mapped.errorCode,
            error:
              mapped.statusCode === 409
                ? 'That spot was just claimed by another member. Please refresh availability.'
                : mapped.error,
          },
        };
      }

      const record: EngineBookingRecord = {
        bookingId: finalDocId,
        classId: cleanClassId,
        uid,
        memberName: clipStr(memberName, 80, 'Gym Member'),
        classTitle: cls.className,
        dayLabel: cls.day,
        slotLabel: cls.slotLabel,
        status: 'booked',
        membershipActive: true,
        createdAtMs: Date.now(),
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          status: 'booked',
          booking: record,
          summary: this.buildSummaryForClass({
            cls,
            availabilityDoc: {
              id: cleanClassId,
              path: '',
              data: { classId: cleanClassId, confirmedCount: nextConfirmed, waitlistCount: nextWaitlist },
            },
          }),
        },
      };
    });
  }

  public async joinWaitlist(params: {
    classId: string;
    uid: string;
    memberName: string;
    isVerified?: boolean;
    membershipActive: boolean;
    idempotencyKey?: string;
    idToken?: string;
    isStaff?: boolean;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const cleanClassId = assertValidDocId(params.classId, 'classId');
    const {
      uid,
      memberName,
      isVerified = true,
      membershipActive,
      idempotencyKey,
      idToken,
      isStaff = false,
    } = params;

    if (!idToken) {
      return {
        statusCode: 401,
        body: { success: false, errorCode: 'AUTH_REQUIRED', error: 'Firebase authorization token required.' },
      };
    }

    return this.withClassLock(cleanClassId, async () => {
      const entryId = idempotencyKey
        ? `wl_k_${shortHash(`${cleanClassId}:${uid}:${idempotencyKey}`)}`
        : this.createId('wl');

      const existingEntry = await fsGetDoc<FirestoreClassBookingDoc>('classBookings', entryId, idToken);
      if (existingEntry && existingEntry.data.uid === uid && existingEntry.data.status === 'waitlisted') {
        const globalWin = await this.loadGlobalPromotionWindow(idToken);
        const { classesMap } = await this.loadClassesMap(idToken, globalWin);
        const cls = classesMap.get(cleanClassId);
        const availDoc = await fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken);
        return {
          statusCode: 200,
          body: {
            success: true,
            persistedInFirestore: true,
            idempotentReplay: true,
            status: 'waitlisted',
            waitlistEntry: this.toWaitlistEntry(existingEntry, cleanClassId),
            summary: cls ? this.buildSummaryForClass({ cls, availabilityDoc: availDoc }) : undefined,
          },
        };
      }

      const globalWin = await this.loadGlobalPromotionWindow(idToken);
      const { classesMap } = await this.loadClassesMap(idToken, globalWin);
      const cls = classesMap.get(cleanClassId);
      if (!cls) {
        return { statusCode: 404, body: { success: false, errorCode: 'CLASS_NOT_FOUND', error: 'Class not found.' } };
      }
      if (cls.status === 'cancelled') {
        return {
          statusCode: 409,
          body: { success: false, errorCode: 'CLASS_CANCELLED', error: 'This class has been cancelled.' },
        };
      }
      if (!isVerified) {
        return {
          statusCode: 403,
          body: { success: false, errorCode: 'NOT_VERIFIED', error: 'Verified account required to join a waitlist.' },
        };
      }
      if (!membershipActive) {
        return {
          statusCode: 403,
          body: { success: false, errorCode: 'MEMBERSHIP_INACTIVE', error: 'Active membership required to join the waitlist.' },
        };
      }

      const [userDocs, availabilityDoc] = await Promise.all([
        this.loadUserBookings(uid, idToken),
        fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken),
      ]);

      if (userDocs.some((d) => this.resolveDocClassId(d, classesMap) === cleanClassId && d.data.status === 'booked')) {
        return {
          statusCode: 409,
          body: { success: false, errorCode: 'ALREADY_BOOKED', error: 'You already have a confirmed booking for this class.' },
        };
      }
      if (
        userDocs.some(
          (d) =>
            this.resolveDocClassId(d, classesMap) === cleanClassId &&
            (d.data.status === 'waitlisted' || d.data.status === 'promoted')
        )
      ) {
        return {
          statusCode: 409,
          body: { success: false, errorCode: 'ALREADY_WAITLISTED', error: 'Duplicate waitlist entries are not allowed for the same class.' },
        };
      }
      const slotConflict = this.hasConflictingSlotInUserDocs(
        userDocs,
        cleanClassId,
        cls.day,
        cls.slotLabel,
        classesMap
      );
      if (slotConflict) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'TIME_SLOT_CONFLICT',
            error: `You already hold another confirmed booking (${slotConflict.classTitle}) on ${cls.day} · ${cls.slotLabel}.`,
          },
        };
      }

      let confirmedCount = Math.max(0, Math.floor(availabilityDoc?.data?.confirmedCount || 0));
      let waitlistCount = Math.max(0, Math.floor(availabilityDoc?.data?.waitlistCount || 0));

      if (isStaff) {
        const allBookings = await this.loadAllBookingsStaff(idToken);
        const classDocs = allBookings.filter((d) => this.resolveDocClassId(d, classesMap) === cleanClassId);
        confirmedCount = classDocs.filter((d) => d.data.status === 'booked').length;
        waitlistCount = classDocs.filter((d) => d.data.status === 'waitlisted').length;
      }

      if (confirmedCount < cls.maxCapacity) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'SEATS_AVAILABLE',
            error: 'Seats are currently available for this class—please reserve directly.',
            summary: this.buildSummaryForClass({ cls, availabilityDoc }),
          },
        };
      }

      const nextPosition = waitlistCount + 1;
      const nowIso = new Date().toISOString();

      try {
        await fsCommit(
          [
            buildSetWrite(
              'classBookings',
              entryId,
              {
                bookingId: entryId,
                classId: cleanClassId,
                uid,
                memberName: clipStr(memberName, 80, 'Gym Member'),
                classTitle: clipStr(cls.className, 120, 'Group Class'),
                dayLabel: clipStr(cls.day, 40, 'Monday'),
                slotLabel: clipStr(cls.slotLabel, 40, ''),
                status: 'waitlisted',
                waitlistPosition: nextPosition,
                joinedAtIso: nowIso,
                createdAt: SERVER_TIMESTAMP,
                updatedAt: SERVER_TIMESTAMP,
              },
              { exists: false }
            ),
            buildSetWrite(
              'classAvailability',
              cleanClassId,
              {
                classId: cleanClassId,
                confirmedCount,
                waitlistCount: nextPosition,
                updatedAt: SERVER_TIMESTAMP,
              },
              availabilityDoc?.updateTime ? { updateTime: availabilityDoc.updateTime } : { exists: false }
            ),
          ],
          idToken
        );
      } catch (err) {
        const mapped = fsErrorToHttp(err);
        return {
          statusCode: mapped.statusCode,
          body: {
            success: false,
            errorCode: mapped.statusCode === 409 ? 'CONCURRENT_WAITLIST_CONFLICT' : mapped.errorCode,
            error: mapped.error,
          },
        };
      }

      const waitlistEntry: ClassWaitlistEntry = {
        entryId,
        classId: cleanClassId,
        classTitle: cls.className,
        dayLabel: cls.day,
        slotLabel: cls.slotLabel,
        uid,
        memberName: clipStr(memberName, 80, 'Gym Member'),
        membershipActive: true,
        status: 'waitlisted',
        waitlistPosition: nextPosition,
        joinedAtMs: Date.now(),
        joinedAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          status: 'waitlisted',
          waitlistEntry,
          summary: this.buildSummaryForClass({
            cls,
            availabilityDoc: {
              id: cleanClassId,
              path: '',
              data: { classId: cleanClassId, confirmedCount, waitlistCount: nextPosition },
            },
          }),
        },
      };
    });
  }

  public async leaveWaitlist(params: {
    classId: string;
    uid: string;
    entryId?: string;
    idToken?: string;
    isStaff?: boolean;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const cleanClassId = assertValidDocId(params.classId, 'classId');
    const { uid, entryId, idToken, isStaff = false } = params;

    if (!idToken) {
      return {
        statusCode: 401,
        body: { success: false, errorCode: 'AUTH_REQUIRED', error: 'Firebase authorization token required.' },
      };
    }

    return this.withClassLock(cleanClassId, async () => {
      const globalWin = await this.loadGlobalPromotionWindow(idToken);
      const { classesMap } = await this.loadClassesMap(idToken, globalWin);
      const cls = classesMap.get(cleanClassId);

      let targetDoc: FirestoreDocResult<FirestoreClassBookingDoc> | null = null;
      if (entryId) {
        const cleanEntryId = assertValidDocId(entryId, 'entryId');
        const found = await fsGetDoc<FirestoreClassBookingDoc>('classBookings', cleanEntryId, idToken);
        if (found && found.data.uid === uid && this.resolveDocClassId(found, classesMap) === cleanClassId) {
          targetDoc = found;
        }
      } else {
        const userDocs = await this.loadUserBookings(uid, idToken);
        targetDoc =
          userDocs.find(
            (d) =>
              this.resolveDocClassId(d, classesMap) === cleanClassId &&
              (d.data.status === 'waitlisted' || d.data.status === 'promoted')
          ) || null;
      }

      const availabilityDoc = await fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken);

      if (!targetDoc || (targetDoc.data.status !== 'waitlisted' && targetDoc.data.status !== 'promoted')) {
        return {
          statusCode: 200,
          body: {
            success: true,
            persistedInFirestore: true,
            alreadyLeft: true,
            summary: cls ? this.buildSummaryForClass({ cls, availabilityDoc }) : undefined,
          },
        };
      }

      const wasPromoted = targetDoc.data.status === 'promoted';
      const nowIso = new Date().toISOString();

      // Firestore rules allow status in ['booked', 'cancelled', 'waitlisted', 'promoted', 'expired']
      // and waitlistPosition must be deleted when leaving waitlisted state.
      const writes: FirestoreCommitWrite[] = [
        buildUpdateWrite(
          'classBookings',
          targetDoc.id,
          {
            status: 'cancelled',
            updatedAt: SERVER_TIMESTAMP,
          },
          targetDoc.updateTime ? { updateTime: targetDoc.updateTime } : { exists: true },
          ['waitlistPosition']
        ),
      ];

      let nextConfirmed = Math.max(0, Math.floor(availabilityDoc?.data?.confirmedCount || 0));
      let nextWaitlist = Math.max(0, Math.floor(availabilityDoc?.data?.waitlistCount || 1) - 1);

      if (isStaff && cls) {
        const allBookings = await this.loadAllBookingsStaff(idToken);
        const reconcile = this.buildStaffReconcileAndFifoWrites({
          cls,
          allBookings,
          classesMap,
          availabilityDoc,
          excludeBookingIds: new Set([targetDoc.id]),
          nowIso,
        });
        writes.push(...reconcile.writes);
        nextConfirmed = reconcile.finalConfirmedCount;
        nextWaitlist = reconcile.finalWaitlistCount;
      } else if (availabilityDoc) {
        writes.push(
          buildSetWrite(
            'classAvailability',
            cleanClassId,
            {
              classId: cleanClassId,
              confirmedCount: nextConfirmed,
              waitlistCount: nextWaitlist,
              updatedAt: SERVER_TIMESTAMP,
            },
            availabilityDoc.updateTime ? { updateTime: availabilityDoc.updateTime } : undefined
          )
        );
      }

      try {
        await fsCommit(writes, idToken);
      } catch (err) {
        const mapped = fsErrorToHttp(err);
        return { statusCode: mapped.statusCode, body: { success: false, errorCode: mapped.errorCode, error: mapped.error } };
      }

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          wasPromoted,
          waitlistEntry: {
            ...this.toWaitlistEntry(targetDoc, cleanClassId),
            status: 'cancelled',
            waitlistPosition: null,
            updatedAtIso: nowIso,
          },
          promotedEntries: [],
          summary: cls
            ? this.buildSummaryForClass({
                cls,
                availabilityDoc: {
                  id: cleanClassId,
                  path: '',
                  data: { classId: cleanClassId, confirmedCount: nextConfirmed, waitlistCount: nextWaitlist },
                },
              })
            : undefined,
        },
      };
    });
  }

  public async cancelBooking(params: {
    bookingId?: string;
    classId?: string;
    uid?: string;
    cancelledBy: 'member' | 'staff';
    idempotencyKey?: string;
    idToken?: string;
    isStaff?: boolean;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const { bookingId, classId, uid, cancelledBy, idToken, isStaff = false } = params;

    if (!idToken) {
      return {
        statusCode: 401,
        body: { success: false, errorCode: 'AUTH_REQUIRED', error: 'Firebase authorization token required.' },
      };
    }

    const globalWin = await this.loadGlobalPromotionWindow(idToken);
    const { classesMap } = await this.loadClassesMap(idToken, globalWin);

    let targetDoc: FirestoreDocResult<FirestoreClassBookingDoc> | null = null;
    if (bookingId) {
      const cleanBookingId = assertValidDocId(bookingId, 'bookingId');
      targetDoc = await fsGetDoc<FirestoreClassBookingDoc>('classBookings', cleanBookingId, idToken);
    } else if (classId && uid) {
      const userDocs = await this.loadUserBookings(uid, idToken);
      targetDoc =
        userDocs.find(
          (d) => this.resolveDocClassId(d, classesMap) === classId && d.data.status === 'booked'
        ) || null;
    }

    if (!targetDoc) {
      return {
        statusCode: 404,
        body: { success: false, errorCode: 'BOOKING_NOT_FOUND', error: 'Booking record not found.' },
      };
    }

    const resolvedClassId = this.resolveDocClassId(targetDoc, classesMap) || classId || '';
    const lockKey = resolvedClassId || targetDoc.id;

    return this.withClassLock(lockKey, async () => {
      if (cancelledBy === 'member' && uid && targetDoc!.data.uid !== uid) {
        return {
          statusCode: 403,
          body: { success: false, errorCode: 'FORBIDDEN', error: 'Cannot cancel another member booking.' },
        };
      }

      const cls = resolvedClassId ? classesMap.get(resolvedClassId) : undefined;
      const availabilityDoc = resolvedClassId
        ? await fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', resolvedClassId, idToken)
        : null;

      if (targetDoc!.data.status === 'cancelled') {
        return {
          statusCode: 200,
          body: {
            success: true,
            persistedInFirestore: true,
            alreadyCancelled: true,
            booking: this.toEngineBookingRecord(targetDoc!, resolvedClassId),
            promotedEntries: [],
            summary: cls ? this.buildSummaryForClass({ cls, availabilityDoc }) : undefined,
          },
        };
      }

      const nowIso = new Date().toISOString();
      const writes: FirestoreCommitWrite[] = [
        buildUpdateWrite(
          'classBookings',
          targetDoc!.id,
          {
            status: 'cancelled',
            updatedAt: SERVER_TIMESTAMP,
          },
          targetDoc!.updateTime ? { updateTime: targetDoc!.updateTime } : { exists: true },
          ['waitlistPosition']
        ),
      ];

      let promotedEntries: ClassWaitlistEntry[] = [];
      let nextConfirmed = Math.max(0, Math.floor((availabilityDoc?.data?.confirmedCount || 1) - 1));
      let nextWaitlist = Math.max(0, Math.floor(availabilityDoc?.data?.waitlistCount || 0));

      if (cancelledBy === 'staff' && isStaff && cls) {
        const allBookings = await this.loadAllBookingsStaff(idToken);
        const reconcile = this.buildStaffReconcileAndFifoWrites({
          cls,
          allBookings,
          classesMap,
          availabilityDoc,
          excludeBookingIds: new Set([targetDoc!.id]),
          nowIso,
        });
        writes.push(...reconcile.writes);
        promotedEntries = reconcile.promotedEntries;
        nextConfirmed = reconcile.finalConfirmedCount;
        nextWaitlist = reconcile.finalWaitlistCount;
      } else if (resolvedClassId) {
        writes.push(
          buildSetWrite(
            'classAvailability',
            resolvedClassId,
            {
              classId: resolvedClassId,
              confirmedCount: nextConfirmed,
              waitlistCount: nextWaitlist,
              updatedAt: SERVER_TIMESTAMP,
            },
            availabilityDoc?.updateTime ? { updateTime: availabilityDoc.updateTime } : undefined
          )
        );
      }

      try {
        await fsCommit(writes, idToken);
      } catch (err) {
        const mapped = fsErrorToHttp(err);
        return { statusCode: mapped.statusCode, body: { success: false, errorCode: mapped.errorCode, error: mapped.error } };
      }

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          alreadyCancelled: false,
          booking: {
            ...this.toEngineBookingRecord(targetDoc!, resolvedClassId),
            status: 'cancelled',
            updatedAtIso: nowIso,
          },
          promotedEntries,
          summary: cls
            ? this.buildSummaryForClass({
                cls,
                availabilityDoc: {
                  id: resolvedClassId,
                  path: '',
                  data: { classId: resolvedClassId, confirmedCount: nextConfirmed, waitlistCount: nextWaitlist },
                },
              })
            : undefined,
        },
      };
    });
  }

  public async acceptPromotion(params: {
    classId: string;
    uid: string;
    promotionId?: string;
    membershipActive?: boolean;
    idempotencyKey?: string;
    idToken?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const cleanClassId = assertValidDocId(params.classId, 'classId');
    const { uid, membershipActive, idToken } = params;

    if (!idToken) {
      return {
        statusCode: 401,
        body: { success: false, errorCode: 'AUTH_REQUIRED', error: 'Firebase authorization token required.' },
      };
    }

    return this.withClassLock(cleanClassId, async () => {
      const globalWin = await this.loadGlobalPromotionWindow(idToken);
      const { classesMap } = await this.loadClassesMap(idToken, globalWin);
      const cls = classesMap.get(cleanClassId);
      if (!cls) {
        return { statusCode: 404, body: { success: false, errorCode: 'CLASS_NOT_FOUND', error: 'Class not found.' } };
      }
      if (cls.status === 'cancelled') {
        return {
          statusCode: 409,
          body: { success: false, errorCode: 'CLASS_CANCELLED', error: 'Class has been cancelled by staff.' },
        };
      }
      if (membershipActive === false) {
        return {
          statusCode: 403,
          body: {
            success: false,
            errorCode: 'MEMBERSHIP_INACTIVE',
            error: 'Active membership is required to claim a class seat.',
          },
        };
      }

      const [userDocs, availabilityDoc] = await Promise.all([
        this.loadUserBookings(uid, idToken),
        fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken),
      ]);

      const alreadyBooked = userDocs.find(
        (d) => this.resolveDocClassId(d, classesMap) === cleanClassId && d.data.status === 'booked'
      );
      if (alreadyBooked) {
        return {
          statusCode: 200,
          body: {
            success: true,
            persistedInFirestore: true,
            idempotentReplay: true,
            status: 'booked',
            booking: this.toEngineBookingRecord(alreadyBooked, cleanClassId),
            summary: this.buildSummaryForClass({ cls, availabilityDoc }),
          },
        };
      }

      const target = userDocs.find(
        (d) =>
          this.resolveDocClassId(d, classesMap) === cleanClassId &&
          (d.data.status === 'promoted' || d.data.status === 'waitlisted')
      );
      if (!target) {
        return {
          statusCode: 404,
          body: { success: false, errorCode: 'PROMOTION_NOT_FOUND', error: 'No active waitlist or promotion entry found.' },
        };
      }

      const slotConflict = this.hasConflictingSlotInUserDocs(
        userDocs,
        cleanClassId,
        cls.day,
        cls.slotLabel,
        classesMap
      );
      if (slotConflict) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'TIME_SLOT_CONFLICT',
            error: `You already hold another booking (${slotConflict.classTitle}) at ${cls.day} · ${cls.slotLabel}.`,
          },
        };
      }

      const currentConfirmed = Math.max(0, Math.floor(availabilityDoc?.data?.confirmedCount || 0));
      const currentWaitlist = Math.max(0, Math.floor(availabilityDoc?.data?.waitlistCount || 0));

      if (currentConfirmed >= cls.maxCapacity) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'CLASS_FULL',
            error: 'No open seats currently available for this class.',
            summary: this.buildSummaryForClass({ cls, availabilityDoc }),
          },
        };
      }

      const nowIso = new Date().toISOString();
      const nextConfirmed = currentConfirmed + 1;
      const nextWaitlist = Math.max(0, currentWaitlist - 1);

      try {
        await fsCommit(
          [
            buildUpdateWrite(
              'classBookings',
              target.id,
              {
                status: 'booked',
                promotedAtIso: nowIso,
                updatedAt: SERVER_TIMESTAMP,
              },
              target.updateTime ? { updateTime: target.updateTime } : { exists: true },
              ['waitlistPosition']
            ),
            buildSetWrite(
              'classAvailability',
              cleanClassId,
              {
                classId: cleanClassId,
                confirmedCount: nextConfirmed,
                waitlistCount: nextWaitlist,
                updatedAt: SERVER_TIMESTAMP,
              },
              availabilityDoc?.updateTime ? { updateTime: availabilityDoc.updateTime } : { exists: false }
            ),
          ],
          idToken
        );
      } catch (err) {
        const mapped = fsErrorToHttp(err);
        return { statusCode: mapped.statusCode, body: { success: false, errorCode: mapped.errorCode, error: mapped.error } };
      }

      const booking: EngineBookingRecord = {
        ...this.toEngineBookingRecord(target, cleanClassId),
        status: 'booked',
        updatedAtIso: nowIso,
      };

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          status: 'booked',
          booking,
          summary: this.buildSummaryForClass({
            cls,
            availabilityDoc: {
              id: cleanClassId,
              path: '',
              data: { classId: cleanClassId, confirmedCount: nextConfirmed, waitlistCount: nextWaitlist },
            },
          }),
        },
      };
    });
  }

  public async declinePromotion(params: {
    classId: string;
    uid: string;
    promotionId?: string;
    idToken?: string;
    isStaff?: boolean;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    return this.leaveWaitlist({
      classId: params.classId,
      uid: params.uid,
      entryId: params.promotionId,
      idToken: params.idToken,
      isStaff: params.isStaff,
    });
  }

  public async cancelEntireClass(params: {
    classId: string;
    reason?: string;
    idToken?: string;
    actorUid?: string;
    isStaff?: boolean;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const cleanClassId = assertValidDocId(params.classId, 'classId');
    const { idToken, actorUid } = params;

    if (!idToken || !actorUid) {
      return {
        statusCode: 401,
        body: { success: false, errorCode: 'AUTH_REQUIRED', error: 'Staff Firebase authorization token required.' },
      };
    }

    return this.withClassLock(cleanClassId, async () => {
      const globalWin = await this.loadGlobalPromotionWindow(idToken);
      const { classesMap } = await this.loadClassesMap(idToken, globalWin);
      const cls = classesMap.get(cleanClassId);
      if (!cls) {
        return { statusCode: 404, body: { success: false, errorCode: 'CLASS_NOT_FOUND', error: 'Class not found.' } };
      }

      if (cls.status === 'cancelled') {
        const availDoc = await fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken);
        return {
          statusCode: 200,
          body: {
            success: true,
            persistedInFirestore: true,
            alreadyCancelled: true,
            affectedUids: [],
            summary: this.buildSummaryForClass({ cls, availabilityDoc: availDoc }),
          },
        };
      }

      const [allBookings, availDoc] = await Promise.all([
        this.loadAllBookingsStaff(idToken),
        fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken),
      ]);

      const classDocs = allBookings.filter((d) => this.resolveDocClassId(d, classesMap) === cleanClassId);
      const writes: FirestoreCommitWrite[] = [
        buildSetWrite('classSchedule', cleanClassId, {
          id: cleanClassId,
          day: cls.day,
          slotLabel: cls.slotLabel,
          className: cls.className,
          category: cls.category,
          trainerLabel: cls.trainerLabel,
          durationLabel: cls.durationLabel,
          sampleCapacityLabel: cls.sampleCapacityLabel,
          maxCapacity: cls.maxCapacity,
          promotionWindowSeconds: cls.promotionWindowSeconds,
          status: 'cancelled',
          description: cls.description,
          isSample: cls.isSample,
          publicVisible: cls.publicVisible,
          updatedBy: actorUid,
          updatedAt: SERVER_TIMESTAMP,
        }),
        buildSetWrite(
          'classAvailability',
          cleanClassId,
          {
            classId: cleanClassId,
            confirmedCount: 0,
            waitlistCount: 0,
            updatedAt: SERVER_TIMESTAMP,
          },
          availDoc?.updateTime ? { updateTime: availDoc.updateTime } : undefined
        ),
      ];

      const affectedUids = new Set<string>();
      let cancelledBookingsCount = 0;
      let cancelledWaitlistCount = 0;

      for (const doc of classDocs) {
        if (doc.data.status === 'booked') {
          cancelledBookingsCount += 1;
          affectedUids.add(doc.data.uid);
          writes.push(
            buildUpdateWrite(
              'classBookings',
              doc.id,
              { status: 'cancelled', updatedAt: SERVER_TIMESTAMP },
              doc.updateTime ? { updateTime: doc.updateTime } : { exists: true },
              ['waitlistPosition']
            )
          );
        } else if (doc.data.status === 'waitlisted' || doc.data.status === 'promoted') {
          cancelledWaitlistCount += 1;
          affectedUids.add(doc.data.uid);
          writes.push(
            buildUpdateWrite(
              'classBookings',
              doc.id,
              { status: 'cancelled', updatedAt: SERVER_TIMESTAMP },
              doc.updateTime ? { updateTime: doc.updateTime } : { exists: true },
              ['waitlistPosition']
            )
          );
        }
      }

      try {
        await fsCommit(writes.slice(0, 450), idToken);
      } catch (err) {
        const mapped = fsErrorToHttp(err);
        return { statusCode: mapped.statusCode, body: { success: false, errorCode: mapped.errorCode, error: mapped.error } };
      }

      const cancelledCls: EngineClassConfig = { ...cls, status: 'cancelled' };
      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          alreadyCancelled: false,
          cancelledBookingsCount,
          cancelledWaitlistCount,
          affectedUids: Array.from(affectedUids),
          summary: this.buildSummaryForClass({
            cls: cancelledCls,
            availabilityDoc: {
              id: cleanClassId,
              path: '',
              data: { classId: cleanClassId, confirmedCount: 0, waitlistCount: 0 },
            },
          }),
        },
      };
    });
  }

  public async updateClassSettings(params: {
    classId: string;
    maxCapacity?: number;
    promotionWindowSeconds?: number;
    status?: 'active' | 'cancelled';
    idToken?: string;
    actorUid?: string;
    isStaff?: boolean;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    if (params.status === 'cancelled') {
      return this.cancelEntireClass({
        classId: params.classId,
        idToken: params.idToken,
        actorUid: params.actorUid,
        isStaff: params.isStaff,
      });
    }

    const cleanClassId = assertValidDocId(params.classId, 'classId');
    const { idToken, actorUid, isStaff = false } = params;
    if (!idToken || !actorUid) {
      return {
        statusCode: 401,
        body: { success: false, errorCode: 'AUTH_REQUIRED', error: 'Staff Firebase authorization token required.' },
      };
    }

    return this.withClassLock(cleanClassId, async () => {
      const globalWin = await this.loadGlobalPromotionWindow(idToken);
      const { classesMap } = await this.loadClassesMap(idToken, globalWin);
      const cls = classesMap.get(cleanClassId);
      if (!cls) {
        return { statusCode: 404, body: { success: false, errorCode: 'CLASS_NOT_FOUND', error: 'Class not found.' } };
      }

      const nextCap =
        typeof params.maxCapacity === 'number' && Number.isFinite(params.maxCapacity) && params.maxCapacity >= 1
          ? Math.min(500, Math.floor(params.maxCapacity))
          : cls.maxCapacity;
      const nextWin =
        typeof params.promotionWindowSeconds === 'number' &&
        Number.isFinite(params.promotionWindowSeconds) &&
        params.promotionWindowSeconds >= 1
          ? Math.min(86400, params.promotionWindowSeconds)
          : cls.promotionWindowSeconds;
      const nextStatus: 'active' | 'cancelled' = params.status === 'active' ? 'active' : cls.status;

      const updatedCls: EngineClassConfig = {
        ...cls,
        maxCapacity: nextCap,
        sampleCapacityLabel: `${nextCap} spots`,
        promotionWindowSeconds: nextWin,
        status: nextStatus,
      };
      classesMap.set(cleanClassId, updatedCls);

      const writes: FirestoreCommitWrite[] = [
        buildSetWrite('classSchedule', cleanClassId, {
          id: cleanClassId,
          day: updatedCls.day,
          slotLabel: updatedCls.slotLabel,
          className: updatedCls.className,
          category: updatedCls.category,
          trainerLabel: updatedCls.trainerLabel,
          durationLabel: updatedCls.durationLabel,
          sampleCapacityLabel: updatedCls.sampleCapacityLabel,
          maxCapacity: updatedCls.maxCapacity,
          promotionWindowSeconds: updatedCls.promotionWindowSeconds,
          status: updatedCls.status,
          description: updatedCls.description,
          isSample: updatedCls.isSample,
          publicVisible: updatedCls.publicVisible,
          updatedBy: actorUid,
          updatedAt: SERVER_TIMESTAMP,
        }),
      ];

      let promotedEntries: ClassWaitlistEntry[] = [];
      let finalConfirmedCount = 0;
      let finalWaitlistCount = 0;

      if (isStaff) {
        const [allBookings, availDoc] = await Promise.all([
          this.loadAllBookingsStaff(idToken),
          fsGetDoc<FirestoreClassAvailabilityDoc>('classAvailability', cleanClassId, idToken),
        ]);
        const reconcile = this.buildStaffReconcileAndFifoWrites({
          cls: updatedCls,
          allBookings,
          classesMap,
          availabilityDoc: availDoc,
          nowIso: new Date().toISOString(),
        });
        writes.push(...reconcile.writes);
        promotedEntries = reconcile.promotedEntries;
        finalConfirmedCount = reconcile.finalConfirmedCount;
        finalWaitlistCount = reconcile.finalWaitlistCount;
      }

      try {
        await fsCommit(writes, idToken);
      } catch (err) {
        const mapped = fsErrorToHttp(err);
        return { statusCode: mapped.statusCode, body: { success: false, errorCode: mapped.errorCode, error: mapped.error } };
      }

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          classConfig: updatedCls,
          promotedEntries,
          summary: this.buildSummaryForClass({
            cls: updatedCls,
            availabilityDoc: {
              id: cleanClassId,
              path: '',
              data: {
                classId: cleanClassId,
                confirmedCount: finalConfirmedCount,
                waitlistCount: finalWaitlistCount,
              },
            },
          }),
        },
      };
    });
  }
}

export const classWaitlistEngine = new ClassWaitlistEngine();
