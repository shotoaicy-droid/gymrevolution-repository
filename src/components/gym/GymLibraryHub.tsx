/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Filter,
  Image as ImageIcon,
  Info,
  Layers,
  Maximize2,
  Megaphone,
  Play,
  Plus,
  Search,
  Shield,
  Sparkles,
  Tag,
  User,
  Video,
  X,
} from 'lucide-react';
import { collection, onSnapshot, query, serverTimestamp, setDoc, doc, where } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/firebase';
import { ContentVisibility, GymContentRecord, GymContentType } from '../../types/platform';
import { SAMPLE_GYM_CONTENT } from '../../data/gymSeedData';
import { GymRulesSection } from './GymRulesSection';
import { SmartMediaImage, SmartVideoPlayer } from '../ui/SmartVideoPlayer';
import { ImageSourceInput, VideoSourceInput } from '../ui/VideoSourceInput';

interface GymLibraryHubProps {
  initialCategory?: string;
}

function resolveInitialTypeTab(initialCategory?: string): GymContentType | 'all' {
  if (initialCategory === 'info') return 'info';
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') || params.get('category');
    if (
      tabParam === 'info' ||
      tabParam === 'note' ||
      tabParam === 'exercise' ||
      tabParam === 'video' ||
      tabParam === 'image' ||
      tabParam === 'guide' ||
      tabParam === 'announcement'
    ) {
      return tabParam;
    }
  }
  return 'all';
}

