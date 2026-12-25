import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { db } from '../lib/firebase';
import {
  cachePublicWebsite,
  cloneWebsiteBundle,
  normalizeWebsiteBundle,
  publishWebsiteLiveDoc,
  readCachedPublicWebsite,
  resetWebsiteDraftToLiveDoc,
  saveWebsiteDraftDoc,
  subscribeWebsiteConfigVersions,
} from '../lib/websiteContentService';
import {
  collectBundleMediaRefs,
  eraseUnreferencedWebsiteMedia,
} from '../lib/websiteMediaCleanup';
import {
  DEFAULT_WEBSITE_CONTENT,
  WebsiteAdminDoc,
  WebsiteConfigVersionSnapshot,
  WebsiteContentBundle,
  WebsitePublicDoc,
} from '../types/website';

const OWNER_PREVIEW_STORAGE_KEY = 'gymrev_owner_draft_preview_v1';

interface WebsiteContentContextValue {
  publishedContent: WebsiteContentBundle;
  publishedMeta: {
    hasRemotePublishedDoc: boolean;
    lastPublishedAtIso?: string;
    lastPublishedByName?: string;
  };
  draftContent: WebsiteContentBundle;
  draftMeta: {
    hasRemoteDraftDoc: boolean;
    status: 'draft' | 'published';
    hasUnpublishedChanges: boolean;
    lastUpdatedAtIso?: string;
    lastUpdatedByName?: string;
    lastPublishedAtIso?: string;
  };
  activeContent: WebsiteContentBundle;
  ownerPreviewEnabled: boolean;
  canUseOwnerPreview: boolean;
  setOwnerPreviewEnabled: (enabled: boolean) => void;
  versionHistory: WebsiteConfigVersionSnapshot[];
  historyLoading: boolean;
  loading: boolean;
  saveDraft: (
    nextBundle: WebsiteContentBundle
  ) => Promise<{ success: boolean; error?: string }>;
  publishWebsite: (
    nextBundle?: WebsiteContentBundle,
    changeSummary?: string
  ) => Promise<{ success: boolean; error?: string }>;
  discardDraftChanges: () => Promise<{ success: boolean; error?: string }>;
  restoreVersionToDraft: (versionId: string) => Promise<{ success: boolean; error?: string }>;
}

const WebsiteContentContext = createContext<WebsiteContentContextValue | undefined>(undefined);

