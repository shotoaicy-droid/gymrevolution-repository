import React from 'react';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { RouteLink } from '../../context/RouterContext';
import { useWebsiteContent } from '../../context/WebsiteContentContext';
import { resolveWebsiteAssetUrl } from '../../lib/websiteAssets';
import { SafeImage } from '../ui/SafeImage';
import { HERO_MEDIA } from '../../data/siteConfig';

interface PageHeroProps {
  title: string;
  subtitle: string;
  breadcrumbCurrent: string;
}

export const PageHero: React.FC<PageHeroProps> = ({
  title,
  subtitle,
  breadcrumbCurrent,
}) => {
  const { user, role } = useAuth();
  const { businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const isMemberUser = Boolean(user && role === 'member');
  const heroImageUrl =
    resolveWebsiteAssetUrl(activeContent.sections.hero.backgroundImageUrl) ||
    resolveWebsiteAssetUrl(HERO_MEDIA.image);
  const heroImageAlt = activeContent.sections.hero.backgroundImageAlt || HERO_MEDIA.imageAlt;

  return (
    <section className="relative overflow-hidden border-b border-[var(--gr-color-border,#303030)] bg-[var(--gr-color-bg,#090909)]">
      <div className="absolute inset-0 opacity-25">
        <SafeImage
          src={heroImageUrl}
          alt={heroImageAlt}
          priority
          className="h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, var(--gr-color-bg, #090909), rgba(9, 9, 9, 0.85), rgba(9, 9, 9, 0.65))',
          }}
        />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-22">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--gr-color-muted,#B8B8B8)] mb-5"
        >
          <RouteLink
            to={isMemberUser ? '/member' : '/'}
            className="hover:text-[var(--gr-color-text,#FFFFFF)] transition-colors"
          >
            {isMemberUser ? 'Dashboard' : 'Home'}
          </RouteLink>
          <ChevronRight
            className="w-3.5 h-3.5 text-[var(--gr-color-primary,#E32636)]"
            aria-hidden="true"
          />
          <span className="text-[var(--gr-color-text,#FFFFFF)]">{breadcrumbCurrent}</span>
        </nav>

        <div className="flex items-center gap-3 mb-3">
          <span className="h-0.5 w-8 bg-[var(--gr-color-primary,#E32636)]" aria-hidden="true" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--gr-color-primary,#E32636)]">
            {businessProfile.gymName} · {businessProfile.tagline || 'Ahmedabad'}
          </span>
        </div>

        <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[var(--gr-color-text,#FFFFFF)] uppercase text-balance max-w-3xl leading-[1.02]">
          {title}
        </h1>
        <p className="mt-4 max-w-2xl text-base sm:text-lg text-[var(--gr-color-muted,#B8B8B8)] leading-relaxed">
          {subtitle}
        </p>
      </div>
    </section>
  );
};
