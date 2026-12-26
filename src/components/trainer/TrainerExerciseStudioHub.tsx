/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
import { CustomSelect } from '../ui/CustomSelect';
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
  const shouldReduceMotion = useReducedMotion();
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
    <div className="space-y-4">
      {/* Flat Action & Filter Toolbar (No Outer Container) */}
      <div className="flex flex-wrap items-center gap-2.5">
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Create New Exercise</span>
          </button>
        )}

        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exercise by name, muscle, equipment..."
            className="w-full h-9 rounded-lg border border-[#262626] bg-[#141414] pl-8 pr-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
          />
        </div>

        <div className="w-44">
          <CustomSelect
            value={categoryFilter}
            onChange={setCategoryFilter}
            ariaLabel="Filter exercises by category"
            options={[
              { value: 'all', label: 'All Categories' },
              ...EXERCISE_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
            ]}
          />
        </div>

        <div className="w-40">
          <CustomSelect
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as typeof statusFilter)}
            ariaLabel="Filter exercises by status"
            align="right"
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'published', label: 'Published' },
              { value: 'draft', label: 'Drafts' },
              { value: 'archived', label: 'Archived' },
            ]}
          />
        </div>
      </div>

      {/* Exercises Grid */}
      {filteredExercises.length === 0 ? (
        <div className="border-t border-b border-[#242424] py-12 text-center text-xs text-[#737373]">
          No exercises found matching your search criteria. Click &quot;Create New Exercise&quot; to add one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredExercises.map((ex) => (
            <div
              key={ex.contentId}
              className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-col justify-between space-y-4 hover:border-[#343434] transition-colors"
            >
              <div className="space-y-3">
                {(ex.coverImage || ex.imageUrl || ex.videoUrl) && (
                  <div className="aspect-video w-full overflow-hidden rounded-lg border border-[#262626] bg-[#101010]">
                    <SmartMediaImage
                      src={ex.coverImage || ex.imageUrl}
                      fallbackVideoUrl={ex.videoUrl}
                      alt={ex.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="rounded border border-[#262626] bg-[#121212] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4] inline-flex items-center gap-1">
                    {ex.videoUrl && <Video className="h-3 w-3 text-[#737373]" strokeWidth={1.75} />}
                    <span>{ex.category}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#121212] border border-[#262626] px-2 py-0.5 text-[11px] font-semibold text-[#A3A3A3]">
                      {ex.difficultyLevel || 'Intermediate'}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                        ex.status === 'published'
                          ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                          : ex.status === 'draft'
                          ? 'border-[#4B3714] bg-[#1B1306] text-[#FCD34D]'
                          : 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                      }`}
                    >
                      {ex.status}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-[15px] font-semibold tracking-tight text-white line-clamp-1">
                    {ex.title}
                  </h3>
                  <p className="text-xs text-[#A3A3A3] line-clamp-2 mt-1">
                    {ex.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-[#A3A3A3] pt-1">
                  <div>
                    <span className="text-[#737373]">Muscle:</span>{' '}
                    <span className="text-[#E5E5E5]">{ex.targetMuscleGroup || 'General'}</span>
                  </div>
                  <div>
                    <span className="text-[#737373]">Equipment:</span>{' '}
                    <span className="text-[#E5E5E5]">{ex.equipment || 'Gym Standard'}</span>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#262626] pt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode('trainer');
                    setPreviewExercise(ex);
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:text-white cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                  <span>Preview Guide</span>
                </button>

                {canManage && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(ex)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5E5E5] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3 text-[#A3A3A3]" strokeWidth={1.75} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(ex.contentId)}
                      className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] p-1.5 text-[#A3A3A3] transition-colors hover:border-[#DC2626] hover:text-[#FCA5A5] cursor-pointer"
                      title="Delete Exercise"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PREVIEW MODAL WITH TRAINER VS MEMBER VIEW MODES */}
      <AnimatePresence>
        {previewExercise && (
          <motion.div
            key="exercise-preview-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setPreviewExercise(null)}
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
              className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#161616] border border-[#262626] rounded-xl p-5 sm:p-6 my-auto space-y-5"
            >
              {/* Mode Switcher & Top Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#262626] pb-4">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white">
                    {previewExercise.title}
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">Exercise preview experience</p>
                </div>

                <div className="flex items-center gap-2">
                  <div
                    role="tablist"
                    aria-label="Preview perspective"
                    className="inline-flex rounded-lg bg-[#101010] p-1 border border-[#262626] gap-1"
                  >
                    {(
                      [
                        { id: 'trainer', label: 'Trainer Preview' },
                        { id: 'member', label: 'Member Preview' },
                      ] as const
                    ).map((mode) => {
                      const active = previewMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setPreviewMode(mode.id)}
                          className={`relative rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                            active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="exercise-preview-mode-pill"
                              className="absolute inset-0 bg-[#DC2626]"
                              style={{ borderRadius: 6 }}
                              transition={
                                shouldReduceMotion
                                  ? { duration: 0 }
                                  : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                              }
                            />
                          )}
                          <span className="relative z-10">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewExercise(null)}
                    aria-label="Close modal"
                    className="rounded-md p-1.5 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {/* Banner for Mode info */}
              {previewMode === 'trainer' ? (
                <div className="rounded-lg border border-[#4B3714] bg-[#1B1306] px-4 py-3 text-xs text-[#FCD34D] flex flex-wrap items-center justify-between gap-3">
                  <span>
                    <strong>Trainer Internal Mode:</strong> Viewing publication metadata, internal notes, and draft controls.
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#28220E] px-2 py-0.5 text-[11px] uppercase font-semibold text-[#FCD34D]">
                      Status: {previewExercise.status}
                    </span>
                    {previewExercise.status === 'draft' && onSaveGymContent && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onSaveGymContent({ ...previewExercise, status: 'published' }, false);
                          setPreviewExercise({ ...previewExercise, status: 'published' });
                        }}
                        className="rounded-md bg-[#10B981] hover:bg-[#34D399] px-3 py-1 text-[11px] font-semibold uppercase text-black cursor-pointer"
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
                      className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-3 py-1 text-[11px] font-semibold uppercase text-white cursor-pointer"
                    >
                      Edit Exercise
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-[#164E35] bg-[#0B2218] px-4 py-3 text-xs text-[#6EE7B7] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>
                    <strong>Member Gym Library View:</strong> This is how members see this exercise (internal notes and draft controls are hidden).
                  </span>
                </div>
              )}

              {/* Video or Image */}
              {previewExercise.videoUrl && (
                <div className="rounded-xl overflow-hidden border border-[#262626]">
                  <SmartVideoPlayer
                    src={previewExercise.videoUrl}
                    poster={previewExercise.coverImage || previewExercise.imageUrl}
                    title={previewExercise.title}
                    className="aspect-video w-full"
                  />
                </div>
              )}

              {!previewExercise.videoUrl && (previewExercise.coverImage || previewExercise.imageUrl) && (
                <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#262626] bg-black">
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
                  <span className="rounded bg-[#121212] border border-[#262626] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4]">
                    {previewExercise.category}
                  </span>
                  <span className="rounded bg-[#121212] border border-[#262626] px-2.5 py-0.5 text-[11px] font-semibold text-[#A3A3A3]">
                    {previewExercise.difficultyLevel || 'Intermediate'}
                  </span>
                </div>
                <h2 className="text-[15px] font-semibold tracking-tight text-white">
                  {previewExercise.title}
                </h2>
                <p className="text-xs text-[#A3A3A3] leading-relaxed">{previewExercise.description}</p>
              </div>

              {/* Parameter grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-px overflow-hidden text-xs bg-[#262626] rounded-xl border border-[#262626]">
                <div className="bg-[#121212] p-3.5">
                  <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Target Muscle Group</span>
                  <span className="font-semibold text-white mt-0.5 block">{previewExercise.targetMuscleGroup || 'General'}</span>
                </div>
                <div className="bg-[#121212] p-3.5">
                  <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Equipment Required</span>
                  <span className="font-semibold text-white mt-0.5 block">{previewExercise.equipment || 'Standard'}</span>
                </div>
                <div className="bg-[#121212] p-3.5">
                  <span className="text-[#737373] block uppercase tracking-[0.08em] text-[11px] font-semibold">Recommended Sets / Reps</span>
                  <span className="font-semibold text-white mt-0.5 block">{previewExercise.duration || '3 Sets'}</span>
                </div>
              </div>

              {/* Steps */}
              {previewExercise.steps && previewExercise.steps.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-[13px] font-semibold text-white flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                    <span>Step-by-Step Instructions</span>
                  </h4>
                  <div className="space-y-2">
                    {previewExercise.steps.map((step, idx) => (
                      <div key={idx} className="flex items-start gap-3 rounded-lg border border-[#262626] bg-[#121212] p-3 text-xs">
                        <span className="h-6 w-6 rounded-full bg-[#1E1E1E] text-[#D4D4D4] font-semibold flex items-center justify-center shrink-0 tabular-nums">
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
                  <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-2">
                    <h5 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FCA5A5] flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />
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
                  <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-2">
                    <h5 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6EE7B7] flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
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
                <div className="rounded-xl border border-[#4B3714] bg-[#1B1306] p-4 space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FCD34D]">
                    Internal Trainer Coaching Notes (Hidden from Members)
                  </span>
                  <p className="text-xs text-[#FDE68A] italic">{previewExercise.trainerNotes}</p>
                </div>
              )}

              {/* Author & ID info (Only in Trainer mode) */}
              {previewMode === 'trainer' && (
                <div className="rounded-lg border border-[#262626] bg-[#121212] px-4 py-2.5 text-xs text-[#A3A3A3] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Authored by: <strong className="text-white">{previewExercise.authorName || 'Coach'}</strong>
                  </span>
                  <span>
                    Content ID: <code className="text-[#D4D4D4]">{previewExercise.contentId}</code>
                  </span>
                </div>
              )}

              <div className="pt-3 border-t border-[#262626] flex items-center justify-between">
                <span className="text-xs text-[#737373]">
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
                      className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#404040] hover:text-white cursor-pointer"
                    >
                      Edit Exercise
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewExercise(null)}
                    className="h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer"
                  >
                    Return to Exercise Studio
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CREATE / EDIT EXERCISE MODAL */}
      <AnimatePresence>
        {editorOpen && (
          <motion.div
            key="exercise-editor-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setEditorOpen(false)}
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
              className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[#161616] border border-[#262626] rounded-xl p-5 sm:p-6 my-auto space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                <h2 className="text-[15px] font-semibold tracking-tight text-white">
                  {isNew ? 'Create New Exercise Guide' : 'Edit Exercise Guide'}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {successMsg && (
                <div className="rounded-lg border border-[#164E35] bg-[#0B2218] p-3 text-xs text-[#6EE7B7] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleSaveExercise} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Exercise Name <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Barbell Incline Bench Press"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Category <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomSelect
                      value={category}
                      onChange={setCategory}
                      ariaLabel="Exercise category"
                      options={EXERCISE_CATEGORIES.map((cat) => ({ value: cat, label: cat }))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Target Muscle Group
                    </label>
                    <input
                      type="text"
                      value={targetMuscleGroup}
                      onChange={(e) => setTargetMuscleGroup(e.target.value)}
                      placeholder="e.g. Upper Chest, Triceps"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Equipment Required
                    </label>
                    <CustomSelect
                      value={equipment}
                      onChange={setEquipment}
                      ariaLabel="Equipment required"
                      options={EQUIPMENT_OPTIONS.map((eq) => ({ value: eq, label: eq }))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Difficulty Level
                    </label>
                    <CustomSelect
                      value={difficultyLevel}
                      onChange={(val) => setDifficultyLevel(val as 'Beginner' | 'Intermediate' | 'Advanced')}
                      ariaLabel="Difficulty level"
                      align="right"
                      options={[
                        { value: 'Beginner', label: 'Beginner' },
                        { value: 'Intermediate', label: 'Intermediate' },
                        { value: 'Advanced', label: 'Advanced' },
                      ]}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Overview / Summary Description
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief summary of the movement and primary benefits..."
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Recommended Sets &amp; Reps / Duration
                    </label>
                    <input
                      type="text"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      placeholder="e.g. 4 Sets x 8-12 Reps"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Publish Status
                    </label>
                    <CustomSelect
                      value={status}
                      onChange={(val) => setStatus(val as GymContentStatus)}
                      ariaLabel="Publish status"
                      align="right"
                      options={[
                        { value: 'published', label: 'Published' },
                        { value: 'draft', label: 'Draft' },
                        { value: 'archived', label: 'Archived' },
                      ]}
                    />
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
                <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                    Step-by-Step Execution Instructions
                  </h4>
                  <div className="space-y-2">
                    <AnimatePresence initial={false}>
                      {steps.map((st, i) => (
                        <motion.div
                          key={i}
                          initial={
                            shouldReduceMotion
                              ? { opacity: 1 }
                              : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
                          }
                          animate={{ opacity: 1, height: 'auto', y: 0 }}
                          exit={
                            shouldReduceMotion
                              ? { opacity: 0 }
                              : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
                          }
                          transition={{
                            duration: shouldReduceMotion ? 0 : 0.2,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="flex items-center gap-2"
                        >
                          <span className="text-xs font-semibold text-[#737373] w-5 text-center tabular-nums">{i + 1}.</span>
                          <input
                            type="text"
                            value={st}
                            onChange={(e) => {
                              const next = [...steps];
                              next[i] = e.target.value;
                              setSteps(next);
                            }}
                            className="flex-1 h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setSteps(steps.filter((_, idx) => idx !== i))}
                            className="p-1.5 text-[#A3A3A3] hover:text-[#FCA5A5] transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={newStep}
                      onChange={(e) => setNewStep(e.target.value)}
                      placeholder="Add instruction step..."
                      className="flex-1 h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newStep.trim()) return;
                        setSteps([...steps, newStep.trim()]);
                        setNewStep('');
                      }}
                      className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white cursor-pointer"
                    >
                      Add Step
                    </button>
                  </div>
                </div>

                {/* Common Mistakes & Safety Tips */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Common Mistakes */}
                  <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
                    <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FCA5A5]">
                      Common Mistakes to Avoid
                    </h4>
                    <div className="space-y-2">
                      <AnimatePresence initial={false}>
                        {commonMistakes.map((m, i) => (
                          <motion.div
                            key={i}
                            initial={
                              shouldReduceMotion
                                ? { opacity: 1 }
                                : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
                            }
                            animate={{ opacity: 1, height: 'auto', y: 0 }}
                            exit={
                              shouldReduceMotion
                                ? { opacity: 0 }
                                : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
                            }
                            transition={{
                              duration: shouldReduceMotion ? 0 : 0.2,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="text"
                              value={m}
                              onChange={(e) => {
                                const next = [...commonMistakes];
                                next[i] = e.target.value;
                                setCommonMistakes(next);
                              }}
                              className="flex-1 h-8 rounded-lg border border-[#2A2A2A] bg-[#101010] px-2.5 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setCommonMistakes(commonMistakes.filter((_, idx) => idx !== i))}
                              className="text-[#A3A3A3] hover:text-[#FCA5A5] transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newMistake}
                        onChange={(e) => setNewMistake(e.target.value)}
                        placeholder="Add common mistake..."
                        className="flex-1 h-8 rounded-lg border border-[#2A2A2A] bg-[#101010] px-2.5 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newMistake.trim()) return;
                          setCommonMistakes([...commonMistakes, newMistake.trim()]);
                          setNewMistake('');
                        }}
                        className="h-8 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>

                  {/* Safety Tips */}
                  <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
                    <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6EE7B7]">
                      Safety &amp; Form Tips
                    </h4>
                    <div className="space-y-2">
                      <AnimatePresence initial={false}>
                        {safetyTips.map((s, i) => (
                          <motion.div
                            key={i}
                            initial={
                              shouldReduceMotion
                                ? { opacity: 1 }
                                : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
                            }
                            animate={{ opacity: 1, height: 'auto', y: 0 }}
                            exit={
                              shouldReduceMotion
                                ? { opacity: 0 }
                                : { opacity: 0, height: 0, y: -4, overflow: 'hidden' }
                            }
                            transition={{
                              duration: shouldReduceMotion ? 0 : 0.2,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="text"
                              value={s}
                              onChange={(e) => {
                                const next = [...safetyTips];
                                next[i] = e.target.value;
                                setSafetyTips(next);
                              }}
                              className="flex-1 h-8 rounded-lg border border-[#2A2A2A] bg-[#101010] px-2.5 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setSafetyTips(safetyTips.filter((_, idx) => idx !== i))}
                              className="text-[#A3A3A3] hover:text-[#FCA5A5] transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newSafetyTip}
                        onChange={(e) => setNewSafetyTip(e.target.value)}
                        placeholder="Add safety tip..."
                        className="flex-1 h-8 rounded-lg border border-[#2A2A2A] bg-[#101010] px-2.5 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newSafetyTip.trim()) return;
                          setSafetyTips([...safetyTips, newSafetyTip.trim()]);
                          setNewSafetyTip('');
                        }}
                        className="h-8 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#404040] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Trainer Notes &amp; Coaching Tips
                  </label>
                  <textarea
                    rows={2}
                    value={trainerNotes}
                    onChange={(e) => setTrainerNotes(e.target.value)}
                    placeholder="Additional expert coaching notes for members or other trainers..."
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="pt-3 border-t border-[#262626] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !title.trim()}
                    className="h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save & Publish Exercise'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
