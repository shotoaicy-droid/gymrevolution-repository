/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Clock,
  Download,
  Dumbbell,
  ExternalLink,
  FileCheck2,
  FileText,
  Layers,
  Maximize2,
  Megaphone,
  Pin,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { GymContentRecord, GymGalleryImageItem } from '../../types/platform';
import {
  formatShortDate,
  isAnnouncementExpired,
  OTHER_RESOURCE_TYPE_LABELS,
} from '../../lib/contentTargeting';
import {
  downloadMediaResource,
  formatFileSize,
  isSafeExternalUrl,
} from '../../lib/videoMedia';
import { SmartMediaImage, SmartVideoPlayer, useResolvedMediaUrl } from '../ui/SmartVideoPlayer';
import { GymImageLightboxModal } from './GymImageLightboxModal';
import { renderGymInfoIcon } from './GymInfoDynamicView';

interface GymContentDetailModalProps {
  item: GymContentRecord;
  onClose: () => void;
  previewLabel?: string;
}

export const GymContentDetailModal: React.FC<GymContentDetailModalProps> = ({
  item,
  onClose,
  previewLabel,
}) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [downloadError, setDownloadError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const {
    resolvedUrl: resolvedAttachmentUrl,
    resolving: resolvingAttachment,
    missingLocal: missingAttachment,
  } = useResolvedMediaUrl(item.type === 'other' ? item.attachmentUrl : undefined);

  const galleryList: GymGalleryImageItem[] = (() => {
    if (item.galleryImages && item.galleryImages.length > 0) {
      return item.galleryImages;
    }
    const fallback = item.imageUrl || item.coverImage;
    return fallback ? [{ id: 'single', url: fallback, caption: item.title, description: item.description }] : [];
  })();

  const openLightboxAt = (idx: number) => {
    setLightboxIndex(idx);
    setLightboxOpen(true);
  };

  const handleDownload = async () => {
    if (!item.attachmentUrl) return;
    setDownloadError('');
    setDownloading(true);
    try {
      const ok = await downloadMediaResource(
        item.attachmentUrl,
        item.fileName || `${item.title.replace(/\s+/g, '_')}`
      );
      if (!ok) {
        setDownloadError('This uploaded file is unavailable or was saved in another browser cache.');
      }
    } catch {
      setDownloadError('Unable to download this file right now.');
    } finally {
      setDownloading(false);
    }
  };

  const expiredAnnouncement = isAnnouncementExpired(item);
  const isPdfResource =
    item.resourceType === 'pdf' ||
    item.fileMimeType === 'application/pdf' ||
    Boolean(item.fileName?.toLowerCase().endsWith('.pdf'));
  const isImageResource =
    item.resourceType === 'image' ||
    Boolean(item.fileMimeType?.startsWith('image/'));

  const modalMaxWidth = item.type === 'note' ? 'max-w-2xl' : 'max-w-4xl';

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.title}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto"
      >
        <div
          className={`relative w-full ${modalMaxWidth} max-h-[92vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-2xl shadow-2xl my-auto`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resource modal"
            className="sticky top-4 float-right mr-4 mt-4 z-20 rounded-xl bg-black/80 border border-[#333] p-2 text-[#A1A1A1] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          {/* VIDEO PLAYER FOR VIDEO OR EXERCISE WITH VIDEO */}
          {(item.type === 'video' || (item.type === 'exercise' && Boolean(item.videoUrl))) && (
            <div className="w-full bg-black border-b border-[#1E1E1E]">
              <SmartVideoPlayer
                src={item.videoUrl}
                poster={item.coverImage}
                title={item.title}
                autoPlay={item.type === 'video'}
                className="aspect-video w-full rounded-none"
              />
            </div>
          )}

          {/* COVER IMAGE FOR NON-VIDEO / NON-MULTI-GALLERY */}
          {item.type !== 'video' &&
            item.type !== 'image' &&
            !(item.type === 'exercise' && Boolean(item.videoUrl)) &&
            (item.coverImage || item.imageUrl) && (
              <div className="w-full bg-[#0A0A0A] max-h-[360px] overflow-hidden border-b border-[#1E1E1E] flex items-center justify-center">
                <SmartMediaImage
                  src={item.coverImage || item.imageUrl}
                  alt={item.title}
                  className="w-full h-full object-cover max-h-[360px]"
                />
              </div>
            )}

          <div className="p-6 sm:p-8 space-y-6">
            {/* Header Metadata */}
            <div className="space-y-2 pr-10">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider">
                {previewLabel && (
                  <span className="text-[#FCD34D]">{previewLabel} ·</span>
                )}
                <span className="text-[#EF3340]">{item.type}</span>
                <span className="text-[#525252]">·</span>
                <span className="text-[#A3A3A3]">{item.category}</span>
                <span className="text-[#525252]">·</span>
                <span className="text-[#8E8E8E] tabular-nums">
                  {formatShortDate(item.publishedAtIso)}
                </span>
                {item.type === 'announcement' && item.pinned && (
                  <span className="inline-flex items-center gap-1 text-[#FCD34D]">
                    <Pin className="h-3 w-3" /> Pinned
                  </span>
                )}
                {item.type === 'announcement' && item.priority && item.priority !== 'normal' && (
                  <span className="text-[#FCA5A5]">· {item.priority} priority</span>
                )}
                {expiredAnnouncement && (
                  <span className="text-[#FCA5A5]">· Expired</span>
                )}
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
                {item.title}
              </h2>

              {item.description && (
                <p className="text-sm text-[#C4C4C4] leading-relaxed">
                  {item.description}
                </p>
              )}
            </div>

            {/* EXERCISE SPECIFIC METADATA STRIP */}
            {item.type === 'exercise' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-[#222222] bg-[#0B0B0B] p-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E] flex items-center gap-1">
                    <Dumbbell className="h-3 w-3 text-[#EF3340]" /> Target Muscle
                  </p>
                  <p className="text-xs font-semibold text-white mt-1">
                    {item.targetMuscleGroup || 'Full Body'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E] flex items-center gap-1">
                    <Wrench className="h-3 w-3 text-[#EF3340]" /> Equipment
                  </p>
                  <p className="text-xs font-semibold text-white mt-1">
                    {item.equipment || 'Bodyweight'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E] flex items-center gap-1">
                    <Layers className="h-3 w-3 text-[#EF3340]" /> Difficulty
                  </p>
                  <p className="text-xs font-semibold text-white mt-1">
                    {item.difficultyLevel || 'Intermediate'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E] flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#EF3340]" /> Duration
                  </p>
                  <p className="text-xs font-semibold text-white mt-1 tabular-nums">
                    {item.duration || '10 min'}
                  </p>
                </div>
              </div>
            )}

            {/* ANNOUNCEMENT TIMING BANNER */}
            {item.type === 'announcement' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#262626] bg-[#0B0B0B] px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-[#D4D4D4]">
                  <Megaphone className="h-4 w-4 text-[#EF3340]" />
                  <span>
                    Published <strong className="text-white">{formatShortDate(item.publishedAtIso)}</strong>
                  </span>
                </div>
                {item.expiresAtIso && (
                  <div className="flex items-center gap-1.5 text-[#A3A3A3] tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-[#EF3340]" />
                    <span>
                      {expiredAnnouncement ? 'Expired on' : 'Active until'}{' '}
                      <strong className="text-white">{formatShortDate(item.expiresAtIso)}</strong>
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* MULTI-IMAGE COLLECTION GRID */}
            {item.type === 'image' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
                  <span className="font-semibold uppercase tracking-wider text-white">
                    Photo Collection ({galleryList.length})
                  </span>
                  <span>Tap any photo to open lightbox &amp; swipe</span>
                </div>
                {galleryList.length === 0 ? (
                  <div className="rounded-xl border border-[#222] bg-[#0B0B0B] p-8 text-center text-xs text-[#8E8E8E]">
                    No images attached to this collection yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {galleryList.map((img, i) => (
                      <button
                        key={img.id || i}
                        type="button"
                        onClick={() => openLightboxAt(i)}
                        className="group rounded-xl border border-[#242424] bg-[#0B0B0B] overflow-hidden text-left hover:border-[#E11D2E] transition-colors cursor-pointer"
                      >
                        <div className="relative aspect-[16/10] bg-[#141414] overflow-hidden">
                          <SmartMediaImage
                            src={img.url}
                            alt={img.caption || `${item.title} photo ${i + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/80 px-2 py-1 text-[10px] font-semibold text-white">
                            <Maximize2 className="h-3 w-3" /> Zoom
                          </span>
                        </div>
                        {(img.caption || img.description) && (
                          <div className="p-3.5 space-y-1">
                            {img.caption && (
                              <p className="text-xs font-bold text-white">{img.caption}</p>
                            )}
                            {img.description && (
                              <p className="text-[11px] text-[#9E9E9E] line-clamp-2">
                                {img.description}
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* OTHER RESOURCE VIEWER (PDF, FILES, EXTERNAL LINKS) */}
            {item.type === 'other' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#262626] bg-[#0B0B0B] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-lg border border-[#3A1B1D] bg-[#19090A] flex items-center justify-center shrink-0">
                      <FileText className="h-5 w-5 text-[#EF3340]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wider text-white truncate">
                        {item.fileName ||
                          OTHER_RESOURCE_TYPE_LABELS[item.resourceType || 'document']}
                      </p>
                      <p className="text-[11px] text-[#8E8E8E] tabular-nums">
                        {OTHER_RESOURCE_TYPE_LABELS[item.resourceType || 'document']}
                        {item.fileSizeBytes ? ` · ${formatFileSize(item.fileSizeBytes)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.attachmentUrl && (
                      <button
                        type="button"
                        disabled={downloading || missingAttachment}
                        onClick={() => void handleDownload()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] hover:bg-[#DC2626] px-4 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{downloading ? 'Preparing...' : 'Download File'}</span>
                      </button>
                    )}
                    {item.externalUrl && isSafeExternalUrl(item.externalUrl) && (
                      <a
                        href={item.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#161616] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E]"
                      >
                        <span>Open External Link</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {downloadError && (
                  <p role="alert" className="text-xs text-[#FCA5A5]">
                    {downloadError}
                  </p>
                )}

                {item.attachmentUrl && (
                  <div>
                    {resolvingAttachment ? (
                      <div className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-8 text-center text-xs text-[#9E9E9E]">
                        Loading resource preview...
                      </div>
                    ) : missingAttachment || !resolvedAttachmentUrl ? (
                      <div className="rounded-xl border border-[#451417] bg-[#19090A] p-5 text-xs text-[#FCA5A5]">
                        This uploaded attachment could not be loaded on this device (it may have been stored locally in another browser cache or removed).
                      </div>
                    ) : isPdfResource ? (
                      <div className="overflow-hidden rounded-xl border border-[#242424] bg-black">
                        <iframe
                          src={resolvedAttachmentUrl}
                          title={item.fileName || item.title}
                          className="h-[460px] w-full border-0"
                        />
                      </div>
                    ) : isImageResource ? (
                      <div className="overflow-hidden rounded-xl border border-[#242424] bg-black flex justify-center">
                        <img
                          src={resolvedAttachmentUrl}
                          alt={item.fileName || item.title}
                          className="max-h-[460px] w-auto object-contain"
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-4 flex items-center gap-2 text-xs text-[#D4D4D4]">
                        <FileCheck2 className="h-4 w-4 text-[#6EE7B7] shrink-0" />
                        <span>
                          Document ready. Click <strong>Download File</strong> above to save and view it on your device.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* GYM INFO STRUCTURED RULE CARDS */}
            {item.type === 'info' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#EF3340]">
                  {renderGymInfoIcon(item.infoIcon)}
                  <span>{item.infoSectionKey?.replace(/_/g, ' ') || 'Facility Section'}</span>
                </div>
                {item.ruleCards && item.ruleCards.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {item.ruleCards.map((rc) => (
                      <div
                        key={rc.id}
                        className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-display text-sm font-bold uppercase text-white">
                            {rc.title}
                          </h4>
                          {rc.badge && (
                            <span className="text-[10px] font-bold uppercase text-[#EF3340] shrink-0">
                              {rc.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#C4C4C4] leading-relaxed">{rc.description}</p>
                        {rc.bullets && rc.bullets.length > 0 && (
                          <ul className="list-disc list-inside space-y-1 text-xs text-[#A3A3A3]">
                            {rc.bullets.map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* WRITTEN ARTICLE / MAIN CONTENT */}
            {item.writtenContent && (
              <div
                className={`rounded-2xl border border-[#222222] bg-[#0B0B0B] p-5 sm:p-6 ${
                  item.type === 'guide' ? 'text-sm sm:text-[15px] leading-7' : 'text-xs sm:text-sm leading-relaxed'
                } text-[#E5E5E5] whitespace-pre-line`}
              >
                {item.type === 'guide' && (
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#EF3340] mb-3">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Educational Guide</span>
                  </div>
                )}
                {item.writtenContent}
              </div>
            )}

            {/* STEP-BY-STEP INSTRUCTIONS */}
            {item.steps && item.steps.length > 0 && (
              <div className="rounded-2xl border border-[#242424] bg-[#0E0E0E] p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#EF3340] flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Step-by-Step Instructions</span>
                </h4>
                <ol className="space-y-2.5">
                  {item.steps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-[#E5E5E5]">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1C0A0C] border border-[#3E181C] text-[11px] font-bold text-[#EF3340] shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed pt-0.5">{st}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* COMMON MISTAKES + SAFETY TIPS GRID */}
            {((item.commonMistakes && item.commonMistakes.length > 0) ||
              (item.safetyTips && item.safetyTips.length > 0)) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {item.commonMistakes && item.commonMistakes.length > 0 && (
                  <div className="rounded-xl border border-[#3A2E14] bg-[#161108] p-4 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#FCD34D] flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Common Mistakes to Avoid</span>
                    </p>
                    <ul className="list-disc list-inside space-y-1.5 text-xs text-[#FDE68A] leading-relaxed">
                      {item.commonMistakes.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.safetyTips && item.safetyTips.length > 0 && (
                  <div className="rounded-xl border border-[#451417] bg-[#19090A] p-4 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#EF3340] flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>Safety Precautions</span>
                    </p>
                    <ul className="list-disc list-inside space-y-1.5 text-xs text-[#FCA5A5] leading-relaxed">
                      {item.safetyTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* TRAINER NOTES */}
            {item.trainerNotes && (
              <div className="rounded-xl border border-[#1E2E26] bg-[#0B1712] p-4 space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#6EE7B7] flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Trainer Coaching Notes</span>
                </p>
                <p className="text-xs sm:text-sm text-[#D1FAE5] leading-relaxed">
                  {item.trainerNotes}
                </p>
              </div>
            )}

            {/* Footer */}
            <div className="pt-4 border-t border-[#202020] flex flex-wrap items-center justify-between gap-3 text-xs text-[#8E8E8E]">
              <span>
                Authored by <strong className="text-white">{item.authorName}</strong>
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#2C2C2C] bg-[#1A1A1A] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] cursor-pointer"
              >
                Close Viewer
              </button>
            </div>
          </div>
        </div>
      </div>

      {lightboxOpen && galleryList.length > 0 && (
        <GymImageLightboxModal
          images={galleryList}
          initialIndex={lightboxIndex}
          title={item.title}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </>
  );
};
