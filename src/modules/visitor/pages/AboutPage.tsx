import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { EditorSectionOverlay } from '../../../components/layout/EditorSectionOverlay';
import { PageHero } from '../../../components/layout/PageHero';
import { SafeImage } from '../../../components/ui/SafeImage';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { RouteLink, useRouter } from '../../../context/RouterContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import { resolveWebsiteAssetUrl } from '../../../lib/websiteAssets';
import { WebsiteContentBundle } from '../../../types/website';

interface AboutPageProps {
  editorMode?: boolean;
  overrideContent?: WebsiteContentBundle;
  onEditAboutSection?: (
    focus: 'story' | 'philosophy' | 'zones' | 'pillars' | 'equipment'
  ) => void;
  onOpenContentTab?: (tab: 'about_contact' | 'gallery') => void;
  onNavigateEditorPage?: (route: string) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({
  editorMode = false,
  overrideContent,
  onEditAboutSection,
  onOpenContentTab,
  onNavigateEditorPage,
}) => {
  const { openInquiryModal } = useRouter();
  const { businessProfile } = useGymPolicies();
  const { publishedContent } = useWebsiteContent();
  const content = overrideContent || publishedContent;
  const aboutPage = content.aboutPage;

  return (
    <div>
      <PageHero
        title={`About ${businessProfile.gymName}`}
        subtitle="Our training philosophy, facility layout structure, and commitment to purposeful coaching."
        breadcrumbCurrent="About"
      />

      <section className="py-12 sm:py-16 border-b border-[#303030] bg-[#090909]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
          <EditorSectionOverlay
            editorMode={editorMode}
            label="About Page Hero & Gym Story"
            actionLabel="Edit Story & Photo"
            onEdit={() => onEditAboutSection?.('story')}
            secondaryAction={
              onOpenContentTab
                ? { label: 'Business Profile', onClick: () => onOpenContentTab('about_contact') }
                : undefined
            }
          />
          {/* Gym Story Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
                {aboutPage.eyebrow}
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold uppercase text-[#FFFFFF] text-balance">
                {aboutPage.headline}
              </h2>
              <div className="mt-5 space-y-4 text-sm sm:text-base text-[#B8B8B8] leading-relaxed">
                {aboutPage.storyParagraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
              <div className="mt-7 flex flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => {
                    if (editorMode) {
                      onNavigateEditorPage?.('/contact');
                      return;
                    }
                    openInquiryModal({ mode: 'trial', subjectLabel: 'Guided Facility Tour' });
                  }}
                  className="rounded-md bg-[#E32636] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors cursor-pointer"
                >
                  Request Facility Tour
                </button>
                {onNavigateEditorPage ? (
                  <button
                    type="button"
                    onClick={() => onNavigateEditorPage('/programs')}
                    className="rounded-md border border-[#303030] bg-[#171717] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E32636] transition-colors cursor-pointer"
                  >
                    Explore Programs
                  </button>
                ) : (
                  <RouteLink
                    to="/programs"
                    className="rounded-md border border-[#303030] bg-[#171717] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E32636] transition-colors"
                  >
                    Explore Programs
                  </RouteLink>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 overflow-hidden rounded-xl border border-[#303030] bg-[#171717]">
              <SafeImage
                src={resolveWebsiteAssetUrl(aboutPage.environmentImageUrl)}
                alt={aboutPage.environmentImageAlt || businessProfile.gymName}
                className="h-full min-h-[300px] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Philosophy */}
      <section className="py-16 sm:py-20 border-b border-[#303030] bg-[#171717]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EditorSectionOverlay
            editorMode={editorMode}
            label="Coaching & Training Philosophy"
            actionLabel="Edit Philosophy"
            onEdit={() => onEditAboutSection?.('philosophy')}
          />
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
              Coaching Approach
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
              {aboutPage.philosophyTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {aboutPage.philosophyPoints.map((point) => (
              <div
                key={point.id || point.label}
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
          <EditorSectionOverlay
            editorMode={editorMode}
            label="Training Floor & Facility Zones"
            actionLabel="Edit Zones"
            onEdit={() => onEditAboutSection?.('zones')}
            secondaryAction={
              onOpenContentTab
                ? { label: 'Manage Gallery', onClick: () => onOpenContentTab('gallery') }
                : undefined
            }
          />
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
                Facilities &amp; Environment
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                {aboutPage.facilityZonesTitle || 'Training Floor Breakdown'}
              </h2>
            </div>
            {onNavigateEditorPage ? (
              <button
                type="button"
                onClick={() => onNavigateEditorPage('/gallery')}
                className="text-xs font-semibold uppercase tracking-wider text-[#E32636] hover:text-[#FFFFFF] transition-colors cursor-pointer"
              >
                View Photos in Gallery &rarr;
              </button>
            ) : (
              <RouteLink
                to="/gallery"
                className="text-xs font-semibold uppercase tracking-wider text-[#E32636] hover:text-[#FFFFFF] transition-colors"
              >
                View Photos in Gallery &rarr;
              </RouteLink>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {aboutPage.facilityZones.map((zone, idx) => (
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
          <EditorSectionOverlay
            editorMode={editorMode}
            label="Why Choose Gym Revolution Pillars"
            actionLabel="Edit Pillars"
            onEdit={() => onEditAboutSection?.('pillars')}
          />
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
              Why Choose Us
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
              {aboutPage.whyChooseTitle || 'What Sets the Experience Apart'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {aboutPage.whyChoosePillars.map((pillar) => (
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
