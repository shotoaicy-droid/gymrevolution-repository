import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import { uploadWebsiteImageToCloud } from '../../../../lib/videoMedia';
import { resolveWebsiteAssetUrl } from '../../../../lib/websiteAssets';
import { WebsiteAboutPageContent } from '../../../../types/website';

export type AboutPageEditFocus =
  | 'story'
  | 'philosophy'
  | 'zones'
  | 'pillars'
  | 'equipment'
  | 'all';

interface AboutPageEditorModalProps {
  open: boolean;
  focusSection: AboutPageEditFocus;
  aboutPage: WebsiteAboutPageContent;
  onClose: () => void;
  onApply: (nextAboutPage: WebsiteAboutPageContent) => void;
}

const FOCUS_TABS: Array<{ id: Exclude<AboutPageEditFocus, 'all'>; label: string }> = [
  { id: 'story', label: 'Gym Story & Photo' },
  { id: 'philosophy', label: 'Philosophy' },
  { id: 'zones', label: 'Facility Zones' },
  { id: 'pillars', label: 'Why Choose Us' },
  { id: 'equipment', label: 'Programs Equipment' },
];

export const AboutPageEditorModal: React.FC<AboutPageEditorModalProps> = ({
  open,
  focusSection,
  aboutPage,
  onClose,
  onApply,
}) => {
  const [draft, setDraft] = useState<WebsiteAboutPageContent>(() =>
    JSON.parse(JSON.stringify(aboutPage)) as WebsiteAboutPageContent
  );
  const [activeSubTab, setActiveSubTab] = useState<Exclude<AboutPageEditFocus, 'all'>>(
    focusSection === 'all' ? 'story' : focusSection
  );
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(JSON.parse(JSON.stringify(aboutPage)) as WebsiteAboutPageContent);
    setActiveSubTab(focusSection === 'all' ? 'story' : focusSection);
    setUploadError('');
  }, [open, focusSection, aboutPage]);

  if (!open) return null;

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    setUploading(true);
    setUploadProgress(5);
    try {
      const res = await uploadWebsiteImageToCloud(file, {
        onProgress: (pct) => setUploadProgress(pct),
      });
      setDraft((prev) => ({
        ...prev,
        environmentImageUrl: res.mediaUrl,
        environmentStoragePath: res.storagePath,
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Facility photo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onApply(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-[#2A2A2A] bg-[#111111] shadow-2xl overflow-hidden my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#202020] bg-[#0B0B0B] px-6 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
              PUBLIC PAGE EDITOR &middot; ABOUT &amp; FACILITY ZONES
            </p>
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Edit About &amp; Facility Information
            </h3>
            <p className="text-[11px] text-[#8E8E8E] mt-0.5">
              Changes apply to your working draft on /about and /programs until you publish live.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8E8E8E] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#202020] bg-[#0F0F0F] px-6 py-2.5">
          {FOCUS_TABS.map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E11D2E] text-white'
                    : 'border border-[#242424] bg-[#171717] text-[#A3A3A3] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="p-6 max-h-[70vh] overflow-y-auto space-y-5 text-xs">
          {activeSubTab === 'story' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
                    Section Eyebrow
                  </label>
                  <input
                    type="text"
                    value={draft.eyebrow}
                    onChange={(e) => setDraft({ ...draft, eyebrow: e.target.value })}
                    className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
                    Main Headline
                  </label>
                  <input
                    type="text"
                    value={draft.headline}
                    onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
                    className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
                  Story Paragraphs (separate each paragraph with a blank line)
                </label>
                <textarea
                  rows={5}
                  value={draft.storyParagraphs.join('\n\n')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      storyParagraphs: e.target.value
                        .split(/\n{2,}/)
                        .map((p) => p.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
                />
              </div>

              <div className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B8B8B8]">
                    Facility Showcase Photo
                  </span>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#323232] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer disabled:opacity-50"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EF3340]" />
                          <span>Uploading {uploadProgress}%</span>
                        </>
                      ) : (
                        <>
                          <Upload className="h-3.5 w-3.5 text-[#EF3340]" />
                          <span>Upload Photo</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                {uploadError && (
                  <div className="rounded-lg border border-[#7F1D1D] bg-[#240B0E] px-3 py-2 text-[11px] text-[#FCA5A5] flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#EF3340]" />
                    <span>{uploadError}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-3 items-center">
                  <div className="h-20 w-full sm:w-[110px] rounded-lg border border-[#222] bg-[#141414] overflow-hidden flex items-center justify-center">
                    {draft.environmentImageUrl ? (
                      <img
                        src={resolveWebsiteAssetUrl(draft.environmentImageUrl)}
                        alt={draft.environmentImageAlt || 'About Gym Revolution'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] text-[#666]">No image</span>
                    )}
                  </div>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={draft.environmentImageUrl}
                      onChange={(e) =>
                        setDraft({ ...draft, environmentImageUrl: e.target.value })
                      }
                      placeholder="Image URL or uploaded cloud URL"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#141414] px-2.5 text-white"
                    />
                    <input
                      type="text"
                      value={draft.environmentImageAlt}
                      onChange={(e) =>
                        setDraft({ ...draft, environmentImageAlt: e.target.value })
                      }
                      placeholder="Accessible image description"
                      className="w-full h-8 rounded-lg border border-[#262626] bg-[#141414] px-2.5 text-[11px] text-[#D4D4D4]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'philosophy' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
                  Philosophy Section Heading
                </label>
                <input
                  type="text"
                  value={draft.philosophyTitle}
                  onChange={(e) => setDraft({ ...draft, philosophyTitle: e.target.value })}
                  className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div className="space-y-2.5 pt-2 border-t border-[#202020]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase text-white">
                    Philosophy Pillars ({draft.philosophyPoints.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        philosophyPoints: [
                          ...draft.philosophyPoints,
                          {
                            id: `phil_${Date.now().toString(36)}`,
                            label: 'New Principle',
                            detail: 'Describe how members train under this coaching principle.',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2C2C2C] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Add Pillar
                  </button>
                </div>
                {draft.philosophyPoints.map((pt, idx) => (
                  <div
                    key={pt.id}
                    className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase text-[#EF3340]">
                        Principle #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            philosophyPoints: draft.philosophyPoints.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#8E8E8E] hover:text-[#EF3340] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={pt.label}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          philosophyPoints: draft.philosophyPoints.map((x, i) =>
                            i === idx ? { ...x, label: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Principle title"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#141414] px-3 text-white"
                    />
                    <textarea
                      rows={2}
                      value={pt.detail}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          philosophyPoints: draft.philosophyPoints.map((x, i) =>
                            i === idx ? { ...x, detail: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Principle explanation"
                      className="w-full rounded-lg border border-[#262626] bg-[#141414] p-2.5 text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSubTab === 'zones' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
                  Facility Breakdown Heading
                </label>
                <input
                  type="text"
                  value={draft.facilityZonesTitle}
                  onChange={(e) => setDraft({ ...draft, facilityZonesTitle: e.target.value })}
                  className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div className="space-y-2.5 pt-2 border-t border-[#202020]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase text-white">
                    Facility Zones ({draft.facilityZones.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        facilityZones: [
                          ...draft.facilityZones,
                          {
                            id: `zone_${Date.now().toString(36)}`,
                            name: 'New Training Zone',
                            note: 'Describe available equipment and workout focus.',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2C2C2C] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Add Zone
                  </button>
                </div>
                {draft.facilityZones.map((zone, idx) => (
                  <div
                    key={zone.id}
                    className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase text-[#EF3340]">
                        Zone 0{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            facilityZones: draft.facilityZones.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#8E8E8E] hover:text-[#EF3340] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={zone.name}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          facilityZones: draft.facilityZones.map((x, i) =>
                            i === idx ? { ...x, name: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Zone name"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#141414] px-3 text-white"
                    />
                    <textarea
                      rows={2}
                      value={zone.note}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          facilityZones: draft.facilityZones.map((x, i) =>
                            i === idx ? { ...x, note: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Zone details"
                      className="w-full rounded-lg border border-[#262626] bg-[#141414] p-2.5 text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSubTab === 'pillars' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
                  Why Choose Section Heading
                </label>
                <input
                  type="text"
                  value={draft.whyChooseTitle}
                  onChange={(e) => setDraft({ ...draft, whyChooseTitle: e.target.value })}
                  className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div className="space-y-2.5 pt-2 border-t border-[#202020]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase text-white">
                    Highlight Cards ({draft.whyChoosePillars.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        whyChoosePillars: [
                          ...draft.whyChoosePillars,
                          {
                            id: `pillar_${Date.now().toString(36)}`,
                            indexLabel: `0${draft.whyChoosePillars.length + 1}`,
                            title: 'New Highlight',
                            description: 'Explain what sets Gym Revolution apart.',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2C2C2C] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Add Card
                  </button>
                </div>
                {draft.whyChoosePillars.map((pillar, idx) => (
                  <div
                    key={pillar.id}
                    className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase text-[#EF3340]">
                        Card #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            whyChoosePillars: draft.whyChoosePillars.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#8E8E8E] hover:text-[#EF3340] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] gap-2">
                      <input
                        type="text"
                        value={pillar.indexLabel}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            whyChoosePillars: draft.whyChoosePillars.map((x, i) =>
                              i === idx ? { ...x, indexLabel: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="01"
                        className="w-full h-9 rounded-lg border border-[#262626] bg-[#141414] px-3 text-white tabular-nums"
                      />
                      <input
                        type="text"
                        value={pillar.title}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            whyChoosePillars: draft.whyChoosePillars.map((x, i) =>
                              i === idx ? { ...x, title: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Card title"
                        className="w-full h-9 rounded-lg border border-[#262626] bg-[#141414] px-3 text-white"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={pillar.description}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          whyChoosePillars: draft.whyChoosePillars.map((x, i) =>
                            i === idx ? { ...x, description: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Card description"
                      className="w-full rounded-lg border border-[#262626] bg-[#141414] p-2.5 text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSubTab === 'equipment' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-[#B8B8B8] mb-1">
                  Programs Equipment Section Title (/programs)
                </label>
                <input
                  type="text"
                  value={draft.equipmentZonesTitle}
                  onChange={(e) => setDraft({ ...draft, equipmentZonesTitle: e.target.value })}
                  className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div className="space-y-2.5 pt-2 border-t border-[#202020]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase text-white">
                    Equipment Zone Rows ({draft.equipmentOverview.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        equipmentOverview: [
                          ...draft.equipmentOverview,
                          {
                            id: `eq_${Date.now().toString(36)}`,
                            zone: `Zone 0${draft.equipmentOverview.length + 1} · Training Zone`,
                            details: 'List machines, weights, or conditioning tools here.',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2C2C2C] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Add Zone Row
                  </button>
                </div>
                {draft.equipmentOverview.map((eq, idx) => (
                  <div
                    key={eq.id}
                    className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase text-[#EF3340]">
                        Equipment Row #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            equipmentOverview: draft.equipmentOverview.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#8E8E8E] hover:text-[#EF3340] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={eq.zone}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          equipmentOverview: draft.equipmentOverview.map((x, i) =>
                            i === idx ? { ...x, zone: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Zone heading"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#141414] px-3 text-white"
                    />
                    <textarea
                      rows={2}
                      value={eq.details}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          equipmentOverview: draft.equipmentOverview.map((x, i) =>
                            i === idx ? { ...x, details: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Equipment description"
                      className="w-full rounded-lg border border-[#262626] bg-[#141414] p-2.5 text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#202020]">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl border border-[#2C2C2C] bg-[#181818] px-4 font-display text-xs font-bold uppercase tracking-wider text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#E11D2E] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer"
            >
              Apply About Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
