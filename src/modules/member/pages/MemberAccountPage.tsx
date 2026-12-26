import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  CreditCard,
  Download,
  Dumbbell,
  Flame,
  History,
  Home,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  TrendingUp,
  User,
  UserPlus,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { resolveWebsiteAssetUrl } from '../../../lib/websiteAssets';
import { GymRulesSection } from '../../../components/gym/GymRulesSection';
import { ConfirmActionModal } from '../../../components/attendance/ConfirmActionModal';
import { MemberAttendanceCalendar } from '../../../components/member/MemberAttendanceCalendar';
import { MemberSupportHub } from '../../../components/member/MemberSupportHub';
import { MemberWorkoutsHub } from '../../../components/member/MemberWorkoutsHub';
import { SmartMediaImage, SmartVideoPlayer } from '../../../components/ui/SmartVideoPlayer';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useRouter } from '../../../context/RouterContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import { isPlanRestrictedByLadiesBatch } from '../../../data/gymPolicies';
import { MEMBERSHIP_PLANS } from '../../../data/membershipData';
import {
  SAMPLE_SCHEDULE_SESSIONS,
  SCHEDULE_CHANGE_EVENT,
  getStoredScheduleSessions,
} from '../../../data/scheduleData';
import { generateIdempotencyKey } from '../../../lib/apiClient';
import { OperationType, db, handleFirestoreError } from '../../../lib/firebase';
import { formatOrderStatusLabel, isOpenOrderStatus, normalizeOrderStatus } from '../../../lib/paymentService';
import {
  acceptSeatPromotionApi,
  bookGroupClassApi,
  cancelClassBookingApi,
  ClassEngineStateResponse,
  declineSeatPromotionApi,
  fetchClassWaitlistState,
  formatPromotionCountdown,
  joinClassWaitlistApi,
  leaveClassWaitlistApi,
  syncScheduleAndBookingsWithServer,
} from '../../../lib/classWaitlistService';
import {
  computeDaysRemainingClient,
  DEFAULT_GYM_TIMEZONE,
  evaluateEffectiveMembershipStatus,
  fetchAttendanceStateApi,
  fetchEntranceQrConfigApi,
  fetchMembershipLifecycleState,
  formatAttendanceMethodLabel,
  formatIsoDateInTimezoneClient,
  formatMembershipStatusLabel,
  formatVisitDurationMinutes,
  getMembershipStatusBadgeClass,
  isAttendanceSessionIncomplete,
  MembershipLifecycleStateResponse,
  performMemberCheckInApi,
  performMemberDepartureApi,
  saveExpectedVisitPlanApi,
  syncAttendanceRecordsWithServer,
} from '../../../lib/membershipLifecycleService';
import { downloadOrderReceipt } from '../../../lib/receiptGenerator';
import {
  ANNOUNCEMENTS_CHANGE_EVENT,
  clearReadNotificationIds,
  dismissNotificationId,
  getNotificationReadState,
  getStoredAnnouncements,
  getStoredSupportTickets,
  markAllNotificationIdsRead,
  markNotificationIdRead,
  MemberNotificationItem,
  NOTIFICATIONS_STATE_CHANGE_EVENT,
  NotificationReadState,
  SharedSupportTicketRecord,
  SUPPORT_TICKETS_CHANGE_EVENT,
} from '../../../lib/notifications';
import {
  AnnouncementRecord,
  AttendanceRecord,
  ClassBookingRecord,
  ClassLiveSummary,
  ClassNotificationRecord,
  ClassWaitlistEntry,
  ExpectedAttendancePlan,
  GymContentRecord,
  ManagedMembershipPlan,
  MembershipClaimRequest,
  MembershipLifecycleStatus,
  MembershipOrder,
  ScheduleSession,
  VisitorRoute,
  WorkoutPlanRecord,
} from '../../../types/platform';

function formatLocalDateKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

type MemberTab =
  | 'home'
  | 'membership_payments'
  | 'attendance'
  | 'workouts'
  | 'support'
  | 'account';

type BillingSubTab = 'overview' | 'payments' | 'claim';
type WorkoutsSubTab = 'plans' | 'library' | 'classes';
type AccountSubTab = 'profile' | 'security';

const GOAL_OPTIONS = [
  'Strength Training',
  'Muscle Building',
  'Weight Loss & Conditioning',
  'Yoga & Mobility',
  'Group Fitness',
  'Personal Training',
];

function getActiveTab(path: string): MemberTab {
  switch (path) {
    case '/member/membership':
    case '/member/payments':
      return 'membership_payments';
    case '/member/attendance':
    case '/attendance':
      return 'attendance';
    case '/member/training':
    case '/member/workouts':
    case '/member/classes':
      return 'workouts';
    case '/member/support':
      return 'support';
    case '/member/profile':
    case '/member/security':
      return 'account';
    default:
      return 'home';
  }
}

function getBillingSubTabFromPath(path: string): BillingSubTab {
  return path === '/member/payments' ? 'payments' : 'overview';
}

function getWorkoutsSubTabFromPath(path: string): WorkoutsSubTab {
  return path === '/member/classes' ? 'classes' : 'plans';
}

function getAccountSubTabFromPath(path: string): AccountSubTab {
  if (path === '/member/security') return 'security';
  return 'profile';
}

