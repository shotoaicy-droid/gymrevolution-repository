import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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
} from '../lib/websiteContentService';
import {
  DEFAULT_WEBSITE_CONTENT,
  WebsiteAdminDoc,
  WebsiteContentBundle,
  WebsitePublicDoc,
} from '../types/website';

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
  loading: boolean;
  saveDraft: (
    nextBundle: WebsiteContentBundle
  ) => Promise<{ success: boolean; error?: string }>;
  publishWebsite: (
    nextBundle?: WebsiteContentBundle
  ) => Promise<{ success: boolean; error?: string }>;
  discardDraftChanges: () => Promise<{ success: boolean; error?: string }>;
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

  const [loading, setLoading] = useState(true);
  const hasRemoteDraftDocRef = useRef(false);

  const canAccessOwnerDrafts = Boolean(
    user && isVerifiedUser && !isDemoOverride && staffRole === 'owner'
  );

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

  // 2. Owner-Only Draft Listener — NEVER attached for visitors, members, or non-owner staff
  useEffect(() => {
    if (!canAccessOwnerDrafts) {
      hasRemoteDraftDocRef.current = false;
      setDraftContent(cloneWebsiteBundle(publishedContent));
      setDraftMeta({
        hasRemoteDraftDoc: false,
        status: 'published',
        hasUnpublishedChanges: false,
        lastPublishedAtIso: publishedMeta.lastPublishedAtIso,
      });
      return undefined;
    }

    const unsub = onSnapshot(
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
            lastPublishedAtIso: data.lastPublishedAtIso || publishedMeta.lastPublishedAtIso,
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

    return () => unsub();
  }, [canAccessOwnerDrafts, publishedContent, publishedMeta.lastPublishedAtIso]);

  const saveDraft = useCallback(
    async (nextBundle: WebsiteContentBundle): Promise<{ success: boolean; error?: string }> => {
      if (!user || !isVerifiedUser || staffRole !== 'owner') {
        return {
          success: false,
          error: 'Only signed-in verified Owner accounts can save live website drafts.',
        };
      }
      if (isDemoOverride) {
        setDraftContent(normalizeWebsiteBundle(nextBundle));
        setDraftMeta((prev) => ({
          ...prev,
          status: 'draft',
          hasUnpublishedChanges: true,
          lastUpdatedAtIso: new Date().toISOString(),
        }));
        return { success: true };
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
    async (nextBundle?: WebsiteContentBundle): Promise<{ success: boolean; error?: string }> => {
      if (!user || !isVerifiedUser || staffRole !== 'owner') {
        return {
          success: false,
          error: 'Only signed-in verified Owner accounts can publish changes to the live website.',
        };
      }
      const sourceBundle = normalizeWebsiteBundle(nextBundle || draftContent || DEFAULT_WEBSITE_CONTENT);

      if (isDemoOverride) {
        setPublishedContent(sourceBundle);
        setDraftContent(sourceBundle);
        setDraftMeta((prev) => ({
          ...prev,
          status: 'published',
          hasUnpublishedChanges: false,
          lastPublishedAtIso: new Date().toISOString(),
        }));
        return { success: true };
      }

      try {
        const staffName = profile?.displayName || user.displayName || user.email || 'Owner';
        const { publicDoc, adminDoc } = await publishWebsiteLiveDoc(sourceBundle, user.uid, staffName);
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
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Unable to sync reverted draft to Firestore.',
      };
    }
  }, [publishedContent, canAccessOwnerDrafts, profile?.displayName, user, publishedMeta.lastPublishedAtIso]);

  return (
    <WebsiteContentContext.Provider
      value={{
        publishedContent,
        publishedMeta,
        draftContent,
        draftMeta,
        loading,
        saveDraft,
        publishWebsite,
        discardDraftChanges,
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
