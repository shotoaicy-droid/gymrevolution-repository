/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from './firebase';

const IDB_NAME = 'gymrev_media_db';
const IDB_STORE = 'media_blobs';
const LOCAL_VIDEO_INDEX_KEY = 'gymrev_uploaded_videos_index';

export interface ParsedVideoSource {
  kind: 'empty' | 'youtube' | 'vimeo' | 'gdrive' | 'idb' | 'direct';
  label: string;
  originalUrl: string;
  embedUrl?: string;
  thumbnailUrl?: string;
}

export interface LocalVideoIndexEntry {
  mediaUrl: string;
  fileName: string;
  sizeBytes: number;
  thumbnailUrl?: string;
  createdAtIso: string;
}

export interface MediaUploadResult {
  mediaUrl: string;
  thumbnailUrl?: string;
  source: 'cloud' | 'local';
  fileName: string;
  sizeBytes: number;
}

function extractYouTubeId(rawUrl: string): { id: string; isShorts: boolean; startSec?: number } | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let id = '';
    let isShorts = false;

    if (host === 'youtu.be') {
      id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const pathParts = parsed.pathname.split('/').filter(Boolean);
      if (parsed.pathname === '/watch') {
        id = parsed.searchParams.get('v') || '';
      } else if (pathParts[0] === 'shorts' && pathParts[1]) {
        id = pathParts[1];
        isShorts = true;
      } else if ((pathParts[0] === 'embed' || pathParts[0] === 'live' || pathParts[0] === 'v') && pathParts[1]) {
        id = pathParts[1];
      }
    }

    if (!id || !/^[a-zA-Z0-9_-]{6,20}$/.test(id)) return null;

    const tParam = parsed.searchParams.get('t') || parsed.searchParams.get('start');
    let startSec: number | undefined;
    if (tParam) {
      const numeric = parseInt(tParam.replace(/s$/i, ''), 10);
      if (!Number.isNaN(numeric) && numeric > 0) {
        startSec = numeric;
      }
    }

    return { id, isShorts, startSec };
  } catch {
    return null;
  }
}

function extractVimeoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null;
    const match = parsed.pathname.match(/(\d{6,12})/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function extractGoogleDriveFileId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'drive.google.com') return null;
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) return fileMatch[1];
    const queryId = parsed.searchParams.get('id');
    return queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId) ? queryId : null;
  } catch {
    return null;
  }
}

export function parseVideoSource(rawInput?: string): ParsedVideoSource {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { kind: 'empty', label: 'No Video', originalUrl: '' };
  }

  if (trimmed.startsWith('idb://')) {
    return {
      kind: 'idb',
      label: 'Uploaded Device Video',
      originalUrl: trimmed,
    };
  }

  const yt = extractYouTubeId(trimmed);
  if (yt) {
    const querySuffix = yt.startSec ? `?start=${yt.startSec}&rel=0` : '?rel=0';
    return {
      kind: 'youtube',
      label: yt.isShorts ? 'YouTube Shorts' : 'YouTube',
      originalUrl: trimmed,
      embedUrl: `https://www.youtube.com/embed/${yt.id}${querySuffix}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg`,
    };
  }

  const vimeoId = extractVimeoId(trimmed);
  if (vimeoId) {
    return {
      kind: 'vimeo',
      label: 'Vimeo',
      originalUrl: trimmed,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
    };
  }

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return {
      kind: 'gdrive',
      label: 'Google Drive',
      originalUrl: trimmed,
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
    };
  }

  return {
    kind: 'direct',
    label: trimmed.startsWith('blob:') ? 'Local Recording' : 'Direct Video',
    originalUrl: trimmed,
  };
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open media store'));
  });
}

export async function saveMediaBlobToIdb(mediaKey: string, blob: Blob): Promise<void> {
  const idb = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, mediaKey);
    tx.oncomplete = () => {
      idb.close();
      resolve();
    };
    tx.onerror = () => {
      idb.close();
      reject(tx.error || new Error('Failed to save media blob'));
    };
  });
}

export async function getMediaBlobFromIdb(mediaKey: string): Promise<Blob | null> {
  const idb = await openMediaDb();
  return new Promise<Blob | null>((resolve) => {
    const tx = idb.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(mediaKey);
    req.onsuccess = () => {
      idb.close();
      resolve((req.result as Blob) || null);
    };
    req.onerror = () => {
      idb.close();
      resolve(null);
    };
  });
}

