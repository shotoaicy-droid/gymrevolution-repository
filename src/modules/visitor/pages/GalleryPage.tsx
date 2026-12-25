import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Maximize2, Play, Video, X } from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { EditorSectionOverlay } from '../../../components/layout/EditorSectionOverlay';
import { PageHero } from '../../../components/layout/PageHero';
import { SmartMediaImage, SmartVideoPlayer } from '../../../components/ui/SmartVideoPlayer';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import { db } from '../../../lib/firebase';
import { resolveWebsiteAssetUrl } from '../../../lib/websiteAssets';
import { GalleryCategory, GymContentRecord } from '../../../types/platform';
import { WebsiteContentBundle } from '../../../types/website';

const GALLERY_CATEGORIES: GalleryCategory[] = [
  'All',
  'Gym Interior',
  'Equipment',
  'Training Sessions',
  'Group Classes',
  'Events',
];

interface NormalizedGalleryCard {
  id: string;
  title: string;
  description: string;
  category: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  thumbnailUrl?: string;
  featuredWide?: boolean;
}

interface GalleryPageProps {
  editorMode?: boolean;
  overrideContent?: WebsiteContentBundle;
  onEditSection?: (key: 'gallery') => void;
  onOpenContentTab?: (tab: 'gallery') => void;
}