export const MemberAccountPage: React.FC = () => {
  const { currentPath, currentSearch, navigate, setSelectedPlan } = useRouter();
  const {
    user,
    profile,
    role,
    isVerifiedUser,
    healthDisclosure,
    waiverAgreement,
    membership,
    activeSessions,
    currentSessionId,
    hasSuspiciousSessions,
    loading,
    authBusy,
    resendEmailVerification,
    refreshVerificationStatus,
    signOutUser,
    saveProfileCompletion,
    saveHealthDisclosure,
    revokeSession,
    revokeOtherSessions,
    isDemoOverride,
    setDemoRole,
  } = useAuth();

  const { policies, businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const memberPortalConfig = activeContent.globalSettings.portals.memberPortal;
  const showDemoPortalSwitcher = activeContent.globalSettings.behaviour.showDemoPortalSwitcher;
  const showQrFeature =
    memberPortalConfig.showQrCheckInCard &&
    activeContent.globalSettings.behaviour.features.showQrEntranceFeature;
  const [verificationSent, setVerificationSent] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const activeTab = getActiveTab(currentPath);
  const [billingSubTab, setBillingSubTab] = useState<BillingSubTab>(() =>
    getBillingSubTabFromPath(currentPath)
  );
  const [workoutsSubTab, setWorkoutsSubTab] = useState<WorkoutsSubTab>(() =>
    getWorkoutsSubTabFromPath(currentPath)
  );
  const [accountSubTab, setAccountSubTab] = useState<AccountSubTab>(() =>
    getAccountSubTabFromPath(currentPath)
  );
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (currentPath === '/member/payments') setBillingSubTab('payments');
    else if (currentPath === '/member/membership') setBillingSubTab('overview');
    if (currentPath === '/member/classes') setWorkoutsSubTab('classes');
    else if (currentPath === '/member/workouts') setWorkoutsSubTab('plans');
    if (currentPath === '/member/security') setAccountSubTab('security');
    else if (currentPath === '/member/profile') setAccountSubTab('profile');
  }, [currentPath]);

  const isAttendanceRoute = currentPath === '/member/attendance' || currentPath === '/attendance';
  const searchParams = useMemo(() => new URLSearchParams(currentSearch), [currentSearch]);
  const qrSourceParam = searchParams.get('source') || '';
  const isReceptionQrEntry = qrSourceParam === 'entrance_qr' || qrSourceParam === 'reception_qr';
  const entranceQrToken = searchParams.get('token') || '';
  const [presenceCodeInput, setPresenceCodeInput] = useState('');
  const [qrPresenceRequired, setQrPresenceRequired] = useState(false);
  const [incompleteThresholdHours, setIncompleteThresholdHours] = useState(4);
  const [pendingDepartConfirm, setPendingDepartConfirm] = useState<{
    method: 'member_dashboard' | 'reception_qr';
    immediateWarning?: string;
  } | null>(null);
  const [, setElapsedTick] = useState(0);

  useEffect(() => {
    if (!isAttendanceRoute) return;
    let active = true;
    void fetchEntranceQrConfigApi().then((res) => {
      if (!active || !res.success || !res.config) return;
      setQrPresenceRequired(res.config.presenceVerificationEnabled);
      setIncompleteThresholdHours(res.config.incompleteThresholdHours || 4);
    });
    return () => {
      active = false;
    };
  }, [isAttendanceRoute]);

  useEffect(() => {
    if (!isAttendanceRoute) return;
    const t = window.setInterval(() => setElapsedTick((n) => n + 1), 30000);
    return () => window.clearInterval(t);
  }, [isAttendanceRoute]);
  const redirectQueryParam = useMemo(() => {
    if (!currentPath || currentPath === '/') return '';
    return `?redirect=${encodeURIComponent(currentPath + (currentSearch || ''))}`;
  }, [currentPath, currentSearch]);

  // Profile + Health state
  const [displayName, setDisplayName] = useState('');
  const [preferredGoal, setPreferredGoal] = useState('');
  const [phone, setPhone] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [hasConditions, setHasConditions] = useState(false);
  const [conditionsSummary, setConditionsSummary] = useState('');
  const [injuries, setInjuries] = useState('');
  const [medications, setMedications] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Membership claim submission state
  const [claimMemberId, setClaimMemberId] = useState('');
  const [claimName, setClaimName] = useState('');
  const [claimPhone, setClaimPhone] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimMessage, setClaimMessage] = useState('');
  const [claimError, setClaimError] = useState('');

  // Member records from Firestore
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [expectedPlans, setExpectedPlans] = useState<ExpectedAttendancePlan[]>([]);
  const [workoutPlans, setWorkoutPlans] = useState<WorkoutPlanRecord[]>([]);
  const [classBookings, setClassBookings] = useState<ClassBookingRecord[]>([]);
  const [orders, setOrders] = useState<MembershipOrder[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>(getStoredAnnouncements);
  const [membershipClaims, setMembershipClaims] = useState<MembershipClaimRequest[]>([]);
  const [supportTickets, setSupportTickets] = useState<SharedSupportTicketRecord[]>(
    getStoredSupportTickets
  );
  const [managedPlans, setManagedPlans] = useState<ManagedMembershipPlan[]>([]);
  const [gymContentItems, setGymContentItems] = useState<GymContentRecord[]>([]);
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'exercise' | 'video' | 'guide'>('all');
  const [rulesModalOpen, setRulesModalOpen] = useState(false);

  // Interactive Notification Center state
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const notifScopeKey = `member_${user?.uid || 'guest'}`;
  const [notifState, setNotifState] = useState<NotificationReadState>(() =>
    getNotificationReadState(notifScopeKey)
  );

  // New Personal Workout form
  const [workoutTitle, setWorkoutTitle] = useState('');
  const [workoutFocus, setWorkoutFocus] = useState('Strength');
  const [workoutExercises, setWorkoutExercises] = useState('');
  const [workoutSaving, setWorkoutSaving] = useState(false);

  // Live Studio Schedule Sessions (synced with manager schedule changes)
  const [scheduleSessions, setScheduleSessions] = useState<ScheduleSession[]>(getStoredScheduleSessions);
  const [classSummaries, setClassSummaries] = useState<ClassLiveSummary[]>([]);
  const [userWaitlistEntries, setUserWaitlistEntries] = useState<ClassWaitlistEntry[]>([]);
  const [serverUserBookings, setServerUserBookings] = useState<ClassEngineStateResponse['userBookings']>([]);
  const [serverClassNotifications, setServerClassNotifications] = useState<ClassNotificationRecord[]>([]);
  const [lifecycleState, setLifecycleState] = useState<MembershipLifecycleStateResponse | null>(null);
  const [classActionBusyId, setClassActionBusyId] = useState<string | null>(null);
  const [countdownNowMs, setCountdownNowMs] = useState<number>(() => Date.now());
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState<number>(0);
  const [syncConnectionNotice, setSyncConnectionNotice] = useState<string>('');

  // Attendance Check-In, Departure, Expected Plan & Geolocation states
  const [serverActiveCheckIn, setServerActiveCheckIn] = useState<AttendanceRecord | null>(null);
  const [serverExpectedPlan, setServerExpectedPlan] = useState<ExpectedAttendancePlan | null>(null);
  const [expectedArrivalInput, setExpectedArrivalInput] = useState('');
  const [expectedDepartureInput, setExpectedDepartureInput] = useState('');
  const [expectedPlanNotes, setExpectedPlanNotes] = useState('');
  const [expectedPlanSaving, setExpectedPlanSaving] = useState(false);
  const [attendanceActionBusy, setAttendanceActionBusy] = useState<'checkin' | 'depart' | null>(null);
  const [checkInLocationEnabled, setCheckInLocationEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gymrev_location_permission_granted') === 'true';
    } catch {
      return false;
    }
  });
  const [checkInCoordsText, setCheckInCoordsText] = useState<string>(() => {
    try {
      return localStorage.getItem('gymrev_location_coords') || '';
    } catch {
      return '';
    }
  });
  const [locationDetecting, setLocationDetecting] = useState(false);
  const [locationFeedback, setLocationFeedback] = useState('');
  const pendingOpKeysRef = useRef<Record<string, string>>({});
  const [failedClassAction, setFailedClassAction] = useState<{
    label: string;
    opType: 'book' | 'join_waitlist' | 'cancel_booking' | 'accept_promotion';
    session?: ScheduleSession;
    bookingId?: string;
    classId?: string;
    promotionId?: string;
    error: string;
  } | null>(null);

  useEffect(() => {
    setNotifState(getNotificationReadState(notifScopeKey));
  }, [notifScopeKey]);

  useEffect(() => {
    const handleScheduleChange = (e: Event) => {
      const customEvent = e as CustomEvent<(typeof SAMPLE_SCHEDULE_SESSIONS)>;
      if (customEvent.detail) {
        setScheduleSessions(customEvent.detail);
      }
    };
    const handleAnnouncementsChange = (e: Event) => {
      const customEvent = e as CustomEvent<AnnouncementRecord[]>;
      if (Array.isArray(customEvent.detail)) {
        setAnnouncements(customEvent.detail);
      }
    };
    const handleTicketsChange = (e: Event) => {
      const customEvent = e as CustomEvent<SharedSupportTicketRecord[]>;
      if (Array.isArray(customEvent.detail)) {
        setSupportTickets(customEvent.detail);
      }
    };
    const handleNotifStateSync = (e: Event) => {
      const customEvent = e as CustomEvent<{ scopeKey: string; state: NotificationReadState }>;
      if (customEvent.detail?.scopeKey === notifScopeKey) {
        setNotifState(customEvent.detail.state);
      }
    };
    window.addEventListener(SCHEDULE_CHANGE_EVENT, handleScheduleChange);
    window.addEventListener(ANNOUNCEMENTS_CHANGE_EVENT, handleAnnouncementsChange);
    window.addEventListener(SUPPORT_TICKETS_CHANGE_EVENT, handleTicketsChange);
    window.addEventListener(NOTIFICATIONS_STATE_CHANGE_EVENT, handleNotifStateSync);
    return () => {
      window.removeEventListener(SCHEDULE_CHANGE_EVENT, handleScheduleChange);
      window.removeEventListener(ANNOUNCEMENTS_CHANGE_EVENT, handleAnnouncementsChange);
      window.removeEventListener(SUPPORT_TICKETS_CHANGE_EVENT, handleTicketsChange);
      window.removeEventListener(NOTIFICATIONS_STATE_CHANGE_EVENT, handleNotifStateSync);
    };
  }, [notifScopeKey]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        notificationsOpen &&
        notificationsRef.current &&
        !notificationsRef.current.contains(e.target as Node)
      ) {
        setNotificationsOpen(false);
      }
      if (
        accountMenuOpen &&
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotificationsOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [notificationsOpen, accountMenuOpen]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [calendarRefreshTick, setCalendarRefreshTick] = useState(0);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPreferredGoal(profile.preferredGoal || '');
      setPhone(profile.phone || '');
      setEmergencyContactName(profile.emergencyContactName || '');
      setEmergencyContactPhone(profile.emergencyContactPhone || '');
    }
  }, [profile]);

  useEffect(() => {
    if (healthDisclosure) {
      setHasConditions(healthDisclosure.hasConditions);
      setConditionsSummary(healthDisclosure.conditionsSummary || '');
      setInjuries(healthDisclosure.injuries || '');
      setMedications(healthDisclosure.medications || '');
    }
  }, [healthDisclosure]);

  // Listen to Member's Attendance, Workouts, Bookings & Payment Orders
  useEffect(() => {
    if (!user) return;
    const unsubs: (() => void)[] = [];

    const markListenerIssue = (collectionLabel: string, err: unknown) => {
      console.warn(`[Member Live Sync Warning] ${collectionLabel}:`, err);
      setSyncConnectionNotice(
        'Live sync temporarily interrupted due to network connectivity — retrying automatically.'
      );
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'attendanceRecords'), where('uid', '==', user.uid)),
        (snap) => {
          setSyncConnectionNotice('');
          const rows: AttendanceRecord[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            const createdAtIso =
              d.createdAt && typeof d.createdAt.toDate === 'function'
                ? d.createdAt.toDate().toISOString()
                : d.createdAtIso
                ? String(d.createdAtIso)
                : '';
            const checkInAtIso = d.checkInAtIso ? String(d.checkInAtIso) : createdAtIso;
            const departureAtIso = d.departureAtIso ? String(d.departureAtIso) : undefined;
            const status =
              d.status === 'checked_in'
                ? 'checked_in'
                : d.status === 'checked_out' || Boolean(departureAtIso)
                ? 'checked_out'
                : 'checked_out';

            rows.push({
              recordId: String(d.recordId || docSnap.id),
              uid: String(d.uid || ''),
              memberName: String(d.memberName || ''),
              checkInMethod: d.checkInMethod || 'front_desk',
              recordedBy: String(d.recordedBy || ''),
              status,
              checkInAtMs:
                typeof d.checkInAtMs === 'number'
                  ? d.checkInAtMs
                  : checkInAtIso
                  ? Date.parse(checkInAtIso) || undefined
                  : undefined,
              checkInAtIso,
              departureAtMs: typeof d.departureAtMs === 'number' ? d.departureAtMs : undefined,
              departureAtIso,
              departureMethod: d.departureMethod || undefined,
              durationMinutes: typeof d.durationMinutes === 'number' ? d.durationMinutes : undefined,
              expectedArrivalTime: d.expectedArrivalTime ? String(d.expectedArrivalTime) : undefined,
              expectedDepartureTime: d.expectedDepartureTime
                ? String(d.expectedDepartureTime)
                : undefined,
              locationGranted:
                typeof d.locationGranted === 'boolean' ? d.locationGranted : undefined,
              locationStatus: d.locationStatus ? String(d.locationStatus) : undefined,
              correctedBy: d.correctedBy ? String(d.correctedBy) : undefined,
              correctionReason: d.correctionReason ? String(d.correctionReason) : undefined,
              notes: d.notes ? String(d.notes) : undefined,
              createdAtIso,
              updatedAtIso: d.updatedAtIso ? String(d.updatedAtIso) : undefined,
            });
          });
          rows.sort((a, b) =>
            (b.checkInAtIso || b.createdAtIso).localeCompare(a.checkInAtIso || a.createdAtIso)
          );
          setAttendanceRecords(rows);
          if (rows.length > 0) {
            void syncAttendanceRecordsWithServer(rows);
          }
        },
        (error) => markListenerIssue('attendanceRecords', error)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'expectedAttendancePlans'), where('uid', '==', user.uid)),
        (snap) => {
          const rows: ExpectedAttendancePlan[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              planId: String(d.planId || docSnap.id),
              uid: String(d.uid || ''),
              memberName: String(d.memberName || ''),
              dateIso: String(d.dateIso || ''),
              expectedArrivalTime: String(d.expectedArrivalTime || ''),
              expectedDepartureTime: d.expectedDepartureTime
                ? String(d.expectedDepartureTime)
                : undefined,
              status: d.status === 'cancelled' ? 'cancelled' : 'expected',
              notes: d.notes ? String(d.notes) : undefined,
              createdAtIso: String(d.createdAtIso || ''),
              updatedAtIso: String(d.updatedAtIso || ''),
            };
          });
          rows.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
          setExpectedPlans(rows);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'workoutPlans'), where('memberId', '==', user.uid)),
        (snap) => {
          setSyncConnectionNotice('');
          const rows: WorkoutPlanRecord[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            rows.push({
              planId: String(d.planId || docSnap.id),
              memberId: String(d.memberId || ''),
              trainerId: String(d.trainerId || ''),
              title: String(d.title || ''),
              focus: String(d.focus || ''),
              exercisesSummary: String(d.exercisesSummary || ''),
              progressNotes: d.progressNotes ? String(d.progressNotes) : undefined,
            });
          });
          setWorkoutPlans(rows);
        },
        (error) => markListenerIssue('workoutPlans', error)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'classBookings'), where('uid', '==', user.uid)),
        (snap) => {
          setSyncConnectionNotice('');
          const rows: ClassBookingRecord[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            const rawStatus = String(d.status || 'booked');
            const normalizedStatus: ClassBookingRecord['status'] =
              rawStatus === 'cancelled' ||
              rawStatus === 'waitlisted' ||
              rawStatus === 'promoted' ||
              rawStatus === 'expired'
                ? rawStatus
                : 'booked';
            rows.push({
              bookingId: String(d.bookingId || docSnap.id),
              classId: d.classId ? String(d.classId) : undefined,
              uid: String(d.uid || ''),
              memberName: String(d.memberName || ''),
              classTitle: String(d.classTitle || ''),
              dayLabel: String(d.dayLabel || ''),
              slotLabel: String(d.slotLabel || ''),
              status: normalizedStatus,
              waitlistPosition:
                typeof d.waitlistPosition === 'number' ? d.waitlistPosition : undefined,
              offerExpiresAtIso: d.offerExpiresAtIso ? String(d.offerExpiresAtIso) : undefined,
              promotedAtIso: d.promotedAtIso ? String(d.promotedAtIso) : undefined,
            });
          });
          setClassBookings(rows);
        },
        (error) => markListenerIssue('classBookings', error)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'classSchedule'),
        (snap) => {
          if (snap.empty) return;
          const remote: ScheduleSession[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: String(d.id || docSnap.id),
              day: (d.day as ScheduleSession['day']) || 'Monday',
              slotLabel: String(d.slotLabel || ''),
              className: String(d.className || ''),
              category: (d.category as ScheduleSession['category']) || 'Conditioning',
              trainerLabel: String(d.trainerLabel || 'Certified Coach'),
              durationLabel: String(d.durationLabel || '60 min'),
              sampleCapacityLabel: String(d.sampleCapacityLabel || '20 spots'),
              maxCapacity: typeof d.maxCapacity === 'number' ? d.maxCapacity : undefined,
              promotionWindowSeconds:
                typeof d.promotionWindowSeconds === 'number' ? d.promotionWindowSeconds : undefined,
              status: d.status === 'cancelled' ? 'cancelled' : 'active',
              description: String(d.description || ''),
              isSample: Boolean(d.isSample),
            };
          });
          if (remote.length > 0) {
            setScheduleSessions(remote);
          }
        },
        () => {
          // Ignore snapshot errors and use stored schedule
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'membershipOrders'), where('uid', '==', user.uid)),
        (snap) => {
          const rows: MembershipOrder[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            rows.push({
              orderId: String(d.orderId || docSnap.id),
              uid: String(d.uid || ''),
              memberName: String(d.memberName || ''),
              memberContact: d.memberContact ? String(d.memberContact) : '',
              planId: String(d.planId || ''),
              planName: String(d.planName || ''),
              durationLabel: String(d.durationLabel || ''),
              priceDisplay: String(d.priceDisplay || ''),
              amountInr: Number(d.amountInr || 0),
              paymentMethod: d.paymentMethod || 'front_desk',
              autoPayConsent: Boolean(d.autoPayConsent),
              status: normalizeOrderStatus(d.status),
              paymentId: d.paymentId ? String(d.paymentId) : undefined,
              transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
              upiId: d.upiId ? String(d.upiId) : undefined,
              beneficiaryName: d.beneficiaryName ? String(d.beneficiaryName) : undefined,
              upiSubmittedAtIso: d.upiSubmittedAtIso ? String(d.upiSubmittedAtIso) : undefined,
              expiresAtIso: d.expiresAtIso ? String(d.expiresAtIso) : undefined,
              paymentDateIso: d.paymentDateIso ? String(d.paymentDateIso) : undefined,
              receiptNumber: d.receiptNumber ? String(d.receiptNumber) : undefined,
              referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
              verifiedByName: d.verifiedByName ? String(d.verifiedByName) : undefined,
              verifiedAtIso: d.verifiedAtIso ? String(d.verifiedAtIso) : undefined,
              rejectedReason: d.rejectedReason ? String(d.rejectedReason) : undefined,
              failureReason: d.failureReason ? String(d.failureReason) : undefined,
              refundedAmountInr:
                typeof d.refundedAmountInr === 'number' ? d.refundedAmountInr : undefined,
              notes: d.notes ? String(d.notes) : undefined,
              createdAtIso:
                d.createdAt && typeof d.createdAt.toDate === 'function'
                  ? d.createdAt.toDate().toISOString()
                  : d.createdAtIso
                  ? String(d.createdAtIso)
                  : '',
            });
          });
          rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
          setOrders(rows);
        },
        (error) => markListenerIssue('membershipOrders', error)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'membershipPlans'),
        (snap) => {
          if (snap.empty) return;
          const rows: ManagedMembershipPlan[] = snap.docs.map(
            (docSnap) => docSnap.data() as ManagedMembershipPlan
          );
          setManagedPlans(rows);
        },
        () => {}
      )
    );

    const mergedGymContent = new Map<string, GymContentRecord>();
    const flushGymContent = () => {
      const rows = Array.from(mergedGymContent.values()).filter(
        (item) => item.type === 'exercise' || item.type === 'video' || item.type === 'guide'
      );
      if (rows.length > 0) setGymContentItems(rows);
    };

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'gymContent'),
          where('status', '==', 'published'),
          where('visibility', '==', 'all')
        ),
        (snap) => {
          snap.docs.forEach((docSnap) => {
            mergedGymContent.set(docSnap.id, docSnap.data() as GymContentRecord);
          });
          flushGymContent();
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'gymContent'),
          where('status', '==', 'published'),
          where('visibility', '==', 'specific'),
          where('assignedMemberIds', 'array-contains', user.uid)
        ),
        (snap) => {
          snap.docs.forEach((docSnap) => {
            mergedGymContent.set(docSnap.id, docSnap.data() as GymContentRecord);
          });
          flushGymContent();
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'announcements'),
          where('audience', 'in', ['all_members', 'active_members'])
        ),
        (snap) => {
          if (snap.empty) {
            setAnnouncements(getStoredAnnouncements());
            return;
          }
          const rows: AnnouncementRecord[] = snap.docs.map(
            (docSnap) => docSnap.data() as AnnouncementRecord
          );
          rows.sort((a, b) => b.publishDateIso.localeCompare(a.publishDateIso));
          setAnnouncements(rows);
        },
        () => {
          setAnnouncements(getStoredAnnouncements());
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'membershipClaims'), where('uid', '==', user.uid)),
        (snap) => {
          const rows: MembershipClaimRequest[] = snap.docs.map(
            (docSnap) => docSnap.data() as MembershipClaimRequest
          );
          rows.sort((a, b) => b.submittedAtIso.localeCompare(a.submittedAtIso));
          setMembershipClaims(rows);
        },
        () => {
          try {
            const raw = localStorage.getItem('gymrev_membership_claims');
            if (raw) {
              const parsed = JSON.parse(raw) as MembershipClaimRequest[];
              setMembershipClaims(parsed.filter((c) => c.uid === user.uid));
            }
          } catch {
            // Ignore local storage errors
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'supportTickets'), where('uid', '==', user.uid)),
        (snap) => {
          const rows: SharedSupportTicketRecord[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              ticketId: String(d.ticketId || docSnap.id),
              uid: String(d.uid || ''),
              memberName: String(d.memberName || 'Member'),
              subject: String(d.subject || ''),
              category:
                (d.category as SharedSupportTicketRecord['category']) || 'General enquiry',
              description: String(d.description || ''),
              status: (d.status as SharedSupportTicketRecord['status']) || 'Open',
              staffResponse: d.staffResponse ? String(d.staffResponse) : undefined,
              createdAtIso:
                d.createdAt && typeof d.createdAt.toDate === 'function'
                  ? d.createdAt.toDate().toISOString()
                  : String(d.createdAtIso || ''),
            };
          });
          rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
          setSupportTickets(rows);
        },
        () => {}
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [user]);

  const applyClassEngineState = (state: ClassEngineStateResponse | null) => {
    if (!state) return;
    setServerClockOffsetMs(state.serverNowMs - Date.now());
    setClassSummaries(state.classes || []);
    setUserWaitlistEntries(state.userWaitlistEntries || []);
    setServerUserBookings(state.userBookings || []);
    setServerClassNotifications(state.userNotifications || []);
  };

  // Sync schedule & poll live waitlist/promotion engine state
  useEffect(() => {
    if (!user?.uid) return;
    let active = true;

    const runSync = async () => {
      const state = await syncScheduleAndBookingsWithServer({
        sessions: scheduleSessions,
        bookings: classBookings,
        uid: user.uid,
      });
      if (active) applyClassEngineState(state);
    };
    void runSync();

    const pollInterval = setInterval(async () => {
      const state = await fetchClassWaitlistState(user.uid);
      if (active) applyClassEngineState(state);
    }, activeTab === 'workouts' && workoutsSubTab === 'classes' ? 4000 : 12000);

    return () => {
      active = false;
      clearInterval(pollInterval);
    };
  }, [user?.uid, activeTab, workoutsSubTab, scheduleSessions]);

  // Live 1-second countdown ticker when member has an active seat offer
  const hasActivePromotedOffer = userWaitlistEntries.some((w) => w.status === 'promoted');
  useEffect(() => {
    if (!hasActivePromotedOffer) return;
    const timer = setInterval(() => {
      setCountdownNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [hasActivePromotedOffer]);

  // Poll authoritative membership lifecycle state (expiry, reminders, staff overrides)
  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    const loadLifecycle = async () => {
      const state = await fetchMembershipLifecycleState(user.uid);
      if (active && state) {
        setLifecycleState(state);
      }
    };
    void loadLifecycle();
    const timer = setInterval(
      () => void loadLifecycle(),
      activeTab === 'membership_payments' || activeTab === 'attendance' ? 8000 : 20000
    );
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user?.uid, activeTab, membership?.status, membership?.expiryDateIso]);

  // Redirect logged-out users who open Reception QR / Member Attendance link back after sign-in
  useEffect(() => {
    if (!loading && !user && isAttendanceRoute) {
      navigate(`/signin${redirectQueryParam}` as VisitorRoute);
    }
  }, [loading, user, isAttendanceRoute, redirectQueryParam, navigate]);

  // Poll server attendance overview state (active floor session, expected plan, 12h lock)
  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    const actorRole = role === 'admin' ? 'owner' : role === 'staff' ? 'receptionist' : 'member';
    const loadAttendance = async () => {
      const state = await fetchAttendanceStateApi({ uid: user.uid, role: actorRole });
      if (!active || !state) return;
      setServerActiveCheckIn(state.activeSession || null);
      setServerExpectedPlan(state.expectedPlan || null);
    };
    void loadAttendance();
    const timer = window.setInterval(
      () => void loadAttendance(),
      activeTab === 'attendance' ? 7000 : 18000
    );
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user?.uid, role, activeTab]);

  const { totalVisits, currentStreak, monthVisits, combinedAttendanceLog } = useMemo(() => {
    const presentDates = new Set<string>();
    const entries: {
      id: string;
      methodLabel: string;
      checkInMethod: AttendanceRecord['checkInMethod'];
      status: 'checked_in' | 'checked_out';
      dateLabel: string;
      checkInTimeLabel: string;
      departureTimeLabel: string;
      durationLabel: string;
      locationStatus?: string;
      expectedSummary?: string;
      notes?: string;
      correctionReason?: string;
      timestampLabel: string;
      sortTime: number;
    }[] = [];

    if (!user?.uid) {
      return {
        totalVisits: 0,
        currentStreak: 0,
        monthVisits: 0,
        combinedAttendanceLog: entries,
      };
    }

    attendanceRecords.forEach((rec) => {
      const sourceIso = rec.checkInAtIso || rec.createdAtIso;
      const d = sourceIso ? new Date(sourceIso) : new Date();
      const key = formatLocalDateKey(d);
      presentDates.add(key);

      const depIso = rec.departureAtIso;
      const depDate = depIso ? new Date(depIso) : null;
      const checkInTimeLabel = sourceIso
        ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : 'Recorded Today';
      const departureTimeLabel =
        depDate && !Number.isNaN(depDate.getTime())
          ? depDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : rec.status === 'checked_in'
          ? 'Inside Gym'
          : '—';
      const expectedParts: string[] = [];
      if (rec.expectedArrivalTime) expectedParts.push(`Arr ${rec.expectedArrivalTime}`);
      if (rec.expectedDepartureTime) expectedParts.push(`Dep ${rec.expectedDepartureTime}`);

      entries.push({
        id: rec.recordId,
        methodLabel: formatAttendanceMethodLabel(rec.checkInMethod),
        checkInMethod: rec.checkInMethod,
        status: rec.status === 'checked_in' ? 'checked_in' : 'checked_out',
        dateLabel: key,
        checkInTimeLabel,
        departureTimeLabel,
        durationLabel:
          rec.status === 'checked_out'
            ? formatVisitDurationMinutes(rec.durationMinutes, sourceIso)
            : 'Active',
        locationStatus: rec.locationStatus,
        expectedSummary: expectedParts.length > 0 ? expectedParts.join(' · ') : undefined,
        notes: rec.notes,
        correctionReason: rec.correctionReason,
        timestampLabel: `${key} · ${checkInTimeLabel}`,
        sortTime: d.getTime(),
      });
    });

    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-`;
    let monthCount = 0;
    presentDates.forEach((dateKey) => {
      if (dateKey.startsWith(currentMonthPrefix)) {
        monthCount += 1;
      }
    });

    let streak = 0;
    const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!presentDates.has(formatLocalDateKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (presentDates.has(formatLocalDateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    entries.sort((a, b) => b.sortTime - a.sortTime);

    return {
      totalVisits: presentDates.size,
      currentStreak: streak,
      monthVisits: monthCount,
      combinedAttendanceLog: entries,
    };
  }, [attendanceRecords, calendarRefreshTick, user?.uid]);

  const effectiveTimezone =
    lifecycleState?.memberRecord?.timezone ||
    membership?.timezone ||
    lifecycleState?.config?.timezone ||
    DEFAULT_GYM_TIMEZONE;
  const effectiveStartDateIso =
    lifecycleState?.memberRecord?.startDateIso || membership?.startDateIso || '';
  const effectiveExpiryDateIso =
    lifecycleState?.memberRecord?.expiryDateIso || membership?.expiryDateIso || '';
  const effectiveExpiryAtMs =
    lifecycleState?.memberRecord?.expiryAtMs ?? membership?.expiryAtMs;
  const effectiveExpiredAtIso =
    lifecycleState?.memberRecord?.expiredAtIso || membership?.expiredAtIso || '';
  const effectiveSuspensionReason =
    lifecycleState?.memberRecord?.suspensionReason || membership?.suspensionReason || '';
  const effectivePlanName =
    lifecycleState?.memberRecord?.planName || membership?.planName || 'No Active Plan';
  const effectivePlanId =
    lifecycleState?.memberRecord?.planId || membership?.planId || '';

  const effectiveMembershipStatus: MembershipLifecycleStatus = useMemo(
    () =>
      evaluateEffectiveMembershipStatus({
        rawStatus: lifecycleState?.memberRecord?.status || membership?.status,
        expiryDateIso: effectiveExpiryDateIso,
        expiryAtMs: effectiveExpiryAtMs,
        timezone: effectiveTimezone,
        expiringSoonDays: lifecycleState?.config?.expiringSoonDays ?? 7,
      }),
    [
      lifecycleState?.memberRecord?.status,
      lifecycleState?.config?.expiringSoonDays,
      membership?.status,
      effectiveExpiryDateIso,
      effectiveExpiryAtMs,
      effectiveTimezone,
    ]
  );

  const membershipAccessAllowed =
    effectiveMembershipStatus === 'active' || effectiveMembershipStatus === 'expiring_soon';
  const daysRemaining = useMemo(
    () =>
      effectiveExpiryDateIso
        ? computeDaysRemainingClient(effectiveExpiryDateIso, effectiveTimezone)
        : null,
    [effectiveExpiryDateIso, effectiveTimezone]
  );

  const accessBlockedReason = useMemo(() => {
    if (membershipAccessAllowed) return '';
    if (effectiveMembershipStatus === 'suspended') {
      return effectiveSuspensionReason
        ? `Your membership is currently suspended (${effectiveSuspensionReason}). Please contact front-desk staff to review or reinstate access.`
        : 'Your membership is currently suspended. Contact front-desk staff before renewing or checking in.';
    }
    if (effectiveMembershipStatus === 'cancelled') {
      return 'Your membership was cancelled. Select a new membership plan to reactivate facility entry and class bookings.';
    }
    if (effectiveMembershipStatus === 'expired') {
      return `Your membership expired${effectiveExpiryDateIso ? ` on ${effectiveExpiryDateIso}` : ''}. Renew your pass to restore attendance check-ins and class access.`;
    }
    if (effectiveMembershipStatus === 'pending_verification') {
      return 'Your membership payment is pending verification. Access activates automatically once verification completes.';
    }
    return 'An active membership pass is required for facility entry, QR check-in, and group classes.';
  }, [
    membershipAccessAllowed,
    effectiveMembershipStatus,
    effectiveSuspensionReason,
    effectiveExpiryDateIso,
  ]);

  const memberAnnouncements = useMemo(() => {
    const isActiveMember = membershipAccessAllowed;
    return announcements.filter((ann) => {
      if (ann.status !== 'published') return false;
      if (ann.audience === 'all_members') return true;
      if (ann.audience === 'active_members') return isActiveMember;
      return false;
    });
  }, [announcements, membershipAccessAllowed]);

  const { visibleNotifications, unreadCount, readVisibleIds, urgentUnreadNotification } =
    useMemo(() => {
      const items: MemberNotificationItem[] = [];
      const nowMs = Date.now();

      if (hasSuspiciousSessions) {
        items.push({
          id: 'mem_security_multi_session',
          title: 'Security Alert: Multiple Active Sessions',
          detail:
            'Your account is signed in on more than one device. Review active sessions under Security.',
          category: 'security',
          priority: 'urgent',
          timestampLabel: 'Action Needed',
          sortTime: nowMs + 100000,
          targetRoute: '/member/security',
        });
      }

      orders.slice(0, 4).forEach((ord) => {
        const ts = ord.createdAtIso ? new Date(ord.createdAtIso).getTime() : nowMs - 60000;
        if (isOpenOrderStatus(ord.status)) {
          items.push({
            id: `mem_ord_pending_${ord.orderId}`,
            title:
              ord.status === 'pending_verification'
                ? `Payment Awaiting Confirmation: ${ord.planName}`
                : `Complete Direct UPI Payment: ${ord.planName}`,
            detail:
              ord.status === 'pending_verification'
                ? `${ord.priceDisplay} (${ord.paymentMethod.replace('_', ' ')}) is being verified by front-desk staff.`
                : `${ord.priceDisplay} UPI session is open (${formatOrderStatusLabel(ord.status)}). Submit your UTR once paid.`,
            category: 'payment',
            priority: 'important',
            timestampLabel: formatOrderStatusLabel(ord.status),
            sortTime: ts,
            targetRoute: '/member/payments',
          });
        } else if (ord.status === 'verified') {
          items.push({
            id: `mem_ord_verified_${ord.orderId}`,
            title: `Membership Activated: ${ord.planName}`,
            detail: `Your payment of ${ord.priceDisplay} has been verified. Enjoy full pass access.`,
            category: 'payment',
            priority: 'normal',
            timestampLabel: 'Verified',
            sortTime: ts,
            targetRoute: '/member/membership',
          });
        } else if (ord.status === 'rejected') {
          items.push({
            id: `mem_ord_rejected_${ord.orderId}`,
            title: `Payment Rejected: ${ord.planName}`,
            detail:
              ord.rejectedReason ||
              ord.failureReason ||
              `Payment ${ord.orderId} (${ord.priceDisplay}) could not be verified. Contact reception or retry.`,
            category: 'payment',
            priority: 'important',
            timestampLabel: 'Rejected',
            sortTime: ts,
            targetRoute: '/member/payments',
          });
        } else if (ord.status === 'expired') {
          items.push({
            id: `mem_ord_expired_${ord.orderId}`,
            title: `Payment Window Expired: ${ord.planName}`,
            detail: `Payment session ${ord.orderId} (${ord.priceDisplay}) expired before completion.`,
            category: 'payment',
            priority: 'normal',
            timestampLabel: 'Expired',
            sortTime: ts,
            targetRoute: '/member/payments',
          });
        } else if (ord.status === 'cancelled') {
          items.push({
            id: `mem_ord_cancelled_${ord.orderId}`,
            title: `Payment Cancelled: ${ord.planName}`,
            detail: `Order ${ord.orderId} (${ord.priceDisplay}) was cancelled. Contact reception if you need assistance.`,
            category: 'payment',
            priority: 'important',
            timestampLabel: 'Cancelled',
            sortTime: ts,
            targetRoute: '/member/payments',
          });
        }
      });

      membershipClaims.slice(0, 3).forEach((claim) => {
        const ts = claim.reviewedAtIso
          ? new Date(claim.reviewedAtIso).getTime()
          : claim.submittedAtIso
          ? new Date(claim.submittedAtIso).getTime()
          : nowMs - 120000;
        if (claim.status === 'approved') {
          items.push({
            id: `mem_claim_approved_${claim.claimId}`,
            title: 'Offline Membership Linked',
            detail: `Club ID ${claim.memberId} has been verified and attached to your member account.`,
            category: 'claim',
            priority: 'important',
            timestampLabel: 'Approved',
            sortTime: ts,
            targetRoute: '/member/membership',
          });
        } else if (claim.status === 'rejected' || claim.status === 'needs_info') {
          items.push({
            id: `mem_claim_${claim.status}_${claim.claimId}`,
            title:
              claim.status === 'needs_info'
                ? 'Membership Claim Needs Verification Info'
                : 'Offline Membership Claim Declined',
            detail:
              claim.reviewNotes ||
              `Please verify Member ID ${claim.memberId} with our reception desk.`,
            category: 'claim',
            priority: 'urgent',
            timestampLabel: claim.status === 'needs_info' ? 'Update' : 'Declined',
            sortTime: ts,
            targetRoute: '/member/membership',
          });
        } else if (claim.status === 'pending') {
          items.push({
            id: `mem_claim_pending_${claim.claimId}`,
            title: `Claim Submitted: ${claim.memberId}`,
            detail: 'Front-desk staff are reviewing your offline gym pass link request.',
            category: 'claim',
            priority: 'normal',
            timestampLabel: 'Pending',
            sortTime: ts,
            targetRoute: '/member/membership',
          });
        }
      });

      supportTickets
        .filter((t) => !user?.uid || t.uid === user.uid)
        .filter((t) => Boolean(t.staffResponse) || t.status !== 'Open')
        .slice(0, 3)
        .forEach((t) => {
          const ts = t.createdAtIso ? new Date(t.createdAtIso).getTime() : nowMs - 180000;
          items.push({
            id: `mem_tkt_${t.ticketId}_${t.status}`,
            title: `Support Update: ${t.subject}`,
            detail: t.staffResponse || `Ticket status updated to ${t.status}.`,
            category: 'support',
            priority: 'important',
            timestampLabel: t.status,
            sortTime: ts,
            targetRoute: '/member/support',
          });
        });

      workoutPlans
        .filter((wp) => wp.trainerId && wp.trainerId !== user?.uid)
        .slice(0, 3)
        .forEach((wp, idx) => {
          items.push({
            id: `mem_wp_${wp.planId}`,
            title: `Coach Assigned Plan: ${wp.title}`,
            detail: `${wp.focus} — ${wp.exercisesSummary}`,
            category: 'workout',
            priority: 'normal',
            timestampLabel: 'Workout',
            sortTime: nowMs - 240000 - idx * 1000,
            targetRoute: '/member/workouts',
          });
        });

      // Merge server-side waitlist, promotion, expiry, and cancellation notifications (deduplicated)
      serverClassNotifications.slice(0, 10).forEach((cn) => {
        items.push({
          id: `mem_clsn_${cn.dedupeKey}`,
          title: cn.title,
          detail: cn.detail,
          category: 'class',
          priority: cn.priority,
          timestampLabel: cn.type.replace(/_/g, ' '),
          sortTime: cn.createdAtMs,
          targetRoute: '/member/classes',
        });
      });

      // Merge membership lifecycle & pre-expiry in-app reminders (deduplicated)
      (lifecycleState?.memberNotifications || []).slice(0, 10).forEach((mn) => {
        items.push({
          id: `mem_lcn_${mn.dedupeKey}`,
          title: mn.title,
          detail: mn.detail,
          category:
            mn.type === 'expiry_reminder' || mn.type === 'membership_expired'
              ? 'expiry'
              : 'membership',
          priority: mn.priority,
          timestampLabel: mn.type.replace(/_/g, ' '),
          sortTime: mn.createdAtMs,
          targetRoute: '/member/membership',
        });
      });

      const mergedActiveBookingsCount = new Set([
        ...classBookings.filter((cb) => cb.status === 'booked').map((cb) => cb.bookingId),
        ...serverUserBookings.filter((sb) => sb.status === 'booked').map((sb) => sb.bookingId),
      ]);

      classBookings
        .filter((cb) => cb.status === 'booked' && mergedActiveBookingsCount.has(cb.bookingId))
        .slice(0, 3)
        .forEach((cb, idx) => {
          items.push({
            id: `mem_cls_${cb.bookingId}`,
            title: `Class Reserved: ${cb.classTitle}`,
            detail: `${cb.dayLabel} · ${cb.slotLabel} is booked on your pass.`,
            category: 'class',
            priority: 'normal',
            timestampLabel: 'Booked',
            sortTime: nowMs - 300000 - idx * 1000,
            targetRoute: '/member/classes',
          });
        });

      memberAnnouncements.slice(0, 5).forEach((ann) => {
        const ts = ann.createdAtIso
          ? new Date(ann.createdAtIso).getTime()
          : new Date(ann.publishDateIso).getTime() || nowMs - 360000;
        items.push({
          id: `mem_ann_${ann.announcementId}`,
          title: ann.title,
          detail: ann.message,
          category: 'announcement',
          priority: ann.priority,
          timestampLabel: ann.publishDateIso,
          sortTime: ts,
          targetRoute: '/member',
        });
      });

      const priorityRank: Record<MemberNotificationItem['priority'], number> = {
        urgent: 3,
        important: 2,
        normal: 1,
      };
      items.sort((a, b) => {
        const pDiff = priorityRank[b.priority] - priorityRank[a.priority];
        if (pDiff !== 0) return pDiff;
        return b.sortTime - a.sortTime;
      });

      const visible = items.filter((item) => !notifState.dismissedIds.includes(item.id));
      const unread = visible.filter((item) => !notifState.readIds.includes(item.id)).length;
      const readIds = visible
        .filter((item) => notifState.readIds.includes(item.id))
        .map((item) => item.id);
      const topUrgent = visible.find(
        (item) => item.priority === 'urgent' && !notifState.readIds.includes(item.id)
      );

      return {
        visibleNotifications: visible,
        unreadCount: unread,
        readVisibleIds: readIds,
        urgentUnreadNotification: topUrgent,
      };
    }, [
      hasSuspiciousSessions,
      orders,
      membershipClaims,
      supportTickets,
      workoutPlans,
      classBookings,
      serverUserBookings,
      serverClassNotifications,
      lifecycleState?.memberNotifications,
      memberAnnouncements,
      notifState,
      user?.uid,
    ]);

  const todayIsoInGymTz = formatIsoDateInTimezoneClient(Date.now(), effectiveTimezone);
  const todayExpectedPlan = useMemo(() => {
    const fromFs = expectedPlans.find(
      (p) => p.dateIso === todayIsoInGymTz && p.status === 'expected'
    );
    return (
      fromFs ||
      (serverExpectedPlan &&
      serverExpectedPlan.dateIso === todayIsoInGymTz &&
      serverExpectedPlan.status === 'expected'
        ? serverExpectedPlan
        : null)
    );
  }, [expectedPlans, serverExpectedPlan, todayIsoInGymTz]);

  useEffect(() => {
    if (todayExpectedPlan) {
      if (!expectedArrivalInput && todayExpectedPlan.expectedArrivalTime) {
        setExpectedArrivalInput(todayExpectedPlan.expectedArrivalTime);
      }
      if (!expectedDepartureInput && todayExpectedPlan.expectedDepartureTime) {
        setExpectedDepartureInput(todayExpectedPlan.expectedDepartureTime);
      }
      if (!expectedPlanNotes && todayExpectedPlan.notes) {
        setExpectedPlanNotes(todayExpectedPlan.notes);
      }
    }
  }, [todayExpectedPlan]);

  const activeCheckIn = useMemo(() => {
    const fsActive = attendanceRecords.find((r) => r.status === 'checked_in');
    if (fsActive) return fsActive;
    if (serverActiveCheckIn && serverActiveCheckIn.status === 'checked_in') {
      return serverActiveCheckIn;
    }
    return null;
  }, [attendanceRecords, serverActiveCheckIn]);

  const recent12hGuard = useMemo(() => {
    if (activeCheckIn) return null;
    const latest = attendanceRecords[0];
    if (!latest) return null;
    const checkInMs =
      latest.checkInAtMs ||
      (latest.checkInAtIso || latest.createdAtIso
        ? Date.parse(latest.checkInAtIso || latest.createdAtIso)
        : 0);
    if (!checkInMs || !Number.isFinite(checkInMs)) return null;
    const elapsedMs = Date.now() - checkInMs;
    const twelveHoursMs = 12 * 60 * 60 * 1000;
    if (elapsedMs >= twelveHoursMs) return null;
    const nextAllowedMs = checkInMs + twelveHoursMs;
    return {
      lastCheckInIso: latest.checkInAtIso || latest.createdAtIso,
      nextAllowedIso: new Date(nextAllowedMs).toISOString(),
      nextAllowedLabel: new Date(nextAllowedMs).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  }, [activeCheckIn, attendanceRecords]);

  if (loading) {
    return (
      <section className="min-h-[70vh] bg-[#0A0A0A] py-20 px-4 flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-[#303030] border-t-[#DC2626] animate-spin" />
      </section>
    );
  }

  const effectiveProfile =
    profile ||
    (isDemoOverride
      ? {
          uid: 'demo_member_1',
          displayName: 'Demo Member',
          email: 'member.demo@gymrevolution.in',
          phone: '+91 97272 52239',
          profileCompleted: true,
          waiverAccepted: true,
        }
      : null);

  if ((!user || !profile) && !isDemoOverride) {
    return (
      <section className="min-h-screen bg-[#0A0A0A] py-20 px-4 flex items-center justify-center">
        <div className="w-full max-w-md rounded-xl border border-[#303030] bg-[#181818] p-6 sm:p-8 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#303030] bg-[#101010] text-[#DC2626]">
            <User className="h-5 w-5" />
          </div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-[#FFFFFF]">
            Member Dashboard Sign-In
          </h1>
          <p className="mt-2 text-sm text-[#A3A3A3] leading-relaxed">
            {isReceptionQrEntry
              ? 'Sign in with your member account to complete your Reception Desk QR check-in or confirm departure.'
              : 'Sign in to open your GYM REVOLUTION dashboard, attendance desk, workouts, and membership.'}
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => navigate(`/signin${redirectQueryParam}` as VisitorRoute)}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#EF4444] transition-colors cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => navigate(`/signup${redirectQueryParam}` as VisitorRoute)}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#303030] bg-[#101010] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#DC2626] transition-colors cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>Create Account</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const activeProfile = effectiveProfile!;
  const effectiveUserId = user?.uid || activeProfile.uid;

  const initials = activeProfile.displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const membershipIsActive = membershipAccessAllowed;
  const membershipStatusLabel = formatMembershipStatusLabel(effectiveMembershipStatus);
  const actorRoleForApi = role === 'admin' ? 'owner' : role === 'staff' ? 'receptionist' : 'member';

  const requestBrowserLocation = async (
    interactivePrompt = false
  ): Promise<{ granted: boolean; statusText: string }> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return { granted: false, statusText: 'Location unavailable in browser' };
    }
    if (!interactivePrompt && !checkInLocationEnabled) {
      return {
        granted: false,
        statusText: 'Online check-in without location (permission not requested)',
      };
    }
    setLocationDetecting(true);
    setLocationFeedback('');
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = `${pos.coords.latitude.toFixed(4)}° N, ${pos.coords.longitude.toFixed(4)}° E`;
          setCheckInCoordsText(coords);
          setCheckInLocationEnabled(true);
          setLocationDetecting(false);
          setLocationFeedback(`Location tagged (${coords}).`);
          try {
            localStorage.setItem('gymrev_location_permission_granted', 'true');
            localStorage.setItem('gymrev_location_coords', coords);
          } catch {
            // Ignore storage errors
          }
          resolve({ granted: true, statusText: coords });
        },
        (err) => {
          setLocationDetecting(false);
          const denied = err?.code === 1;
          const fallbackMsg = denied
            ? 'Permission denied — check-in continued without GPS'
            : 'Location unavailable — check-in continued';
          setLocationFeedback(
            denied
              ? 'Browser location permission was denied. Check-in works normally without GPS.'
              : 'Could not lock GPS coordinates right now. Check-in works normally without GPS.'
          );
          if (denied) {
            setCheckInLocationEnabled(false);
            try {
              localStorage.setItem('gymrev_location_permission_granted', 'false');
            } catch {
              // Ignore storage errors
            }
          }
          resolve({ granted: false, statusText: fallbackMsg });
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 120000 }
      );
    });
  };

  const handleSaveExpectedVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    if (!expectedArrivalInput.trim()) {
      setErrorMessage('Enter an expected arrival time (HH:MM) to save your visit estimate.');
      return;
    }
    setExpectedPlanSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await saveExpectedVisitPlanApi({
        targetUid: user.uid,
        memberName: activeProfile.displayName,
        expectedArrivalTime: expectedArrivalInput.trim(),
        expectedDepartureTime: expectedDepartureInput.trim() || undefined,
        status: 'expected',
        notes: expectedPlanNotes.trim() || undefined,
        actorUid: user.uid,
        actorRole: actorRoleForApi,
      });
      if (!res.success || !res.plan) {
        setErrorMessage(res.error || 'Unable to save expected visit times.');
        return;
      }
      setServerExpectedPlan(res.plan);
      if (!res.persistedInFirestore) {
        try {
          await setDoc(
            doc(db, 'expectedAttendancePlans', res.plan.planId),
            {
              ...res.plan,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (fsErr) {
          console.warn('[Firestore Expected Plan Mirror Warning]', fsErr);
        }
      }
      setStatusMessage(
        `Saved expected visit forecast (${res.plan.expectedArrivalTime}${
          res.plan.expectedDepartureTime ? ` – ${res.plan.expectedDepartureTime}` : ''
        }). Actual attendance is only logged when you Check In.`
      );
    } finally {
      setExpectedPlanSaving(false);
    }
  };

  const handleCancelExpectedVisit = async () => {
    if (!user?.uid || !todayExpectedPlan) return;
    setExpectedPlanSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await saveExpectedVisitPlanApi({
        targetUid: user.uid,
        memberName: activeProfile.displayName,
        expectedArrivalTime: todayExpectedPlan.expectedArrivalTime,
        expectedDepartureTime: todayExpectedPlan.expectedDepartureTime,
        status: 'cancelled',
        actorUid: user.uid,
        actorRole: actorRoleForApi,
      });
      if (res.success && res.plan) {
        setServerExpectedPlan(null);
        if (!res.persistedInFirestore) {
          try {
            await setDoc(
              doc(db, 'expectedAttendancePlans', res.plan.planId),
              {
                ...res.plan,
                status: 'cancelled',
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          } catch {
            // Non-blocking
          }
        }
        setExpectedArrivalInput('');
        setExpectedDepartureInput('');
        setExpectedPlanNotes('');
        setStatusMessage('Cleared your expected visit schedule for today.');
      }
    } finally {
      setExpectedPlanSaving(false);
    }
  };

  const handlePerformMemberCheckIn = async (method: 'online' | 'reception_qr') => {
    if (!user?.uid || attendanceActionBusy) return;
    setErrorMessage('');
    setStatusMessage('');

    if (!membershipAccessAllowed) {
      setErrorMessage(accessBlockedReason);
      return;
    }
    if (activeCheckIn) {
      setErrorMessage(
        'You are already checked in right now. Confirm departure before starting a new visit.'
      );
      return;
    }
    if (recent12hGuard) {
      setErrorMessage(
        `A check-in was already recorded within the last 12 hours. Next check-in allowed after ${recent12hGuard.nextAllowedLabel}.`
      );
      return;
    }

    setAttendanceActionBusy('checkin');
    const opKeyId = `att_in:${user.uid}:${method}`;
    const idempotencyKey =
      pendingOpKeysRef.current[opKeyId] ||
      (pendingOpKeysRef.current[opKeyId] = generateIdempotencyKey('att_in'));

    try {
      const locInfo =
        method === 'online'
          ? await requestBrowserLocation(true)
          : checkInLocationEnabled
          ? await requestBrowserLocation(false)
          : { granted: false, statusText: 'Reception desk QR check-in' };

      if (method === 'reception_qr' && qrPresenceRequired) {
        const cleanCode = presenceCodeInput.replace(/\D+/g, '');
        if (cleanCode.length !== 6) {
          setErrorMessage('Enter the 6-digit live verification code displayed at reception to check in.');
          setAttendanceActionBusy(null);
          return;
        }
      }

      const serverRes = await performMemberCheckInApi({
        targetUid: user.uid,
        memberName: activeProfile.displayName,
        checkInMethod: method,
        expectedArrivalTime: expectedArrivalInput.trim() || todayExpectedPlan?.expectedArrivalTime || undefined,
        expectedDepartureTime:
          expectedDepartureInput.trim() || todayExpectedPlan?.expectedDepartureTime || undefined,
        locationGranted: locInfo.granted,
        locationStatus: locInfo.statusText,
        qrToken: method === 'reception_qr' ? entranceQrToken || undefined : undefined,
        presenceCode:
          method === 'reception_qr' ? presenceCodeInput.replace(/\D+/g, '') || undefined : undefined,
        notes:
          method === 'reception_qr'
            ? 'Member checked in via permanent entrance QR'
            : locInfo.granted
            ? `Online check-in (${locInfo.statusText})`
            : 'Online check-in via member dashboard',
        idempotencyKey,
        actorUid: user.uid,
        actorName: activeProfile.displayName,
        actorRole: actorRoleForApi,
        fallbackStatus: effectiveMembershipStatus,
        fallbackExpiryDateIso: effectiveExpiryDateIso,
        fallbackPlanId: effectivePlanId,
      });

      if (!serverRes.success || !serverRes.allowed || !serverRes.record) {
        if (!serverRes.networkError) {
          delete pendingOpKeysRef.current[opKeyId];
        }
        setErrorMessage(serverRes.error || accessBlockedReason || 'Unable to complete check-in.');
        const refreshed = await fetchAttendanceStateApi({ uid: user.uid, role: actorRoleForApi });
        if (refreshed) setServerActiveCheckIn(refreshed.activeSession || null);
        return;
      }

      delete pendingOpKeysRef.current[opKeyId];
      const rec = serverRes.record;

      if (!serverRes.persistedInFirestore) {
        try {
          await runTransaction(db, async (tx) => {
            const lockRef = doc(db, 'attendanceCheckInLocks', user.uid);
            const lockSnap = await tx.get(lockRef);
            if (lockSnap.exists()) {
              const lockData = lockSnap.data();
              const lastAtMs =
                lockData.lastCheckInAt && typeof lockData.lastCheckInAt.toMillis === 'function'
                  ? lockData.lastCheckInAt.toMillis()
                  : 0;
              if (lastAtMs > 0 && Date.now() - lastAtMs < 12 * 60 * 60 * 1000) {
                throw new Error('DUPLICATE_CHECKIN_12H');
              }
            }

            tx.set(doc(db, 'attendanceRecords', rec.recordId), {
              recordId: rec.recordId,
              uid: user.uid,
              memberName: rec.memberName.slice(0, 80),
              checkInMethod: rec.checkInMethod,
              recordedBy: user.uid,
              status: 'checked_in',
              checkInAtMs: rec.checkInAtMs || Date.now(),
              checkInAtIso: rec.checkInAtIso || rec.createdAtIso,
              ...(rec.expectedArrivalTime ? { expectedArrivalTime: rec.expectedArrivalTime } : {}),
              ...(rec.expectedDepartureTime ? { expectedDepartureTime: rec.expectedDepartureTime } : {}),
              ...(typeof rec.locationGranted === 'boolean' ? { locationGranted: rec.locationGranted } : {}),
              ...(rec.locationStatus ? { locationStatus: rec.locationStatus } : {}),
              ...(rec.notes ? { notes: rec.notes.slice(0, 240) } : {}),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            tx.set(lockRef, {
              uid: user.uid,
              lastRecordId: rec.recordId,
              recordedBy: user.uid,
              lastCheckInAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        } catch (fsErr: any) {
          if (fsErr?.message === 'DUPLICATE_CHECKIN_12H') {
            setErrorMessage('Duplicate check-in blocked by the 12-hour attendance guard.');
            return;
          }
          console.warn('[Firestore Check-In Mirror Warning]', fsErr);
        }
      }

      setServerActiveCheckIn(rec);
      setPresenceCodeInput('');
      setCalendarRefreshTick((t) => t + 1);
      setStatusMessage(
        `${formatAttendanceMethodLabel(method)} recorded at ${new Date(
          rec.checkInAtIso || rec.createdAtIso
        ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.${
          locInfo.granted ? ' Location attached.' : ''
        }`
      );
    } finally {
      setAttendanceActionBusy(null);
    }
  };

  const handlePerformMemberDeparture = async (
    departureMethod: 'member_dashboard' | 'reception_qr',
    confirmImmediateDeparture = false
  ) => {
    if (!user?.uid || !activeCheckIn || attendanceActionBusy) return;
    setErrorMessage('');
    setStatusMessage('');
    setAttendanceActionBusy('depart');

    const opKeyId = `att_out:${activeCheckIn.recordId}`;
    const idempotencyKey =
      pendingOpKeysRef.current[opKeyId] ||
      (pendingOpKeysRef.current[opKeyId] = generateIdempotencyKey('att_out'));

    try {
      const serverRes = await performMemberDepartureApi({
        targetUid: user.uid,
        recordId: activeCheckIn.recordId,
        departureMethod,
        confirmImmediateDeparture,
        idempotencyKey,
        actorUid: user.uid,
        actorRole: actorRoleForApi,
      });

      if (!serverRes.success || !serverRes.record) {
        if (!serverRes.networkError) {
          delete pendingOpKeysRef.current[opKeyId];
        }
        if (serverRes.errorCode === 'IMMEDIATE_DEPARTURE_CONFIRM_REQUIRED') {
          setPendingDepartConfirm({
            method: departureMethod,
            immediateWarning:
              serverRes.error ||
              'You just checked in moments ago. Please confirm that you really want to check out now.',
          });
          return;
        }
        setErrorMessage(serverRes.error || 'Unable to record departure.');
        return;
      }

      delete pendingOpKeysRef.current[opKeyId];
      setPendingDepartConfirm(null);
      const updated = serverRes.record;
      if (!serverRes.persistedInFirestore) {
        try {
          await updateDoc(doc(db, 'attendanceRecords', updated.recordId), {
            status: 'checked_out',
            departureAtMs: updated.departureAtMs || Date.now(),
            departureAtIso: updated.departureAtIso || new Date().toISOString(),
            departureMethod: updated.departureMethod || departureMethod,
            durationMinutes: updated.durationMinutes ?? 1,
            updatedAtIso: updated.updatedAtIso || new Date().toISOString(),
            updatedAt: serverTimestamp(),
          });
        } catch (fsErr) {
          console.warn('[Firestore Departure Mirror Warning]', fsErr);
        }
      }

      setServerActiveCheckIn(null);
      setCalendarRefreshTick((t) => t + 1);
      setStatusMessage(
        `Departure confirmed at ${new Date(
          updated.departureAtIso || Date.now()
        ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${formatVisitDurationMinutes(
          updated.durationMinutes,
          updated.checkInAtIso || updated.createdAtIso
        )} session).`
      );
    } finally {
      setAttendanceActionBusy(null);
    }
  };

  const handleSaveProfileAndHealth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrorMessage('Please enter your display name.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await saveProfileCompletion({
        displayName: displayName.trim(),
        phone: phone.trim(),
        emergencyContactName: emergencyContactName.trim(),
        emergencyContactPhone: emergencyContactPhone.trim(),
        preferredGoal,
      });

      await saveHealthDisclosure({
        hasConditions,
        conditionsSummary: hasConditions ? conditionsSummary.trim() : 'None reported',
        injuries: hasConditions ? injuries.trim() : '',
        medications: hasConditions ? medications.trim() : '',
        consentGiven: true,
      });

      setStatusMessage('Profile and Health settings updated successfully.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not update your profile. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimMemberId.trim() || !claimName.trim()) {
      setClaimError('Please provide your Member ID / Desk Receipt and Full Name.');
      return;
    }
    if (!user) return;

    const effectivePhone = (claimPhone || phone || profile?.phone || '').trim();
    if (effectivePhone.length < 6) {
      setClaimError('Please enter a valid contact phone number (at least 6 digits).');
      return;
    }

    setClaimSubmitting(true);
    setClaimError('');
    setClaimMessage('');
    try {
      const claimId = `claim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const submittedAtIso = new Date().toISOString();
      await setDoc(doc(db, 'membershipClaims', claimId), {
        claimId,
        memberId: claimMemberId.trim().slice(0, 64),
        fullName: claimName.trim().slice(0, 80),
        phone: effectivePhone.slice(0, 24),
        email: (claimEmail || user.email || '').trim().slice(0, 160),
        uid: user.uid,
        status: 'pending',
        submittedAtIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setClaimMessage('Membership claim submitted successfully. Front desk staff will verify your receipt.');
      setClaimMemberId('');
      setClaimName('');
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Failed to submit claim. Please try again.');
    } finally {
      setClaimSubmitting(false);
    }
  };

  const handleAddWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !workoutTitle.trim() || !workoutExercises.trim() || !isVerifiedUser) return;
    setWorkoutSaving(true);
    const planId = `wrk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'workoutPlans', planId), {
        planId,
        memberId: user.uid,
        trainerId: user.uid,
        title: workoutTitle.trim().slice(0, 100),
        focus: workoutFocus.slice(0, 80),
        exercisesSummary: workoutExercises.trim().slice(0, 1000),
        progressNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setWorkoutTitle('');
      setWorkoutExercises('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `workoutPlans/${planId}`);
    } finally {
      setWorkoutSaving(false);
    }
  };

  const refreshClassState = async () => {
    if (!user?.uid) return;
    const state = await fetchClassWaitlistState(user.uid);
    applyClassEngineState(state);
  };

  const handleBookClass = async (session: ScheduleSession) => {
    if (!isVerifiedUser || !user || classActionBusyId) return;
    setErrorMessage('');
    setStatusMessage('');
    setFailedClassAction(null);
    if (!membershipAccessAllowed) {
      setErrorMessage(accessBlockedReason || policies.membershipRequirement);
      return;
    }

    const opKeyId = `book:${session.id}`;
    const idempotencyKey =
      pendingOpKeysRef.current[opKeyId] ||
      (pendingOpKeysRef.current[opKeyId] = generateIdempotencyKey('book'));

    setClassActionBusyId(session.id);
    const bookingId = `bkg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      const result = await bookGroupClassApi({
        classId: session.id,
        uid: user.uid,
        memberName: activeProfile.displayName,
        isVerified: isVerifiedUser,
        membershipActive: membershipAccessAllowed,
        bookingId,
        idempotencyKey,
        actorUid: user.uid,
        actorRole: role === 'admin' ? 'owner' : role === 'staff' ? 'receptionist' : 'member',
      });

      if (!result.success) {
        const errMsg = result.error || 'Unable to reserve class spot.';
        setErrorMessage(errMsg);
        if (result.networkError || result.timedOut) {
          setFailedClassAction({
            label: `Reserve Spot (${session.className})`,
            opType: 'book',
            session,
            error: errMsg,
          });
        } else {
          delete pendingOpKeysRef.current[opKeyId];
        }
        await refreshClassState();
        return;
      }

      delete pendingOpKeysRef.current[opKeyId];
      const finalBookingId = result.booking?.bookingId || bookingId;
      if (!result.persistedInFirestore) {
        try {
          await setDoc(doc(db, 'classBookings', finalBookingId), {
            bookingId: finalBookingId,
            classId: session.id,
            uid: user.uid,
            memberName: activeProfile.displayName,
            classTitle: session.className,
            dayLabel: session.day,
            slotLabel: session.slotLabel,
            status: 'booked',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (fsErr) {
          console.warn('[Firestore Booking Mirror Warning]', fsErr);
        }
      }

      setStatusMessage(
        result.idempotentReplay
          ? `Reservation verified for ${session.className} (duplicate submission safely deduplicated).`
          : `Reserved spot in ${session.className} (${session.day} · ${session.slotLabel}).`
      );
      await refreshClassState();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to book class.';
      setErrorMessage(msg);
      setFailedClassAction({
        label: `Reserve Spot (${session.className})`,
        opType: 'book',
        session,
        error: msg,
      });
    } finally {
      setClassActionBusyId(null);
    }
  };

  const handleJoinWaitlist = async (session: ScheduleSession) => {
    if (!isVerifiedUser || !user || classActionBusyId) return;
    setErrorMessage('');
    setStatusMessage('');
    setFailedClassAction(null);
    if (!membershipAccessAllowed) {
      setErrorMessage(accessBlockedReason || policies.membershipRequirement);
      return;
    }

    const opKeyId = `wjoin:${session.id}`;
    const idempotencyKey =
      pendingOpKeysRef.current[opKeyId] ||
      (pendingOpKeysRef.current[opKeyId] = generateIdempotencyKey('wjoin'));

    setClassActionBusyId(session.id);
    try {
      const result = await joinClassWaitlistApi({
        classId: session.id,
        uid: user.uid,
        memberName: activeProfile.displayName,
        isVerified: isVerifiedUser,
        membershipActive: membershipAccessAllowed,
        idempotencyKey,
        actorUid: user.uid,
      });
      if (!result.success) {
        const errMsg = result.error || 'Unable to join waitlist.';
        setErrorMessage(errMsg);
        if (result.networkError || result.timedOut) {
          setFailedClassAction({
            label: `Join Waitlist (${session.className})`,
            opType: 'join_waitlist',
            session,
            error: errMsg,
          });
        } else {
          delete pendingOpKeysRef.current[opKeyId];
        }
        await refreshClassState();
        return;
      }
      delete pendingOpKeysRef.current[opKeyId];
      const pos = result.waitlistEntry?.waitlistPosition;
      setStatusMessage(
        `Joined waitlist for ${session.className}${pos ? ` at Position #${pos}` : ''}.`
      );
      await refreshClassState();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to join waitlist.';
      setErrorMessage(msg);
      setFailedClassAction({
        label: `Join Waitlist (${session.className})`,
        opType: 'join_waitlist',
        session,
        error: msg,
      });
    } finally {
      setClassActionBusyId(null);
    }
  };

  const handleLeaveWaitlist = async (classId: string, entryId?: string) => {
    if (!isVerifiedUser || !user || classActionBusyId) return;
    setErrorMessage('');
    setStatusMessage('');
    setClassActionBusyId(classId);
    try {
      const result = await leaveClassWaitlistApi({
        classId,
        uid: user.uid,
        entryId,
        actorUid: user.uid,
      });
      if (!result.success) {
        setErrorMessage(result.error || 'Unable to leave waitlist.');
        return;
      }
      setStatusMessage(
        result.wasPromoted
          ? 'Left waitlist and released your reserved seat to the next eligible member.'
          : 'Removed from class waitlist.'
      );
      await refreshClassState();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to leave waitlist.');
    } finally {
      setClassActionBusyId(null);
    }
  };

  const handleAcceptPromotion = async (classId: string, promotionId?: string) => {
    if (!isVerifiedUser || !user || classActionBusyId) return;
    setErrorMessage('');
    setStatusMessage('');
    setFailedClassAction(null);
    if (!membershipAccessAllowed) {
      setErrorMessage(accessBlockedReason || policies.membershipRequirement);
      return;
    }

    const opKeyId = `promo_acc:${classId}:${promotionId || 'latest'}`;
    const idempotencyKey =
      pendingOpKeysRef.current[opKeyId] ||
      (pendingOpKeysRef.current[opKeyId] = generateIdempotencyKey('promo_acc'));

    setClassActionBusyId(classId);
    try {
      const result = await acceptSeatPromotionApi({
        classId,
        uid: user.uid,
        promotionId,
        membershipActive: membershipAccessAllowed,
        idempotencyKey,
        actorUid: user.uid,
      });
      if (!result.success) {
        const errMsg = result.error || 'Unable to accept promoted seat.';
        setErrorMessage(errMsg);
        if (result.networkError || result.timedOut) {
          setFailedClassAction({
            label: 'Accept Promoted Seat',
            opType: 'accept_promotion',
            classId,
            promotionId,
            error: errMsg,
          });
        } else {
          delete pendingOpKeysRef.current[opKeyId];
        }
        await refreshClassState();
        return;
      }
      delete pendingOpKeysRef.current[opKeyId];
      if (!result.persistedInFirestore && result.booking) {
        try {
          await setDoc(doc(db, 'classBookings', result.booking.bookingId), {
            bookingId: result.booking.bookingId,
            classId: result.booking.classId,
            uid: user.uid,
            memberName: activeProfile.displayName,
            classTitle: result.booking.classTitle,
            dayLabel: result.booking.dayLabel,
            slotLabel: result.booking.slotLabel,
            status: 'booked',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Booking is already confirmed on authoritative server ledger
        }
      }
      setStatusMessage(
        `Seat confirmed! You are now booked for ${result.booking?.classTitle || 'this class'}.`
      );
      await refreshClassState();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to accept promotion.';
      setErrorMessage(msg);
      setFailedClassAction({
        label: 'Accept Promoted Seat',
        opType: 'accept_promotion',
        classId,
        promotionId,
        error: msg,
      });
    } finally {
      setClassActionBusyId(null);
    }
  };

  const handleDeclinePromotion = async (classId: string, promotionId?: string) => {
    if (!isVerifiedUser || !user || classActionBusyId) return;
    setErrorMessage('');
    setStatusMessage('');
    setClassActionBusyId(classId);
    try {
      const result = await declineSeatPromotionApi({
        classId,
        uid: user.uid,
        promotionId,
        actorUid: user.uid,
      });
      if (!result.success) {
        setErrorMessage(result.error || 'Unable to decline seat offer.');
        await refreshClassState();
        return;
      }
      setStatusMessage('Declined seat offer. The seat has been passed to the next waitlisted member.');
      await refreshClassState();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to decline promotion.');
    } finally {
      setClassActionBusyId(null);
    }
  };

  const handleCancelBooking = async (bookingId: string, classId?: string) => {
    if (!isVerifiedUser || !user || classActionBusyId) return;
    setErrorMessage('');
    setStatusMessage('');
    setFailedClassAction(null);

    const opKeyId = `cancel:${bookingId}`;
    const idempotencyKey =
      pendingOpKeysRef.current[opKeyId] ||
      (pendingOpKeysRef.current[opKeyId] = generateIdempotencyKey('cancel'));

    setClassActionBusyId(bookingId);
    try {
      const serverRes = await cancelClassBookingApi({
        bookingId,
        classId,
        uid: user.uid,
        cancelledBy: 'member',
        idempotencyKey,
        actorUid: user.uid,
        actorRole: 'member',
      });

      if (!serverRes.success) {
        const errMsg =
          serverRes.error || 'Cancellation could not be confirmed by server. Your booking remains intact.';
        setErrorMessage(errMsg);
        if (serverRes.networkError || serverRes.timedOut) {
          setFailedClassAction({
            label: 'Retry Booking Cancellation',
            opType: 'cancel_booking',
            bookingId,
            classId,
            error: errMsg,
          });
        } else {
          delete pendingOpKeysRef.current[opKeyId];
        }
        await refreshClassState();
        return;
      }

      delete pendingOpKeysRef.current[opKeyId];
      const existingFs = classBookings.find((b) => b.bookingId === bookingId);
      if (!serverRes.persistedInFirestore && existingFs) {
        try {
          await updateDoc(doc(db, 'classBookings', bookingId), {
            status: 'cancelled',
            updatedAt: serverTimestamp(),
          });
        } catch (fsErr) {
          console.warn('[Firestore Cancel Mirror Warning]', fsErr);
        }
      }
      const promotedCount = serverRes.promotedEntries?.length || 0;
      setStatusMessage(
        promotedCount > 0
          ? 'Class booking cancelled and open seat automatically offered to the waitlist.'
          : serverRes.alreadyCancelled
          ? 'Class booking was already cancelled.'
          : 'Class booking cancelled.'
      );
      await refreshClassState();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to cancel booking.';
      setErrorMessage(msg);
      setFailedClassAction({
        label: 'Retry Booking Cancellation',
        opType: 'cancel_booking',
        bookingId,
        classId,
        error: msg,
      });
    } finally {
      setClassActionBusyId(null);
    }
  };

  const handleRetryFailedClassAction = () => {
    if (!failedClassAction) return;
    if (failedClassAction.opType === 'book' && failedClassAction.session) {
      void handleBookClass(failedClassAction.session);
    } else if (failedClassAction.opType === 'join_waitlist' && failedClassAction.session) {
      void handleJoinWaitlist(failedClassAction.session);
    } else if (failedClassAction.opType === 'cancel_booking' && failedClassAction.bookingId) {
      void handleCancelBooking(failedClassAction.bookingId, failedClassAction.classId);
    } else if (failedClassAction.opType === 'accept_promotion' && failedClassAction.classId) {
      void handleAcceptPromotion(failedClassAction.classId, failedClassAction.promotionId);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    navigate('/signin');
  };

  const navItems: {
    id: MemberTab;
    label: string;
    route:
      | '/member'
      | '/member/membership'
      | '/member/attendance'
      | '/member/training'
      | '/member/support';
    icon: React.ReactNode;
  }[] = [
    { id: 'home', label: 'Home', route: '/member', icon: <Home className="h-4 w-4" /> },
    {
      id: 'membership_payments',
      label: 'Membership',
      route: '/member/membership',
      icon: <BadgeCheck className="h-4 w-4" />,
    },
    { id: 'attendance', label: 'Attendance', route: '/member/attendance', icon: <History className="h-4 w-4" /> },
    { id: 'workouts', label: 'Training', route: '/member/training', icon: <Dumbbell className="h-4 w-4" /> },
    ...(memberPortalConfig.showSupportHub
      ? [
          {
            id: 'support' as const,
            label: 'Support',
            route: '/member/support' as const,
            icon: <LifeBuoy className="h-4 w-4" />,
          },
        ]
      : []),
  ];

  const handleSelectRenewPlan = (plan: {
    id: string;
    tierName: string;
    durationLabel: string;
    priceDisplay: string;
    amountInr: number;
    peopleCovered?: number;
    billingNote?: string;
  }) => {
    setSelectedPlan({
      id: plan.id,
      tierName: plan.tierName,
      durationLabel: plan.durationLabel,
      priceDisplay: plan.priceDisplay,
      amountInr: plan.amountInr,
      peopleCovered: plan.peopleCovered || 1,
      billingNote: plan.billingNote,
    });
    navigate('/checkout');
  };

  const currentDateString = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const pageTitle =
    activeTab === 'membership_payments'
      ? 'Membership'
      : activeTab === 'attendance'
      ? 'Attendance'
      : activeTab === 'workouts'
      ? 'Training'
      : activeTab === 'support'
      ? 'Support'
      : activeTab === 'account'
      ? accountSubTab === 'security'
        ? 'Login Security'
        : 'Profile & Health'
      : 'Home';

  return (
    <div className="gr-portal min-h-screen overflow-x-hidden bg-[#0A0A0A] text-[#FFFFFF] flex flex-col lg:flex-row">
      {/* MOBILE DRAWER BACKDROP */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* SIDEBAR NAVIGATION (Sticky Desktop + Responsive Mobile Drawer) */}
      <aside
        className={`gr-portal-sidebar fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-[#101010] border-r border-[#303030] flex flex-col justify-between shrink-0 transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="min-h-0 flex flex-col flex-1">
          {/* Logo & Brand */}
          <div className="flex h-16 items-center justify-between px-5 border-b border-[#303030] shrink-0">
            <a
              href="/member"
              onClick={(e) => {
                e.preventDefault();
                navigate('/member');
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center gap-2.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[#DC2626]"
            >
              <img
                src={businessProfile.logoUrl}
                alt={`${businessProfile.gymName} Logo`}
                className="h-10 w-10 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              />
              <div className="leading-tight min-w-0">
                <span className="block font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] truncate">
                  {businessProfile.gymName}
                </span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3] truncate">
                  {memberPortalConfig.portalTitle || 'Member Portal'}
                </span>
              </div>
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#A3A3A3] hover:text-white hover:bg-[#222222] cursor-pointer"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Main Member Navigation Items */}
          <nav aria-label="Member Navigation" className="flex-1 overflow-y-auto p-3.5 space-y-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.route);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--gr-portal-accent,#DC2626)] text-[#FFFFFF] shadow-sm shadow-black/30'
                      : 'text-[#A3A3A3] hover:bg-[#222222] hover:text-[#FFFFFF]'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            {(role === 'staff' || role === 'admin') && (
              <div className="my-3 pt-3 border-t border-[#303030] space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    navigate('/staff');
                    setMobileMenuOpen(false);
                  }}
                  className="flex w-full min-h-[42px] items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#A3A3A3] hover:bg-[#222222] hover:text-white transition-colors cursor-pointer"
                >
                  <Shield className="h-4 w-4 text-[#EF4444] shrink-0" />
                  <span className="truncate">Staff Portal</span>
                </button>
                {role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      navigate('/admin');
                      setMobileMenuOpen(false);
                    }}
                    className="flex w-full min-h-[42px] items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#EF4444] hover:bg-[#222222] hover:text-white transition-colors cursor-pointer"
                  >
                    <Shield className="h-4 w-4 shrink-0" />
                    <span className="truncate">Admin Portal</span>
                  </button>
                )}
              </div>
            )}
          </nav>
        </div>

        {/* Sidebar Footer / Account Shortcut */}
        <div className="p-3.5 border-t border-[#303030] bg-[#0A0A0A]/45 space-y-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setAccountSubTab('profile');
              navigate('/member/profile');
              setMobileMenuOpen(false);
            }}
            className={`flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
              activeTab === 'account'
                ? 'border-[#DC2626]/60 bg-[#222222]'
                : 'border-[#303030] bg-[#181818] hover:bg-[#222222]'
            }`}
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-[#DC2626] text-xs font-bold text-[#FFFFFF] shrink-0">
              {initials || 'GR'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#FFFFFF] truncate">{activeProfile.displayName}</p>
              <p className="text-[10px] text-[#A3A3A3] truncate">Profile &amp; Security</p>
            </div>
          </button>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleSignOut()}
            className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#303030] bg-[#181818] py-2 text-xs font-semibold uppercase tracking-wider text-[#EF4444] hover:bg-[#222222] hover:border-[#DC2626]/60 transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="gr-portal-canvas flex-1 flex flex-col min-w-0">
        {/* UNIFIED BRANDED HERO BANNER HEADER */}
        <header className="relative z-30 border-b border-white/[0.08] bg-[#0A0A0A]">
          {/* Clipped background photograph & lighting scrims (keeps dropdowns unclipped!) */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <img
              src={
                resolveWebsiteAssetUrl(activeContent.sections.hero.backgroundImageUrl) ||
                resolveWebsiteAssetUrl('/src/assets/images/hero_gym_floor_1795614767619.jpg')
              }
              alt=""
              className="h-full w-full object-cover object-center opacity-45 sm:opacity-55 scale-[1.01]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0A]/95 via-[#0A0A0A]/80 to-[#0A0A0A]/60" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/35 to-[#0A0A0A]/75" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--gr-color-primary-soft,rgba(220,38,38,0.28)),transparent_58%)]" />
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[var(--gr-portal-accent,#DC2626)] via-[var(--gr-portal-accent-hover,#EF4444)] to-transparent" />
          </div>

          {/* Integrated Top Navigation Row */}
          <div className="relative z-20 border-b border-white/[0.08]">
            <div className="gr-portal-container gr-portal-header-bar flex h-14 sm:h-16 items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#101010]/80 backdrop-blur-sm text-[#FFFFFF] hover:bg-[#222222] shrink-0 cursor-pointer"
                aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <img
                src={businessProfile.logoUrl}
                alt={`${businessProfile.gymName} Logo`}
                className="lg:hidden h-8 w-8 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--gr-portal-accent-hover,#EF4444)] truncate">
                  {businessProfile.gymName}
                </p>
                <p className="hidden sm:block text-[11px] font-medium text-[#D4D4D4] truncate">
                  {memberPortalConfig.portalTitle || 'Member Portal'} &middot; {pageTitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="hidden md:flex items-center gap-2 rounded-lg border border-white/10 bg-[#101010]/70 backdrop-blur-sm px-3 py-1.5 text-xs text-[#D4D4D4] whitespace-nowrap">
                <Calendar className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
                <span className="tabular-nums">{currentDateString}</span>
              </div>

              <div className="relative" ref={notificationsRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen((prev) => !prev);
                    setAccountMenuOpen(false);
                  }}
                  aria-label="Notifications"
                  aria-expanded={notificationsOpen}
                  className="relative flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-white/15 bg-[#101010]/80 backdrop-blur-sm text-[#D4D4D4] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[400px] sm:max-w-[calc(100vw-2rem)] rounded-xl border border-[#303030] bg-[#181818] shadow-2xl z-50 overflow-hidden sm:absolute">
                    <div className="px-4 py-3 border-b border-[#303030] flex flex-wrap items-center justify-between gap-2 bg-[#101010]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold uppercase tracking-wider text-white truncate">
                          Notifications
                        </span>
                        {unreadCount > 0 && (
                          <span className="rounded bg-[#DC2626]/20 border border-[#DC2626]/40 px-1.5 py-0.5 text-[10px] font-bold text-[#FCA5A5] tabular-nums shrink-0">
                            {unreadCount} new
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setNotifState(
                                markAllNotificationIdsRead(
                                  notifScopeKey,
                                  visibleNotifications.map((n) => n.id)
                                )
                              )
                            }
                            className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#EF4444] hover:text-white cursor-pointer"
                          >
                            <CheckCheck className="h-3 w-3" />
                            <span>Mark all read</span>
                          </button>
                        )}
                        {readVisibleIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setNotifState(clearReadNotificationIds(notifScopeKey, readVisibleIds))
                            }
                            className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] hover:text-white cursor-pointer"
                          >
                            Clear read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotificationsOpen(false)}
                          aria-label="Close notifications"
                          className="text-[#A3A3A3] hover:text-white cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-96 overflow-y-auto divide-y divide-[#303030]/60">
                      {visibleNotifications.length === 0 ? (
                        <p className="p-6 text-xs text-[#A3A3A3] text-center">
                          You&apos;re all caught up. No active member notifications right now.
                        </p>
                      ) : (
                        visibleNotifications.map((note) => {
                          const isUnread = !notifState.readIds.includes(note.id);
                          return (
                            <div
                              key={note.id}
                              className={`relative flex items-start gap-2.5 px-4 py-3 transition-colors ${
                                isUnread
                                  ? 'bg-[#221414] hover:bg-[#2A1717]'
                                  : 'bg-[#181818] hover:bg-[#222222]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifState(markNotificationIdRead(notifScopeKey, note.id));
                                  setNotificationsOpen(false);
                                  navigate(note.targetRoute as VisitorRoute);
                                  if (note.category === 'announcement') {
                                    window.setTimeout(() => {
                                      document
                                        .getElementById('member-announcements')
                                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                    }, 80);
                                  }
                                }}
                                className="flex-1 text-left cursor-pointer min-w-0"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {isUnread && (
                                      <span className="h-2 w-2 rounded-full bg-[#DC2626] shrink-0" />
                                    )}
                                    <span
                                      className={`text-xs truncate ${
                                        isUnread
                                          ? 'font-bold text-white'
                                          : 'font-semibold text-[#D4D4D4]'
                                      }`}
                                    >
                                      {note.title}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-[#A3A3A3] uppercase shrink-0 tabular-nums">
                                    {note.timestampLabel}
                                  </span>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span className="rounded border border-[#303030] bg-[#101010] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                                    {note.category}
                                  </span>
                                  {note.priority !== 'normal' && (
                                    <span
                                      className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                        note.priority === 'urgent'
                                          ? 'border-[#DC2626]/50 bg-[#2A0E0E] text-[#FCA5A5]'
                                          : 'border-amber-700/60 bg-amber-950/60 text-[#FCD34D]'
                                      }`}
                                    >
                                      {note.priority}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#A3A3A3] mt-1 line-clamp-2 leading-relaxed">
                                  {note.detail}
                                </p>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setNotifState(dismissNotificationId(notifScopeKey, note.id));
                                }}
                                aria-label="Dismiss notification"
                                title="Dismiss"
                                className="mt-0.5 rounded p-1 text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer shrink-0"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Icon & Account Menu */}
              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen((prev) => !prev);
                    setNotificationsOpen(false);
                  }}
                  aria-label="Account menu"
                  aria-expanded={accountMenuOpen}
                  className="flex h-10 sm:h-9 items-center gap-2 rounded-lg border border-white/15 bg-[#101010]/80 backdrop-blur-sm px-2 sm:px-2.5 text-xs font-semibold text-white hover:bg-[#222222] transition-colors cursor-pointer"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#DC2626] text-[10px] font-bold text-white shrink-0">
                    {initials || 'GR'}
                  </span>
                  <span className="hidden sm:inline max-w-[110px] truncate">{activeProfile.displayName}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" />
                </button>

                {accountMenuOpen && (
                  <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-60 rounded-xl border border-[#303030] bg-[#181818] shadow-2xl z-50 overflow-hidden py-1 sm:absolute">
                    <div className="px-4 py-2.5 border-b border-[#303030] bg-[#101010]">
                      <p className="text-xs font-bold text-white truncate">{activeProfile.displayName}</p>
                      <p className="text-[11px] text-[#A3A3A3] truncate">
                        {activeProfile.email || activeProfile.phone || 'Member Account'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setAccountSubTab('profile');
                        navigate('/member/profile');
                      }}
                      className="flex w-full min-h-[42px] items-center gap-2.5 px-4 py-2.5 text-left text-xs text-[#D4D4D4] hover:bg-[#222222] hover:text-white cursor-pointer"
                    >
                      <User className="h-3.5 w-3.5 text-[#EF4444]" />
                      <span>Profile &amp; Health Info</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setAccountSubTab('security');
                        navigate('/member/security');
                      }}
                      className="flex w-full min-h-[42px] items-center gap-2.5 px-4 py-2.5 text-left text-xs text-[#D4D4D4] hover:bg-[#222222] hover:text-white cursor-pointer"
                    >
                      <Shield className="h-3.5 w-3.5 text-[#EF4444]" />
                      <span>Login Security &amp; Sessions</span>
                    </button>
                    {(isDemoOverride || role === 'admin' || role === 'staff') && (
                      <div className="border-t border-[#303030] bg-[#101010] px-3 py-2.5 space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]">
                          Testing View Switcher
                        </p>
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              { label: 'Owner', userRole: 'admin', staffSub: 'owner' },
                              { label: 'Manager', userRole: 'staff', staffSub: 'manager' },
                              { label: 'Reception', userRole: 'staff', staffSub: 'receptionist' },
                              { label: 'Trainer', userRole: 'staff', staffSub: 'trainer' },
                            ] as const
                          ).map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => {
                                setAccountMenuOpen(false);
                                setDemoRole(item.userRole, item.staffSub);
                                navigate('/staff' as VisitorRoute);
                              }}
                              className="min-h-[34px] rounded-md border border-[#303030] bg-[#181818] px-2 py-1 text-[10px] font-semibold uppercase text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer transition-colors"
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        navigate('/');
                      }}
                      className="flex w-full min-h-[42px] items-center gap-2.5 px-4 py-2.5 text-left text-xs text-[#A3A3A3] hover:bg-[#222222] hover:text-white cursor-pointer border-t border-[#303030]"
                    >
                      <Compass className="h-3.5 w-3.5" />
                      <span>Public Website</span>
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void handleSignOut();
                      }}
                      className="flex w-full min-h-[42px] items-center gap-2.5 px-4 py-2.5 text-left text-xs font-semibold text-[#EF4444] hover:bg-[#222222] cursor-pointer disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          </div>

          {/* Editorial Brand Row inside Banner */}
          <div className="relative z-10 gr-portal-container gr-portal-header-bar py-5 sm:py-7 lg:py-8 flex items-end justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4D4D4]">
                <span className="inline-flex items-center gap-1.5 text-[#FFFFFF]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      membershipIsActive ? 'bg-emerald-400' : 'bg-[#EF4444]'
                    }`}
                  />
                  <span>{membershipStatusLabel}</span>
                </span>
                <span className="text-[#737373]">&middot;</span>
                <span className="text-[#D4D4D4] truncate">{effectivePlanName}</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold uppercase tracking-tight text-[#FFFFFF] leading-[1.08] break-words">
                {activeTab === 'home' ? memberPortalConfig.portalTitle || 'Member Portal' : pageTitle}
              </h1>
              <p className="text-xs sm:text-sm text-[#D4D4D4]/90 max-w-2xl leading-relaxed">
                {activeTab === 'home'
                  ? memberPortalConfig.welcomeSubtitle ||
                    'Train with focus. Manage your pass, attendance, workouts, and club updates in one place.'
                  : activeTab === 'membership_payments'
                  ? 'Manage your active plan, renewals, receipts, and payment verification.'
                  : activeTab === 'attendance'
                  ? 'Check in at the gym floor, view your visit history, and track consistency.'
                  : activeTab === 'workouts'
                  ? 'Follow coach-assigned workouts, browse exercises, and reserve group classes.'
                  : activeTab === 'support'
                  ? 'Submit support requests, track replies, and contact the front desk.'
                  : 'Update your member profile, health information, and login security.'}
              </p>
            </div>

            <div className="hidden sm:flex items-center gap-3 shrink-0 pb-0.5">
              <img
                src={businessProfile.logoUrl}
                alt={`${businessProfile.gymName} Emblem`}
                className="h-12 w-12 lg:h-14 lg:w-14 object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
              />
            </div>
          </div>
        </header>

        {/* Temporary Testing Role Switcher Bar */}
        {(role === 'admin' || role === 'staff' || (isDemoOverride && showDemoPortalSwitcher)) && (
          <div className="border-b border-[#303030] bg-[#101010] py-2 text-xs">
            <div className="gr-portal-container gr-portal-header-bar flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#A3A3A3]">
                <strong className="text-[#EF4444] uppercase tracking-wider">Testing Mode</strong> · Member Portal View
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { label: 'Owner', userRole: 'admin', staffSub: 'owner' },
                    { label: 'Manager', userRole: 'staff', staffSub: 'manager' },
                    { label: 'Reception', userRole: 'staff', staffSub: 'receptionist' },
                    { label: 'Trainer', userRole: 'staff', staffSub: 'trainer' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setDemoRole(item.userRole, item.staffSub);
                      navigate('/staff' as VisitorRoute);
                    }}
                    className="min-h-[30px] rounded-md border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#D4D4D4] hover:border-[#DC2626] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}
                <span className="min-h-[30px] inline-flex items-center rounded-md bg-[#DC2626] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white whitespace-nowrap">
                  Member
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Dashboard Content Container */}
        <main className="flex-1 min-w-0 gr-portal-main">
          {syncConnectionNotice && (
            <div
              role="status"
              className="rounded-xl border border-amber-700/60 bg-amber-950/35 px-4 py-3 text-xs text-[#FCD34D] flex flex-wrap items-center justify-between gap-3"
            >
              <span className="min-w-0">{syncConnectionNotice}</span>
              <button
                type="button"
                onClick={() => void refreshClassState()}
                className="shrink-0 min-h-[36px] rounded-lg border border-amber-600/60 bg-[#222222] px-3 py-1 text-[11px] font-semibold uppercase text-white hover:border-amber-400 cursor-pointer"
              >
                Sync Now
              </button>
            </div>
          )}

          {activeTab !== 'account' && statusMessage && (
            <div className="rounded-xl border border-emerald-700/60 bg-emerald-950/35 px-4 py-3 text-xs text-[#6EE7B7] flex items-center justify-between gap-3">
              <span className="min-w-0 break-words">{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage('')}
                className="text-[#6EE7B7] hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeTab !== 'account' && errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626]/50 bg-[#221212] px-4 py-3 text-xs text-[#FCA5A5] flex flex-wrap items-center justify-between gap-3"
            >
              <span className="min-w-0 break-words">{errorMessage}</span>
              <div className="flex items-center gap-2 shrink-0">
                {failedClassAction && (
                  <button
                    type="button"
                    disabled={Boolean(classActionBusyId)}
                    onClick={handleRetryFailedClassAction}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 py-1.5 text-[11px] font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Retry ({failedClassAction.label})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setFailedClassAction(null);
                  }}
                  className="text-[#FCA5A5] hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Urgent Unread Alert Banner */}
          {urgentUnreadNotification && (
            <div className="rounded-xl border border-[#DC2626]/50 bg-[#221212] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 text-xs min-w-0">
                <AlertTriangle className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-bold text-white uppercase tracking-wide break-words">
                    {urgentUnreadNotification.title}
                  </p>
                  <p className="text-[#FCA5A5] mt-0.5 break-words">{urgentUnreadNotification.detail}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setNotifState(markNotificationIdRead(notifScopeKey, urgentUnreadNotification.id));
                    navigate(urgentUnreadNotification.targetRoute as VisitorRoute);
                  }}
                  className="min-h-[38px] rounded-lg bg-[#DC2626] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                >
                  Review
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNotifState(dismissNotificationId(notifScopeKey, urgentUnreadNotification.id))
                  }
                  className="min-h-[38px] rounded-lg border border-[#DC2626]/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#FCA5A5] hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Email Confirmation Warning if any */}
          {!isVerifiedUser && !isDemoOverride && user && (
            <div className="rounded-xl border border-[#DC2626]/45 bg-[#221212] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-[#FCA5A5] min-w-0">
                <p className="font-semibold text-[#FFFFFF]">Email Confirmation Required</p>
                <p className="mt-0.5 break-words">
                  Please confirm your email address (<span className="text-white">{user.email}</span>) to unlock class bookings and full member privileges.
                </p>
                {verificationNotice && (
                  <p className="mt-1.5 text-[11px] text-[#FDE68A]">{verificationNotice}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={async () => {
                    setVerificationNotice(null);
                    const verified = await refreshVerificationStatus();
                    if (!verified) {
                      setVerificationNotice('Not verified yet. Open the link in your inbox (check spam) and click again.');
                    }
                  }}
                  className="min-h-[40px] rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#FFFFFF] cursor-pointer disabled:opacity-50"
                >
                  {authBusy ? 'Checking...' : "I've Verified"}
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={async () => {
                    setVerificationNotice(null);
                    const ok = await resendEmailVerification();
                    if (ok) setVerificationSent(true);
                  }}
                  className="min-h-[40px] rounded-lg border border-[#DC2626] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
                >
                  {verificationSent ? 'Confirmation Link Sent' : 'Resend Confirmation'}
                </button>
              </div>
            </div>
          )}

          {/* TAB: HOME */}
          {activeTab === 'home' && (
            <div className="space-y-6">
              {/* SECTION 1: PERSONALIZED WELCOME & QUICK ACTIONS */}
              <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#303030]">
                <div className="min-w-0 space-y-1.5 pl-3.5 border-l-2 border-[var(--gr-portal-accent,#DC2626)]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--gr-portal-accent-hover,#EF4444)]">
                    {activeCheckIn
                      ? 'Currently on the gym floor'
                      : memberPortalConfig.welcomeEyebrow || 'Personal Training Overview'}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#FFFFFF] leading-tight break-words">
                    Welcome back, {activeProfile.displayName}
                  </h2>
                  {memberPortalConfig.welcomeHeadline && (
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gr-portal-accent-hover,#EF4444)]">
                      {memberPortalConfig.welcomeHeadline}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm text-[#A3A3A3] max-w-2xl leading-relaxed">
                    {activeCheckIn
                      ? `You checked in via ${formatAttendanceMethodLabel(activeCheckIn.checkInMethod)} at ${new Date(
                          activeCheckIn.checkInAtIso || activeCheckIn.createdAtIso
                        ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Have a strong session.`
                      : membershipAccessAllowed
                      ? memberPortalConfig.welcomeSubtitle ||
                        'Your pass is active and ready. Record attendance, follow your workout split, or reserve a group class.'
                      : accessBlockedReason}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {activeCheckIn ? (
                    <button
                      type="button"
                      disabled={Boolean(attendanceActionBusy)}
                      onClick={() => void handlePerformMemberDeparture('member_dashboard')}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#EF4444] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>
                        {attendanceActionBusy === 'depart' ? 'Recording...' : 'Depart Gym'}
                      </span>
                    </button>
                  ) : membershipAccessAllowed && !recent12hGuard ? (
                    <button
                      type="button"
                      disabled={Boolean(attendanceActionBusy)}
                      onClick={() => void handlePerformMemberCheckIn('online')}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-emerald-500 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {attendanceActionBusy === 'checkin' ? 'Checking In...' : 'Quick Check-In'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/member/attendance')}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#EF4444] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CalendarCheck className="h-4 w-4" />
                      <span>Open Attendance</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate('/member/membership')}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#303030] bg-[#181818] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] hover:border-[#DC2626] hover:bg-[#222222] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BadgeCheck className="h-4 w-4 text-[#EF4444]" />
                    <span>Membership</span>
                  </button>
                </div>
              </section>
              {/* SECTION 2: DIGITAL MEMBER PASS & VALIDITY */}
              <div className="relative overflow-hidden rounded-2xl border border-[#303030] bg-gradient-to-br from-[#1C1C1C] via-[#141414] to-[#0D0D0D] p-5 sm:p-6 space-y-5 shadow-xl">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#DC2626]/15 blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#DC2626] via-[#EF4444]/60 to-transparent"
                />
                <img
                  src={businessProfile.logoUrl}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none hidden md:block absolute right-6 top-1/2 -translate-y-1/2 h-32 w-32 object-contain opacity-[0.06]"
                />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#222222] border border-[#303030] text-[#EF4444]">
                      <BadgeCheck className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A3A3A3]">
                        Digital Member Pass
                      </p>
                      <h3 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#FFFFFF] mt-0.5 truncate">
                        {effectivePlanName}
                      </h3>
                    </div>
                  </div>

                  <span
                    className={`self-start sm:self-auto inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider shrink-0 ${getMembershipStatusBadgeClass(
                      effectiveMembershipStatus
                    )}`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        membershipIsActive ? 'bg-emerald-400' : 'bg-[#EF4444]'
                      }`}
                    />
                    <span>{membershipStatusLabel}</span>
                  </span>
                </div>

                {!membershipIsActive && (
                  <div className="relative z-10 rounded-xl border border-[#DC2626]/40 bg-[#221212]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertTriangle className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                      <p className="text-[#FCA5A5] leading-relaxed break-words">{accessBlockedReason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          effectiveMembershipStatus === 'suspended' ? '/member/support' : '/member/membership'
                        )
                      }
                      className="shrink-0 min-h-[40px] rounded-lg bg-[#DC2626] px-4 py-2 font-display text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer whitespace-nowrap"
                    >
                      {effectiveMembershipStatus === 'suspended' ? 'Contact Reception' : 'Renew Now'}
                    </button>
                  </div>
                )}

                {effectiveMembershipStatus === 'expiring_soon' && (
                  <div className="relative z-10 rounded-xl border border-amber-700/60 bg-amber-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Clock className="h-4 w-4 text-[#FBBF24] shrink-0 mt-0.5" />
                      <p className="text-[#FDE68A] leading-relaxed break-words">
                        Your pass expires on <strong className="text-white">{effectiveExpiryDateIso}</strong>
                        {daysRemaining !== null ? ` (${daysRemaining} day${daysRemaining === 1 ? '' : 's'} left)` : ''}.
                        Renew early to stack your next term without losing remaining days.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/member/membership')}
                      className="shrink-0 min-h-[40px] rounded-lg bg-[#F59E0B] px-4 py-2 font-display text-[11px] font-bold uppercase tracking-wider text-black hover:bg-[#FBBF24] cursor-pointer whitespace-nowrap"
                    >
                      Renew Early
                    </button>
                  </div>
                )}

                <div className="relative z-10 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 pt-1">
                  <div className="min-w-0 border-l border-[#303030] pl-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">Member ID</p>
                    <p className="mt-1 font-display text-base font-bold text-[#FFFFFF] truncate tabular-nums tracking-wide font-mono">
                      {profile?.memberId || `GR-${effectiveUserId.slice(0, 8).toUpperCase()}`}
                    </p>
                  </div>
                  <div className="min-w-0 border-l border-[#303030] pl-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3] truncate">
                      Valid Until ({effectiveTimezone})
                    </p>
                    <p className="mt-1 font-display text-base font-bold text-[#FFFFFF] tabular-nums truncate">
                      {effectiveExpiryDateIso || 'Pending'}
                    </p>
                  </div>
                  <div className="min-w-0 border-l border-[#303030] pl-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">Days Remaining</p>
                    <p className="mt-1 font-display text-base font-bold text-[#FFFFFF] tabular-nums">
                      {daysRemaining === null
                        ? '—'
                        : daysRemaining >= 0
                        ? `${daysRemaining} Days`
                        : `Expired ${Math.abs(daysRemaining)}d ago`}
                    </p>
                  </div>
                  <div className="min-w-0 border-l border-[#303030] pl-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">Facility Gate</p>
                    <p
                      className={`mt-1 font-display text-base font-bold truncate ${
                        membershipIsActive ? 'text-emerald-400' : 'text-[#EF4444]'
                      }`}
                    >
                      {membershipIsActive ? 'Check-In Eligible' : membershipStatusLabel}
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION 3: ATHLETIC ACTIVITY METRICS STRIP */}
              <div className="rounded-xl border border-[#303030] bg-[#181818] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#303030] overflow-hidden">
                <div className="p-5 sm:p-6 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">
                      Total Gym Visits
                    </p>
                    <History className="h-4 w-4 text-[#EF4444] shrink-0" />
                  </div>
                  <div>
                    <p className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] tabular-nums leading-none">
                      {totalVisits}
                    </p>
                    <p className="mt-1.5 text-xs text-[#A3A3A3]">Verified check-in days recorded</p>
                  </div>
                </div>

                <div className="relative p-5 sm:p-6 flex flex-col justify-between gap-3 bg-[#1E1A1A]/60">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#DC2626]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF4444]">
                      Attendance Streak
                    </p>
                    <Flame className="h-4 w-4 text-[#EF4444] shrink-0" />
                  </div>
                  <div>
                    <p className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] tabular-nums leading-none">
                      {currentStreak}{' '}
                      <span className="text-lg font-semibold text-[#A3A3A3] uppercase">Days</span>
                    </p>
                    <p className="mt-1.5 text-xs text-[#A3A3A3]">Consecutive active days</p>
                  </div>
                </div>

                <div className="p-5 sm:p-6 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">
                      This Month&apos;s Visits
                    </p>
                    <TrendingUp className="h-4 w-4 text-[#EF4444] shrink-0" />
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] tabular-nums leading-none">
                      {monthVisits}{' '}
                      <span className="text-lg font-semibold text-[#A3A3A3] uppercase">Sessions</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/member/attendance')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#EF4444] hover:text-white cursor-pointer transition-colors"
                    >
                      <span>Open Attendance Calendar</span>
                      <span aria-hidden="true">&rarr;</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* SECTION 4: ASYMMETRIC TRAINING & FACILITY LOG */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7">
                <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-3.5">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF4444]">
                        Today&apos;s Training
                      </p>
                      <h3 className="font-display text-lg font-bold uppercase text-[#FFFFFF] mt-0.5 truncate">
                        Assigned Workout Plan
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/member/workouts')}
                      className="text-xs font-semibold uppercase tracking-wider text-[#EF4444] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Open Workouts &rarr;
                    </button>
                  </div>

                  {workoutPlans.length === 0 ? (
                    <div className="py-6 text-center space-y-3">
                      <p className="text-xs text-[#A3A3A3] max-w-md mx-auto leading-relaxed">
                        No coach workout plan assigned yet. Log your own split or browse exercises under Workouts.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate('/member/workouts')}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer transition-colors"
                      >
                        <Dumbbell className="h-3.5 w-3.5" />
                        <span>Go to Workouts</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {workoutPlans.slice(0, 2).map((wp) => (
                        <div
                          key={wp.planId}
                          className="rounded-lg border border-[#303030] border-l-2 border-l-[#DC2626] bg-[#101010] p-4 space-y-1.5 hover:bg-[#141414] transition-colors"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-display text-sm font-bold uppercase text-white break-words">
                              {wp.title}
                            </h4>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#EF4444] shrink-0">
                              {wp.focus}
                            </span>
                          </div>
                          <p className="text-xs text-[#A3A3A3] line-clamp-2 leading-relaxed">{wp.exercisesSummary}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-3.5">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF4444]">
                        Facility Log &amp; Classes
                      </p>
                      <h3 className="font-display text-lg font-bold uppercase text-[#FFFFFF] mt-0.5 truncate">
                        Recent Check-Ins
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/member/classes')}
                      className="text-xs font-semibold uppercase tracking-wider text-[#EF4444] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Book Class &rarr;
                    </button>
                  </div>

                  {combinedAttendanceLog.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#A3A3A3] leading-relaxed">
                      No attendance logged yet. Use Quick Check-In above or scan Reception Desk QR at the gym.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#303030]/70">
                      {combinedAttendanceLog.slice(0, 4).map((entry) => (
                        <div key={entry.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold text-white uppercase tracking-wider truncate">
                                {entry.methodLabel}
                              </p>
                              {entry.notes && <p className="text-[#A3A3A3] mt-0.5 truncate">{entry.notes}</p>}
                            </div>
                          </div>
                          <span className="text-[#A3A3A3] tabular-nums shrink-0 text-[11px]">{entry.timestampLabel}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION 5: GYM UPDATES AND ANNOUNCEMENTS */}
              <div
                id="member-announcements"
                className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Megaphone className="h-5 w-5 text-[#EF4444] shrink-0" />
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold uppercase text-[#FFFFFF] truncate">
                        Gym Updates &amp; Announcements
                      </h3>
                      <p className="text-xs text-[#A3A3A3]">
                        Live club broadcasts, class timetable notices, and facility updates
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A3A3A3] tabular-nums shrink-0">
                    {memberAnnouncements.length} Active
                  </span>
                </div>

                {memberAnnouncements.length === 0 ? (
                  <p className="text-xs text-[#A3A3A3]">No new club announcements posted at the moment.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {memberAnnouncements.slice(0, 6).map((ann) => (
                      <div
                        key={ann.announcementId}
                        className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-2 flex flex-col justify-between"
                      >
                        <div className="space-y-2 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                                ann.priority === 'urgent'
                                  ? 'border-[#DC2626]/50 bg-[#2A0E0E] text-[#FCA5A5]'
                                  : ann.priority === 'important'
                                  ? 'border-amber-700/60 bg-amber-950/60 text-[#FCD34D]'
                                  : 'border-[#303030] bg-[#181818] text-[#EF4444]'
                              }`}
                            >
                              {ann.priority === 'normal' ? 'Club Update' : ann.priority}
                            </span>
                            <span className="text-[10px] text-[#A3A3A3] tabular-nums shrink-0">
                              {ann.publishDateIso}
                            </span>
                          </div>
                          <h4 className="font-display text-sm font-bold uppercase text-white break-words">{ann.title}</h4>
                          <p className="text-xs text-[#A3A3A3] leading-relaxed whitespace-pre-line break-words">
                            {ann.message}
                          </p>
                        </div>
                        <p className="pt-2 text-[10px] text-[#737373] uppercase tracking-wider truncate">
                          Posted by {ann.authorName}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: MEMBERSHIP & PAYMENTS */}
          {activeTab === 'membership_payments' && (() => {
            const pendingVerificationInr = orders
              .filter((o) => isOpenOrderStatus(o.status))
              .reduce((sum, o) => sum + (Number(o.amountInr) || 0), 0);
            const verifiedTotalInr = orders
              .filter((o) => o.status === 'verified')
              .reduce((sum, o) => sum + (Number(o.amountInr) || 0), 0);
            const renewalPlans =
              managedPlans.filter((p) => p.active !== false).length > 0
                ? managedPlans
                    .filter((p) => p.active !== false)
                    .map((p) => ({
                      id: p.planId,
                      tierName: p.tierName,
                      durationLabel: p.durationLabel,
                      priceDisplay: p.priceDisplay,
                      amountInr: p.amountInr,
                      peopleCovered: p.category === 'group' ? 2 : 1,
                      billingNote: p.description,
                    }))
                : MEMBERSHIP_PLANS.map((p) => ({
                    id: p.id,
                    tierName: p.tierName,
                    durationLabel: p.durationLabel,
                    priceDisplay: p.priceDisplay,
                    amountInr: p.amountInr,
                    peopleCovered: p.peopleCovered,
                    billingNote: p.billingNote,
                  }));

            return (
              <div className="space-y-6">
                {/* Sub-navigation bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-4">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'overview' as const, label: 'Overview & Renewals', route: '/member/membership' },
                      { id: 'payments' as const, label: `Payments (${orders.length})`, route: '/member/payments' },
                      { id: 'claim' as const, label: `Claim Offline Pass (${membershipClaims.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setBillingSubTab(tab.id);
                          if (tab.route && currentPath !== tab.route) {
                            navigate(tab.route);
                          }
                        }}
                        className={`min-h-[40px] rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                          billingSubTab === tab.id
                            ? 'bg-[#DC2626] text-white'
                            : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:bg-[#222222] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider shrink-0 ${getMembershipStatusBadgeClass(
                      effectiveMembershipStatus
                    )}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        membershipIsActive ? 'bg-emerald-400' : 'bg-[#EF4444]'
                      }`}
                    />
                    <span>{membershipStatusLabel}</span>
                  </span>
                </div>

                {/* Architectural Billing Summary Strip */}
                <div className="rounded-xl border border-[#303030] bg-[#181818] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#303030] overflow-hidden">
                  <div className="p-4 sm:p-5 min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">
                      Active / Latest Plan
                    </p>
                    <p className="mt-1.5 font-display text-lg sm:text-xl font-bold uppercase text-white truncate">
                      {effectivePlanName}
                    </p>
                    <p className="text-xs text-[#A3A3A3] mt-1 tabular-nums">
                      {effectiveExpiryDateIso ? `Valid until ${effectiveExpiryDateIso}` : 'No expiry scheduled'}
                    </p>
                  </div>

                  <div className="relative p-4 sm:p-5 min-w-0 bg-[#1E1A1A]/50">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#DC2626]"
                    />
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">
                      Balance / Verification Status
                    </p>
                    <p
                      className={`mt-1.5 font-display text-lg sm:text-xl font-bold tabular-nums ${
                        pendingVerificationInr > 0
                          ? 'text-[#FCD34D]'
                          : membershipAccessAllowed
                          ? 'text-emerald-400'
                          : 'text-[#EF4444]'
                      }`}
                    >
                      {pendingVerificationInr > 0
                        ? `₹${pendingVerificationInr.toLocaleString('en-IN')} Pending`
                        : membershipAccessAllowed
                        ? '₹0 Due (Settled)'
                        : 'Renewal Required'}
                    </p>
                    <p className="text-xs text-[#A3A3A3] mt-1">
                      {pendingVerificationInr > 0
                        ? 'Front desk verification in progress'
                        : 'Synced with verified club receipts'}
                    </p>
                  </div>

                  <div className="p-4 sm:p-5 min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">
                      Confirmed Payments
                    </p>
                    <p className="mt-1.5 font-display text-lg sm:text-xl font-bold text-white tabular-nums">
                      ₹{verifiedTotalInr.toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-[#A3A3A3] mt-1 tabular-nums">
                      {orders.filter((o) => o.status === 'verified').length} verified receipt(s)
                    </p>
                  </div>
                </div>

                {billingSubTab === 'overview' && (
                  <div className="space-y-6">
                    {/* Current Membership Card */}
                    <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#303030] pb-4">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                            Membership Account
                          </p>
                          <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide text-[#FFFFFF] mt-1">
                            My Membership Details
                          </h2>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setRulesModalOpen(true)}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#303030] bg-[#101010] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#DC2626] hover:bg-[#222222] transition-colors cursor-pointer"
                          >
                            <span>Gym Rules &amp; Guidelines</span>
                          </button>
                          {!waiverAgreement && (
                            <button
                              type="button"
                              onClick={() => navigate('/onboarding/waiver')}
                              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#DC2626] bg-[#221212] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#DC2626] transition-colors cursor-pointer"
                            >
                              <span>Accept Digital Waiver</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {membership || lifecycleState?.memberRecord ? (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-sm">
                            <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 min-w-0">
                              <p className="text-[10px] uppercase tracking-wider text-[#A3A3A3]">Plan</p>
                              <p className="mt-1 font-display font-bold text-white truncate">{effectivePlanName}</p>
                            </div>
                            <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 min-w-0">
                              <p className="text-[10px] uppercase tracking-wider text-[#A3A3A3]">
                                Billing Rate
                              </p>
                              <p className="mt-1 font-display font-bold text-white tabular-nums truncate">
                                {membership?.priceDisplay || lifecycleState?.memberRecord?.priceDisplay || '—'}
                              </p>
                            </div>
                            <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 min-w-0">
                              <p className="text-[10px] uppercase tracking-wider text-[#A3A3A3]">Start Date</p>
                              <p className="mt-1 font-display font-bold text-white tabular-nums truncate">
                                {effectiveStartDateIso || 'Not scheduled'}
                              </p>
                            </div>
                            <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 min-w-0">
                              <p className="text-[10px] uppercase tracking-wider text-[#A3A3A3] truncate">
                                Expiry ({effectiveTimezone})
                              </p>
                              <p className="mt-1 font-display font-bold text-white tabular-nums truncate">
                                {effectiveExpiryDateIso || 'Pending'}
                              </p>
                            </div>
                          </div>

                          {!membershipIsActive && (
                            <div className="rounded-xl border border-[#DC2626]/45 bg-[#221212] p-4 space-y-1.5 text-xs text-[#FCA5A5]">
                              <p className="font-bold uppercase tracking-wider text-white">
                                {effectiveMembershipStatus === 'suspended'
                                  ? 'Account Access Suspended'
                                  : effectiveMembershipStatus === 'cancelled'
                                  ? 'Membership Cancelled'
                                  : 'Membership Renewal Needed'}
                              </p>
                              <p className="leading-relaxed break-words">{accessBlockedReason}</p>
                              {effectiveExpiredAtIso && (
                                <p className="text-[11px] text-[#D4B8BA] tabular-nums">
                                  Recorded expiry: {new Date(effectiveExpiredAtIso).toLocaleString()}
                                </p>
                              )}
                            </div>
                          )}

                          {effectiveMembershipStatus === 'expiring_soon' && (
                            <div className="rounded-xl border border-amber-700/60 bg-amber-950/35 p-4 text-xs text-[#FDE68A]">
                              <p className="font-bold uppercase tracking-wider text-[#FBBF24]">
                                Expiring Soon Reminder
                              </p>
                              <p className="mt-1 leading-relaxed">
                                Selecting a plan below adds the new duration directly onto {effectiveExpiryDateIso}.
                              </p>
                            </div>
                          )}

                          {isPlanRestrictedByLadiesBatch(effectivePlanId, policies) && (
                            <div className="rounded-xl border border-[#DC2626]/60 bg-[#221212] p-4 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                                  {policies.ladiesRestriction.title}
                                </span>
                                <span className="rounded bg-[#DC2626] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white tabular-nums">
                                  {policies.ladiesRestriction.windowLabel}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-[#E5E5E5]">
                                {policies.ladiesRestriction.summary}
                              </p>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-[#A3A3A3] leading-relaxed">
                          No active gym membership is linked yet. Select a plan below to subscribe or submit an offline pass claim if you paid at reception.
                        </p>
                      )}

                      <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-1.5 text-xs text-[#D4D4D4]">
                        <p className="font-semibold uppercase tracking-wider text-[10px] text-[#EF4444]">
                          Facility Hours &amp; Access Policy
                        </p>
                        <p className="leading-relaxed">{policies.membershipRequirement}</p>
                        <p className="text-[#A3A3A3]">
                          {businessProfile.address} &middot; Mon–Sat {policies.operatingHours.monday} &middot; Sun{' '}
                          {policies.operatingHours.sunday}
                        </p>
                      </div>
                    </div>

                    {/* In-Portal Plan Renewal / Upgrade Selector */}
                    {effectiveMembershipStatus !== 'suspended' && (
                      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
                        <div className="border-b border-[#303030] pb-4">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                            In-Portal Renewal &amp; Upgrades
                          </p>
                          <h3 className="font-display text-xl font-bold uppercase text-white mt-1">
                            {membershipIsActive ? 'Extend or Upgrade Your Plan' : 'Choose a Plan to Activate'}
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {renewalPlans.map((plan) => {
                            const isCurrent = plan.id === effectivePlanId;
                            return (
                              <div
                                key={plan.id}
                                className={`rounded-xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                                  isCurrent
                                    ? 'border-[#DC2626] bg-[#221414]'
                                    : 'border-[#303030] bg-[#101010] hover:border-[#4A4A4A]'
                                }`}
                              >
                                <div className="space-y-2 min-w-0">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                                      {plan.durationLabel}
                                    </span>
                                    {isCurrent && (
                                      <span className="rounded bg-[#DC2626] px-2 py-0.5 text-[9px] font-bold uppercase text-white shrink-0">
                                        Current Plan
                                      </span>
                                    )}
                                  </div>
                                  <h4 className="font-display text-base font-bold uppercase text-white break-words">
                                    {plan.tierName}
                                  </h4>
                                  <p className="font-display text-2xl font-bold text-white tabular-nums">
                                    {plan.priceDisplay}
                                  </p>
                                  {plan.billingNote && (
                                    <p className="text-xs text-[#A3A3A3] leading-relaxed">
                                      {plan.billingNote}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleSelectRenewPlan(plan)}
                                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] transition-colors cursor-pointer"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>{isCurrent ? 'Renew This Plan' : 'Select & Checkout'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Membership Lifecycle Audit History */}
                    {(lifecycleState?.history?.length || 0) > 0 && (
                      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-3">
                        <p className="font-semibold uppercase tracking-[0.16em] text-[10px] text-[#EF4444]">
                          Membership Lifecycle History
                        </p>
                        <div className="divide-y divide-[#303030]/70 text-xs">
                          {(lifecycleState?.history || []).slice(0, 8).map((item) => (
                            <div
                              key={item.historyId}
                              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-white uppercase text-[11px] break-words">
                                  {item.event.replace(/_/g, ' ')} &middot; {item.planName}
                                </p>
                                {item.reason && (
                                  <p className="text-[11px] text-[#A3A3A3] mt-0.5 break-words">{item.reason}</p>
                                )}
                              </div>
                              <div className="text-left sm:text-right text-[11px] text-[#A3A3A3] tabular-nums shrink-0">
                                {item.nextExpiryIso && <p>Valid until {item.nextExpiryIso}</p>}
                                <p>{new Date(item.timestampIso).toLocaleString()}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {billingSubTab === 'payments' && (
                  <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
                    <div className="border-b border-[#303030] pb-4">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                        Billing, Dues &amp; Receipts
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide text-[#FFFFFF] mt-1">
                        Payment History &amp; Receipts
                      </h2>
                    </div>

                    {orders.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#303030] bg-[#101010] p-8 text-center space-y-3">
                        <Receipt className="mx-auto h-6 w-6 text-[#EF4444]" />
                        <p className="font-display text-lg font-semibold uppercase text-white">
                          No Payment Records Found
                        </p>
                        <p className="mx-auto max-w-md text-xs text-[#A3A3A3] leading-relaxed">
                          Membership payments completed through online checkout or verified at the front desk will appear here with downloadable receipts.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#303030]/70">
                        {orders.map((ord) => (
                          <div
                            key={ord.orderId}
                            className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
                          >
                            <div className="space-y-1 min-w-0">
                              <p className="font-display text-base font-bold uppercase text-white break-words">
                                {ord.planName}
                              </p>
                              <p className="text-xs text-[#A3A3A3] tabular-nums break-words">
                                {ord.priceDisplay} &middot; Method: {ord.paymentMethod.replace('_', ' ')}
                                {ord.receiptNumber ? ` · Receipt: ${ord.receiptNumber}` : ''}
                                {ord.paymentId ? ` · Pay ID: ${ord.paymentId}` : ''}
                                {ord.transactionRef ? ` · Txn Ref: ${ord.transactionRef}` : ''}
                                {ord.referenceNumber ? ` · UTR/Ref: ${ord.referenceNumber}` : ''}
                              </p>
                              {(ord.paymentDateIso || ord.createdAtIso) && (
                                <p className="text-[11px] text-[#A3A3A3]/80 tabular-nums">
                                  Recorded: {new Date(ord.paymentDateIso || ord.createdAtIso).toLocaleString()}
                                </p>
                              )}
                              {(ord.rejectedReason || ord.failureReason) && (
                                <p className="text-[11px] text-[#FCA5A5] break-words">
                                  Note: {ord.rejectedReason || ord.failureReason}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {ord.status === 'verified' && (
                                <button
                                  type="button"
                                  onClick={() => downloadOrderReceipt(ord, { businessProfile })}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#101010] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white hover:border-[#DC2626] hover:bg-[#222222] transition-colors cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5 text-[#EF4444]" />
                                  <span>Receipt</span>
                                </button>
                              )}
                              <span
                                className={`inline-flex items-center rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                                  ord.status === 'verified'
                                    ? 'border-emerald-700/60 bg-emerald-950/40 text-[#6EE7B7]'
                                    : isOpenOrderStatus(ord.status)
                                    ? 'border-amber-700/60 bg-amber-950/40 text-[#FCD34D]'
                                    : 'border-[#DC2626]/45 bg-[#221212] text-[#FCA5A5]'
                                }`}
                              >
                                {formatOrderStatusLabel(ord.status)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {billingSubTab === 'claim' && (
                  <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
                    <div className="border-b border-[#303030] pb-4">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                        Offline Registration &amp; Receipt Linking
                      </p>
                      <h3 className="font-display text-xl font-bold uppercase text-white mt-0.5">
                        Claim Desk Receipt / Membership ID
                      </h3>
                      <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                        If you paid at the reception desk, submit your Member ID or Desk Receipt number to link your offline pass to your online account.
                      </p>
                    </div>

                    {claimMessage && (
                      <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/35 p-4 text-xs text-emerald-300">
                        {claimMessage}
                      </div>
                    )}
                    {claimError && (
                      <div className="rounded-lg border border-[#DC2626]/45 bg-[#221212] p-4 text-xs text-[#FCA5A5]">
                        {claimError}
                      </div>
                    )}

                    <form onSubmit={handleClaimSubmit} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="min-w-0">
                          <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-2">
                            Member ID / Desk Receipt No.
                          </label>
                          <input
                            type="text"
                            required
                            value={claimMemberId}
                            onChange={(e) => setClaimMemberId(e.target.value)}
                            placeholder="e.g. GR-9821 or Receipt #1042"
                            className="h-12 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-2">
                            Full Name on Receipt
                          </label>
                          <input
                            type="text"
                            required
                            value={claimName}
                            onChange={(e) => setClaimName(e.target.value)}
                            placeholder="Your full name"
                            className="h-12 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-2">
                            Contact Phone
                          </label>
                          <input
                            type="tel"
                            required
                            value={claimPhone || phone}
                            onChange={(e) => setClaimPhone(e.target.value)}
                            placeholder="+91 98765 43210"
                            className="h-12 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={claimSubmitting}
                        className="w-full sm:w-auto min-h-[44px] rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {claimSubmitting ? 'Submitting Claim...' : 'Submit Membership Claim'}
                      </button>
                    </form>

                    {membershipClaims.length > 0 && (
                      <div className="border-t border-[#303030] pt-4 space-y-3">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3]">
                          Submitted Claim History
                        </p>
                        <div className="divide-y divide-[#303030]/70 text-xs">
                          {membershipClaims.map((claim) => (
                            <div
                              key={claim.claimId}
                              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-white break-words">ID / Receipt: {claim.memberId}</p>
                                <p className="text-[#A3A3A3] text-[11px] tabular-nums">
                                  Submitted {new Date(claim.submittedAtIso).toLocaleDateString()}
                                </p>
                                {claim.reviewNotes && (
                                  <p className="text-[#FBBF24] text-[11px] mt-1 break-words">
                                    Staff Note: {claim.reviewNotes}
                                  </p>
                                )}
                              </div>
                              <div className="shrink-0">
                                <span
                                  className={`inline-flex rounded px-2.5 py-1 text-[10px] font-bold uppercase ${
                                    claim.status === 'approved'
                                      ? 'bg-emerald-950/60 border border-emerald-700/50 text-emerald-300'
                                      : claim.status === 'rejected'
                                      ? 'bg-[#221212] border border-[#DC2626]/45 text-[#FCA5A5]'
                                      : claim.status === 'needs_info'
                                      ? 'bg-amber-950/50 border border-amber-700/50 text-[#FDE68A]'
                                      : 'bg-[#222222] border border-[#303030] text-[#D4D4D4]'
                                  }`}
                                >
                                  {claim.status === 'needs_info' ? 'Needs Info' : claim.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* TAB: ATTENDANCE */}
          {activeTab === 'attendance' && (
            !membershipAccessAllowed && !activeCheckIn ? (
              <div className="mx-auto max-w-2xl rounded-2xl border border-[#303030] bg-[#141417] p-6 sm:p-8 space-y-5 shadow-xl">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-400 shrink-0">
                      <Clock className="h-6 w-6" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF4444]">
                        Attendance Access Restricted
                      </p>
                      <h2 className="font-display text-xl font-bold uppercase text-white mt-0.5">
                        {effectiveMembershipStatus === 'pending_verification'
                          ? 'Membership Approval Pending'
                          : effectiveMembershipStatus === 'suspended'
                          ? 'Attendance Access Paused'
                          : 'Active Membership Required'}
                      </h2>
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider shrink-0 ${getMembershipStatusBadgeClass(
                      effectiveMembershipStatus
                    )}`}
                  >
                    {membershipStatusLabel}
                  </span>
                </div>

                <div className="rounded-xl border border-[#262626] bg-[#0B0B0D] p-4 space-y-2 text-sm">
                  <p className="text-[#E5E5E5] leading-relaxed">{accessBlockedReason}</p>
                  <p className="text-xs text-[#A3A3A3]">
                    Attendance check-in becomes available automatically once your membership/account is approved and active.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {effectiveMembershipStatus === 'suspended' ? (
                    <button
                      type="button"
                      onClick={() => navigate('/member/support')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                    >
                      <span>Contact Front Desk</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/membership')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                    >
                      <span>
                        {effectiveMembershipStatus === 'pending_verification'
                          ? 'View Membership Status'
                          : 'View Membership Plans'}
                      </span>
                    </button>
                  )}

                  {effectiveMembershipStatus !== 'suspended' && (
                    <button
                      type="button"
                      onClick={() => navigate('/signin?tab=claim')}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#333333] bg-[#1A1A1E] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#E5E5E5] hover:bg-[#242429] cursor-pointer"
                    >
                      Claim Existing Pass
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate('/member')}
                    className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#333333] bg-transparent px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#B8B8B8] hover:text-white cursor-pointer"
                  >
                    Back to Dashboard
                  </button>
                </div>
              </div>
            ) : (
            <div className="space-y-6">
              {/* Dynamic Facility Location & Operating Hours Bar */}
              <div className="rounded-xl border border-[#303030] bg-[#181818] px-4 sm:px-5 py-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-start sm:items-center gap-2 text-[#D4D4D4] min-w-0">
                    <MapPin className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5 sm:mt-0" />
                    <span className="break-words">
                      <strong className="text-white">{businessProfile.gymName}</strong> &middot;{' '}
                      {businessProfile.address}
                    </span>
                  </div>
                  <span className="text-[#A3A3A3] tabular-nums">
                    Mon–Sat {policies.operatingHours.monday} &middot; Sun {policies.operatingHours.sunday}
                  </span>
                </div>
                {((policies.holidayClosures && policies.holidayClosures.length > 0) ||
                  (policies.specialHours && policies.specialHours.length > 0)) && (
                  <div className="flex flex-wrap gap-2 border-t border-[#303030] pt-2 text-[11px]">
                    {policies.holidayClosures?.slice(0, 2).map((h) => (
                      <span
                        key={h.id}
                        className="rounded border border-[#DC2626]/45 bg-[#221212] px-2.5 py-0.5 text-[#FCA5A5]"
                      >
                        Holiday Closure: {h.title} ({h.dateIso})
                      </span>
                    ))}
                    {policies.specialHours?.slice(0, 2).map((s) => (
                      <span
                        key={s.id}
                        className="rounded border border-[#303030] bg-[#101010] px-2.5 py-0.5 text-[#FCD34D]"
                      >
                        {s.label} ({s.dateOrRange}): {s.hours}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Reception QR Scan Banner when arriving via Reception Desk QR */}
              {isReceptionQrEntry && showQrFeature && (
                <div className="rounded-xl border border-[#DC2626]/70 bg-[#221212] p-4 sm:p-6 space-y-4 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DC2626]/30 pb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DC2626] text-white shrink-0">
                        <QrCode className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF4444]">
                          Reception Desk QR Check-In
                        </p>
                        <h2 className="font-display text-lg sm:text-xl font-bold uppercase text-white mt-0.5 break-words">
                          {activeCheckIn
                            ? 'Confirm Your Gym Departure'
                            : 'Complete Reception Desk Check-In'}
                        </h2>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {profile?.memberId && (
                        <span className="rounded-lg border border-[#4A2020] bg-[#1A1010] px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider text-[#FCA5A5]">
                          ID: {profile.memberId}
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider shrink-0 ${getMembershipStatusBadgeClass(
                          effectiveMembershipStatus
                        )}`}
                      >
                        {membershipStatusLabel}
                      </span>
                    </div>
                  </div>

                  {!membershipAccessAllowed ? (
                    <div className="rounded-lg border border-[#DC2626]/45 bg-[#181818] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <p className="text-[#FCA5A5] leading-relaxed break-words">{accessBlockedReason}</p>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            effectiveMembershipStatus === 'suspended' ? '/member/support' : '/member/membership'
                          )
                        }
                        className="shrink-0 min-h-[40px] rounded-lg bg-[#DC2626] px-4 py-2 font-display text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                      >
                        {effectiveMembershipStatus === 'suspended' ? 'Contact Front Desk' : 'Renew Membership'}
                      </button>
                    </div>
                  ) : activeCheckIn ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="text-xs text-[#E5E5E5] space-y-1 min-w-0">
                        <p className="font-semibold text-white">
                          You are currently checked in since{' '}
                          <span className="text-emerald-400 font-mono tabular-nums">
                            {new Date(activeCheckIn.checkInAtIso || activeCheckIn.createdAtIso).toLocaleTimeString(
                              [],
                              { hour: '2-digit', minute: '2-digit' }
                            )}
                          </span>{' '}
                          ({formatAttendanceMethodLabel(activeCheckIn.checkInMethod)}).
                        </p>
                        <p className="text-[#A3A3A3] leading-relaxed">
                          Scanning the Reception Desk QR while checked in lets you record your departure and complete today&apos;s session duration.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(attendanceActionBusy)}
                        onClick={() => setPendingDepartConfirm({ method: 'reception_qr' })}
                        className="shrink-0 w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>
                          {attendanceActionBusy === 'depart'
                            ? 'Recording Departure...'
                            : 'Check Out / Depart'}
                        </span>
                      </button>
                    </div>
                  ) : recent12hGuard ? (
                    <div className="rounded-lg border border-amber-700/60 bg-amber-950/35 p-4 text-xs text-[#FDE68A]">
                      You already completed a check-in within the last 12 hours. To prevent duplicate check-ins, another check-in can be recorded after{' '}
                      <strong className="text-white">{recent12hGuard.nextAllowedLabel}</strong>.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      <p className="text-xs text-[#D4D4D4] leading-relaxed">
                        Welcome, <strong className="text-white">{activeProfile.displayName}</strong>! Opening this page never records attendance automatically.
                        {qrPresenceRequired
                          ? ' Enter the live 6-digit verification code displayed at reception, then tap Check In.'
                          : ' Tap Check In below to record your verified arrival timestamp.'}
                      </p>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        {qrPresenceRequired && (
                          <div className="flex-1 max-w-[240px]">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] mb-1">
                              6-Digit Gym Verification Code
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={presenceCodeInput}
                              onChange={(e) =>
                                setPresenceCodeInput(e.target.value.replace(/\D+/g, '').slice(0, 6))
                              }
                              placeholder="000000"
                              className="w-full min-h-[44px] rounded-lg border border-[#3A3A3A] bg-[#0B0B0B] px-4 font-mono text-lg font-bold tracking-[0.28em] text-white placeholder:text-zinc-600 focus:border-[#E50914] focus:outline-none text-center tabular-nums"
                            />
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={
                            Boolean(attendanceActionBusy) ||
                            (qrPresenceRequired && presenceCodeInput.replace(/\D+/g, '').length !== 6)
                          }
                          onClick={() => void handlePerformMemberCheckIn('reception_qr')}
                          className="shrink-0 w-full sm:w-auto sm:mt-5 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>
                            {attendanceActionBusy === 'checkin'
                              ? 'Checking In...'
                              : 'Confirm Check In'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <ConfirmActionModal
                open={Boolean(pendingDepartConfirm)}
                title="Confirm Gym Check-Out"
                description={
                  pendingDepartConfirm?.immediateWarning ||
                  'Mark your active gym session as completed? This will record your departure time and update live gym occupancy immediately.'
                }
                confirmLabel="Confirm Check-Out"
                variant="warning"
                busy={attendanceActionBusy === 'depart'}
                details={
                  activeCheckIn
                    ? [
                        { label: 'Member', value: activeProfile.displayName },
                        {
                          label: 'Checked In At',
                          value: new Date(
                            activeCheckIn.checkInAtIso || activeCheckIn.createdAtIso
                          ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        },
                        {
                          label: 'Elapsed Time',
                          value: formatVisitDurationMinutes(
                            undefined,
                            activeCheckIn.checkInAtIso || activeCheckIn.createdAtIso
                          ),
                        },
                      ]
                    : undefined
                }
                onCancel={() => setPendingDepartConfirm(null)}
                onConfirm={() => {
                  if (!pendingDepartConfirm) return;
                  void handlePerformMemberDeparture(
                    pendingDepartConfirm.method,
                    Boolean(pendingDepartConfirm.immediateWarning)
                  );
                }}
              />

              {/* Live Attendance Control & Online Check-In Desk */}
              <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#303030] pb-4">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                      Live Presence, Online Check-In &amp; Departure
                    </p>
                    <h2 className="font-display text-xl font-bold uppercase text-white mt-0.5">
                      Gym Check-In &amp; Session Control
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                        activeCheckIn
                          ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-300'
                          : 'border-[#303030] bg-[#101010] text-[#A3A3A3]'
                      }`}
                    >
                      {activeCheckIn ? 'Checked In · Inside Gym' : 'Not Currently Inside'}
                    </span>
                    <span
                      className={`rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${getMembershipStatusBadgeClass(
                        effectiveMembershipStatus
                      )}`}
                    >
                      {membershipStatusLabel}
                    </span>
                  </div>
                </div>

                {!membershipAccessAllowed ? (
                  <div className="rounded-xl border border-[#DC2626]/45 bg-[#221212] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3 text-xs min-w-0">
                      <Lock className="h-5 w-5 text-[#EF4444] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-bold uppercase tracking-wider text-white">
                          Check-In Disabled ({membershipStatusLabel})
                        </p>
                        <p className="text-[#FCA5A5] mt-1 leading-relaxed break-words">{accessBlockedReason}</p>
                        {effectiveExpiryDateIso && (
                          <p className="text-[11px] text-[#D4D4D4] mt-1 tabular-nums">
                            Recorded Expiry Date: {effectiveExpiryDateIso} ({effectiveTimezone})
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          effectiveMembershipStatus === 'suspended' ? '/member/support' : '/member/membership'
                        )
                      }
                      className="shrink-0 w-full sm:w-auto min-h-[42px] rounded-lg bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                    >
                      {effectiveMembershipStatus === 'suspended' ? 'Contact Front Desk' : 'Renew Membership'}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7">
                    {/* Left: Live Check-In / Depart Card */}
                    <div
                      className={`${
                        memberPortalConfig.showCrowdOccupancyWidget ? 'lg:col-span-6' : 'lg:col-span-12'
                      } rounded-xl border border-[#303030] bg-[#101010] p-4 sm:p-5 space-y-4 min-w-0`}
                    >
                      {activeCheckIn ? (
                        <>
                          <div className="flex flex-wrap items-start justify-between gap-2.5">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                Active Gym Visit
                              </span>
                              <h3 className="font-display text-lg font-bold uppercase text-white mt-0.5">
                                You Are Checked In
                              </h3>
                            </div>
                            <span className="rounded bg-emerald-950/40 border border-emerald-700/60 px-2.5 py-1 text-[10px] font-bold uppercase text-emerald-300 shrink-0">
                              {formatAttendanceMethodLabel(activeCheckIn.checkInMethod)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3 text-xs">
                            <div className="rounded-lg border border-[#303030] bg-[#181818] p-3">
                              <p className="text-[10px] uppercase text-[#A3A3A3]">Checked In At</p>
                              <p className="font-mono text-sm font-bold text-white mt-0.5 tabular-nums">
                                {new Date(
                                  activeCheckIn.checkInAtIso || activeCheckIn.createdAtIso
                                ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                            <div className="rounded-lg border border-[#303030] bg-[#181818] p-3">
                              <p className="text-[10px] uppercase text-[#A3A3A3]">Elapsed Duration</p>
                              <p className="font-mono text-sm font-bold text-emerald-400 mt-0.5 tabular-nums">
                                {formatVisitDurationMinutes(
                                  undefined,
                                  activeCheckIn.checkInAtIso || activeCheckIn.createdAtIso
                                )}
                              </p>
                            </div>
                          </div>

                          {activeCheckIn.locationStatus && (
                            <p className="text-[11px] text-[#A3A3A3] flex items-center gap-1.5 break-words">
                              <MapPin className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
                              <span>{activeCheckIn.locationStatus}</span>
                            </p>
                          )}

                          {isAttendanceSessionIncomplete(activeCheckIn, incompleteThresholdHours) && (
                            <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                              <span>
                                This session has been open for over {incompleteThresholdHours} hours. If you forgot to check out earlier, please confirm check-out now or ask reception to adjust the departure time.
                              </span>
                            </div>
                          )}

                          <p className="text-[11px] text-[#A3A3A3] leading-relaxed">
                            Your visit stays active in live gym occupancy until you press{' '}
                            <strong className="text-white">Depart Gym</strong> or scan the entrance QR on exit.
                          </p>

                          <button
                            type="button"
                            disabled={Boolean(attendanceActionBusy)}
                            onClick={() =>
                              setPendingDepartConfirm({
                                method: isReceptionQrEntry ? 'reception_qr' : 'member_dashboard',
                              })
                            }
                            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-5 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <LogOut className="h-4 w-4" />
                            <span>
                              {attendanceActionBusy === 'depart'
                                ? 'Recording Departure...'
                                : 'Depart Gym'}
                            </span>
                          </button>
                        </>
                      ) : (
                        <>
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                              Online Attendance Check-In
                            </span>
                            <h3 className="font-display text-lg font-bold uppercase text-white mt-0.5">
                              Ready to Check In
                            </h3>
                            <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                              Check in online directly from your dashboard or scan the permanent QR code on the gym reception desk.
                            </p>
                          </div>

                          {/* Permission-based Geolocation Option */}
                          <div className="rounded-lg border border-[#303030] bg-[#181818] p-3.5 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-white flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
                                <span>Location Tag (Permission-Based)</span>
                              </span>
                              <button
                                type="button"
                                disabled={locationDetecting}
                                onClick={() => void requestBrowserLocation(true)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#303030] bg-[#222222] px-2.5 py-1 text-[10px] font-bold uppercase text-white hover:border-[#DC2626] cursor-pointer disabled:opacity-50"
                              >
                                <Compass className="h-3 w-3 text-[#EF4444]" />
                                <span>
                                  {locationDetecting
                                    ? 'Locating...'
                                    : checkInLocationEnabled
                                    ? 'Refresh GPS'
                                    : 'Share Location'}
                                </span>
                              </button>
                            </div>
                            <p className="text-[11px] text-[#A3A3A3] leading-relaxed break-words">
                              {locationFeedback
                                ? locationFeedback
                                : checkInLocationEnabled && checkInCoordsText
                                ? `Active coordinates: ${checkInCoordsText}`
                                : 'Your browser asks permission on check-in. Check-in still proceeds if location is denied or unavailable.'}
                            </p>
                          </div>

                          {recent12hGuard ? (
                            <div className="rounded-lg border border-amber-700/60 bg-amber-950/35 p-3.5 text-xs text-[#FDE68A]">
                              12-hour duplicate check-in protection is active. Your previous visit started within the last 12 hours — next check-in opens at{' '}
                              <strong className="text-white">{recent12hGuard.nextAllowedLabel}</strong>.
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-2.5">
                              <button
                                type="button"
                                disabled={Boolean(attendanceActionBusy)}
                                onClick={() => void handlePerformMemberCheckIn('online')}
                                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-5 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                <span>
                                  {attendanceActionBusy === 'checkin'
                                    ? 'Checking In...'
                                    : 'Check In Online'}
                                </span>
                              </button>
                            </div>
                          )}

                          {effectiveExpiryDateIso && (
                            <p className="text-[11px] text-[#A3A3A3] tabular-nums">
                              Membership Valid Through:{' '}
                              <strong className="text-white">{effectiveExpiryDateIso}</strong> ({effectiveTimezone})
                            </p>
                          )}
                        </>
                      )}
                    </div>

                    {/* Right: Optional Expected Arrival / Departure Time Planner */}
                    {memberPortalConfig.showCrowdOccupancyWidget && (
                    <form
                      onSubmit={handleSaveExpectedVisit}
                      className="lg:col-span-6 rounded-xl border border-[#303030] bg-[#101010] p-4 sm:p-5 space-y-4 min-w-0"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                            Optional Crowd Forecast
                          </span>
                          <h3 className="font-display text-lg font-bold uppercase text-white mt-0.5">
                            Expected Arrival &amp; Departure
                          </h3>
                        </div>
                        {todayExpectedPlan && (
                          <span className="rounded border border-emerald-700/60 bg-emerald-950/40 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                            Saved Today
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-[#A3A3A3] leading-relaxed">
                        Optionally let staff know when you expect to train today ({todayIsoInGymTz}). Expected times are used for gym capacity planning only — they never count as actual attendance or trigger auto-departure.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="min-w-0">
                          <label
                            htmlFor="expectedArrivalInput"
                            className="block text-[10px] font-bold uppercase tracking-wider text-[#D4D4D4] mb-1.5"
                          >
                            Expected Arrival
                          </label>
                          <input
                            id="expectedArrivalInput"
                            type="time"
                            value={expectedArrivalInput}
                            onChange={(e) => setExpectedArrivalInput(e.target.value)}
                            className="w-full min-w-0 h-11 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs text-white font-mono focus:outline-none focus:border-[#DC2626]"
                          />
                        </div>
                        <div className="min-w-0">
                          <label
                            htmlFor="expectedDepartureInput"
                            className="block text-[10px] font-bold uppercase tracking-wider text-[#D4D4D4] mb-1.5"
                          >
                            Expected Departure (Optional)
                          </label>
                          <input
                            id="expectedDepartureInput"
                            type="time"
                            value={expectedDepartureInput}
                            onChange={(e) => setExpectedDepartureInput(e.target.value)}
                            className="w-full min-w-0 h-11 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs text-white font-mono focus:outline-none focus:border-[#DC2626]"
                          />
                        </div>
                      </div>

                      <div className="text-xs min-w-0">
                        <label
                          htmlFor="expectedPlanNotes"
                          className="block text-[10px] font-bold uppercase tracking-wider text-[#D4D4D4] mb-1.5"
                        >
                          Workout Window Note (Optional)
                        </label>
                        <input
                          id="expectedPlanNotes"
                          type="text"
                          value={expectedPlanNotes}
                          onChange={(e) => setExpectedPlanNotes(e.target.value)}
                          placeholder="e.g. Evening push workout"
                          className="w-full min-w-0 h-11 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={expectedPlanSaving}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>
                            {expectedPlanSaving ? 'Saving...' : 'Save Expected Times'}
                          </span>
                        </button>
                        {todayExpectedPlan && (
                          <button
                            type="button"
                            disabled={expectedPlanSaving}
                            onClick={() => void handleCancelExpectedVisit()}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] px-3.5 py-2 text-[11px] font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Clear Estimate</span>
                          </button>
                        )}
                      </div>
                    </form>
                    )}
                  </div>
                )}
              </div>

              <MemberAttendanceCalendar
                userId={effectiveUserId}
                attendanceRecords={attendanceRecords}
                activeCheckIn={activeCheckIn}
                expectedPlan={todayExpectedPlan}
                canCheckIn={membershipAccessAllowed}
                blockedReason={accessBlockedReason}
                onRequestCheckIn={() => void handlePerformMemberCheckIn('online')}
                onRequestDepart={() => void handlePerformMemberDeparture('member_dashboard')}
                onRequestRenew={() =>
                  navigate(effectiveMembershipStatus === 'suspended' ? '/member/support' : '/member/membership')
                }
                onPlanUpdated={() => setCalendarRefreshTick((t) => t + 1)}
              />

              {/* Complete Attendance History */}
              <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
                <div className="border-b border-[#303030] pb-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                    Verified Check-Ins &amp; Departure Timestamps
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#FFFFFF] mt-1">
                    Complete Attendance History ({combinedAttendanceLog.length})
                  </h2>
                </div>

                {combinedAttendanceLog.length === 0 ? (
                  <p className="text-xs text-[#A3A3A3] py-4">
                    No attendance recorded yet. Use Check In Online above or scan the Reception Desk QR at the gym.
                  </p>
                ) : (
                  <div className="divide-y divide-[#303030]/70">
                    {combinedAttendanceLog.map((entry) => (
                      <div
                        key={entry.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-white uppercase tracking-wider">
                              {entry.methodLabel}
                            </span>
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                entry.status === 'checked_in'
                                  ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-300'
                                  : 'border-[#303030] bg-[#101010] text-[#A3A3A3]'
                              }`}
                            >
                              {entry.status === 'checked_in' ? 'Checked In' : 'Departed'}
                            </span>
                            {entry.locationStatus && (
                              <span className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#101010] px-2 py-0.5 text-[10px] text-[#A3A3A3] max-w-full">
                                <MapPin className="h-3 w-3 text-[#EF4444] shrink-0" />
                                <span className="truncate">{entry.locationStatus}</span>
                              </span>
                            )}
                          </div>
                          {entry.expectedSummary && (
                            <p className="text-[11px] text-[#A3A3A3] break-words">
                              Expected Window: {entry.expectedSummary}
                            </p>
                          )}
                          {entry.notes && <p className="text-[#A3A3A3] break-words">{entry.notes}</p>}
                          {entry.correctionReason && (
                            <p className="text-[11px] text-[#FCD34D] break-words">
                              Staff Note: {entry.correctionReason}
                            </p>
                          )}
                        </div>
                        <div className="text-left sm:text-right font-mono text-[#D4D4D4] tabular-nums space-y-0.5 shrink-0">
                          <p>
                            {entry.dateLabel} &middot; In {entry.checkInTimeLabel}
                          </p>
                          <p className="text-[11px] text-[#A3A3A3]">
                            Out: {entry.departureTimeLabel} &middot; Duration: {entry.durationLabel}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            )
          )}

          {/* TAB: WORKOUTS (Plans, Exercise Library & Group Classes) */}
          {activeTab === 'workouts' && (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2 border-b border-[#303030] pb-4">
                {[
                  { id: 'plans' as const, label: 'Workouts', route: '/member/workouts' },
                  ...(memberPortalConfig.showWorkoutLibrary
                    ? [{ id: 'library' as const, label: `Exercise Library (${gymContentItems.length})` }]
                    : []),
                  ...(memberPortalConfig.showClassBooking
                    ? [{ id: 'classes' as const, label: 'Classes', route: '/member/classes' }]
                    : []),
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setWorkoutsSubTab(tab.id);
                      if (tab.route && currentPath !== tab.route) {
                        navigate(tab.route);
                      }
                    }}
                    className={`min-h-[40px] rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                      workoutsSubTab === tab.id
                        ? 'bg-[var(--gr-portal-accent,#DC2626)] text-white'
                        : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:bg-[#222222] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {(workoutsSubTab === 'plans' ||
                (workoutsSubTab === 'library' && !memberPortalConfig.showWorkoutLibrary) ||
                (workoutsSubTab === 'classes' && !memberPortalConfig.showClassBooking)) &&
                (membershipAccessAllowed ? (
                  <MemberWorkoutsHub
                    currentMemberUid={user?.uid}
                    currentMemberName={profile?.displayName || user?.displayName || 'Gym Athlete'}
                    assignedTrainerId={membership?.assignedTrainerId}
                  />
                ) : (
                  <div className="rounded-xl border border-[#DC2626]/45 bg-[#221212] p-5 sm:p-7 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DC2626]/40 bg-[#181818] text-[#EF4444]">
                          <Lock className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF4444]">
                            Training Programs Locked ({membershipStatusLabel})
                          </p>
                          <h2 className="font-display text-xl sm:text-2xl font-bold uppercase text-white">
                            Active Membership Required
                          </h2>
                        </div>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider shrink-0 ${getMembershipStatusBadgeClass(
                          effectiveMembershipStatus
                        )}`}
                      >
                        {membershipStatusLabel}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#FCA5A5] leading-relaxed max-w-2xl">
                      {accessBlockedReason}
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            effectiveMembershipStatus === 'suspended' ? '/member/support' : '/member/membership'
                          )
                        }
                        className="min-h-[42px] rounded-lg bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                      >
                        {effectiveMembershipStatus === 'suspended' ? 'Contact Front Desk' : 'Renew Membership'}
                      </button>
                    </div>
                  </div>
                ))}

              {workoutsSubTab === 'library' && memberPortalConfig.showWorkoutLibrary && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                          Coach Curated Form &amp; Technique
                        </p>
                        <h2 className="font-display text-xl sm:text-2xl font-bold uppercase text-white mt-0.5">
                          Exercise &amp; Guide Library
                        </h2>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(['all', 'exercise', 'video', 'guide'] as const).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setLibraryFilter(cat)}
                            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                              libraryFilter === cat
                                ? 'bg-[#DC2626] text-white'
                                : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:bg-[#222222] hover:text-white'
                            }`}
                          >
                            {cat === 'all' ? 'All Items' : cat}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                    {gymContentItems
                      .filter((item) => libraryFilter === 'all' || item.type === libraryFilter)
                      .map((item) => (
                        <article
                          key={item.contentId}
                          className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-5 space-y-3.5 flex flex-col justify-between min-w-0"
                        >
                          <div className="space-y-3 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                              <span className="inline-flex items-center gap-1.5 text-[#EF4444] min-w-0">
                                {item.type === 'video' ? (
                                  <Video className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span className="truncate">
                                  {item.category} &middot; {item.targetMuscleGroup || item.difficultyLevel || 'Club'}
                                </span>
                              </span>
                              <span className="text-[#A3A3A3] shrink-0">{item.authorName}</span>
                            </div>
                            <h3 className="font-display text-lg font-bold uppercase text-white break-words">
                              {item.title}
                            </h3>
                            {item.videoUrl ? (
                              <SmartVideoPlayer
                                src={item.videoUrl}
                                poster={item.coverImage}
                                title={item.title}
                              />
                            ) : item.imageUrl || item.coverImage ? (
                              <SmartMediaImage
                                src={item.imageUrl || item.coverImage}
                                alt={item.title}
                                className="h-44 w-full rounded-lg object-cover border border-[#303030]"
                              />
                            ) : null}
                            <p className="text-xs text-[#D4D4D4] leading-relaxed whitespace-pre-line break-words">
                              {item.description || item.writtenContent || ''}
                            </p>
                          </div>
                        </article>
                      ))}
                  </div>
                </div>
              )}

              {workoutsSubTab === 'classes' && memberPortalConfig.showClassBooking && (
                <div className="space-y-6">
              {/* Group Classes Access Eligibility Policy Banner */}
              <div
                className={`rounded-xl border p-4 sm:p-6 space-y-3 ${
                  membershipAccessAllowed
                    ? 'border-[#303030] bg-[#181818]'
                    : 'border-[#DC2626]/55 bg-[#221212]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF4444]">
                    Group Studio Access Policy
                  </p>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ${getMembershipStatusBadgeClass(effectiveMembershipStatus)}`}
                  >
                    {membershipAccessAllowed
                      ? effectiveMembershipStatus === 'expiring_soon'
                        ? 'Eligible · Expiring Soon'
                        : 'Active & Eligible'
                      : `${membershipStatusLabel} · Restricted`}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#E5E5E5] leading-relaxed">
                  {membershipAccessAllowed ? policies.membershipRequirement : accessBlockedReason}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A3A3A3]">
                  <span className="font-semibold text-white">Daily Studio Classes:</span>
                  {policies.groupClassesList.map((cls) => (
                    <span
                      key={cls}
                      className="rounded border border-[#303030] bg-[#101010] px-2.5 py-0.5 text-white"
                    >
                      {cls}
                    </span>
                  ))}
                  {isPlanRestrictedByLadiesBatch(effectivePlanId, policies) && (
                    <span className="text-[#FCA5A5]">
                      &middot; Restricted Plan Access: {policies.ladiesRestriction.windowLabel}
                    </span>
                  )}
                </div>
                {!membershipAccessAllowed && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(effectiveMembershipStatus === 'suspended' ? '/member/support' : '/membership')
                      }
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2 font-display text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                    >
                      <span>
                        {effectiveMembershipStatus === 'suspended'
                          ? 'Contact Reception'
                          : 'Renew / Activate Membership Plan'}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Promoted Seat Offer Banner(s) */}
              {userWaitlistEntries
                .filter((w) => w.status === 'promoted')
                .map((offer) => {
                  const syncedNow = countdownNowMs + serverClockOffsetMs;
                  const countdown = formatPromotionCountdown(offer.offerExpiresAtMs, syncedNow);
                  const isBusy = classActionBusyId === offer.classId;
                  return (
                    <div
                      key={offer.entryId}
                      className="rounded-xl border border-amber-500/50 bg-amber-950/35 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[#FCD34D]">
                          <Sparkles className="h-3.5 w-3.5 shrink-0" />
                          <span>Waitlist Seat Offered &middot; Action Required</span>
                        </div>
                        <h3 className="font-display text-lg font-bold uppercase text-white break-words">
                          {offer.classTitle}
                        </h3>
                        <p className="text-xs text-[#FDE68A]">
                          {offer.dayLabel} &middot; {offer.slotLabel} &middot; Expires in{' '}
                          <span className="font-mono font-bold text-white tabular-nums">{countdown}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAcceptPromotion(offer.classId, offer.promotionId)}
                          className="min-h-[42px] rounded-lg bg-emerald-500 px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-black hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
                        >
                          Accept Seat Now
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeclinePromotion(offer.classId, offer.promotionId)}
                          className="min-h-[42px] rounded-lg border border-amber-600/50 bg-[#181818] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-[#FCD34D] hover:border-amber-400 cursor-pointer disabled:opacity-50"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })}

              {/* My Active Waitlist Entries */}
              {userWaitlistEntries.some((w) => w.status === 'waitlisted') && (
                <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#303030] pb-3.5">
                    <h2 className="font-display text-lg sm:text-xl font-bold uppercase text-[#FFFFFF]">
                      My Waitlist Queue
                    </h2>
                    <span className="text-[11px] text-[#A3A3A3]">
                      FIFO Automatic Seat Promotion
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {userWaitlistEntries
                      .filter((w) => w.status === 'waitlisted')
                      .map((entry) => (
                        <div
                          key={entry.entryId}
                          className="rounded-xl border border-amber-700/40 bg-[#101010] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded border border-amber-500/40 bg-amber-950/40 px-2 py-0.5 text-[10px] font-bold uppercase text-[#FCD34D] tabular-nums shrink-0">
                                Position #{entry.waitlistPosition ?? '—'}
                              </span>
                              <p className="font-display text-sm font-bold uppercase text-white break-words">
                                {entry.classTitle}
                              </p>
                            </div>
                            <p className="text-xs text-[#A3A3A3] break-words">
                              {entry.dayLabel} &middot; {entry.slotLabel}
                              {entry.joinedAtIso ? (
                                <span className="text-[#A3A3A3]">
                                  {' '}
                                  &middot; Joined{' '}
                                  {new Date(entry.joinedAtIso).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              ) : null}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={classActionBusyId === entry.classId}
                            onClick={() => void handleLeaveWaitlist(entry.classId, entry.entryId)}
                            className="w-full sm:w-auto shrink-0 min-h-[38px] rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-1.5 text-[11px] font-semibold uppercase text-[#FCA5A5] hover:border-[#DC2626] hover:bg-[#222222] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Leave Waitlist
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* My Confirmed Studio Class Bookings */}
              <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
                <h2 className="font-display text-lg sm:text-xl font-bold uppercase text-[#FFFFFF] border-b border-[#303030] pb-3.5">
                  My Studio Class Bookings
                </h2>
                {(() => {
                  const combinedBooked = new Map<
                    string,
                    {
                      bookingId: string;
                      classId?: string;
                      classTitle: string;
                      dayLabel: string;
                      slotLabel: string;
                    }
                  >();
                  const cancelledOnServer = new Set(
                    serverUserBookings.filter((b) => b.status === 'cancelled').map((b) => b.bookingId)
                  );
                  classBookings
                    .filter((b) => b.status === 'booked' && !cancelledOnServer.has(b.bookingId))
                    .forEach((b) => {
                      combinedBooked.set(b.bookingId, {
                        bookingId: b.bookingId,
                        classId: b.classId,
                        classTitle: b.classTitle,
                        dayLabel: b.dayLabel,
                        slotLabel: b.slotLabel,
                      });
                    });
                  serverUserBookings
                    .filter((b) => b.status === 'booked')
                    .forEach((b) => {
                      combinedBooked.set(b.bookingId, {
                        bookingId: b.bookingId,
                        classId: b.classId,
                        classTitle: b.classTitle,
                        dayLabel: b.dayLabel,
                        slotLabel: b.slotLabel,
                      });
                    });

                  const rows = Array.from(combinedBooked.values());
                  if (rows.length === 0) {
                    return <p className="text-xs text-[#A3A3A3]">No active group class reservations yet.</p>;
                  }
                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {rows.map((b) => (
                        <div
                          key={b.bookingId}
                          className="rounded-xl border border-[#303030] bg-[#101010] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold uppercase text-white break-words">{b.classTitle}</p>
                            <p className="text-xs text-[#A3A3A3] mt-0.5">
                              {b.dayLabel} &middot; {b.slotLabel}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={classActionBusyId === b.bookingId}
                            onClick={() => void handleCancelBooking(b.bookingId, b.classId)}
                            className="w-full sm:w-auto shrink-0 min-h-[38px] rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-1.5 text-[11px] font-semibold uppercase text-[#EF4444] hover:border-[#DC2626] hover:bg-[#222222] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Available Studio Schedule with Live Capacity & Waitlist */}
              <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
                <h2 className="font-display text-lg sm:text-xl font-bold uppercase text-[#FFFFFF] border-b border-[#303030] pb-3.5">
                  Available Studio Schedule
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {scheduleSessions.map((s) => {
                    const live = classSummaries.find((sum) => sum.classId === s.id);
                    const maxCap = live?.maxCapacity ?? s.maxCapacity ?? 20;
                    const confirmedCount = live?.confirmedCount ?? 0;
                    const reservedCount = live?.reservedPromotionCount ?? 0;
                    const availableSeats = live?.availableSeats ?? Math.max(0, maxCap - confirmedCount);
                    const waitlistCount = live?.waitlistCount ?? 0;
                    const isCancelledClass = (live?.status ?? s.status) === 'cancelled';
                    const isFull = live ? live.isFull : availableSeats <= 0;

                    const memberBooked =
                      serverUserBookings.some(
                        (b) => b.classId === s.id && b.status === 'booked'
                      ) ||
                      classBookings.some(
                        (b) =>
                          b.status === 'booked' &&
                          (b.classId === s.id || (b.classTitle === s.className && b.dayLabel === s.day)) &&
                          !serverUserBookings.some((sb) => sb.bookingId === b.bookingId && sb.status === 'cancelled')
                      );
                    const memberWaitlist = userWaitlistEntries.find(
                      (w) => w.classId === s.id && (w.status === 'waitlisted' || w.status === 'promoted')
                    );
                    const isBusy = classActionBusyId === s.id;

                    return (
                      <div
                        key={s.id}
                        className="rounded-xl border border-[#303030] bg-[#101010] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#EF4444]">
                              {s.day} &middot; {s.category}
                            </span>
                            {isCancelledClass ? (
                              <span className="inline-flex items-center gap-1 rounded border border-[#DC2626]/45 bg-[#221212] px-2 py-0.5 text-[10px] font-bold uppercase text-[#FCA5A5] shrink-0">
                                <XCircle className="h-3 w-3" />
                                Cancelled
                              </span>
                            ) : isFull ? (
                              <span className="rounded border border-amber-700/60 bg-amber-950/40 px-2 py-0.5 text-[10px] font-bold uppercase text-[#FCD34D] tabular-nums shrink-0">
                                Full &middot; {waitlistCount} Waitlisted
                              </span>
                            ) : (
                              <span className="rounded border border-emerald-700/60 bg-emerald-950/40 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300 tabular-nums shrink-0">
                                {availableSeats} / {maxCap} Spots Left
                              </span>
                            )}
                          </div>
                          <h3 className="font-display text-base font-bold uppercase text-white break-words">{s.className}</h3>
                          <p className="text-xs text-[#A3A3A3] flex items-center gap-2">
                            <Clock className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
                            <span>{s.slotLabel}</span>
                          </p>
                          <p className="text-[11px] text-[#A3A3A3]/80 flex items-center gap-2 tabular-nums">
                            <Users className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" />
                            <span>
                              {confirmedCount}/{maxCap} booked
                              {reservedCount > 0 ? ` · ${reservedCount} promotion hold` : ''}
                              {waitlistCount > 0 ? ` · ${waitlistCount} waiting` : ''}
                            </span>
                          </p>
                        </div>

                        {isCancelledClass ? (
                          <button
                            type="button"
                            disabled
                            className="w-full sm:w-auto sm:self-start min-h-[40px] rounded-lg border border-[#DC2626]/35 bg-[#221212] px-5 py-2 font-display text-xs font-bold uppercase tracking-wider text-[#FCA5A5] opacity-75 cursor-not-allowed"
                          >
                            Class Cancelled
                          </button>
                        ) : memberBooked ? (
                          <span className="w-full sm:w-auto sm:self-start min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Seat Confirmed
                          </span>
                        ) : memberWaitlist?.status === 'promoted' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleAcceptPromotion(s.id, memberWaitlist.promotionId)
                              }
                              className="min-h-[40px] rounded-lg bg-emerald-500 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-black hover:bg-emerald-400 cursor-pointer disabled:opacity-50 tabular-nums"
                            >
                              Accept Seat (
                              {formatPromotionCountdown(
                                memberWaitlist.offerExpiresAtMs,
                                countdownNowMs + serverClockOffsetMs
                              )}
                              )
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleDeclinePromotion(s.id, memberWaitlist.promotionId)
                              }
                              className="min-h-[40px] rounded-lg border border-amber-600/50 bg-[#181818] px-3 py-2 text-xs font-semibold uppercase text-[#FCD34D] hover:border-amber-400 cursor-pointer disabled:opacity-50"
                            >
                              Decline
                            </button>
                          </div>
                        ) : memberWaitlist?.status === 'waitlisted' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="min-h-[40px] inline-flex items-center rounded-lg border border-amber-700/60 bg-amber-950/40 px-3.5 py-2 font-display text-xs font-bold uppercase tracking-wider text-[#FCD34D] tabular-nums">
                              Waitlisted (#{memberWaitlist.waitlistPosition ?? '—'})
                            </span>
                            {!isFull &&
                              availableSeats > 0 &&
                              (memberWaitlist.waitlistPosition || 1) <= availableSeats && (
                                <button
                                  type="button"
                                  disabled={isBusy || !isVerifiedUser || !membershipAccessAllowed}
                                  onClick={() => void handleAcceptPromotion(s.id, memberWaitlist.entryId)}
                                  className="min-h-[40px] rounded-lg bg-emerald-500 px-3.5 py-2 font-display text-xs font-bold uppercase tracking-wider text-black hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
                                >
                                  Claim Seat
                                </button>
                              )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleLeaveWaitlist(s.id, memberWaitlist.entryId)}
                              className="min-h-[40px] rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-2 text-xs font-semibold uppercase text-[#FCA5A5] hover:border-[#DC2626] cursor-pointer"
                            >
                              Leave
                            </button>
                          </div>
                        ) : isFull ? (
                          <button
                            type="button"
                            disabled={!isVerifiedUser || !membershipAccessAllowed || isBusy}
                            onClick={() => void handleJoinWaitlist(s)}
                            className="w-full sm:w-auto sm:self-start min-h-[42px] rounded-lg border border-amber-500/70 bg-amber-950/40 px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-[#FCD34D] hover:bg-amber-900/50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {membershipAccessAllowed
                              ? 'Join Waitlist'
                              : `${membershipStatusLabel} · Blocked`}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!isVerifiedUser || !membershipAccessAllowed || isBusy}
                            onClick={() => void handleBookClass(s)}
                            className="w-full sm:w-auto sm:self-start min-h-[42px] rounded-lg bg-[#DC2626] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {membershipAccessAllowed
                              ? 'Reserve Spot'
                              : `${membershipStatusLabel} · Blocked`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
              )}
            </div>
          )}

          {/* TAB: SUPPORT (Primary Navigation Destination) */}
          {activeTab === 'support' && (
            <div className="space-y-6 max-w-4xl">
              {memberPortalConfig.showSupportHub ? (
                <MemberSupportHub />
              ) : (
                <div className="rounded-xl border border-[#303030] bg-[#181818] p-6 space-y-2">
                  <p className="font-display text-lg font-bold uppercase text-white">
                    Front Desk Support
                  </p>
                  <p className="text-xs text-[#A3A3A3]">
                    Online support tickets are currently handled directly at club reception. Call{' '}
                    <span className="text-white font-semibold">{businessProfile.contactNumber}</span> for assistance.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB: ACCOUNT & SECURITY (Accessed from Profile Icon / Account Menu) */}
          {activeTab === 'account' && (
            <div className="space-y-6 max-w-4xl">
              <div className="flex flex-wrap gap-2 border-b border-[#303030] pb-4">
                {[
                  { id: 'profile' as const, label: 'Profile & Health', route: '/member/profile' },
                  { id: 'security' as const, label: 'Login Security', route: '/member/security' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setAccountSubTab(tab.id);
                      if (currentPath !== tab.route) navigate(tab.route);
                    }}
                    className={`min-h-[40px] rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                      accountSubTab === tab.id
                        ? 'bg-[#DC2626] text-white'
                        : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:bg-[#222222] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {accountSubTab === 'profile' && (
                <form onSubmit={handleSaveProfileAndHealth} className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
                <div className="border-b border-[#303030] pb-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                    Account Settings
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide text-white mt-1">
                    Profile &amp; Health Information
                  </h2>
                </div>

                {statusMessage && (
                  <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/35 p-4 text-xs text-emerald-300">
                    {statusMessage}
                  </div>
                )}
                {errorMessage && (
                  <div className="rounded-lg border border-[#DC2626]/45 bg-[#221212] p-4 text-xs text-[#FCA5A5]">
                    {errorMessage}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-2">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="h-12 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-2">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="h-12 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-2">
                      Emergency Contact Name
                    </label>
                    <input
                      type="text"
                      value={emergencyContactName}
                      onChange={(e) => setEmergencyContactName(e.target.value)}
                      placeholder="Contact person name"
                      className="h-12 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-2">
                      Emergency Phone
                    </label>
                    <input
                      type="tel"
                      value={emergencyContactPhone}
                      onChange={(e) => setEmergencyContactPhone(e.target.value)}
                      placeholder="Contact phone number"
                      className="h-12 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-2">
                    Primary Fitness Goal
                  </label>
                  <select
                    value={preferredGoal}
                    onChange={(e) => setPreferredGoal(e.target.value)}
                    className="h-12 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-3.5 text-sm text-white focus:border-[#DC2626] focus:outline-none"
                  >
                    {GOAL_OPTIONS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>

                <div className="border-t border-[#303030] pt-5 space-y-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                    Health &amp; Safety Disclosure
                  </p>
                  <label className="flex items-start sm:items-center gap-3 cursor-pointer text-sm text-white">
                    <input
                      type="checkbox"
                      checked={hasConditions}
                      onChange={(e) => setHasConditions(e.target.checked)}
                      className="mt-0.5 sm:mt-0 h-4 w-4 shrink-0 rounded border-[#303030] bg-[#101010] accent-[#DC2626] focus:ring-0"
                    />
                    <span className="leading-snug">I have pre-existing medical conditions, injuries or restrictions</span>
                  </label>
                  {hasConditions && (
                    <div className="space-y-4 pl-0 sm:pl-7">
                      <div className="min-w-0">
                        <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-1.5">
                          Medical Conditions Summary
                        </label>
                        <textarea
                          rows={2}
                          value={conditionsSummary}
                          onChange={(e) => setConditionsSummary(e.target.value)}
                          placeholder="Describe any conditions (e.g. asthma, hypertension, back issues)"
                          className="w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] p-3 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="min-w-0">
                          <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-1.5">
                            Recent Injuries
                          </label>
                          <input
                            type="text"
                            value={injuries}
                            onChange={(e) => setInjuries(e.target.value)}
                            placeholder="e.g. left knee surgery"
                            className="h-11 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-[10px] font-semibold uppercase tracking-widest text-[#A3A3A3] mb-1.5">
                            Current Medications
                          </label>
                          <input
                            type="text"
                            value={medications}
                            onChange={(e) => setMedications(e.target.value)}
                            placeholder="e.g. inhaler"
                            className="h-11 w-full min-w-0 rounded-lg border border-[#303030] bg-[#101010] px-4 text-sm text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto min-h-[44px] rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving Settings...' : 'Save Settings'}
                </button>
              </form>
              )}

              {accountSubTab === 'security' && (
              <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-4">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                      Login Security
                    </p>
                    <h3 className="font-display text-xl font-bold uppercase text-white mt-0.5">
                      Active Browser Sessions
                    </h3>
                  </div>
                  {activeSessions.length > 1 && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void revokeOtherSessions()}
                      className="min-h-[38px] shrink-0 rounded-lg border border-[#303030] bg-[#101010] px-3.5 py-1.5 text-xs font-semibold text-white hover:border-[#DC2626] hover:bg-[#222222] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Sign Out Other Devices
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[#303030]/70">
                  {activeSessions.map((sess) => {
                    const isCurrent = sess.sessionId === currentSessionId;
                    return (
                      <div
                        key={sess.sessionId}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-white break-words">{sess.deviceLabel || 'Web Browser'}</span>
                            {isCurrent && (
                              <span className="rounded bg-emerald-950/60 border border-emerald-700/50 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-300 shrink-0">
                                Current Device
                              </span>
                            )}
                          </div>
                          <p className="text-[#A3A3A3] text-[11px] mt-0.5 tabular-nums">
                            Last active {sess.lastSeenIso ? new Date(sess.lastSeenIso).toLocaleString() : 'Recently'}
                          </p>
                        </div>
                        {!isCurrent && (
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void revokeSession(sess.sessionId)}
                            className="self-start sm:self-auto text-xs font-semibold text-[#EF4444] hover:text-white hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              )}
            </div>
          )}
        </main>

        {/* FOOTER */}
        <footer className="mt-auto border-t gr-portal-footer pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:py-8 gr-portal-header-bar text-xs text-[#A3A3A3]">
          <div className="gr-portal-container flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <span className="font-display font-bold uppercase text-white">{businessProfile.gymName}</span>
              <span className="text-[#525252]">&middot;</span>
              <span>&copy; {new Date().getFullYear()} {businessProfile.gymName}. All rights reserved.</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-5">
              {memberPortalConfig.showSupportHub && (
                <button
                  type="button"
                  onClick={() => navigate('/member/support')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Support
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/member/membership')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Membership
              </button>
              <button
                type="button"
                onClick={() => navigate('/member/security')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Login Security
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* COMPACT MOBILE BOTTOM NAVIGATION BAR */}
      <nav
        aria-label="Member mobile navigation"
        className={`gr-portal-bottom-bar lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-[60px] h-auto pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md border-t grid ${
          navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
        } px-0.5`}
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const shortLabel =
            item.id === 'membership_payments'
              ? 'Pass'
              : item.id === 'attendance'
              ? 'Attend'
              : item.id === 'workouts'
              ? 'Train'
              : item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.route)}
              className={`relative flex flex-col items-center justify-center gap-1 text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wide transition-colors cursor-pointer min-w-0 px-0.5 py-0.5 ${
                isActive ? 'text-[#EF4444]' : 'text-[#A3A3A3] hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute -top-2 inset-x-2 h-[2px] rounded-b bg-[#DC2626]"
                />
              )}
              <span className="shrink-0">{item.icon}</span>
              <span className="truncate max-w-full leading-none">{shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {rulesModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gym Rules & Guidelines"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={() => setRulesModalOpen(false)}
        >
          <div
            className="relative w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#303030] bg-[#101010] p-4 sm:p-6 shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#303030] pb-3 mb-4">
              <p className="font-display text-sm font-bold uppercase tracking-wider text-white truncate">
                Club Rules, Timings &amp; Floor Guidelines
              </p>
              <button
                type="button"
                onClick={() => setRulesModalOpen(false)}
                aria-label="Close Gym Rules & Guidelines"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white hover:bg-[#222222] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <GymRulesSection compact />
          </div>
        </div>
      )}
    </div>
  );
};
