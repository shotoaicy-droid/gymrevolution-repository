import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import {
  DEFAULT_WEBSITE_CONTENT,
  DEFAULT_WEBSITE_VISIBILITY,
  WebsiteAdminDoc,
  WebsiteContentBundle,
  WebsitePublicDoc,
} from '../types/website';

const PUBLIC_CACHE_KEY = 'gymrev_website_public_cache_v1';

export function cloneWebsiteBundle(bundle: WebsiteContentBundle): WebsiteContentBundle {
  return JSON.parse(JSON.stringify(bundle)) as WebsiteContentBundle;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const cleaned: Record<string, unknown> = {};
    Object.keys(record).forEach((key) => {
      const val = record[key];
      if (val !== undefined) {
        cleaned[key] = stripUndefinedDeep(val);
      }
    });
    return cleaned as T;
  }
  return value;
}

export function normalizeWebsiteBundle(raw?: Partial<WebsiteContentBundle> | null): WebsiteContentBundle {
  const base = cloneWebsiteBundle(DEFAULT_WEBSITE_CONTENT);
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const vis = {
    ...DEFAULT_WEBSITE_VISIBILITY,
    ...(raw.sectionVisibility && typeof raw.sectionVisibility === 'object'
      ? raw.sectionVisibility
      : {}),
  };

  const s = raw.sections && typeof raw.sections === 'object' ? raw.sections : ({} as Partial<WebsiteContentBundle['sections']>);

  const mergedSections = {
    hero: { ...base.sections.hero, ...(s.hero || {}) },
    about: { ...base.sections.about, ...(s.about || {}) },
    facilities: { ...base.sections.facilities, ...(s.facilities || {}) },
    training: { ...base.sections.training, ...(s.training || {}) },
    trainers: { ...base.sections.trainers, ...(s.trainers || {}) },
    classes: { ...base.sections.classes, ...(s.classes || {}) },
    membership: { ...base.sections.membership, ...(s.membership || {}) },
    benefits: { ...base.sections.benefits, ...(s.benefits || {}) },
    offers: { ...base.sections.offers, ...(s.offers || {}) },
    testimonials: { ...base.sections.testimonials, ...(s.testimonials || {}) },
    gallery: { ...base.sections.gallery, ...(s.gallery || {}) },
    enquiryBanner: { ...base.sections.enquiryBanner, ...(s.enquiryBanner || {}) },
    faq: { ...base.sections.faq, ...(s.faq || {}) },
    contact: { ...base.sections.contact, ...(s.contact || {}) },
    location: { ...base.sections.location, ...(s.location || {}) },
    hours: { ...base.sections.hours, ...(s.hours || {}) },
    finalCta: { ...base.sections.finalCta, ...(s.finalCta || {}) },
  };

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : base.schemaVersion,
    sectionVisibility: vis,
    sections: mergedSections,
    programs: Array.isArray(raw.programs) ? raw.programs : base.programs,
    galleryItems: Array.isArray(raw.galleryItems) ? raw.galleryItems : base.galleryItems,
    testimonials: Array.isArray(raw.testimonials) ? raw.testimonials : base.testimonials,
    aboutPage: {
      ...base.aboutPage,
      ...(raw.aboutPage && typeof raw.aboutPage === 'object' ? raw.aboutPage : {}),
    },
  };
}

export function buildPublicWebsitePayload(bundle: WebsiteContentBundle): WebsiteContentBundle {
  const normalized = normalizeWebsiteBundle(bundle);
  return {
    ...normalized,
    programs: normalized.programs.filter((p) => p.visible !== false),
    galleryItems: normalized.galleryItems.filter((g) => g.visible !== false),
    testimonials: normalized.testimonials.filter((t) => t.status === 'published' && t.visible !== false),
  };
}