export const GymLibraryHub: React.FC<GymLibraryHubProps> = ({ initialCategory }) => {
  const { user, profile, role } = useAuth();

  const [contentList, setContentList] = useState<GymContentRecord[]>(SAMPLE_GYM_CONTENT);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeTab, setSelectedTypeTab] = useState<GymContentType | 'all'>(() =>
    resolveInitialTypeTab(initialCategory)
  );

  // Modal Detail View States
  const [activeItem, setActiveItem] = useState<GymContentRecord | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number>(0);
  const [imageGalleryModalOpen, setImageGalleryModalOpen] = useState(false);

  // Content Creation Modal (for Staff & Admin)
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newType, setNewType] = useState<GymContentType>('note');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState('Training Advice');
  const [newCoverImage, setNewCoverImage] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newWrittenContent, setNewWrittenContent] = useState('');
  const [newVisibility, setNewVisibility] = useState<ContentVisibility>('all');
  const [savingContent, setSavingContent] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const canCreateContent = role === 'staff' || role === 'admin';

  // Fetch from Firestore or fallback to sample
  useEffect(() => {
    try {
      const q = canCreateContent
        ? collection(db, 'gymContent')
        : query(
            collection(db, 'gymContent'),
            where('status', '==', 'published'),
            where('visibility', '==', 'all')
          );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const remote: GymContentRecord[] = snapshot.docs.map((d) => d.data() as GymContentRecord);
            setContentList([
              ...remote,
              ...SAMPLE_GYM_CONTENT.filter((s) => !remote.some((r) => r.contentId === s.contentId)),
            ]);
          }
        },
        () => {}
      );
      return () => unsub();
    } catch {
      // Offline fallback
    }
  }, [canCreateContent]);

  const categories = [
    { id: 'notes', label: 'Notes', type: 'note', icon: <FileText className="h-6 w-6 text-[#DC2626]" />, desc: 'Written training advice, tips & precautions.' },
    { id: 'info', label: 'Gym Information', type: 'info', icon: <Info className="h-6 w-6 text-[#DC2626]" />, desc: 'Rules, facilities, safety & operational codes.' },
    { id: 'exercises', label: 'Exercises', type: 'exercise', icon: <Layers className="h-6 w-6 text-[#DC2626]" />, desc: 'Muscle groups, equipment & form breakdowns.' },
    { id: 'videos', label: 'Videos', type: 'video', icon: <Video className="h-6 w-6 text-[#DC2626]" />, desc: 'Demonstrations, tutorials & technique clips.' },
    { id: 'images', label: 'Images', type: 'image', icon: <ImageIcon className="h-6 w-6 text-[#DC2626]" />, desc: 'Equipment, gym floor & training galleries.' },
    { id: 'guides', label: 'Fitness Guides', type: 'guide', icon: <BookOpen className="h-6 w-6 text-[#DC2626]" />, desc: 'Comprehensive educational manuals.' },
    { id: 'announcements', label: 'Announcements', type: 'announcement', icon: <Megaphone className="h-6 w-6 text-[#DC2626]" />, desc: 'Notices, hours & schedule updates.' },
    { id: 'other', label: 'Other Resources', type: 'other', icon: <Compass className="h-6 w-6 text-[#DC2626]" />, desc: 'Specialized member downloads.' },
  ];

  const filteredContent = contentList.filter((item) => {
    if (!canCreateContent && (item.status === 'draft' || item.visibility === 'staff_only')) {
      return false;
    }

    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.authorName.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesType =
      selectedTypeTab === 'all' || item.type === selectedTypeTab;

    // Avoid showing the legacy gym_content_5 duplicate card when the full Rules & Guidelines section is shown
    const hideDuplicateStaticRules =
      !searchQuery.trim() && item.contentId === 'gym_content_5' && (selectedTypeTab === 'info' || selectedTypeTab === 'all');

    return matchesSearch && matchesType && !hideDuplicateStaticRules;
  });

  const featuredItem = contentList.find((c) => c.type === 'video' || c.type === 'guide') || contentList[0];
  const imageItems = contentList.filter((c) => c.type === 'image' || c.coverImage);

  const handlePublishContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !user) return;
    setSavingContent(true);

    const contentId = `content_${Date.now().toString(36)}`;
    const resolvedCover = newCoverImage.trim() || undefined;
    const resolvedImage =
      newType === 'image'
        ? newImageUrl.trim() || newCoverImage.trim() || undefined
        : newImageUrl.trim() || undefined;

    const newRecord: GymContentRecord = {
      contentId,
      type: newType,
      title: newTitle.trim(),
      description: newDescription.trim(),
      coverImage: resolvedCover,
      videoUrl: newVideoUrl.trim() || undefined,
      imageUrl: resolvedImage,
      category: newCategory,
      authorName: profile?.displayName || user.displayName || 'Gym Staff',
      authorId: user.uid,
      visibility: newVisibility,
      writtenContent: newWrittenContent.trim() || undefined,
      publishedAtIso: new Date().toISOString(),
      status: 'published',
    };

    const payload = Object.fromEntries(
      Object.entries({
        ...newRecord,
        title: newRecord.title.slice(0, 140),
        description: newRecord.description.slice(0, 800),
        category: newRecord.category.slice(0, 80),
        authorName: newRecord.authorName.slice(0, 80),
        coverImage: newRecord.coverImage?.slice(0, 600),
        videoUrl: newRecord.videoUrl?.slice(0, 600),
        imageUrl: newRecord.imageUrl?.slice(0, 600),
        writtenContent: newRecord.writtenContent?.slice(0, 8000),
        updatedAt: serverTimestamp(),
      }).filter(([, val]) => val !== undefined)
    );

    const resetCreateForm = () => {
      setCreateModalOpen(false);
      setSuccessMessage('');
      setNewTitle('');
      setNewDescription('');
      setNewCoverImage('');
      setNewVideoUrl('');
      setNewImageUrl('');
      setNewWrittenContent('');
    };

    try {
      await setDoc(doc(db, 'gymContent', contentId), payload);
      setContentList((prev) => [newRecord, ...prev]);
      setSuccessMessage('Content successfully published to Gym library!');
      setTimeout(resetCreateForm, 1200);
    } catch {
      setContentList((prev) => [newRecord, ...prev]);
      setSuccessMessage('Content published locally!');
      setTimeout(resetCreateForm, 1200);
    } finally {
      setSavingContent(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080808] text-[#FFFFFF] pb-24">
      {/* 1. WELCOME HEADER */}
      <div className="border-b border-[#1C1C1C] bg-[#0B0B0B] py-12 px-6 lg:px-12">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#1A0A0B] border border-[#DC2626]/40 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#DC2626] mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              <span>GYM REVOLUTION RESOURCE PLATFORM</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
              Explore Your Gym
            </h1>
            <p className="text-sm sm:text-base text-[#A1A1A1] mt-2 max-w-2xl">
              Your comprehensive space for workouts, expert fitness knowledge, video tutorials, and training resources.
            </p>
          </div>

          {canCreateContent && (
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C2B] px-6 py-3.5 font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#DC2626]/25 transition-all cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Create Content</span>
            </button>
          )}
        </div>

        {/* Search Bar */}
        <div className="max-w-7xl mx-auto mt-8">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#8E8E8E]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search content by title, category, exercise name, or staff..."
              className="w-full rounded-2xl border border-[#262626] bg-[#121212] pl-12 pr-4 py-4 text-sm text-white placeholder-[#7A7A7A] focus:border-[#DC2626] focus:outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-[#8E8E8E] hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-6 lg:px-12 pt-10 space-y-16">
        {/* 2. FEATURED CONTENT BANNER */}
        {featuredItem && !searchQuery && (
          <div className="relative rounded-3xl border border-[#262626] bg-[#121212] overflow-hidden shadow-2xl group">
            <div className="absolute inset-0 z-10 bg-gradient-to-t from-[#0C0C0C] via-[#0C0C0C]/60 to-transparent" />
            {(featuredItem.coverImage || featuredItem.videoUrl) && (
              <SmartMediaImage
                src={featuredItem.coverImage}
                fallbackVideoUrl={featuredItem.videoUrl}
                alt={featuredItem.title}
                className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:scale-105 transition-transform duration-700"
              />
            )}
            <div className="relative z-20 p-8 sm:p-12 flex flex-col justify-end min-h-[380px] max-w-3xl">
              <div className="flex items-center gap-3 mb-3">
                <span className="rounded bg-[#DC2626] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                  FEATURED {featuredItem.type.toUpperCase()}
                </span>
                <span className="text-xs text-[#A1A1A1] uppercase tracking-wider">
                  {featuredItem.category}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
                {featuredItem.title}
              </h2>
              <p className="text-sm text-[#C4C4C4] mt-2 line-clamp-2">
                {featuredItem.description}
              </p>
              <div className="mt-6 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setActiveItem(featuredItem)}
                  className="inline-flex items-center gap-2 rounded-xl bg-white text-black px-6 py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-[#E5E5E5] transition-colors cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current text-[#DC2626]" />
                  <span>View Content</span>
                </button>
                <span className="text-xs text-[#8E8E8E]">By {featuredItem.authorName}</span>
              </div>
            </div>
          </div>
        )}

        {/* 3. CONTENT CATEGORIES */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-display text-xl font-bold uppercase tracking-wider text-white">
              Content Categories
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedTypeTab('all')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  selectedTypeTab === 'all'
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#161616] text-[#A1A1A1] hover:text-white'
                }`}
              >
                All
              </button>
              {['note', 'info', 'exercise', 'video', 'image', 'guide', 'announcement'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelectedTypeTab(t as GymContentType)}
                  className={`hidden sm:inline-block rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    selectedTypeTab === t
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#161616] text-[#A1A1A1] hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedTypeTab(cat.type as GymContentType)}
                className={`rounded-2xl border p-6 text-left transition-all cursor-pointer flex flex-col justify-between group ${
                  selectedTypeTab === cat.type
                    ? 'border-[#DC2626] bg-[#17090A]'
                    : 'border-[#202020] bg-[#111111] hover:border-[#383838] hover:bg-[#161616]'
                }`}
              >
                <div>
                  <div className="h-12 w-12 rounded-xl bg-[#1A1A1A] border border-[#2A2A2A] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    {cat.icon}
                  </div>
                  <h3 className="font-display text-base font-bold uppercase tracking-wide text-white">
                    {cat.label}
                  </h3>
                  <p className="text-xs text-[#9E9E9E] mt-1.5 line-clamp-2">
                    {cat.desc}
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-[#1C1C1C] flex items-center justify-between text-xs text-[#DC2626] font-semibold uppercase tracking-wider">
                  <span>Explore</span>
                  <span className="group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* DEDICATED GYM INFORMATION: RULES, REGULATIONS & FLOOR GUIDELINES */}
        {(selectedTypeTab === 'info' || (selectedTypeTab === 'all' && !searchQuery.trim())) && (
          <GymRulesSection />
        )}

        {/* 4. CONTENT GRID DISPLAY */}
        {(selectedTypeTab !== 'info' || filteredContent.length > 0 || searchQuery.trim().length > 0) && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-xl font-bold uppercase tracking-wider text-white">
                {selectedTypeTab === 'all'
                  ? 'All Available Resources'
                  : selectedTypeTab === 'info'
                  ? 'Additional Gym Information Notes'
                  : `${selectedTypeTab.toUpperCase()} Resources`}
              </h2>
              <span className="text-xs text-[#8E8E8E]">{filteredContent.length} items found</span>
            </div>

          {filteredContent.length === 0 ? (
            <div className="rounded-2xl border border-[#262626] bg-[#121212] p-12 text-center space-y-4">
              <div className="h-12 w-12 rounded-full bg-[#1E1E1E] flex items-center justify-center mx-auto text-[#DC2626]">
                <Search className="h-6 w-6" />
              </div>
              <h3 className="font-display text-lg font-bold uppercase text-white">No content found</h3>
              <p className="text-xs text-[#A1A1A1] max-w-md mx-auto">
                No matching gym resources found for your search. Try another keyword or category filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedTypeTab('all');
                }}
                className="rounded-xl bg-[#1E1E1E] px-4 py-2.5 text-xs font-semibold uppercase text-white hover:bg-[#2A2A2A]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredContent.map((item) => (
                <div
                  key={item.contentId}
                  onClick={() => setActiveItem(item)}
                  className="rounded-2xl border border-[#202020] bg-[#111111] overflow-hidden flex flex-col justify-between group hover:border-[#DC2626]/70 transition-all cursor-pointer shadow-lg"
                >
                  <div className="relative aspect-[16/10] bg-[#161616] overflow-hidden">
                    {item.coverImage || item.imageUrl || item.videoUrl ? (
                      <SmartMediaImage
                        src={item.coverImage || item.imageUrl}
                        fallbackVideoUrl={item.videoUrl}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1C1C1C] to-[#0A0A0A]">
                        {item.type === 'video' ? <Video className="h-10 w-10 text-[#DC2626]" /> : <BookOpen className="h-10 w-10 text-[#DC2626]" />}
                      </div>
                    )}
                    <div className="absolute top-3 left-3 bg-black/80 backdrop-blur-md px-2.5 py-1 rounded text-[10px] uppercase font-bold tracking-wider text-white border border-[#303030]">
                      {item.type}
                    </div>
                    {item.duration && (
                      <div className="absolute bottom-3 right-3 bg-black/80 backdrop-blur-md px-2 py-0.5 rounded text-[10px] font-mono text-white">
                        {item.duration}
                      </div>
                    )}
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-[#DC2626] font-semibold uppercase tracking-wider mb-1.5">
                        <span>{item.category}</span>
                        <span>{new Date(item.publishedAtIso).toLocaleDateString()}</span>
                      </div>
                      <h3 className="font-display text-base font-bold uppercase tracking-wide text-white group-hover:text-[#DC2626] transition-colors line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#9E9E9E] mt-2 line-clamp-2">
                        {item.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#1C1C1C] flex items-center justify-between text-xs text-[#8E8E8E]">
                      <span>By {item.authorName}</span>
                      <span className="text-white font-semibold uppercase group-hover:translate-x-1 transition-transform">Read &amp; View →</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
        )}
      </div>

      {/* CONTENT DETAIL / VIEWER MODAL */}
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-4xl bg-[#111111] border border-[#2B2B2B] rounded-3xl overflow-hidden shadow-2xl my-auto">
            <button
              type="button"
              onClick={() => setActiveItem(null)}
              className="absolute top-4 right-4 z-20 rounded-xl bg-black/80 border border-[#333] p-2.5 text-[#A1A1A1] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Video Player Experience */}
            {(activeItem.type === 'video' || Boolean(activeItem.videoUrl)) && (
              <div className="w-full bg-black">
                <SmartVideoPlayer
                  src={activeItem.videoUrl}
                  poster={activeItem.coverImage}
                  title={activeItem.title}
                  autoPlay
                  className="aspect-video w-full rounded-none"
                />
              </div>
            )}

            {/* Image / Gallery View */}
            {(activeItem.type === 'image' || activeItem.coverImage) &&
              activeItem.type !== 'video' &&
              !activeItem.videoUrl && (
                <div className="w-full bg-black max-h-[450px] overflow-hidden flex items-center justify-center">
                  <SmartMediaImage
                    src={activeItem.coverImage || activeItem.imageUrl}
                    alt={activeItem.title}
                    className="w-full h-full object-contain max-h-[450px]"
                  />
                </div>
              )}

            <div className="p-8 space-y-6">
              <div className="flex items-center gap-3">
                <span className="rounded bg-[#DC2626] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                  {activeItem.type.toUpperCase()}
                </span>
                <span className="text-xs text-[#A1A1A1]">{activeItem.category}</span>
                <span className="text-xs text-[#8E8E8E]">• Published {new Date(activeItem.publishedAtIso).toLocaleDateString()}</span>
              </div>

              <div>
                <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                  {activeItem.title}
                </h2>
                <p className="text-sm text-[#B8B8B8] mt-2 leading-relaxed">
                  {activeItem.description}
                </p>
              </div>

              {activeItem.writtenContent && (
                <div className="rounded-2xl border border-[#202020] bg-[#161616] p-6 text-sm text-[#D4D4D4] leading-relaxed whitespace-pre-line">
                  {activeItem.writtenContent}
                </div>
              )}

              {activeItem.steps && activeItem.steps.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#DC2626]">Step-by-Step Instructions</h4>
                  <ol className="list-decimal list-inside space-y-2 text-xs text-[#C4C4C4]">
                    {activeItem.steps.map((st, i) => (
                      <li key={i} className="leading-relaxed">{st}</li>
                    ))}
                  </ol>
                </div>
              )}

              {activeItem.safetyTips && activeItem.safetyTips.length > 0 && (
                <div className="rounded-xl border border-[#451417] bg-[#19090A] p-4 text-xs text-[#FCA5A5] space-y-1">
                  <p className="font-bold uppercase tracking-wider text-[#DC2626]">Safety Precautions</p>
                  <ul className="list-disc list-inside space-y-1">
                    {activeItem.safetyTips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-4 border-t border-[#202020] flex items-center justify-between text-xs text-[#8E8E8E]">
                <span>Author / Staff: <strong className="text-white">{activeItem.authorName}</strong></span>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="rounded-xl bg-[#222] px-5 py-2.5 text-white font-semibold uppercase hover:bg-[#333]"
                >
                  Close Viewer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE CONTENT MODAL (Staff & Admin) */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#111111] border border-[#2B2B2B] rounded-3xl p-8 shadow-2xl my-auto">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="absolute top-4 right-4 rounded-xl bg-black/80 border border-[#333] p-2 text-[#A1A1A1] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-[#202020] pb-4 mb-6">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#DC2626]">STAFF CONTENT STUDIO</span>
              <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white mt-1">
                Publish Gym Content
              </h2>
            </div>

            {successMessage && (
              <div className="mb-6 rounded-xl border border-emerald-900 bg-emerald-950/40 p-4 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            <form onSubmit={handlePublishContent} className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Content Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as GymContentType)}
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  >
                    <option value="note">Note / Tip</option>
                    <option value="info">Gym Information</option>
                    <option value="exercise">Exercise Guide</option>
                    <option value="video">Video Resource</option>
                    <option value="image">Image Gallery Photo</option>
                    <option value="guide">Fitness Guide Manual</option>
                    <option value="announcement">Gym Announcement</option>
                    <option value="other">Other Resource</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Category</label>
                  <input
                    type="text"
                    required
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="e.g. Strength, Nutrition, Rules"
                    className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Content Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Enter clear title..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Short Description</label>
                <textarea
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Summary of what members will learn..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              {(newType === 'video' || newType === 'exercise') && (
                <VideoSourceInput
                  value={newVideoUrl}
                  onChange={setNewVideoUrl}
                  onSuggestThumbnail={(thumb) => {
                    if (!newCoverImage.trim()) setNewCoverImage(thumb);
                  }}
                />
              )}

              <ImageSourceInput
                value={newCoverImage}
                onChange={setNewCoverImage}
                label={
                  newType === 'image'
                    ? 'Gallery Photo (Device Gallery or URL)'
                    : 'Cover Thumbnail (Optional)'
                }
              />

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Full Written Content / Instructions</label>
                <textarea
                  rows={4}
                  value={newWrittenContent}
                  onChange={(e) => setNewWrittenContent(e.target.value)}
                  placeholder="Write detailed notes, rules, or guide content..."
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Audience Visibility</label>
                <select
                  value={newVisibility}
                  onChange={(e) => setNewVisibility(e.target.value as ContentVisibility)}
                  className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white"
                >
                  <option value="all">All Eligible Members</option>
                  <option value="specific">Specific Assigned Members</option>
                  <option value="group">Selected Member Groups</option>
                  <option value="staff_only">Staff Only</option>
                </select>
              </div>

              <div className="pt-4 border-t border-[#202020] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-xl bg-[#1A1A1A] px-5 py-3 text-xs font-semibold uppercase text-[#A1A1A1] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingContent}
                  className="rounded-xl bg-[#DC2626] hover:bg-[#B91C2B] px-6 py-3 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50"
                >
                  {savingContent ? 'Publishing...' : 'Publish Content'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
