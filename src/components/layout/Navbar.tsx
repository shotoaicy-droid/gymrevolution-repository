import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarCheck,
  CreditCard,
  Dumbbell,
  Flame,
  HelpCircle,
  Home,
  Info,
  LayoutDashboard,
  LifeBuoy,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  Phone,
  Receipt,
  Shield,
  ShieldCheck,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { useRouter } from '../../context/RouterContext';
import { useWebsiteContent } from '../../context/WebsiteContentContext';
import { scrollToSectionById } from '../../lib/scroll';
import { LiveGymLogo } from '../ui/LiveGymLogo';

const HOME_SECTIONS: { label: string; id: string }[] = [
  { label: 'Home', id: 'hero' },
  { label: 'About', id: 'about' },
  { label: 'Facilities', id: 'facilities' },
  { label: 'Training', id: 'training' },
  { label: 'Staff', id: 'trainers' },
  { label: 'Membership', id: 'membership' },
  { label: 'FAQ', id: 'faq' },
  { label: 'Contact', id: 'contact' },
];

const HOME_SECTION_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  hero: Home,
  about: Info,
  facilities: Dumbbell,
  training: Flame,
  trainers: Users,
  membership: CreditCard,
  faq: HelpCircle,
  contact: Phone,
};

const PORTAL_NAV_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  '/member': LayoutDashboard,
  '/member/attendance': CalendarCheck,
  '/member/workouts': Dumbbell,
  '/membership': CreditCard,
};

const PORTAL_NAV_LINKS: { label: string; route: string }[] = [
  { label: 'Dashboard', route: '/member' },
  { label: 'Attendance', route: '/member/attendance' },
  { label: 'Workouts', route: '/member/workouts' },
  { label: 'Membership', route: '/membership' },
];

const DEFAULT_GYM_LOGO_URL = '/assets/gr-logo-symbol.png?v=2';