export const GalleryPage: React.FC<GalleryPageProps> = ({
  editorMode = false,
  overrideContent,
  onEditSection,
  onOpenContentTab,
}) => {
  const { businessProfile } = useGymPolicies();
  const { activeContent, loading: websiteLoading } = useWebsiteContent();
  const content = overrideContent || activeContent;
  const [activeCategory, setActiveCategory] = useState<GalleryCategory>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [studioMedia, setStudioMedia] = useState<GymContentRecord[]>([]);
  const [studioLoading, setStudioLoading] = useState<boolean>(true);
  const [studioError, setStudioError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const q = query(
        collection(db, 'gymContent'),
        where('status', '==', 'published'),
        where('visibility', '==', 'all')
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const items = snapshot.docs
            .map((d) => d.data() as GymContentRecord)
            .filter(
              (item) =>
                (item.type === 'video' || item.type === 'image') &&
                Boolean(item.videoUrl || item.imageUrl || item.coverImage)
            );
          setStudioMedia(items);
          setStudioLoading(false);
          setStudioError(null);
        },
        () => {
          setStudioLoading(false);
          setStudioError('Unable to load additional studio highlights right now.');
        }
      );
      return () => unsub();
    } catch {
      setStudioLoading(false);
      return undefined;
    }
  }, []);

  const combinedItems = useMemo<NormalizedGalleryCard[]>(() => {
    const cmsItems: NormalizedGalleryCard[] = content.galleryItems
      .filter((item) => item.visible !== false && Boolean(item.mediaUrl))
      .map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        category: item.category,
        mediaType: item.mediaType,
        mediaUrl: resolveWebsiteAssetUrl(item.mediaUrl),
        thumbnailUrl: resolveWebsiteAssetUrl(item.thumbnailUrl) || undefined,
        featuredWide: item.featuredWide,
      }));

    const studioItems: NormalizedGalleryCard[] = studioMedia.map((media) => ({
      id: `studio_${media.contentId}`,
      title: media.title,
      description: media.description || '',
      category: media.category || 'Training Sessions',
      mediaType: media.type === 'video' || Boolean(media.videoUrl) ? 'video' : 'image',
      mediaUrl: resolveWebsiteAssetUrl(media.videoUrl || media.imageUrl || media.coverImage || ''),
      thumbnailUrl: resolveWebsiteAssetUrl(media.coverImage || media.imageUrl) || undefined,
    }));

    return [...cmsItems, ...studioItems];
  }, [content.galleryItems, studioMedia]);

  const filteredItems = useMemo(() => {
    if (activeCategory === 'All') return combinedItems;
    return combinedItems.filter(
      (item) => item.category.toLowerCase() === activeCategory.toLowerCase()
    );
  }, [activeCategory, combinedItems]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lightboxIndex !== null) {
        setLightboxIndex(null);
        return;
      }
      if (lightboxIndex === null || filteredItems.length === 0) return;
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredItems.length
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + filteredItems.length) % filteredItems.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, filteredItems.length]);

  const activeLightboxItem =
    lightboxIndex !== null && filteredItems[lightboxIndex]
      ? filteredItems[lightboxIndex]
      : null;

  return (
    <div>
      <PageHero
        title="Facility Gallery"
        subtitle="Real photographs and training media from our gym interior, equipment floor, studio classes, and community events."
        breadcrumbCurrent="Gallery"
      />

      <section className="py-14 sm:py-20 bg-[#090909]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EditorSectionOverlay
            editorMode={editorMode}
            label="Photo & Video Facility Gallery"
            actionLabel="Manage Gallery Media"
            onEdit={() => onOpenContentTab?.('gallery')}
            secondaryAction={
              onEditSection
                ? { label: 'Edit Gallery Heading', onClick: () => onEditSection('gallery') }
                : undefined
            }
          />
          <div
            className="flex flex-wrap gap-2 mb-10"
            role="group"
            aria-label="Filter gallery by category"
          >
            {GALLERY_CATEGORIES.map((category) => {
              const active = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => {
                    setActiveCategory(category);
                    setLightboxIndex(null);
                  }}
                  className={`px-4 py-2 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#E32636] text-[#FFFFFF]'
                      : 'border border-[#303030] bg-[#171717] text-[#B8B8B8] hover:text-[#FFFFFF] hover:border-[#FFFFFF]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {studioError && (
            <div className="mb-6 rounded-xl border border-[#7F1D1D] bg-[#1B0A0C] px-4 py-3 text-xs text-[#FCA5A5]">
              {studioError}
            </div>
          )}

          {(websiteLoading || studioLoading) && filteredItems.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="rounded-xl border border-[#303030] bg-[#171717] overflow-hidden animate-pulse"
                >
                  <div className="aspect-[16/10] w-full bg-[#242424]" />
                  <div className="p-5 space-y-2">
                    <div className="h-3 w-20 rounded bg-[#303030]" />
                    <div className="h-5 w-40 rounded bg-[#303030]" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-xl border border-[#303030] bg-[#171717] p-12 text-center space-y-3">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#303030] bg-[#090909] text-[#E32636]">
                <ImageIcon className="h-5 w-5" />
              </div>
              <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                {combinedItems.length === 0
                  ? 'Gallery Media Updating Soon'
                  : 'No Media In This Category'}
              </h2>
              <p className="mx-auto max-w-md text-sm text-[#B8B8B8]">
                {combinedItems.length === 0
                  ? `Photos and studio highlights will appear here as soon as they are published by ${businessProfile.gymName}.`
                  : 'Try another gallery category to view available facility photos and videos.'}
              </p>
              {activeCategory !== 'All' && (
                <button
                  type="button"
                  onClick={() => setActiveCategory('All')}
                  className="mt-2 rounded-md border border-[#303030] bg-[#090909] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E32636] cursor-pointer"
                >
                  Show All Categories
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredItems.map((item, idx) => {
                const isVideo = item.mediaType === 'video';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className={`group relative overflow-hidden rounded-xl border border-[#303030] bg-[#171717] text-left cursor-pointer hover:border-[#E32636] transition-colors focus-visible:outline-2 focus-visible:outline-[#E32636] ${
                      item.featuredWide && activeCategory === 'All' ? 'lg:col-span-2' : ''
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#090909]">
                      <SmartMediaImage
                        src={isVideo ? item.thumbnailUrl : item.mediaUrl}
                        fallbackVideoUrl={isVideo ? item.mediaUrl : undefined}
                        alt={item.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      {isVideo && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/20 transition-colors">
                          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#E32636] text-white shadow-lg">
                            <Play className="h-5 w-5 fill-current ml-0.5" />
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="p-5 flex items-start justify-between gap-4">
                      <div>
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E32636]">
                          {isVideo && <Video className="h-3.5 w-3.5" />}
                          <span>{item.category}</span>
                        </p>
                        <h2 className="mt-1 font-display text-xl font-bold uppercase text-[#FFFFFF]">
                          {item.title}
                        </h2>
                        {item.description && (
                          <p className="mt-1 text-xs text-[#B8B8B8] leading-relaxed line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>
                      <Maximize2
                        className="w-4 h-4 text-[#B8B8B8] group-hover:text-[#FFFFFF] shrink-0 mt-1"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Lightbox Modal */}
      {activeLightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeLightboxItem.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/92 p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative w-full max-w-4xl rounded-xl border border-[#303030] bg-[#171717] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#303030] px-5 py-3.5">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#E32636]">
                  {activeLightboxItem.category}
                </span>
                <h3 className="font-display text-lg font-bold uppercase text-[#FFFFFF]">
                  {activeLightboxItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close lightbox"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#303030] text-[#B8B8B8] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative bg-[#090909] p-4">
              {activeLightboxItem.mediaType === 'video' ? (
                <SmartVideoPlayer
                  src={activeLightboxItem.mediaUrl}
                  poster={activeLightboxItem.thumbnailUrl}
                  title={activeLightboxItem.title}
                  className="aspect-video w-full max-h-[70vh]"
                />
              ) : (
                <div className="max-h-[68vh] w-full overflow-hidden flex items-center justify-center">
                  <SmartMediaImage
                    src={activeLightboxItem.mediaUrl}
                    alt={activeLightboxItem.title}
                    className="max-h-[68vh] w-auto object-contain mx-auto"
                  />
                </div>
              )}

              {filteredItems.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous item"
                    onClick={() =>
                      setLightboxIndex((prev) =>
                        prev === null
                          ? 0
                          : (prev - 1 + filteredItems.length) % filteredItems.length
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#090909]/85 border border-[#303030] text-[#FFFFFF] hover:bg-[#E32636] hover:border-[#E32636] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next item"
                    onClick={() =>
                      setLightboxIndex((prev) =>
                        prev === null ? 0 : (prev + 1) % filteredItems.length
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#090909]/85 border border-[#303030] text-[#FFFFFF] hover:bg-[#E32636] hover:border-[#E32636] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {activeLightboxItem.description && (
              <div className="px-5 py-3.5 text-xs text-[#B8B8B8] border-t border-[#303030]">
                {activeLightboxItem.description}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
