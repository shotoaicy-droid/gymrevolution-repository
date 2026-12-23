import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_WEBSITE_CONTENT,
  DEFAULT_WEBSITE_VISIBILITY,
  normalizeGlobalSettings,
  WebsiteAdminDoc,
  WebsiteConfigVersionSnapshot,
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

  const s =
    raw.sections && typeof raw.sections === 'object'
      ? raw.sections
      : ({} as Partial<WebsiteContentBundle['sections']>);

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
    globalSettings: normalizeGlobalSettings(raw.globalSettings),
  };
}

export function buildPublicWebsitePayload(bundle: WebsiteContentBundle): WebsiteContentBundle {
  const normalized = normalizeWebsiteBundle(bundle);
  return {
    ...normalized,
    schemaVersion: 2,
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
  const normalized = normalizeWebsiteBundle({ ...bundle, schemaVersion: 2 });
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

  try {
    await setDoc(doc(db, 'websiteAdmin', 'draft'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'websiteAdmin/draft');
  }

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
  staffName: string,
  changeSummary?: string
): Promise<{
  publicDoc: WebsitePublicDoc;
  adminDoc: WebsiteAdminDoc;
  versionSnapshot: WebsiteConfigVersionSnapshot;
}> {
  const nowIso = new Date().toISOString();
  const normalizedDraft = normalizeWebsiteBundle({ ...bundle, schemaVersion: 2 });
  const publicBundle = buildPublicWebsitePayload(normalizedDraft);
  const cleanName = staffName.slice(0, 80) || 'Owner';
  const cleanSummary =
    changeSummary && changeSummary.trim()
      ? changeSummary.trim().slice(0, 180)
      : 'Published website content & global configuration update';
  const versionId = `ver_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // Atomic batch write: websitePublic/live, websiteAdmin/draft, and immutable audit snapshot commit together.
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

  const versionWritePayload = stripUndefinedDeep({
    versionId,
    publishedAtIso: nowIso,
    publishedByUid: staffUid,
    publishedByName: cleanName,
    changeSummary: cleanSummary,
    themePresetId: normalizedDraft.globalSettings.theme.presetId,
    primaryColor: normalizedDraft.globalSettings.theme.colors.primary,
    displayFont: normalizedDraft.globalSettings.theme.typography.displayFont,
    snapshot: normalizedDraft,
    createdAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'websitePublic', 'live'), publicWritePayload);
    batch.set(doc(db, 'websiteAdmin', 'draft'), adminWritePayload);
    batch.set(doc(db, 'websiteConfigVersions', versionId), versionWritePayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `websitePublic/live`);
  }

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
    versionSnapshot: {
      versionId,
      publishedAtIso: nowIso,
      publishedByUid: staffUid,
      publishedByName: cleanName,
      changeSummary: cleanSummary,
      themePresetId: normalizedDraft.globalSettings.theme.presetId,
      primaryColor: normalizedDraft.globalSettings.theme.colors.primary,
      displayFont: normalizedDraft.globalSettings.theme.typography.displayFont,
      snapshot: normalizedDraft,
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
  const normalized = normalizeWebsiteBundle({ ...publishedSnapshot, schemaVersion: 2 });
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

  try {
    await setDoc(doc(db, 'websiteAdmin', 'draft'), adminWritePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'websiteAdmin/draft');
  }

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

export function subscribeWebsiteConfigVersions(
  onVersions: (versions: WebsiteConfigVersionSnapshot[]) => void,
  onError?: (error: Error) => void
): () => void {
  const versionsQuery = query(
    collection(db, 'websiteConfigVersions'),
    orderBy('createdAt', 'desc'),
    limit(15)
  );

  return onSnapshot(
    versionsQuery,
    (snap) => {
      const items: WebsiteConfigVersionSnapshot[] = snap.docs.map((d) => {
        const data = d.data() as Partial<WebsiteConfigVersionSnapshot>;
        return {
          versionId: data.versionId || d.id,
          publishedAtIso: data.publishedAtIso || new Date().toISOString(),
          publishedByUid: data.publishedByUid || '',
          publishedByName: data.publishedByName || 'Owner',
          changeSummary: data.changeSummary || 'Published configuration snapshot',
          themePresetId: data.themePresetId || 'obsidian-crimson',
          primaryColor: data.primaryColor || '#DC2626',
          displayFont: data.displayFont || 'Oswald',
          snapshot: normalizeWebsiteBundle(data.snapshot),
        };
      });
      onVersions(items);
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error('Failed to load version history.'));
      }
    }
  );
}