export function getLocalUploadedVideosIndex(): LocalVideoIndexEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_VIDEO_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalVideoIndexEntry[]) : [];
  } catch {
    return [];
  }
}

function pushLocalUploadedVideoIndex(entry: LocalVideoIndexEntry): void {
  try {
    const current = getLocalUploadedVideosIndex().filter((x) => x.mediaUrl !== entry.mediaUrl);
    const next = [entry, ...current].slice(0, 12);
    localStorage.setItem(LOCAL_VIDEO_INDEX_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function captureVideoThumbnailBlob(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };

    const failSafe = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(null);
      }
    }, 3500);

    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(1, (video.duration || 2) * 0.2);
      } catch {
        // Seek fallback ignored
      }
    };

    video.onseeked = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(failSafe);
      try {
        const w = Math.min(800, video.videoWidth || 640);
        const h = Math.round((w * (video.videoHeight || 360)) / (video.videoWidth || 640));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve(null);
          return;
        }
        ctx.drawImage(video, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            cleanup();
            resolve(blob);
          },
          'image/jpeg',
          0.78
        );
      } catch {
        cleanup();
        resolve(null);
      }
    };

    video.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(failSafe);
        cleanup();
        resolve(null);
      }
    };

    video.src = objectUrl;
  });
}

async function compressImageBlob(file: File, maxWidth = 1280): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => resolve(blob || file),
        'image/jpeg',
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

async function tryCloudStorageUpload(
  storagePath: string,
  blob: Blob,
  contentType: string,
  onProgress?: (pct: number) => void
): Promise<string | null> {
  if (!auth.currentUser) return null;

  return new Promise((resolve) => {
    let finished = false;
    let startedBytes = false;
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, blob, { contentType });

    // If cloud storage doesn't start uploading within 4.5s (e.g. Storage rules disabled/CORS), fall back gracefully
    const stallTimer = window.setTimeout(() => {
      if (!finished && !startedBytes) {
        finished = true;
        try {
          task.cancel();
        } catch {
          // Ignore cancel error
        }
        resolve(null);
      }
    }, 4500);

    task.on(
      'state_changed',
      (snap) => {
        if (snap.bytesTransferred > 0) {
          startedBytes = true;
        }
        if (snap.totalBytes > 0 && onProgress) {
          onProgress(Math.min(99, Math.round((snap.bytesTransferred / snap.totalBytes) * 100)));
        }
      },
      () => {
        if (!finished) {
          finished = true;
          window.clearTimeout(stallTimer);
          resolve(null);
        }
      },
      async () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(stallTimer);
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve(url);
        } catch {
          resolve(null);
        }
      }
    );
  });
}

export async function uploadVideoFromDevice(
  file: File,
  options?: {
    onProgress?: (pct: number) => void;
    onStage?: (stage: string) => void;
  }
): Promise<MediaUploadResult> {
  const maxBytes = 150 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('Please choose a video smaller than 150 MB.');
  }

  const ext = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'mp4';
  const id = `vid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const idbKey = `idb://${id}`;

  options?.onStage?.('Saving video...');
  options?.onProgress?.(15);

  await saveMediaBlobToIdb(idbKey, file);

  let thumbnailUrl: string | undefined;
  try {
    options?.onStage?.('Extracting preview frame...');
    const thumbBlob = await captureVideoThumbnailBlob(file);
    if (thumbBlob) {
      const thumbKey = `idb://img_${id}`;
      await saveMediaBlobToIdb(thumbKey, thumbBlob);
      thumbnailUrl = thumbKey;
    }
  } catch {
    // Non-fatal if browser cannot extract video frame
  }

  options?.onStage?.(auth.currentUser ? 'Uploading to cloud media...' : 'Finalizing local video...');
  options?.onProgress?.(40);

  const cloudUrl = await tryCloudStorageUpload(
    `gym-media/videos/${id}.${ext}`,
    file,
    file.type || 'video/mp4',
    (pct) => options?.onProgress?.(Math.max(40, pct))
  );

  const finalUrl = cloudUrl && cloudUrl.length <= 600 ? cloudUrl : idbKey;

  if (cloudUrl && thumbnailUrl?.startsWith('idb://')) {
    const thumbBlob = await getMediaBlobFromIdb(thumbnailUrl);
    if (thumbBlob) {
      const cloudThumb = await tryCloudStorageUpload(
        `gym-media/thumbnails/${id}.jpg`,
        thumbBlob,
        'image/jpeg'
      );
      if (cloudThumb && cloudThumb.length <= 600) {
        thumbnailUrl = cloudThumb;
      }
    }
  }

  options?.onProgress?.(100);

  pushLocalUploadedVideoIndex({
    mediaUrl: finalUrl,
    fileName: file.name,
    sizeBytes: file.size,
    thumbnailUrl,
    createdAtIso: new Date().toISOString(),
  });

  return {
    mediaUrl: finalUrl,
    thumbnailUrl,
    source: cloudUrl && cloudUrl.length <= 600 ? 'cloud' : 'local',
    fileName: file.name,
    sizeBytes: file.size,
  };
}

