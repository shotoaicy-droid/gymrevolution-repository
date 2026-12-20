import React, { useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { Clock, Users } from 'lucide-react';
import { EditorSectionOverlay } from '../../../components/layout/EditorSectionOverlay';
import { PageHero } from '../../../components/layout/PageHero';
import { useRouter } from '../../../context/RouterContext';
import {
  SCHEDULE_CHANGE_EVENT,
  SCHEDULE_DAYS,
  getStoredScheduleSessions,
  saveStoredScheduleSessions,
} from '../../../data/scheduleData';
import { db } from '../../../lib/firebase';
import { fetchClassWaitlistState } from '../../../lib/classWaitlistService';
import { ClassLiveSummary, ScheduleCategory, ScheduleSession } from '../../../types/platform';
import { WebsiteSectionKey } from '../../../types/website';

const CATEGORY_FILTERS: ScheduleCategory[] = [
  'All',
  'Strength',
  'Conditioning',
  'Combat & Mobility',
];

interface SchedulePageProps {
  editorMode?: boolean;
  onEditSection?: (key: WebsiteSectionKey) => void;
  onOpenContentTab?: (tab: 'schedule') => void;
  onNavigateEditorPage?: (route: string) => void;
}

export const SchedulePage: React.FC<SchedulePageProps> = ({
  editorMode = false,
  onEditSection,
  onOpenContentTab,
  onNavigateEditorPage,
}) => {
  const { openInquiryModal } = useRouter();
  const [sessions, setSessions] = useState<ScheduleSession[]>(getStoredScheduleSessions);
  const [scheduleLoading, setScheduleLoading] = useState<boolean>(
    () => getStoredScheduleSessions().length === 0
  );
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ScheduleCategory>('All');
  const [selectedDay, setSelectedDay] = useState<ScheduleSession['day'] | 'All'>('All');
  const [liveSummaries, setLiveSummaries] = useState<ClassLiveSummary[]>([]);

  React.useEffect(() => {
    void fetchClassWaitlistState().then((state) => {
      if (state?.classes) setLiveSummaries(state.classes);
    });
    const handleScheduleChange = (e: Event) => {
      const customEvent = e as CustomEvent<ScheduleSession[]>;
      if (customEvent.detail) {
        setSessions(customEvent.detail);
        setScheduleLoading(false);
      }
    };
    window.addEventListener(SCHEDULE_CHANGE_EVENT, handleScheduleChange);

    const unsub = onSnapshot(
      collection(db, 'classSchedule'),
      (snap) => {
        setScheduleLoading(false);
        setScheduleError(null);
        if (snap.empty) return;
        const remote: ScheduleSession[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id || docSnap.id),
            day: (d.day as ScheduleSession['day']) || 'Monday',
            slotLabel: String(d.slotLabel || ''),
            className: String(d.className || ''),
            category: (d.category as ScheduleSession['category']) || 'Conditioning',
            trainerLabel: String(d.trainerLabel || 'Certified Coach'),
            durationLabel: String(d.durationLabel || '60 min'),
            sampleCapacityLabel: String(d.sampleCapacityLabel || '20 spots'),
            maxCapacity: typeof d.maxCapacity === 'number' ? d.maxCapacity : undefined,
            promotionWindowSeconds:
              typeof d.promotionWindowSeconds === 'number' ? d.promotionWindowSeconds : undefined,
            status: d.status === 'cancelled' ? 'cancelled' : 'active',
            publicVisible: d.publicVisible !== false,
            description: String(d.description || ''),
            isSample: Boolean(d.isSample),
          };
        });
        if (remote.length > 0) {
          setSessions(remote);
          saveStoredScheduleSessions(remote);
        }
      },
      () => {
        setScheduleLoading(false);
        setScheduleError('Unable to refresh live class schedule right now. Showing last synced schedule.');
      }
    );

    return () => {
      window.removeEventListener(SCHEDULE_CHANGE_EVENT, handleScheduleChange);
      unsub();
    };
  }, []);

  const publicSessions = sessions.filter((session) => session.publicVisible !== false);

  const filteredSessions = publicSessions.filter((session) => {
    const matchesCategory =
      selectedCategory === 'All' || session.category === selectedCategory;
    const matchesDay = selectedDay === 'All' || session.day === selectedDay;
    return matchesCategory && matchesDay;
  });

  return (
    <div>
      <PageHero
        title="Class Schedule"
        subtitle="Weekly timetable showing active studio sessions, coach assignments, durations, and trial booking."
        breadcrumbCurrent="Schedule"
      />

      <section className="py-14 sm:py-20 bg-[#090909]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EditorSectionOverlay
            editorMode={editorMode}
            label="Live Weekly Class Schedule (Synced with Schedule Manager)"
            actionLabel="Manage Schedule Batches"
            onEdit={() => onOpenContentTab?.('schedule')}
            secondaryAction={
              onEditSection
                ? { label: 'Edit Studio Cards', onClick: () => onEditSection('classes') }
                : undefined
            }
          />
          {/* Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 border-b border-[#303030] pb-6 mb-8">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by training category">
              {CATEGORY_FILTERS.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-2 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#E32636] text-[#FFFFFF]'
                        : 'border border-[#303030] bg-[#171717] text-[#B8B8B8] hover:text-[#FFFFFF] hover:border-[#FFFFFF]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by day">
              <button
                type="button"
                onClick={() => setSelectedDay('All')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  selectedDay === 'All'
                    ? 'bg-[#FFFFFF] text-[#090909]'
                    : 'border border-[#303030] bg-[#171717] text-[#B8B8B8] hover:text-[#FFFFFF]'
                }`}
              >
                All Days
              </button>
              {SCHEDULE_DAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    selectedDay === day
                      ? 'bg-[#FFFFFF] text-[#090909]'
                      : 'border border-[#303030] bg-[#171717] text-[#B8B8B8] hover:text-[#FFFFFF]'
                  }`}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          {scheduleError && (
            <div className="mb-6 rounded-xl border border-[#7F1D1D] bg-[#1B0A0C] px-4 py-3 text-xs text-[#FCA5A5]">
              {scheduleError}
            </div>
          )}

          {/* Weekly Timetable Matrix Overview (Desktop) */}
          <div className="hidden lg:block mb-12 overflow-x-auto rounded-xl border border-[#303030] bg-[#171717]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#303030] bg-[#171717]">
                  {SCHEDULE_DAYS.map((day) => (
                    <th
                      key={day}
                      className="p-4 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] border-r border-[#303030] last:border-r-0"
                    >
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {SCHEDULE_DAYS.map((day) => {
                    const dayItems = filteredSessions.filter((s) => s.day === day);
                    return (
                      <td
                        key={day}
                        className="align-top p-3 border-r border-[#303030] last:border-r-0 min-w-[165px]"
                      >
                        {dayItems.length === 0 ? (
                          <p className="text-xs text-[#737373] py-4 text-center">No match</p>
                        ) : (
                          <div className="space-y-3">
                            {dayItems.map((item) => (
                              <div
                                key={item.id}
                                className="rounded-lg border border-[#303030] bg-[#090909] p-3 flex flex-col justify-between"
                              >
                                <div>
                                  <p className="text-[11px] font-mono text-[#E32636] tabular-nums">
                                    {item.slotLabel}
                                  </p>
                                  <h3 className="mt-1 font-display text-base font-bold uppercase text-[#FFFFFF]">
                                    {item.className}
                                  </h3>
                                  <p className="mt-1 text-xs text-[#B8B8B8]">{item.trainerLabel}</p>
                                  <p className="mt-1 text-[11px] text-[#B8B8B8]">
                                    {item.durationLabel} · {item.sampleCapacityLabel}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editorMode) {
                                      onNavigateEditorPage?.('/contact');
                                      return;
                                    }
                                    openInquiryModal({
                                      mode: 'trial',
                                      subjectLabel: `${item.className} (${item.day})`,
                                    });
                                  }}
                                  className="mt-3 w-full rounded bg-[#171717] border border-[#303030] py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#E32636] hover:border-[#E32636] transition-colors cursor-pointer"
                                >
                                  Request Trial
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Detailed Session Cards (All Screens) */}
          <div>
            <h2 className="font-display text-2xl font-bold uppercase text-[#FFFFFF] mb-6 tabular-nums">
              Session Breakdown ({filteredSessions.length})
            </h2>

            {scheduleLoading && filteredSessions.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="rounded-xl border border-[#303030] bg-[#171717] p-6 animate-pulse space-y-3"
                  >
                    <div className="h-3 w-28 rounded bg-[#303030]" />
                    <div className="h-6 w-48 rounded bg-[#303030]" />
                    <div className="h-4 w-full rounded bg-[#262626]" />
                  </div>
                ))}
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="rounded-xl border border-[#303030] bg-[#171717] p-8 text-center">
                <p className="text-sm text-[#B8B8B8]">
                  {publicSessions.length === 0
                    ? 'No public group classes are currently scheduled. Check back soon or contact reception.'
                    : 'No sessions match the selected filters.'}
                </p>
                {(selectedCategory !== 'All' || selectedDay !== 'All') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSelectedDay('All');
                    }}
                    className="mt-4 rounded-md border border-[#303030] bg-[#090909] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E32636] cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredSessions.map((session) => {
                  const live = liveSummaries.find((s) => s.classId === session.id);
                  const isCancelled = (live?.status ?? session.status) === 'cancelled';
                  const capacityLabel = live
                    ? isCancelled
                      ? 'Cancelled by Staff'
                      : live.isFull
                      ? `Full (${live.waitlistCount} waitlisted)`
                      : `${live.availableSeats} of ${live.maxCapacity} spots left`
                    : session.sampleCapacityLabel;
                  return (
                    <article
                      key={session.id}
                      className="rounded-xl border border-[#303030] bg-[#171717] p-6 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B8B8B8]">
                          <span className="font-semibold uppercase text-[#FFFFFF]">
                            {session.day} · {session.category}
                          </span>
                          <span className="font-mono text-[#E32636] tabular-nums">
                            {session.slotLabel}
                          </span>
                        </div>

                        <h3 className="mt-2 font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                          {session.className}
                        </h3>
                        <p className="mt-2 text-sm text-[#B8B8B8] leading-relaxed">
                          {session.description}
                        </p>

                        <div className="mt-4 pt-4 border-t border-[#303030] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#B8B8B8]">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#E32636]" aria-hidden="true" />
                            {session.durationLabel} · {session.trainerLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <Users className="w-3.5 h-3.5 text-[#E32636]" aria-hidden="true" />
                            {capacityLabel}
                          </span>
                        </div>
                      </div>

                      <div className="mt-5">
                        <button
                          type="button"
                          disabled={isCancelled}
                          onClick={() => {
                            if (editorMode) {
                              onNavigateEditorPage?.('/contact');
                              return;
                            }
                            openInquiryModal({
                              mode: 'trial',
                              subjectLabel: `${session.className} (${session.day})`,
                            });
                          }}
                          className="rounded-md bg-[#E32636] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {isCancelled ? 'Session Cancelled' : 'Book Trial Visit'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
