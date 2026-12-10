import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  User,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import {
  ActiveSessionRecord,
  CrowdManagementConfig,
  HealthSafetyDisclosure,
  MembershipRecord,
  StaffInvitation,
  StaffPermissionSet,
  StaffPortalRole,
  UserRole,
  WaiverAgreement,
} from '../types/platform';
import {
  getEffectivePermissions,
  mapRawRoleToStaffPortalRole,
  mapStaffPortalRoleToUserRole,
  normalizeCrowdConfig,
  normalizeManagerPermissions,
} from '../lib/permissions';
import {
  DEFAULT_GYM_TIMEZONE,
  evaluateEffectiveMembershipStatus,
  syncMembershipsWithServer,
} from '../lib/membershipLifecycleService';

export interface UserProfile {
  uid: string;
  displayName: string;
  username?: string;
  email: string;
  phone: string;
  photoURL?: string;
  dateOfBirth?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  preferredGoal?: string;
  profileCompleted?: boolean;
  waiverAccepted?: boolean;
  enrolledGroupIds?: string[];
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  staffRole: StaffPortalRole;
  staffPermissions: StaffPermissionSet;
  managerPermissionsConfig: StaffPermissionSet;
  crowdConfig: CrowdManagementConfig;
  isDemoOverride: boolean;
  isVerifiedUser: boolean;
  healthDisclosure: HealthSafetyDisclosure | null;
  waiverAgreement: WaiverAgreement | null;
  membership: MembershipRecord | null;
  activeSessions: ActiveSessionRecord[];
  currentSessionId: string;
  hasSuspiciousSessions: boolean;
  pendingInvite: StaffInvitation | null;
  loading: boolean;
  roleLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  authErrorCode: string | null;
  otpPendingPhone: string | null;
  otpCooldownSeconds: number;
  lockoutSecondsRemaining: number;
  profileModalOpen: boolean;
  openProfileModal: () => void;
  closeProfileModal: () => void;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (
    email: string,
    password: string,
    rememberDevice: boolean,
    username?: string
  ) => Promise<boolean>;
  signUpWithEmail: (input: {
    displayName: string;
    username?: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<boolean>;
  startPhoneOtp: (
    rawPhone: string,
    recaptchaContainerId: string,
    pendingDisplayName?: string,
    pendingEmail?: string
  ) => Promise<boolean>;
  verifyPhoneOtp: (code: string) => Promise<boolean>;
  cancelPhoneOtp: () => void;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendEmailVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  updateProfilePreferences: (input: {
    displayName: string;
    preferredGoal: string;
    phone: string;
  }) => Promise<void>;
  saveProfileCompletion: (input: {
    displayName: string;
    phone: string;
    photoURL?: string;
    dateOfBirth?: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    preferredGoal?: string;
  }) => Promise<void>;
  saveHealthDisclosure: (input: {
    hasConditions: boolean;
    conditionsSummary: string;
    injuries: string;
    medications: string;
    consentGiven: boolean;
  }) => Promise<void>;
  acceptWaiverAgreement: (input: {
    memberName: string;
    documentVersion: string;
  }) => Promise<void>;
  revokeSession: (sessionId: string) => Promise<void>;
  revokeOtherSessions: () => Promise<void>;
  acceptStaffInvitation: () => Promise<StaffPortalRole | null>;
  saveManagerPermissions: (next: StaffPermissionSet) => Promise<void>;
  saveCrowdConfig: (next: CrowdManagementConfig) => Promise<void>;
  setDemoRole: (role: UserRole, staffSubRole?: StaffPortalRole) => void;
  clearDemoRole: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const OWNER_ADMIN_EMAIL = 'vikramakhade10@gmail.com';
const SESSION_ID_STORAGE_KEY = 'gymrev_device_session_id';
const MANAGER_PERMISSIONS_STORAGE_KEY = 'gymrev_manager_permissions';
const CROWD_CONFIG_STORAGE_KEY = 'gymrev_crowd_config';

function readStoredManagerPermissions(): StaffPermissionSet {
  try {
    const raw = window.localStorage.getItem(MANAGER_PERMISSIONS_STORAGE_KEY);
    if (raw) {
      return normalizeManagerPermissions(JSON.parse(raw) as Partial<StaffPermissionSet>);
    }
  } catch {
    // Ignore storage read errors
  }
  return normalizeManagerPermissions(null);
}

function readStoredCrowdConfig(): CrowdManagementConfig {
  try {
    const raw = window.localStorage.getItem(CROWD_CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeCrowdConfig(JSON.parse(raw) as Partial<CrowdManagementConfig>);
    }
  } catch {
    // Ignore storage read errors
  }
  return normalizeCrowdConfig(null);
}

function clampString(value: string | null | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

function sanitizeUsername(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 40);
}

export function normalizePhoneE164(raw: string): string {
  const cleaned = raw.replace(/[\s\-().]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.length === 10 && /^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (cleaned.length === 12 && cleaned.startsWith('91')) {
    return `+${cleaned}`;
  }
  return `+${cleaned}`;
}

function getOrCreateSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `sess_${Date.now().toString(36)}`;
  }
}

function getDeviceLabel(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform =
    /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS Browser'
      : /Android/i.test(ua)
      ? 'Android Browser'
      : /Mac/i.test(ua)
      ? 'macOS Desktop'
      : /Win/i.test(ua)
      ? 'Windows Desktop'
      : 'Web Browser';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
    ? 'Chrome'
    : /Safari/i.test(ua)
    ? 'Safari'
    : /Firefox/i.test(ua)
    ? 'Firefox'
    : 'Browser';
  return `${platform} · ${browser}`.slice(0, 120);
}

function mapAuthErrorMessage(code: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-phone-number':
      return 'Please enter a valid mobile number with country code (e.g. +91 97272 52239).';
    case 'auth/invalid-verification-code':
      return 'The verification code you entered is incorrect. Please check and try again.';
    case 'auth/code-expired':
      return 'Your OTP has expired. Please request a new code.';
    case 'auth/missing-verification-code':
      return 'Please enter the 6-digit verification code.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact front desk support.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid credentials. Please verify your details and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'Too many authentication attempts. Please wait a minute before trying again.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
      return 'Phone verification challenge could not be verified for this domain. Ensure Phone Auth and authorized domain are enabled in Firebase Console.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'This sign-in provider is not yet enabled in Firebase Console.';
    default:
      return 'Unable to complete authentication right now. Please try again.';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>('member');
  const [staffRole, setStaffRole] = useState<StaffPortalRole>('receptionist');
  const [managerPermissionsConfig, setManagerPermissionsConfig] = useState<StaffPermissionSet>(
    readStoredManagerPermissions
  );
  const [crowdConfig, setCrowdConfig] = useState<CrowdManagementConfig>(readStoredCrowdConfig);
  const [isDemoOverride, setIsDemoOverride] = useState<boolean>(false);
  const [healthDisclosure, setHealthDisclosure] = useState<HealthSafetyDisclosure | null>(null);
  const [waiverAgreement, setWaiverAgreement] = useState<WaiverAgreement | null>(null);
  const [membership, setMembership] = useState<MembershipRecord | null>(null);
  const [activeSessions, setActiveSessions] = useState<ActiveSessionRecord[]>([]);
  const [pendingInvite, setPendingInvite] = useState<StaffInvitation | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [roleLoading, setRoleLoading] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);

  const [otpPendingPhone, setOtpPendingPhone] = useState<string | null>(null);
  const [otpCooldownSeconds, setOtpCooldownSeconds] = useState<number>(0);
  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [lockoutUntilMs, setLockoutUntilMs] = useState<number>(0);
  const [lockoutSecondsRemaining, setLockoutSecondsRemaining] = useState<number>(0);

  const [currentSessionId] = useState<string>(getOrCreateSessionId);

  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationResultRef = useRef<ConfirmationResult | null>(null);
  const pendingSignupMetaRef = useRef<{
    displayName?: string;
    username?: string;
    email?: string;
    phone?: string;
  }>({});

  const isVerifiedUser = Boolean(
    user &&
      (user.emailVerified ||
        user.providerData.some((provider) => provider.providerId === 'phone') ||
        Boolean(user.phoneNumber))
  );

  // OTP resend countdown ticker
  useEffect(() => {
    if (otpCooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldownSeconds]);

  // Brute-force cooldown ticker
  useEffect(() => {
    if (!lockoutUntilMs) {
      setLockoutSecondsRemaining(0);
      return;
    }
    const update = () => {
      const diff = Math.ceil((lockoutUntilMs - Date.now()) / 1000);
      if (diff <= 0) {
        setLockoutUntilMs(0);
        setLockoutSecondsRemaining(0);
        setFailedAttempts(0);
      } else {
        setLockoutSecondsRemaining(diff);
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutUntilMs]);

  const recordFailedAttempt = useCallback(() => {
    setFailedAttempts((prev) => {
      const next = prev + 1;
      if (next >= 5) {
        setLockoutUntilMs(Date.now() + 60_000);
      }
      return next;
    });
  }, []);

  const resetFailedAttempts = useCallback(() => {
    setFailedAttempts(0);
    setLockoutUntilMs(0);
  }, []);

  const syncUserProfile = useCallback(
    async (
      firebaseUser: User,
      extra?: { displayName?: string; username?: string; email?: string; phone?: string }
    ) => {
      const verified =
        firebaseUser.emailVerified ||
        firebaseUser.providerData.some((p) => p.providerId === 'phone') ||
        Boolean(firebaseUser.phoneNumber);

      if (!verified) {
        return;
      }

      const profilePath = `users/${firebaseUser.uid}`;
      const userRef = doc(db, 'users', firebaseUser.uid);
      const safeDisplayName =
        clampString(extra?.displayName, 80) ||
        clampString(firebaseUser.displayName, 80) ||
        clampString(firebaseUser.email?.split('@')[0], 80) ||
        clampString(firebaseUser.phoneNumber, 24) ||
        'Gym Revolution Member';
      const safeUsername = sanitizeUsername(extra?.username);
      const safeEmail = clampString(extra?.email || firebaseUser.email, 160);
      const safePhone = clampString(extra?.phone || firebaseUser.phoneNumber, 24);
      const safePhoto = clampString(firebaseUser.photoURL, 500);

      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: firebaseUser.uid,
            displayName: safeDisplayName,
            ...(safeUsername ? { username: safeUsername } : {}),
            email: safeEmail,
            phone: safePhone,
            photoURL: safePhoto,
            preferredGoal: '',
            profileCompleted: false,
            waiverAccepted: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const existingData = snap.data();
          const nextName =
            clampString(existingData?.displayName as string | undefined, 80) || safeDisplayName;
          const nextUsername =
            sanitizeUsername(existingData?.username as string | undefined) || safeUsername;
          const nextPhone =
            clampString(existingData?.phone as string | undefined, 24) || safePhone;
          const nextEmail =
            clampString(existingData?.email as string | undefined, 160) || safeEmail;
          if (
            existingData?.displayName !== nextName ||
            (nextUsername && existingData?.username !== nextUsername) ||
            existingData?.phone !== nextPhone ||
            existingData?.email !== nextEmail
          ) {
            await updateDoc(userRef, {
              displayName: nextName,
              ...(nextUsername ? { username: nextUsername } : {}),
              phone: nextPhone,
              email: nextEmail,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, profilePath);
      }
    },
    []
  );

  const registerDeviceSession = useCallback(
    async (firebaseUser: User) => {
      const verified =
        firebaseUser.emailVerified ||
        firebaseUser.providerData.some((p) => p.providerId === 'phone') ||
        Boolean(firebaseUser.phoneNumber);
      if (!verified) return;

      const sessionPath = `users/${firebaseUser.uid}/sessions/${currentSessionId}`;
      const sessionRef = doc(db, 'users', firebaseUser.uid, 'sessions', currentSessionId);
      const providerId = firebaseUser.providerData[0]?.providerId ?? 'password';

      try {
        const snap = await getDoc(sessionRef);
        if (!snap.exists()) {
          await setDoc(sessionRef, {
            uid: firebaseUser.uid,
            sessionId: currentSessionId,
            deviceLabel: getDeviceLabel(),
            authMethod: clampString(providerId, 32),
            active: true,
            lastSeenAt: serverTimestamp(),
            createdAt: serverTimestamp(),
          });
        } else {
          const data = snap.data();
          if (data?.active === false) {
            await signOut(auth);
            return;
          }
          await updateDoc(sessionRef, {
            active: true,
            lastSeenAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, sessionPath);
      }
    },
    [currentSessionId]
  );

  useEffect(() => {
    let unsubs: (() => void)[] = [];

    const clearAllListeners = () => {
      unsubs.forEach((fn) => fn());
      unsubs = [];
    };

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      clearAllListeners();
      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setRole('member');
        setStaffRole('receptionist');
        setIsDemoOverride(false);
        setHealthDisclosure(null);
        setWaiverAgreement(null);
        setMembership(null);
        setActiveSessions([]);
        setPendingInvite(null);
        setProfileModalOpen(false);
        setRoleLoading(false);
        setLoading(false);
        return;
      }

      const meta = pendingSignupMetaRef.current;
      const fallbackProfile: UserProfile = {
        uid: firebaseUser.uid,
        displayName:
          clampString(meta.displayName, 80) ||
          clampString(firebaseUser.displayName, 80) ||
          clampString(firebaseUser.email?.split('@')[0], 80) ||
          clampString(firebaseUser.phoneNumber, 24) ||
          'Member',
        username: sanitizeUsername(meta.username),
        email: clampString(meta.email || firebaseUser.email, 160),
        phone: clampString(meta.phone || firebaseUser.phoneNumber, 24),
        photoURL: clampString(firebaseUser.photoURL, 500),
      };
      setProfile(fallbackProfile);
      const isBootstrappedOwner =
        firebaseUser.email === OWNER_ADMIN_EMAIL;
      setRole(isBootstrappedOwner ? 'admin' : 'member');
      setStaffRole(isBootstrappedOwner ? 'owner' : 'receptionist');
      setIsDemoOverride(false);
      setRoleLoading(true);
      setLoading(false);

      void syncUserProfile(firebaseUser, meta).catch((err) => {
        console.error('Failed to sync profile document:', err);
      });
      void registerDeviceSession(firebaseUser).catch((err) => {
        console.error('Failed to register session:', err);
      });
      pendingSignupMetaRef.current = {};

      // 1. User Profile listener
      const profilePath = `users/${firebaseUser.uid}`;
      unsubs.push(
        onSnapshot(
          doc(db, 'users', firebaseUser.uid),
          (snapshot) => {
            if (snapshot.exists()) {
              const data = snapshot.data();
              setProfile({
                uid: firebaseUser.uid,
                displayName:
                  clampString(data.displayName as string, 80) || fallbackProfile.displayName,
                username: sanitizeUsername(data.username as string) || fallbackProfile.username,
                email: clampString(data.email as string, 160) || fallbackProfile.email,
                phone: clampString(data.phone as string, 24) || fallbackProfile.phone,
                photoURL: clampString(data.photoURL as string, 120000),
                dateOfBirth: clampString(data.dateOfBirth as string, 20),
                emergencyContactName: clampString(data.emergencyContactName as string, 80),
                emergencyContactPhone: clampString(data.emergencyContactPhone as string, 24),
                preferredGoal: clampString(data.preferredGoal as string, 80),
                profileCompleted: Boolean(data.profileCompleted),
                waiverAccepted: Boolean(data.waiverAccepted),
                enrolledGroupIds: Array.isArray(data.enrolledGroupIds)
                  ? data.enrolledGroupIds.map((g) => String(g))
                  : [],
              });
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, profilePath);
          }
        )
      );

      // 2. Staff Role listener
      const rolePath = `staffRoles/${firebaseUser.uid}`;
      unsubs.push(
        onSnapshot(
          doc(db, 'staffRoles', firebaseUser.uid),
          (snapshot) => {
            if (firebaseUser.email === OWNER_ADMIN_EMAIL) {
              setRole('admin');
              setStaffRole('owner');
              setRoleLoading(false);
              return;
            }
            if (snapshot.exists()) {
              const data = snapshot.data();
              const rawRole = String(data.role || '');
              if (
                data.active === true &&
                ['admin', 'owner', 'manager', 'receptionist', 'trainer', 'staff'].includes(rawRole)
              ) {
                const resolvedStaff = mapRawRoleToStaffPortalRole(rawRole);
                setRole(mapStaffPortalRoleToUserRole(resolvedStaff));
                setStaffRole(resolvedStaff);
                setRoleLoading(false);
                return;
              }
            }
            setRole('member');
            setStaffRole('receptionist');
            setRoleLoading(false);
          },
          (error) => {
            setRoleLoading(false);
            handleFirestoreError(error, OperationType.GET, rolePath);
          }
        )
      );

      // 2b. Live Manager Permissions listener
      unsubs.push(
        onSnapshot(
          doc(db, 'gymSettings', 'managerPermissions'),
          (snap) => {
            if (snap.exists()) {
              const d = snap.data();
              if (d.permissions && typeof d.permissions === 'object') {
                const normalized = normalizeManagerPermissions(
                  d.permissions as Partial<StaffPermissionSet>
                );
                setManagerPermissionsConfig(normalized);
                try {
                  window.localStorage.setItem(
                    MANAGER_PERMISSIONS_STORAGE_KEY,
                    JSON.stringify(normalized)
                  );
                } catch {
                  // Ignore storage errors
                }
              }
            }
          },
          () => {}
        )
      );

      // 2c. Live Crowd Config listener
      unsubs.push(
        onSnapshot(
          doc(db, 'gymSettings', 'crowdConfig'),
          (snap) => {
            if (snap.exists()) {
              const d = snap.data();
              const normalized = normalizeCrowdConfig(d as Partial<CrowdManagementConfig>);
              setCrowdConfig(normalized);
              try {
                window.localStorage.setItem(CROWD_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
              } catch {
                // Ignore storage errors
              }
            }
          },
          () => {}
        )
      );

      // 3. Isolated Health Disclosure listener (Owner + Admin only)
      const healthPath = `users/${firebaseUser.uid}/private/health`;
      unsubs.push(
        onSnapshot(
          doc(db, 'users', firebaseUser.uid, 'private', 'health'),
          (snapshot) => {
            if (snapshot.exists()) {
              const data = snapshot.data();
              setHealthDisclosure({
                uid: firebaseUser.uid,
                hasConditions: Boolean(data.hasConditions),
                conditionsSummary: clampString(data.conditionsSummary as string, 600),
                injuries: clampString(data.injuries as string, 600),
                medications: clampString(data.medications as string, 400),
                consentGiven: Boolean(data.consentGiven),
              });
            } else {
              setHealthDisclosure(null);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, healthPath);
          }
        )
      );

      // 4. Waiver Acceptance listener
      const waiverPath = `users/${firebaseUser.uid}/agreements/waiver`;
      unsubs.push(
        onSnapshot(
          doc(db, 'users', firebaseUser.uid, 'agreements', 'waiver'),
          (snapshot) => {
            if (snapshot.exists()) {
              const data = snapshot.data();
              setWaiverAgreement({
                uid: firebaseUser.uid,
                memberName: clampString(data.memberName as string, 80),
                acceptedRules: Boolean(data.acceptedRules),
                acceptedLiability: Boolean(data.acceptedLiability),
                acceptedHealthDeclaration: Boolean(data.acceptedHealthDeclaration),
                documentVersion: clampString(data.documentVersion as string, 32),
                acceptedAtIso:
                  data.acceptedAt && typeof data.acceptedAt.toDate === 'function'
                    ? data.acceptedAt.toDate().toISOString()
                    : new Date().toISOString(),
              });
            } else {
              setWaiverAgreement(null);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, waiverPath);
          }
        )
      );

      // 5. Membership Status listener
      const membershipPath = `memberships/${firebaseUser.uid}`;
      unsubs.push(
        onSnapshot(
          doc(db, 'memberships', firebaseUser.uid),
          (snapshot) => {
            if (snapshot.exists()) {
              const data = snapshot.data();
              const startDateIso = data.startDateIso ? clampString(String(data.startDateIso), 32) : undefined;
              const expiryDateIso = data.expiryDateIso ? clampString(String(data.expiryDateIso), 32) : undefined;
              const expiryAtMs = typeof data.expiryAtMs === 'number' ? data.expiryAtMs : undefined;
              const timezone = data.timezone ? clampString(String(data.timezone), 64) : DEFAULT_GYM_TIMEZONE;
              const rawStatus = String(data.status || 'inactive');
              const evaluatedStatus = evaluateEffectiveMembershipStatus({
                rawStatus,
                expiryDateIso,
                expiryAtMs,
                timezone,
              });
              const updatedAtIso =
                data.updatedAt && typeof data.updatedAt.toDate === 'function'
                  ? data.updatedAt.toDate().toISOString()
                  : undefined;

              const mappedMembership: MembershipRecord = {
                uid: firebaseUser.uid,
                planId: clampString(data.planId as string, 64),
                planName: clampString(data.planName as string, 120),
                durationLabel: clampString(data.durationLabel as string, 64),
                priceDisplay: clampString(data.priceDisplay as string, 64),
                status: evaluatedStatus,
                assignedTrainerId: clampString(data.assignedTrainerId as string, 128),
                autoPayConsent: Boolean(data.autoPayConsent),
                startDateIso,
                expiryDateIso,
                expiryAtMs,
                expiredAtIso: data.expiredAtIso ? clampString(String(data.expiredAtIso), 48) : undefined,
                expiredAtMs: typeof data.expiredAtMs === 'number' ? data.expiredAtMs : undefined,
                suspendedAtIso: data.suspendedAtIso ? clampString(String(data.suspendedAtIso), 48) : undefined,
                cancelledAtIso: data.cancelledAtIso ? clampString(String(data.cancelledAtIso), 48) : undefined,
                suspensionReason: data.suspensionReason ? clampString(String(data.suspensionReason), 300) : undefined,
                manualCorrectionReason: data.manualCorrectionReason
                  ? clampString(String(data.manualCorrectionReason), 300)
                  : undefined,
                correctedBy: data.correctedBy ? clampString(String(data.correctedBy), 120) : undefined,
                timezone,
                lastVerifiedOrderId: data.lastVerifiedOrderId
                  ? clampString(String(data.lastVerifiedOrderId), 128)
                  : undefined,
                updatedAtIso,
              };

              setMembership(mappedMembership);
              void syncMembershipsWithServer(
                [
                  {
                    ...mappedMembership,
                    memberName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Member',
                    memberEmail: firebaseUser.email || undefined,
                  },
                ],
                firebaseUser.uid
              );
            } else {
              setMembership(null);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, membershipPath);
          }
        )
      );

      // 6. Active Sessions listener (Detects remote revocation & multi-device sessions)
      const sessionsPath = `users/${firebaseUser.uid}/sessions`;
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'users', firebaseUser.uid, 'sessions'),
            where('uid', '==', firebaseUser.uid)
          ),
          (snapshot) => {
            const list: ActiveSessionRecord[] = [];
            let currentRevoked = false;
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              if (data.sessionId === currentSessionId && data.active === false) {
                currentRevoked = true;
              }
              if (data.active === true) {
                list.push({
                  uid: firebaseUser.uid,
                  sessionId: clampString(data.sessionId as string, 128),
                  deviceLabel: clampString(data.deviceLabel as string, 120),
                  authMethod: clampString(data.authMethod as string, 32),
                  active: true,
                  lastSeenIso:
                    data.lastSeenAt && typeof data.lastSeenAt.toDate === 'function'
                      ? data.lastSeenAt.toDate().toISOString()
                      : '',
                  createdAtIso:
                    data.createdAt && typeof data.createdAt.toDate === 'function'
                      ? data.createdAt.toDate().toISOString()
                      : '',
                });
              }
            });
            setActiveSessions(list);
            if (currentRevoked) {
              void signOut(auth);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, sessionsPath);
          }
        )
      );

      // 7. Pending Staff Invitation listener (only for verified email users)
      if (firebaseUser.emailVerified && firebaseUser.email) {
        const invitePath = 'staffInvitations';
        const normalizedEmail = firebaseUser.email.trim().toLowerCase();
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'staffInvitations'),
              where('email', '==', normalizedEmail)
            ),
            (snapshot) => {
              let found: StaffInvitation | null = null;
              snapshot.forEach((docSnap) => {
                const data = docSnap.data();
                if (data.status === 'pending') {
                  const invRole =
                    data.role === 'manager' ||
                    data.role === 'receptionist' ||
                    data.role === 'trainer'
                      ? data.role
                      : 'staff';
                  found = {
                    inviteId: clampString(data.inviteId as string, 128),
                    email: clampString(data.email as string, 160),
                    fullName: clampString(data.fullName as string, 80),
                    role: invRole,
                    status: 'pending',
                    invitedBy: clampString(data.invitedBy as string, 128),
                  };
                }
              });
              setPendingInvite(found);
            },
            (error) => {
              handleFirestoreError(error, OperationType.GET, invitePath);
            }
          )
        );
      }
    });

    return () => {
      unsubscribeAuth();
      clearAllListeners();
    };
  }, [currentSessionId, registerDeviceSession, syncUserProfile]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      await signInWithPopup(auth, googleProvider);
      resetFailedAttempts();
      return true;
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
        setAuthErrorCode(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Sign-in popup was blocked by your browser. Allow popups and try again.');
        setAuthErrorCode(code);
      } else {
        setAuthError('Unable to complete Google sign-in right now. Please try again.');
        setAuthErrorCode(code || 'auth/unknown');
      }
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [resetFailedAttempts]);

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string,
      rememberDevice: boolean,
      username?: string
    ): Promise<boolean> => {
      if (lockoutUntilMs > Date.now()) {
        setAuthError('Too many failed attempts. Please wait until the security cooldown finishes.');
        return false;
      }
      setAuthBusy(true);
      setAuthError(null);
      setAuthErrorCode(null);
      const safeUsername = sanitizeUsername(username);
      if (safeUsername) {
        pendingSignupMetaRef.current = { username: safeUsername };
      }
      const isMobileDevice = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      const effectiveRemember = isMobileDevice ? true : rememberDevice;

      try {
        await setPersistence(
          auth,
          effectiveRemember ? browserLocalPersistence : browserSessionPersistence
        );
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (safeUsername) {
          try {
            const snap = await getDoc(doc(db, 'users', credential.user.uid));
            if (snap.exists()) {
              const storedUsername = sanitizeUsername(snap.data()?.username as string | undefined);
              if (storedUsername && storedUsername.toLowerCase() !== safeUsername.toLowerCase()) {
                await signOut(auth);
                recordFailedAttempt();
                setAuthError('The username you entered does not match this account.');
                return false;
              }
            }
          } catch {
            // Non-blocking profile check if profile document is not readable yet
          }
        }
        resetFailedAttempts();
        return true;
      } catch (error) {
        pendingSignupMetaRef.current = {};
        const code = (error as { code?: string })?.code ?? 'auth/unknown';
        recordFailedAttempt();
        setAuthErrorCode(code);
        setAuthError(mapAuthErrorMessage(code));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [lockoutUntilMs, recordFailedAttempt, resetFailedAttempts]
  );

  const signUpWithEmail = useCallback(
    async (input: {
      displayName: string;
      username?: string;
      email: string;
      phone?: string;
      password: string;
    }): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthErrorCode(null);
      try {
        const safeName = clampString(input.displayName, 80);
        const safeUsername = sanitizeUsername(input.username);
        const safePhone = clampString(input.phone, 24);
        pendingSignupMetaRef.current = {
          displayName: safeName,
          username: safeUsername,
          email: input.email.trim(),
          phone: safePhone,
        };
        const credential = await createUserWithEmailAndPassword(
          auth,
          input.email.trim(),
          input.password
        );
        if (safeName) {
          await updateProfile(credential.user, { displayName: safeName });
        }
        setProfile({
          uid: credential.user.uid,
          displayName: safeName || clampString(input.email.split('@')[0], 80) || 'Member',
          username: safeUsername,
          email: clampString(credential.user.email, 160),
          phone: safePhone,
        });
        void sendEmailVerification(credential.user).catch(() => {});
        resetFailedAttempts();
        return true;
      } catch (error) {
        const code = (error as { code?: string })?.code ?? 'auth/unknown';
        setAuthErrorCode(code);
        setAuthError(mapAuthErrorMessage(code));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [resetFailedAttempts]
  );

  const startPhoneOtp = useCallback(
    async (
      rawPhone: string,
      recaptchaContainerId: string,
      pendingDisplayName?: string,
      pendingEmail?: string
    ): Promise<boolean> => {
      if (lockoutUntilMs > Date.now()) {
        setAuthError('Too many attempts. Please wait before requesting another verification code.');
        return false;
      }
      if (otpCooldownSeconds > 0) {
        setAuthError(`Please wait ${otpCooldownSeconds}s before requesting another OTP.`);
        return false;
      }

      const formattedPhone = normalizePhoneE164(rawPhone);
      if (!/^\+[1-9]\d{7,14}$/.test(formattedPhone)) {
        setAuthError('Enter a valid 10-digit mobile number or include country code (e.g. +91).');
        return false;
      }

      setAuthBusy(true);
      setAuthError(null);
      setAuthErrorCode(null);

      try {
        if (recaptchaVerifierRef.current) {
          try {
            recaptchaVerifierRef.current.clear();
          } catch {
            // Ignore stale widget cleanup errors
          }
          recaptchaVerifierRef.current = null;
        }

        const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
          size: 'invisible',
        });
        recaptchaVerifierRef.current = verifier;

        pendingSignupMetaRef.current = {
          displayName: clampString(pendingDisplayName, 80),
          email: clampString(pendingEmail, 160),
          phone: formattedPhone,
        };

        const confirmation = await signInWithPhoneNumber(auth, formattedPhone, verifier);
        confirmationResultRef.current = confirmation;
        setOtpPendingPhone(formattedPhone);
        setOtpCooldownSeconds(60);
        return true;
      } catch (error) {
        const code = (error as { code?: string })?.code ?? 'auth/unknown';
        setAuthErrorCode(code);
        setAuthError(mapAuthErrorMessage(code));
        if (recaptchaVerifierRef.current) {
          try {
            recaptchaVerifierRef.current.clear();
          } catch {
            // Ignore cleanup failure
          }
          recaptchaVerifierRef.current = null;
        }
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [lockoutUntilMs, otpCooldownSeconds]
  );

  const verifyPhoneOtp = useCallback(
    async (code: string): Promise<boolean> => {
      if (lockoutUntilMs > Date.now()) {
        setAuthError('Too many incorrect verification codes. Please wait before trying again.');
        return false;
      }
      const trimmed = code.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(trimmed)) {
        setAuthError('Please enter the 6-digit verification code.');
        return false;
      }
      if (!confirmationResultRef.current) {
        setAuthError('Your verification session expired. Request a new OTP.');
        return false;
      }

      setAuthBusy(true);
      setAuthError(null);
      setAuthErrorCode(null);

      try {
        const credential = await confirmationResultRef.current.confirm(trimmed);
        const pendingName = pendingSignupMetaRef.current.displayName;
        if (pendingName && !credential.user.displayName) {
          await updateProfile(credential.user, { displayName: pendingName }).catch(() => {});
        }
        setOtpPendingPhone(null);
        confirmationResultRef.current = null;
        resetFailedAttempts();
        return true;
      } catch (error) {
        const errCode = (error as { code?: string })?.code ?? 'auth/unknown';
        recordFailedAttempt();
        setAuthErrorCode(errCode);
        setAuthError(mapAuthErrorMessage(errCode));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [lockoutUntilMs, recordFailedAttempt, resetFailedAttempts]
  );

  const cancelPhoneOtp = useCallback(() => {
    setOtpPendingPhone(null);
    confirmationResultRef.current = null;
    setAuthError(null);
    setAuthErrorCode(null);
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (error) {
      const code = (error as { code?: string })?.code ?? 'auth/unknown';
      setAuthErrorCode(code);
      setAuthError(mapAuthErrorMessage(code));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const resendEmailVerification = useCallback(async (): Promise<boolean> => {
    if (!user) return false;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendEmailVerification(user);
      return true;
    } catch (error) {
      const code = (error as { code?: string })?.code ?? 'auth/unknown';
      setAuthError(mapAuthErrorMessage(code));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [user]);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      if (user && isVerifiedUser) {
        await updateDoc(doc(db, 'users', user.uid, 'sessions', currentSessionId), {
          active: false,
          lastSeenAt: serverTimestamp(),
        }).catch(() => {});
      }
      await signOut(auth);
      setProfileModalOpen(false);
      setOtpPendingPhone(null);
    } catch {
      setAuthError('Unable to sign out right now. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  }, [currentSessionId, isVerifiedUser, user]);

  const setDemoRole = useCallback((newRole: UserRole, staffSubRole?: StaffPortalRole) => {
    setIsDemoOverride(true);
    setRole(newRole);
    if (staffSubRole) {
      setStaffRole(staffSubRole);
    } else if (newRole === 'admin') {
      setStaffRole('owner');
    } else if (newRole === 'staff') {
      setStaffRole('manager');
    }
  }, []);

  const clearDemoRole = useCallback(() => {
    setIsDemoOverride(false);
  }, []);

  const saveManagerPermissions = useCallback(
    async (next: StaffPermissionSet) => {
      const normalized = normalizeManagerPermissions(next);
      setManagerPermissionsConfig(normalized);
      try {
        window.localStorage.setItem(MANAGER_PERMISSIONS_STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        // Ignore storage errors
      }
      if (!user || !isVerifiedUser) {
        return;
      }
      try {
        await setDoc(doc(db, 'gymSettings', 'managerPermissions'), {
          settingId: 'managerPermissions',
          permissions: normalized,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'gymSettings/managerPermissions');
      }
    },
    [isVerifiedUser, user]
  );

  const saveCrowdConfig = useCallback(
    async (next: CrowdManagementConfig) => {
      const normalized = normalizeCrowdConfig(next);
      setCrowdConfig(normalized);
      try {
        window.localStorage.setItem(CROWD_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        // Ignore storage errors
      }
      if (!user || !isVerifiedUser) {
        return;
      }
      try {
        await setDoc(doc(db, 'gymSettings', 'crowdConfig'), {
          settingId: 'crowdConfig',
          safeCapacity: normalized.safeCapacity,
          warningThresholdPercent: normalized.warningThresholdPercent,
          criticalThresholdPercent: normalized.criticalThresholdPercent,
          zoneCapacities: normalized.zoneCapacities,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'gymSettings/crowdConfig');
      }
    },
    [isVerifiedUser, user]
  );

  const updateProfilePreferences = useCallback(
    async (input: { displayName: string; preferredGoal: string; phone: string }) => {
      if (!user) return;
      if (!isVerifiedUser) {
        throw new Error('Please verify your email or mobile number before saving profile changes.');
      }
      const profilePath = `users/${user.uid}`;
      const safeName = clampString(input.displayName, 80);
      if (!safeName) {
        throw new Error('Display name cannot be empty.');
      }

      try {
        await updateDoc(doc(db, 'users', user.uid), {
          displayName: safeName,
          preferredGoal: clampString(input.preferredGoal, 80),
          phone: clampString(input.phone, 24),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, profilePath);
      }
    },
    [isVerifiedUser, user]
  );

  const saveProfileCompletion = useCallback(
    async (input: {
      displayName: string;
      phone: string;
      photoURL?: string;
      dateOfBirth?: string;
      emergencyContactName: string;
      emergencyContactPhone: string;
      preferredGoal?: string;
    }) => {
      if (!user) return;
      if (!isVerifiedUser) {
        throw new Error('Please verify your account before completing your profile.');
      }
      const safeName = clampString(input.displayName, 80);
      if (!safeName) {
        throw new Error('Full name is required.');
      }

      const profilePath = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);
      const payload = {
        displayName: safeName,
        phone: clampString(input.phone, 24),
        photoURL: clampString(input.photoURL ?? profile?.photoURL, 120000),
        dateOfBirth: clampString(input.dateOfBirth, 20),
        emergencyContactName: clampString(input.emergencyContactName, 80),
        emergencyContactPhone: clampString(input.emergencyContactPhone, 24),
        preferredGoal: clampString(input.preferredGoal ?? profile?.preferredGoal, 80),
        profileCompleted: true,
        updatedAt: serverTimestamp(),
      };

      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: user.uid,
            email: clampString(user.email, 160),
            waiverAccepted: false,
            ...payload,
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(userRef, payload);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, profilePath);
      }
    },
    [isVerifiedUser, profile?.preferredGoal, profile?.photoURL, user]
  );

  const saveHealthDisclosure = useCallback(
    async (input: {
      hasConditions: boolean;
      conditionsSummary: string;
      injuries: string;
      medications: string;
      consentGiven: boolean;
    }) => {
      if (!user) return;
      if (!isVerifiedUser) {
        throw new Error('Please verify your account before saving health information.');
      }
      if (!input.consentGiven) {
        throw new Error('Explicit consent is required to store health & safety disclosures.');
      }

      const healthPath = `users/${user.uid}/private/health`;
      const healthRef = doc(db, 'users', user.uid, 'private', 'health');

      try {
        const snap = await getDoc(healthRef);
        if (!snap.exists()) {
          await setDoc(healthRef, {
            uid: user.uid,
            hasConditions: Boolean(input.hasConditions),
            conditionsSummary: clampString(input.conditionsSummary, 600),
            injuries: clampString(input.injuries, 600),
            medications: clampString(input.medications, 400),
            consentGiven: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(healthRef, {
            hasConditions: Boolean(input.hasConditions),
            conditionsSummary: clampString(input.conditionsSummary, 600),
            injuries: clampString(input.injuries, 600),
            medications: clampString(input.medications, 400),
            consentGiven: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, healthPath);
      }
    },
    [isVerifiedUser, user]
  );

  const acceptWaiverAgreement = useCallback(
    async (input: { memberName: string; documentVersion: string }) => {
      if (!user) return;
      if (!isVerifiedUser) {
        throw new Error('Please verify your account before accepting the gym waiver.');
      }

      const safeName = clampString(input.memberName, 80);
      if (!safeName) {
        throw new Error('Member full name is required.');
      }

      const waiverPath = `users/${user.uid}/agreements/waiver`;
      const waiverRef = doc(db, 'users', user.uid, 'agreements', 'waiver');
      const userRef = doc(db, 'users', user.uid);

      try {
        const snap = await getDoc(waiverRef);
        if (!snap.exists()) {
          await setDoc(waiverRef, {
            uid: user.uid,
            memberName: safeName,
            acceptedRules: true,
            acceptedLiability: true,
            acceptedHealthDeclaration: true,
            documentVersion: clampString(input.documentVersion, 32) || 'v1.0',
            acceptedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
          });
        }
        await updateDoc(userRef, {
          waiverAccepted: true,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, waiverPath);
      }
    },
    [isVerifiedUser, user]
  );

  const revokeSession = useCallback(
    async (sessionId: string) => {
      if (!user || !isVerifiedUser) return;
      const sessionPath = `users/${user.uid}/sessions/${sessionId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'sessions', sessionId), {
          active: false,
          lastSeenAt: serverTimestamp(),
        });
        if (sessionId === currentSessionId) {
          await signOut(auth);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, sessionPath);
      }
    },
    [currentSessionId, isVerifiedUser, user]
  );

  const revokeOtherSessions = useCallback(async () => {
    if (!user || !isVerifiedUser) return;
    const others = activeSessions.filter((s) => s.sessionId !== currentSessionId);
    if (others.length === 0) return;

    const batch = writeBatch(db);
    others.forEach((s) => {
      batch.update(doc(db, 'users', user.uid, 'sessions', s.sessionId), {
        active: false,
        lastSeenAt: serverTimestamp(),
      });
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}/sessions`);
    }
  }, [activeSessions, currentSessionId, isVerifiedUser, user]);

  const acceptStaffInvitation = useCallback(async (): Promise<StaffPortalRole | null> => {
    if (!user || !pendingInvite || !user.emailVerified || !user.email) {
      return null;
    }

    const invitedRole = pendingInvite.role || 'staff';
    const resolvedPortalRole = mapRawRoleToStaffPortalRole(invitedRole);
    const batch = writeBatch(db);
    batch.set(doc(db, 'staffRoles', user.uid), {
      uid: user.uid,
      email: clampString(user.email, 160),
      displayName: clampString(profile?.displayName || pendingInvite.fullName, 80),
      role: invitedRole,
      inviteId: pendingInvite.inviteId,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'staffInvitations', pendingInvite.inviteId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setRole(mapStaffPortalRoleToUserRole(resolvedPortalRole));
      setStaffRole(resolvedPortalRole);
      setPendingInvite(null);
      return resolvedPortalRole;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `staffRoles/${user.uid}`);
    }
  }, [pendingInvite, profile?.displayName, user]);

  const openProfileModal = useCallback(() => setProfileModalOpen(true), []);
  const closeProfileModal = useCallback(() => setProfileModalOpen(false), []);
  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorCode(null);
  }, []);

  const hasSuspiciousSessions = activeSessions.length > 1;
  const staffPermissions = getEffectivePermissions(staffRole, managerPermissionsConfig);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        staffRole,
        staffPermissions,
        managerPermissionsConfig,
        crowdConfig,
        isDemoOverride,
        isVerifiedUser,
        healthDisclosure,
        waiverAgreement,
        membership,
        activeSessions,
        currentSessionId,
        hasSuspiciousSessions,
        pendingInvite,
        loading,
        roleLoading,
        authBusy,
        authError,
        authErrorCode,
        otpPendingPhone,
        otpCooldownSeconds,
        lockoutSecondsRemaining,
        profileModalOpen,
        openProfileModal,
        closeProfileModal,
        clearAuthError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        startPhoneOtp,
        verifyPhoneOtp,
        cancelPhoneOtp,
        sendPasswordReset,
        resendEmailVerification,
        signOutUser,
        updateProfilePreferences,
        saveProfileCompletion,
        saveHealthDisclosure,
        acceptWaiverAgreement,
        revokeSession,
        revokeOtherSessions,
        acceptStaffInvitation,
        saveManagerPermissions,
        saveCrowdConfig,
        setDemoRole,
        clearDemoRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
