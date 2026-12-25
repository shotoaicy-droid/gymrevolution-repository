import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { DEFAULT_GYM_POLICIES } from '../data/gymPolicies';
import {
  ALL_WEEKDAYS,
  DEFAULT_BUSINESS_PROFILE,
  normalizeBusinessProfile,
} from '../lib/businessSettingsUtils';
import { OperationType, auth, db, handleFirestoreError } from '../lib/firebase';
import {
  DEFAULT_UPI_PAYMENT_SETTINGS,
  normalizeUpiPaymentSettings,
} from '../lib/paymentService';
import {
  BusinessProfileSettings,
  GymFacilityPolicies,
  GymHolidayClosure,
  GymSpecialHoursEntry,
  UpiPaymentSettings,
  WeekdayKey,
} from '../types/platform';

const POLICIES_STORAGE_KEY = 'gymrev_facility_policies';
const BUSINESS_PROFILE_STORAGE_KEY = 'gymrev_business_profile';
const UPI_CONFIG_STORAGE_KEY = 'gymrev_upi_payment_settings';

interface GymPoliciesContextValue {
  policies: GymFacilityPolicies;
  businessProfile: BusinessProfileSettings;
  upiConfig: UpiPaymentSettings;
  policiesLoaded: boolean;
  isLiveFromFirestore: boolean;
  isProfileLiveFromFirestore: boolean;
  isUpiLiveFromFirestore: boolean;
  savePolicies: (
    next: GymFacilityPolicies,
    updatedByUid: string,
    updatedByName?: string
  ) => Promise<void>;
  saveBusinessProfile: (
    next: BusinessProfileSettings,
    updatedByUid: string,
    updatedByName?: string
  ) => Promise<void>;
}

const GymPoliciesContext = createContext<GymPoliciesContextValue | undefined>(undefined);

