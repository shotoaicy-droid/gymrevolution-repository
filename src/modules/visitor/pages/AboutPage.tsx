import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { PageHero } from '../../../components/layout/PageHero';
import { SafeImage } from '../../../components/ui/SafeImage';
import { SampleNotice } from '../../../components/ui/SampleNotice';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { RouteLink, useRouter } from '../../../context/RouterContext';
import { ABOUT_STORY_CONTENT, WHY_CHOOSE_PILLARS } from '../../../data/aboutData';

export const AboutPage: React.FC = () => {
  const { openInquiryModal } = useRouter();
  const { businessProfile } = useGymPolicies();

  return (
    <div>
      <PageHero
        title={`About ${businessProfile.gymName}`}
        subtitle="Our training philosophy, facility layout structure, and commitment to purposeful coaching."
        breadcrumbCurrent="About"
      />

      <section className="py-12 sm:py-16 border-b border-[#303030] bg-[#090909]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
          <SampleNotice
            title="About Section Placeholder"
            message="Story copy, facility zone specs, and operational highlights below are structured proposal placeholders ready for GYM REVOLUTION’s verified brand story."
          />

          {/* Gym Story Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
                {ABOUT_STORY_CONTENT.eyebrow}
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold uppercase text-[#FFFFFF] text-balance">
                {ABOUT_STORY_CONTENT.headline}
              </h2>
              <div className="mt-5 space-y-4 text-sm sm:text-base text-[#B8B8B8] leading-relaxed">
                {ABOUT_STORY_CONTENT.storyParagraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
              <div className="mt-7 flex flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => openInquiryModal({ mode: 'trial', subjectLabel: 'Guided Facility Tour' })}
                  className="rounded-md bg-[#E32636] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors cursor-pointer"
                >
                  Request Facility Tour
                </button>
                <RouteLink
                  to="/programs"
                  className="rounded-md border border-[#303030] bg-[#171717] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E32636] transition-colors"
                >
                  Explore Programs
                </RouteLink>
              </div>
            </div>

            <div className="lg:col-span-6 overflow-hidden rounded-xl border border-[#303030] bg-[#171717]">
              <SafeImage
                src={ABOUT_STORY_CONTENT.environmentImage}
                alt={ABOUT_STORY_CONTENT.environmentImageAlt}
                className="h-full min-h-[300px] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Philosophy */}
      <section className="py-16 sm:py-20 border-b border-[#303030] bg-[#171717]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
              Coaching Approach
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
              {ABOUT_STORY_CONTENT.philosophyTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ABOUT_STORY_CONTENT.philosophyPoints.map((point) => (
              <div
                key={point.label}
                className="rounded-xl border border-[#303030] bg-[#090909] p-6"
              >
                <CheckCircle2 className="w-5 h-5 text-[#E32636] mb-3" aria-hidden="true" />
                <h3 className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                  {point.label}
                </h3>
                <p className="mt-2 text-sm text-[#B8B8B8] leading-relaxed">{point.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Facilities & Environment */}
      <section className="py-16 sm:py-20 border-b border-[#303030] bg-[#090909]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
                Facilities &amp; Environment
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                Training Floor Breakdown (Sample Zones)
              </h2>
            </div>
            <RouteLink
              to="/gallery"
              className="text-xs font-semibold uppercase tracking-wider text-[#E32636] hover:text-[#FFFFFF] transition-colors"
            >
              View Photos in Gallery &rarr;
            </RouteLink>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ABOUT_STORY_CONTENT.facilityZonesPreview.map((zone, idx) => (
              <div
                key={zone.id}
                className="rounded-xl border border-[#303030] bg-[#171717] p-6"
              >
                <span className="font-mono text-xs font-semibold text-[#E32636] tabular-nums">
                  ZONE 0{idx + 1}
                </span>
                <h3 className="mt-2 font-display text-xl font-bold uppercase text-[#FFFFFF]">
                  {zone.name}
                </h3>
                <p className="mt-2 text-sm text-[#B8B8B8] leading-relaxed">{zone.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose This Gym */}
      <section className="py-16 sm:py-20 bg-[#171717]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
              Why Choose Us
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
              What Sets the Experience Apart
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {WHY_CHOOSE_PILLARS.map((pillar) => (
              <div
                key={pillar.id}
                className="rounded-xl border border-[#303030] bg-[#090909] p-6"
              >
                <span className="font-mono text-xs font-semibold text-[#E32636] tabular-nums">
                  {pillar.indexLabel}
                </span>
                <h3 className="mt-3 font-display text-xl font-bold uppercase text-[#FFFFFF]">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm text-[#B8B8B8] leading-relaxed">{pillar.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
