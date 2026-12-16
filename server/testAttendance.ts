/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import {
  DEFAULT_GYM_TIMEZONE,
  addDaysToIsoDate,
  computeRenewalWindowFromMembershipDoc,
  daysRemainingUntilExpiry,
  formatIsoDateInTimezone,
  inferPlanDurationDays,
  parseIsoDateToEndOfDayMs,
} from './membershipUtils.ts';
import {
  buildSetWrite,
  fromFirestoreValue,
  isValidFirestoreDocId,
  toFirestoreValue,
} from './firestoreRest.ts';
import {
  buildUpiPaymentUri,
  createDirectUpiOrderPersistent,
  deterministicShortHash,
  isValidUpiId,
  isValidUpiUtr,
  makeReceiptNumber,
  normalizePaymentReferenceKey,
  recordOfflinePaymentPersistent,
  submitUpiPaymentProofPersistent,
} from './paymentStore.ts';
import { membershipLifecycleEngine } from './membershipLifecycleEngine.ts';
import { classWaitlistEngine } from './classWaitlistEngine.ts';

async function runTest() {
  console.log('[Test] Starting GYM REVOLUTION persistent backend verification...');

  // 1. Timezone & ISO membership date arithmetic (Asia/Kolkata)
  const sampleUtcMs = Date.UTC(2026, 4, 15, 20, 0, 0); // 2026-05-16 01:30 IST
  const istDate = formatIsoDateInTimezone(sampleUtcMs, DEFAULT_GYM_TIMEZONE);
  assert.equal(istDate, '2026-05-16', 'IST rollover across UTC midnight must map to 2026-05-16');

  const endOfDayMs = parseIsoDateToEndOfDayMs('2026-05-16', DEFAULT_GYM_TIMEZONE);
  const startOfDayNextMs = Date.UTC(2026, 4, 16, 18, 30, 0, 0); // 2026-05-17 00:00:00 IST
  assert.ok(endOfDayMs < startOfDayNextMs && startOfDayNextMs - endOfDayMs <= 1000);
  assert.equal(addDaysToIsoDate('2026-02-28', 1), '2026-03-01');
  assert.equal(daysRemainingUntilExpiry('2026-05-20', sampleUtcMs, DEFAULT_GYM_TIMEZONE), 4);

  // 2. Plan inference & active pass extension preserves remaining days
  assert.equal(inferPlanDurationDays('plan-monthly'), 30);
  assert.equal(inferPlanDurationDays('plan-annual'), 365);
  assert.equal(inferPlanDurationDays('custom-plan', '6 Months', undefined), 180);

  const renewalFromActive = computeRenewalWindowFromMembershipDoc({
    existingDoc: {
      status: 'active',
      startDateIso: '2026-05-01',
      expiryDateIso: '2026-06-10',
      expiryAtMs: parseIsoDateToEndOfDayMs('2026-06-10', DEFAULT_GYM_TIMEZONE),
      timezone: DEFAULT_GYM_TIMEZONE,
    },
    planId: 'plan-monthly',
    nowMs: sampleUtcMs,
  });
  assert.equal(renewalFromActive.preservedRemainingDays, true);
  assert.equal(renewalFromActive.startDateIso, '2026-05-01');
  assert.equal(renewalFromActive.expiryDateIso, '2026-07-10');

  const renewalFromExpired = computeRenewalWindowFromMembershipDoc({
    existingDoc: {
      status: 'expired',
      startDateIso: '2026-01-01',
      expiryDateIso: '2026-02-01',
      expiryAtMs: parseIsoDateToEndOfDayMs('2026-02-01', DEFAULT_GYM_TIMEZONE),
      timezone: DEFAULT_GYM_TIMEZONE,
    },
    planId: 'plan-monthly',
    nowMs: sampleUtcMs,
  });
  assert.equal(renewalFromExpired.preservedRemainingDays, false);
  assert.equal(renewalFromExpired.startDateIso, '2026-05-16');
  assert.equal(renewalFromExpired.expiryDateIso, '2026-06-15');

  // 3. Payment normalization, deterministic idempotency keys & Firestore REST value roundtrip
  assert.equal(normalizePaymentReferenceKey(' UPI / TXN-9081 '), 'upitxn9081');
  assert.equal(deterministicShortHash('seed_abc'), deterministicShortHash('seed_abc'));
  assert.match(makeReceiptNumber('ord_12345'), /^REC-/);
  assert.equal(isValidFirestoreDocId('ord_12345-ABC'), true);
  assert.equal(isValidFirestoreDocId('bad/doc'), false);
  assert.equal(isValidUpiId('gymrevolution@icici'), true);
  assert.equal(isValidUpiId('invalid-upi'), false);
  assert.equal(isValidUpiUtr('412345678901'), true);
  assert.equal(isValidUpiUtr('12'), false);
  const sampleUpiUri = buildUpiPaymentUri({
    upiId: 'gymrevolution@icici',
    beneficiaryName: 'GYM REVOLUTION',
    amountInr: 2000,
    transactionRef: 'GRTEST123456',
    description: 'Monthly Pass',
  });
  assert.ok(sampleUpiUri.startsWith('upi://pay?pa=gymrevolution%40icici'));
  assert.ok(sampleUpiUri.includes('am=2000.00&cu=INR'));

  const roundtrip = fromFirestoreValue(
    toFirestoreValue({
      uid: 'u_123',
      amount: 5999,
      active: true,
      tags: ['annual', 'verified'],
    })
  );
  assert.deepEqual(roundtrip, {
    uid: 'u_123',
    amount: 5999,
    active: true,
    tags: ['annual', 'verified'],
  });
  const setWrite = buildSetWrite('membershipOrders', 'ord_test_1', {
    orderId: 'ord_test_1',
    amountInr: 2000,
  });
  assert.ok(setWrite.update?.name.endsWith('/documents/membershipOrders/ord_test_1'));

  // 4. Fail-closed verification: all persistent engines require verified Firebase ID token
  const createOrderNoToken = await createDirectUpiOrderPersistent({
    actor: {
      uid: 'member_1',
      emailVerified: true,
      role: 'member',
      authSource: 'session_context',
      email: 'member1@example.com',
      idToken: '',
    },
    uid: 'member_1',
    memberName: 'Member One',
    memberContact: 'member1@example.com',
    planId: 'plan-monthly',
    paymentMethod: 'upi',
  });
  assert.equal(createOrderNoToken.statusCode, 401);

  const submitUtrNoToken = await submitUpiPaymentProofPersistent({
    actor: {
      uid: 'member_1',
      emailVerified: true,
      role: 'member',
      authSource: 'session_context',
      email: 'member1@example.com',
      idToken: '',
    },
    orderId: 'ord_1',
    referenceNumber: '412345678901',
  });
  assert.equal(submitUtrNoToken.statusCode, 401);

  const offlineNoToken = await recordOfflinePaymentPersistent({
    actor: {
      uid: 'owner_1',
      emailVerified: true,
      role: 'owner',
      authSource: 'session_context',
      email: 'owner@example.com',
      idToken: '',
    },
    actorName: 'Owner',
    uid: 'member_1',
    memberName: 'Member One',
    planId: 'plan-monthly',
    planName: 'Monthly Membership',
    durationLabel: '1 Month Term',
    priceDisplay: '₹2,000',
    amountInr: 2000,
    paymentMethod: 'cash',
    paymentDateIso: '2026-05-16',
    referenceNumber: 'CASH-101',
  });
  assert.equal(offlineNoToken.statusCode, 401);

  const attCheckInNoToken = await membershipLifecycleEngine.performMemberAttendanceCheckIn({
    targetUid: 'member_1',
    memberName: 'Member One',
    checkInMethod: 'reception_qr',
    actorUid: 'member_1',
    actorRole: 'member',
  });
  assert.equal(attCheckInNoToken.statusCode, 401);
  assert.equal(attCheckInNoToken.body.errorCode, 'AUTH_REQUIRED');

  const attDepartureNoToken = await membershipLifecycleEngine.performMemberDeparture({
    targetUid: 'member_1',
    recordId: 'att_1',
    departureMethod: 'member_dashboard',
    actorUid: 'member_1',
    actorRole: 'member',
  });
  assert.equal(attDepartureNoToken.statusCode, 401);

  const attCorrectNoToken = await membershipLifecycleEngine.correctMemberAttendanceRecord({
    recordId: 'att_1',
    actorUid: 'owner_1',
    actorRole: 'owner',
    correctionReason: 'Missing sign-out adjustment',
  });
  assert.equal(attCorrectNoToken.statusCode, 401);

  const adjustNoToken = await membershipLifecycleEngine.adjustMembershipByStaff({
    uid: 'member_1',
    action: 'extend',
    staffUid: 'owner_1',
    staffName: 'Owner',
    staffRole: 'owner',
    extendDays: 7,
    reason: 'Grace extension',
  });
  assert.equal(adjustNoToken.statusCode, 401);

  const classBookNoToken = await classWaitlistEngine.bookClass({
    classId: 'mon-6am-strength',
    uid: 'member_1',
    memberName: 'Member One',
    isVerified: true,
    membershipActive: true,
  });
  assert.equal(classBookNoToken.statusCode, 401);

  const waitlistNoToken = await classWaitlistEngine.joinWaitlist({
    classId: 'mon-6am-strength',
    uid: 'member_1',
    memberName: 'Member One',
    isVerified: true,
    membershipActive: true,
  });
  assert.equal(waitlistNoToken.statusCode, 401);

  const cancelBookingNoToken = await classWaitlistEngine.cancelBooking({
    bookingId: 'bk_1',
    uid: 'member_1',
    cancelledBy: 'member',
  });
  assert.equal(cancelBookingNoToken.statusCode, 401);

  await assert.rejects(
    () =>
      classWaitlistEngine.upsertClassForTestOrSchedule({
        id: 'mon-6am-strength',
        day: 'Monday',
        slotLabel: '06:00 AM',
        className: 'Morning Barbell',
        category: 'Strength',
        trainerLabel: 'Coach Vikram',
        durationLabel: '60 min',
        sampleCapacityLabel: '20 seats',
        description: 'Strength training session',
        isSample: false,
      }),
    /ID token is required/i
  );

  // 5. Public state calls without token degrade cleanly without crashing or creating /tmp files
  const memState = await membershipLifecycleEngine.getState();
  assert.equal(memState.memberships.length, 0);
  const classState = await classWaitlistEngine.getState();
  assert.ok(Array.isArray(classState.classes) && classState.classes.length > 0);
  assert.equal(classState.persistedInFirestore, true);
  assert.equal(classState.userBookings.length, 0);

  console.log('[Test] All persistent backend checks, date math, and fail-closed auth guards passed!');
}

runTest().catch((err) => {
  console.error('[Test Failed]:', err);
  process.exit(1);
});
