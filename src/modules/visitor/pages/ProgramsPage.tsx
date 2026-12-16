import React, { useState } from 'react';
import { Dumbbell, UserCheck } from 'lucide-react';
import { PageHero } from '../../../components/layout/PageHero';
import { SafeImage } from '../../../components/ui/SafeImage';
import { useRouter } from '../../../context/RouterContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import { WebsiteProgramItem } from '../../../types/website';

type ProgramFilter = 'All' | WebsiteProgramItem['category'];

const FILTER_OPTIONS: ProgramFilter[] = [
  'All',
  'Strength',
  'Conditioning',
  'Functional & Combat',
  'Personal Coaching',
];

export const ProgramsPage: React.FC = () => {
  const { openInquiryModal } = useRouter();
  const { publishedContent } = useWebsiteContent();
  const [selectedCategory, setSelectedCategory] = useState<ProgramFilter>('All');

  const allPrograms = publishedContent.programs.filter((p) => p.visible !== false);
  const visiblePrograms =
    selectedCategory === 'All'
      ? allPrograms
      : allPrograms.filter((p) => p.category === selectedCategory);

  const equipmentZones = publishedContent.aboutPage.equipmentOverview;
  const trainers = publishedContent.sections.trainers.items;

  return (
    <div>
      <PageHero
        title="Training & Programs"
        subtitle="Explore strength, conditioning, functional turf training, equipment zones, and 1-on-1 coaching programs."
        breadcrumbCurrent="Programs"
      />

      {/* Programs & Category Filter */}
      <section className="py-14 sm:py-20 border-b border-[#303030] bg-[#090909]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
                {publishedContent.sections.training.eyebrow}
              </p>
              <h2 className="mt-1 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                {publishedContent.sections.training.title}
              </h2>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter training programs">
              {FILTER_OPTIONS.map((cat) => {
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
          </div>

          {visiblePrograms.length === 0 ? (
            <div className="rounded-xl border border-[#303030] bg-[#171717] p-8 text-center text-sm text-[#B8B8B8]">
              No programs are currently listed in this category.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {visiblePrograms.map((program) => (
                <article
                  key={program.id}
                  className="overflow-hidden rounded-xl border border-[#303030] bg-[#171717] flex flex-col"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#090909]">
                    <SafeImage
                      src={program.imageUrl}
                      alt={program.imageAlt || program.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#B8B8B8]">
                        <span className="font-semibold uppercase tracking-wider text-[#E32636]">
                          {program.category}
                        </span>
                        {program.targetAudience && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{program.targetAudience}</span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-2 font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                        {program.title}
                      </h3>
                      <p className="mt-2.5 text-sm text-[#B8B8B8] leading-relaxed">
                        {program.summary}
                      </p>
                      {program.equipmentFocus && (
                        <p className="mt-3 text-xs text-[#B8B8B8] border-t border-[#303030] pt-3">
                          {program.equipmentFocus}
                        </p>
                      )}
                    </div>

                    <div className="mt-6">
                      <button
                        type="button"
                        onClick={() =>
                          openInquiryModal({
                            mode: 'trial',
                            subjectLabel: program.title,
                          })
                        }
                        className="inline-flex items-center justify-center rounded-md border border-[#303030] bg-[#090909] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#E32636] hover:border-[#E32636] transition-colors cursor-pointer"
                      >
                        Inquire About This Program
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Equipment Information + Personal Training */}
      <section className="py-16 sm:py-20 border-b border-[#303030] bg-[#171717]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
              <Dumbbell className="w-4 h-4" aria-hidden="true" />
              Equipment Overview
            </div>
            <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
              {publishedContent.aboutPage.equipmentZonesTitle || 'Floor & Equipment Zones'}
            </h2>
            <div className="mt-6 space-y-4">
              {equipmentZones.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#303030] bg-[#090909] p-5"
                >
                  <h3 className="font-display text-lg font-bold uppercase text-[#FFFFFF]">
                    {item.zone}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#B8B8B8] leading-relaxed">{item.details}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#090909] p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
                <UserCheck className="w-4 h-4" aria-hidden="true" />
                1-on-1 Coaching
              </div>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                {publishedContent.sections.benefits.ptNoteTitle || 'Personal Training Track'}
              </h2>
              <p className="mt-4 text-sm text-[#B8B8B8] leading-relaxed">
                {publishedContent.sections.benefits.ptNoteBody}
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[#B8B8B8] border-t border-[#303030] pt-5">
                <li>• Initial movement assessment &amp; baseline screening</li>
                <li>• Structured weekly training blocks tailored to your schedule</li>
                <li>• Technique coaching &amp; consistent progress check-ins</li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() =>
                openInquiryModal({
                  mode: 'general',
                  subjectLabel: 'Personal Training Consultation',
                })
              }
              className="mt-8 w-full rounded-md bg-[#E32636] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors cursor-pointer"
            >
              Request Coaching Consultation
            </button>
          </div>
        </div>
      </section>

      {/* Coaching Staff */}
      {trainers.length > 0 && (
        <section className="py-16 sm:py-20 bg-[#090909]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
                {publishedContent.sections.trainers.eyebrow}
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                {publishedContent.sections.trainers.title}
              </h2>
              <p className="mt-2 text-sm text-[#B8B8B8]">
                {publishedContent.sections.trainers.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {trainers.map((trainer) => (
                <div
                  key={trainer.id}
                  className="overflow-hidden rounded-xl border border-[#303030] bg-[#171717] flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#090909]">
                      <SafeImage
                        src={trainer.imageUrl}
                        alt={trainer.imageAlt || trainer.name}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                    <div className="p-6">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#E32636]">
                        {trainer.specialty}
                      </p>
                      <h3 className="mt-1 font-display text-xl font-bold uppercase text-[#FFFFFF]">
                        {trainer.name}
                      </h3>
                      <p className="text-xs text-[#B8B8B8] mt-0.5">{trainer.roleTitle}</p>
                      <p className="mt-3 text-sm text-[#B8B8B8] leading-relaxed">{trainer.bio}</p>
                    </div>
                  </div>
                  <div className="px-6 pb-6 pt-3 border-t border-[#303030] text-xs text-[#B8B8B8]">
                    {trainer.credentials || trainer.footerTag}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
