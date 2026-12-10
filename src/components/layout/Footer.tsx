import React from 'react';
import { Clock, Facebook, Instagram, Mail, MapPin, Phone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { RouteLink } from '../../context/RouterContext';
import { SITE_CONFIG } from '../../data/siteConfig';
import { buildPhoneHref, formatOperatingHoursCompact } from '../../lib/businessSettingsUtils';

export const Footer: React.FC = () => {
  const { user, role } = useAuth();
  const { businessProfile, policies } = useGymPolicies();
  const isMemberUser = Boolean(user && role === 'member');
  const compactHours = formatOperatingHoursCompact(policies);

  return (
    <footer className="border-t border-[#303030] bg-[#090909]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
        {/* Brand & Brief Statement */}
        <div className="lg:col-span-4">
          <RouteLink
            to={isMemberUser ? '/member' : '/'}
            className="inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-wider text-[#FFFFFF] uppercase"
          >
            {businessProfile.logoUrl && (
              <img
                src={businessProfile.logoUrl}
                alt={`${businessProfile.gymName} Logo`}
                className="h-7 w-auto object-contain"
              />
            )}
            <span>{businessProfile.gymName}</span>
          </RouteLink>
          <p className="mt-4 text-sm text-[#B8B8B8] leading-relaxed max-w-sm">
            {businessProfile.description || SITE_CONFIG.footerTagline}
          </p>
          <div className="mt-6 flex items-center gap-3">
            {businessProfile.instagramUrl && (
              <a
                href={businessProfile.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Follow ${businessProfile.gymName} on Instagram`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#303030] bg-[#171717] text-[#FFFFFF] hover:border-[#E32636] hover:text-[#E32636] transition-colors"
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
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#303030] bg-[#171717] text-[#FFFFFF] hover:border-[#E32636] hover:text-[#E32636] transition-colors"
              >
                <Facebook className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {isMemberUser ? (
          <>
            {/* Navigation Links (Column 1 - Member) */}
            <div className="lg:col-span-2">
              <h3 className="font-display text-sm font-semibold tracking-wider text-[#FFFFFF] uppercase mb-4">
                Member Portal
              </h3>
              <ul className="space-y-3 text-sm text-[#B8B8B8]">
                <li>
                  <RouteLink to="/member" className="hover:text-[#FFFFFF] transition-colors">
                    Dashboard
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/member/attendance" className="hover:text-[#FFFFFF] transition-colors">
                    Attendance
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/member/workouts" className="hover:text-[#FFFFFF] transition-colors">
                    My Workout
                  </RouteLink>
                </li>
              </ul>
            </div>

            {/* Navigation Links (Column 2 - Member) */}
            <div className="lg:col-span-2">
              <h3 className="font-display text-sm font-semibold tracking-wider text-[#FFFFFF] uppercase mb-4">
                Explore
              </h3>
              <ul className="space-y-3 text-sm text-[#B8B8B8]">
                <li>
                  <RouteLink to="/gym" className="hover:text-[#FFFFFF] transition-colors">
                    Gym Hub
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/membership" className="hover:text-[#FFFFFF] transition-colors">
                    Membership
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/member/classes" className="hover:text-[#FFFFFF] transition-colors">
                    Group Classes
                  </RouteLink>
                </li>
                <li>
                  <RouteLink
                    to="/member/support"
                    className="font-semibold text-[#E32636] hover:text-[#FFFFFF] transition-colors"
                  >
                    Support &rarr;
                  </RouteLink>
                </li>
              </ul>
            </div>
          </>
        ) : (
          <>
            {/* Navigation Links (Column 1 - Website) */}
            <div className="lg:col-span-2">
              <h3 className="font-display text-sm font-semibold tracking-wider text-[#FFFFFF] uppercase mb-4">
                Club Sections
              </h3>
              <ul className="space-y-3 text-sm text-[#B8B8B8]">
                <li>
                  <RouteLink to="/" className="hover:text-[#FFFFFF] transition-colors">
                    Home
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/#about" className="hover:text-[#FFFFFF] transition-colors">
                    About Us
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/#facilities" className="hover:text-[#FFFFFF] transition-colors">
                    Facilities
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/#training" className="hover:text-[#FFFFFF] transition-colors">
                    Training
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/#trainers" className="hover:text-[#FFFFFF] transition-colors">
                    Staff
                  </RouteLink>
                </li>
              </ul>
            </div>

            {/* Navigation Links (Column 2 - Website) */}
            <div className="lg:col-span-2">
              <h3 className="font-display text-sm font-semibold tracking-wider text-[#FFFFFF] uppercase mb-4">
                Explore
              </h3>
              <ul className="space-y-3 text-sm text-[#B8B8B8]">
                <li>
                  <RouteLink to="/gym" className="hover:text-[#FFFFFF] transition-colors">
                    Gym Hub
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/membership" className="hover:text-[#FFFFFF] transition-colors">
                    Membership
                  </RouteLink>
                </li>
                <li>
                  <RouteLink to="/#faq" className="hover:text-[#FFFFFF] transition-colors">
                    FAQ
                  </RouteLink>
                </li>
                <li>
                  <RouteLink
                    to="/#contact"
                    className="font-semibold text-[#E32636] hover:text-[#FFFFFF] transition-colors"
                  >
                    Contact &rarr;
                  </RouteLink>
                </li>
              </ul>
            </div>
          </>
        )}

        {/* Contact Info */}
        <div className="lg:col-span-4">
          <h3 className="font-display text-sm font-semibold tracking-wider text-[#FFFFFF] uppercase mb-4">
            Club Contact &amp; Hours
          </h3>
          <ul className="space-y-3 text-sm text-[#B8B8B8]">
            <li className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{businessProfile.address}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
              <a
                href={buildPhoneHref(businessProfile.contactNumber)}
                className="hover:text-white transition-colors"
              >
                {businessProfile.contactNumber}
              </a>
            </li>
            <li className="flex items-start gap-2.5">
              <Mail className="w-4 h-4 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-all">{businessProfile.email}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
              <span className="text-xs text-[#D4D4D8]">{compactHours}</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#303030] py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#B8B8B8]">
          <p>&copy; {new Date().getFullYear()} {businessProfile.gymName}. All rights reserved.</p>
          <p>{businessProfile.tagline || SITE_CONFIG.proposalSubtitle}</p>
        </div>
      </div>
    </footer>
  );
};
