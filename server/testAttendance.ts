import { membershipLifecycleEngine } from './membershipLifecycleEngine.ts';

async function runTest() {
  console.log('[Test] Starting Attendance Management & Audit verification...');

  const uid = 'test_member_att_99';
  const name = 'Attendance Test Member';

  // 1. Setup membership pass as expired initially
  membershipLifecycleEngine.syncMemberships([
    {
      uid,
      memberName: name,
      planId: 'plan-monthly',
      planName: 'Monthly Membership',
      status: 'expired',
      expiryDateIso: '2026-01-01',
      updatedAtIso: new Date().toISOString(),
    },
  ]);

  // 2. Attempt check-in with expired pass -> expect failure (403)
  const res1 = await membershipLifecycleEngine.performMemberAttendanceCheckIn({
    targetUid: uid,
    memberName: name,
    checkInMethod: 'reception_qr',
    actorUid: uid,
    actorRole: 'member',
  });
  console.log('Expired check-in result:', res1.statusCode, res1.body.errorCode);
  if (res1.statusCode !== 403 || res1.body.errorCode !== 'MEMBERSHIP_EXPIRED') {
    throw new Error('Expected 403 MEMBERSHIP_EXPIRED for expired pass');
  }

  // 3. Renew membership pass to active with valid future expiry and newer updatedAtIso
  membershipLifecycleEngine.syncMemberships([
    {
      uid,
      memberName: name,
      planId: 'plan-annual',
      planName: 'Annual Membership',
      status: 'active',
      startDateIso: '2026-01-01',
      expiryDateIso: '2027-12-31',
      updatedAtIso: new Date(Date.now() + 5000).toISOString(),
    },
  ]);

  // 4. Perform Reception QR check-in -> expect success
  const res2 = await membershipLifecycleEngine.performMemberAttendanceCheckIn({
    targetUid: uid,
    memberName: name,
    checkInMethod: 'reception_qr',
    actorUid: uid,
    actorRole: 'member',
    idempotencyKey: 'idem_att_test_1',
  });
  console.log('Valid QR check-in result:', res2.statusCode, res2.body.success, res2.body.record?.recordId);
  if (!res2.body.success || !res2.body.record) {
    throw new Error('Expected successful QR check-in');
  }
  const recordId = res2.body.record.recordId;

  // 5. Attempt duplicate check-in within 12h -> expect 409 DUPLICATE_CHECKIN_12H
  const res3 = await membershipLifecycleEngine.performMemberAttendanceCheckIn({
    targetUid: uid,
    memberName: name,
    checkInMethod: 'online',
    actorUid: uid,
    actorRole: 'member',
  });
  console.log('Duplicate 12h check-in result:', res3.statusCode, res3.body.errorCode);
  if (res3.statusCode !== 409 || res3.body.errorCode !== 'ALREADY_CHECKED_IN') {
    throw new Error('Expected 409 ALREADY_CHECKED_IN guard');
  }

  // 6. Record departure -> expect success
  const res4 = await membershipLifecycleEngine.performMemberDeparture({
    targetUid: uid,
    recordId,
    departureMethod: 'member_dashboard',
    actorUid: uid,
    actorRole: 'member',
  });
  console.log('Departure result:', res4.statusCode, res4.body.success, res4.body.record?.status);
  if (!res4.body.success || res4.body.record?.status !== 'checked_out') {
    throw new Error('Expected successful departure');
  }

  // 7. Attempt unauthorized staff correction -> expect 403
  const res5 = await membershipLifecycleEngine.correctMemberAttendanceRecord({
    recordId,
    actorUid: 'trainer_rogue',
    actorRole: 'trainer',
    correctionReason: 'Unauthorized correction attempt',
  });
  console.log('Unauthorized correction result:', res5.statusCode, res5.body.errorCode);
  if (res5.statusCode !== 403) {
    throw new Error('Expected 403 for unauthorized trainer correction');
  }

  // 8. Authorized Owner correction with mandatory reason -> expect success and audit log
  const res6 = await membershipLifecycleEngine.correctMemberAttendanceRecord({
    recordId,
    actorUid: 'owner_vikram',
    actorName: 'Vikram Akhade',
    actorRole: 'owner',
    status: 'checked_out',
    correctionReason: 'Corrected check-out time per manager review',
  });
  console.log('Authorized owner correction result:', res6.statusCode, res6.body.success, res6.body.auditLog?.auditId);
  if (!res6.body.success || !res6.body.auditLog) {
    throw new Error('Expected successful owner correction with audit log');
  }

  // 9. Inspect attendance overview state and unique visitor count
  const overview = membershipLifecycleEngine.getAttendanceOverviewState({ isStaff: true });
  console.log('Attendance overview recent records count:', overview.recentRecords.length, 'Audit logs count:', overview.auditLogs.length);
  if (overview.auditLogs.length === 0) {
    throw new Error('Expected non-empty audit logs');
  }

  console.log('[Test] All attendance management & audit verification tests passed successfully!');
}

runTest().catch((err) => {
  console.error('[Test Failed]:', err);
  process.exit(1);
});
