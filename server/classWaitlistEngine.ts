/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import fs from 'fs';
import { SAMPLE_SCHEDULE_SESSIONS, parseScheduleCapacity } from '../src/data/scheduleData.ts';
import type {
  ClassLiveSummary,
  ClassNotificationRecord,
  ClassPromotionHistoryRecord,
  ClassWaitlistEntry,
  ScheduleSession,
} from '../src/types/platform.ts';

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

interface InternalWaitlistEntry extends ClassWaitlistEntry {
  joinedSeq: number;
}

interface PersistedSnapshot {
  globalPromotionWindowSeconds: number;
  seqCounter: number;
  classes: EngineClassConfig[];
  bookings: EngineBookingRecord[];
  waitlistEntries: InternalWaitlistEntry[];
  promotionHistory: ClassPromotionHistoryRecord[];
  notifications: ClassNotificationRecord[];
  idempotencyEntries?: Array<[string, { statusCode: number; body: Record<string, any>; createdAtMs: number }]>;
}

const SNAPSHOT_FILE = '/tmp/gymrev-class-waitlist-state.json';

class ClassWaitlistEngine {
  private classes = new Map<string, EngineClassConfig>();
  private bookings = new Map<string, EngineBookingRecord>();
  private waitlistEntries = new Map<string, InternalWaitlistEntry>();
  private promotionHistory: ClassPromotionHistoryRecord[] = [];
  private notifications = new Map<string, ClassNotificationRecord>(); // keyed by dedupeKey
  private idempotencyStore = new Map<
    string,
    { statusCode: number; body: Record<string, any>; createdAtMs: number }
  >();
  private classLocks = new Map<string, Promise<void>>();
  private globalPromotionWindowSeconds = 900; // 15 minutes default
  private seqCounter = 1;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.seedDefaultClasses();
    this.loadSnapshot();
    this.startExpirySweeper();
  }

  private seedDefaultClasses(): void {
    for (const s of SAMPLE_SCHEDULE_SESSIONS) {
      this.classes.set(s.id, {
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
            : this.globalPromotionWindowSeconds,
        status: s.status === 'cancelled' ? 'cancelled' : 'active',
        description: s.description,
        isSample: s.isSample,
      });
    }
  }

  private loadSnapshot(): void {
    try {
      if (!fs.existsSync(SNAPSHOT_FILE)) return;
      const raw = fs.readFileSync(SNAPSHOT_FILE, 'utf-8');
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<PersistedSnapshot>;
      if (
        typeof data.globalPromotionWindowSeconds === 'number' &&
        data.globalPromotionWindowSeconds > 0
      ) {
        this.globalPromotionWindowSeconds = data.globalPromotionWindowSeconds;
      }
      if (typeof data.seqCounter === 'number' && data.seqCounter > 0) {
        this.seqCounter = data.seqCounter;
      }
      if (Array.isArray(data.classes)) {
        for (const cls of data.classes) {
          if (cls && cls.classId) {
            this.classes.set(cls.classId, cls);
          }
        }
      }
      if (Array.isArray(data.bookings)) {
        for (const b of data.bookings) {
          if (b && b.bookingId) {
            this.bookings.set(b.bookingId, b);
          }
        }
      }
      if (Array.isArray(data.waitlistEntries)) {
        for (const w of data.waitlistEntries) {
          if (w && w.entryId) {
            this.waitlistEntries.set(w.entryId, w);
          }
        }
      }
      if (Array.isArray(data.promotionHistory)) {
        this.promotionHistory = data.promotionHistory.slice(-500);
      }
      if (Array.isArray(data.notifications)) {
        for (const n of data.notifications) {
          if (n && n.dedupeKey) {
            this.notifications.set(n.dedupeKey, n);
          }
        }
      }
      if (Array.isArray(data.idempotencyEntries)) {
        const cutoff = Date.now() - 24 * 3600 * 1000;
        for (const [k, v] of data.idempotencyEntries) {
          if (k && v && typeof v.createdAtMs === 'number' && v.createdAtMs > cutoff) {
            this.idempotencyStore.set(k, v);
          }
        }
      }
    } catch (err) {
      console.warn('[ClassWaitlistEngine] Snapshot load skipped:', err);
    }
  }

  private saveSnapshot(): void {
    try {
      const cutoff = Date.now() - 24 * 3600 * 1000;
      for (const [k, v] of this.idempotencyStore.entries()) {
        if (v.createdAtMs < cutoff) this.idempotencyStore.delete(k);
      }
      const payload: PersistedSnapshot = {
        globalPromotionWindowSeconds: this.globalPromotionWindowSeconds,
        seqCounter: this.seqCounter,
        classes: Array.from(this.classes.values()),
        bookings: Array.from(this.bookings.values()),
        waitlistEntries: Array.from(this.waitlistEntries.values()),
        promotionHistory: this.promotionHistory.slice(-500),
        notifications: Array.from(this.notifications.values()).slice(-1000),
        idempotencyEntries: Array.from(this.idempotencyStore.entries()).slice(-1000),
      };
      fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(payload), 'utf-8');
    } catch {
      // Ignore snapshot write errors in read-only or restricted environments
    }
  }

  private startExpirySweeper(): void {
    if (this.sweepTimer) return;
    this.sweepTimer = setInterval(() => {
      const nowMs = Date.now();
      const expiredClassIds = new Set<string>();
      for (const entry of this.waitlistEntries.values()) {
        if (
          entry.status === 'promoted' &&
          typeof entry.offerExpiresAtMs === 'number' &&
          nowMs > entry.offerExpiresAtMs
        ) {
          expiredClassIds.add(entry.classId);
        }
      }
      for (const classId of expiredClassIds) {
        void this.withClassLock(classId, () => {
          const changed = this.sweepExpiredPromotionsLocked(classId, Date.now());
          if (changed) {
            this.saveSnapshot();
          }
        });
      }
    }, 500);
    if (typeof this.sweepTimer.unref === 'function') {
      this.sweepTimer.unref();
    }
  }

  private async withClassLock<T>(classId: string, fn: () => Promise<T> | T): Promise<T> {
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
    return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  }

  private emitNotification(params: {
    dedupeKey: string;
    uid: string;
    classId: string;
    classTitle: string;
    type: ClassNotificationRecord['type'];
    title: string;
    detail: string;
    priority: ClassNotificationRecord['priority'];
    nowMs: number;
  }): void {
    if (this.notifications.has(params.dedupeKey)) {
      return;
    }
    const record: ClassNotificationRecord = {
      notificationId: this.createId('clsnotif'),
      dedupeKey: params.dedupeKey,
      uid: params.uid,
      classId: params.classId,
      classTitle: params.classTitle,
      type: params.type,
      title: params.title,
      detail: params.detail,
      priority: params.priority,
      createdAtMs: params.nowMs,
      createdAtIso: new Date(params.nowMs).toISOString(),
    };
    this.notifications.set(params.dedupeKey, record);
  }

  private recordHistory(params: {
    promotionId: string;
    classId: string;
    classTitle: string;
    uid: string;
    memberName: string;
    event: ClassPromotionHistoryRecord['event'];
    reason?: string;
    nowMs: number;
  }): void {
    this.promotionHistory.unshift({
      historyId: this.createId('hist'),
      promotionId: params.promotionId,
      classId: params.classId,
      classTitle: params.classTitle,
      uid: params.uid,
      memberName: params.memberName,
      event: params.event,
      reason: params.reason,
      timestampMs: params.nowMs,
      timestampIso: new Date(params.nowMs).toISOString(),
    });
    if (this.promotionHistory.length > 500) {
      this.promotionHistory.length = 500;
    }
  }

  private getConfirmedBookingsForClass(classId: string): EngineBookingRecord[] {
    const list: EngineBookingRecord[] = [];
    for (const b of this.bookings.values()) {
      if (b.classId === classId && b.status === 'booked') {
        list.push(b);
      }
    }
    list.sort((a, b) => a.createdAtMs - b.createdAtMs);
    return list;
  }

  private getActivePromotionsForClass(classId: string): InternalWaitlistEntry[] {
    const list: InternalWaitlistEntry[] = [];
    for (const entry of this.waitlistEntries.values()) {
      if (entry.classId === classId && entry.status === 'promoted') {
        list.push(entry);
      }
    }
    list.sort((a, b) => (a.promotedAtMs || 0) - (b.promotedAtMs || 0));
    return list;
  }

  private getWaitingQueueForClass(classId: string): InternalWaitlistEntry[] {
    const list: InternalWaitlistEntry[] = [];
    for (const entry of this.waitlistEntries.values()) {
      if (entry.classId === classId && entry.status === 'waitlisted') {
        list.push(entry);
      }
    }
    list.sort((a, b) => {
      if (a.joinedAtMs !== b.joinedAtMs) return a.joinedAtMs - b.joinedAtMs;
      return a.joinedSeq - b.joinedSeq;
    });
    return list;
  }

  private recomputeWaitlistPositionsLocked(classId: string, nowMs: number, emitChanges = true): void {
    const queue = this.getWaitingQueueForClass(classId);
    queue.forEach((entry, index) => {
      const nextPos = index + 1;
      const prevPos = entry.waitlistPosition;
      entry.waitlistPosition = nextPos;
      entry.updatedAtIso = new Date(nowMs).toISOString();
      if (emitChanges && prevPos !== null && prevPos !== nextPos) {
        this.emitNotification({
          dedupeKey: `pos_${entry.entryId}_p${nextPos}`,
          uid: entry.uid,
          classId: entry.classId,
          classTitle: entry.classTitle,
          type: 'waitlist_position_changed',
          title: `Waitlist Position Updated: ${entry.classTitle}`,
          detail: `You moved up from #${prevPos} to Waitlist #${nextPos} for ${entry.classTitle} (${entry.dayLabel} · ${entry.slotLabel}).`,
          priority: nextPos === 1 ? 'important' : 'normal',
          nowMs,
        });
      }
    });
  }

  private formatWindowHuman(seconds: number): string {
    if (seconds < 60) {
      return `${seconds}s`;
    }
    const mins = Math.round(seconds / 60);
    return `${mins} min`;
  }

  private promoteNextEligibleLocked(classId: string, nowMs: number): InternalWaitlistEntry[] {
    const cls = this.classes.get(classId);
    if (!cls || cls.status === 'cancelled') {
      return [];
    }

    const promotedNow: InternalWaitlistEntry[] = [];
    const confirmedCount = this.getConfirmedBookingsForClass(classId).length;
    let activePromotedCount = this.getActivePromotionsForClass(classId).length;
    let openSeats = cls.maxCapacity - (confirmedCount + activePromotedCount);

    while (openSeats > 0) {
      const queue = this.getWaitingQueueForClass(classId);
      if (queue.length === 0) break;

      const candidate = queue[0];
      const conflictingSlot = this.hasConflictingSlotBooking(
        classId,
        candidate.uid,
        cls.day,
        cls.slotLabel
      );
      const alreadyHasSeat =
        this.hasActiveBookingForClass(classId, candidate.uid) ||
        this.hasActivePromotionForClass(classId, candidate.uid) ||
        Boolean(conflictingSlot);

      if (!candidate.membershipActive || alreadyHasSeat) {
        candidate.status = 'cancelled';
        candidate.waitlistPosition = null;
        candidate.updatedAtIso = new Date(nowMs).toISOString();
        this.recordHistory({
          promotionId: candidate.promotionId || this.createId('promo_skip'),
          classId,
          classTitle: cls.className,
          uid: candidate.uid,
          memberName: candidate.memberName,
          event: 'skipped_ineligible',
          reason: !candidate.membershipActive
            ? 'Membership inactive or expired at time of promotion'
            : conflictingSlot
            ? `Member already holds another booking/offer on ${cls.day} (${cls.slotLabel})`
            : 'Member already holds an active booking or promotion for this class',
          nowMs,
        });
        continue;
      }

      const promotionId = this.createId('promo');
      const windowSec = cls.promotionWindowSeconds || this.globalPromotionWindowSeconds;
      const expiresAtMs = nowMs + windowSec * 1000;
      const nowIso = new Date(nowMs).toISOString();
      const expiresIso = new Date(expiresAtMs).toISOString();

      candidate.status = 'promoted';
      candidate.waitlistPosition = null;
      candidate.promotionId = promotionId;
      candidate.promotedAtMs = nowMs;
      candidate.promotedAtIso = nowIso;
      candidate.offerExpiresAtMs = expiresAtMs;
      candidate.offerExpiresAtIso = expiresIso;
      candidate.updatedAtIso = nowIso;

      this.recordHistory({
        promotionId,
        classId,
        classTitle: cls.className,
        uid: candidate.uid,
        memberName: candidate.memberName,
        event: 'offered',
        reason: `Automatic promotion from waitlist (window: ${this.formatWindowHuman(windowSec)})`,
        nowMs,
      });

      this.emitNotification({
        dedupeKey: `offer_${promotionId}`,
        uid: candidate.uid,
        classId,
        classTitle: cls.className,
        type: 'seat_offered',
        title: `Seat Offered: ${cls.className}`,
        detail: `A spot opened for ${cls.className} (${cls.day} · ${cls.slotLabel}). Accept within ${this.formatWindowHuman(windowSec)} before the offer expires.`,
        priority: 'urgent',
        nowMs,
      });

      promotedNow.push(candidate);
      activePromotedCount += 1;
      openSeats -= 1;
    }

    this.recomputeWaitlistPositionsLocked(classId, nowMs, true);
    return promotedNow;
  }

  private sweepExpiredPromotionsLocked(classId: string, nowMs: number): boolean {
    const cls = this.classes.get(classId);
    if (!cls) return false;

    const expiredEntries: InternalWaitlistEntry[] = [];
    for (const entry of this.waitlistEntries.values()) {
      if (
        entry.classId === classId &&
        entry.status === 'promoted' &&
        typeof entry.offerExpiresAtMs === 'number' &&
        nowMs > entry.offerExpiresAtMs
      ) {
        expiredEntries.push(entry);
      }
    }

    if (expiredEntries.length === 0) {
      return false;
    }

    expiredEntries.sort((a, b) => (a.offerExpiresAtMs || 0) - (b.offerExpiresAtMs || 0));

    for (const entry of expiredEntries) {
      entry.status = 'expired';
      entry.waitlistPosition = null;
      entry.updatedAtIso = new Date(nowMs).toISOString();
      const promoId = entry.promotionId || this.createId('promo_exp');

      this.recordHistory({
        promotionId: promoId,
        classId,
        classTitle: cls.className,
        uid: entry.uid,
        memberName: entry.memberName,
        event: 'expired',
        reason: 'Acceptance window elapsed without confirmation',
        nowMs,
      });

      this.emitNotification({
        dedupeKey: `exp_${promoId}`,
        uid: entry.uid,
        classId,
        classTitle: cls.className,
        type: 'promotion_expired',
        title: `Seat Offer Expired: ${cls.className}`,
        detail: `Your promoted seat offer for ${cls.className} (${cls.day} · ${cls.slotLabel}) expired and was released to the waitlist.`,
        priority: 'important',
        nowMs,
      });
    }

    this.promoteNextEligibleLocked(classId, nowMs);
    return true;
  }

  private hasActiveBookingForClass(classId: string, uid: string): EngineBookingRecord | undefined {
    for (const b of this.bookings.values()) {
      if (b.classId === classId && b.uid === uid && b.status === 'booked') {
        return b;
      }
    }
    return undefined;
  }

  private hasActiveWaitlistForClass(classId: string, uid: string): InternalWaitlistEntry | undefined {
    for (const w of this.waitlistEntries.values()) {
      if (w.classId === classId && w.uid === uid && w.status === 'waitlisted') {
        return w;
      }
    }
    return undefined;
  }

  private hasActivePromotionForClass(classId: string, uid: string): InternalWaitlistEntry | undefined {
    for (const w of this.waitlistEntries.values()) {
      if (w.classId === classId && w.uid === uid && w.status === 'promoted') {
        return w;
      }
    }
    return undefined;
  }

  private hasConflictingSlotBooking(
    classId: string,
    uid: string,
    dayLabel: string,
    slotLabel: string
  ): { type: 'booking' | 'promotion'; classTitle: string } | undefined {
    const normDay = dayLabel.trim().toLowerCase();
    const normSlot = slotLabel.trim().toLowerCase();
    for (const b of this.bookings.values()) {
      if (
        b.uid === uid &&
        b.classId !== classId &&
        b.status === 'booked' &&
        b.dayLabel.trim().toLowerCase() === normDay &&
        b.slotLabel.trim().toLowerCase() === normSlot
      ) {
        return { type: 'booking', classTitle: b.classTitle };
      }
    }
    for (const w of this.waitlistEntries.values()) {
      if (
        w.uid === uid &&
        w.classId !== classId &&
        w.status === 'promoted' &&
        w.dayLabel.trim().toLowerCase() === normDay &&
        w.slotLabel.trim().toLowerCase() === normSlot
      ) {
        return { type: 'promotion', classTitle: w.classTitle };
      }
    }
    return undefined;
  }

  private buildClassSummary(classId: string): ClassLiveSummary | null {
    const cls = this.classes.get(classId);
    if (!cls) return null;

    const confirmed = this.getConfirmedBookingsForClass(classId);
    const activePromos = this.getActivePromotionsForClass(classId);
    const waiting = this.getWaitingQueueForClass(classId);

    const occupiedCount = confirmed.length + activePromos.length;
    const availableSeats = Math.max(0, cls.maxCapacity - occupiedCount);

    const firstPromo = activePromos[0];

    return {
      classId: cls.classId,
      className: cls.className,
      day: cls.day,
      slotLabel: cls.slotLabel,
      maxCapacity: cls.maxCapacity,
      confirmedCount: confirmed.length,
      reservedPromotionCount: activePromos.length,
      occupiedCount,
      availableSeats,
      waitlistCount: waiting.length,
      isFull: cls.status === 'active' && availableSeats === 0,
      status: cls.status,
      promotionWindowSeconds: cls.promotionWindowSeconds,
      activePromotion: firstPromo
        ? {
            promotionId: firstPromo.promotionId || firstPromo.entryId,
            uid: firstPromo.uid,
            memberName: firstPromo.memberName,
            offerExpiresAtMs: firstPromo.offerExpiresAtMs || 0,
            offerExpiresAtIso: firstPromo.offerExpiresAtIso || '',
          }
        : null,
      waitlistQueue: waiting.map(({ joinedSeq: _seq, ...rest }) => rest),
      confirmedBookings: confirmed.map((b) => ({
        bookingId: b.bookingId,
        uid: b.uid,
        memberName: b.memberName,
        bookedAtIso: b.createdAtIso,
      })),
    };
  }

  public syncSchedule(sessions: ScheduleSession[], externalBookings?: Array<{
    bookingId: string;
    classId?: string;
    uid: string;
    memberName: string;
    classTitle: string;
    dayLabel: string;
    slotLabel: string;
    status: string;
  }>): void {
    const nowMs = Date.now();
    for (const s of sessions) {
      if (!s.id) continue;
      const existing = this.classes.get(s.id);
      const parsedCap = parseScheduleCapacity(s.sampleCapacityLabel, s.maxCapacity);
      if (existing) {
        existing.className = s.className || existing.className;
        existing.day = s.day || existing.day;
        existing.slotLabel = s.slotLabel || existing.slotLabel;
        existing.category = s.category || existing.category;
        existing.trainerLabel = s.trainerLabel || existing.trainerLabel;
        existing.durationLabel = s.durationLabel || existing.durationLabel;
        existing.sampleCapacityLabel = s.sampleCapacityLabel || existing.sampleCapacityLabel;
        if (typeof s.maxCapacity === 'number' && s.maxCapacity > 0) {
          existing.maxCapacity = Math.floor(s.maxCapacity);
        }
        if (typeof s.promotionWindowSeconds === 'number' && s.promotionWindowSeconds > 0) {
          existing.promotionWindowSeconds = Math.floor(s.promotionWindowSeconds);
        }
        if (s.status === 'cancelled' || s.status === 'active') {
          existing.status = s.status;
        }
        existing.description = s.description ?? existing.description;
      } else {
        this.classes.set(s.id, {
          classId: s.id,
          className: s.className,
          day: s.day,
          slotLabel: s.slotLabel,
          category: s.category,
          trainerLabel: s.trainerLabel,
          durationLabel: s.durationLabel,
          sampleCapacityLabel: s.sampleCapacityLabel,
          maxCapacity: parsedCap,
          promotionWindowSeconds:
            typeof s.promotionWindowSeconds === 'number' && s.promotionWindowSeconds > 0
              ? Math.floor(s.promotionWindowSeconds)
              : this.globalPromotionWindowSeconds,
          status: s.status === 'cancelled' ? 'cancelled' : 'active',
          description: s.description || '',
          isSample: Boolean(s.isSample),
        });
      }
    }

    if (Array.isArray(externalBookings)) {
      for (const ext of externalBookings) {
        if (!ext.bookingId || !ext.uid) continue;
        if (this.bookings.has(ext.bookingId)) continue;
        // Resolve classId either directly or via classTitle + dayLabel match
        let resolvedClassId = ext.classId;
        if (!resolvedClassId || !this.classes.has(resolvedClassId)) {
          for (const cls of this.classes.values()) {
            if (
              cls.className === ext.classTitle &&
              (!ext.dayLabel || cls.day === ext.dayLabel)
            ) {
              resolvedClassId = cls.classId;
              break;
            }
          }
        }
        if (!resolvedClassId) continue;
        if (ext.status !== 'booked' && ext.status !== 'cancelled') continue;
        const resolvedCls = this.classes.get(resolvedClassId);
        if (ext.status === 'booked') {
          if (resolvedCls?.status === 'cancelled') continue;
          const summary = this.buildClassSummary(resolvedClassId);
          if (summary && summary.availableSeats <= 0) continue;
          if (this.hasActiveBookingForClass(resolvedClassId, ext.uid)) continue;
        }
        const nowIso = new Date(nowMs).toISOString();
        this.bookings.set(ext.bookingId, {
          bookingId: ext.bookingId,
          classId: resolvedClassId,
          uid: ext.uid,
          memberName: ext.memberName || 'Member',
          classTitle: ext.classTitle,
          dayLabel: ext.dayLabel,
          slotLabel: ext.slotLabel,
          status: ext.status === 'cancelled' ? 'cancelled' : 'booked',
          membershipActive: true,
          createdAtMs: nowMs,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
      }
    }

    this.saveSnapshot();
  }

  public async getState(uid?: string): Promise<{
    serverNowMs: number;
    serverNowIso: string;
    globalPromotionWindowSeconds: number;
    classes: ClassLiveSummary[];
    userBookings: EngineBookingRecord[];
    userWaitlistEntries: ClassWaitlistEntry[];
    userNotifications: ClassNotificationRecord[];
    promotionHistory: ClassPromotionHistoryRecord[];
  }> {
    const classIds = Array.from(this.classes.keys());
    let anyExpired = false;
    for (const classId of classIds) {
      await this.withClassLock(classId, () => {
        if (this.sweepExpiredPromotionsLocked(classId, Date.now())) {
          anyExpired = true;
        }
      });
    }
    if (anyExpired) {
      this.saveSnapshot();
    }

    const summaries: ClassLiveSummary[] = [];
    for (const classId of classIds) {
      const s = this.buildClassSummary(classId);
      if (s) summaries.push(s);
    }

    const userBookings = uid
      ? Array.from(this.bookings.values())
          .filter((b) => b.uid === uid)
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
      : [];

    const userWaitlistEntries = uid
      ? Array.from(this.waitlistEntries.values())
          .filter((w) => w.uid === uid)
          .sort((a, b) => b.joinedAtMs - a.joinedAtMs)
          .map(({ joinedSeq: _seq, ...rest }) => rest)
      : [];

    const userNotifications = uid
      ? Array.from(this.notifications.values())
          .filter((n) => n.uid === uid)
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
      : [];

    return {
      serverNowMs: Date.now(),
      serverNowIso: new Date().toISOString(),
      globalPromotionWindowSeconds: this.globalPromotionWindowSeconds,
      classes: summaries,
      userBookings,
      userWaitlistEntries,
      userNotifications,
      promotionHistory: this.promotionHistory.slice(0, 100),
    };
  }

  public async setGlobalConfig(params: {
    promotionWindowSeconds?: number;
  }): Promise<{ globalPromotionWindowSeconds: number }> {
    if (
      typeof params.promotionWindowSeconds === 'number' &&
      Number.isFinite(params.promotionWindowSeconds) &&
      params.promotionWindowSeconds >= 0.1
    ) {
      this.globalPromotionWindowSeconds = params.promotionWindowSeconds;
      this.saveSnapshot();
    }
    return { globalPromotionWindowSeconds: this.globalPromotionWindowSeconds };
  }

  public async upsertClassForTestOrSchedule(session: ScheduleSession): Promise<EngineClassConfig> {
    return this.withClassLock(session.id, () => {
      const existing = this.classes.get(session.id);
      const maxCap = parseScheduleCapacity(session.sampleCapacityLabel, session.maxCapacity);
      const windowSec =
        typeof session.promotionWindowSeconds === 'number' && session.promotionWindowSeconds > 0
          ? session.promotionWindowSeconds
          : existing?.promotionWindowSeconds || this.globalPromotionWindowSeconds;

      const next: EngineClassConfig = {
        classId: session.id,
        className: session.className,
        day: session.day,
        slotLabel: session.slotLabel,
        category: session.category,
        trainerLabel: session.trainerLabel,
        durationLabel: session.durationLabel,
        sampleCapacityLabel: session.sampleCapacityLabel || `${maxCap} spots`,
        maxCapacity: maxCap,
        promotionWindowSeconds: windowSec,
        status: session.status === 'cancelled' ? 'cancelled' : 'active',
        description: session.description || '',
        isSample: Boolean(session.isSample),
      };
      this.classes.set(session.id, next);
      if (next.status === 'active') {
        this.promoteNextEligibleLocked(session.id, Date.now());
      }
      this.saveSnapshot();
      return next;
    });
  }

  public async deleteClass(classId: string): Promise<void> {
    await this.withClassLock(classId, () => {
      this.classes.delete(classId);
      for (const [bId, b] of this.bookings.entries()) {
        if (b.classId === classId) this.bookings.delete(bId);
      }
      for (const [wId, w] of this.waitlistEntries.entries()) {
        if (w.classId === classId) this.waitlistEntries.delete(wId);
      }
      this.promotionHistory = this.promotionHistory.filter((h) => h.classId !== classId);
      for (const [k, n] of this.notifications.entries()) {
        if (n.classId === classId) this.notifications.delete(k);
      }
      this.saveSnapshot();
    });
  }

  public getBookingOwnerUid(bookingId: string): string | undefined {
    return this.bookings.get(bookingId)?.uid;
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
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const {
      classId,
      uid,
      memberName,
      isVerified = true,
      membershipActive,
      bookingId,
      joinWaitlistIfFull,
      idempotencyKey,
    } = params;

    return this.withClassLock(classId, () => {
      const nowMs = Date.now();
      this.sweepExpiredPromotionsLocked(classId, nowMs);

      const idemKey = idempotencyKey ? `book:${classId}:${uid}:${idempotencyKey}` : '';
      if (idemKey && this.idempotencyStore.has(idemKey)) {
        const cached = this.idempotencyStore.get(idemKey)!;
        return {
          statusCode: cached.statusCode,
          body: { ...cached.body, idempotentReplay: true },
        };
      }

      const cls = this.classes.get(classId);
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

      if (this.hasActiveBookingForClass(classId, uid)) {
        return {
          statusCode: 409,
          body: { success: false, errorCode: 'ALREADY_BOOKED', error: 'You already have a confirmed booking for this class.' },
        };
      }
      if (this.hasActivePromotionForClass(classId, uid)) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'ALREADY_PROMOTED',
            error: 'A seat has already been offered to you from the waitlist. Please accept your promotion offer.',
          },
        };
      }
      if (this.hasActiveWaitlistForClass(classId, uid)) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'ALREADY_WAITLISTED',
            error: 'You are already on the waitlist for this class.',
          },
        };
      }
      const conflict = this.hasConflictingSlotBooking(classId, uid, cls.day, cls.slotLabel);
      if (conflict) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'TIME_SLOT_CONFLICT',
            error: `You already have another ${conflict.type === 'booking' ? 'confirmed booking' : 'seat promotion offer'} (${conflict.classTitle}) at ${cls.day} · ${cls.slotLabel}.`,
          },
        };
      }

      const confirmedCount = this.getConfirmedBookingsForClass(classId).length;
      const promotedCount = this.getActivePromotionsForClass(classId).length;
      const occupiedCount = confirmedCount + promotedCount;

      if (occupiedCount >= cls.maxCapacity) {
        if (joinWaitlistIfFull) {
          return this.joinWaitlistLocked({ classId, uid, memberName, isVerified, membershipActive, nowMs });
        }
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'CLASS_FULL',
            error: `${cls.className} has reached maximum capacity (${cls.maxCapacity}/${cls.maxCapacity}). Join the waitlist to be promoted automatically if a spot opens.`,
            summary: this.buildClassSummary(classId),
          },
        };
      }

      const finalBookingId = bookingId || this.createId('bkg');
      const nowIso = new Date(nowMs).toISOString();
      const record: EngineBookingRecord = {
        bookingId: finalBookingId,
        classId,
        uid,
        memberName: memberName.trim() || 'Gym Member',
        classTitle: cls.className,
        dayLabel: cls.day,
        slotLabel: cls.slotLabel,
        status: 'booked',
        membershipActive,
        createdAtMs: nowMs,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      this.bookings.set(finalBookingId, record);

      const body = {
        success: true,
        status: 'booked',
        booking: record,
        summary: this.buildClassSummary(classId),
      };
      if (idemKey) {
        this.idempotencyStore.set(idemKey, { statusCode: 200, body, createdAtMs: nowMs });
      }
      this.saveSnapshot();

      return {
        statusCode: 200,
        body,
      };
    });
  }

  private joinWaitlistLocked(params: {
    classId: string;
    uid: string;
    memberName: string;
    isVerified: boolean;
    membershipActive: boolean;
    nowMs: number;
  }): { statusCode: number; body: Record<string, any> } {
    const { classId, uid, memberName, isVerified, membershipActive, nowMs } = params;
    const cls = this.classes.get(classId);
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
    if (this.hasActiveBookingForClass(classId, uid)) {
      return {
        statusCode: 409,
        body: { success: false, errorCode: 'ALREADY_BOOKED', error: 'You already have a confirmed booking for this class.' },
      };
    }
    if (this.hasActivePromotionForClass(classId, uid)) {
      return {
        statusCode: 409,
        body: { success: false, errorCode: 'ALREADY_PROMOTED', error: 'You already have an active seat promotion offer for this class.' },
      };
    }
    if (this.hasActiveWaitlistForClass(classId, uid)) {
      return {
        statusCode: 409,
        body: { success: false, errorCode: 'ALREADY_WAITLISTED', error: 'Duplicate waitlist entries are not allowed for the same class.' },
      };
    }
    const slotConflict = this.hasConflictingSlotBooking(classId, uid, cls.day, cls.slotLabel);
    if (slotConflict) {
      return {
        statusCode: 409,
        body: {
          success: false,
          errorCode: 'TIME_SLOT_CONFLICT',
          error: `You already hold another ${slotConflict.type === 'booking' ? 'confirmed booking' : 'seat offer'} (${slotConflict.classTitle}) on ${cls.day} · ${cls.slotLabel}.`,
        },
      };
    }

    const confirmedCount = this.getConfirmedBookingsForClass(classId).length;
    const promotedCount = this.getActivePromotionsForClass(classId).length;
    if (confirmedCount + promotedCount < cls.maxCapacity) {
      return {
        statusCode: 409,
        body: {
          success: false,
          errorCode: 'SEATS_AVAILABLE',
          error: 'Seats are currently available for this class—please reserve directly.',
          summary: this.buildClassSummary(classId),
        },
      };
    }

    const currentQueue = this.getWaitingQueueForClass(classId);
    const nextPosition = currentQueue.length + 1;
    const entryId = this.createId('wl');
    const nowIso = new Date(nowMs).toISOString();

    const entry: InternalWaitlistEntry = {
      entryId,
      classId,
      classTitle: cls.className,
      dayLabel: cls.day,
      slotLabel: cls.slotLabel,
      uid,
      memberName: memberName.trim() || 'Gym Member',
      membershipActive,
      status: 'waitlisted',
      waitlistPosition: nextPosition,
      joinedAtMs: nowMs,
      joinedAtIso: nowIso,
      updatedAtIso: nowIso,
      joinedSeq: this.seqCounter++,
    };

    this.waitlistEntries.set(entryId, entry);

    this.emitNotification({
      dedupeKey: `joined_${entryId}`,
      uid,
      classId,
      classTitle: cls.className,
      type: 'waitlist_joined',
      title: `Joined Waitlist: ${cls.className}`,
      detail: `You are Waitlist #${nextPosition} for ${cls.className} (${cls.day} · ${cls.slotLabel}). You will be automatically promoted if a seat opens.`,
      priority: 'normal',
      nowMs,
    });

    this.saveSnapshot();
    const { joinedSeq: _seq, ...publicEntry } = entry;
    return {
      statusCode: 200,
      body: {
        success: true,
        status: 'waitlisted',
        waitlistEntry: publicEntry,
        summary: this.buildClassSummary(classId),
      },
    };
  }

  public async joinWaitlist(params: {
    classId: string;
    uid: string;
    memberName: string;
    isVerified?: boolean;
    membershipActive: boolean;
    idempotencyKey?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    return this.withClassLock(params.classId, () => {
      const nowMs = Date.now();
      this.sweepExpiredPromotionsLocked(params.classId, nowMs);

      const idemKey = params.idempotencyKey
        ? `wl_join:${params.classId}:${params.uid}:${params.idempotencyKey}`
        : '';
      if (idemKey && this.idempotencyStore.has(idemKey)) {
        const cached = this.idempotencyStore.get(idemKey)!;
        return {
          statusCode: cached.statusCode,
          body: { ...cached.body, idempotentReplay: true },
        };
      }

      const outcome = this.joinWaitlistLocked({
        classId: params.classId,
        uid: params.uid,
        memberName: params.memberName,
        isVerified: params.isVerified !== false,
        membershipActive: params.membershipActive,
        nowMs,
      });
      if (idemKey && outcome.statusCode === 200) {
        this.idempotencyStore.set(idemKey, {
          statusCode: outcome.statusCode,
          body: outcome.body,
          createdAtMs: nowMs,
        });
        this.saveSnapshot();
      }
      return outcome;
    });
  }

  public async leaveWaitlist(params: {
    classId: string;
    uid: string;
    entryId?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    return this.withClassLock(params.classId, () => {
      const nowMs = Date.now();
      this.sweepExpiredPromotionsLocked(params.classId, nowMs);

      let target: InternalWaitlistEntry | undefined;
      if (params.entryId && this.waitlistEntries.has(params.entryId)) {
        const candidate = this.waitlistEntries.get(params.entryId)!;
        if (candidate.classId === params.classId && candidate.uid === params.uid) {
          target = candidate;
        }
      } else {
        target =
          this.hasActivePromotionForClass(params.classId, params.uid) ||
          this.hasActiveWaitlistForClass(params.classId, params.uid);
      }

      if (!target || (target.status !== 'waitlisted' && target.status !== 'promoted')) {
        return {
          statusCode: 200,
          body: {
            success: true,
            alreadyLeft: true,
            summary: this.buildClassSummary(params.classId),
          },
        };
      }

      const wasPromoted = target.status === 'promoted';
      target.status = 'left';
      target.waitlistPosition = null;
      target.updatedAtIso = new Date(nowMs).toISOString();

      let promotedNext: ClassWaitlistEntry[] = [];
      if (wasPromoted) {
        const cls = this.classes.get(params.classId);
        this.recordHistory({
          promotionId: target.promotionId || this.createId('promo_left'),
          classId: params.classId,
          classTitle: cls?.className || target.classTitle,
          uid: target.uid,
          memberName: target.memberName,
          event: 'left_while_promoted',
          reason: 'Member left waitlist during active promotion offer; seat released to queue',
          nowMs,
        });
        promotedNext = this.promoteNextEligibleLocked(params.classId, nowMs).map(
          ({ joinedSeq: _s, ...rest }) => rest
        );
      } else {
        this.recomputeWaitlistPositionsLocked(params.classId, nowMs, true);
      }

      this.saveSnapshot();
      const { joinedSeq: _seq, ...publicTarget } = target;
      return {
        statusCode: 200,
        body: {
          success: true,
          wasPromoted,
          waitlistEntry: publicTarget,
          promotedEntries: promotedNext,
          summary: this.buildClassSummary(params.classId),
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
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    let targetBooking: EngineBookingRecord | undefined;
    if (params.bookingId && this.bookings.has(params.bookingId)) {
      targetBooking = this.bookings.get(params.bookingId);
    } else if (params.classId && params.uid) {
      for (const b of this.bookings.values()) {
        if (b.classId === params.classId && b.uid === params.uid && b.status === 'booked') {
          targetBooking = b;
          break;
        }
      }
    }

    if (!targetBooking) {
      return {
        statusCode: 404,
        body: { success: false, errorCode: 'BOOKING_NOT_FOUND', error: 'Booking record not found.' },
      };
    }

    const classId = targetBooking.classId;
    return this.withClassLock(classId, () => {
      const nowMs = Date.now();
      this.sweepExpiredPromotionsLocked(classId, nowMs);

      const booking = this.bookings.get(targetBooking!.bookingId)!;
      if (params.cancelledBy === 'member' && params.uid && booking.uid !== params.uid) {
        return {
          statusCode: 403,
          body: { success: false, errorCode: 'FORBIDDEN', error: 'Cannot cancel another member booking.' },
        };
      }

      const idemKey = params.idempotencyKey ? `cancel:${booking.bookingId}:${params.idempotencyKey}` : '';
      if (idemKey && this.idempotencyStore.has(idemKey)) {
        const cached = this.idempotencyStore.get(idemKey)!;
        return {
          statusCode: cached.statusCode,
          body: { ...cached.body, alreadyCancelled: true, idempotentReplay: true },
        };
      }

      if (booking.status === 'cancelled') {
        return {
          statusCode: 200,
          body: {
            success: true,
            alreadyCancelled: true,
            booking,
            promotedEntries: [],
            summary: this.buildClassSummary(classId),
          },
        };
      }

      booking.status = 'cancelled';
      booking.updatedAtIso = new Date(nowMs).toISOString();

      const promoted = this.promoteNextEligibleLocked(classId, nowMs).map(
        ({ joinedSeq: _s, ...rest }) => rest
      );

      const body = {
        success: true,
        alreadyCancelled: false,
        booking,
        promotedEntries: promoted,
        summary: this.buildClassSummary(classId),
      };
      if (idemKey) {
        this.idempotencyStore.set(idemKey, { statusCode: 200, body, createdAtMs: nowMs });
      }
      this.saveSnapshot();
      return {
        statusCode: 200,
        body,
      };
    });
  }

  public async acceptPromotion(params: {
    classId: string;
    uid: string;
    promotionId?: string;
    membershipActive?: boolean;
    idempotencyKey?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    return this.withClassLock(params.classId, () => {
      const nowMs = Date.now();
      const idemKey = params.idempotencyKey
        ? `accept_promo:${params.classId}:${params.uid}:${params.idempotencyKey}`
        : '';
      if (idemKey && this.idempotencyStore.has(idemKey)) {
        const cached = this.idempotencyStore.get(idemKey)!;
        return {
          statusCode: cached.statusCode,
          body: { ...cached.body, idempotentReplay: true },
        };
      }

      const cls = this.classes.get(params.classId);
      if (!cls) {
        return { statusCode: 404, body: { success: false, errorCode: 'CLASS_NOT_FOUND', error: 'Class not found.' } };
      }

      // Locate member's promoted or recently expired offer first
      let target: InternalWaitlistEntry | undefined;
      for (const w of this.waitlistEntries.values()) {
        if (w.classId !== params.classId || w.uid !== params.uid) continue;
        if (params.promotionId && w.promotionId === params.promotionId) {
          target = w;
          break;
        }
        if (w.status === 'promoted') {
          target = w;
          break;
        }
      }

      // Also check if already expired by sweeper
      if (!target) {
        const recentExpired = Array.from(this.waitlistEntries.values())
          .filter(
            (w) =>
              w.classId === params.classId &&
              w.uid === params.uid &&
              w.status === 'expired'
          )
          .sort((a, b) => (b.offerExpiresAtMs || 0) - (a.offerExpiresAtMs || 0))[0];
        if (recentExpired) {
          return {
            statusCode: 410,
            body: {
              success: false,
              errorCode: 'PROMOTION_EXPIRED',
              error: 'Your promotion offer expired before acceptance. The seat was released to the waitlist.',
              summary: this.buildClassSummary(params.classId),
            },
          };
        }
        return {
          statusCode: 404,
          body: { success: false, errorCode: 'PROMOTION_NOT_FOUND', error: 'No active promotion offer found.' },
        };
      }

      // Server-side time validation
      if (
        target.status === 'promoted' &&
        typeof target.offerExpiresAtMs === 'number' &&
        nowMs > target.offerExpiresAtMs
      ) {
        this.sweepExpiredPromotionsLocked(params.classId, nowMs);
        this.saveSnapshot();
        return {
          statusCode: 410,
          body: {
            success: false,
            errorCode: 'PROMOTION_EXPIRED',
            error: 'Your promotion offer expired (server time check). The seat has been offered to the next member.',
            summary: this.buildClassSummary(params.classId),
          },
        };
      }

      if (target.status === 'expired') {
        return {
          statusCode: 410,
          body: {
            success: false,
            errorCode: 'PROMOTION_EXPIRED',
            error: 'Your promotion offer has already expired.',
            summary: this.buildClassSummary(params.classId),
          },
        };
      }

      if (target.status !== 'promoted') {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'INVALID_PROMOTION_STATE',
            error: `Promotion offer is no longer active (status: ${target.status}).`,
          },
        };
      }

      if (cls.status === 'cancelled') {
        target.status = 'cancelled';
        target.updatedAtIso = new Date(nowMs).toISOString();
        this.saveSnapshot();
        return {
          statusCode: 409,
          body: { success: false, errorCode: 'CLASS_CANCELLED', error: 'Class has been cancelled by staff.' },
        };
      }

      const activeMembership =
        typeof params.membershipActive === 'boolean' ? params.membershipActive : target.membershipActive;
      if (!activeMembership) {
        target.membershipActive = false;
        target.status = 'cancelled';
        target.updatedAtIso = new Date(nowMs).toISOString();
        this.recordHistory({
          promotionId: target.promotionId || target.entryId,
          classId: params.classId,
          classTitle: cls.className,
          uid: target.uid,
          memberName: target.memberName,
          event: 'skipped_ineligible',
          reason: 'Membership became inactive before accepting promoted seat',
          nowMs,
        });
        this.promoteNextEligibleLocked(params.classId, nowMs);
        this.saveSnapshot();
        return {
          statusCode: 403,
          body: {
            success: false,
            errorCode: 'MEMBERSHIP_INACTIVE',
            error: 'Active membership is required to accept a promoted seat.',
          },
        };
      }

      const acceptConflict = this.hasConflictingSlotBooking(
        params.classId,
        target.uid,
        cls.day,
        cls.slotLabel
      );
      if (acceptConflict) {
        target.status = 'cancelled';
        target.waitlistPosition = null;
        target.updatedAtIso = new Date(nowMs).toISOString();
        this.recordHistory({
          promotionId: target.promotionId || target.entryId,
          classId: params.classId,
          classTitle: cls.className,
          uid: target.uid,
          memberName: target.memberName,
          event: 'skipped_ineligible',
          reason: `Member booked conflicting class (${acceptConflict.classTitle}) before accepting`,
          nowMs,
        });
        this.promoteNextEligibleLocked(params.classId, nowMs);
        this.saveSnapshot();
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'TIME_SLOT_CONFLICT',
            error: `You already hold another booking (${acceptConflict.classTitle}) at ${cls.day} · ${cls.slotLabel}. Seat released to next waitlisted member.`,
          },
        };
      }

      const nowIso = new Date(nowMs).toISOString();
      const promoId = target.promotionId || target.entryId;
      target.status = 'accepted';
      target.waitlistPosition = null;
      target.updatedAtIso = nowIso;

      const bookingId = this.createId('bkg');
      const booking: EngineBookingRecord = {
        bookingId,
        classId: params.classId,
        uid: target.uid,
        memberName: target.memberName,
        classTitle: cls.className,
        dayLabel: cls.day,
        slotLabel: cls.slotLabel,
        status: 'booked',
        membershipActive: true,
        createdAtMs: nowMs,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      this.bookings.set(bookingId, booking);

      this.recordHistory({
        promotionId: promoId,
        classId: params.classId,
        classTitle: cls.className,
        uid: target.uid,
        memberName: target.memberName,
        event: 'accepted',
        reason: 'Member accepted promoted seat within acceptance window',
        nowMs,
      });

      this.emitNotification({
        dedupeKey: `acc_${promoId}`,
        uid: target.uid,
        classId: params.classId,
        classTitle: cls.className,
        type: 'promotion_accepted',
        title: `Seat Confirmed: ${cls.className}`,
        detail: `Your promoted seat for ${cls.className} (${cls.day} · ${cls.slotLabel}) is now confirmed.`,
        priority: 'important',
        nowMs,
      });

      const body = {
        success: true,
        status: 'booked',
        booking,
        summary: this.buildClassSummary(params.classId),
      };
      if (idemKey) {
        this.idempotencyStore.set(idemKey, { statusCode: 200, body, createdAtMs: nowMs });
      }
      this.saveSnapshot();
      return {
        statusCode: 200,
        body,
      };
    });
  }

  public async declinePromotion(params: {
    classId: string;
    uid: string;
    promotionId?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    return this.withClassLock(params.classId, () => {
      const nowMs = Date.now();
      this.sweepExpiredPromotionsLocked(params.classId, nowMs);

      const target = this.hasActivePromotionForClass(params.classId, params.uid);
      if (!target) {
        return {
          statusCode: 404,
          body: {
            success: false,
            errorCode: 'PROMOTION_NOT_FOUND',
            error: 'No active promotion offer found (it may have expired).',
            summary: this.buildClassSummary(params.classId),
          },
        };
      }

      const cls = this.classes.get(params.classId);
      target.status = 'declined';
      target.waitlistPosition = null;
      target.updatedAtIso = new Date(nowMs).toISOString();

      this.recordHistory({
        promotionId: target.promotionId || target.entryId,
        classId: params.classId,
        classTitle: cls?.className || target.classTitle,
        uid: target.uid,
        memberName: target.memberName,
        event: 'declined',
        reason: 'Member declined promoted seat offer',
        nowMs,
      });

      const promotedNext = this.promoteNextEligibleLocked(params.classId, nowMs).map(
        ({ joinedSeq: _s, ...rest }) => rest
      );
      this.saveSnapshot();

      return {
        statusCode: 200,
        body: {
          success: true,
          promotedEntries: promotedNext,
          summary: this.buildClassSummary(params.classId),
        },
      };
    });
  }

  public async cancelEntireClass(params: {
    classId: string;
    reason?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    return this.withClassLock(params.classId, () => {
      const nowMs = Date.now();
      this.sweepExpiredPromotionsLocked(params.classId, nowMs);

      const cls = this.classes.get(params.classId);
      if (!cls) {
        return { statusCode: 404, body: { success: false, errorCode: 'CLASS_NOT_FOUND', error: 'Class not found.' } };
      }
      if (cls.status === 'cancelled') {
        return {
          statusCode: 200,
          body: {
            success: true,
            alreadyCancelled: true,
            affectedUids: [],
            summary: this.buildClassSummary(params.classId),
          },
        };
      }

      const nowIso = new Date(nowMs).toISOString();
      cls.status = 'cancelled';
      const affectedUids = new Set<string>();
      let cancelledBookingsCount = 0;
      let cancelledWaitlistCount = 0;

      for (const b of this.bookings.values()) {
        if (b.classId === params.classId && b.status === 'booked') {
          b.status = 'cancelled';
          b.updatedAtIso = nowIso;
          affectedUids.add(b.uid);
          cancelledBookingsCount += 1;
        }
      }

      for (const w of this.waitlistEntries.values()) {
        if (w.classId === params.classId && (w.status === 'waitlisted' || w.status === 'promoted')) {
          const prevStatus = w.status;
          w.status = 'cancelled';
          w.waitlistPosition = null;
          w.updatedAtIso = nowIso;
          affectedUids.add(w.uid);
          cancelledWaitlistCount += 1;
          if (prevStatus === 'promoted') {
            this.recordHistory({
              promotionId: w.promotionId || w.entryId,
              classId: params.classId,
              classTitle: cls.className,
              uid: w.uid,
              memberName: w.memberName,
              event: 'class_cancelled',
              reason: params.reason || 'Entire class cancelled by staff',
              nowMs,
            });
          }
        }
      }

      if (cancelledBookingsCount === 0 && cancelledWaitlistCount === 0) {
        this.recordHistory({
          promotionId: this.createId('cls_cancel'),
          classId: params.classId,
          classTitle: cls.className,
          uid: 'staff',
          memberName: 'All Schedule',
          event: 'class_cancelled',
          reason: params.reason || 'Entire class cancelled by staff',
          nowMs,
        });
      } else if (
        !Array.from(this.waitlistEntries.values()).some(
          (w) => w.classId === params.classId && w.updatedAtIso === nowIso && w.promotionId
        )
      ) {
        this.recordHistory({
          promotionId: this.createId('cls_cancel'),
          classId: params.classId,
          classTitle: cls.className,
          uid: 'staff',
          memberName: `${cancelledBookingsCount} booked, ${cancelledWaitlistCount} waitlisted`,
          event: 'class_cancelled',
          reason: params.reason || 'Entire class cancelled by staff',
          nowMs,
        });
      }

      const cancelEventToken = nowMs.toString(36);
      for (const uid of affectedUids) {
        this.emitNotification({
          dedupeKey: `cls_cancel_${params.classId}_${uid}_${cancelEventToken}`,
          uid,
          classId: params.classId,
          classTitle: cls.className,
          type: 'class_cancelled',
          title: `Class Cancelled: ${cls.className}`,
          detail: `${cls.className} (${cls.day} · ${cls.slotLabel}) was cancelled by club staff.${params.reason ? ` Note: ${params.reason}` : ''}`,
          priority: 'urgent',
          nowMs,
        });
      }

      this.saveSnapshot();
      return {
        statusCode: 200,
        body: {
          success: true,
          alreadyCancelled: false,
          cancelledBookingsCount,
          cancelledWaitlistCount,
          affectedUids: Array.from(affectedUids),
          summary: this.buildClassSummary(params.classId),
        },
      };
    });
  }

  public async updateClassSettings(params: {
    classId: string;
    maxCapacity?: number;
    promotionWindowSeconds?: number;
    status?: 'active' | 'cancelled';
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    if (params.status === 'cancelled') {
      return this.cancelEntireClass({ classId: params.classId });
    }

    return this.withClassLock(params.classId, () => {
      const nowMs = Date.now();
      this.sweepExpiredPromotionsLocked(params.classId, nowMs);

      const cls = this.classes.get(params.classId);
      if (!cls) {
        return { statusCode: 404, body: { success: false, errorCode: 'CLASS_NOT_FOUND', error: 'Class not found.' } };
      }

      if (typeof params.maxCapacity === 'number' && Number.isFinite(params.maxCapacity) && params.maxCapacity >= 1) {
        cls.maxCapacity = Math.floor(params.maxCapacity);
        cls.sampleCapacityLabel = `${cls.maxCapacity} spots`;
      }
      if (
        typeof params.promotionWindowSeconds === 'number' &&
        Number.isFinite(params.promotionWindowSeconds) &&
        params.promotionWindowSeconds >= 0.1
      ) {
        cls.promotionWindowSeconds = params.promotionWindowSeconds;
      }
      if (params.status === 'active') {
        cls.status = 'active';
      }

      const promoted = this.promoteNextEligibleLocked(params.classId, nowMs).map(
        ({ joinedSeq: _s, ...rest }) => rest
      );
      this.saveSnapshot();

      return {
        statusCode: 200,
        body: {
          success: true,
          classConfig: cls,
          promotedEntries: promoted,
          summary: this.buildClassSummary(params.classId),
        },
      };
    });
  }
}

export const classWaitlistEngine = new ClassWaitlistEngine();