export const WebsiteContentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, staffRole, isVerifiedUser, isDemoOverride } = useAuth();
  const initialCache = readCachedPublicWebsite();

  const [publishedContent, setPublishedContent] = useState<WebsiteContentBundle>(initialCache.content);
  const [publishedMeta, setPublishedMeta] = useState<{
    hasRemotePublishedDoc: boolean;
    lastPublishedAtIso?: string;
    lastPublishedByName?: string;
  }>({
    hasRemotePublishedDoc: false,
    lastPublishedAtIso: initialCache.lastPublishedAtIso,
  });

  const [draftContent, setDraftContent] = useState<WebsiteContentBundle>(
    cloneWebsiteBundle(initialCache.content)
  );
  const [draftMeta, setDraftMeta] = useState<{
    hasRemoteDraftDoc: boolean;
    status: 'draft' | 'published';
    hasUnpublishedChanges: boolean;
    lastUpdatedAtIso?: string;
    lastUpdatedByName?: string;
    lastPublishedAtIso?: string;
  }>({
    hasRemoteDraftDoc: false,
    status: 'published',
    hasUnpublishedChanges: false,
    lastPublishedAtIso: initialCache.lastPublishedAtIso,
  });

  const [ownerPreviewEnabled, setOwnerPreviewEnabledState] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(OWNER_PREVIEW_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [versionHistory, setVersionHistory] = useState<WebsiteConfigVersionSnapshot[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const hasRemoteDraftDocRef = useRef(false);
  const publishedContentRef = useRef(publishedContent);
  const draftContentRef = useRef(draftContent);
  const publishedLastAtRef = useRef(publishedMeta.lastPublishedAtIso);
  publishedContentRef.current = publishedContent;
  draftContentRef.current = draftContent;
  publishedLastAtRef.current = publishedMeta.lastPublishedAtIso;

  const canAccessOwnerDrafts = Boolean(
    user && isVerifiedUser && !isDemoOverride && staffRole === 'owner'
  );
  const canUseOwnerPreview = Boolean(user && isVerifiedUser && staffRole === 'owner');

  const setOwnerPreviewEnabled = useCallback(
    (enabled: boolean) => {
      if (!canUseOwnerPreview) {
        setOwnerPreviewEnabledState(false);
        return;
      }
      setOwnerPreviewEnabledState(enabled);
      try {
        if (enabled) {
          window.sessionStorage.setItem(OWNER_PREVIEW_STORAGE_KEY, '1');
        } else {
          window.sessionStorage.removeItem(OWNER_PREVIEW_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }
    },
    [canUseOwnerPreview]
  );

  // Clear owner draft preview automatically if user signs out or switches away from verified owner
  useEffect(() => {
    if (!canUseOwnerPreview && ownerPreviewEnabled) {
      setOwnerPreviewEnabledState(false);
      try {
        window.sessionStorage.removeItem(OWNER_PREVIEW_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
  }, [canUseOwnerPreview, ownerPreviewEnabled]);

  // 1. Public Listener — readable by visitors, members, and staff
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'websitePublic', 'live'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<WebsitePublicDoc>;
          const normalized = normalizeWebsiteBundle(data);
          setPublishedContent(normalized);
          setPublishedMeta({
            hasRemotePublishedDoc: true,
            lastPublishedAtIso: data.lastPublishedAtIso,
            lastPublishedByName: data.lastPublishedByName,
          });
          cachePublicWebsite(normalized, data.lastPublishedAtIso);
          if (!hasRemoteDraftDocRef.current) {
            setDraftContent(cloneWebsiteBundle(normalized));
            setDraftMeta((prev) => ({
              ...prev,
              lastPublishedAtIso: data.lastPublishedAtIso || prev.lastPublishedAtIso,
            }));
          }
        } else {
          setPublishedMeta((prev) => ({ ...prev, hasRemotePublishedDoc: false }));
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // 2. Owner-Only Draft & Version History Listeners — NEVER attached for visitors, members, or non-owner staff
  useEffect(() => {
    if (!canAccessOwnerDrafts) {
      hasRemoteDraftDocRef.current = false;
      setDraftContent(cloneWebsiteBundle(publishedContentRef.current));
      setDraftMeta({
        hasRemoteDraftDoc: false,
        status: 'published',
        hasUnpublishedChanges: false,
        lastPublishedAtIso: publishedLastAtRef.current,
      });
      setVersionHistory([]);
      setHistoryLoading(false);
      return undefined;
    }

    const unsubDraft = onSnapshot(
      doc(db, 'websiteAdmin', 'draft'),
      (snap) => {
        if (snap.exists()) {
          hasRemoteDraftDocRef.current = true;
          const data = snap.data() as Partial<WebsiteAdminDoc>;
          const normalized = normalizeWebsiteBundle(data);
          setDraftContent(normalized);
          setDraftMeta({
            hasRemoteDraftDoc: true,
            status: data.status === 'draft' ? 'draft' : 'published',
            hasUnpublishedChanges: Boolean(data.hasUnpublishedChanges),
            lastUpdatedAtIso: data.lastUpdatedAtIso,
            lastUpdatedByName: data.lastUpdatedByName,
            lastPublishedAtIso: data.lastPublishedAtIso || publishedLastAtRef.current,
          });
        } else {
          hasRemoteDraftDocRef.current = false;
          setDraftMeta((prev) => ({
            ...prev,
            hasRemoteDraftDoc: false,
          }));
        }
      },
      () => {
        // Keep current local draft state on network error
      }
    );

    setHistoryLoading(true);
    const unsubVersions = subscribeWebsiteConfigVersions(
      (versions) => {
        setVersionHistory(versions);
        setHistoryLoading(false);
      },
      () => {
        setHistoryLoading(false);
      }
    );

    return () => {
      unsubDraft();
      unsubVersions();
    };
  }, [canAccessOwnerDrafts]);

  const saveDraft = useCallback(
    async (nextBundle: WebsiteContentBundle): Promise<{ success: boolean; error?: string }> => {
      if (isDemoOverride && staffRole === 'owner') {
        setDraftContent(normalizeWebsiteBundle(nextBundle));
        setDraftMeta((prev) => ({
          ...prev,
          status: 'draft',
          hasUnpublishedChanges: true,
          lastUpdatedAtIso: new Date().toISOString(),
        }));
        return { success: true };
      }
      if (!user || !isVerifiedUser || staffRole !== 'owner') {
        return {
          success: false,
          error: 'Only signed-in verified Owner accounts can save live website drafts.',
        };
      }

      try {
        const staffName = profile?.displayName || user.displayName || user.email || 'Owner';
        const saved = await saveWebsiteDraftDoc(nextBundle, user.uid, staffName, {
          lastPublishedAtIso: draftMeta.lastPublishedAtIso || publishedMeta.lastPublishedAtIso,
          lastPublishedBy: user.uid,
        });
        setDraftContent(normalizeWebsiteBundle(saved));
        setDraftMeta({
          hasRemoteDraftDoc: true,
          status: 'draft',
          hasUnpublishedChanges: true,
          lastUpdatedAtIso: saved.lastUpdatedAtIso,
          lastUpdatedByName: saved.lastUpdatedByName,
          lastPublishedAtIso: saved.lastPublishedAtIso,
        });
        return { success: true };
      } catch (err) {
        return {
          success: false,
          error:
            err instanceof Error
              ? err.message
              : 'Failed to save draft to Firestore. Previous live site remains untouched.',
        };
      }
    },
    [
      user,
      isVerifiedUser,
      staffRole,
      isDemoOverride,
      profile?.displayName,
      draftMeta.lastPublishedAtIso,
      publishedMeta.lastPublishedAtIso,
    ]
  );

  const publishWebsite = useCallback(
    async (
      nextBundle?: WebsiteContentBundle,
      changeSummary?: string
    ): Promise<{ success: boolean; error?: string }> => {
      const sourceBundle = normalizeWebsiteBundle(nextBundle || draftContent || DEFAULT_WEBSITE_CONTENT);

      if (isDemoOverride && staffRole === 'owner') {
        const nowIso = new Date().toISOString();
        setPublishedContent(sourceBundle);
        setDraftContent(sourceBundle);
        setPublishedMeta((prev) => ({
          ...prev,
          lastPublishedAtIso: nowIso,
        }));
        setDraftMeta((prev) => ({
          ...prev,
          status: 'published',
          hasUnpublishedChanges: false,
          lastPublishedAtIso: nowIso,
        }));
        cachePublicWebsite(sourceBundle, nowIso);
        return { success: true };
      }

      if (!user || !isVerifiedUser || staffRole !== 'owner') {
        return {
          success: false,
          error: 'Only signed-in verified Owner accounts can publish changes to the live website.',
        };
      }

      try {
        const previousRefs = new Set<string>([
          ...collectBundleMediaRefs(publishedContentRef.current),
          ...collectBundleMediaRefs(draftContentRef.current),
        ]);
        const staffName = profile?.displayName || user.displayName || user.email || 'Owner';
        const { publicDoc, adminDoc } = await publishWebsiteLiveDoc(
          sourceBundle,
          user.uid,
          staffName,
          changeSummary
        );
        const normalizedPublic = normalizeWebsiteBundle(publicDoc);
        const normalizedAdmin = normalizeWebsiteBundle(adminDoc);
        setPublishedContent(normalizedPublic);
        setPublishedMeta({
          hasRemotePublishedDoc: true,
          lastPublishedAtIso: publicDoc.lastPublishedAtIso,
          lastPublishedByName: publicDoc.lastPublishedByName,
        });
        setDraftContent(normalizedAdmin);
        setDraftMeta({
          hasRemoteDraftDoc: true,
          status: 'published',
          hasUnpublishedChanges: false,
          lastUpdatedAtIso: adminDoc.lastUpdatedAtIso,
          lastUpdatedByName: adminDoc.lastUpdatedByName,
          lastPublishedAtIso: adminDoc.lastPublishedAtIso,
        });
        const nextKeepRefs = new Set<string>([
          ...collectBundleMediaRefs(normalizedPublic),
          ...collectBundleMediaRefs(normalizedAdmin),
        ]);
        void eraseUnreferencedWebsiteMedia(previousRefs, nextKeepRefs);
        return { success: true };
      } catch (err) {
        return {
          success: false,
          error:
            err instanceof Error
              ? err.message
              : 'Failed to publish website updates. Previous published version remains live.',
        };
      }
    },
    [user, isVerifiedUser, staffRole, isDemoOverride, draftContent, profile?.displayName]
  );

  const discardDraftChanges = useCallback(async (): Promise<{ success: boolean; error?: string }> => {
    const reverted = cloneWebsiteBundle(publishedContent);
    setDraftContent(reverted);
    if (!canAccessOwnerDrafts || !user) {
      setDraftMeta((prev) => ({
        ...prev,
        status: 'published',
        hasUnpublishedChanges: false,
      }));
      return { success: true };
    }
    try {
      const discardedDraftRefs = collectBundleMediaRefs(draftContentRef.current);
      const liveKeepRefs = collectBundleMediaRefs(reverted);
      const staffName = profile?.displayName || user.displayName || user.email || 'Owner';
      const adminDoc = await resetWebsiteDraftToLiveDoc(reverted, user.uid, staffName, {
        lastPublishedAtIso: publishedMeta.lastPublishedAtIso,
        lastPublishedBy: user.uid,
      });
      setDraftMeta({
        hasRemoteDraftDoc: true,
        status: 'published',
        hasUnpublishedChanges: false,
        lastUpdatedAtIso: adminDoc.lastUpdatedAtIso,
        lastUpdatedByName: adminDoc.lastUpdatedByName,
        lastPublishedAtIso: publishedMeta.lastPublishedAtIso,
      });
      void eraseUnreferencedWebsiteMedia(discardedDraftRefs, liveKeepRefs);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Unable to sync reverted draft to Firestore.',
      };
    }
  }, [publishedContent, canAccessOwnerDrafts, profile?.displayName, user, publishedMeta.lastPublishedAtIso]);

  const restoreVersionToDraft = useCallback(
    async (versionId: string): Promise<{ success: boolean; error?: string }> => {
      if (!user || !isVerifiedUser || staffRole !== 'owner') {
        return {
          success: false,
          error: 'Only verified Owner accounts can restore published versions.',
        };
      }
      const target = versionHistory.find((v) => v.versionId === versionId);
      if (!target) {
        return { success: false, error: 'Selected configuration snapshot was not found.' };
      }
      return saveDraft(cloneWebsiteBundle(target.snapshot));
    },
    [user, isVerifiedUser, staffRole, versionHistory, saveDraft]
  );

  const activeContent = useMemo(
    () => (canUseOwnerPreview && ownerPreviewEnabled ? draftContent : publishedContent),
    [canUseOwnerPreview, ownerPreviewEnabled, draftContent, publishedContent]
  );

  return (
    <WebsiteContentContext.Provider
      value={{
        publishedContent,
        publishedMeta,
        draftContent,
        draftMeta,
        activeContent,
        ownerPreviewEnabled: canUseOwnerPreview && ownerPreviewEnabled,
        canUseOwnerPreview,
        setOwnerPreviewEnabled,
        versionHistory,
        historyLoading,
        loading,
        saveDraft,
        publishWebsite,
        discardDraftChanges,
        restoreVersionToDraft,
      }}
    >
      {children}
    </WebsiteContentContext.Provider>
  );
};

export function useWebsiteContent(): WebsiteContentContextValue {
  const ctx = useContext(WebsiteContentContext);
  if (!ctx) {
    throw new Error('useWebsiteContent must be used inside WebsiteContentProvider');
  }
  return ctx;
}
