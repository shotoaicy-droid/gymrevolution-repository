/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { ExtendedMembershipPlan } from '../data/membershipData';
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

export function managedPlanToExtendedPlan(
  m: ManagedMembershipPlan,
  _idx: number = 0
): ExtendedMembershipPlan {
  const isFemalePass = Boolean(m.ladiesRestrictedTiming || m.planId === 'plan-female-annual');
  const isAnnual = Boolean(
    m.planId === 'plan-annual' || m.tierName.toLowerCase().includes('annual')
  );

  const dur = (m.durationLabel || '').toLowerCase();
  const priceSuffix =
    dur.includes('year') || dur.includes('annual') || dur.includes('365')
      ? '/year'
      : dur.includes('month')
      ? '/mo'
      : '';

  return {
    id: m.planId,
    tierName: m.tierName,
    durationLabel: m.durationLabel,
    priceDisplay: m.priceDisplay,
    amountInr: typeof m.amountInr === 'number' ? m.amountInr : 0,
    billingNote: m.applicableConditions || m.description || m.durationLabel,
    highlighted: isAnnual,
    category: m.category || 'individual',
    termBadge: (m.durationLabel || 'MEMBERSHIP').toUpperCase(),
    tierLabel: isAnnual
      ? 'BEST VALUE'
      : m.category === 'group'
      ? 'GROUP PASS'
      : 'CLUB MEMBERSHIP',
    topBadge: isAnnual ? 'MOST POPULAR' : isFemalePass ? 'LIMITED PROMOTIONAL OFFER' : undefined,
    description: m.description || '',
    priceSubLabel: isAnnual
      ? 'ANNUAL COMMITMENT VALUE'
      : m.category === 'group'
      ? 'GROUP ACCESS TIER'
      : 'CLUB MEMBERSHIP',
    priceSuffix,
    peopleCovered: m.category === 'group' ? (m.planId === 'plan-group' ? 4 : 2) : 1,
    availabilityNote: m.ladiesRestrictedTiming
      ? m.restrictedWindowLabel || m.applicableConditions || 'Restricted timing apply'
      : m.applicableConditions,
    features:
      Array.isArray(m.features) && m.features.length > 0
        ? m.features
        : ['Full gym floor access', 'Floor staff guidance'],
    ctaLabel: 'Choose Plan',
    isSample: false,
  };
}

export function mergeManagedPlansWithDefaults(
  managedOverrides: ManagedMembershipPlan[],
  options?: { onlyPublicVisible?: boolean }
): ExtendedMembershipPlan[] {
  const onlyPublic = Boolean(options?.onlyPublicVisible);

  if (managedOverrides.length > 0) {
    return managedOverrides
      .filter((m) => m.active !== false && (!onlyPublic || m.publicVisible !== false))
      .sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100))
      .map((m, idx) => managedPlanToExtendedPlan(m, idx));
  }

  return [];
}

export interface UseManagedMembershipPlansResult {
  managedOverrides: ManagedMembershipPlan[];
  effectivePlans: ExtendedMembershipPlan[];
  loading: boolean;
  error: string | null;
}

export function useManagedMembershipPlans(options?: {
  onlyPublicVisible?: boolean;
}): UseManagedMembershipPlansResult {
  const [managedOverrides, setManagedOverrides] =
    useState<ManagedMembershipPlan[]>(readStoredManagedPlans);
  const [loading, setLoading] = useState<boolean>(() => readStoredManagedPlans().length === 0);
  const [error, setError] = useState<string | null>(null);
  const onlyPublicVisible = Boolean(options?.onlyPublicVisible);

  useEffect(() => {
    const handlePlansChange = (e: Event) => {
      const custom = e as CustomEvent<ManagedMembershipPlan[]>;
      if (Array.isArray(custom.detail)) {
        setManagedOverrides(custom.detail);
        setLoading(false);
      }
    };
    window.addEventListener(PLANS_CHANGE_EVENT, handlePlansChange);

    const unsub = onSnapshot(
      collection(db, 'membershipPlans'),
      (snap) => {
        const rows: ManagedMembershipPlan[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            planId: String(data.planId || d.id),
            tierName: String(data.tierName || 'Membership Plan'),
            durationLabel: String(data.durationLabel || ''),
            durationDays: typeof data.durationDays === 'number' ? data.durationDays : undefined,
            priceDisplay: String(data.priceDisplay || '₹0'),
            amountInr: typeof data.amountInr === 'number' ? data.amountInr : 0,
            category: data.category === 'group' ? 'group' : 'individual',
            description: String(data.description || ''),
            features: Array.isArray(data.features) ? data.features.map(String) : [],
            applicableConditions: data.applicableConditions
              ? String(data.applicableConditions)
              : undefined,
            ladiesRestrictedTiming: Boolean(data.ladiesRestrictedTiming),
            restrictedWindowLabel: data.restrictedWindowLabel
              ? String(data.restrictedWindowLabel)
              : undefined,
            active: data.active !== false,
            publicVisible: data.publicVisible !== false,
            sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : undefined,
            updatedAtIso: data.updatedAtIso ? String(data.updatedAtIso) : undefined,
          };
        });

        setManagedOverrides(rows);
        setLoading(false);
        setError(null);
        try {
          window.localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(rows));
        } catch {
          // Ignore storage write errors
        }
      },
      (err) => {
        console.error('Error fetching membership plans from Firestore:', err);
        setError('Unable to load live membership plans from server.');
        setLoading(false);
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

  return { managedOverrides, effectivePlans, loading, error };
}
