/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { GymRulesSection } from '../../../../components/gym/GymRulesSection';
import { SmartMediaImage, SmartVideoPlayer } from '../../../../components/ui/SmartVideoPlayer';
import { ImageSourceInput, VideoSourceInput } from '../../../../components/ui/VideoSourceInput';
import { ContentVisibility, GymContentRecord, GymContentType, GymContentStatus } from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffGymContentSectionProps extends StaffPortalSharedProps {
  onSaveGymContent: (item: GymContentRecord, isNew: boolean) => Promise<void>;
  onDeleteGymContent: (contentId: string) => Promise<void>;
}

const CONTENT_TYPES: { id: GymContentType; label: string }[] = [
  { id: 'note', label: 'Note / Tip' },
  { id: 'info', label: 'Gym Information' },
  { id: 'exercise', label: 'Exercise Guide' },
  { id: 'video', label: 'Video Resource' },
  { id: 'image', label: 'Gallery Image' },
  { id: 'guide', label: 'Fitness Manual' },
  { id: 'announcement', label: 'Notice' },
  { id: 'other', label: 'Other' },
];

export const StaffGymContentSection: React.FC<StaffGymContentSectionProps> = ({
  currentStaffUid,
  currentStaffName,
  staffPermissions,
  gymContent,
  onSaveGymContent,
  onDeleteGymContent,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | GymContentType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | GymContentStatus>('all');
  const [showRulesPreview, setShowRulesPreview] = useState(false);

  const [previewItem, setPreviewItem] = useState<GymContentRecord | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [isNewItem, setIsNewItem] = useState(true);

  const [contentId, setContentId] = useState('');
  const [type, setType] = useState<GymContentType>('note');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Training Advice');
  const [coverImage, setCoverImage] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [writtenContent, setWrittenContent] = useState('');
  const [visibility, setVisibility] = useState<ContentVisibility>('all');
  const [status, setStatus] = useState<GymContentStatus>('published');
  const [saving, setSaving] = useState(false);

  const totalCount = gymContent.length;
  const publishedCount = gymContent.filter((c) => c.status === 'published').length;
  const draftCount = gymContent.filter((c) => c.status === 'draft').length;
  const archivedCount = gymContent.filter((c) => c.status === 'archived').length;

  const filtered = gymContent.filter((item) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.authorName.toLowerCase().includes(q);
    const matchesType = typeFilter === 'all' || item.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
    return matchesQ && matchesType && matchesStatus;
  });

  const openCreate = () => {
    setIsNewItem(true);
    setContentId(`content_${Date.now().toString(36)}`);
    setType('note');
    setTitle('');
    setDescription('');
    setCategory('Training Advice');
    setCoverImage('');
    setVideoUrl('');
    setWrittenContent('');
    setVisibility('all');
    setStatus('published');
    setEditorOpen(true);
  };

  const openEdit = (item: GymContentRecord) => {
    setIsNewItem(false);
    setContentId(item.contentId);
    setType(item.type);
    setTitle(item.title);
    setDescription(item.description || '');
    setCategory(item.category);
    setCoverImage(item.coverImage || item.imageUrl || '');
    setVideoUrl(item.videoUrl || '');
    setWrittenContent(item.writtenContent || '');
    setVisibility(item.visibility);
    setStatus(item.status);
    setEditorOpen(true);
  };

  const handleStatusChange = async (item: GymContentRecord, newStatus: GymContentStatus) => {
    const updated: GymContentRecord = {
      ...item,
      status: newStatus,
    };
    await onSaveGymContent(updated, false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const record: GymContentRecord = {
        contentId,
        type,
        title: title.trim().slice(0, 140),
        description: description.trim().slice(0, 800),
        coverImage: coverImage.trim().slice(0, 600) || undefined,
        imageUrl: type === 'image' ? coverImage.trim().slice(0, 600) || undefined : undefined,
        videoUrl:
          type === 'video' || type === 'exercise'
            ? videoUrl.trim().slice(0, 600) || undefined
            : undefined,
        category: category.trim().slice(0, 80) || 'General',
        authorName: currentStaffName.slice(0, 80),
        authorId: currentStaffUid || 'staff_preview',
        visibility,
        writtenContent: writtenContent.trim().slice(0, 8000) || undefined,
        publishedAtIso: new Date().toISOString(),
        status,
      };
      await onSaveGymContent(record, isNewItem);
      setEditorOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-[#EF3340]" />
              <span>Gym Content CMS Studio ({filtered.length})</span>
            </h2>
            <p className="text-xs text-[#8E8E8E] mt-0.5">
              Publish training guides, video demos, notes, and announcements directly to the Gym Library.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRulesPreview((s) => !s)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3.5 text-xs font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#EF3340]" />
              <span>{showRulesPreview ? 'Hide Facility Rules' : 'View Facility Rules'}</span>
            </button>
            {staffPermissions.manageGymContent && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer shadow-lg shadow-red-950/40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Content</span>
              </button>
            )}
          </div>
        </div>

        {/* Content Overview KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
          <div className="rounded-lg border border-[#202020] bg-[#090909] p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Total Items</p>
              <p className="font-display text-xl font-extrabold text-white mt-0.5">{totalCount}</p>
            </div>
            <BookOpen className="h-4 w-4 text-[#EF3340]" />
          </div>
          <div className="rounded-lg border border-[#202020] bg-[#090909] p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Published</p>
              <p className="font-display text-xl font-extrabold text-emerald-400 mt-0.5">{publishedCount}</p>
            </div>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="rounded-lg border border-[#202020] bg-[#090909] p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Drafts</p>
              <p className="font-display text-xl font-extrabold text-amber-400 mt-0.5">{draftCount}</p>
            </div>
            <FileText className="h-4 w-4 text-amber-400" />
          </div>
          <div className="rounded-lg border border-[#202020] bg-[#090909] p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Archived</p>
              <p className="font-display text-xl font-extrabold text-[#8E8E8E] mt-0.5">{archivedCount}</p>
            </div>
            <Archive className="h-4 w-4 text-[#8E8E8E]" />
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-3 border-t border-[#1D1D1D] pt-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search articles, exercises, videos..."
              className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] pl-8 pr-3 text-xs text-white"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-xs text-white"
          >
            <option value="all">All Categories</option>
            {CONTENT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-xs text-white"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Drafts</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {showRulesPreview && <GymRulesSection />}

      {/* Content Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-10 text-center text-xs text-[#8E8E8E]">
          No gym content resources match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={item.contentId}
              className="rounded-xl border border-[#242424] bg-[#111111] p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                {(item.coverImage || item.imageUrl || item.videoUrl) && (
                  <div className="aspect-video w-full overflow-hidden rounded-lg border border-[#1E1E1E] bg-[#0B0B0B]">
                    <SmartMediaImage
                      src={item.coverImage || item.imageUrl}
                      fallbackVideoUrl={item.videoUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340] flex items-center gap-1">
                    {item.type === 'video' && <Video className="h-3 w-3" />}
                    <span>{item.type}</span>
                    <span>&middot;</span>
                    <span>{item.category}</span>
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      item.status === 'published'
                        ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                        : item.status === 'draft'
                        ? 'border-[#593D10] bg-[#211808] text-[#FCD34D]'
                        : 'border-zinc-800 bg-zinc-900 text-[#8E8E8E]'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold uppercase text-white line-clamp-2">
                  {item.title}
                </h3>
                <p className="text-xs text-[#9E9E9E] line-clamp-2">{item.description}</p>
                <p className="text-[11px] text-[#7A7A7A]">
                  By {item.authorName} &middot; Audience: {item.visibility.replace('_', ' ')}
                </p>
              </div>

              <div className="border-t border-[#1D1D1D] pt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5 text-[#EF3340]" />
                  <span>Preview</span>
                </button>

                {staffPermissions.manageGymContent && (
                  <div className="flex items-center gap-1.5">
                    {/* Quick status toggle */}
                    {item.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(item, 'published')}
                        className="rounded border border-emerald-900 bg-emerald-950/55 px-2 py-1 text-[10px] font-semibold uppercase text-emerald-400 hover:bg-emerald-900 cursor-pointer"
                        title="Publish content"
                      >
                        Publish
                      </button>
                    )}
                    {item.status !== 'draft' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(item, 'draft')}
                        className="rounded border border-amber-950 bg-amber-950/40 px-2 py-1 text-[10px] font-semibold uppercase text-amber-400 hover:bg-amber-900 cursor-pointer"
                        title="Move to draft"
                      >
                        Draft
                      </button>
                    )}
                    {item.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(item, 'archived')}
                        className="rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] font-semibold uppercase text-zinc-400 hover:text-white cursor-pointer"
                        title="Archive content"
                      >
                        Archive
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded border border-[#2C2C2C] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3 inline mr-1" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteGymContent(item.contentId)}
                      className="rounded border border-[#2C2C2C] bg-[#181818] px-2 py-1 text-[10px] font-semibold uppercase text-[#FCA5A5] hover:border-[#E11D2E] cursor-pointer"
                      title="Delete content"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between border-b border-[#202020] pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
                  {previewItem.type.toUpperCase()} &middot; {previewItem.category}
                </p>
                <h3 className="font-display text-xl font-bold uppercase text-white mt-0.5">
                  {previewItem.title}
                </h3>
              </div>
              <button type="button" onClick={() => setPreviewItem(null)} className="text-[#8E8E8E] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            {previewItem.videoUrl && (
              <SmartVideoPlayer
                src={previewItem.videoUrl}
                poster={previewItem.coverImage}
                title={previewItem.title}
                className="aspect-video w-full"
              />
            )}
            {!previewItem.videoUrl && (previewItem.coverImage || previewItem.imageUrl) && (
              <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#202020] bg-black">
                <SmartMediaImage
                  src={previewItem.coverImage || previewItem.imageUrl}
                  alt={previewItem.title}
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            {previewItem.description && (
              <p className="text-xs text-[#C4C4C4] leading-relaxed">{previewItem.description}</p>
            )}
            {previewItem.writtenContent && (
              <div className="rounded-xl border border-[#202020] bg-[#0B0B0B] p-4 text-xs text-[#D4D4D4] whitespace-pre-line leading-relaxed">
                {previewItem.writtenContent}
              </div>
            )}
            <div className="flex justify-between items-center text-[11px] text-[#7A7A7A] pt-2 border-t border-[#1D1D1D]">
              <span>Author: {previewItem.authorName}</span>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg bg-[#1A1A1A] px-4 py-2 text-white font-semibold uppercase"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                {isNewItem ? 'Publish Gym Resource' : 'Edit Gym Resource'}
              </h3>
              <button type="button" onClick={() => setEditorOpen(false)} className="text-[#8E8E8E] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as GymContentType)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  >
                    {CONTENT_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Category</label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  placeholder="Enter clear content title..."
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
                />
              </div>

              {(type === 'video' || type === 'exercise') && (
                <VideoSourceInput
                  value={videoUrl}
                  onChange={setVideoUrl}
                  onSuggestThumbnail={(thumb) => {
                    if (!coverImage.trim()) setCoverImage(thumb);
                  }}
                />
              )}

              <ImageSourceInput
                value={coverImage}
                onChange={setCoverImage}
                label={
                  type === 'image'
                    ? 'Gallery Photo (Device Gallery or URL)'
                    : 'Cover Thumbnail (Optional — auto-filled for YouTube or Gallery videos)'
                }
              />

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Written Content</label>
                <textarea
                  rows={4}
                  value={writtenContent}
                  onChange={(e) => setWrittenContent(e.target.value)}
                  className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
                  placeholder="Full workout notes, guidance, or club instructions..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as ContentVisibility)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  >
                    <option value="all">All Members</option>
                    <option value="specific">Assigned Members</option>
                    <option value="group">Group Batches</option>
                    <option value="staff_only">Staff Only</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Publish Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as GymContentStatus)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Save as Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 rounded-lg bg-[#E11D2E] px-4 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
