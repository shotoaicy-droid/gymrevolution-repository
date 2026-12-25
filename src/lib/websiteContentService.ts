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

  const asArray = <T,>(value: unknown, fallback: T[]): T[] =>
    Array.isArray(value) ? (value as T[]) : fallback;

  const mergedSections = {
    hero: {
      ...base.sections.hero,
      ...(s.hero || {}),
      standards: asArray(s.hero?.standards, base.sections.hero.standards),
    },
    about: {
      ...base.sections.about,
      ...(s.about || {}),
      images:
        Array.isArray(s.about?.images) && s.about.images.length > 0
          ? s.about.images.map((img) => {
              if (
                img?.id === 'abt_img_2' &&
                img.imageUrl === '/src/assets/images/program_strength_1795614767588.jpg'
              ) {
                return {
                  ...img,
                  imageUrl: '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (2).jpeg',
                  imageAlt: 'Strength athlete holding heavy dumbbells at GYM REVOLUTION',
                };
              }
              if (
                img?.id === 'abt_img_3' &&
                img.imageUrl === '/src/assets/images/facility_personal_training.jpg'
              ) {
                return {
                  ...img,
                  imageUrl: '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.16 AM (1).jpeg',
                  imageAlt: 'Be Strong and Train Hard at GYM REVOLUTION Nana Chiloda Ahmedabad',
                };
              }
              if (
                img?.id === 'abt_img_4' &&
                img.imageUrl === '/src/assets/images/muscle_building_floor_1795623790016.jpg'
              ) {
                return {
                  ...img,
                  imageUrl: '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.16 AM.jpeg',
                  imageAlt: 'Dedicated physique and strength workout inside GYM REVOLUTION',
                };
              }
              return img;
            })
          : base.sections.about.images,
      pillars: asArray(s.about?.pillars, base.sections.about.pillars),
    },
    facilities: {
      ...base.sections.facilities,
      ...(s.facilities || {}),
      items: asArray(s.facilities?.items, base.sections.facilities.items).map((fac) => {
        if (
          fac?.id === 'fac-6' &&
          fac.imageUrl === '/src/assets/images/facility_personal_training.jpg'
        ) {
          return {
            ...fac,
            imageUrl: '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (1).jpeg',
            imageAlt: 'Personal training and floor coaching at GYM REVOLUTION',
          };
        }
        return fac;
      }),
    },
    training: {
      ...base.sections.training,
      ...(s.training || {}),
      highlights: asArray(s.training?.highlights, base.sections.training.highlights),
    },
    trainers: {
      ...base.sections.trainers,
      ...(s.trainers || {}),
      items: asArray(s.trainers?.items, base.sections.trainers.items).map((trainer) => {
        if (
          (trainer?.id === 'trn-1' &&
            trainer.imageUrl === '/src/assets/images/trainer_portrait_1795614768836.jpg') ||
          (trainer?.id === 'trn-2' &&
            trainer.imageUrl === '/src/assets/images/program_conditioning_1795614768488.jpg') ||
          (trainer?.id === 'trn-3' &&
            trainer.imageUrl === '/src/assets/images/program_boxing_1795614768341.jpg') ||
          trainer?.imageUrl === '/src/assets/images/download.png'
        ) {
          return {
            ...trainer,
            imageUrl: '/assets/aistudio/download_066d851c.png',
          };
        }
        return trainer;
      }),
    },
    classes: {
      ...base.sections.classes,
      ...(s.classes || {}),
      items: asArray(s.classes?.items, base.sections.classes.items).map((cls) => {
        if (
          cls?.id === 'cls-home-1' &&
          typeof cls.imageUrl === 'string' &&
          (cls.imageUrl.includes('AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg') ||
            cls.imageUrl === '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM.jpeg')
        ) {
          return {
            ...cls,
            imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-25_at_8.17.15_AM_22a77231.jpeg',
            imageAlt: 'Zumba group class in studio at GYM REVOLUTION',
          };
        }
        return cls;
      }),
    },
    membership: { ...base.sections.membership, ...(s.membership || {}) },
    benefits: {
      ...base.sections.benefits,
      ...(s.benefits || {}),
      items: asArray(s.benefits?.items, base.sections.benefits.items),
    },
    offers: {
      ...base.sections.offers,
      ...(s.offers || {}),
      items: asArray(s.offers?.items, base.sections.offers.items).map((offer) => ({
        ...offer,
        features: Array.isArray(offer?.features) ? offer.features : [],
      })),
    },
    testimonials: { ...base.sections.testimonials, ...(s.testimonials || {}) },
    gallery: { ...base.sections.gallery, ...(s.gallery || {}) },
    enquiryBanner: { ...base.sections.enquiryBanner, ...(s.enquiryBanner || {}) },
    faq: {
      ...base.sections.faq,
      ...(s.faq || {}),
      items: asArray(s.faq?.items, base.sections.faq.items),
    },
    contact: { ...base.sections.contact, ...(s.contact || {}) },
    location: { ...base.sections.location, ...(s.location || {}) },
    hours: { ...base.sections.hours, ...(s.hours || {}) },
    finalCta: { ...base.sections.finalCta, ...(s.finalCta || {}) },
  };

  const rawAboutPage: Partial<WebsiteContentBundle['aboutPage']> =
    raw.aboutPage && typeof raw.aboutPage === 'object' ? raw.aboutPage : {};

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : base.schemaVersion,
    sectionVisibility: vis,
    sections: mergedSections,
    programs: Array.isArray(raw.programs) ? raw.programs : base.programs,
    galleryItems: Array.isArray(raw.galleryItems) ? raw.galleryItems : base.galleryItems,
    testimonials: Array.isArray(raw.testimonials) ? raw.testimonials : base.testimonials,
    aboutPage: {
      ...base.aboutPage,
      ...rawAboutPage,
      storyParagraphs: asArray(rawAboutPage.storyParagraphs, base.aboutPage.storyParagraphs),
      philosophyPoints: asArray(rawAboutPage.philosophyPoints, base.aboutPage.philosophyPoints),
      facilityZones: asArray(rawAboutPage.facilityZones, base.aboutPage.facilityZones),
      whyChoosePillars: asArray(rawAboutPage.whyChoosePillars, base.aboutPage.whyChoosePillars),
      equipmentOverview: asArray(rawAboutPage.equipmentOverview, base.aboutPage.equipmentOverview),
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
