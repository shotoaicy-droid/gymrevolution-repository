/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  CheckCircle2,
  Dumbbell,
  Edit3,
  Eye,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { ContentVisibility, GymContentRecord, GymContentStatus } from '../../types/platform';
import { SmartMediaImage, SmartVideoPlayer } from '../ui/SmartVideoPlayer';
import { ImageSourceInput, VideoSourceInput } from '../ui/VideoSourceInput';

interface TrainerExerciseStudioHubProps {
  gymContent?: GymContentRecord[];
  canManage?: boolean;
  currentStaffUid?: string;
  currentStaffName?: string;
  onSaveGymContent?: (item: GymContentRecord, isNew: boolean) => Promise<void>;
  onDeleteGymContent?: (contentId: string) => Promise<void>;
}

const EXERCISE_CATEGORIES = [
  'Chest',
  'Back',
  'Shoulders',
  'Arms',
  'Legs',
  'Core',
  'Cardio',
  'Mobility',
  'Full Body',
];

const EQUIPMENT_OPTIONS = [
  'Barbell',
  'Dumbbell',
  'Machine',
  'Cable',
  'Bodyweight (None)',
  'Kettlebell',
  'Resistance Bands',
  'Smith Machine',
  'EZ Bar',
  'Other',
];

export const TrainerExerciseStudioHub: React.FC<TrainerExerciseStudioHubProps> = ({
  gymContent = [],
  canManage = true,
  currentStaffUid = 'staff_trainer',
  currentStaffName = 'GYM REVOLUTION Coach',
  onSaveGymContent,
  onDeleteGymContent,
}) => {
  const exercises = gymContent.filter((c) => c.type === 'exercise');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | GymContentStatus>('all');

  const [previewExercise, setPreviewExercise] = useState<GymContentRecord | null>(null);
  const [previewMode, setPreviewMode] = useState<'trainer' | 'member'>('trainer');
  const [editorOpen, setEditorOpen] = useState(false);
  const [isNew, setIsNew] = useState(true);

  // Form states
  const [contentId, setContentId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Chest');
  const [targetMuscleGroup, setTargetMuscleGroup] = useState('Pectorals & Anterior Deltoids');
  const [equipment, setEquipment] = useState('Barbell');
  const [difficultyLevel, setDifficultyLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [duration, setDuration] = useState('3 Sets x 8-10 Reps');
  const [coverImage, setCoverImage] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [trainerNotes, setTrainerNotes] = useState('');
  const [visibility, setVisibility] = useState<ContentVisibility>('all');
  const [status, setStatus] = useState<GymContentStatus>('published');

  // Dynamic arrays
  const [steps, setSteps] = useState<string[]>(['Setup with stable posture', 'Execute controlled concentric phase', 'Return to starting position with control']);
  const [newStep, setNewStep] = useState('');

  const [commonMistakes, setCommonMistakes] = useState<string[]>(['Rushing the negative eccentric phase', 'Using excessive momentum']);
  const [newMistake, setNewMistake] = useState('');

  const [safetyTips, setSafetyTips] = useState<string[]>(['Always use a spotter for heavy barbell lifts', 'Maintain rigid core bracing throughout']);
  const [newSafetyTip, setNewSafetyTip] = useState('');

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const filteredExercises = exercises.filter((ex) => {
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      ex.title.toLowerCase().includes(q) ||
      ex.category.toLowerCase().includes(q) ||
      (ex.equipment && ex.equipment.toLowerCase().includes(q)) ||
      (ex.targetMuscleGroup && ex.targetMuscleGroup.toLowerCase().includes(q));
    const matchCat = categoryFilter === 'all' || ex.category === categoryFilter;
    const matchStatus = statusFilter === 'all' || ex.status === statusFilter;
    return matchQ && matchCat && matchStatus;
  });

  const openCreate = () => {
    setIsNew(true);
    setContentId(`ex_studio_${Date.now().toString(36)}`);
    setTitle('');
    setDescription('');
    setCategory('Chest');
    setTargetMuscleGroup('Pectorals & Anterior Deltoids');
    setEquipment('Barbell');
    setDifficultyLevel('Intermediate');
    setDuration('3 Sets x 8-10 Reps');
    setCoverImage('');
    setVideoUrl('');
    setTrainerNotes('');
    setVisibility('all');
    setStatus('published');
    setSteps(['Setup with stable posture', 'Execute controlled concentric phase', 'Return with control']);
    setCommonMistakes(['Rushing eccentric tempo', 'Flaring elbows excessively']);
    setSafetyTips(['Use a spotter for heavy sets', 'Brace core tightly']);
    setSuccessMsg('');
    setEditorOpen(true);
  };

  const openEdit = (ex: GymContentRecord) => {
    setIsNew(false);
    setContentId(ex.contentId);
    setTitle(ex.title);
    setDescription(ex.description || '');
    setCategory(ex.category || 'Chest');
    setTargetMuscleGroup(ex.targetMuscleGroup || '');
    setEquipment(ex.equipment || 'Barbell');
    setDifficultyLevel(ex.difficultyLevel || 'Intermediate');
    setDuration(ex.duration || '3 Sets');
    setCoverImage(ex.coverImage || ex.imageUrl || '');
    setVideoUrl(ex.videoUrl || '');
    setTrainerNotes(ex.trainerNotes || '');
    setVisibility(ex.visibility || 'all');
    setStatus(ex.status || 'published');
    setSteps(ex.steps && ex.steps.length > 0 ? [...ex.steps] : ['Follow proper form']);
    setCommonMistakes(ex.commonMistakes ? [...ex.commonMistakes] : []);
    setSafetyTips(ex.safetyTips ? [...ex.safetyTips] : []);
    setSuccessMsg('');
    setEditorOpen(true);
  };

  const handleSaveExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const record: GymContentRecord = {
        contentId,
        type: 'exercise',
        title: title.trim().slice(0, 140),
        description: description.trim().slice(0, 600) || `${category} exercise guide.`,
        category: category.trim(),
        targetMuscleGroup: targetMuscleGroup.trim() || undefined,
        equipment: equipment.trim() || undefined,
        difficultyLevel,
        duration: duration.trim() || undefined,
        coverImage: coverImage.trim().slice(0, 600) || undefined,
        imageUrl: coverImage.trim().slice(0, 600) || undefined,
        videoUrl: videoUrl.trim().slice(0, 600) || undefined,
        trainerNotes: trainerNotes.trim().slice(0, 1000) || undefined,
        steps: steps.length > 0 ? steps : undefined,
        commonMistakes: commonMistakes.length > 0 ? commonMistakes : undefined,
        safetyTips: safetyTips.length > 0 ? safetyTips : undefined,
        authorName: currentStaffName,
        authorId: currentStaffUid,
        visibility,
        status,
        publishedAtIso: new Date().toISOString(),
      };

      if (onSaveGymContent) {
        await onSaveGymContent(record, isNew);
      }
      setSuccessMsg(isNew ? 'Exercise successfully published to Gym Library!' : 'Exercise updated successfully!');
      setTimeout(() => {
        setEditorOpen(false);
        setSuccessMsg('');
      }, 700);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canManage) return;
    if (onDeleteGymContent) {
      await onDeleteGymContent(id);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
              TRAINER EXERCISE STUDIO &amp; LIBRARY MANAGER
            </span>
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white mt-1">
              Exercise Database ({filteredExercises.length})
            </h2>
            <p className="text-xs text-[#A1A1A1] mt-1">
              Create, edit, preview, and publish muscle-specific exercises with video demos, step-by-step instructions, and safety protocols.
            </p>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-6 py-3.5 font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#E11D2E]/30 transition-all cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Exercise</span>
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 border-t border-[#1C1C1C] pt-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercise by name, muscle, equipment..."
              className="w-full h-10 rounded-xl border border-[#262626] bg-[#090909] pl-9 pr-3 text-xs text-white"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#262626] bg-[#090909] px-3 text-xs text-white"
          >
            <option value="all">All Categories</option>
            {EXERCISE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-10 rounded-xl border border-[#262626] bg-[#090909] px-3 text-xs text-white"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Drafts</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Exercises Grid */}
      {filteredExercises.length === 0 ? (
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-12 text-center text-xs text-[#8E8E8E]">
          No exercises found matching your search criteria. Click &quot;Create New Exercise&quot; to add one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredExercises.map((ex) => (
            <div
              key={ex.contentId}
              className="rounded-2xl border border-[#242424] bg-[#111111] p-5 flex flex-col justify-between space-y-4 hover:border-[#383838] transition-all"
            >
              <div className="space-y-3">
                {(ex.coverImage || ex.imageUrl || ex.videoUrl) && (
                  <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#1E1E1E] bg-[#090909]">
                    <SmartMediaImage
                      src={ex.coverImage || ex.imageUrl}
                      fallbackVideoUrl={ex.videoUrl}
                      alt={ex.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#1E0C0E] border border-[#E11D2E]/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#EF3340] flex items-center gap-1">
                    {ex.videoUrl && <Video className="h-3 w-3" />}
                    <span>{ex.category}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#1A1A1A] border border-[#282828] px-2 py-0.5 text-[10px] font-semibold text-[#B8B8B8]">
                      {ex.difficultyLevel || 'Intermediate'}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        ex.status === 'published'
                          ? 'border-emerald-900 bg-emerald-950/40 text-emerald-300'
                          : ex.status === 'draft'
                          ? 'border-amber-900 bg-amber-950/40 text-amber-300'
                          : 'border-rose-900 bg-rose-950/40 text-rose-300'
                      }`}
                    >
                      {ex.status}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold uppercase text-white line-clamp-1">
                    {ex.title}
                  </h3>
                  <p className="text-xs text-[#9E9E9E] line-clamp-2 mt-1">
                    {ex.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-[#A1A1A1] pt-1">
                  <div>
                    <strong className="text-white">Muscle:</strong> {ex.targetMuscleGroup || 'General'}
                  </div>
                  <div>
                    <strong className="text-white">Equipment:</strong> {ex.equipment || 'Gym Standard'}
                  </div>
                </div>
              </div>

              <div className="border-t border-[#1C1C1C] pt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode('trainer');
                    setPreviewExercise(ex);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                >
                  <Eye className="h-4 w-4 text-[#EF3340]" />
                  <span>Preview Guide</span>
                </button>

                {canManage && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(ex)}
                      className="rounded-lg border border-[#2A2A2A] bg-[#161616] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5 inline mr-1 text-[#EF3340]" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(ex.contentId)}
                      className="rounded-lg border border-[#3A181D] bg-[#1C0D0F] p-1.5 text-[#FCA5A5] hover:bg-[#2A0E13] cursor-pointer"
                      title="Delete Exercise"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PREVIEW MODAL WITH TRAINER VS MEMBER VIEW MODES */}
      {previewExercise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-10 shadow-2xl my-auto space-y-6">
            <button
              type="button"
              onClick={() => setPreviewExercise(null)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2.5 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Mode Switcher & Top Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#222] pb-5">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
                  EXERCISE PREVIEW EXPERIENCE
                </span>
                <h3 className="font-display text-xl font-bold uppercase tracking-wide text-white mt-1">
                  {previewExercise.title}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl bg-[#1A1A1A] p-1 border border-[#2C2C2C]">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('trainer')}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-all ${
                      previewMode === 'trainer'
                        ? 'bg-[#E11D2E] text-white shadow'
                        : 'text-[#A1A1A1] hover:text-white'
                    }`}
                  >
                    Trainer Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('member')}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-all ${
                      previewMode === 'member'
                        ? 'bg-[#E11D2E] text-white shadow'
                        : 'text-[#A1A1A1] hover:text-white'
                    }`}
                  >
                    Member Preview (Gym Library)
                  </button>
                </div>
              </div>
            </div>

            {/* Banner for Mode info */}
            {previewMode === 'trainer' ? (
              <div className="rounded-xl border border-[#2E2416] bg-[#1C150A] px-4 py-3 text-xs text-[#FCD34D] flex flex-wrap items-center justify-between gap-3">
                <span>
                  <strong>Trainer Internal Mode:</strong> You are viewing publication metadata, internal author notes, and draft controls.
                </span>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#28220E] px-2.5 py-0.5 text-[10px] uppercase font-bold text-[#FCD34D]">
                    Status: {previewExercise.status}
                  </span>
                  {previewExercise.status === 'draft' && onSaveGymContent && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onSaveGymContent({ ...previewExercise, status: 'published' }, false);
                        setPreviewExercise({ ...previewExercise, status: 'published' });
                      }}
                      className="rounded bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-[11px] font-bold uppercase text-white cursor-pointer"
                    >
                      Publish Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewExercise(null);
                      openEdit(previewExercise);
                    }}
                    className="rounded bg-[#2A2A2A] hover:bg-[#3A3A3A] px-3 py-1 text-[11px] font-bold uppercase text-white cursor-pointer"
                  >
                    Edit Exercise
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-950/60 bg-emerald-950/20 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  <strong>Member Gym Library View:</strong> This is how members see this exercise in their app dashboard (internal trainer notes and draft controls are hidden).
                </span>
              </div>
            )}

            {/* Video or Image */}
            {previewExercise.videoUrl && (
              <div className="rounded-2xl overflow-hidden border border-[#222]">
                <SmartVideoPlayer
                  src={previewExercise.videoUrl}
                  poster={previewExercise.coverImage || previewExercise.imageUrl}
                  title={previewExercise.title}
                  className="aspect-video w-full"
                />
              </div>
            )}

            {!previewExercise.videoUrl && (previewExercise.coverImage || previewExercise.imageUrl) && (
              <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[#222] bg-black">
                <SmartMediaImage
                  src={previewExercise.coverImage || previewExercise.imageUrl}
                  alt={previewExercise.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Title & Description */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#1E0C0E] border border-[#E11D2E]/40 px-3 py-1 text-[10px] font-bold uppercase text-[#EF3340]">
                  {previewExercise.category}
                </span>
                <span className="rounded bg-[#1A1A1A] border border-[#2C2C2C] px-3 py-1 text-[10px] font-semibold text-white">
                  {previewExercise.difficultyLevel || 'Intermediate'}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                {previewExercise.title}
              </h2>
              <p className="text-xs text-[#A1A1A1] leading-relaxed">{previewExercise.description}</p>
            </div>

            {/* Parameter grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs bg-[#161616] rounded-2xl border border-[#222] p-4">
              <div>
                <span className="text-[#8E8E8E] block uppercase text-[10px]">Target Muscle Group</span>
                <span className="font-bold text-white mt-0.5 block">{previewExercise.targetMuscleGroup || 'General'}</span>
              </div>
              <div>
                <span className="text-[#8E8E8E] block uppercase text-[10px]">Equipment Required</span>
                <span className="font-bold text-white mt-0.5 block">{previewExercise.equipment || 'Standard'}</span>
              </div>
              <div>
                <span className="text-[#8E8E8E] block uppercase text-[10px]">Recommended Sets / Reps</span>
                <span className="font-bold text-white mt-0.5 block">{previewExercise.duration || '3 Sets'}</span>
              </div>
            </div>

            {/* Steps */}
            {previewExercise.steps && previewExercise.steps.length > 0 && (
              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold uppercase text-white flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>Step-by-Step Instructions</span>
                </h4>
                <div className="space-y-2">
                  {previewExercise.steps.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-3 rounded-xl border border-[#222] bg-[#161616] p-3.5 text-xs">
                      <span className="h-6 w-6 rounded-full bg-[#222] text-[#EF3340] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <p className="text-[#D4D4D4] leading-relaxed pt-0.5">{step}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Common Mistakes & Safety Tips */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {previewExercise.commonMistakes && previewExercise.commonMistakes.length > 0 && (
                <div className="rounded-2xl border border-rose-950/60 bg-rose-950/20 p-4 space-y-2">
                  <h5 className="font-display text-xs font-bold uppercase text-rose-400 flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4" />
                    <span>Common Mistakes to Avoid</span>
                  </h5>
                  <ul className="space-y-1.5 text-xs text-[#D4D4D4] list-disc list-inside">
                    {previewExercise.commonMistakes.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {previewExercise.safetyTips && previewExercise.safetyTips.length > 0 && (
                <div className="rounded-2xl border border-emerald-950/60 bg-emerald-950/20 p-4 space-y-2">
                  <h5 className="font-display text-xs font-bold uppercase text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Safety &amp; Form Tips</span>
                  </h5>
                  <ul className="space-y-1.5 text-xs text-[#D4D4D4] list-disc list-inside">
                    {previewExercise.safetyTips.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Trainer Notes (Only shown in Trainer Preview mode) */}
            {previewMode === 'trainer' && previewExercise.trainerNotes && (
              <div className="rounded-2xl border border-[#2E2416] bg-[#1C150A] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#FCD34D]">
                    Internal Trainer Coaching Notes (Hidden from Members)
                  </span>
                </div>
                <p className="text-xs text-[#FDE68A] italic">{previewExercise.trainerNotes}</p>
              </div>
            )}

            {/* Author & ID info (Only in Trainer mode) */}
            {previewMode === 'trainer' && (
              <div className="rounded-xl border border-[#222] bg-[#141414] px-4 py-3 text-[11px] text-[#8E8E8E] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Authored by: <strong className="text-white">{previewExercise.authorName || 'Coach'}</strong>
                </span>
                <span>
                  Content ID: <code className="text-[#A1A1A1]">{previewExercise.contentId}</code>
                </span>
              </div>
            )}

            <div className="pt-4 border-t border-[#222] flex items-center justify-between">
              <span className="text-xs text-[#8E8E8E]">
                {previewMode === 'trainer' ? 'Trainer Mode Active' : 'Member Gym Library Mode Active'}
              </span>
              <div className="flex items-center gap-2">
                {previewMode === 'trainer' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewExercise(null);
                      openEdit(previewExercise);
                    }}
                    className="rounded-xl bg-[#222] hover:bg-[#333] px-5 py-3 font-semibold uppercase text-white text-xs cursor-pointer"
                  >
                    Edit Exercise
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewExercise(null)}
                  className="rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-6 py-3 font-semibold uppercase text-white text-xs cursor-pointer shadow-lg shadow-[#E11D2E]/25"
                >
                  Return to Exercise Studio
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT EXERCISE MODAL */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-6 sm:p-10 shadow-2xl my-auto">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="absolute top-6 right-6 rounded-xl bg-black/80 border border-[#333] p-2.5 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-[#202020] pb-5 mb-6">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">EXERCISE STUDIO CMS</span>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white mt-1">
                {isNew ? 'Create New Exercise Guide' : 'Edit Exercise Guide'}
              </h2>
            </div>

            {successMsg && (
              <div className="mb-6 rounded-xl border border-emerald-900 bg-emerald-950/40 p-4 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSaveExercise} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Exercise Name</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Barbell Incline Bench Press"
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  >
                    {EXERCISE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Target Muscle Group</label>
                  <input
                    type="text"
                    value={targetMuscleGroup}
                    onChange={(e) => setTargetMuscleGroup(e.target.value)}
                    placeholder="e.g. Upper Chest, Triceps"
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Equipment Required</label>
                  <select
                    value={equipment}
                    onChange={(e) => setEquipment(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  >
                    {EQUIPMENT_OPTIONS.map((eq) => (
                      <option key={eq} value={eq}>
                        {eq}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Difficulty Level</label>
                  <select
                    value={difficultyLevel}
                    onChange={(e) => setDifficultyLevel(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Overview / Summary Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief summary of the movement and primary benefits..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Recommended Sets &amp; Reps / Duration</label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="e.g. 4 Sets x 8-12 Reps"
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Publish Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as GymContentStatus)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              {/* Media Uploaders */}
              <div className="grid grid-cols-1 gap-4">
                <VideoSourceInput
                  value={videoUrl}
                  onChange={setVideoUrl}
                  onSuggestThumbnail={(thumb) => {
                    if (!coverImage.trim()) setCoverImage(thumb);
                  }}
                  label="Exercise Demonstration Video (Gallery, Camera, YouTube, or MP4)"
                />
                <ImageSourceInput
                  value={coverImage}
                  onChange={setCoverImage}
                  label="Cover Image / Thumbnail"
                />
              </div>

              {/* Step-by-Step Instructions Builder */}
              <div className="rounded-2xl border border-[#262626] bg-[#161616] p-5 space-y-3">
                <h4 className="font-display text-sm font-bold uppercase text-white">Step-by-Step Execution Instructions</h4>
                <div className="space-y-2">
                  {steps.map((st, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#EF3340] w-6 text-center">{i + 1}.</span>
                      <input
                        type="text"
                        value={st}
                        onChange={(e) => {
                          const next = [...steps];
                          next[i] = e.target.value;
                          setSteps(next);
                        }}
                        className="flex-1 rounded-xl border border-[#262626] bg-[#101010] p-2.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setSteps(steps.filter((_, idx) => idx !== i))}
                        className="text-[#DC2626] hover:text-red-400 p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 pt-2">
                  <input
                    type="text"
                    value={newStep}
                    onChange={(e) => setNewStep(e.target.value)}
                    placeholder="Add instruction step..."
                    className="flex-1 rounded-xl border border-[#262626] bg-[#101010] p-2.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newStep.trim()) return;
                      setSteps([...steps, newStep.trim()]);
                      setNewStep('');
                    }}
                    className="rounded-xl bg-[#222] hover:bg-[#333] px-4 py-2 text-xs font-semibold uppercase text-white"
                  >
                    + Add Step
                  </button>
                </div>
              </div>

              {/* Common Mistakes & Safety Tips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Common Mistakes */}
                <div className="rounded-2xl border border-[#262626] bg-[#161616] p-5 space-y-3">
                  <h4 className="font-display text-xs font-bold uppercase text-rose-400">Common Mistakes to Avoid</h4>
                  <div className="space-y-2">
                    {commonMistakes.map((m, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={m}
                          onChange={(e) => {
                            const next = [...commonMistakes];
                            next[i] = e.target.value;
                            setCommonMistakes(next);
                          }}
                          className="flex-1 rounded-xl border border-[#262626] bg-[#101010] p-2 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setCommonMistakes(commonMistakes.filter((_, idx) => idx !== i))}
                          className="text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={newMistake}
                      onChange={(e) => setNewMistake(e.target.value)}
                      placeholder="Add common mistake..."
                      className="flex-1 rounded-xl border border-[#262626] bg-[#101010] p-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newMistake.trim()) return;
                        setCommonMistakes([...commonMistakes, newMistake.trim()]);
                        setNewMistake('');
                      }}
                      className="rounded-xl bg-[#222] hover:bg-[#333] px-3 py-2 text-xs font-semibold uppercase text-white"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {/* Safety Tips */}
                <div className="rounded-2xl border border-[#262626] bg-[#161616] p-5 space-y-3">
                  <h4 className="font-display text-xs font-bold uppercase text-emerald-400">Safety &amp; Form Tips</h4>
                  <div className="space-y-2">
                    {safetyTips.map((s, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={s}
                          onChange={(e) => {
                            const next = [...safetyTips];
                            next[i] = e.target.value;
                            setSafetyTips(next);
                          }}
                          className="flex-1 rounded-xl border border-[#262626] bg-[#101010] p-2 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setSafetyTips(safetyTips.filter((_, idx) => idx !== i))}
                          className="text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={newSafetyTip}
                      onChange={(e) => setNewSafetyTip(e.target.value)}
                      placeholder="Add safety tip..."
                      className="flex-1 rounded-xl border border-[#262626] bg-[#101010] p-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSafetyTip.trim()) return;
                        setSafetyTips([...safetyTips, newSafetyTip.trim()]);
                        setNewSafetyTip('');
                      }}
                      className="rounded-xl bg-[#222] hover:bg-[#333] px-3 py-2 text-xs font-semibold uppercase text-white"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Trainer Notes &amp; Coaching Tips</label>
                <textarea
                  rows={2}
                  value={trainerNotes}
                  onChange={(e) => setTrainerNotes(e.target.value)}
                  placeholder="Additional expert coaching notes for members or other trainers..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              <div className="pt-4 border-t border-[#202020] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-xl bg-[#1A1A1A] px-5 py-3 text-xs font-semibold uppercase text-[#A1A1A1] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !title.trim()}
                  className="rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-8 py-3 font-display text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 shadow-lg shadow-[#E11D2E]/25"
                >
                  {saving ? 'Saving...' : 'Save & Publish Exercise'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