export const Navbar: React.FC = () => {
  const { currentPath, navigate } = useRouter();
  const { businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const {
    user,
    profile,
    role,
    staffRole,
    membership,
    authBusy,
    authError,
    clearAuthError,
    signOutUser,
    isDemoOverride,
    setDemoRole,
  } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('hero');
  const [hoveredSidebarKey, setHoveredSidebarKey] = useState<string | null>(null);

  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const isHome = currentPath === '/';
  const isMemberUser = Boolean((user || isDemoOverride) && role === 'member');
  const globalCfg = activeContent.globalSettings;
  const behaviour = globalCfg.behaviour;
  const branding = globalCfg.branding;
  const visiblePublicNavItems = behaviour.navigationItems.filter((item) => {
    if (!item.visible) return false;
    if (item.to === '/schedule' && !behaviour.features.showClassSchedulePublic) return false;
    if (item.to === '/gallery' && !behaviour.features.showGalleryPublic) return false;
    if (item.sectionKey && activeContent.sectionVisibility[item.sectionKey] === false) {
      return false;
    }
    return true;
  });

  useEffect(() => {
    setMobileOpen(false);
    setProfileMenuOpen(false);
  }, [currentPath]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
      if (isHome && !isMemberUser) {
        const scrollPosition = window.scrollY + 140;
        let currentActive = 'hero';
        for (const section of HOME_SECTIONS) {
          const el = document.getElementById(section.id);
          if (el && el.offsetTop <= scrollPosition) {
            currentActive = section.id;
          }
        }
        setActiveSection(currentActive);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [currentPath, isHome, isMemberUser]);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (
        profileMenuOpen &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [profileMenuOpen]);

  const navigateDashboard = (route = '/member') => {
    setMobileOpen(false);
    setProfileMenuOpen(false);
    navigate(route);
  };

  const scrollToSection = (sectionId: string) => {
    setMobileOpen(false);
    setProfileMenuOpen(false);
    if (isMemberUser) {
      navigate('/member');
      return;
    }
    if (currentPath !== '/') {
      navigate(sectionId === 'hero' ? '/' : `/#${sectionId}`);
      return;
    }
    scrollToSectionById(sectionId);
  };

  const handlePublicNavClick = (to: string) => {
    setMobileOpen(false);
    setProfileMenuOpen(false);
    if (to.startsWith('#')) {
      scrollToSection(to.slice(1));
      return;
    }
    if (to.startsWith('/#')) {
      scrollToSection(to.slice(2));
      return;
    }
    if (/^https?:\/\//i.test(to)) {
      window.open(to, '_blank', 'noopener,noreferrer');
      return;
    }
    navigate(to);
  };

  const isTransparent = isHome && !scrolled;

  const displayName = profile?.displayName || user?.displayName || 'Member';
  const membershipStatus =
    membership?.status === 'active'
      ? 'Active Membership'
      : membership?.status === 'pending_verification'
      ? 'Pending Verification'
      : membership?.status === 'expired'
      ? 'Membership Expired'
      : 'No Active Plan';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const handleVisitorAuthNavigate = (route: '/signin' | '/signup') => {
    clearAuthError();
    setProfileMenuOpen(false);
    navigate(route);
  };

  const handleSignOut = async () => {
    const wasMember = isMemberUser;
    await signOutUser();
    setProfileMenuOpen(false);
    navigate(wasMember ? '/signin' : '/');
  };

  const handleMemberNavigate = (
    route:
      | '/member'
      | '/member/attendance'
      | '/member/profile'
      | '/member/membership'
      | '/member/payments'
      | '/member/security'
      | '/trainer'
      | '/staff'
      | '/admin'
  ) => {
    setProfileMenuOpen(false);
    navigate(route);
  };

  const handleJoinNowClick = (e: React.MouseEvent) => {
    e.preventDefault();
    clearAuthError();
    setMobileOpen(false);
    setProfileMenuOpen(false);
    const target = behaviour.joinNowCtaTarget || '/signup';
    if (target.startsWith('#') || target.startsWith('/#')) {
      handlePublicNavClick(target);
      return;
    }
    if (!user && !isDemoOverride) {
      navigate(target);
    } else {
      navigate('/membership');
    }
  };

  const isDefaultLogo =
    !businessProfile.logoUrl || businessProfile.logoUrl.includes('gr-logo-symbol');

  const brandMark = (
    <span className="inline-flex items-center gap-3">
      {isDefaultLogo ? (
        <LiveGymLogo
          mode="always"
          alt={`${businessProfile.gymName} Logo`}
          className="h-12 w-12 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
        />
      ) : (
        <img
          src={businessProfile.logoUrl || DEFAULT_GYM_LOGO_URL}
          alt={`${businessProfile.gymName} Logo`}
          className="h-12 w-12 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
        />
      )}
      <span className="font-headline-sm text-headline-sm uppercase tracking-wider text-white hidden sm:inline-block">
        {businessProfile.gymName}
      </span>
    </span>
  );

  const showAnnouncement =
    !isMemberUser && branding.announcementBar.enabled && Boolean(branding.announcementBar.message);
  const showMaintenance =
    !isMemberUser && behaviour.maintenanceNotice.enabled && Boolean(behaviour.maintenanceNotice.message);

  return (
    <>
      <header
        className={`${
          isHome ? 'fixed inset-x-0 top-0' : 'sticky top-0'
        } z-40 transition-colors duration-200 ${
          isTransparent
            ? 'bg-gradient-to-b from-[#090909]/95 via-[#090909]/70 to-transparent border-b border-outline-variant/20'
            : 'bg-primary-container/95 backdrop-blur-md border-b border-outline-variant/30'
        }`}
      >
        {showAnnouncement && (
          <div
            className={`px-4 py-1.5 text-center text-[11px] sm:text-xs font-medium flex flex-wrap items-center justify-center gap-2 ${
              branding.announcementBar.tone === 'warning'
                ? 'bg-[#92400E] text-[#FEF3C7]'
                : branding.announcementBar.tone === 'neutral'
                ? 'bg-[#1F1F1F] text-[#E5E7EB] border-b border-[#303030]'
                : 'bg-[var(--gr-color-primary,#DC2626)] text-[var(--gr-color-primary-contrast,#FFFFFF)]'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{branding.announcementBar.message}</span>
            {branding.announcementBar.ctaLabel && (
              <button
                type="button"
                onClick={() => handlePublicNavClick(branding.announcementBar.ctaLink || '/membership')}
                className="underline font-bold uppercase tracking-wider text-[10px] hover:opacity-85 cursor-pointer"
              >
                {branding.announcementBar.ctaLabel}
              </button>
            )}
          </div>
        )}

        {showMaintenance && (
          <div className="bg-[#78350F] border-b border-[#D97706]/40 px-4 py-1.5 text-center text-[11px] sm:text-xs font-medium text-[#FEF3C7] flex items-center justify-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            <span>{behaviour.maintenanceNotice.message}</span>
          </div>
        )}

        <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between gap-4 px-gutter-mobile lg:px-margin">
          {/* Left Zone: Hamburger Sidebar Trigger + Brand Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                setMobileOpen(true);
              }}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="inline-flex xl:hidden h-10 w-10 items-center justify-center rounded-md border border-[#303030] bg-[#090909]/80 text-[#FFFFFF] hover:bg-[#171717] hover:border-[#DC2626] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <a
              href={isMemberUser ? '/member' : '/#hero'}
              onClick={(e) => {
                e.preventDefault();
                if (isMemberUser) {
                  navigateDashboard('/member');
                } else {
                  scrollToSection('hero');
                }
              }}
              className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#DC2626]"
            >
              {brandMark}
            </a>
          </div>

          {/* Center Zone: Desktop Navigation Links */}
          <nav aria-label="Primary Navigation" className="hidden xl:flex items-center gap-6">
            {isMemberUser
              ? PORTAL_NAV_LINKS.map((item) => {
                  const isActive = currentPath === item.route;
                  return (
                    <a
                      key={item.route}
                      href={item.route}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateDashboard(item.route);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`font-label-md text-label-md uppercase transition-colors py-1 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#DC2626] ${
                        isActive
                          ? 'text-on-surface font-semibold border-b border-[var(--gr-color-primary,#DC2626)]'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                })
              : visiblePublicNavItems.map((item) => {
                  const isActive =
                    item.to === '/' ? isHome && activeSection === 'hero' : currentPath === item.to;
                  return (
                    <a
                      key={item.id}
                      href={item.to}
                      onClick={(e) => {
                        e.preventDefault();
                        handlePublicNavClick(item.to);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`font-label-md text-label-md uppercase transition-colors py-1 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#DC2626] ${
                        isActive
                          ? 'text-on-surface font-semibold border-b border-[var(--gr-color-primary,#DC2626)]'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                })}
          </nav>

          {/* Right Zone: Join Now CTA + Profile Dropdown Menu */}
          <div className="flex items-center gap-3 shrink-0">
            {behaviour.showJoinNowCta && behaviour.features.onlineMembershipSignup && (
              <motion.a
                href={
                  user || isDemoOverride
                    ? '/membership'
                    : behaviour.joinNowCtaTarget || '/signup?redirect=/membership'
                }
                onClick={handleJoinNowClick}
                whileTap={{ scale: 0.96 }}
                className="hidden md:inline-flex items-center justify-center rounded bg-[var(--gr-color-primary,#DC2626)] hover:bg-[var(--gr-color-primary-hover,#EF4444)] active:bg-[#B91C1C] px-6 py-3 font-label-md text-label-md tracking-widest text-[var(--gr-color-primary-contrast,#FFFFFF)] uppercase transition-colors duration-150 whitespace-nowrap shrink-0 shadow-[0_8px_22px_-10px_rgba(220,38,38,0.75)] focus-visible:outline-2 focus-visible:outline-[#FFFFFF]"
              >
                {behaviour.joinNowCtaLabel || 'Join Now'}
              </motion.a>
            )}

            <div className="relative" ref={profileMenuRef}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  clearAuthError();
                  setProfileMenuOpen((prev) => !prev);
                }}
                aria-label={user ? 'Open member account menu' : 'Open visitor account menu'}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full border bg-[#171717]/95 text-[#FFFFFF] transition-[border-color,box-shadow] duration-200 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E32636] ${
                  profileMenuOpen
                    ? 'border-[#E32636] ring-2 ring-[#E32636]/35'
                    : 'border-[#303030] hover:border-[#E32636]'
                }`}
              >
                {user ? (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#E32636] text-xs font-bold text-[#FFFFFF]">
                    {initials || 'GR'}
                  </span>
                ) : (
                  <User
                    className={`w-4 h-4 transition-colors duration-200 ${
                      profileMenuOpen ? 'text-[#E32636]' : 'text-[#FFFFFF]'
                    }`}
                  />
                )}
              </motion.button>

              <AnimatePresence>
                {profileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -12, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.94 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    role="menu"
                    aria-label={user ? 'Member account menu' : 'Visitor account menu'}
                    className="absolute right-0 mt-2.5 w-72 max-w-[calc(100vw-2rem)] origin-top-right rounded-xl border border-white/[0.12] bg-[#141414] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.92)] overflow-hidden z-50"
                  >
                    {user ? (
                      <>
                        {/* Logged-in Member Identity Header */}
                        <div className="border-b border-[#303030] bg-[#0A0A0A] px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#E32636] text-xs font-bold text-[#FFFFFF] shrink-0">
                              {initials || 'GR'}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#FFFFFF] truncate">
                                {displayName}
                              </p>
                              <div className="mt-1 inline-flex items-center gap-1.5 rounded bg-[#171717] border border-[#303030] px-2 py-0.5 text-[11px] font-medium text-[#B8B8B8]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#E32636]" />
                                <span>{membershipStatus}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Quick Demo Role Switcher */}
                        {behaviour.showDemoPortalSwitcher && (
                          <div className="border-b border-[#303030] bg-[#111111] px-3 py-2.5">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E8E8E] mb-1.5">
                              Preview Portal Role
                            </p>
                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  { label: 'Owner', userRole: 'admin', staffSub: 'owner' },
                                  { label: 'Manager', userRole: 'staff', staffSub: 'manager' },
                                  { label: 'Reception', userRole: 'staff', staffSub: 'receptionist' },
                                  { label: 'Trainer', userRole: 'staff', staffSub: 'trainer' },
                                  { label: 'Member', userRole: 'member', staffSub: undefined },
                                ] as const
                              ).map((item) => {
                                const active =
                                  item.userRole === 'member'
                                    ? role === 'member'
                                    : role !== 'member' && staffRole === item.staffSub;
                                return (
                                  <button
                                    key={item.label}
                                    type="button"
                                    onClick={() => {
                                      setDemoRole(item.userRole, item.staffSub);
                                      setProfileMenuOpen(false);
                                      navigate(item.userRole === 'member' ? '/member' : '/staff');
                                    }}
                                    className={`rounded px-1.5 py-1 text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-[#E32636] text-white'
                                        : 'bg-[#1C1C1C] text-[#A1A1A1] hover:text-white hover:bg-[#262626]'
                                    }`}
                                  >
                                    {item.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Logged-in Account Navigation Options */}
                        <div className="p-1.5 space-y-0.5">
                          {(role === 'staff' || role === 'admin') && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => handleMemberNavigate('/staff')}
                              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#EF3340] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                            >
                              <ShieldCheck className="w-4 h-4 text-[#E32636] shrink-0" />
                              <span>Staff Management Portal</span>
                            </button>
                          )}

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleMemberNavigate('/member')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                          >
                            <LayoutDashboard className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>My Dashboard</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleMemberNavigate('/member/attendance')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                          >
                            <CalendarCheck className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>Attendance &amp; Calendar</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleMemberNavigate('/member/profile')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                          >
                            <User className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>My Profile</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleMemberNavigate('/member/membership')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                          >
                            <BadgeCheck className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>My Membership</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleMemberNavigate('/member/payments')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                          >
                            <Receipt className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>Payment History</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleMemberNavigate('/member/security')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                          >
                            <Shield className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>Security &amp; Sessions</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() =>
                              isMemberUser
                                ? navigateDashboard('/member/support')
                                : scrollToSection('contact')
                            }
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#B8B8B8] hover:bg-[#1F1F1F] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                          >
                            <LifeBuoy className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>Help and Support</span>
                          </button>
                        </div>

                        {authError && (
                          <p role="alert" className="px-4 pb-2 text-xs text-[#E32636]">
                            {authError}
                          </p>
                        )}

                        <div className="border-t border-[#303030] p-1.5">
                          <button
                            type="button"
                            role="menuitem"
                            disabled={authBusy}
                            onClick={() => void handleSignOut()}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#E32636] hover:bg-[#1F1F1F] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <LogOut className="w-4 h-4 shrink-0" />
                            <span>{authBusy ? 'Signing Out...' : 'Sign Out'}</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Visitor Header */}
                        <div className="border-b border-[#303030] bg-[#0A0A0A] px-4 py-3.5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-[#FFFFFF]">
                            Welcome to {businessProfile.gymName}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#B8B8B8]">
                            Sign in or create your account to access member services.
                          </p>
                        </div>

                        {/* Visitor Actions */}
                        <div className="p-1.5 space-y-0.5">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleVisitorAuthNavigate('/signin')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                          >
                            <LogIn className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>Sign In</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleVisitorAuthNavigate('/signup')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                          >
                            <UserPlus className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>Create Account</span>
                          </button>

                          <div className="my-1 border-t border-[#303030]" />

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              navigate('/membership');
                            }}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#B8B8B8] hover:bg-[#1F1F1F] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                          >
                            <CreditCard className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>Explore Membership Plans</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => scrollToSection('contact')}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-[#B8B8B8] hover:bg-[#1F1F1F] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                          >
                            <LifeBuoy className="w-4 h-4 text-[#E32636] shrink-0" />
                            <span>Help and Support</span>
                          </button>
                        </div>

                        {/* Instant Test Portals for Demo */}
                        {behaviour.showDemoPortalSwitcher && (
                          <div className="border-t border-[#303030] bg-[#111111] px-3 py-2.5">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E8E8E] mb-1.5">
                              Preview Staff Portals
                            </p>
                            <div className="grid grid-cols-2 gap-1">
                              {(
                                [
                                  { label: 'Owner', userRole: 'admin', staffSub: 'owner' },
                                  { label: 'Manager', userRole: 'staff', staffSub: 'manager' },
                                  { label: 'Reception', userRole: 'staff', staffSub: 'receptionist' },
                                  { label: 'Trainer', userRole: 'staff', staffSub: 'trainer' },
                                ] as const
                              ).map((item) => (
                                <button
                                  key={item.label}
                                  type="button"
                                  onClick={() => {
                                    setDemoRole(item.userRole, item.staffSub);
                                    setProfileMenuOpen(false);
                                    navigate('/staff');
                                  }}
                                  className="rounded bg-[#1C1C1C] hover:bg-[#E32636] px-2 py-1 text-[10px] font-bold uppercase text-[#FFFFFF] transition-colors cursor-pointer text-center"
                                >
                                  {item.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {authError && (
                          <p role="alert" className="px-4 pb-3 text-xs font-medium text-[#E32636]">
                            {authError}
                          </p>
                        )}
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      {/* Responsive Left-Side Navigation Sidebar Drawer (8 Prescribed Sections) */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 xl:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-[#090909]/80 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Mobile Navigation"
              className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-[#1B1919] py-6 pl-5 pr-0 flex flex-col justify-between shadow-[16px_0_48px_-12px_rgba(0,0,0,0.85)] overflow-y-auto overflow-x-hidden"
            >
              <div>
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-4 pr-5">
                  <span className="inline-flex items-center gap-2.5">
                    {isDefaultLogo ? (
                      <LiveGymLogo
                        mode="always"
                        alt={`${businessProfile.gymName} Logo`}
                        className="h-12 w-12 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                      />
                    ) : (
                      <img
                        src={businessProfile.logoUrl || DEFAULT_GYM_LOGO_URL}
                        alt={`${businessProfile.gymName} Logo`}
                        className="h-11 w-11 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                      />
                    )}
                    <span className="font-display text-lg font-bold tracking-wider text-[#FFFFFF] uppercase">
                      {businessProfile.gymName}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setHoveredSidebarKey(null);
                      setMobileOpen(false);
                    }}
                    aria-label="Close navigation menu"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/[0.12] bg-[#111010] text-[#B8B8B8] hover:border-[#DC2626] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Inverted-curve cutout navigation list */}
                <nav
                  aria-label="Sidebar navigation links"
                  onMouseLeave={() => setHoveredSidebarKey(null)}
                  className="mt-4 py-5 flex flex-col gap-1"
                >
                  {(isMemberUser
                    ? PORTAL_NAV_LINKS.map((item) => ({
                        key: item.route,
                        label: item.label,
                        href: item.route,
                        isActive: currentPath === item.route,
                        Icon: PORTAL_NAV_ICONS[item.route] || Home,
                        onSelect: () => {
                          setHoveredSidebarKey(null);
                          navigateDashboard(item.route);
                        },
                      }))
                    : visiblePublicNavItems.map((item) => ({
                        key: item.sectionKey || item.id,
                        label: item.label,
                        href: item.to,
                        isActive:
                          item.to === '/'
                            ? isHome && activeSection === 'hero'
                            : currentPath === item.to,
                        Icon: HOME_SECTION_ICONS[item.sectionKey || item.id] || Home,
                        onSelect: () => {
                          setHoveredSidebarKey(null);
                          handlePublicNavClick(item.to);
                        },
                      }))
                  ).map(({ key, label, href, isActive, Icon, onSelect }) => {
                    const activeKey = isMemberUser
                      ? PORTAL_NAV_LINKS.find((p) => currentPath === p.route)?.route || null
                      : isHome
                      ? activeSection
                      : currentPath === '/membership'
                      ? 'membership'
                      : null;
                    const showCutout = (hoveredSidebarKey ?? activeKey) === key;

                    return (
                      <a
                        key={key}
                        href={href}
                        onMouseEnter={() => setHoveredSidebarKey(key)}
                        onFocus={() => setHoveredSidebarKey(key)}
                        onBlur={() => setHoveredSidebarKey(null)}
                        onClick={(e) => {
                          e.preventDefault();
                          onSelect();
                        }}
                        aria-current={isActive ? 'page' : undefined}
                        className={`relative flex items-center gap-3.5 pl-5 pr-6 py-3.5 text-sm font-semibold uppercase tracking-wider transition-colors duration-200 ${
                          showCutout
                            ? 'text-[#FFFFFF]'
                            : 'text-[#A3A3A3] hover:text-[#FFFFFF]'
                        }`}
                      >
                        {/* Animated inverted-curve cutout pill */}
                        {showCutout && (
                          <motion.div
                            layoutId="sidebar-cutout-indicator"
                            transition={{
                              type: 'spring',
                              stiffness: 380,
                              damping: 32,
                              mass: 0.75,
                            }}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 right-0 rounded-l-full bg-[#090909]"
                          >
                            {/* Top-right concave curve scoop */}
                            <span
                              className="pointer-events-none absolute -top-5 right-0 h-5 w-5"
                              style={{
                                background:
                                  'radial-gradient(circle at 0 0, transparent 20px, #090909 20.5px)',
                              }}
                            />
                            {/* Bottom-right concave curve scoop */}
                            <span
                              className="pointer-events-none absolute -bottom-5 right-0 h-5 w-5"
                              style={{
                                background:
                                  'radial-gradient(circle at 0 100%, transparent 20px, #090909 20.5px)',
                              }}
                            />
                            {/* Subtle crimson active bar accent */}
                            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-full bg-[#DC2626]" />
                          </motion.div>
                        )}

                        <Icon
                          className={`relative z-10 w-[18px] h-[18px] shrink-0 transition-colors duration-200 ${
                            showCutout ? 'text-[#DC2626]' : 'text-[#7A7A7A]'
                          }`}
                        />
                        <span className="relative z-10">{label}</span>
                      </a>
                    );
                  })}
                </nav>
              </div>

              <div className="border-t border-white/[0.08] pt-5 pr-5 space-y-3 mt-4">
                {behaviour.showJoinNowCta && behaviour.features.onlineMembershipSignup && (
                  <a
                    href={
                      user || isDemoOverride
                        ? '/membership'
                        : behaviour.joinNowCtaTarget || '/signup?redirect=/membership'
                    }
                    onClick={handleJoinNowClick}
                    className="flex w-full items-center justify-center rounded-md bg-[var(--gr-color-primary,#DC2626)] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--gr-color-primary-contrast,#FFFFFF)] hover:bg-[var(--gr-color-primary-hover,#EF4444)] transition-colors"
                  >
                    {behaviour.joinNowCtaLabel || 'Join Now'}
                  </a>
                )}
                <p className="text-xs text-[#A3A3A3]">{businessProfile.tagline}</p>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
