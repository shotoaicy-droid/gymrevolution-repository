import { deleteWebsiteCloudMedia } from './videoMedia';
import type { WebsiteContentBundle } from '../types/website';

const MEDIA_ID_REGEX = /^[a-zA-Z0-9_\-]{1,128}$/;

/**
 * Extracts a canonical managed media key (`websiteMedia/<id>` or `gym-media/...`)
 * from a URL or storage path. Returns null for local bundled assets, external URLs,
 * or empty strings so they are never mistakenly deleted.
 */
export function extractManagedMediaRef(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('websiteMedia/')) {
    const id = trimmed.slice('websiteMedia/'.length).split('?')[0].trim();
    return MEDIA_ID_REGEX.test(id) ? `websiteMedia/${id}` : null;
  }

  if (trimmed.startsWith('/api/media/')) {
    const id = trimmed.slice('/api/media/'.length).split('?')[0].split('#')[0].trim();
    return MEDIA_ID_REGEX.test(id) ? `websiteMedia/${id}` : null;
  }

  if (trimmed.startsWith('gym-media/')) {
    return trimmed;
  }

  if (trimmed.includes('/o/gym-media%2F')) {
    try {
      const parsed = new URL(trimmed);
      const match = parsed.pathname.match(/\/o\/(.+)$/);
      if (match?.[1]) {
        const decoded = decodeURIComponent(match[1]);
        if (decoded.startsWith('gym-media/')) {
          return decoded;
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Collects every managed cloud/Firestore media reference across the entire
 * WebsiteContentBundle (all homepage sections, sliders, cards, programs,
 * gallery items, testimonials, and about page).
 */
export function collectBundleMediaRefs(bundle?: WebsiteContentBundle | null): Set<string> {
  const refs = new Set<string>();
  if (!bundle) return refs;

  const add = (val?: string | null) => {
    const ref = extractManagedMediaRef(val);
    if (ref) refs.add(ref);
  };

  const s = bundle.sections;
  if (s) {
    add(s.hero?.backgroundStoragePath);
    add(s.hero?.backgroundImageUrl);

    add(s.about?.imageStoragePath);
    add(s.about?.imageUrl);
    for (const img of s.about?.images || []) {
      add(img?.storagePath);
      add(img?.imageUrl);
    }

    for (const item of s.facilities?.items || []) {
      add(item?.storagePath);
      add(item?.imageUrl);
    }

    for (const item of s.trainers?.items || []) {
      add(item?.storagePath);
      add(item?.imageUrl);
    }

    for (const item of s.classes?.items || []) {
      add(item?.storagePath);
      add(item?.imageUrl);
    }

    for (const item of s.offers?.items || []) {
      add(item?.storagePath);
      add(item?.imageUrl);
    }

    add(s.finalCta?.backgroundStoragePath);
    add(s.finalCta?.backgroundImageUrl);
  }

  for (const prog of bundle.programs || []) {
    add(prog?.storagePath);
    add(prog?.imageUrl);
  }

  for (const g of bundle.galleryItems || []) {
    add(g?.storagePath);
    add(g?.mediaUrl);
    add(g?.thumbnailStoragePath);
    add(g?.thumbnailUrl);
  }

  for (const t of bundle.testimonials || []) {
    add(t?.photoStoragePath);
    add(t?.photoUrl);
  }

  if (bundle.aboutPage) {
    add(bundle.aboutPage.environmentStoragePath);
    add(bundle.aboutPage.environmentImageUrl);
  }

  return refs;
}

/**
 * Erases every managed media reference in `candidates` that does NOT appear in `keepRefs`.
 * Safe against duplicates, missing objects, and network errors.
 */
export async function eraseUnreferencedWebsiteMedia(
  candidates: Iterable<string>,
  keepRefs: Set<string>
): Promise<{ deleted: string[]; failed: string[] }> {
  const uniqueToDelete = new Set<string>();
  for (const raw of candidates) {
    const ref = extractManagedMediaRef(raw);
    if (ref && !keepRefs.has(ref)) {
      uniqueToDelete.add(ref);
    }
  }

  const deleted: string[] = [];
  const failed: string[] = [];

  await Promise.all(
    Array.from(uniqueToDelete).map(async (ref) => {
      try {
        await deleteWebsiteCloudMedia(ref);
        deleted.push(ref);
      } catch {
        failed.push(ref);
      }
    })
  );

  return { deleted, failed };
}