export interface ResourceUploadResult {
  mediaUrl: string;
  source: 'cloud' | 'local';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export async function uploadResourceFileFromDevice(
  file: File,
  options?: {
    visibility?: 'all' | 'specific' | 'group' | 'staff_only';
    onProgress?: (pct: number) => void;
  }
): Promise<ResourceUploadResult> {
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Please choose a resource file smaller than 25 MB.');
  }

  const safeBase = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'resource.pdf';
  const id = `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const idbKey = `idb://${id}`;
  const isImage = file.type.startsWith('image/');

  options?.onProgress?.(15);

  const blobToStore: Blob = isImage ? await compressImageBlob(file) : file;
  const mimeType = isImage
    ? 'image/jpeg'
    : file.type || (safeBase.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

  await saveMediaBlobToIdb(idbKey, blobToStore);
  options?.onProgress?.(45);

  const vis = options?.visibility || 'all';
  const cloudPath =
    vis === 'all'
      ? `gym-media/public-resources/${id}_${safeBase}`
      : `gym-media/restricted-resources/${vis}/${id}_${safeBase}`;

  const cloudUrl = await tryCloudStorageUpload(cloudPath, blobToStore, mimeType, (pct) =>
    options?.onProgress?.(Math.max(45, pct))
  );

  const finalUrl = cloudUrl && cloudUrl.length <= 600 ? cloudUrl : idbKey;
  options?.onProgress?.(100);

  return {
    mediaUrl: finalUrl,
    source: cloudUrl && cloudUrl.length <= 600 ? 'cloud' : 'local',
    fileName: file.name.slice(0, 160),
    mimeType: mimeType.slice(0, 120),
    sizeBytes: blobToStore.size,
  };
}

export function isSafeExternalUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function downloadMediaResource(
  rawUrl: string,
  suggestedFileName = 'gym-revolution-resource'
): Promise<boolean> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;

  if (trimmed.startsWith('idb://')) {
    const blob = await getMediaBlobFromIdb(trimmed);
    if (!blob) return false;
    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objUrl;
    link.download = suggestedFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    return true;
  }

  if (!isSafeExternalUrl(trimmed)) return false;

  const link = document.createElement('a');
  link.href = trimmed;
  link.download = suggestedFileName;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

export async function uploadImageFromDevice(
  file: File,
  options?: {
    onProgress?: (pct: number) => void;
    visibility?: 'all' | 'specific' | 'group' | 'staff_only';
  }
): Promise<MediaUploadResult> {
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Please choose an image smaller than 25 MB.');
  }

  const id = `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const idbKey = `idb://${id}`;
  options?.onProgress?.(20);

  const compressed = await compressImageBlob(file);
  await saveMediaBlobToIdb(idbKey, compressed);
  options?.onProgress?.(55);

  const vis = options?.visibility || 'all';
  const cloudPath =
    vis === 'all'
      ? `gym-media/images/${id}.jpg`
      : `gym-media/restricted-resources/${vis}/${id}.jpg`;

  const cloudUrl = await tryCloudStorageUpload(
    cloudPath,
    compressed,
    'image/jpeg',
    (pct) => options?.onProgress?.(Math.max(55, pct))
  );

  const finalUrl = cloudUrl && cloudUrl.length <= 600 ? cloudUrl : idbKey;
  options?.onProgress?.(100);

  return {
    mediaUrl: finalUrl,
    source: cloudUrl && cloudUrl.length <= 600 ? 'cloud' : 'local',
    fileName: file.name,
    sizeBytes: compressed.size,
  };
}

export interface WebsiteCloudMediaResult {
  mediaUrl: string;
  storagePath: string;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string;
  fileName: string;
  sizeBytes: number;
}

