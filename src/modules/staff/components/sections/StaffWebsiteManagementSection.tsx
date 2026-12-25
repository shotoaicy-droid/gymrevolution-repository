import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Dumbbell,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  MessageSquareQuote,
  Monitor,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Smartphone,
  Star,
  Tablet,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { CustomCheckbox } from '../../../../components/ui/CustomCheckbox';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { OPERATING_DAY_ROWS } from '../../../../data/gymPolicies';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { useRouter } from '../../../../context/RouterContext';
import { useWebsiteContent } from '../../../../context/WebsiteContentContext';
import {
  deleteWebsiteCloudMedia,
  uploadWebsiteImageToCloud,
  uploadWebsiteVideoToCloud,
} from '../../../../lib/videoMedia';
import { resolveWebsiteAssetUrl } from '../../../../lib/websiteAssets';
import { cloneWebsiteBundle } from '../../../../lib/websiteContentService';
import {
  BusinessProfileSettings,
  GalleryCategory,
  GymOperatingHoursMap,
} from '../../../../types/platform';
import {
  WEBSITE_SECTION_META,
  WebsiteContentBundle,
  WebsiteGalleryItem,
  WebsiteProgramItem,
  WebsiteSectionKey,
  WebsiteSectionsData,
  WebsiteTestimonialItem,
} from '../../../../types/website';
import {
  StitchHomeView,
  WebsiteContentShortcutTab,
} from '../../../visitor/components/stitch/StitchHomeView';
import { AboutPage } from '../../../visitor/pages/AboutPage';
import { ContactPage } from '../../../visitor/pages/ContactPage';
import { GalleryPage } from '../../../visitor/pages/GalleryPage';
import { MembershipPage } from '../../../visitor/pages/MembershipPage';
import { ProgramsPage } from '../../../visitor/pages/ProgramsPage';
import { SchedulePage } from '../../../visitor/pages/SchedulePage';
import { StaffPortalSharedProps } from '../../types/staffPortal';
import { AboutPageEditFocus, AboutPageEditorModal } from './AboutPageEditorModal';
import { WebsiteSectionEditorModal } from './WebsiteSectionEditorModal';

type EditorPreviewPage =
  | '/'
  | '/about'
  | '/programs'
  | '/membership'
  | '/schedule'
  | '/gallery'
  | '/contact';

const EDITOR_PUBLIC_PAGES: Array<{ route: EditorPreviewPage; label: string }> = [
  { route: '/', label: 'Home' },
  { route: '/about', label: 'About' },
  { route: '/programs', label: 'Programs' },
  { route: '/membership', label: 'Membership' },
  { route: '/schedule', label: 'Schedule' },
  { route: '/gallery', label: 'Gallery' },
  { route: '/contact', label: 'Contact' },
];

type WebsiteHubTab =
  | 'overview'
  | 'editor'
  | 'sections'
  | 'plans'
  | 'programs'
  | 'schedule'
  | 'gallery'
  | 'testimonials'
  | 'about_contact';

interface StaffWebsiteManagementSectionProps extends StaffPortalSharedProps {
  renderMembershipPlansTab: () => React.ReactNode;
  renderScheduleTab: () => React.ReactNode;
}

const GALLERY_CATEGORIES: Array<Exclude<GalleryCategory, 'All'>> = [
  'Gym Interior',
  'Equipment',
  'Training Sessions',
  'Group Classes',
  'Events',
];

const PROGRAM_CATEGORIES: WebsiteProgramItem['category'][] = [
  'Strength',
  'Conditioning',
  'Functional & Combat',
  'Personal Coaching',
];