function readStoredPolicies(): GymFacilityPolicies | null {
  try {
    const raw = window.localStorage.getItem(POLICIES_STORAGE_KEY);
    if (raw) {
      return mergePoliciesFromSnapshot(JSON.parse(raw) as Record<string, unknown>);
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function readStoredBusinessProfile(): BusinessProfileSettings | null {
  try {
    const raw = window.localStorage.getItem(BUSINESS_PROFILE_STORAGE_KEY);
    if (raw) {
      return normalizeBusinessProfile(JSON.parse(raw) as Record<string, unknown>);
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function readStoredUpiConfig(): UpiPaymentSettings | null {
  try {
    const raw = window.localStorage.getItem(UPI_CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeUpiPaymentSettings(JSON.parse(raw) as Record<string, unknown>);
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function sanitizeHolidayClosures(raw: unknown): GymHolidayClosure[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 25)
    .map((item, idx) => ({
      id: String(item.id || `hol_${idx}_${Date.now()}`).slice(0, 64),
      dateIso: String(item.dateIso || '').trim().slice(0, 32),
      title: String(item.title || '').trim().slice(0, 100),
      note:
        typeof item.note === 'string' && item.note.trim()
          ? item.note.trim().slice(0, 240)
          : undefined,
    }))
    .filter((item) => item.dateIso && item.title);
}

function sanitizeSpecialHours(raw: unknown): GymSpecialHoursEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 25)
    .map((item, idx) => ({
      id: String(item.id || `sph_${idx}_${Date.now()}`).slice(0, 64),
      label: String(item.label || '').trim().slice(0, 100),
      dateOrRange: String(item.dateOrRange || '').trim().slice(0, 80),
      hours: String(item.hours || '').trim().slice(0, 80),
      note:
        typeof item.note === 'string' && item.note.trim()
          ? item.note.trim().slice(0, 240)
          : undefined,
    }))
    .filter((item) => item.label && item.hours);
}

function mergePoliciesFromSnapshot(raw: Record<string, unknown>): GymFacilityPolicies {
  const opHours = (raw.operatingHours as Record<string, unknown> | undefined) || {};
  const ladies = (raw.ladiesRestriction as Record<string, unknown> | undefined) || {};
  const clientApp = (raw.clientApp as Record<string, unknown> | undefined) || {};
  const floor = (raw.floorGuidelines as Record<string, unknown> | undefined) || {};

  const weeklyOperatingDays: WeekdayKey[] = Array.isArray(raw.weeklyOperatingDays)
    ? raw.weeklyOperatingDays
        .map((d) => String(d))
        .filter((d): d is WeekdayKey => (ALL_WEEKDAYS as string[]).includes(d))
    : DEFAULT_GYM_POLICIES.weeklyOperatingDays || [...ALL_WEEKDAYS];

  return {
    settingId: 'policies',
    rulesTitle:
      typeof raw.rulesTitle === 'string' && raw.rulesTitle.trim()
        ? raw.rulesTitle
        : DEFAULT_GYM_POLICIES.rulesTitle,
    rulesSubtitle:
      typeof raw.rulesSubtitle === 'string' && raw.rulesSubtitle.trim()
        ? raw.rulesSubtitle
        : DEFAULT_GYM_POLICIES.rulesSubtitle,
    operatingHours: {
      monday:
        typeof opHours.monday === 'string' && opHours.monday.trim()
          ? opHours.monday
          : DEFAULT_GYM_POLICIES.operatingHours.monday,
      tuesday:
        typeof opHours.tuesday === 'string' && opHours.tuesday.trim()
          ? opHours.tuesday
          : DEFAULT_GYM_POLICIES.operatingHours.tuesday,
      wednesday:
        typeof opHours.wednesday === 'string' && opHours.wednesday.trim()
          ? opHours.wednesday
          : DEFAULT_GYM_POLICIES.operatingHours.wednesday,
      thursday:
        typeof opHours.thursday === 'string' && opHours.thursday.trim()
          ? opHours.thursday
          : DEFAULT_GYM_POLICIES.operatingHours.thursday,
      friday:
        typeof opHours.friday === 'string' && opHours.friday.trim()
          ? opHours.friday
          : DEFAULT_GYM_POLICIES.operatingHours.friday,
      saturday:
        typeof opHours.saturday === 'string' && opHours.saturday.trim()
          ? opHours.saturday
          : DEFAULT_GYM_POLICIES.operatingHours.saturday,
      sunday:
        typeof opHours.sunday === 'string' && opHours.sunday.trim()
          ? opHours.sunday
          : DEFAULT_GYM_POLICIES.operatingHours.sunday,
    },
    defaultOpeningTime:
      typeof raw.defaultOpeningTime === 'string' && raw.defaultOpeningTime.trim()
        ? raw.defaultOpeningTime.trim().slice(0, 16)
        : DEFAULT_GYM_POLICIES.defaultOpeningTime,
    defaultClosingTime:
      typeof raw.defaultClosingTime === 'string' && raw.defaultClosingTime.trim()
        ? raw.defaultClosingTime.trim().slice(0, 16)
        : DEFAULT_GYM_POLICIES.defaultClosingTime,
    weeklyOperatingDays,
    holidayClosures: sanitizeHolidayClosures(raw.holidayClosures),
    specialHours: sanitizeSpecialHours(raw.specialHours),
    membershipRequirement:
      typeof raw.membershipRequirement === 'string' && raw.membershipRequirement.trim()
        ? raw.membershipRequirement
        : DEFAULT_GYM_POLICIES.membershipRequirement,
    cancellationPolicy:
      typeof raw.cancellationPolicy === 'string' && raw.cancellationPolicy.trim()
        ? raw.cancellationPolicy
        : DEFAULT_GYM_POLICIES.cancellationPolicy,
    attendanceRulesText:
      typeof raw.attendanceRulesText === 'string' && raw.attendanceRulesText.trim()
        ? raw.attendanceRulesText
        : DEFAULT_GYM_POLICIES.attendanceRulesText,
    memberInstructions:
      typeof raw.memberInstructions === 'string' && raw.memberInstructions.trim()
        ? raw.memberInstructions
        : DEFAULT_GYM_POLICIES.memberInstructions,
    generalFacilityInfo:
      typeof raw.generalFacilityInfo === 'string' && raw.generalFacilityInfo.trim()
        ? raw.generalFacilityInfo
        : DEFAULT_GYM_POLICIES.generalFacilityInfo,
    groupClassesList:
      Array.isArray(raw.groupClassesList) && raw.groupClassesList.length > 0
        ? raw.groupClassesList.map((item) => String(item).trim()).filter(Boolean).slice(0, 10)
        : DEFAULT_GYM_POLICIES.groupClassesList,
    ladiesRestriction: {
      enabled:
        typeof ladies.enabled === 'boolean'
          ? ladies.enabled
          : DEFAULT_GYM_POLICIES.ladiesRestriction.enabled,
      planIds: Array.isArray(ladies.planIds)
        ? ladies.planIds.map((id) => String(id).trim()).filter(Boolean).slice(0, 10)
        : DEFAULT_GYM_POLICIES.ladiesRestriction.planIds,
      title:
        typeof ladies.title === 'string' && ladies.title.trim()
          ? ladies.title
          : DEFAULT_GYM_POLICIES.ladiesRestriction.title,
      windowLabel:
        typeof ladies.windowLabel === 'string' && ladies.windowLabel.trim()
          ? ladies.windowLabel
          : DEFAULT_GYM_POLICIES.ladiesRestriction.windowLabel,
      startHour24:
        typeof ladies.startHour24 === 'number' && !Number.isNaN(ladies.startHour24)
          ? ladies.startHour24
          : DEFAULT_GYM_POLICIES.ladiesRestriction.startHour24,
      endHour24:
        typeof ladies.endHour24 === 'number' && !Number.isNaN(ladies.endHour24)
          ? ladies.endHour24
          : DEFAULT_GYM_POLICIES.ladiesRestriction.endHour24,
      summary:
        typeof ladies.summary === 'string' && ladies.summary.trim()
          ? ladies.summary
          : DEFAULT_GYM_POLICIES.ladiesRestriction.summary,
    },
    clientApp: {
      trackingNote:
        typeof clientApp.trackingNote === 'string' && clientApp.trackingNote.trim()
          ? clientApp.trackingNote
          : DEFAULT_GYM_POLICIES.clientApp.trackingNote,
      buttonLabel:
        typeof clientApp.buttonLabel === 'string' && clientApp.buttonLabel.trim()
          ? clientApp.buttonLabel
          : DEFAULT_GYM_POLICIES.clientApp.buttonLabel,
      downloadUrl:
        typeof clientApp.downloadUrl === 'string' && clientApp.downloadUrl.startsWith('https://')
          ? clientApp.downloadUrl
          : DEFAULT_GYM_POLICIES.clientApp.downloadUrl,
    },
    floorGuidelines: {
      title:
        typeof floor.title === 'string' && floor.title.trim()
          ? floor.title
          : DEFAULT_GYM_POLICIES.floorGuidelines.title,
      subtitle:
        typeof floor.subtitle === 'string' && floor.subtitle.trim()
          ? floor.subtitle
          : DEFAULT_GYM_POLICIES.floorGuidelines.subtitle,
      footwear:
        typeof floor.footwear === 'string' && floor.footwear.trim()
          ? floor.footwear
          : DEFAULT_GYM_POLICIES.floorGuidelines.footwear,
      hygiene:
        typeof floor.hygiene === 'string' && floor.hygiene.trim()
          ? floor.hygiene
          : DEFAULT_GYM_POLICIES.floorGuidelines.hygiene,
      equipment:
        typeof floor.equipment === 'string' && floor.equipment.trim()
          ? floor.equipment
          : DEFAULT_GYM_POLICIES.floorGuidelines.equipment,
      substances:
        typeof floor.substances === 'string' && floor.substances.trim()
          ? floor.substances
          : DEFAULT_GYM_POLICIES.floorGuidelines.substances,
    },
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    updatedByName: typeof raw.updatedByName === 'string' ? raw.updatedByName : undefined,
    updatedAtIso: typeof raw.updatedAtIso === 'string' ? raw.updatedAtIso : undefined,
  };
}

export const GymPoliciesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [policies, setPolicies] = useState<GymFacilityPolicies>(
    () => readStoredPolicies() ?? DEFAULT_GYM_POLICIES
  );
  const [businessProfile, setBusinessProfile] = useState<BusinessProfileSettings>(
    () => readStoredBusinessProfile() ?? DEFAULT_BUSINESS_PROFILE
  );
  const [upiConfig, setUpiConfig] = useState<UpiPaymentSettings>(
    () => readStoredUpiConfig() ?? DEFAULT_UPI_PAYMENT_SETTINGS
  );
  const [policiesLoaded, setPoliciesLoaded] = useState(false);
  const [isLiveFromFirestore, setIsLiveFromFirestore] = useState(false);
  const [isProfileLiveFromFirestore, setIsProfileLiveFromFirestore] = useState(false);
  const [isUpiLiveFromFirestore, setIsUpiLiveFromFirestore] = useState(false);

  useEffect(() => {
    const unsubPolicies = onSnapshot(
      doc(db, 'gymSettings', 'policies'),
      (snap) => {
        if (snap.exists()) {
          const merged = mergePoliciesFromSnapshot(snap.data() as Record<string, unknown>);
          setPolicies(merged);
          setIsLiveFromFirestore(true);
          try {
            window.localStorage.setItem(POLICIES_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // Ignore storage errors
          }
        } else {
          setPolicies(readStoredPolicies() ?? DEFAULT_GYM_POLICIES);
          setIsLiveFromFirestore(false);
        }
        setPoliciesLoaded(true);
      },
      () => {
        setPolicies(readStoredPolicies() ?? DEFAULT_GYM_POLICIES);
        setPoliciesLoaded(true);
      }
    );

    const unsubProfile = onSnapshot(
      doc(db, 'gymSettings', 'businessProfile'),
      (snap) => {
        if (snap.exists()) {
          const normalized = normalizeBusinessProfile(snap.data() as Record<string, unknown>);
          setBusinessProfile(normalized);
          setIsProfileLiveFromFirestore(true);
          try {
            window.localStorage.setItem(BUSINESS_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
          } catch {
            // Ignore storage errors
          }
        } else {
          setBusinessProfile(readStoredBusinessProfile() ?? DEFAULT_BUSINESS_PROFILE);
          setIsProfileLiveFromFirestore(false);
        }
      },
      () => {
        setBusinessProfile(readStoredBusinessProfile() ?? DEFAULT_BUSINESS_PROFILE);
      }
    );

    const unsubUpi = onSnapshot(
      doc(db, 'gymSettings', 'upiConfig'),
      (snap) => {
        if (snap.exists()) {
          const normalized = normalizeUpiPaymentSettings(snap.data() as Record<string, unknown>);
          setUpiConfig(normalized);
          setIsUpiLiveFromFirestore(true);
          try {
            window.localStorage.setItem(UPI_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
          } catch {
            // Ignore storage errors
          }
        } else {
          setUpiConfig({ ...DEFAULT_UPI_PAYMENT_SETTINGS });
          setIsUpiLiveFromFirestore(false);
        }
      },
      () => {
        setUpiConfig(readStoredUpiConfig() ?? DEFAULT_UPI_PAYMENT_SETTINGS);
      }
    );

    return () => {
      unsubPolicies();
      unsubProfile();
      unsubUpi();
    };
  }, []);

  const savePolicies = async (
    next: GymFacilityPolicies,
    updatedByUid: string,
    updatedByName?: string
  ) => {
    const nowIso = new Date().toISOString();
    const normalized = mergePoliciesFromSnapshot({
      ...(next as unknown as Record<string, unknown>),
      updatedBy: updatedByUid,
      updatedByName: updatedByName || next.updatedByName || 'Authorized Staff',
      updatedAtIso: nowIso,
    });
    setPolicies(normalized);
    try {
      window.localStorage.setItem(POLICIES_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage errors
    }

    if (!auth.currentUser) {
      return;
    }

    const payload: Record<string, unknown> = {
      settingId: 'policies',
      rulesTitle: normalized.rulesTitle.trim().slice(0, 120),
      rulesSubtitle: normalized.rulesSubtitle.trim().slice(0, 300),
      operatingHours: {
        monday: normalized.operatingHours.monday.trim().slice(0, 60),
        tuesday: normalized.operatingHours.tuesday.trim().slice(0, 60),
        wednesday: normalized.operatingHours.wednesday.trim().slice(0, 60),
        thursday: normalized.operatingHours.thursday.trim().slice(0, 60),
        friday: normalized.operatingHours.friday.trim().slice(0, 60),
        saturday: normalized.operatingHours.saturday.trim().slice(0, 60),
        sunday: normalized.operatingHours.sunday.trim().slice(0, 60),
      },
      defaultOpeningTime: (normalized.defaultOpeningTime || '06:00').slice(0, 16),
      defaultClosingTime: (normalized.defaultClosingTime || '23:00').slice(0, 16),
      weeklyOperatingDays: normalized.weeklyOperatingDays || [...ALL_WEEKDAYS],
      holidayClosures: (normalized.holidayClosures || []).map((item) => ({
        id: item.id,
        dateIso: item.dateIso,
        title: item.title,
        ...(item.note ? { note: item.note } : {}),
      })),
      specialHours: (normalized.specialHours || []).map((item) => ({
        id: item.id,
        label: item.label,
        dateOrRange: item.dateOrRange,
        hours: item.hours,
        ...(item.note ? { note: item.note } : {}),
      })),
      membershipRequirement: normalized.membershipRequirement.trim().slice(0, 600),
      cancellationPolicy: (normalized.cancellationPolicy || '').trim().slice(0, 1200),
      attendanceRulesText: (normalized.attendanceRulesText || '').trim().slice(0, 1200),
      memberInstructions: (normalized.memberInstructions || '').trim().slice(0, 1200),
      generalFacilityInfo: (normalized.generalFacilityInfo || '').trim().slice(0, 1200),
      groupClassesList: normalized.groupClassesList
        .map((c) => c.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 10),
      ladiesRestriction: {
        enabled: Boolean(normalized.ladiesRestriction.enabled),
        planIds: normalized.ladiesRestriction.planIds
          .map((id) => id.trim().slice(0, 64))
          .filter(Boolean)
          .slice(0, 10),
        title: normalized.ladiesRestriction.title.trim().slice(0, 120),
        windowLabel: normalized.ladiesRestriction.windowLabel.trim().slice(0, 80),
        startHour24: Number(normalized.ladiesRestriction.startHour24),
        endHour24: Number(normalized.ladiesRestriction.endHour24),
        summary: normalized.ladiesRestriction.summary.trim().slice(0, 600),
      },
      clientApp: {
        trackingNote: normalized.clientApp.trackingNote.trim().slice(0, 600),
        buttonLabel: normalized.clientApp.buttonLabel.trim().slice(0, 60),
        downloadUrl: normalized.clientApp.downloadUrl.trim().slice(0, 300),
      },
      floorGuidelines: {
        title: normalized.floorGuidelines.title.trim().slice(0, 120),
        subtitle: normalized.floorGuidelines.subtitle.trim().slice(0, 300),
        footwear: normalized.floorGuidelines.footwear.trim().slice(0, 1200),
        hygiene: normalized.floorGuidelines.hygiene.trim().slice(0, 1200),
        equipment: normalized.floorGuidelines.equipment.trim().slice(0, 1200),
        substances: normalized.floorGuidelines.substances.trim().slice(0, 1200),
      },
      updatedBy: updatedByUid,
      updatedByName: (updatedByName || normalized.updatedByName || 'Authorized Staff').slice(0, 80),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'gymSettings', 'policies'), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'gymSettings/policies');
    }
  };

  const saveBusinessProfile = async (
    next: BusinessProfileSettings,
    updatedByUid: string,
    updatedByName?: string
  ) => {
    const nowIso = new Date().toISOString();
    const normalized = normalizeBusinessProfile({
      ...next,
      updatedBy: updatedByUid,
      updatedByName: updatedByName || next.updatedByName || 'Owner',
      updatedAtIso: nowIso,
    });
    setBusinessProfile(normalized);
    try {
      window.localStorage.setItem(BUSINESS_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage errors
    }

    if (!auth.currentUser) {
      return;
    }

    const payload: Record<string, unknown> = {
      settingId: 'businessProfile',
      gymName: normalized.gymName,
      tagline: normalized.tagline,
      logoUrl: normalized.logoUrl,
      contactNumber: normalized.contactNumber,
      whatsappNumber: normalized.whatsappNumber || '',
      email: normalized.email,
      address: normalized.address,
      addressLandmark: normalized.addressLandmark || '',
      websiteUrl: normalized.websiteUrl || '',
      instagramHandle: normalized.instagramHandle || '',
      instagramUrl: normalized.instagramUrl || '',
      facebookUrl: normalized.facebookUrl || '',
      googleMapsUrl: normalized.googleMapsUrl || '',
      description: normalized.description,
      updatedBy: updatedByUid,
      updatedByName: (updatedByName || normalized.updatedByName || 'Owner').slice(0, 80),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'gymSettings', 'businessProfile'), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'gymSettings/businessProfile');
    }
  };

  return (
    <GymPoliciesContext.Provider
      value={{
        policies,
        businessProfile,
        upiConfig,
        policiesLoaded,
        isLiveFromFirestore,
        isProfileLiveFromFirestore,
        isUpiLiveFromFirestore,
        savePolicies,
        saveBusinessProfile,
      }}
    >
      {children}
    </GymPoliciesContext.Provider>
  );
};

export function useGymPolicies(): GymPoliciesContextValue {
  const ctx = useContext(GymPoliciesContext);
  if (!ctx) {
    throw new Error('useGymPolicies must be used inside GymPoliciesProvider');
  }
  return ctx;
}
