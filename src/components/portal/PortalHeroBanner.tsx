/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

interface PortalHeroBannerProps {
  /** Official gym photography asset (ES-imported for production builds) */
  backgroundImage: string;
  /** Subtle image alignment for responsive framing */
  imagePositionClass?: string;
  /** Small uppercase eyebrow text (e.g., "MEMBER PORTAL · PERSONAL FITNESS") */
  eyebrow: string;
  /** Main Oswald headline */
  title: string;
  /** Short supporting description in Plus Jakarta Sans */
  subtitle?: string;
  /** Official logo URL (defaults to cropped brand emblem) */
  logoUrl?: string;
  /** Gym display name for alt text */
  gymName?: string;
  /** Optional contextual metadata items separated with subtle middots (no pill spam) */
  metaItems?: string[];
  /** Optional right-side action buttons or compact status slot */
  actions?: React.ReactNode;
  /** Optional extra className for outer spacing */
  className?: string;
  /** Variant styling subtle accent differences between Member and Staff portals */
  variant?: 'member' | 'staff';
}

/**
 * Compact editorial gym banner shared by the Member Portal and Staff Portal.
 * Provides strong Gym Revolution brand depth without wasting dashboard vertical space
 * or interfering with sticky top navigation bars.
 */
export const PortalHeroBanner: React.FC<PortalHeroBannerProps> = ({
  backgroundImage,
  imagePositionClass = 'object-center',
  eyebrow,
  title,
  subtitle,
  logoUrl,
  gymName = 'Gym Revolution',
  metaItems,
  actions,
  className = '',
  variant = 'member',
}) => {
  return (
    <section
      aria-label={`${gymName} ${eyebrow}`}
      className={`relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#141414] shadow-[0_14px_34px_-20px_rgba(0,0,0,0.85)] ${className}`}
    >
      {/* Background gym imagery with responsive framing */}
      <img
        src={backgroundImage}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${imagePositionClass} opacity-45 sm:opacity-50`}
      />

      {/* Layered dark scrim for guaranteed WCAG AA text readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A0A0A]/95 via-[#0A0A0A]/82 to-[#0A0A0A]/55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            variant === 'staff'
              ? 'radial-gradient(ellipse at top right, var(--gr-color-primary-soft, rgba(220,38,38,0.22)), transparent 62%)'
              : 'radial-gradient(ellipse at bottom right, var(--gr-color-primary-soft, rgba(220,38,38,0.26)), transparent 60%)',
        }}
      />

      {/* Subtle strategic accent hairline along the top edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background:
            'linear-gradient(to right, var(--gr-portal-accent, #DC2626), var(--gr-portal-accent-hover, #EF4444), transparent)',
        }}
      />

      {/* Foreground content layout — pure flexbox, zero absolute text positioning */}
      <div className="relative z-10 flex flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6 min-h-[108px] sm:min-h-[124px]">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
          {logoUrl && (
            <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0A0A0A]/65 backdrop-blur-sm p-1.5">
              <img
                src={logoUrl}
                alt={`${gymName} logo`}
                className="h-full w-full object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
              />
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div
              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em]"
              style={{ color: 'var(--gr-portal-accent-hover, #EF4444)' }}
            >
              <span>{eyebrow}</span>
              {metaItems &&
                metaItems.filter(Boolean).map((item, idx) => (
                  <React.Fragment key={`${item}_${idx}`}>
                    <span aria-hidden="true" className="text-[#525252]">
                      &middot;
                    </span>
                    <span className="text-[#A3A3A3] tracking-[0.12em]">{item}</span>
                  </React.Fragment>
                ))}
            </div>

            <h2 className="font-display text-xl sm:text-2xl lg:text-[28px] font-bold uppercase tracking-wide text-[#FFFFFF] leading-tight break-words">
              {title}
            </h2>

            {subtitle && (
              <p className="text-xs sm:text-[13px] text-[#A3A3A3] max-w-2xl leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
};