export function readCachedPublicWebsite(): {
  content: WebsiteContentBundle;
  lastPublishedAtIso?: string;
} {
  try {
    const raw = window.localStorage.getItem(PUBLIC_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        content?: Partial<WebsiteContentBundle>;
        lastPublishedAtIso?: string;
      };
      if (parsed && parsed.content) {
        return {
          content: normalizeWebsiteBundle(parsed.content),
          lastPublishedAtIso: parsed.lastPublishedAtIso,
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    content: cloneWebsiteBundle(DEFAULT_WEBSITE_CONTENT),
  };
}

export function cachePublicWebsite(content: WebsiteContentBundle, lastPublishedAtIso?: string): void {
  try {
    window.localStorage.setItem(
      PUBLIC_CACHE_KEY,
      JSON.stringify({
        content,
        lastPublishedAtIso,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function saveWebsiteDraftDoc(
  bundle: WebsiteContentBundle,
  staffUid: string,
  staffName: string,
  previousPublishedMeta?: { lastPublishedAtIso?: string; lastPublishedBy?: string }
): Promise<WebsiteAdminDoc> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeWebsiteBundle(bundle);
  const payload = stripUndefinedDeep({
    ...normalized,
    docId: 'draft' as const,
    status: 'draft' as const,
    hasUnpublishedChanges: true,
    lastUpdatedAtIso: nowIso,
    lastUpdatedBy: staffUid,
    lastUpdatedByName: staffName.slice(0, 80) || 'Owner',
    lastPublishedAtIso: previousPublishedMeta?.lastPublishedAtIso,
    lastPublishedBy: previousPublishedMeta?.lastPublishedBy,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'websiteAdmin', 'draft'), payload);

  return {
    ...normalized,
    docId: 'draft',
    status: 'draft',
    hasUnpublishedChanges: true,
    lastUpdatedAtIso: nowIso,
    lastUpdatedBy: staffUid,
    lastUpdatedByName: staffName,
    lastPublishedAtIso: previousPublishedMeta?.lastPublishedAtIso,
    lastPublishedBy: previousPublishedMeta?.lastPublishedBy,
  };
}

export async function publishWebsiteLiveDoc(
  bundle: WebsiteContentBundle,
  staffUid: string,
  staffName: string
): Promise<{ publicDoc: WebsitePublicDoc; adminDoc: WebsiteAdminDoc }> {
  const nowIso = new Date().toISOString();
  const normalizedDraft = normalizeWebsiteBundle(bundle);
  const publicBundle = buildPublicWebsitePayload(normalizedDraft);
  const cleanName = staffName.slice(0, 80) || 'Owner';

  // Atomic batch write: both websitePublic/live and websiteAdmin/draft commit together.
  // If any validation or network check fails, previous websitePublic/live stays completely untouched.
  const publicWritePayload = stripUndefinedDeep({
    ...publicBundle,
    docId: 'live' as const,
    status: 'published' as const,
    lastPublishedAtIso: nowIso,
    lastPublishedBy: staffUid,
    lastPublishedByName: cleanName,
    updatedAt: serverTimestamp(),
  });

  const adminWritePayload = stripUndefinedDeep({
    ...normalizedDraft,
    docId: 'draft' as const,
    status: 'published' as const,
    hasUnpublishedChanges: false,
    lastUpdatedAtIso: nowIso,
    lastUpdatedBy: staffUid,
    lastUpdatedByName: cleanName,
    lastPublishedAtIso: nowIso,
    lastPublishedBy: staffUid,
    updatedAt: serverTimestamp(),
  });

  const batch = writeBatch(db);
  batch.set(doc(db, 'websitePublic', 'live'), publicWritePayload);
  batch.set(doc(db, 'websiteAdmin', 'draft'), adminWritePayload);
  await batch.commit();
  cachePublicWebsite(publicBundle, nowIso);

  return {
    publicDoc: {
      ...publicBundle,
      docId: 'live',
      status: 'published',
      lastPublishedAtIso: nowIso,
      lastPublishedBy: staffUid,
      lastPublishedByName: cleanName,
    },
    adminDoc: {
      ...normalizedDraft,
      docId: 'draft',
      status: 'published',
      hasUnpublishedChanges: false,
      lastUpdatedAtIso: nowIso,
      lastUpdatedBy: staffUid,
      lastUpdatedByName: cleanName,
      lastPublishedAtIso: nowIso,
      lastPublishedBy: staffUid,
    },
  };
}

export async function resetWebsiteDraftToLiveDoc(
  publishedSnapshot: WebsiteContentBundle,
  staffUid: string,
  staffName: string,
  publishedMeta?: { lastPublishedAtIso?: string; lastPublishedBy?: string }
): Promise<WebsiteAdminDoc> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeWebsiteBundle(publishedSnapshot);
  const cleanName = staffName.slice(0, 80) || 'Owner';

  const adminWritePayload = stripUndefinedDeep({
    ...normalized,
    docId: 'draft' as const,
    status: 'published' as const,
    hasUnpublishedChanges: false,
    lastUpdatedAtIso: nowIso,
    lastUpdatedBy: staffUid,
    lastUpdatedByName: cleanName,
    lastPublishedAtIso: publishedMeta?.lastPublishedAtIso,
    lastPublishedBy: publishedMeta?.lastPublishedBy || staffUid,
    updatedAt: serverTimestamp(),
  });

  // Only updates websiteAdmin/draft; websitePublic/live stays completely untouched.
  await setDoc(doc(db, 'websiteAdmin', 'draft'), adminWritePayload);

  return {
    ...normalized,
    docId: 'draft',
    status: 'published',
    hasUnpublishedChanges: false,
    lastUpdatedAtIso: nowIso,
    lastUpdatedBy: staffUid,
    lastUpdatedByName: cleanName,
    lastPublishedAtIso: publishedMeta?.lastPublishedAtIso,
    lastPublishedBy: publishedMeta?.lastPublishedBy || staffUid,
  };
}

