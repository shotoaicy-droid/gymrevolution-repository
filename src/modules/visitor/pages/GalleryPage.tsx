import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Play, Video, X } from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { PageHero } from '../../../components/layout/PageHero';
import { SafeImage } from '../../../components/ui/SafeImage';
import { SampleNotice } from '../../../components/ui/SampleNotice';
import { SmartMediaImage, SmartVideoPlayer } from '../../../components/ui/SmartVideoPlayer';
import { GALLERY_ITEMS } from '../../../data/galleryData';
import { db } from '../../../lib/firebase';
import { GalleryCategory, GymContentRecord } from '../../../types/platform';

const GALLERY_CATEGORIES: GalleryCategory[] = [
  'All',
  'Gym Interior',
  'Equipment',
  'Training Sessions',
  'Group Classes',
  'Events',
];

export const GalleryPage: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState<GalleryCategory>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [studioMedia, setStudioMedia] = useState<GymContentRecord[]>([]);
  const [activeStudioItem, setActiveStudioItem] = useState<GymContentRecord | null>(null);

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
        },
        () => {}
      );
      return () => unsub();
    } catch {
      return undefined;
    }
  }, []);

  const filteredItems =
    activeCategory === 'All'
      ? GALLERY_ITEMS
      : GALLERY_ITEMS.filter((item) => item.category === activeCategory);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeStudioItem) {
          setActiveStudioItem(null);
          return;
        }
        if (lightboxIndex !== null) {
          setLightboxIndex(null);
          return;
        }
      }
      if (lightboxIndex === null) return;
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
  }, [lightboxIndex, filteredItems.length, activeStudioItem]);

  const activeLightboxItem =
    lightboxIndex !== null ? filteredItems[lightboxIndex] : null;

  return (
    <div>
      <PageHero
        title="Facility Gallery"
        subtitle="Visual showcase organized by gym interior, equipment, training sessions, group classes, and club events."
        breadcrumbCurrent="Gallery"
      />

      <section className="py-14 sm:py-20 bg-[#090909]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SampleNotice
            title="Placeholder Photography"
            message="These editorial gym photos demonstrate the gallery layout and category filtering. They will be replaced with verified on-site photography of GYM REVOLUTION."
            className="mb-8"
          />

          {studioMedia.length > 0 && (
            <div className="mb-14 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#E32636]">
                    Live Studio Showcase
                  </span>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold uppercase text-[#FFFFFF]">
                    Training Videos &amp; Studio Uploads
                  </h2>
                </div>
                <span className="rounded-md border border-[#303030] bg-[#171717] px-3 py-1.5 text-xs font-semibold text-[#B8B8B8]">
                  {studioMedia.length} Published {studioMedia.length === 1 ? 'Item' : 'Items'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {studioMedia.map((media) => {
                  const isVideo = media.type === 'video' || Boolean(media.videoUrl);
                  return (
                    <button
                      key={media.contentId}
                      type="button"
                      onClick={() => setActiveStudioItem(media)}
                      className="group relative overflow-hidden rounded-xl border border-[#303030] bg-[#171717] text-left cursor-pointer hover:border-[#E32636] transition-colors"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#090909]">
                        <SmartMediaImage
                          src={media.coverImage || media.imageUrl}
                          fallbackVideoUrl={media.videoUrl}
                          alt={media.title}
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
                            <span>{media.category}</span>
                          </p>
                          <h3 className="mt-1 font-display text-xl font-bold uppercase text-[#FFFFFF]">
                            {media.title}
                          </h3>
                          {media.description && (
                            <p className="mt-1 text-xs text-[#B8B8B8] leading-relaxed line-clamp-2">
                              {media.description}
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
            </div>
          )}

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

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className={`group relative overflow-hidden rounded-xl border border-[#303030] bg-[#171717] text-left cursor-pointer hover:border-[#E32636] transition-colors focus-visible:outline-2 focus-visible:outline-[#E32636] ${
                  item.featuredWide && activeCategory === 'All' ? 'lg:col-span-2' : ''
                }`}
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#090909]">
                  <SafeImage
                    src={item.image}
                    alt={item.imageAlt}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#E32636]">
                      {item.category}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-bold uppercase text-[#FFFFFF]">
                      {item.title}
                    </h2>
                    <p className="mt-1 text-xs text-[#B8B8B8] leading-relaxed">{item.caption}</p>
                  </div>
                  <Maximize2
                    className="w-4 h-4 text-[#B8B8B8] group-hover:text-[#FFFFFF] shrink-0 mt-1"
                    aria-hidden="true"
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Studio Video / Photo Lightbox */}
      {activeStudioItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeStudioItem.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/92 p-4"
          onClick={() => setActiveStudioItem(null)}
        >
          <div
            className="relative w-full max-w-4xl rounded-xl border border-[#303030] bg-[#171717] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#303030] px-5 py-3.5">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#E32636]">
                  {activeStudioItem.category}
                </span>
                <h3 className="font-display text-lg font-bold uppercase text-[#FFFFFF]">
                  {activeStudioItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveStudioItem(null)}
                aria-label="Close media viewer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#303030] text-[#B8B8B8] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#090909] p-4">
              {activeStudioItem.videoUrl ? (
                <SmartVideoPlayer
                  src={activeStudioItem.videoUrl}
                  poster={activeStudioItem.coverImage || activeStudioItem.imageUrl}
                  title={activeStudioItem.title}
                  className="aspect-video w-full max-h-[70vh]"
                />
              ) : (
                <div className="max-h-[68vh] w-full overflow-hidden flex items-center justify-center">
                  <SmartMediaImage
                    src={activeStudioItem.imageUrl || activeStudioItem.coverImage}
                    alt={activeStudioItem.title}
                  />
                </div>
              )}
            </div>

            {activeStudioItem.description && (
              <div className="px-5 py-3.5 text-xs text-[#B8B8B8] border-t border-[#303030]">
                {activeStudioItem.description}
              </div>
            )}
          </div>
        </div>
      )}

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

            <div className="relative bg-[#090909]">
              <SafeImage
                src={activeLightboxItem.image}
                alt={activeLightboxItem.imageAlt}
                className="max-h-[68vh] w-full object-contain mx-auto"
              />
              {filteredItems.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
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
                    aria-label="Next image"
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

            <div className="px-5 py-3.5 text-xs text-[#B8B8B8] border-t border-[#303030]">
              {activeLightboxItem.caption}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
