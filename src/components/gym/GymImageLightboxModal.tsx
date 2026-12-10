/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { GymGalleryImageItem } from '../../types/platform';
import { SmartMediaImage } from '../ui/SmartVideoPlayer';

interface GymImageLightboxModalProps {
  images: GymGalleryImageItem[];
  initialIndex: number;
  title?: string;
  onClose: () => void;
}

export const GymImageLightboxModal: React.FC<GymImageLightboxModalProps> = ({
  images,
  initialIndex,
  title,
  onClose,
}) => {
  const safeMax = Math.max(0, images.length - 1);
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), safeMax));
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setIndex(Math.min(Math.max(0, initialIndex), safeMax));
  }, [initialIndex, safeMax]);

  const goPrev = () => {
    setIndex((prev) => (prev <= 0 ? images.length - 1 : prev - 1));
  };

  const goNext = () => {
    setIndex((prev) => (prev >= images.length - 1 ? 0 : prev + 1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setIndex((prev) => (prev <= 0 ? images.length - 1 : prev - 1));
      }
      if (e.key === 'ArrowRight' && images.length > 1) {
        setIndex((prev) => (prev >= images.length - 1 ? 0 : prev + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [images.length, onClose]);

  if (images.length === 0) return null;
  const current = images[index] || images[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Image Lightbox'}
      className="fixed inset-0 z-[70] flex flex-col bg-black/95 backdrop-blur-md"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 border-b border-[#1E1E1E] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EF3340] tabular-nums">
            Photo {index + 1} of {images.length}
            {title ? ` · ${title}` : ''}
          </p>
          {current.caption && (
            <h3 className="text-sm font-bold text-white truncate mt-0.5">{current.caption}</h3>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close lightbox"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#2B2B2B] bg-[#141414] text-[#D4D4D4] hover:text-white hover:border-[#E11D2E] cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Main Image Viewport with Swipe */}
      <div
        className="relative flex-1 flex items-center justify-center p-4 sm:p-8 select-none overflow-hidden"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || images.length <= 1) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const diff = endX - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(diff) > 40) {
            if (diff > 0) goPrev();
            else goNext();
          }
        }}
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous image"
            className="absolute left-3 sm:left-6 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#303030] bg-black/80 text-white hover:border-[#E11D2E] cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div className="max-h-full max-w-5xl w-full flex items-center justify-center">
          <SmartMediaImage
            src={current.url}
            alt={current.caption || title || `Gallery photo ${index + 1}`}
            className="max-h-[70vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
          />
        </div>

        {images.length > 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next image"
            className="absolute right-3 sm:right-6 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#303030] bg-black/80 text-white hover:border-[#E11D2E] cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Caption & Thumbnail Strip */}
      <div className="border-t border-[#1E1E1E] bg-[#0B0B0B] px-4 py-3 sm:px-6 space-y-3">
        {(current.caption || current.description) && (
          <div className="max-w-4xl mx-auto text-center">
            {current.caption && (
              <p className="text-xs font-bold uppercase tracking-wider text-white">
                {current.caption}
              </p>
            )}
            {current.description && (
              <p className="text-xs text-[#A3A3A3] mt-1">{current.description}</p>
            )}
          </div>
        )}

        {images.length > 1 && (
          <div className="flex items-center justify-center gap-2 overflow-x-auto py-1">
            {images.map((img, i) => (
              <button
                key={img.id || i}
                type="button"
                onClick={() => setIndex(i)}
                className={`h-12 w-16 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                  i === index ? 'border-[#E11D2E] opacity-100' : 'border-transparent opacity-50 hover:opacity-80'
                }`}
              >
                <SmartMediaImage
                  src={img.url}
                  alt={img.caption || `Thumbnail ${i + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
