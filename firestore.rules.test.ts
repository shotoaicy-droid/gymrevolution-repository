/**
 * Adversarial Security Rules Specification Tests ("Dirty Dozen")
 * Reference test suite documenting expected PERMISSION_DENIED outcomes
 * against the Eight Pillars in firestore.rules.
 */

export interface SecurityRuleTestCase {
  id: string;
  description: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid?: string; email?: string; email_verified?: boolean; sign_in_provider?: string } | null;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: SecurityRuleTestCase[] = [
  {
    id: 'DD-01',
    description: 'Unauthenticated read on user profile',
    operation: 'get',
    path: '/users/uid_1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Trainer or another member reading isolated private health disclosure',
    operation: 'get',
    path: '/users/uid_victim/private/health',
    auth: { uid: 'uid_trainer', email: 'trainer@gym.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Public user self-assigning admin role',
    operation: 'create',
    path: '/staffRoles/uid_attacker',
    auth: { uid: 'uid_attacker', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Public user self-assigning trainer role without matching admin invitation',
    operation: 'create',
    path: '/staffRoles/uid_attacker',
    auth: { uid: 'uid_attacker', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Admin email spoofing when email_verified is false',
    operation: 'create',
    path: '/staffInvitations/inv_spoof',
    auth: { uid: 'uid_spoof', email: 'vikramakhade10@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Member self-activating gym membership status to active',
    operation: 'create',
    path: '/memberships/uid_attacker',
    auth: { uid: 'uid_attacker', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Shadow field privilege injection on user profile create',
    operation: 'create',
    path: '/users/uid_1',
    auth: { uid: 'uid_1', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Regular member verifying their own pending payment order',
    operation: 'update',
    path: '/membershipOrders/ord_1',
    auth: { uid: 'uid_1', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Member or trainer editing owner legal documents',
    operation: 'update',
    path: '/gymSettings/legal',
    auth: { uid: 'uid_trainer', email: 'trainer@gym.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'ID poisoning with oversized 200-char document ID',
    operation: 'create',
    path: `/users/${'a'.repeat(200)}`,
    auth: { uid: 'uid_1', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Client-forged createdAt timestamp on profile creation',
    operation: 'create',
    path: '/users/uid_1',
    auth: { uid: 'uid_1', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Member deleting their own signed waiver agreement',
    operation: 'delete',
    path: '/users/uid_1/agreements/waiver',
    auth: { uid: 'uid_1', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-13',
    description: 'Receptionist or trainer mutating inventory stock items directly',
    operation: 'create',
    path: '/inventoryItems/inv_test',
    auth: { uid: 'uid_trainer', email: 'trainer@gym.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-14',
    description: 'Attempting to modify or delete an immutable stock movement audit log',
    operation: 'update',
    path: '/inventoryMovements/mov_1',
    auth: { uid: 'uid_manager', email: 'manager@gym.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-15',
    description: 'Trainer or non-financial manager creating/reading operating expense records',
    operation: 'list',
    path: '/expenses',
    auth: { uid: 'uid_trainer', email: 'trainer@gym.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-16',
    description: 'Public visitor, member, or non-owner staff reading unpublished websiteAdmin/draft',
    operation: 'get',
    path: '/websiteAdmin/draft',
    auth: { uid: 'uid_manager', email: 'manager@gym.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-17',
    description: 'Non-owner manager or trainer attempting to save draft or publish websitePublic/live',
    operation: 'update',
    path: '/websitePublic/live',
    auth: { uid: 'uid_manager', email: 'manager@gym.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-18',
    description: 'Listing /websitePublic or /websiteAdmin collections instead of single permitted document',
    operation: 'list',
    path: '/websitePublic',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-19',
    description: 'Public unauthenticated visitor reading published /websitePublic/live snapshot',
    operation: 'get',
    path: '/websitePublic/live',
    auth: null,
    expected: 'ALLOW',
  },
  {
    id: 'DD-20',
    description: 'Public visitor submitting enquiry with forged status or assigned staff fields',
    operation: 'create',
    path: '/enquiries/enq_forged',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-21',
    description: 'Regular member or unauthenticated visitor listing private CRM /enquiries',
    operation: 'list',
    path: '/enquiries',
    auth: { uid: 'uid_member', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-22',
    description: 'Member trying to create a Direct UPI order directly in verified or rejected state',
    operation: 'create',
    path: '/membershipOrders/ord_upi_forged',
    auth: { uid: 'uid_member', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-23',
    description: 'Member transitioning own Direct UPI order from awaiting_member_submission directly to verified or rejected',
    operation: 'update',
    path: '/membershipOrders/ord_upi_1',
    auth: { uid: 'uid_member', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-24',
    description: 'Member creating forged staff verification or rejection entry in immutable /paymentAuditLogs',
    operation: 'create',
    path: '/paymentAuditLogs/aud_forged',
    auth: { uid: 'uid_member', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-25',
    description: 'Verified member submitting 6+ char UTR proof from awaiting_member_submission -> pending_verification',
    operation: 'update',
    path: '/membershipOrders/ord_upi_1',
    auth: { uid: 'uid_member', email: 'member@example.com', email_verified: true },
    expected: 'ALLOW',
  },
];

