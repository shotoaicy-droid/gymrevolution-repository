import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import { uploadWebsiteImageToCloud } from '../../../../lib/videoMedia';
import { resolveWebsiteAssetUrl } from '../../../../lib/websiteAssets';
import {
  collectBundleMediaRefs,
  eraseUnreferencedWebsiteMedia,
} from '../../../../lib/websiteMediaCleanup';
import {
  WEBSITE_SECTION_META,
  WebsiteContentBundle,
  WebsiteSectionKey,
  WebsiteSectionsData,
} from '../../../../types/website';

interface WebsiteSectionEditorModalProps {
  sectionKey: WebsiteSectionKey | null;
  bundle: WebsiteContentBundle;
  onClose: () => void;
  onApplySectionChange: <K extends WebsiteSectionKey>(
    key: K,
    nextSectionData: WebsiteSectionsData[K],
    nextVisible: boolean
  ) => void;
  onOpenRelatedTab?: (
    tab: 'plans' | 'programs' | 'schedule' | 'gallery' | 'testimonials' | 'about_contact'
  ) => void;
}

const CTA_LINK_PRESETS = [
  { label: 'Homepage Contact Form (#contact)', value: '#contact' },
  { label: 'Homepage Facilities (#facilities)', value: '#facilities' },
  { label: 'Homepage Membership Tiers (#membership)', value: '#membership' },
  { label: 'Member Sign Up Page (/signup)', value: '/signup' },
  { label: 'Membership Plans Page (/membership)', value: '/membership' },
  { label: 'Training Programs Page (/programs)', value: '/programs' },
  { label: 'Class Schedule Page (/schedule)', value: '/schedule' },
  { label: 'Photo & Video Gallery (/gallery)', value: '/gallery' },
  { label: 'About Us Page (/about)', value: '/about' },
  { label: 'Contact & Trial Page (/contact)', value: '/contact' },
];

interface CloudImagePickerProps {
  label: string;
  imageUrl: string;
  imageAlt?: string;
  onChangeUrl: (url: string, storagePath?: string) => void;
  onChangeAlt?: (alt: string) => void;
}

const SectionUploadTrackerContext = createContext<((ref: string) => void) | null>(null);

const CloudImagePicker: React.FC<CloudImagePickerProps> = ({
  label,
  imageUrl,
  imageAlt,
  onChangeUrl,
  onChangeAlt,
}) => {
  const { user, isVerifiedUser, isDemoOverride } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const trackUploadedRef = useContext(SectionUploadTrackerContext);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    setUploading(true);
    setProgress(5);
    try {
      const localPreviewOnly = isDemoOverride || !user || !isVerifiedUser;
      const res = await uploadWebsiteImageToCloud(file, {
        onProgress: (pct) => setProgress(pct),
        localPreviewOnly,
      });
      if (res.storagePath) {
        trackUploadedRef?.(res.storagePath);
      }
      onChangeUrl(res.mediaUrl, res.storagePath);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8]">
          {label}
        </span>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={handleFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#323232] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EF4444]" />
                <span>Uploading {progress}%</span>
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5 text-[#EF4444]" />
                <span>Upload Photo</span>
              </>
            )}
          </button>
        </div>
      </div>

      {uploadError && (
        <div className="rounded-lg border border-[#7F1D1D] bg-[#240B0E] px-3 py-2 text-[11px] text-[#FCA5A5] flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#EF4444]" />
          <span>{uploadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-3 items-center">
        <div className="h-20 w-full sm:w-[110px] rounded-lg border border-[#303030] bg-[#181818] overflow-hidden flex items-center justify-center">
          {imageUrl ? (
            <img
              src={resolveWebsiteAssetUrl(imageUrl)}
              alt={imageAlt || label}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="text-[10px] text-[#666]">No image</span>
          )}
        </div>
        <div className="space-y-2">
          <input
            type="text"
            value={imageUrl}
            onChange={(e) => onChangeUrl(e.target.value)}
            placeholder="Image URL or uploaded cloud URL"
            className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-xs text-white"
          />
          {onChangeAlt && (
            <input
              type="text"
              value={imageAlt || ''}
              onChange={(e) => onChangeAlt(e.target.value)}
              placeholder="Alt description for accessibility"
              className="w-full h-8 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-[11px] text-[#D4D4D4]"
            />
          )}
        </div>
      </div>
    </div>
  );
};

interface CtaFieldProps {
  labelPrefix: string;
  ctaLabel: string;
  ctaLink: string;
  onLabelChange: (val: string) => void;
  onLinkChange: (val: string) => void;
}

const CtaFieldGroup: React.FC<CtaFieldProps> = ({
  labelPrefix,
  ctaLabel,
  ctaLink,
  onLabelChange,
  onLinkChange,
}) => {
  const matchedPreset = CTA_LINK_PRESETS.some((p) => p.value === ctaLink);
  const [forceCustom, setForceCustom] = useState(false);
  const isCustom = forceCustom || !matchedPreset;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#303030] bg-[#101010] p-3.5">
      <div>
        <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
          {labelPrefix} Button Text
        </label>
        <input
          type="text"
          value={ctaLabel}
          onChange={(e) => onLabelChange(e.target.value)}
          className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs text-white"
        />
      </div>
      <div className="space-y-1.5">
        <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
          {labelPrefix} Button Destination
        </label>
        <select
          value={isCustom ? '__custom__' : ctaLink}
          onChange={(e) => {
            if (e.target.value === '__custom__') {
              setForceCustom(true);
            } else {
              setForceCustom(false);
              onLinkChange(e.target.value);
            }
          }}
          className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-xs text-white"
        >
          {CTA_LINK_PRESETS.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {preset.label}
            </option>
          ))}
          <option value="__custom__">Custom destination / URL...</option>
        </select>
        {isCustom && (
          <input
            type="text"
            value={ctaLink}
            onChange={(e) => onLinkChange(e.target.value)}
            placeholder="e.g. #contact, /membership, or https://..."
            className="w-full h-8 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-[11px] text-[#D4D4D4]"
          />
        )}
      </div>
    </div>
  );
};

