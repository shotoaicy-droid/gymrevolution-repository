import React from 'react';
import { Clock, Facebook, Instagram, Mail, MapPin, Phone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { RouteLink } from '../../context/RouterContext';
import { useWebsiteContent } from '../../context/WebsiteContentContext';
import { SITE_CONFIG } from '../../data/siteConfig';
import { buildPhoneHref, formatOperatingHoursCompact } from '../../lib/businessSettingsUtils';

export const Footer: React.FC = () => {
  const { user, role } = useAuth();
  const { businessProfile, policies } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const isMemberUser = Boolean(user && role === 'member');
  const compactHours = formatOperatingHoursCompact(policies);
  const behaviour = activeContent.globalSettings.behaviour;
  const visibility = activeContent.sectionVisibility;

  return (
    <footer className="border-t border-[var(--gr-color-border,#303030)] bg-[var(--gr-color-bg,#090909)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
        {/* Brand & Brief Statement */}
        <div className="lg:col-span-4">
          <RouteLink
            to={isMemberUser ? '/member' : '/'}
            className="inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-wider text-[var(--gr-color-text,#FFFFFF)] uppercase"
          >
            {businessProfile.logoUrl && (
              <img
                src={businessProfile.logoUrl}
                alt={`${businessProfile.gymName} Logo`}
                className="h-12 w-12 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              />
            )}
            <span>{businessProfile.gymName}</span>
          </RouteLink>
          <p className="mt-4 text-sm text-[var(--gr-color-muted,#B8B8B8)] leading-relaxed max-w-sm">
            {businessProfile.description || SITE_CONFIG.footerTagline}
          </p>
          <div className="mt-6 flex items-center gap-3">
            {businessProfile.instagramUrl && (
              <a
                href={businessProfile.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Follow ${businessProfile.gymName} on Instagram`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[var(--gr-color-border,#303030)] bg-[var(--gr-color-surface,#171717)] text-[var(--gr-color-text,#FFFFFF)] hover:border-[var(--gr-color-primary,#E32636)] hover:text-[var(--gr-color-primary,#E32636)] transition-colors"
              >
                <Instagram className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
            {businessProfile.facebookUrl && (
              <a
                href={businessProfile.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Follow ${businessProfile.gymName} on Facebook`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[var(--gr-color-border,#303030)] bg-[var(--gr-color-surface,#171717)] text-[var(--gr-color-text,#FFFFFF)] hover:border-[var(--gr-color-primary,#E32636)] hover:text-[var(--gr-color-primary,#E32636)] transition-colors"
              >
                <Facebook className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {isMemberUser ? (
          <>
            <div className="lg:col-span-2">
              <h3 className="font-display text-sm font-semibold tracking-wider text-[var(--gr-color-text,#FFFFFF)] uppercase mb-4">
                Member Portal
              </h3>
              <ul className="space-y-3 text-sm text-[var(--gr-color-muted,#B8B8B8)]">
                <li>
                  <RouteLink to="/member" className="hover:text-white transition-colors">
                    Dashboard
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/member/attendance" className="hover:text-white transition-colors">
                    Attendance
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/member/workouts" className="hover:text-white transition-colors">
                    My Workout
                  </RouteLink>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="font-display text-sm font-semibold tracking-wider text-[var(--gr-color-text,#FFFFFF)] uppercase mb-4">
                Explore
              </h3>
              <ul className="space-y-3 text-sm text-[var(--gr-color-muted,#B8B8B8)]">
                <li>
                  <RouteLink to="/membership" className="hover:text-white transition-colors">
                    Membership
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/member/classes" className="hover:text-white transition-colors">
                    Group Classes
                  </RouteLink>
                </li>
                <li>
                  <RouteLink
                    to="/member/support"
                    className="font-semibold text-[var(--gr-color-primary,#E32636)] hover:text-white transition-colors"
                  >
                    Support &rarr;
                  </RouteLink>
                </li>
              </ul>
            </div>
          </>
        ) : (
          <>
            {behaviour.footerShowQuickLinks && (
              <div className="lg:col-span-2">
                <h3 className="font-display text-sm font-semibold tracking-wider text-[var(--gr-color-text,#FFFFFF)] uppercase mb-4">
                  Club Sections
                </h3>
                <ul className="space-y-3 text-sm text-[var(--gr-color-muted,#B8B8B8)]">
                  <li>
                    <RouteLink to="/" className="hover:text-white transition-colors">
                      Home
                    </RouteLink>
                  </li>
                  {visibility.about !== false && (
                    <li>
                      <RouteLink to="/about" className="hover:text-white transition-colors">
                        About Us
                      </RouteLink>
                    </li>
                  )}
                  {visibility.facilities !== false && (
                    <li>
                      <RouteLink to="/#facilities" className="hover:text-white transition-colors">
                        Facilities
                      </RouteLink>
                    </li>
                  )}
                  {behaviour.footerShowPrograms && visibility.training !== false && (
                    <li>
                      <RouteLink to="/programs" className="hover:text-white transition-colors">
                        Programs
                      </RouteLink>
                    </li>
                  )}
                  {visibility.trainers !== false && (
                    <li>
                      <RouteLink to="/#trainers" className="hover:text-white transition-colors">
                        Staff
                      </RouteLink>
                    </li>
                  )}
                </ul>
              </div>
            )}

            {behaviour.footerShowQuickLinks && (
              <div className="lg:col-span-2">
                <h3 className="font-display text-sm font-semibold tracking-wider text-[var(--gr-color-text,#FFFFFF)] uppercase mb-4">
                  Explore
                </h3>
                <ul className="space-y-3 text-sm text-[var(--gr-color-muted,#B8B8B8)]">
                  {behaviour.features.showPricingOnPublicSite && (
                    <li>
                      <RouteLink to="/membership" className="hover:text-white transition-colors">
                        Membership
                      </RouteLink>
                    </li>
                  )}
                  {behaviour.features.showClassSchedulePublic && (
                    <li>
                      <RouteLink to="/schedule" className="hover:text-white transition-colors">
                        Class Schedule
                      </RouteLink>
                    </li>
                  )}
                  {behaviour.features.showGalleryPublic && (
                    <li>
                      <RouteLink to="/gallery" className="hover:text-white transition-colors">
                        Gallery
                      </RouteLink>
                    </li>
                  )}
                  {visibility.faq !== false && (
                    <li>
                      <RouteLink to="/#faq" className="hover:text-white transition-colors">
                        FAQ
                      </RouteLink>
                    </li>
                  )}
                  <li>
                    <RouteLink
                      to="/contact"
                      className="font-semibold text-[var(--gr-color-primary,#E32636)] hover:text-white transition-colors"
                    >
                      Contact &rarr;
                    </RouteLink>
                  </li>
                </ul>
              </div>
            )}
          </>
        )}

        {/* Contact Info */}
        <div className="lg:col-span-4">
          <h3 className="font-display text-sm font-semibold tracking-wider text-[var(--gr-color-text,#FFFFFF)] uppercase mb-4">
            Club Contact &amp; Hours
          </h3>
          <ul className="space-y-3 text-sm text-[var(--gr-color-muted,#B8B8B8)]">
            <li className="flex items-start gap-2.5">
              <MapPin
                className="w-4 h-4 text-[var(--gr-color-primary,#E32636)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{businessProfile.address}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Phone
                className="w-4 h-4 text-[var(--gr-color-primary,#E32636)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <a
                href={buildPhoneHref(businessProfile.contactNumber)}
                className="hover:text-white transition-colors"
              >
                {businessProfile.contactNumber}
              </a>
            </li>
            <li className="flex items-start gap-2.5">
              <Mail
                className="w-4 h-4 text-[var(--gr-color-primary,#E32636)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="break-all">{businessProfile.email}</span>
            </li>
            {(behaviour.footerShowHours || isMemberUser) && (
              <li className="flex items-start gap-2.5">
                <Clock
                  className="w-4 h-4 text-[var(--gr-color-primary,#E32636)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="text-xs text-[#D4D4D8]">{compactHours}</span>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="border-t border-[var(--gr-color-border,#303030)] py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--gr-color-muted,#B8B8B8)]">
          <p>&copy; {new Date().getFullYear()} {businessProfile.gymName}. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <RouteLink to="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </RouteLink>
            <span aria-hidden="true" className="text-[var(--gr-color-border,#303030)]">·</span>
            <RouteLink to="/terms" className="hover:text-white transition-colors">
              Terms
            </RouteLink>
            <span aria-hidden="true" className="text-[var(--gr-color-border,#303030)]">·</span>
            <RouteLink to="/refund-policy" className="hover:text-white transition-colors">
              Refund Policy
            </RouteLink>
          </div>
        </div>
      </div>
    </footer>
  );
};
