/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { ExtendedMembershipPlan, MEMBERSHIP_PLANS } from '../data/membershipData';
import { db } from './firebase';
import { ManagedMembershipPlan } from '../types/platform';

export const PLANS_STORAGE_KEY = 'gymrev_membership_plans';
export const PLANS_CHANGE_EVENT = 'gymrev_membership_plans_changed';

export function readStoredManagedPlans(): ManagedMembershipPlan[] {
  try {
    const raw = window.localStorage.getItem(PLANS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as ManagedMembershipPlan[];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function mergeManagedPlansWithDefaults(
  managedOverrides: ManagedMembershipPlan[],
  options?: { onlyPublicVisible?: boolean }
): ExtendedMembershipPlan[] {
  const onlyPublic = Boolean(options?.onlyPublicVisible);

  const mergedDefaults: Array<{ plan: ExtendedMembershipPlan; sortOrder: number }> = MEMBERSHIP_PLANS.flatMap((base, idx) => {
    const override = managedOverrides.find((m) => m.planId === base.id);
    if (!override) return [{ plan: base, sortOrder: idx }];
    if (override.active === false) return [];
    if (onlyPublic && override.publicVisible === false) return [];
    return [
      {
        plan: {
          ...base,
          tierName: override.tierName || base.tierName,
          durationLabel: override.durationLabel || base.durationLabel,
          priceDisplay: override.priceDisplay || base.priceDisplay,
          amountInr: typeof override.amountInr === 'number' ? override.amountInr : base.amountInr,
          category: override.category || base.category,
          description: override.description || base.description,
          features:
            Array.isArray(override.features) && override.features.length > 0
              ? override.features
              : base.features,
          availabilityNote: override.ladiesRestrictedTiming
            ? override.restrictedWindowLabel || override.applicableConditions || base.availabilityNote
            : override.applicableConditions || base.availabilityNote,
        },
        sortOrder: typeof override.sortOrder === 'number' ? override.sortOrder : idx,
      },
    ];
  });

  const customPlans: Array<{ plan: ExtendedMembershipPlan; sortOrder: number }> = managedOverrides
    .filter(
      (m) =>
        m.active !== false &&
        (!onlyPublic || m.publicVisible !== false) &&
        !MEMBERSHIP_PLANS.some((b) => b.id === m.planId)
    )
    .map((m, idx) => ({
      plan: {
        id: m.planId,
        tierName: m.tierName,
        durationLabel: m.durationLabel,
        priceDisplay: m.priceDisplay,
        amountInr: m.amountInr,
        billingNote: m.applicableConditions || m.description || m.durationLabel,
        highlighted: false,
        category: m.category || 'individual',
        termBadge: m.durationLabel.toUpperCase(),
        tierLabel: m.category === 'group' ? 'GROUP PASS' : 'CLUB MEMBERSHIP',
        description: m.description,
        priceSubLabel: m.category === 'group' ? 'GROUP ACCESS TIER' : 'CLUB MEMBERSHIP',
        priceSuffix: '',
        peopleCovered: m.category === 'group' ? 2 : 1,
        availabilityNote: m.ladiesRestrictedTiming
          ? m.restrictedWindowLabel || m.applicableConditions
          : m.applicableConditions,
        features:
          m.features && m.features.length > 0
            ? m.features
            : ['Full gym floor access', 'Floor staff guidance'],
        ctaLabel: 'Choose Plan',
        isSample: false,
      },
      sortOrder: typeof m.sortOrder === 'number' ? m.sortOrder : 100 + idx,
    }));

  return [...mergedDefaults, ...customPlans]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((entry) => entry.plan);
}

export function useManagedMembershipPlans(options?: { onlyPublicVisible?: boolean }): {
  managedOverrides: ManagedMembershipPlan[];
  effectivePlans: ExtendedMembershipPlan[];
} {
  const [managedOverrides, setManagedOverrides] =
    useState<ManagedMembershipPlan[]>(readStoredManagedPlans);
  const onlyPublicVisible = Boolean(options?.onlyPublicVisible);

  useEffect(() => {
    const handlePlansChange = (e: Event) => {
      const custom = e as CustomEvent<ManagedMembershipPlan[]>;
      if (Array.isArray(custom.detail)) {
        setManagedOverrides(custom.detail);
      }
    };
    window.addEventListener(PLANS_CHANGE_EVENT, handlePlansChange);

    const unsub = onSnapshot(
      collection(db, 'membershipPlans'),
      (snap) => {
        if (snap.empty) return;
        const rows = snap.docs.map((d) => d.data() as ManagedMembershipPlan);
        setManagedOverrides(rows);
        try {
          window.localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(rows));
        } catch {
          // Ignore storage write errors
        }
      },
      () => {
        // Fall back gracefully to local stored plans & static defaults
      }
    );

    return () => {
      window.removeEventListener(PLANS_CHANGE_EVENT, handlePlansChange);
      unsub();
    };
  }, []);

  const effectivePlans = useMemo(
    () => mergeManagedPlansWithDefaults(managedOverrides, { onlyPublicVisible }),
    [managedOverrides, onlyPublicVisible]
  );

  return { managedOverrides, effectivePlans };
}
