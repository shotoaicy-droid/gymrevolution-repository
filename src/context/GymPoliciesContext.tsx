import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { DEFAULT_GYM_POLICIES } from '../data/gymPolicies';
import { OperationType, auth, db, handleFirestoreError } from '../lib/firebase';
import { GymFacilityPolicies } from '../types/platform';

const POLICIES_STORAGE_KEY = 'gymrev_facility_policies';

interface GymPoliciesContextValue {
  policies: GymFacilityPolicies;
  policiesLoaded: boolean;
  isLiveFromFirestore: boolean;
  savePolicies: (next: GymFacilityPolicies, updatedByUid: string) => Promise<void>;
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

function mergePoliciesFromSnapshot(raw: Record<string, unknown>): GymFacilityPolicies {
  const opHours = (raw.operatingHours as Record<string, unknown> | undefined) || {};
  const ladies = (raw.ladiesRestriction as Record<string, unknown> | undefined) || {};
  const clientApp = (raw.clientApp as Record<string, unknown> | undefined) || {};
  const floor = (raw.floorGuidelines as Record<string, unknown> | undefined) || {};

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
    membershipRequirement:
      typeof raw.membershipRequirement === 'string' && raw.membershipRequirement.trim()
        ? raw.membershipRequirement
        : DEFAULT_GYM_POLICIES.membershipRequirement,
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
  };
}

export const GymPoliciesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [policies, setPolicies] = useState<GymFacilityPolicies>(
    () => readStoredPolicies() ?? DEFAULT_GYM_POLICIES
  );
  const [policiesLoaded, setPoliciesLoaded] = useState(false);
  const [isLiveFromFirestore, setIsLiveFromFirestore] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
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
    return () => unsub();
  }, []);

  const savePolicies = async (next: GymFacilityPolicies, updatedByUid: string) => {
    const normalized = mergePoliciesFromSnapshot(next as unknown as Record<string, unknown>);
    setPolicies(normalized);
    try {
      window.localStorage.setItem(POLICIES_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage errors
    }

    if (!auth.currentUser) {
      return;
    }

    const payload = {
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
      membershipRequirement: normalized.membershipRequirement.trim().slice(0, 600),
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
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'gymSettings', 'policies'), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'gymSettings/policies');
    }
  };

  return (
    <GymPoliciesContext.Provider
      value={{
        policies,
        policiesLoaded,
        isLiveFromFirestore,
        savePolicies,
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