function uploadBlobStrictToCloud(
  storagePath: string,
  blob: Blob,
  contentType: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  if (!auth.currentUser) {
    return Promise.reject(new Error('Please sign in with an authorized Owner account before uploading media.'));
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let startedBytes = false;
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, blob, { contentType });

    const stallTimer = window.setTimeout(() => {
      if (!settled && !startedBytes) {
        settled = true;
        try {
          task.cancel();
        } catch {
          // Ignore cancel error
        }
        reject(
          new Error(
            'Cloud storage upload did not respond. Please verify Firebase Storage is enabled and Storage rules are deployed.'
          )
        );
      }
    }, 15000);

    task.on(
      'state_changed',
      (snap) => {
        if (snap.bytesTransferred > 0) {
          startedBytes = true;
        }
        if (snap.totalBytes > 0 && onProgress) {
          onProgress(Math.min(99, Math.round((snap.bytesTransferred / snap.totalBytes) * 100)));
        }
      },
      (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(stallTimer);
          const code = (err as { code?: string })?.code || '';
          if (code === 'storage/unauthorized' || code === 'storage/unauthenticated') {
            reject(
              new Error('Permission denied by Firebase Storage rules. Only authorized Owner accounts can upload website media.')
            );
          } else {
            reject(new Error(err?.message || 'Cloud media upload failed.'));
          }
        }
      },
      async () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(stallTimer);
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve(url);
        } catch (err) {
          reject(
            err instanceof Error
              ? err
              : new Error('Upload finished, but retrieving the public image URL failed.')
          );
        }
      }
    );
  });
}

export async function uploadWebsiteImageToCloud(
  file: File,
  options?: {
    onProgress?: (pct: number) => void;
    maxWidth?: number;
  }
): Promise<WebsiteCloudMediaResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 25 MB.');
  }
  if (!auth.currentUser) {
    throw new Error('Please sign in with your Owner account before uploading images.');
  }

  options?.onProgress?.(10);
  const compressed = await compressImageBlob(file, options?.maxWidth ?? 1920);
  const id = `webimg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const storagePath = `gym-media/images/${id}.jpg`;

  options?.onProgress?.(25);
  const mediaUrl = await uploadBlobStrictToCloud(storagePath, compressed, 'image/jpeg', (pct) =>
    options?.onProgress?.(Math.max(25, pct))
  );

  return {
    mediaUrl,
    storagePath,
    fileName: file.name,
    sizeBytes: compressed.size,
  };
}

export async function uploadWebsiteVideoToCloud(
  file: File,
  options?: {
    onProgress?: (pct: number) => void;
    onStage?: (stage: string) => void;
  }
): Promise<WebsiteCloudMediaResult> {
  if (!file.type.startsWith('video/')) {
    throw new Error('Please choose a valid video file (MP4, WebM, or MOV).');
  }
  if (file.size > 150 * 1024 * 1024) {
    throw new Error('Video file must be smaller than 150 MB.');
  }
  if (!auth.currentUser) {
    throw new Error('Please sign in with your Owner account before uploading videos.');
  }

  const ext = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'mp4';
  const id = `webvid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const storagePath = `gym-media/videos/${id}.${ext}`;

  options?.onStage?.('Generating preview frame...');
  options?.onProgress?.(10);

  let thumbnailUrl: string | undefined;
  let thumbnailStoragePath: string | undefined;
  try {
    const thumbBlob = await captureVideoThumbnailBlob(file);
    if (thumbBlob) {
      thumbnailStoragePath = `gym-media/thumbnails/${id}.jpg`;
      thumbnailUrl = await uploadBlobStrictToCloud(thumbnailStoragePath, thumbBlob, 'image/jpeg');
    }
  } catch {
    thumbnailStoragePath = undefined;
  }

  options?.onStage?.('Uploading video to cloud storage...');
  options?.onProgress?.(25);
  const mediaUrl = await uploadBlobStrictToCloud(
    storagePath,
    file,
    file.type || 'video/mp4',
    (pct) => options?.onProgress?.(Math.max(25, pct))
  );

  return {
    mediaUrl,
    storagePath,
    thumbnailUrl,
    thumbnailStoragePath,
    fileName: file.name,
    sizeBytes: file.size,
  };
}

export async function deleteWebsiteCloudMedia(storagePathOrUrl?: string): Promise<void> {
  if (!storagePathOrUrl) return;
  const trimmed = storagePathOrUrl.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('idb://')) return;
  if (!auth.currentUser) {
    throw new Error('Sign in with your Owner account to delete cloud media.');
  }
  const targetRef = ref(storage, trimmed);
  try {
    await deleteObject(targetRef);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'storage/object-not-found') return;
    throw err;
  }
}