function formatDateTimeLabel(iso?: string): string {
  if (!iso) return 'Not yet recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not yet recorded';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const StaffWebsiteManagementSection: React.FC<StaffWebsiteManagementSectionProps> = ({
  staffRole,
  currentStaffUid,
  currentStaffName,
  onSetStatus,
  onSetError,
  renderMembershipPlansTab,
  renderScheduleTab,
}) => {
  const { navigate } = useRouter();
  const {
    publishedContent,
    publishedMeta,
    draftContent,
    draftMeta,
    saveDraft,
    publishWebsite,
    discardDraftChanges,
  } = useWebsiteContent();
  const {
    policies,
    businessProfile,
    saveBusinessProfile,
    savePolicies,
  } = useGymPolicies();

  const [activeTab, setActiveTab] = useState<WebsiteHubTab>('overview');
  const [workingDraft, setWorkingDraft] = useState<WebsiteContentBundle>(() =>
    cloneWebsiteBundle(draftContent)
  );
  const [hasLocalEdits, setHasLocalEdits] = useState(false);

  // Publishing & Draft actions
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishingLive, setPublishingLive] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  // Visual Editor controls
  const [editorPreviewSource, setEditorPreviewSource] = useState<'draft' | 'published'>('draft');
  const [editorViewport, setEditorViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [editorPreviewPage, setEditorPreviewPage] = useState<EditorPreviewPage>('/');
  const [editingSectionKey, setEditingSectionKey] = useState<WebsiteSectionKey | null>(null);
  const [aboutModalFocus, setAboutModalFocus] = useState<AboutPageEditFocus | null>(null);

  // Programs CRUD modal state
  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<WebsiteProgramItem | null>(null);
  const [progTitle, setProgTitle] = useState('');
  const [progCategory, setProgCategory] = useState<WebsiteProgramItem['category']>('Strength');
  const [progSummary, setProgSummary] = useState('');
  const [progEquipmentFocus, setProgEquipmentFocus] = useState('');
  const [progTargetAudience, setProgTargetAudience] = useState('');
  const [progTag, setProgTag] = useState('');
  const [progImageUrl, setProgImageUrl] = useState('');
  const [progImageAlt, setProgImageAlt] = useState('');
  const [progStoragePath, setProgStoragePath] = useState<string | undefined>(undefined);
  const [progVisible, setProgVisible] = useState(true);
  const [progFeaturedOnHome, setProgFeaturedOnHome] = useState(true);
  const [progUploading, setProgUploading] = useState(false);
  const [progUploadProgress, setProgUploadProgress] = useState(0);
  const [progUploadError, setProgUploadError] = useState('');
  const progFileRef = useRef<HTMLInputElement | null>(null);
  const [progCategoryFilter, setProgCategoryFilter] = useState<
    'All' | WebsiteProgramItem['category']
  >('All');

  // Gallery state
  const [galleryTitle, setGalleryTitle] = useState('');
  const [galleryDescription, setGalleryDescription] = useState('');
  const [galleryCategory, setGalleryCategory] =
    useState<Exclude<GalleryCategory, 'All'>>('Gym Interior');
  const [galleryFeaturedWide, setGalleryFeaturedWide] = useState(false);
  const [galleryMediaType, setGalleryMediaType] = useState<'image' | 'video'>('image');
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [galleryUploadProgress, setGalleryUploadProgress] = useState(0);
  const [galleryUploadStage, setGalleryUploadStage] = useState('');
  const [galleryUploadError, setGalleryUploadError] = useState('');
  const galleryFileRef = useRef<HTMLInputElement | null>(null);
  const [editingGalleryItem, setEditingGalleryItem] = useState<WebsiteGalleryItem | null>(null);
  const [galleryItemToDelete, setGalleryItemToDelete] = useState<WebsiteGalleryItem | null>(null);
  const [galleryDeleteBusy, setGalleryDeleteBusy] = useState(false);
  const [galleryCategoryFilter, setGalleryCategoryFilter] = useState<GalleryCategory>('All');
  const [galleryVisibilityFilter, setGalleryVisibilityFilter] = useState<
    'all' | 'visible' | 'hidden'
  >('all');

  // Testimonials CRUD state
  const [testimonialModalOpen, setTestimonialModalOpen] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState<WebsiteTestimonialItem | null>(null);
  const [testName, setTestName] = useState('');
  const [testContext, setTestContext] = useState('');
  const [testQuote, setTestQuote] = useState('');
  const [testRating, setTestRating] = useState(5);
  const [testPhotoUrl, setTestPhotoUrl] = useState('');
  const [testPhotoStoragePath, setTestPhotoStoragePath] = useState<string | undefined>(undefined);
  const [testStatus, setTestStatus] = useState<'draft' | 'published'>('draft');
  const [testVisible, setTestVisible] = useState(true);
  const [testUploading, setTestUploading] = useState(false);
  const [testUploadError, setTestUploadError] = useState('');
  const testPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [testimonialStatusFilter, setTestimonialStatusFilter] = useState<
    'all' | 'published' | 'draft'
  >('all');

  // About & Contact synced Business Profile + Operating Hours
  const [profileForm, setProfileForm] = useState<BusinessProfileSettings>(businessProfile);
  const [hoursForm, setHoursForm] = useState<GymOperatingHoursMap>(
    policies.operatingHours
  );
  const [savingBusinessContact, setSavingBusinessContact] = useState(false);
  const aboutEnvFileRef = useRef<HTMLInputElement | null>(null);
  const [aboutEnvUploading, setAboutEnvUploading] = useState(false);
  const [aboutEnvUploadError, setAboutEnvUploadError] = useState('');

  useEffect(() => {
    if (!hasLocalEdits) {
      setWorkingDraft(cloneWebsiteBundle(draftContent));
    }
  }, [draftContent, hasLocalEdits]);

  useEffect(() => {
    setProfileForm(businessProfile);
  }, [businessProfile]);

  useEffect(() => {
    setHoursForm(policies.operatingHours);
  }, [policies.operatingHours]);

  // Strict Owner-only protection
  if (staffRole !== 'owner') {
    return (
      <div className="rounded-2xl border border-[#5C1A20] bg-[#160B0C] p-8 text-center space-y-3">
        <ShieldAlert className="h-10 w-10 text-[#EF4444] mx-auto" />
        <h2 className="font-display text-xl font-bold uppercase text-white">
          Owner Authorization Required
        </h2>
        <p className="text-xs text-[#D4B8BA] max-w-md mx-auto">
          Website Management, visual editing, and live website publishing are strictly restricted to authorized Owner accounts.
        </p>
      </div>
    );
  }

  const shouldReduceMotion = useReducedMotion();
  const updateDraftBundle = (updater: (prev: WebsiteContentBundle) => WebsiteContentBundle) => {
    setWorkingDraft((prev) => updater(prev));
    setHasLocalEdits(true);
  };

  const persistDraftNow = async (
    nextBundle: WebsiteContentBundle,
    successMsg: string
  ): Promise<boolean> => {
    setSavingDraft(true);
    try {
      const res = await saveDraft(nextBundle);
      if (!res.success) {
        onSetError(res.error || 'Unable to save website draft.');
        return false;
      }
      setWorkingDraft(cloneWebsiteBundle(nextBundle));
      setHasLocalEdits(false);
      onSetStatus(successMsg);
      return true;
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSaveDraftClick = async () => {
    await persistDraftNow(
      workingDraft,
      'Website changes saved to Owner Draft (not yet live to visitors).'
    );
  };

  const handleConfirmPublish = async () => {
    setPublishingLive(true);
    try {
      const res = await publishWebsite(workingDraft);
      if (!res.success) {
        onSetError(
          res.error || 'Publish failed. The previous live website remains untouched.'
        );
        return;
      }
      setHasLocalEdits(false);
      setPublishConfirmOpen(false);
      onSetStatus('Website changes published live to Gym Revolution public pages.');
    } finally {
      setPublishingLive(false);
    }
  };

  const handleConfirmDiscard = async () => {
    setSavingDraft(true);
    try {
      const res = await discardDraftChanges();
      if (!res.success) {
        onSetError(res.error || 'Unable to discard draft changes.');
        return;
      }
      setWorkingDraft(cloneWebsiteBundle(publishedContent));
      setHasLocalEdits(false);
      setDiscardConfirmOpen(false);
      onSetStatus('Reverted draft back to the currently published live website.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleToggleSectionVisibility = (key: WebsiteSectionKey) => {
    const currentlyVisible = workingDraft.sectionVisibility[key] !== false;
    updateDraftBundle((prev) => ({
      ...prev,
      sectionVisibility: {
        ...prev.sectionVisibility,
        [key]: !currentlyVisible,
      },
    }));
  };

  const handleApplySectionChange = <K extends WebsiteSectionKey>(
    key: K,
    nextSectionData: WebsiteSectionsData[K],
    nextVisible: boolean
  ) => {
    updateDraftBundle((prev) => ({
      ...prev,
      sectionVisibility: {
        ...prev.sectionVisibility,
        [key]: nextVisible,
      },
      sections: {
        ...prev.sections,
        [key]: nextSectionData,
      },
    }));
    onSetStatus('Section updated in working draft. Save Draft or Publish Live when ready.');
  };

  const handleApplyAboutPageChange = (nextAboutPage: WebsiteContentBundle['aboutPage']) => {
    updateDraftBundle((prev) => ({
      ...prev,
      aboutPage: nextAboutPage,
    }));
    onSetStatus('About & Facility details updated in working draft. Save Draft or Publish Live when ready.');
  };

  const handleNavigateEditorPage = (route: string) => {
    const valid = EDITOR_PUBLIC_PAGES.some((p) => p.route === route);
    if (valid) {
      setEditorPreviewPage(route as EditorPreviewPage);
    }
  };

  const handlePreviewClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement | null)?.closest('a');
    if (!anchor) return;
    const rawHref = anchor.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('tel:') || rawHref.startsWith('mailto:')) {
      return;
    }
    if (rawHref.startsWith('/')) {
      e.preventDefault();
      e.stopPropagation();
      const matched = EDITOR_PUBLIC_PAGES.find((pg) => pg.route === rawHref);
      if (matched) {
        setEditorPreviewPage(matched.route);
        setActiveTab('editor');
      } else {
        setEditorPreviewPage('/');
        setActiveTab('editor');
      }
    }
  };

  const handleShortcutTab = (tab: WebsiteContentShortcutTab) => {
    setActiveTab(tab);
  };

  // --- Programs CRUD handlers ---
  const openAddProgramModal = () => {
    setEditingProgram(null);
    setProgTitle('');
    setProgCategory('Strength');
    setProgSummary('');
    setProgEquipmentFocus('');
    setProgTargetAudience('All fitness levels');
    setProgTag('TRAINING TRACK');
    setProgImageUrl('');
    setProgImageAlt('');
    setProgStoragePath(undefined);
    setProgVisible(true);
    setProgFeaturedOnHome(true);
    setProgUploadError('');
    setProgramModalOpen(true);
  };

  const openEditProgramModal = (prog: WebsiteProgramItem) => {
    setEditingProgram(prog);
    setProgTitle(prog.title);
    setProgCategory(prog.category);
    setProgSummary(prog.summary);
    setProgEquipmentFocus(prog.equipmentFocus);
    setProgTargetAudience(prog.targetAudience);
    setProgTag(prog.tag || '');
    setProgImageUrl(prog.imageUrl);
    setProgImageAlt(prog.imageAlt);
    setProgStoragePath(prog.storagePath);
    setProgVisible(prog.visible !== false);
    setProgFeaturedOnHome(prog.featuredOnHome !== false);
    setProgUploadError('');
    setProgramModalOpen(true);
  };

  const handleProgramImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProgUploadError('');
    setProgUploading(true);
    setProgUploadProgress(5);
    try {
      const uploaded = await uploadWebsiteImageToCloud(file, {
        onProgress: (pct) => setProgUploadProgress(pct),
      });
      setProgImageUrl(uploaded.mediaUrl);
      setProgStoragePath(uploaded.storagePath);
      if (!progImageAlt.trim()) {
        setProgImageAlt(progTitle.trim() || file.name);
      }
    } catch (err) {
      setProgUploadError(err instanceof Error ? err.message : 'Program image upload failed.');
    } finally {
      setProgUploading(false);
    }
  };

  const handleSaveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progTitle.trim() || !progSummary.trim()) {
      onSetError('Program title and summary are required.');
      return;
    }
    const nextItem: WebsiteProgramItem = {
      id: editingProgram?.id || `prog_${Date.now().toString(36)}`,
      category: progCategory,
      title: progTitle.trim(),
      summary: progSummary.trim(),
      equipmentFocus: progEquipmentFocus.trim() || 'Gym Revolution floor equipment',
      targetAudience: progTargetAudience.trim() || 'All fitness levels',
      imageUrl: progImageUrl.trim() || '/src/assets/images/program_strength_1795614767588.jpg',
      imageAlt: progImageAlt.trim() || progTitle.trim(),
      storagePath: progStoragePath,
      icon: editingProgram?.icon || 'fitness_center',
      tag: progTag.trim() || 'GYM PROGRAM',
      visible: progVisible,
      featuredOnHome: progFeaturedOnHome,
    };

    const nextPrograms = editingProgram
      ? workingDraft.programs.map((p) => (p.id === editingProgram.id ? nextItem : p))
      : [...workingDraft.programs, nextItem];

    const nextBundle: WebsiteContentBundle = {
      ...workingDraft,
      programs: nextPrograms,
    };
    setProgramModalOpen(false);
    await persistDraftNow(nextBundle, `Saved program "${nextItem.title}" to website draft.`);
  };

  const isStoragePathReferencedElsewhere = (
    storagePath: string,
    exclude: { programId?: string; galleryId?: string; testimonialId?: string }
  ): boolean => {
    const target = storagePath.trim();
    if (!target) return true;
    const scanBundle = (bundle: WebsiteContentBundle, isPublished: boolean) => {
      for (const p of bundle.programs || []) {
        if (!isPublished && exclude.programId && p.id === exclude.programId) continue;
        if (p.storagePath === target) return true;
      }
      for (const g of bundle.galleryItems || []) {
        if (!isPublished && exclude.galleryId && g.id === exclude.galleryId) continue;
        if (g.storagePath === target || g.thumbnailStoragePath === target) return true;
      }
      for (const t of bundle.testimonials || []) {
        if (!isPublished && exclude.testimonialId && t.id === exclude.testimonialId) continue;
        if (t.photoStoragePath === target) return true;
      }
      return false;
    };
    return scanBundle(workingDraft, false) || scanBundle(publishedContent, true);
  };

  const handleDeleteProgram = async (prog: WebsiteProgramItem) => {
    const nextBundle: WebsiteContentBundle = {
      ...workingDraft,
      programs: workingDraft.programs.filter((p) => p.id !== prog.id),
    };
    if (
      prog.storagePath &&
      !isStoragePathReferencedElsewhere(prog.storagePath, { programId: prog.id })
    ) {
      void deleteWebsiteCloudMedia(prog.storagePath).catch(() => {});
    }
    await persistDraftNow(nextBundle, `Removed program "${prog.title}" from website draft.`);
  };

  // --- Gallery Cloud Upload & CRUD handlers ---
  const handleGalleryFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!galleryTitle.trim()) {
      setGalleryUploadError('Please enter a title for this photo or video before uploading.');
      return;
    }

    setGalleryUploadError('');
    setGalleryUploading(true);
    setGalleryUploadProgress(5);
    setGalleryUploadStage(
      galleryMediaType === 'video'
        ? 'Preparing cloud video upload...'
        : 'Compressing & uploading photo to cloud...'
    );

    try {
      const result =
        galleryMediaType === 'video'
          ? await uploadWebsiteVideoToCloud(file, {
              onProgress: (pct) => setGalleryUploadProgress(pct),
              onStage: (st) => setGalleryUploadStage(st),
            })
          : await uploadWebsiteImageToCloud(file, {
              onProgress: (pct) => setGalleryUploadProgress(pct),
            });

      const newItem: WebsiteGalleryItem = {
        id: `gal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        title: galleryTitle.trim(),
        description: galleryDescription.trim() || `${galleryCategory} highlight at Gym Revolution.`,
        category: galleryCategory,
        mediaType: galleryMediaType,
        mediaUrl: result.mediaUrl,
        storagePath: result.storagePath,
        thumbnailUrl: result.thumbnailUrl,
        thumbnailStoragePath: result.thumbnailStoragePath,
        featuredWide: galleryFeaturedWide,
        visible: true,
        createdAtIso: new Date().toISOString(),
      };

      const nextBundle: WebsiteContentBundle = {
        ...workingDraft,
        galleryItems: [newItem, ...workingDraft.galleryItems],
      };

      setGalleryTitle('');
      setGalleryDescription('');
      setGalleryFeaturedWide(false);
      await persistDraftNow(nextBundle, `Uploaded "${newItem.title}" to cloud gallery draft.`);
    } catch (err) {
      setGalleryUploadError(
        err instanceof Error ? err.message : 'Cloud media upload failed. Item was not saved.'
      );
    } finally {
      setGalleryUploading(false);
      setGalleryUploadStage('');
    }
  };

  const handleSaveEditedGalleryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGalleryItem) return;
    const nextBundle: WebsiteContentBundle = {
      ...workingDraft,
      galleryItems: workingDraft.galleryItems.map((g) =>
        g.id === editingGalleryItem.id ? editingGalleryItem : g
      ),
    };
    setEditingGalleryItem(null);
    await persistDraftNow(nextBundle, 'Updated gallery item details in website draft.');
  };

  const handleConfirmDeleteGalleryItem = async () => {
    if (!galleryItemToDelete) return;
    setGalleryDeleteBusy(true);
    try {
      const nextBundle: WebsiteContentBundle = {
        ...workingDraft,
        galleryItems: workingDraft.galleryItems.filter((g) => g.id !== galleryItemToDelete.id),
      };
      await persistDraftNow(
        nextBundle,
        `Deleted "${galleryItemToDelete.title}" from website draft.`
      );
      if (
        galleryItemToDelete.storagePath &&
        !isStoragePathReferencedElsewhere(galleryItemToDelete.storagePath, {
          galleryId: galleryItemToDelete.id,
        })
      ) {
        await deleteWebsiteCloudMedia(galleryItemToDelete.storagePath);
      }
      if (
        galleryItemToDelete.thumbnailStoragePath &&
        !isStoragePathReferencedElsewhere(galleryItemToDelete.thumbnailStoragePath, {
          galleryId: galleryItemToDelete.id,
        })
      ) {
        await deleteWebsiteCloudMedia(galleryItemToDelete.thumbnailStoragePath);
      }
      setGalleryItemToDelete(null);
    } catch (err) {
      onSetError(
        err instanceof Error ? err.message : 'Unable to delete gallery media from cloud storage.'
      );
    } finally {
      setGalleryDeleteBusy(false);
    }
  };

  // --- Testimonials CRUD handlers ---
  const openAddTestimonialModal = () => {
    setEditingTestimonial(null);
    setTestName('');
    setTestContext('');
    setTestQuote('');
    setTestRating(5);
    setTestPhotoUrl('');
    setTestPhotoStoragePath(undefined);
    setTestStatus('draft');
    setTestVisible(true);
    setTestUploadError('');
    setTestimonialModalOpen(true);
  };

  const openEditTestimonialModal = (item: WebsiteTestimonialItem) => {
    setEditingTestimonial(item);
    setTestName(item.memberName);
    setTestContext(item.contextLabel);
    setTestQuote(item.quote);
    setTestRating(item.rating);
    setTestPhotoUrl(item.photoUrl || '');
    setTestPhotoStoragePath(item.photoStoragePath);
    setTestStatus(item.status);
    setTestVisible(item.visible !== false);
    setTestUploadError('');
    setTestimonialModalOpen(true);
  };

  const handleTestimonialPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setTestUploadError('');
    setTestUploading(true);
    try {
      const uploaded = await uploadWebsiteImageToCloud(file, { maxWidth: 800 });
      setTestPhotoUrl(uploaded.mediaUrl);
      setTestPhotoStoragePath(uploaded.storagePath);
    } catch (err) {
      setTestUploadError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setTestUploading(false);
    }
  };

  const handleSaveTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim() || !testQuote.trim()) {
      onSetError('Member name and quote are required.');
      return;
    }
    const nextItem: WebsiteTestimonialItem = {
      id: editingTestimonial?.id || `tst_${Date.now().toString(36)}`,
      memberName: testName.trim(),
      contextLabel: testContext.trim() || 'Gym Revolution Member',
      quote: testQuote.trim(),
      rating: Math.max(1, Math.min(5, testRating)),
      photoUrl: testPhotoUrl.trim() || undefined,
      photoStoragePath: testPhotoStoragePath,
      status: testStatus,
      visible: testVisible,
      createdAtIso: editingTestimonial?.createdAtIso || new Date().toISOString(),
    };
    const nextTestimonials = editingTestimonial
      ? workingDraft.testimonials.map((t) => (t.id === editingTestimonial.id ? nextItem : t))
      : [nextItem, ...workingDraft.testimonials];
    const nextBundle: WebsiteContentBundle = {
      ...workingDraft,
      testimonials: nextTestimonials,
    };
    setTestimonialModalOpen(false);
    await persistDraftNow(nextBundle, `Saved testimonial for "${nextItem.memberName}" to draft.`);
  };

  const handleDeleteTestimonial = async (item: WebsiteTestimonialItem) => {
    if (
      item.photoStoragePath &&
      !isStoragePathReferencedElsewhere(item.photoStoragePath, { testimonialId: item.id })
    ) {
      void deleteWebsiteCloudMedia(item.photoStoragePath).catch(() => {});
    }
    const nextBundle: WebsiteContentBundle = {
      ...workingDraft,
      testimonials: workingDraft.testimonials.filter((t) => t.id !== item.id),
    };
    await persistDraftNow(nextBundle, `Removed testimonial from "${item.memberName}".`);
  };

  // --- About & Contact handlers ---
  const handleSaveBusinessAndHours = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = profileForm.gymName.trim();
    const cleanPhone = profileForm.contactNumber.trim();
    const cleanEmail = profileForm.email.trim();
    const cleanAddress = profileForm.address.trim();
    const cleanDescription = profileForm.description.trim();

    if (cleanName.length < 2) {
      onSetError('Gym business name must be at least 2 characters.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 7) {
      onSetError('Please enter a valid primary contact phone number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      onSetError('Please enter a valid business email address.');
      return;
    }
    if (cleanAddress.length < 5) {
      onSetError('Please provide the complete gym facility address.');
      return;
    }
    if (cleanDescription.length < 10) {
      onSetError('Please enter a gym description (minimum 10 characters).');
      return;
    }

    setSavingBusinessContact(true);
    try {
      await saveBusinessProfile(
        {
          ...profileForm,
          gymName: cleanName,
          contactNumber: cleanPhone,
          email: cleanEmail,
          address: cleanAddress,
          description: cleanDescription,
        },
        currentStaffUid,
        currentStaffName
      );
      await savePolicies(
        {
          ...policies,
          operatingHours: hoursForm,
        },
        currentStaffUid,
        currentStaffName
      );
      onSetStatus(
        'Saved gym description, contact details, social links, and opening hours across website & club settings.'
      );
    } catch (err) {
      onSetError(err instanceof Error ? err.message : 'Unable to save business contact settings.');
    } finally {
      setSavingBusinessContact(false);
    }
  };

  const handleAboutEnvImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAboutEnvUploadError('');
    setAboutEnvUploading(true);
    try {
      const uploaded = await uploadWebsiteImageToCloud(file);
      updateDraftBundle((prev) => ({
        ...prev,
        aboutPage: {
          ...prev.aboutPage,
          environmentImageUrl: uploaded.mediaUrl,
          environmentStoragePath: uploaded.storagePath,
        },
      }));
      onSetStatus('Uploaded About page facility image to working draft.');
    } catch (err) {
      setAboutEnvUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setAboutEnvUploading(false);
    }
  };

  const visibleSectionsCount = useMemo(
    () =>
      WEBSITE_SECTION_META.filter((m) => workingDraft.sectionVisibility[m.key] !== false).length,
    [workingDraft.sectionVisibility]
  );

  const publishedTestimonialsCount = useMemo(
    () =>
      workingDraft.testimonials.filter((t) => t.status === 'published' && t.visible !== false).length,
    [workingDraft.testimonials]
  );

  const filteredDraftPrograms = useMemo(() => {
    if (progCategoryFilter === 'All') return workingDraft.programs;
    return workingDraft.programs.filter((p) => p.category === progCategoryFilter);
  }, [workingDraft.programs, progCategoryFilter]);

  const filteredGalleryItems = useMemo(() => {
    return workingDraft.galleryItems.filter((item) => {
      const catMatch =
        galleryCategoryFilter === 'All' || item.category === galleryCategoryFilter;
      const isVisible = item.visible !== false;
      const visMatch =
        galleryVisibilityFilter === 'all' ||
        (galleryVisibilityFilter === 'visible' && isVisible) ||
        (galleryVisibilityFilter === 'hidden' && !isVisible);
      return catMatch && visMatch;
    });
  }, [workingDraft.galleryItems, galleryCategoryFilter, galleryVisibilityFilter]);

  const filteredTestimonials = useMemo(() => {
    return workingDraft.testimonials.filter((item) => {
      const isPublished = item.status === 'published' && item.visible !== false;
      if (testimonialStatusFilter === 'published') return isPublished;
      if (testimonialStatusFilter === 'draft') return !isPublished;
      return true;
    });
  }, [workingDraft.testimonials, testimonialStatusFilter]);

  const hasPendingToPublish = hasLocalEdits || draftMeta.hasUnpublishedChanges;

  const editorPreviewBundle =
    editorPreviewSource === 'draft' ? workingDraft : publishedContent;

  const TABS: Array<{
    id: WebsiteHubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'Website Overview', icon: Globe },
    { id: 'editor', label: 'Visual Website Editor', icon: Pencil },
    { id: 'sections', label: 'Homepage Sections', icon: Layers },
    { id: 'plans', label: 'Membership Plans', icon: Award },
    { id: 'programs', label: 'Programs', icon: Dumbbell },
    { id: 'schedule', label: 'Schedule', icon: Calendar },
    { id: 'gallery', label: 'Gallery', icon: ImageIcon },
    { id: 'testimonials', label: 'Testimonials', icon: MessageSquareQuote },
    { id: 'about_contact', label: 'About & Contact', icon: FileText },
  ];

  return (
    <div className="space-y-6">
      {/* Persistent Website Publishing & Status Control Bar */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Gym Revolution Public Website</span>
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#A3A3A3]">
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                  hasLocalEdits
                    ? 'border-[#4B3714] bg-[#1B1306] text-[#FCD34D]'
                    : draftMeta.hasUnpublishedChanges
                    ? 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                    : 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                }`}
              >
                {hasLocalEdits
                  ? 'Unsaved Working Edits'
                  : draftMeta.hasUnpublishedChanges
                  ? 'Draft Changes Pending Publish'
                  : 'Synced & Published Live'}
              </span>

              <span>
                Last Updated:{' '}
                <strong className="text-[#D4D4D4]">
                  {formatDateTimeLabel(draftMeta.lastUpdatedAtIso)}
                </strong>
              </span>
              <span>
                Last Published:{' '}
                <strong className="text-[#D4D4D4]">
                  {formatDateTimeLabel(publishedMeta.lastPublishedAtIso || draftMeta.lastPublishedAtIso)}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#404040] hover:text-white cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>View Live Website</span>
            </button>

            {hasPendingToPublish && (
              <button
                type="button"
                disabled={savingDraft || publishingLive}
                onClick={() => setDiscardConfirmOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#404040] hover:text-white cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Discard Draft</span>
              </button>
            )}

            <button
              type="button"
              disabled={savingDraft || publishingLive}
              onClick={() => void handleSaveDraftClick()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:border-[#404040] cursor-pointer disabled:opacity-50"
            >
              {savingDraft ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A3A3A3]" strokeWidth={1.75} />
              ) : (
                <Save className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
              )}
              <span>{savingDraft ? 'Saving Draft...' : 'Save as Draft'}</span>
            </button>

            <button
              type="button"
              disabled={publishingLive || savingDraft}
              onClick={() => setPublishConfirmOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Publish Live</span>
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#262626] pt-3">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#DC2626] text-white'
                    : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          1. WEBSITE OVERVIEW
      ====================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Publishing Status
              </p>
              <p className="font-display text-lg font-extrabold text-white mt-1">
                {publishedMeta.hasRemotePublishedDoc ? 'Live on Domain' : 'Default Baseline'}
              </p>
              <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                {hasPendingToPublish ? 'Draft updates awaiting publish' : 'Draft matches live site'}
              </p>
            </div>
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Visible Homepage Sections
              </p>
              <p className="font-display text-lg font-extrabold text-white mt-1 tabular-nums">
                {visibleSectionsCount} / {WEBSITE_SECTION_META.length}
              </p>
              <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                Toggle individually inside editor
              </p>
            </div>
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Gallery &amp; Programs
              </p>
              <p className="font-display text-lg font-extrabold text-white mt-1 tabular-nums">
                {workingDraft.galleryItems.length} Media &middot; {workingDraft.programs.length} Programs
              </p>
              <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                Cloud-backed images &amp; videos
              </p>
            </div>
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Published Testimonials
              </p>
              <p className="font-display text-lg font-extrabold text-white mt-1 tabular-nums">
                {publishedTestimonialsCount} Published
              </p>
              <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                {publishedTestimonialsCount === 0
                  ? 'Section stays hidden until published'
                  : 'Showing live in reviews block'}
              </p>
            </div>
          </div>

          {/* Live Homepage Preview Card + Shortcuts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Live Public Homepage Preview
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Showing the exact public Gym Revolution homepage currently visible to visitors.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#171717] px-3 text-[11px] font-semibold uppercase text-white hover:border-white cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#EF4444]" />
                    <span>View Live</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('editor')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 text-[11px] font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit Website</span>
                  </button>
                </div>
              </div>

              <div
                onClickCapture={handlePreviewClickCapture}
                className="relative h-[440px] w-full overflow-y-auto overflow-x-hidden rounded-xl border border-[#303030] bg-[#0A0A0C]"
              >
                <div className="origin-top-left scale-[0.72] w-[138.8%]">
                  <StitchHomeView
                    overrideContent={publishedContent}
                    editorMode={false}
                    onNavigateEditorPage={(route) => {
                      handleNavigateEditorPage(route);
                      setActiveTab('editor');
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="xl:col-span-5 rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Website Content Shortcuts
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Jump directly to any synced content area without duplicating existing club systems.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2.5">
                {[
                  {
                    tab: 'sections' as const,
                    title: 'Homepage Sections',
                    desc: 'Edit headings, descriptions, photos, CTAs & visibility for all 17 blocks.',
                    icon: Layers,
                  },
                  {
                    tab: 'plans' as const,
                    title: 'Membership Plans',
                    desc: 'Manage pricing, validity, conditions & public visibility flags.',
                    icon: Award,
                  },
                  {
                    tab: 'programs' as const,
                    title: 'Training Programs',
                    desc: 'Add/edit strength, conditioning & personal training cards.',
                    icon: Dumbbell,
                  },
                  {
                    tab: 'schedule' as const,
                    title: 'Group Class Schedule',
                    desc: 'Reuse live class batches & control public website visibility.',
                    icon: Calendar,
                  },
                  {
                    tab: 'gallery' as const,
                    title: 'Photo & Video Gallery',
                    desc: 'Upload gym photos & videos to cloud storage for live showcase.',
                    icon: ImageIcon,
                  },
                  {
                    tab: 'testimonials' as const,
                    title: 'Member Testimonials',
                    desc: 'Publish verified reviews from real Gym Revolution members.',
                    icon: MessageSquareQuote,
                  },
                  {
                    tab: 'about_contact' as const,
                    title: 'About, Hours & Contact',
                    desc: 'Edit About page story, phone, WhatsApp, email, Maps & timings.',
                    icon: MapPin,
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.tab}
                      type="button"
                      onClick={() => setActiveTab(card.tab)}
                      className="w-full text-left rounded-xl border border-[#303030] bg-[#101010] p-3.5 hover:border-[#DC2626] transition-colors flex items-start gap-3 cursor-pointer"
                    >
                      <div className="rounded-lg bg-[#222222] p-2 text-[#EF4444] shrink-0">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold uppercase text-white">
                          {card.title}
                        </p>
                        <p className="text-[11px] text-[#A3A3A3] mt-0.5 leading-snug">
                          {card.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          2. VISUAL WEBSITE EDITOR (ACTUAL EXISTING PUBLIC WEBSITE + PAGES)
      ====================================================================== */}
      {activeTab === 'editor' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Previewing:
                </span>
                <div className="inline-flex rounded-lg border border-[#303030] bg-[#101010] p-0.5">
                  <button
                    type="button"
                    onClick={() => setEditorPreviewSource('draft')}
                    className={`rounded-md px-3 py-1 text-[11px] font-semibold uppercase cursor-pointer ${
                      editorPreviewSource === 'draft'
                        ? 'bg-[#DC2626] text-white'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    Working Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorPreviewSource('published')}
                    className={`rounded-md px-3 py-1 text-[11px] font-semibold uppercase cursor-pointer ${
                      editorPreviewSource === 'published'
                        ? 'bg-[#DC2626] text-white'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    Published Live
                  </button>
                </div>
                <span className="text-[11px] text-[#A3A3A3]">
                  {editorPreviewSource === 'draft'
                    ? 'Draft edits preview only here until Published Live.'
                    : 'Showing exact content currently visible to public visitors.'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {editorPreviewPage === '/' ? (
                  <div className="w-56">
                    <CustomSelect
                      value=""
                      placeholder="Quick Edit Section..."
                      ariaLabel="Quick edit section"
                      align="right"
                      onChange={(val) => {
                        const key = val as WebsiteSectionKey;
                        if (key) {
                          setEditorPreviewSource('draft');
                          setEditingSectionKey(key);
                        }
                      }}
                      options={WEBSITE_SECTION_META.map((m) => ({
                        value: m.key,
                        label: `${m.label} (${workingDraft.sectionVisibility[m.key] === false ? 'Hidden' : 'Visible'})`,
                      }))}
                    />
                  </div>
                ) : editorPreviewPage === '/about' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditorPreviewSource('draft');
                      setAboutModalFocus('all');
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 text-xs font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit About Page Sections</span>
                  </button>
                ) : null}

                <div className="inline-flex rounded-lg border border-[#303030] bg-[#101010] p-0.5">
                  {(
                    [
                      { id: 'desktop', label: 'Desktop', icon: Monitor },
                      { id: 'tablet', label: 'Tablet', icon: Tablet },
                      { id: 'mobile', label: 'Mobile', icon: Smartphone },
                    ] as const
                  ).map((vp) => {
                    const Icon = vp.icon;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        onClick={() => setEditorViewport(vp.id)}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase cursor-pointer ${
                          editorViewport === vp.id
                            ? 'bg-[#222222] text-white'
                            : 'text-[#A3A3A3] hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{vp.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Public Page Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#303030] pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] mr-1">
                  Public Page:
                </span>
                {EDITOR_PUBLIC_PAGES.map((pg) => {
                  const active = editorPreviewPage === pg.route;
                  return (
                    <button
                      key={pg.route}
                      type="button"
                      onClick={() => setEditorPreviewPage(pg.route)}
                      className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#DC2626] text-white'
                          : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:text-white'
                      }`}
                    >
                      {pg.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => navigate(editorPreviewPage)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8] hover:text-white cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#EF4444]" />
                <span>Open Live Page ({editorPreviewPage})</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#303030] bg-[#070709] p-3 sm:p-5 flex justify-center overflow-x-auto">
            <div
              onClickCapture={handlePreviewClickCapture}
              className={`border border-[#303030] rounded-xl overflow-hidden bg-[#0A0A0C] shadow-2xl transition-all ${
                editorViewport === 'mobile'
                  ? 'w-[390px]'
                  : editorViewport === 'tablet'
                  ? 'w-[768px]'
                  : 'w-full'
              }`}
            >
              {/* Simulated Browser Website Header inside Preview */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202026] bg-[#101014] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs text-[#9E9E9E]">
                  <Globe className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span className="font-mono text-[11px] text-[#D4D4D4]">
                    gymrevolution.in{editorPreviewPage === '/' ? '' : editorPreviewPage}
                  </span>
                  <span className="rounded border border-[#2A2A32] bg-[#18181E] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#E5E5E5]">
                    {editorPreviewSource === 'draft' ? 'Draft Edit Mode' : 'Live Snapshot'}
                  </span>
                </div>
                <div className="hidden md:flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  {EDITOR_PUBLIC_PAGES.map((pg) => (
                    <button
                      key={pg.route}
                      type="button"
                      onClick={() => setEditorPreviewPage(pg.route)}
                      className={`hover:text-white cursor-pointer ${
                        editorPreviewPage === pg.route ? 'text-[#EF4444]' : ''
                      }`}
                    >
                      {pg.label}
                    </button>
                  ))}
                </div>
              </div>

              {editorPreviewPage === '/' && (
                <StitchHomeView
                  editorMode={editorPreviewSource === 'draft'}
                  overrideContent={editorPreviewBundle}
                  onEditSection={(key) => {
                    setEditorPreviewSource('draft');
                    setEditingSectionKey(key);
                  }}
                  onToggleSectionVisibility={(key) => handleToggleSectionVisibility(key)}
                  onOpenContentTab={handleShortcutTab}
                  onNavigateEditorPage={handleNavigateEditorPage}
                />
              )}

              {editorPreviewPage === '/about' && (
                <AboutPage
                  editorMode={editorPreviewSource === 'draft'}
                  overrideContent={editorPreviewBundle}
                  onEditAboutSection={(focus) => {
                    setEditorPreviewSource('draft');
                    setAboutModalFocus(focus);
                  }}
                  onOpenContentTab={handleShortcutTab}
                  onNavigateEditorPage={handleNavigateEditorPage}
                />
              )}

              {editorPreviewPage === '/programs' && (
                <ProgramsPage
                  editorMode={editorPreviewSource === 'draft'}
                  overrideContent={editorPreviewBundle}
                  onEditSection={(key) => {
                    setEditorPreviewSource('draft');
                    setEditingSectionKey(key);
                  }}
                  onEditAboutSection={(focus) => {
                    setEditorPreviewSource('draft');
                    setAboutModalFocus(focus);
                  }}
                  onOpenContentTab={handleShortcutTab}
                  onNavigateEditorPage={handleNavigateEditorPage}
                />
              )}

              {editorPreviewPage === '/membership' && (
                <MembershipPage
                  editorMode={editorPreviewSource === 'draft'}
                  onEditSection={(key) => {
                    setEditorPreviewSource('draft');
                    setEditingSectionKey(key);
                  }}
                  onOpenContentTab={handleShortcutTab}
                  onNavigateEditorPage={handleNavigateEditorPage}
                />
              )}

              {editorPreviewPage === '/schedule' && (
                <SchedulePage
                  editorMode={editorPreviewSource === 'draft'}
                  onEditSection={(key) => {
                    setEditorPreviewSource('draft');
                    setEditingSectionKey(key);
                  }}
                  onOpenContentTab={handleShortcutTab}
                  onNavigateEditorPage={handleNavigateEditorPage}
                />
              )}

              {editorPreviewPage === '/gallery' && (
                <GalleryPage
                  editorMode={editorPreviewSource === 'draft'}
                  overrideContent={editorPreviewBundle}
                  onEditSection={(key) => {
                    setEditorPreviewSource('draft');
                    setEditingSectionKey(key);
                  }}
                  onOpenContentTab={handleShortcutTab}
                />
              )}

              {editorPreviewPage === '/contact' && (
                <ContactPage
                  editorMode={editorPreviewSource === 'draft'}
                  onEditSection={(key) => {
                    setEditorPreviewSource('draft');
                    setEditingSectionKey(key);
                  }}
                  onOpenContentTab={handleShortcutTab}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          3. HOMEPAGE SECTIONS LIST
      ====================================================================== */}
      {activeTab === 'sections' && (
        <div className="rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-3">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Homepage Sections &amp; Visibility ({visibleSectionsCount} / {WEBSITE_SECTION_META.length} Active)
              </h3>
              <p className="text-xs text-[#A3A3A3]">
                Configure visibility and edit text, imagery, buttons, and lists for every homepage section.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 text-xs font-bold uppercase text-white cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Open Visual Editor</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {WEBSITE_SECTION_META.map((meta) => {
              const isVisible = workingDraft.sectionVisibility[meta.key] !== false;
              return (
                <div
                  key={meta.key}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                    isVisible
                      ? 'border-[#303030] bg-[#101010]'
                      : 'border-[#2B1518] bg-[#11090A] opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#A3A3A3]">#{meta.anchorId}</span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isVisible
                            ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                            : 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]'
                        }`}
                      >
                        {isVisible ? 'Visible' : 'Hidden'}
                      </span>
                    </div>
                    <h4 className="font-display text-base font-bold uppercase text-white mt-1.5">
                      {meta.label}
                    </h4>
                    <p className="text-[11px] text-[#A3A3A3] mt-1 leading-relaxed">
                      {meta.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 border-t border-[#303030] pt-3">
                    <button
                      type="button"
                      onClick={() => setEditingSectionKey(meta.key)}
                      className="inline-flex flex-1 h-8 items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] text-[11px] font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Edit Content</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSectionVisibility(meta.key)}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#303030] bg-[#181818] px-3 text-[11px] font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                    >
                      {isVisible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      <span>{isVisible ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          4. MEMBERSHIP PLANS (REUSES EXISTING PLANS CATALOG)
      ====================================================================== */}
      {activeTab === 'plans' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] px-4 py-3 text-xs text-[#BFDBFE]">
            Membership pricing, validity, public visibility flags, and display ordering below sync directly with both the public website and member enrollment checkout.
          </div>
          {renderMembershipPlansTab()}
        </div>
      )}

      {/* =====================================================================
          5. TRAINING PROGRAMS MANAGER
      ====================================================================== */}
      {activeTab === 'programs' && (
        <div className="rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-4">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white tabular-nums">
                Training Programs ({workingDraft.programs.length})
              </h3>
              <p className="text-xs text-[#A3A3A3]">
                Manage training tracks displayed on the public Homepage and /programs page.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddProgramModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Training Program</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['All', ...PROGRAM_CATEGORIES] as const).map((category) => {
              const count =
                category === 'All'
                  ? workingDraft.programs.length
                  : workingDraft.programs.filter((p) => p.category === category).length;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setProgCategoryFilter(category)}
                  className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide transition-colors cursor-pointer tabular-nums ${
                    progCategoryFilter === category
                      ? 'border-[#DC2626] bg-[#DC2626]/15 text-white'
                      : 'border-[#303030] bg-[#101010] text-[#9E9E9E] hover:text-white'
                  }`}
                >
                  {category} ({count})
                </button>
              );
            })}
          </div>

          {filteredDraftPrograms.length === 0 ? (
            <div className="rounded-xl border border-[#303030] bg-[#101010] p-8 text-center space-y-2.5">
              <Dumbbell className="h-8 w-8 text-[#525252] mx-auto" />
              <p className="text-sm font-semibold text-white">
                {workingDraft.programs.length === 0
                  ? 'No Training Programs Configured Yet'
                  : `No Programs in "${progCategoryFilter}"`}
              </p>
              <p className="text-xs text-[#A3A3A3] max-w-md mx-auto">
                {workingDraft.programs.length === 0
                  ? 'Add your first training track with description, equipment focus, and photography to showcase on the website.'
                  : 'Switch category filters or add a new program under this training discipline.'}
              </p>
              <div className="pt-1 flex items-center justify-center gap-2">
                {progCategoryFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setProgCategoryFilter('All')}
                    className="rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-2 text-[11px] font-semibold uppercase text-white cursor-pointer"
                  >
                    Show All Categories
                  </button>
                )}
                <button
                  type="button"
                  onClick={openAddProgramModal}
                  className="rounded-lg bg-[#DC2626] px-3.5 py-2 text-[11px] font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                >
                  Add Training Program
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredDraftPrograms.map((prog) => (
                <div
                  key={prog.id}
                  className={`rounded-xl border overflow-hidden flex flex-col justify-between ${
                    prog.visible !== false
                      ? 'border-[#303030] bg-[#101010]'
                      : 'border-[#3B181C] bg-[#110A0B] opacity-75'
                  }`}
                >
                  <div>
                    <div className="relative h-40 w-full bg-[#181818]">
                      <img
                        src={resolveWebsiteAssetUrl(prog.imageUrl)}
                        alt={prog.imageAlt}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span className="rounded bg-black/80 border border-white/15 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          {prog.category}
                        </span>
                        {prog.featuredOnHome && (
                          <span className="rounded bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            Home Featured
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="p-4 space-y-1.5">
                      <h4 className="font-display text-base font-bold uppercase text-white">
                        {prog.title}
                      </h4>
                      <p className="text-xs text-[#A3A3A3] line-clamp-3">{prog.summary}</p>
                      <p className="text-[11px] text-[#A3A3A3] pt-1">
                        <strong className="text-[#D4D4D4]">Equipment:</strong> {prog.equipmentFocus}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#1D1D1D] p-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextBundle: WebsiteContentBundle = {
                          ...workingDraft,
                          programs: workingDraft.programs.map((p) =>
                            p.id === prog.id ? { ...p, visible: p.visible === false } : p
                          ),
                        };
                        void persistDraftNow(
                          nextBundle,
                          `${prog.title} marked ${prog.visible === false ? 'visible' : 'hidden'}.`
                        );
                      }}
                      className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                        prog.visible !== false
                          ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                          : 'border-[#3A3A3A] bg-[#181818] text-[#9E9E9E]'
                      }`}
                    >
                      {prog.visible !== false ? (
                        <>
                          <Eye className="h-3 w-3" />
                          <span>Visible</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          <span>Hidden</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditProgramModal(prog)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3 text-[#EF4444]" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProgram(prog)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#3E1A1E] bg-[#1C0A0D] px-2.5 text-[10px] font-semibold uppercase text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          6. SCHEDULE MANAGER (REUSES EXISTING CLASS SCHEDULE)
      ====================================================================== */}
      {activeTab === 'schedule' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] px-4 py-3 text-xs text-[#BFDBFE]">
            Class batches below power both the member booking portal and the public /schedule page. Use &quot;Show Live / Hide Live&quot; on any session to control public visibility.
          </div>
          {renderScheduleTab()}
        </div>
      )}

      {/* =====================================================================
          7. GALLERY MANAGER (STRICT CLOUD STORAGE UPLOAD + DELETE)
      ====================================================================== */}
      {activeTab === 'gallery' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <Upload className="h-4 w-4 text-[#EF4444]" />
                <span>Upload Real Gym Photos &amp; Videos (Cloud Storage)</span>
              </h3>
              <p className="text-xs text-[#A3A3A3] mt-0.5">
                All gallery items upload securely to Firebase Storage and sync to the public gallery &amp; homepage showcase once published.
              </p>
            </div>

            {galleryUploadError && (
              <div className="rounded-xl border border-[#7F1D1D] bg-[#240B0E] p-3 text-xs text-[#FCA5A5] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" />
                <span>{galleryUploadError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Title <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  type="text"
                  value={galleryTitle}
                  onChange={(e) => setGalleryTitle(e.target.value)}
                  placeholder="e.g. Heavy Squats & Plate Rack Area"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Facility Zone Category
                </label>
                <CustomSelect
                  value={galleryCategory}
                  onChange={(val) =>
                    setGalleryCategory(val as Exclude<GalleryCategory, 'All'>)
                  }
                  ariaLabel="Facility zone category"
                  options={GALLERY_CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Media Format
                </label>
                <div className="grid grid-cols-2 gap-2 h-10">
                  <button
                    type="button"
                    onClick={() => setGalleryMediaType('image')}
                    className={`rounded-lg border font-semibold uppercase flex items-center justify-center gap-1.5 cursor-pointer ${
                      galleryMediaType === 'image'
                        ? 'border-[#DC2626] bg-[#DC2626]/15 text-white'
                        : 'border-[#303030] bg-[#101010] text-[#A3A3A3]'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryMediaType('video')}
                    className={`rounded-lg border font-semibold uppercase flex items-center justify-center gap-1.5 cursor-pointer ${
                      galleryMediaType === 'video'
                        ? 'border-[#DC2626] bg-[#DC2626]/15 text-white'
                        : 'border-[#303030] bg-[#101010] text-[#A3A3A3]'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" /> Video
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs items-end">
              <div className="md:col-span-2">
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Caption / Description (Optional)
                </label>
                <input
                  type="text"
                  value={galleryDescription}
                  onChange={(e) => setGalleryDescription(e.target.value)}
                  placeholder="Describe the workout zone or class atmosphere..."
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div className="flex items-center h-9 rounded-lg border border-[#262626] bg-[#121212] px-3">
                <CustomCheckbox
                  checked={galleryFeaturedWide}
                  onChange={setGalleryFeaturedWide}
                  label={<span className="text-xs text-[#D4D4D4]">Wide Feature Card on Homepage</span>}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <input
                ref={galleryFileRef}
                type="file"
                accept={galleryMediaType === 'video' ? 'video/*' : 'image/*'}
                onChange={handleGalleryFileUpload}
                className="hidden"
              />
              {galleryUploading ? (
                <div className="flex items-center gap-3 text-xs text-white">
                  <Loader2 className="h-4 w-4 animate-spin text-[#EF4444]" />
                  <span>
                    {galleryUploadStage || 'Uploading...'} ({galleryUploadProgress}%)
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-[#A3A3A3]">
                  Photos up to 25 MB (auto-compressed) &middot; Videos up to 150 MB (MP4/WebM)
                </span>
              )}

              <button
                type="button"
                disabled={galleryUploading}
                onClick={() => {
                  if (!galleryTitle.trim()) {
                    setGalleryUploadError('Please enter a title before selecting a file.');
                    return;
                  }
                  setGalleryUploadError('');
                  galleryFileRef.current?.click();
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {galleryUploading
                    ? `Uploading ${galleryUploadProgress}%`
                    : `Select & Upload ${galleryMediaType === 'video' ? 'Video' : 'Photo'}`}
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#303030] pb-4">
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white tabular-nums">
                  Gallery Library ({workingDraft.galleryItems.length})
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Filter by facility zone or visibility status, edit captions, or remove outdated media.
                </p>
              </div>
              {workingDraft.galleryItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <div className="w-48">
                    <CustomSelect
                      ariaLabel="Filter gallery by category"
                      value={galleryCategoryFilter}
                      onChange={(val) => setGalleryCategoryFilter(val as GalleryCategory)}
                      align="right"
                      options={[
                        { value: 'All', label: `All Zones (${workingDraft.galleryItems.length})` },
                        ...GALLERY_CATEGORIES.map((c) => ({
                          value: c,
                          label: `${c} (${workingDraft.galleryItems.filter((g) => g.category === c).length})`,
                        })),
                      ]}
                    />
                  </div>
                  <div className="inline-flex rounded-lg border border-[#303030] bg-[#101010] p-0.5">
                    {(['all', 'visible', 'hidden'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setGalleryVisibilityFilter(status)}
                        className={`rounded-md px-2.5 py-1 font-semibold uppercase cursor-pointer ${
                          galleryVisibilityFilter === status
                            ? 'bg-[#DC2626] text-white'
                            : 'text-[#A3A3A3] hover:text-white'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {workingDraft.galleryItems.length === 0 ? (
              <div className="rounded-xl border border-[#303030] bg-[#101010] p-8 text-center space-y-2">
                <ImageIcon className="h-8 w-8 text-[#525252] mx-auto" />
                <p className="text-sm font-semibold text-white">No Gallery Media Uploaded Yet</p>
                <p className="text-xs text-[#A3A3A3] max-w-md mx-auto">
                  The live homepage gallery block stays hidden until you upload and publish real gym photos or videos above.
                </p>
              </div>
            ) : filteredGalleryItems.length === 0 ? (
              <div className="rounded-xl border border-[#303030] bg-[#101010] p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-white">
                  No gallery items match the current zone or visibility filter
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGalleryCategoryFilter('All');
                    setGalleryVisibilityFilter('all');
                  }}
                  className="rounded-lg border border-[#303030] bg-[#181818] px-4 py-2 text-[11px] font-semibold uppercase text-white cursor-pointer"
                >
                  Reset Gallery Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredGalleryItems.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border overflow-hidden flex flex-col justify-between ${
                      item.visible !== false
                        ? 'border-[#303030] bg-[#101010]'
                        : 'border-[#3A191D] bg-[#11090A] opacity-75'
                    }`}
                  >
                    <div>
                      <div className="relative h-44 w-full bg-[#181818]">
                        {item.mediaType === 'video' ? (
                          item.thumbnailUrl ? (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <video
                              src={item.mediaUrl}
                              muted
                              className="h-full w-full object-cover"
                            />
                          )
                        ) : (
                          <img
                            src={resolveWebsiteAssetUrl(item.mediaUrl)}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        )}
                        <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-black/80 border border-white/15 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            {item.category}
                          </span>
                          {item.mediaType === 'video' && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                              <Play className="h-2.5 w-2.5" /> Video
                            </span>
                          )}
                          {item.featuredWide && (
                            <span className="rounded bg-[#1E3A5F] border border-[#3B82F6]/40 px-2 py-0.5 text-[10px] font-bold uppercase text-[#BFDBFE]">
                              Wide Card
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="p-4 space-y-1">
                        <h4 className="font-display text-base font-bold uppercase text-white">
                          {item.title}
                        </h4>
                        <p className="text-xs text-[#A3A3A3] line-clamp-2">{item.description}</p>
                      </div>
                    </div>

                    <div className="border-t border-[#1D1D1D] p-3 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const nextBundle: WebsiteContentBundle = {
                            ...workingDraft,
                            galleryItems: workingDraft.galleryItems.map((g) =>
                              g.id === item.id ? { ...g, visible: g.visible === false } : g
                            ),
                          };
                          void persistDraftNow(
                            nextBundle,
                            `Gallery item "${item.title}" ${
                              item.visible === false ? 'shown' : 'hidden'
                            }.`
                          );
                        }}
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                          item.visible !== false
                            ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                            : 'border-[#303030] bg-[#181818] text-[#9E9E9E]'
                        }`}
                      >
                        {item.visible !== false ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                        <span>{item.visible !== false ? 'Visible' : 'Hidden'}</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingGalleryItem({ ...item })}
                          className="inline-flex h-8 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3 text-[#EF4444]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setGalleryItemToDelete(item)}
                          className="inline-flex h-8 items-center gap-1 rounded border border-[#3E1A1E] bg-[#1C0A0D] px-2.5 text-[10px] font-semibold uppercase text-[#FCA5A5] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          8. TESTIMONIALS MANAGER (NEVER AUTO-PUBLISHES SAMPLE REVIEWS)
      ====================================================================== */}
      {activeTab === 'testimonials' && (
        <div className="rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-4">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white tabular-nums">
                Member Testimonials ({workingDraft.testimonials.length})
              </h3>
              <p className="text-xs text-[#A3A3A3]">
                Only testimonials marked <strong className="text-white">Published</strong> &amp;{' '}
                <strong className="text-white">Visible</strong> display on the public website. If none are published, the reviews section stays hidden live.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddTestimonialModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Real Testimonial</span>
            </button>
          </div>

          {workingDraft.testimonials.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {(
                [
                  { id: 'all', label: `All (${workingDraft.testimonials.length})` },
                  { id: 'published', label: `Published Live (${publishedTestimonialsCount})` },
                  {
                    id: 'draft',
                    label: `Draft / Hidden (${
                      workingDraft.testimonials.length - publishedTestimonialsCount
                    })`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTestimonialStatusFilter(tab.id)}
                  className={`rounded-lg border px-3 py-1.5 font-semibold uppercase tracking-wide cursor-pointer tabular-nums ${
                    testimonialStatusFilter === tab.id
                      ? 'border-[#DC2626] bg-[#DC2626]/15 text-white'
                      : 'border-[#303030] bg-[#101010] text-[#9E9E9E] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {workingDraft.testimonials.length === 0 ? (
            <div className="rounded-xl border border-[#303030] bg-[#101010] p-8 text-center space-y-2">
              <MessageSquareQuote className="h-8 w-8 text-[#525252] mx-auto" />
              <p className="text-sm font-semibold text-white">No Testimonials Recorded Yet</p>
              <p className="text-xs text-[#A3A3A3] max-w-md mx-auto">
                No fabricated reviews exist on your site. Add authentic feedback from real Gym Revolution members whenever ready.
              </p>
            </div>
          ) : filteredTestimonials.length === 0 ? (
            <div className="rounded-xl border border-[#303030] bg-[#101010] p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-white">
                No testimonials match this status filter
              </p>
              <button
                type="button"
                onClick={() => setTestimonialStatusFilter('all')}
                className="rounded-lg border border-[#303030] bg-[#181818] px-4 py-2 text-[11px] font-semibold uppercase text-white cursor-pointer"
              >
                Show All Testimonials
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTestimonials.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        {t.photoUrl && (
                          <img
                            src={t.photoUrl}
                            alt={t.memberName}
                            className="h-10 w-10 rounded-full object-cover border border-[#303030]"
                          />
                        )}
                        <div>
                          <p className="font-display text-sm font-bold uppercase text-white">
                            {t.memberName}
                          </p>
                          <p className="text-[11px] text-[#A3A3A3]">{t.contextLabel}</p>
                        </div>
                      </div>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          t.status === 'published' && t.visible !== false
                            ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                            : 'border-[#4B3714] bg-[#1B1306] text-[#FCD34D]'
                        }`}
                      >
                        {t.status === 'published' && t.visible !== false ? 'Published' : 'Draft / Hidden'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-[#FBBF24]">
                      {Array.from({ length: Math.max(1, Math.min(5, t.rating || 5)) }).map((_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>

                    <p className="text-xs text-[#D4D4D4] leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[#1D1D1D] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        const nextStatus: 'draft' | 'published' =
                          t.status === 'published' ? 'draft' : 'published';
                        const nextBundle: WebsiteContentBundle = {
                          ...workingDraft,
                          testimonials: workingDraft.testimonials.map((item) =>
                            item.id === t.id ? { ...item, status: nextStatus, visible: true } : item
                          ),
                        };
                        void persistDraftNow(
                          nextBundle,
                          `Marked "${t.memberName}" testimonial as ${nextStatus}.`
                        );
                      }}
                      className="rounded border border-[#303030] bg-[#171717] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#10B981] cursor-pointer"
                    >
                      {t.status === 'published' ? 'Move to Draft' : 'Approve for Live'}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditTestimonialModal(t)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 text-[10px] font-semibold uppercase text-white cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3 text-[#EF4444]" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTestimonial(t)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#3E1A1E] bg-[#1C0A0D] px-2.5 text-[10px] font-semibold uppercase text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          9. ABOUT & CONTACT MANAGER (REUSES BUSINESS PROFILE + OPERATING HOURS)
      ====================================================================== */}
      {activeTab === 'about_contact' && (
        <div className="space-y-6">
          {/* Panel A: Shared Club Contact & Opening Hours */}
          <form
            onSubmit={handleSaveBusinessAndHours}
            className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5 text-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#303030] pb-4">
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#EF4444]" />
                  <span>Contact Info, Location &amp; Opening Hours</span>
                </h3>
                <p className="text-[#A3A3A3] mt-0.5">
                  Shared live with Club Business Settings — updates apply to the Homepage, Contact page, WhatsApp actions, and Operating Hours table.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingBusinessContact}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{savingBusinessContact ? 'Saving...' : 'Save Contact & Hours'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Gym Business Name
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.gymName}
                  onChange={(e) => setProfileForm({ ...profileForm, gymName: e.target.value })}
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.contactNumber}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, contactNumber: e.target.value })
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  WhatsApp Number
                </label>
                <input
                  type="text"
                  value={profileForm.whatsappNumber || ''}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, whatsappNumber: e.target.value })
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Business Email
                </label>
                <input
                  type="email"
                  required
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Address Landmark Badge
                </label>
                <input
                  type="text"
                  value={profileForm.addressLandmark || ''}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, addressLandmark: e.target.value })
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Google Maps Directions URL
                </label>
                <input
                  type="url"
                  value={profileForm.googleMapsUrl || ''}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, googleMapsUrl: e.target.value })
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Club Tagline / Subtitle
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={profileForm.tagline}
                  onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })}
                  placeholder="Strength, Conditioning & Fitness Club · Ahmedabad"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Instagram Handle
                </label>
                <input
                  type="text"
                  value={profileForm.instagramHandle || ''}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, instagramHandle: e.target.value })
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Instagram Profile URL
                </label>
                <input
                  type="url"
                  value={profileForm.instagramUrl || ''}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, instagramUrl: e.target.value })
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Facebook Page URL
                </label>
                <input
                  type="url"
                  value={profileForm.facebookUrl || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, facebookUrl: e.target.value })}
                  placeholder="https://facebook.com/gymrevolution"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Official Website URL
                </label>
                <input
                  type="url"
                  value={profileForm.websiteUrl || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, websiteUrl: e.target.value })}
                  placeholder="https://gymrevolution.in"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Gym Description &amp; Public Bio (Footer &amp; Contact) <span className="text-[#EF4444]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={800}
                  value={profileForm.description}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, description: e.target.value })
                  }
                  placeholder="Describe Gym Revolution's training philosophy, coaching standard, and community focus..."
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Primary Gym Address <span className="text-[#EF4444]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={400}
                  value={profileForm.address}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>
            </div>

            <div className="border-t border-[#303030] pt-4 space-y-3">
              <p className="font-semibold uppercase text-white flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#EF4444]" />
                <span>7-Day Opening Hours Timetable</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {OPERATING_DAY_ROWS.map((row) => (
                  <div key={row.key}>
                    <label className="block text-[11px] font-semibold uppercase text-[#A3A3A3] mb-1">
                      {row.day}
                    </label>
                    <input
                      type="text"
                      value={hoursForm[row.key]}
                      onChange={(e) =>
                        setHoursForm((prev) => ({ ...prev, [row.key]: e.target.value }))
                      }
                      className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-white font-mono text-[11px]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </form>

          {/* Panel B: Dedicated About Page Story & Zones */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#303030] pb-4">
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  About Page Story, Philosophy &amp; Zones (/about)
                </h3>
                <p className="text-[#A3A3A3] mt-0.5">
                  Updates here save into your website draft and publish to the /about &amp; /programs pages.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAboutModalFocus('all')}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#303030] bg-[#181818] px-4 font-display text-xs font-bold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>Edit Philosophy, Zones &amp; Equipment</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveDraftClick()}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#3A3A3A] bg-[#222222] px-4 font-display text-xs font-bold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>Save About Draft</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Page Eyebrow
                </label>
                <input
                  type="text"
                  value={workingDraft.aboutPage.eyebrow}
                  onChange={(e) =>
                    updateDraftBundle((prev) => ({
                      ...prev,
                      aboutPage: { ...prev.aboutPage, eyebrow: e.target.value },
                    }))
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  About Headline
                </label>
                <input
                  type="text"
                  value={workingDraft.aboutPage.headline}
                  onChange={(e) =>
                    updateDraftBundle((prev) => ({
                      ...prev,
                      aboutPage: { ...prev.aboutPage, headline: e.target.value },
                    }))
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Story Paragraphs (separate paragraphs with a blank line)
              </label>
              <textarea
                rows={4}
                value={workingDraft.aboutPage.storyParagraphs.join('\n\n')}
                onChange={(e) =>
                  updateDraftBundle((prev) => ({
                    ...prev,
                    aboutPage: {
                      ...prev.aboutPage,
                      storyParagraphs: e.target.value
                        .split(/\n{2,}/)
                        .map((p) => p.trim())
                        .filter(Boolean),
                    },
                  }))
                }
                className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
              />
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold uppercase text-[#B8B8B8]">
                  About Facility Showcase Photo
                </span>
                <div>
                  <input
                    ref={aboutEnvFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAboutEnvImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={aboutEnvUploading}
                    onClick={() => aboutEnvFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#323232] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white cursor-pointer"
                  >
                    {aboutEnvUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EF4444]" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-[#EF4444]" />
                    )}
                    <span>{aboutEnvUploading ? 'Uploading...' : 'Upload Facility Photo'}</span>
                  </button>
                </div>
              </div>
              {aboutEnvUploadError && (
                <p className="text-[11px] text-[#FCA5A5]">{aboutEnvUploadError}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3 items-center">
                <img
                  src={resolveWebsiteAssetUrl(workingDraft.aboutPage.environmentImageUrl)}
                  alt={workingDraft.aboutPage.environmentImageAlt}
                  className="h-20 w-full sm:w-[120px] rounded-lg object-cover border border-[#222]"
                />
                <input
                  type="text"
                  value={workingDraft.aboutPage.environmentImageUrl}
                  onChange={(e) =>
                    updateDraftBundle((prev) => ({
                      ...prev,
                      aboutPage: {
                        ...prev.aboutPage,
                        environmentImageUrl: e.target.value,
                      },
                    }))
                  }
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODALS: SECTION EDITOR, PROGRAM, GALLERY EDIT/DELETE, TESTIMONIAL,
                  PUBLISH & DISCARD CONFIRMATIONS
      ====================================================================== */}
      <WebsiteSectionEditorModal
        sectionKey={editingSectionKey}
        bundle={workingDraft}
        onClose={() => setEditingSectionKey(null)}
        onApplySectionChange={handleApplySectionChange}
        onOpenRelatedTab={(tab) => setActiveTab(tab)}
      />

      <AboutPageEditorModal
        open={aboutModalFocus !== null}
        focusSection={aboutModalFocus || 'story'}
        aboutPage={workingDraft.aboutPage}
        onClose={() => setAboutModalFocus(null)}
        onApply={handleApplyAboutPageChange}
      />

      {/* Program Add/Edit Modal */}
      <AnimatePresence>
      {programModalOpen && (
        <motion.div
          key="program-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setProgramModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-xl border border-[#262626] bg-[#161616] my-auto"
          >
            <div className="flex items-center justify-between border-b border-[#262626] bg-[#121212] rounded-t-xl px-5 py-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                {editingProgram ? 'Edit Training Program' : 'Add Training Program'}
              </h3>
              <button
                type="button"
                onClick={() => setProgramModalOpen(false)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProgram} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Program Title <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={progTitle}
                    onChange={(e) => setProgTitle(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Category
                  </label>
                  <CustomSelect
                    value={progCategory}
                    onChange={(val) =>
                      setProgCategory(val as WebsiteProgramItem['category'])
                    }
                    ariaLabel="Program category"
                    align="right"
                    options={PROGRAM_CATEGORIES.map((c) => ({ value: c, label: c }))}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Summary <span className="text-[#EF4444]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={progSummary}
                  onChange={(e) => setProgSummary(e.target.value)}
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Equipment Focus
                  </label>
                  <input
                    type="text"
                    value={progEquipmentFocus}
                    onChange={(e) => setProgEquipmentFocus(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Target Audience / Level
                  </label>
                  <input
                    type="text"
                    value={progTargetAudience}
                    onChange={(e) => setProgTargetAudience(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase text-[#B8B8B8]">Program Photo</span>
                  <div>
                    <input
                      ref={progFileRef}
                      type="file"
                      accept="image/*"
                      onChange={handleProgramImageUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={progUploading}
                      onClick={() => progFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#323232] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white cursor-pointer"
                    >
                      {progUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EF4444]" />
                      ) : (
                        <Upload className="h-3.5 w-3.5 text-[#EF4444]" />
                      )}
                      <span>{progUploading ? `${progUploadProgress}%` : 'Upload Photo'}</span>
                    </button>
                  </div>
                </div>
                {progUploadError && <p className="text-[11px] text-[#FCA5A5]">{progUploadError}</p>}
                <input
                  type="text"
                  value={progImageUrl}
                  onChange={(e) => setProgImageUrl(e.target.value)}
                  placeholder="Uploaded image URL or path"
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-2.5">
                  <CustomCheckbox
                    checked={progVisible}
                    onChange={setProgVisible}
                    label={<span className="text-xs text-[#D4D4D4]">Visible on public website (/programs)</span>}
                  />
                </div>
                <div className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-2.5">
                  <CustomCheckbox
                    checked={progFeaturedOnHome}
                    onChange={setProgFeaturedOnHome}
                    label={<span className="text-xs text-[#D4D4D4]">Featured on Homepage</span>}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setProgramModalOpen(false)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] cursor-pointer"
                >
                  Save Program
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Gallery Item Edit Modal */}
      <AnimatePresence>
      {editingGalleryItem && (
        <motion.div
          key="gallery-edit-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setEditingGalleryItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Edit Gallery Item
              </h3>
              <button
                type="button"
                onClick={() => setEditingGalleryItem(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditedGalleryItem} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={editingGalleryItem.title}
                  onChange={(e) =>
                    setEditingGalleryItem({ ...editingGalleryItem, title: e.target.value })
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Category
                </label>
                <CustomSelect
                  value={editingGalleryItem.category}
                  onChange={(val) =>
                    setEditingGalleryItem({
                      ...editingGalleryItem,
                      category: val as Exclude<GalleryCategory, 'All'>,
                    })
                  }
                  ariaLabel="Gallery item category"
                  options={GALLERY_CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingGalleryItem.description}
                  onChange={(e) =>
                    setEditingGalleryItem({ ...editingGalleryItem, description: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>
              <CustomCheckbox
                checked={Boolean(editingGalleryItem.featuredWide)}
                onChange={(checked) =>
                  setEditingGalleryItem({
                    ...editingGalleryItem,
                    featuredWide: checked,
                  })
                }
                label={<span className="text-xs text-[#D4D4D4]">Wide Feature Card on Homepage</span>}
              />
              <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setEditingGalleryItem(null)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer"
                >
                  Save Details
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Gallery Permanent Delete Confirmation */}
      <AnimatePresence>
      {galleryItemToDelete && (
        <motion.div
          key="gallery-delete-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setGalleryItemToDelete(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
          >
            <h3 className="text-[15px] font-semibold tracking-tight text-white">
              Delete Gallery Item?
            </h3>
            <p className="text-xs text-[#D4D4D4] leading-relaxed">
              Permanently remove <strong className="text-white">{galleryItemToDelete.title}</strong> from your gallery draft and Firebase cloud storage?
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
              <button
                type="button"
                onClick={() => setGalleryItemToDelete(null)}
                disabled={galleryDeleteBusy}
                className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={galleryDeleteBusy}
                onClick={() => void handleConfirmDeleteGalleryItem()}
                className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {galleryDeleteBusy ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Testimonial Add/Edit Modal */}
      <AnimatePresence>
      {testimonialModalOpen && (
        <motion.div
          key="testimonial-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setTestimonialModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                {editingTestimonial ? 'Edit Testimonial' : 'Add Real Member Testimonial'}
              </h3>
              <button
                type="button"
                onClick={() => setTestimonialModalOpen(false)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTestimonial} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Member Name <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={testName}
                    onChange={(e) => setTestName(e.target.value)}
                    placeholder="e.g. Rohan Mehta"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Member Context / Plan Label
                  </label>
                  <input
                    type="text"
                    value={testContext}
                    onChange={(e) => setTestContext(e.target.value)}
                    placeholder="e.g. Annual Member · Strength & Cardio"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Member Feedback Quote <span className="text-[#EF4444]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={testQuote}
                  onChange={(e) => setTestQuote(e.target.value)}
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Star Rating
                  </label>
                  <CustomSelect
                    value={String(testRating)}
                    onChange={(val) => setTestRating(Number(val))}
                    ariaLabel="Star rating"
                    options={[5, 4, 3, 2, 1].map((n) => ({
                      value: String(n),
                      label: `${n} Star${n > 1 ? 's' : ''}`,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Review Status
                  </label>
                  <CustomSelect
                    value={testStatus}
                    onChange={(val) => setTestStatus(val as 'draft' | 'published')}
                    ariaLabel="Review status"
                    align="right"
                    options={[
                      { value: 'draft', label: 'Draft (Hold before live)' },
                      { value: 'published', label: 'Published (Eligible for Live Website)' },
                    ]}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#303030] bg-[#101010] p-3">
                <input
                  ref={testPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleTestimonialPhotoUpload}
                  className="hidden"
                />
                <span className="text-[11px] text-[#A3A3A3]">
                  {testPhotoUrl ? 'Member photo attached' : 'Optional member portrait'}
                </span>
                <button
                  type="button"
                  disabled={testUploading}
                  onClick={() => testPhotoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#181818] px-3 py-1.5 text-[10px] font-semibold uppercase text-white cursor-pointer"
                >
                  {testUploading ? 'Uploading...' : 'Upload Photo'}
                </button>
              </div>
              {testUploadError && <p className="text-[11px] text-[#FCA5A5]">{testUploadError}</p>}

              <CustomCheckbox
                checked={testVisible}
                onChange={setTestVisible}
                label={<span className="text-xs text-[#D4D4D4]">Visible when published</span>}
              />

              <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setTestimonialModalOpen(false)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer"
                >
                  Save Testimonial
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Publish Confirmation Dialog */}
      <AnimatePresence>
      {publishConfirmOpen && (
        <motion.div
          key="publish-confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setPublishConfirmOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
          >
            <h3 className="text-[15px] font-semibold tracking-tight text-white">
              Publish Website Changes Live?
            </h3>
            <p className="text-xs text-[#D4D4D4] leading-relaxed">
              This will push your current website draft (sections, programs, gallery items, published testimonials, and About page updates) to the live public Gym Revolution website immediately. If publishing fails, the previous live version remains untouched.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
              <button
                type="button"
                onClick={() => setPublishConfirmOpen(false)}
                disabled={publishingLive}
                className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishingLive}
                onClick={() => void handleConfirmPublish()}
                className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {publishingLive ? 'Publishing Live...' : 'Confirm & Publish Live'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Discard Draft Confirmation Dialog */}
      <AnimatePresence>
      {discardConfirmOpen && (
        <motion.div
          key="discard-confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setDiscardConfirmOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
          >
            <h3 className="text-[15px] font-semibold tracking-tight text-white">
              Discard Unpublished Draft?
            </h3>
            <p className="text-xs text-[#D4D4D4] leading-relaxed">
              Revert your working website draft back to the currently published live site? Unsaved edits will be lost.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] cursor-pointer"
              >
                Keep Draft
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDiscard()}
                className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] cursor-pointer"
              >
                Discard Changes
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