export const WebsiteSectionEditorModal: React.FC<WebsiteSectionEditorModalProps> = ({
  sectionKey,
  bundle,
  onClose,
  onApplySectionChange,
  onOpenRelatedTab,
}) => {
  const [draftSection, setDraftSection] = useState<WebsiteSectionsData[WebsiteSectionKey] | null>(null);
  const [visible, setVisible] = useState(true);
  const sessionUploadedRefs = useRef<Set<string>>(new Set());

  const trackUploadedRef = (ref: string) => {
    if (ref) sessionUploadedRefs.current.add(ref);
  };

  useEffect(() => {
    if (!sectionKey) {
      setDraftSection(null);
      sessionUploadedRefs.current.clear();
      return;
    }
    sessionUploadedRefs.current.clear();
    setDraftSection(
      JSON.parse(JSON.stringify(bundle.sections[sectionKey])) as WebsiteSectionsData[WebsiteSectionKey]
    );
    setVisible(bundle.sectionVisibility[sectionKey] !== false);
  }, [sectionKey, bundle]);

  if (!sectionKey || !draftSection) return null;

  const meta = WEBSITE_SECTION_META.find((m) => m.key === sectionKey);

  const handleCancel = () => {
    if (sessionUploadedRefs.current.size > 0) {
      const keepRefs = collectBundleMediaRefs(bundle);
      void eraseUnreferencedWebsiteMedia(sessionUploadedRefs.current, keepRefs);
      sessionUploadedRefs.current.clear();
    }
    onClose();
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (sessionUploadedRefs.current.size > 0) {
      const nextBundle: WebsiteContentBundle = {
        ...bundle,
        sections: {
          ...bundle.sections,
          [sectionKey]: draftSection,
        },
      };
      const keepRefs = new Set<string>([
        ...collectBundleMediaRefs(bundle),
        ...collectBundleMediaRefs(nextBundle),
      ]);
      void eraseUnreferencedWebsiteMedia(sessionUploadedRefs.current, keepRefs);
      sessionUploadedRefs.current.clear();
    }
    onApplySectionChange(sectionKey, draftSection as never, visible);
    onClose();
  };

  const renderField = (
    label: string,
    value: string,
    onChange: (next: string) => void,
    multiline = false
  ) => (
    <div>
      <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
        {label}
      </label>
      {multiline ? (
        <textarea
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-[#303030] bg-[#101010] p-2.5 text-xs text-white focus:border-[#DC2626] focus:outline-none"
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
        />
      )}
    </div>
  );

  return (
    <SectionUploadTrackerContext.Provider value={trackUploadedRef}>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-[#303030] bg-[#181818] shadow-2xl overflow-hidden my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] bg-[#101010] px-6 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
              VISUAL SECTION EDITOR
            </p>
            <h3 className="font-display text-lg font-bold uppercase text-white">
              {meta?.label || sectionKey}
            </h3>
            {meta?.description && (
              <p className="text-[11px] text-[#A3A3A3] mt-0.5">{meta.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                visible
                  ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                  : 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]'
              }`}
            >
              {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{visible ? 'Section Visible' : 'Section Hidden'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
          {/* HERO */}
          {sectionKey === 'hero' && (() => {
            const s = draftSection as WebsiteSectionsData['hero'];
            const upd = (patch: Partial<WebsiteSectionsData['hero']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow Badge', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Headline Highlight (Red)', s.headlineHighlight, (v) =>
                    upd({ headlineHighlight: v })
                  )}
                  {renderField('Headline Line 1', s.headlineLine1, (v) =>
                    upd({ headlineLine1: v })
                  )}
                  {renderField('Headline Line 2', s.headlineLine2, (v) =>
                    upd({ headlineLine2: v })
                  )}
                </div>
                {renderField('Hero Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                <CloudImagePicker
                  label="Hero Background Image"
                  imageUrl={s.backgroundImageUrl}
                  imageAlt={s.backgroundImageAlt}
                  onChangeUrl={(url, storagePath) =>
                    upd({ backgroundImageUrl: url, backgroundStoragePath: storagePath })
                  }
                  onChangeAlt={(alt) => upd({ backgroundImageAlt: alt })}
                />
                <CtaFieldGroup
                  labelPrefix="Primary"
                  ctaLabel={s.primaryCtaLabel}
                  ctaLink={s.primaryCtaLink}
                  onLabelChange={(v) => upd({ primaryCtaLabel: v })}
                  onLinkChange={(v) => upd({ primaryCtaLink: v })}
                />
                <CtaFieldGroup
                  labelPrefix="Secondary"
                  ctaLabel={s.secondaryCtaLabel}
                  ctaLink={s.secondaryCtaLink}
                  onLabelChange={(v) => upd({ secondaryCtaLabel: v })}
                  onLinkChange={(v) => upd({ secondaryCtaLink: v })}
                />
                <div className="space-y-2.5 pt-2 border-t border-[#303030]">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold uppercase text-white">
                      Hero Key Standards Cards ({s.standards.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        upd({
                          standards: [
                            ...s.standards,
                            {
                              id: `std_${Date.now().toString(36)}`,
                              icon: 'verified',
                              title: 'NEW HIGHLIGHT',
                              description: 'Describe this highlight clearly.',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add Card
                    </button>
                  </div>
                  {s.standards.map((std, idx) => (
                    <div
                      key={std.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-[#EF4444]">
                          Standard #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            upd({ standards: s.standards.filter((_, i) => i !== idx) })
                          }
                          className="text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {renderField('Title', std.title, (v) =>
                          upd({
                            standards: s.standards.map((x, i) =>
                              i === idx ? { ...x, title: v } : x
                            ),
                          })
                        )}
                        {renderField('Material Icon Name', std.icon, (v) =>
                          upd({
                            standards: s.standards.map((x, i) =>
                              i === idx ? { ...x, icon: v } : x
                            ),
                          })
                        )}
                      </div>
                      {renderField('Description', std.description, (v) =>
                        upd({
                          standards: s.standards.map((x, i) =>
                            i === idx ? { ...x, description: v } : x
                          ),
                        })
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* ABOUT */}
          {sectionKey === 'about' && (() => {
            const s = draftSection as WebsiteSectionsData['about'];
            const upd = (patch: Partial<WebsiteSectionsData['about']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Section Title', s.title, (v) => upd({ title: v }))}
                  {renderField('Photo Overlay Label', s.imageBadgeLabel, (v) =>
                    upd({ imageBadgeLabel: v })
                  )}
                  {renderField('Photo Overlay Title', s.imageBadgeTitle, (v) =>
                    upd({ imageBadgeTitle: v })
                  )}
                </div>
                <CloudImagePicker
                  label="About Feature Primary Image"
                  imageUrl={s.imageUrl}
                  imageAlt={s.imageAlt}
                  onChangeUrl={(url, storagePath) =>
                    upd({ imageUrl: url, imageStoragePath: storagePath })
                  }
                  onChangeAlt={(alt) => upd({ imageAlt: alt })}
                />
                <div className="space-y-3 pt-3 border-t border-[#303030]">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold uppercase text-white">
                      About Showcase Slider Photos ({Array.isArray(s.images) ? s.images.length : 0})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        upd({
                          images: [
                            ...(Array.isArray(s.images) ? s.images : []),
                            {
                              id: `abt_img_${Date.now().toString(36)}`,
                              imageUrl: '',
                              imageAlt: 'Gym training showcase photo',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add Slide Photo
                    </button>
                  </div>
                  {Array.isArray(s.images) && s.images.map((img, idx) => (
                    <div
                      key={img.id || idx}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#EF4444]">
                          Slider Photo #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            upd({ images: s.images.filter((_, i) => i !== idx) })
                          }
                          className="text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <CloudImagePicker
                        label={`Slider Photo #${idx + 1}`}
                        imageUrl={img.imageUrl}
                        imageAlt={img.imageAlt}
                        onChangeUrl={(url, storagePath) =>
                          upd({
                            images: s.images.map((x, i) =>
                              i === idx ? { ...x, imageUrl: url, storagePath } : x
                            ),
                          })
                        }
                        onChangeAlt={(alt) =>
                          upd({
                            images: s.images.map((x, i) =>
                              i === idx ? { ...x, imageAlt: alt } : x
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
                {renderField('Paragraph 1', s.paragraph1, (v) => upd({ paragraph1: v }), true)}
                {renderField('Paragraph 2', s.paragraph2, (v) => upd({ paragraph2: v }), true)}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Callout Heading', s.calloutTitle, (v) =>
                    upd({ calloutTitle: v })
                  )}
                  {renderField('Callout Text', s.calloutBody, (v) => upd({ calloutBody: v }))}
                </div>
                <div className="space-y-2.5 pt-2 border-t border-[#303030]">
                  <p className="font-semibold uppercase text-white">
                    About Pillars ({s.pillars.length})
                  </p>
                  {s.pillars.map((p, idx) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {renderField('Pillar Title', p.title, (v) =>
                          upd({
                            pillars: s.pillars.map((x, i) =>
                              i === idx ? { ...x, title: v } : x
                            ),
                          })
                        )}
                        {renderField('Material Icon', p.icon, (v) =>
                          upd({
                            pillars: s.pillars.map((x, i) =>
                              i === idx ? { ...x, icon: v } : x
                            ),
                          })
                        )}
                      </div>
                      {renderField('Description', p.description, (v) =>
                        upd({
                          pillars: s.pillars.map((x, i) =>
                            i === idx ? { ...x, description: v } : x
                          ),
                        })
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* FACILITIES */}
          {sectionKey === 'facilities' && (() => {
            const s = draftSection as WebsiteSectionsData['facilities'];
            const upd = (patch: Partial<WebsiteSectionsData['facilities']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                {renderField(
                  'Facility Walkthrough Note',
                  s.disclaimerText,
                  (v) => upd({ disclaimerText: v }),
                  true
                )}
                <CtaFieldGroup
                  labelPrefix="Tour Banner"
                  ctaLabel={s.ctaLabel}
                  ctaLink={s.ctaLink}
                  onLabelChange={(v) => upd({ ctaLabel: v })}
                  onLinkChange={(v) => upd({ ctaLink: v })}
                />
                <div className="space-y-3 pt-2 border-t border-[#303030]">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold uppercase text-white">
                      Facility Zone Cards ({s.items.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        upd({
                          items: [
                            ...s.items,
                            {
                              id: `fac_${Date.now().toString(36)}`,
                              title: 'NEW TRAINING ZONE',
                              description: 'Describe available equipment in this zone.',
                              tag: 'TRAINING AREA',
                              imageUrl: '',
                              imageAlt: 'Gym facility zone',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add Facility Card
                    </button>
                  </div>
                  {s.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#EF4444]">
                          Facility #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            upd({ items: s.items.filter((_, i) => i !== idx) })
                          }
                          className="text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {renderField('Zone Title', item.title, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, title: v } : x
                            ),
                          })
                        )}
                        {renderField('Badge Tag', item.tag, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, tag: v } : x
                            ),
                          })
                        )}
                      </div>
                      {renderField('Description', item.description, (v) =>
                        upd({
                          items: s.items.map((x, i) =>
                            i === idx ? { ...x, description: v } : x
                          ),
                        })
                      )}
                      <CloudImagePicker
                        label={`Photo — ${item.title || 'Facility'}`}
                        imageUrl={item.imageUrl}
                        imageAlt={item.imageAlt}
                        onChangeUrl={(url, storagePath) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, imageUrl: url, storagePath } : x
                            ),
                          })
                        }
                        onChangeAlt={(alt) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, imageAlt: alt } : x
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* TRAINING */}
          {sectionKey === 'training' && (() => {
            const s = draftSection as WebsiteSectionsData['training'];
            const upd = (patch: Partial<WebsiteSectionsData['training']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                {onOpenRelatedTab && (
                  <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#BFDBFE]">
                      Individual training program cards come from the Programs Manager.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRelatedTab('programs');
                      }}
                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer"
                    >
                      Open Programs Manager
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#303030]">
                  {renderField('Highlights Eyebrow', s.highlightsEyebrow, (v) =>
                    upd({ highlightsEyebrow: v })
                  )}
                  {renderField('Highlights Title', s.highlightsTitle, (v) =>
                    upd({ highlightsTitle: v })
                  )}
                </div>
                {renderField('Highlights Subtitle', s.highlightsSubtitle, (v) =>
                  upd({ highlightsSubtitle: v })
                )}
                <div className="space-y-2.5">
                  <p className="font-semibold uppercase text-white">
                    Service Highlights ({s.highlights.length})
                  </p>
                  {s.highlights.map((hl, idx) => (
                    <div
                      key={hl.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {renderField('Title', hl.title, (v) =>
                          upd({
                            highlights: s.highlights.map((x, i) =>
                              i === idx ? { ...x, title: v } : x
                            ),
                          })
                        )}
                        {renderField('Tag', hl.tag, (v) =>
                          upd({
                            highlights: s.highlights.map((x, i) =>
                              i === idx ? { ...x, tag: v } : x
                            ),
                          })
                        )}
                        {renderField('Icon', hl.icon, (v) =>
                          upd({
                            highlights: s.highlights.map((x, i) =>
                              i === idx ? { ...x, icon: v } : x
                            ),
                          })
                        )}
                      </div>
                      {renderField('Description', hl.description, (v) =>
                        upd({
                          highlights: s.highlights.map((x, i) =>
                            i === idx ? { ...x, description: v } : x
                          ),
                        })
                      )}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#303030]">
                  {renderField('Philosophy Eyebrow', s.philosophyEyebrow, (v) =>
                    upd({ philosophyEyebrow: v })
                  )}
                  {renderField('Philosophy Badge', s.philosophyBadge, (v) =>
                    upd({ philosophyBadge: v })
                  )}
                  {renderField('Quote', s.philosophyQuote, (v) =>
                    upd({ philosophyQuote: v })
                  )}
                </div>
              </div>
            );
          })()}

          {/* TRAINERS */}
          {sectionKey === 'trainers' && (() => {
            const s = draftSection as WebsiteSectionsData['trainers'];
            const upd = (patch: Partial<WebsiteSectionsData['trainers']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                  {renderField('Side Badge', s.badgeText, (v) => upd({ badgeText: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                <div className="space-y-3 pt-2 border-t border-[#303030]">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold uppercase text-white">
                      Trainer Cards ({s.items.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        upd({
                          items: [
                            ...s.items,
                            {
                              id: `trn_${Date.now().toString(36)}`,
                              name: 'Certified Coach',
                              specialty: 'STRENGTH & CONDITIONING',
                              roleTitle: 'Floor Trainer',
                              credentials: 'Certified Fitness Coach',
                              bio: 'Supports technique, progression, and consistent habits.',
                              footerTag: 'COACHING',
                              imageUrl: '',
                              imageAlt: 'Gym Revolution Trainer',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add Coach Card
                    </button>
                  </div>
                  {s.items.map((t, idx) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#EF4444]">
                          Coach #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            upd({ items: s.items.filter((_, i) => i !== idx) })
                          }
                          className="text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {renderField('Display Name', t.name, (v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, name: v } : x)),
                          })
                        )}
                        {renderField('Specialty Label', t.specialty, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, specialty: v } : x
                            ),
                          })
                        )}
                        {renderField('Role Title', t.roleTitle, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, roleTitle: v } : x
                            ),
                          })
                        )}
                        {renderField('Credentials / Certification', t.credentials, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, credentials: v } : x
                            ),
                          })
                        )}
                        {renderField('Footer Tag', t.footerTag, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, footerTag: v } : x
                            ),
                          })
                        )}
                      </div>
                      {renderField('Bio Summary', t.bio, (v) =>
                        upd({
                          items: s.items.map((x, i) => (i === idx ? { ...x, bio: v } : x)),
                        })
                      )}
                      <CloudImagePicker
                        label={`Photo — ${t.name}`}
                        imageUrl={t.imageUrl}
                        imageAlt={t.imageAlt}
                        onChangeUrl={(url, storagePath) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, imageUrl: url, storagePath } : x
                            ),
                          })
                        }
                        onChangeAlt={(alt) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, imageAlt: alt } : x
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* CLASSES */}
          {sectionKey === 'classes' && (() => {
            const s = draftSection as WebsiteSectionsData['classes'];
            const upd = (patch: Partial<WebsiteSectionsData['classes']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                {onOpenRelatedTab && (
                  <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#BFDBFE]">
                      Weekly class timings & slots are synced from the Schedule Manager.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRelatedTab('schedule');
                      }}
                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer"
                    >
                      Open Schedule Manager
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                {renderField('Batch Schedule Notice', s.noticeText, (v) =>
                  upd({ noticeText: v })
                )}
                <CtaFieldGroup
                  labelPrefix="Schedule CTA"
                  ctaLabel={s.ctaLabel}
                  ctaLink={s.ctaLink}
                  onLabelChange={(v) => upd({ ctaLabel: v })}
                  onLinkChange={(v) => upd({ ctaLink: v })}
                />
                <div className="space-y-3 pt-2 border-t border-[#303030]">
                  <p className="font-semibold uppercase text-white">
                    Featured Studio Cards ({s.items.length})
                  </p>
                  {s.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {renderField('Class Title', item.title, (v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, title: v } : x)),
                          })
                        )}
                        {renderField('Top Badge', item.badge, (v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, badge: v } : x)),
                          })
                        )}
                        {renderField('Footer Tag', item.footerTag, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, footerTag: v } : x
                            ),
                          })
                        )}
                      </div>
                      {renderField('Description', item.description, (v) =>
                        upd({
                          items: s.items.map((x, i) =>
                            i === idx ? { ...x, description: v } : x
                          ),
                        })
                      )}
                      <CloudImagePicker
                        label={`Photo — ${item.title}`}
                        imageUrl={item.imageUrl}
                        imageAlt={item.imageAlt}
                        onChangeUrl={(url, storagePath) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, imageUrl: url, storagePath } : x
                            ),
                          })
                        }
                        onChangeAlt={(alt) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, imageAlt: alt } : x
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* MEMBERSHIP HEADER */}
          {sectionKey === 'membership' && (() => {
            const s = draftSection as WebsiteSectionsData['membership'];
            const upd = (patch: Partial<WebsiteSectionsData['membership']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                {onOpenRelatedTab && (
                  <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#BFDBFE]">
                      Membership plans & pricing are synced directly from Membership Plans catalog.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRelatedTab('plans');
                      }}
                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer"
                    >
                      Manage Plans
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                {renderField('Front Desk Note', s.deskNote, (v) => upd({ deskNote: v }), true)}
                <CtaFieldGroup
                  labelPrefix="Desk Note CTA"
                  ctaLabel={s.deskCtaLabel}
                  ctaLink={s.deskCtaLink}
                  onLabelChange={(v) => upd({ deskCtaLabel: v })}
                  onLinkChange={(v) => upd({ deskCtaLink: v })}
                />
              </div>
            );
          })()}

          {/* BENEFITS */}
          {sectionKey === 'benefits' && (() => {
            const s = draftSection as WebsiteSectionsData['benefits'];
            const upd = (patch: Partial<WebsiteSectionsData['benefits']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                {renderField('Personal Training Note Title', s.ptNoteTitle, (v) =>
                  upd({ ptNoteTitle: v })
                )}
                {renderField(
                  'Personal Training Note Body',
                  s.ptNoteBody,
                  (v) => upd({ ptNoteBody: v }),
                  true
                )}
                <div className="space-y-2.5 pt-2 border-t border-[#303030]">
                  <p className="font-semibold uppercase text-white">
                    Privilege Cards ({s.items.length})
                  </p>
                  {s.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {renderField('Title', item.title, (v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, title: v } : x)),
                          })
                        )}
                        {renderField('Footer Tag', item.footerTag, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, footerTag: v } : x
                            ),
                          })
                        )}
                        {renderField('Icon', item.icon, (v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, icon: v } : x)),
                          })
                        )}
                      </div>
                      {renderField('Description', item.description, (v) =>
                        upd({
                          items: s.items.map((x, i) =>
                            i === idx ? { ...x, description: v } : x
                          ),
                        })
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* OFFERS */}
          {sectionKey === 'offers' && (() => {
            const s = draftSection as WebsiteSectionsData['offers'];
            const upd = (patch: Partial<WebsiteSectionsData['offers']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                <div className="space-y-3 pt-2 border-t border-[#303030]">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold uppercase text-white">
                      Offer Cards ({s.items.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        upd({
                          items: [
                            ...s.items,
                            {
                              id: `off_${Date.now().toString(36)}`,
                              badge: 'LIMITED OFFER',
                              durationBadge: '6 MONTHS',
                              title: 'SEASONAL PASS',
                              description: 'Special rate available at reception.',
                              priceDisplay: '₹3,999',
                              priceSuffix: 'for 6 Months',
                              features: ['All strength & cardio equipment included'],
                              ctaLabel: 'Enquire Now',
                              ctaLink: '#contact',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add Offer Card
                    </button>
                  </div>
                  {s.items.map((offer, idx) => (
                    <div
                      key={offer.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#EF4444]">
                          Offer #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            upd({ items: s.items.filter((_, i) => i !== idx) })
                          }
                          className="text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {renderField('Title', offer.title, (v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, title: v } : x)),
                          })
                        )}
                        {renderField('Badge', offer.badge, (v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, badge: v } : x)),
                          })
                        )}
                        {renderField('Duration Pill', offer.durationBadge, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, durationBadge: v } : x
                            ),
                          })
                        )}
                        {renderField('Price Label', offer.priceDisplay, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, priceDisplay: v } : x
                            ),
                          })
                        )}
                        {renderField('Price Suffix', offer.priceSuffix, (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, priceSuffix: v } : x
                            ),
                          })
                        )}
                      </div>
                      <CtaFieldGroup
                        labelPrefix="Offer Action"
                        ctaLabel={offer.ctaLabel}
                        ctaLink={offer.ctaLink}
                        onLabelChange={(v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, ctaLabel: v } : x)),
                          })
                        }
                        onLinkChange={(v) =>
                          upd({
                            items: s.items.map((x, i) => (i === idx ? { ...x, ctaLink: v } : x)),
                          })
                        }
                      />
                      <CloudImagePicker
                        label={`Offer Photo — ${offer.title || 'Offer'}`}
                        imageUrl={offer.imageUrl || ''}
                        imageAlt={offer.imageAlt || offer.title}
                        onChangeUrl={(url, storagePath) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, imageUrl: url, storagePath } : x
                            ),
                          })
                        }
                        onChangeAlt={(alt) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, imageAlt: alt } : x
                            ),
                          })
                        }
                      />
                      {renderField('Description', offer.description, (v) =>
                        upd({
                          items: s.items.map((x, i) =>
                            i === idx ? { ...x, description: v } : x
                          ),
                        })
                      )}
                      {renderField(
                        'Bullet Points (one per line)',
                        offer.features.join('\n'),
                        (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    features: v
                                      .split('\n')
                                      .map((line) => line.trim())
                                      .filter(Boolean),
                                  }
                                : x
                            ),
                          }),
                        true
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* TESTIMONIALS HEADER */}
          {sectionKey === 'testimonials' && (() => {
            const s = draftSection as WebsiteSectionsData['testimonials'];
            const upd = (patch: Partial<WebsiteSectionsData['testimonials']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                {onOpenRelatedTab && (
                  <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#BFDBFE]">
                      Manage published testimonials in Testimonials Manager. Section hides live when 0 published reviews exist.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRelatedTab('testimonials');
                      }}
                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer"
                    >
                      Manage Testimonials
                    </button>
                  </div>
                )}
                {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                {renderField('Title', s.title, (v) => upd({ title: v }))}
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
              </div>
            );
          })()}

          {/* GALLERY HEADER */}
          {sectionKey === 'gallery' && (() => {
            const s = draftSection as WebsiteSectionsData['gallery'];
            const upd = (patch: Partial<WebsiteSectionsData['gallery']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                {onOpenRelatedTab && (
                  <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#BFDBFE]">
                      Upload, hide, or delete gallery photos/videos inside the Gallery Manager.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRelatedTab('gallery');
                      }}
                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer"
                    >
                      Open Gallery Manager
                    </button>
                  </div>
                )}
                {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                {renderField('Title', s.title, (v) => upd({ title: v }))}
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
              </div>
            );
          })()}

          {/* ENQUIRY BANNER */}
          {sectionKey === 'enquiryBanner' && (() => {
            const s = draftSection as WebsiteSectionsData['enquiryBanner'];
            const upd = (patch: Partial<WebsiteSectionsData['enquiryBanner']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                {renderField('Title', s.title, (v) => upd({ title: v }))}
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                {renderField('Footnote', s.footnote, (v) => upd({ footnote: v }))}
              </div>
            );
          })()}

          {/* FAQ */}
          {sectionKey === 'faq' && (() => {
            const s = draftSection as WebsiteSectionsData['faq'];
            const upd = (patch: Partial<WebsiteSectionsData['faq']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                <div className="space-y-3 pt-2 border-t border-[#303030]">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold uppercase text-white">
                      Questions ({s.items.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        upd({
                          items: [
                            ...s.items,
                            {
                              id: `faq_${Date.now().toString(36)}`,
                              question: 'New question',
                              answer: 'Provide a concise, helpful answer.',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add FAQ
                    </button>
                  </div>
                  {s.items.map((faq, idx) => (
                    <div
                      key={faq.id}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#EF4444]">
                          FAQ #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            upd({ items: s.items.filter((_, i) => i !== idx) })
                          }
                          className="text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {renderField('Question', faq.question, (v) =>
                        upd({
                          items: s.items.map((x, i) =>
                            i === idx ? { ...x, question: v } : x
                          ),
                        })
                      )}
                      {renderField(
                        'Answer',
                        faq.answer,
                        (v) =>
                          upd({
                            items: s.items.map((x, i) =>
                              i === idx ? { ...x, answer: v } : x
                            ),
                          }),
                        true
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* CONTACT */}
          {sectionKey === 'contact' && (() => {
            const s = draftSection as WebsiteSectionsData['contact'];
            const upd = (patch: Partial<WebsiteSectionsData['contact']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                {onOpenRelatedTab && (
                  <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#BFDBFE]">
                      Phone, WhatsApp, Email, and Address are shared with About &amp; Contact Settings.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRelatedTab('about_contact');
                      }}
                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer"
                    >
                      Edit Contact Details
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Heading Prefix', s.titlePrefix, (v) =>
                    upd({ titlePrefix: v })
                  )}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Form Title', s.formTitle, (v) => upd({ formTitle: v }))}
                  {renderField('Submit Button Text', s.submitLabel, (v) =>
                    upd({ submitLabel: v })
                  )}
                </div>
                {renderField('Form Subtitle', s.formSubtitle, (v) =>
                  upd({ formSubtitle: v })
                )}
              </div>
            );
          })()}

          {/* LOCATION */}
          {sectionKey === 'location' && (() => {
            const s = draftSection as WebsiteSectionsData['location'];
            const upd = (patch: Partial<WebsiteSectionsData['location']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Title', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                {renderField('Directions Button Label', s.directionsLabel, (v) =>
                  upd({ directionsLabel: v })
                )}
                {renderField('Google Maps Embed URL', s.mapEmbedUrl, (v) =>
                  upd({ mapEmbedUrl: v })
                )}
              </div>
            );
          })()}

          {/* HOURS */}
          {sectionKey === 'hours' && (() => {
            const s = draftSection as WebsiteSectionsData['hours'];
            const upd = (patch: Partial<WebsiteSectionsData['hours']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                {onOpenRelatedTab && (
                  <div className="rounded-xl border border-[#1E3A5F] bg-[#0B1726] p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#BFDBFE]">
                      Daily opening times come directly from Club Operating Hours.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRelatedTab('about_contact');
                      }}
                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer"
                    >
                      Edit Opening Hours
                    </button>
                  </div>
                )}
                {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                {renderField('Title', s.title, (v) => upd({ title: v }))}
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                {renderField('Schedule Badge Text', s.badgeText, (v) =>
                  upd({ badgeText: v })
                )}
              </div>
            );
          })()}

          {/* FINAL CTA */}
          {sectionKey === 'finalCta' && (() => {
            const s = draftSection as WebsiteSectionsData['finalCta'];
            const upd = (patch: Partial<WebsiteSectionsData['finalCta']>) =>
              setDraftSection({ ...s, ...patch });
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {renderField('Eyebrow', s.eyebrow, (v) => upd({ eyebrow: v }))}
                  {renderField('Headline', s.title, (v) => upd({ title: v }))}
                </div>
                {renderField('Subtitle', s.subtitle, (v) => upd({ subtitle: v }), true)}
                <CloudImagePicker
                  label="Bottom Banner Background Image"
                  imageUrl={s.backgroundImageUrl}
                  imageAlt={s.backgroundImageAlt}
                  onChangeUrl={(url, storagePath) =>
                    upd({ backgroundImageUrl: url, backgroundStoragePath: storagePath })
                  }
                  onChangeAlt={(alt) => upd({ backgroundImageAlt: alt })}
                />
                <CtaFieldGroup
                  labelPrefix="Primary"
                  ctaLabel={s.primaryCtaLabel}
                  ctaLink={s.primaryCtaLink}
                  onLabelChange={(v) => upd({ primaryCtaLabel: v })}
                  onLinkChange={(v) => upd({ primaryCtaLink: v })}
                />
                <CtaFieldGroup
                  labelPrefix="Secondary"
                  ctaLabel={s.secondaryCtaLabel}
                  ctaLink={s.secondaryCtaLink}
                  onLabelChange={(v) => upd({ secondaryCtaLabel: v })}
                  onLinkChange={(v) => upd({ secondaryCtaLink: v })}
                />
              </div>
            );
          })()}

          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#303030]">
            <button
              type="button"
              onClick={handleCancel}
              className="h-10 rounded-xl border border-[#303030] bg-[#181818] px-4 font-display text-xs font-bold uppercase tracking-wider text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
            >
              Apply Section Changes
            </button>
          </div>
        </form>
      </div>
    </div>
    </SectionUploadTrackerContext.Provider>
  );
};
