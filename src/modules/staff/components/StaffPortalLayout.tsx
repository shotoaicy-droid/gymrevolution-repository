/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { GR_EASE, GR_TIMING } from '../../../components/ui/MotionPrimitives';
import {
  Award,
  BarChart3,
  Bell,
  Calendar,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CreditCard,
  Dumbbell,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  RotateCcw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { resolveWebsiteAssetUrl } from '../../../lib/websiteAssets';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useRouter } from '../../../context/RouterContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import {
  clearReadNotificationIds,
  dismissNotificationId,
  getNotificationReadState,
  markAllNotificationIdsRead,
  markNotificationIdRead,
  NOTIFICATIONS_STATE_CHANGE_EVENT,
  NotificationReadState,
} from '../../../lib/notifications';
import {
  canAccessStaffSection,
  getConsolidatedStaffNav,
  getStaffRoleLabel,
} from '../../../lib/permissions';
import { StaffPermissionSet, StaffPortalRole, StaffPortalSection } from '../../../types/platform';
import { StaffNotificationItem } from '../types/staffPortal';

export interface NavSectionDef {
  id: StaffPortalSection;
  label: string;
  shortTitle: string;
  route: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SECTION_ICON_MAP: Record<StaffPortalSection, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  'staff-attendance': UserCheck,
  members: Users,
  'front-desk': ClipboardCheck,
  finance: Wallet,
  training: Dumbbell,
  team: UserCog,
  announcements: Megaphone,
  tasks: ClipboardList,
  'support-requests': LifeBuoy,
  inventory: Package,
  reports: BarChart3,
  settings: Settings,
  website: Globe,
  // Legacy icon mappings preserved for notification/type completeness
  verification: ShieldCheck,
  attendance: ClipboardCheck,
  memberships: Award,
  payments: CreditCard,
  classes: Calendar,
  trainers: Dumbbell,
  enquiries: MessageSquare,
  staff: UserCog,
};

export const STAFF_NAV_SECTIONS: NavSectionDef[] = [
  { id: 'dashboard', label: 'Overview', shortTitle: 'Overview', route: '/staff', icon: LayoutDashboard },
  {
    id: 'staff-attendance',
    label: 'Staff Attendance',
    shortTitle: 'Staff Check-In & Attendance',
    route: '/staff/staff-attendance',
    icon: UserCheck,
  },
  { id: 'members', label: 'Members', shortTitle: 'Members & Plans', route: '/staff/members', icon: Users },
  { id: 'front-desk', label: 'Front Desk', shortTitle: 'Front Desk Operations', route: '/staff/front-desk', icon: ClipboardCheck },
  { id: 'finance', label: 'Finance', shortTitle: 'Payments & Expenses', route: '/staff/finance', icon: Wallet },
  { id: 'training', label: 'Training', shortTitle: 'Classes & Coaches', route: '/staff/training', icon: Dumbbell },
  { id: 'team', label: 'Team', shortTitle: 'Staff & Schedules', route: '/staff/team', icon: UserCog },
  { id: 'announcements', label: 'Announcements', shortTitle: 'Announcements', route: '/staff/announcements', icon: Megaphone },
  { id: 'tasks', label: 'Tasks and Instructions', shortTitle: 'Tasks & Instructions', route: '/staff/tasks', icon: ClipboardList },
  { id: 'support-requests', label: 'Support and Requests', shortTitle: 'Support & Requests', route: '/staff/support-requests', icon: LifeBuoy },
  { id: 'inventory', label: 'Inventory', shortTitle: 'Equipment & Stock', route: '/staff/inventory', icon: Package },
  { id: 'reports', label: 'Reports', shortTitle: 'Analytics & Reports', route: '/staff/reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', shortTitle: 'Club Settings & Plans', route: '/staff/settings', icon: Settings },
  { id: 'website', label: 'Website', shortTitle: 'Website & Content', route: '/staff/website', icon: Globe },
];

type NavGroupDef = {
  id: string;
  label: string;
  sectionIds: StaffPortalSection[];
};

const NAV_GROUPS: NavGroupDef[] = [
  { id: 'overview', label: 'Core', sectionIds: ['dashboard', 'staff-attendance'] },
  {
    id: 'operations',
    label: 'Operations',
    sectionIds: ['members', 'front-desk', 'finance', 'training'],
  },
  {
    id: 'organization',
    label: 'Organization',
    sectionIds: ['team', 'announcements', 'tasks', 'support-requests', 'inventory'],
  },
  {
    id: 'admin',
    label: 'Administration',
    sectionIds: ['reports', 'settings', 'website'],
  },
];

interface StaffPortalLayoutProps {
  activeSection: StaffPortalSection;
  onSelectSection: (section: StaffPortalSection) => void;
  staffRole: StaffPortalRole;
  staffPermissions: StaffPermissionSet;
  hasAssignedClasses?: boolean;
  staffName: string;
  staffEmail: string;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  notifications: StaffNotificationItem[];
  onMarkOperationalNotificationsRead?: (notificationIds: string[]) => void;
  isDemoPreview: boolean;
  onSwitchPreviewRole: (targetRole: StaffPortalRole) => void;
  onSignOut: () => void;
  authBusy: boolean;
  personalShiftAction?: {
    isOnDuty: boolean;
    busy: boolean;
    onToggle: () => void;
  };
  staffAttendanceNavBadge?: {
    isOnDuty: boolean;
    attentionCount: number;
  };
  children: React.ReactNode;
}

export const StaffPortalLayout: React.FC<StaffPortalLayoutProps> = ({
  activeSection,
  onSelectSection,
  staffRole,
  staffPermissions,
  hasAssignedClasses = false,
  staffName,
  staffEmail,
  globalSearch,
  onGlobalSearchChange,
  notifications,
  onMarkOperationalNotificationsRead,
  isDemoPreview,
  onSwitchPreviewRole,
  onSignOut,
  authBusy,
  personalShiftAction,
  staffAttendanceNavBadge,
  children,
}) => {
  const { navigate } = useRouter();
  const { businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const staffPortalConfig = activeContent.globalSettings.portals.staffPortal;
  const showDemoPortalSwitcher = activeContent.globalSettings.behaviour.showDemoPortalSwitcher;
  const { user, setDemoRole, clearDemoRole } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifCategoryFilter, setNotifCategoryFilter] = useState<'all' | 'unread' | 'announcement' | 'task' | 'support'>('all');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const notifScopeKey = `staff_${user?.uid || staffRole}`;
  const [notifState, setNotifState] = useState<NotificationReadState>(() =>
    getNotificationReadState(notifScopeKey)
  );

  useEffect(() => {
    setNotifState(getNotificationReadState(notifScopeKey));
  }, [notifScopeKey]);

  useEffect(() => {
    const handleReadSync = (e: Event) => {
      const custom = e as CustomEvent<{ scopeKey: string; state: NotificationReadState }>;
      if (custom.detail?.scopeKey === notifScopeKey) {
        setNotifState(custom.detail.state);
      }
    };
    window.addEventListener(NOTIFICATIONS_STATE_CHANGE_EVENT, handleReadSync);
    return () => window.removeEventListener(NOTIFICATIONS_STATE_CHANGE_EVENT, handleReadSync);
  }, [notifScopeKey]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        notificationsOpen &&
        notificationsRef.current &&
        !notificationsRef.current.contains(e.target as Node)
      ) {
        setNotificationsOpen(false);
      }
      if (
        profileMenuOpen &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [notificationsOpen, profileMenuOpen]);

  const { visibleNotifications, unreadCount, readVisibleIds, filteredNotifications } = useMemo(() => {
    const visible = notifications.filter((n) => !notifState.dismissedIds.includes(n.id));
    const isRead = (n: StaffNotificationItem) =>
      Boolean(n.read) || notifState.readIds.includes(n.id);
    const unread = visible.filter((n) => !isRead(n)).length;
    const readIds = visible.filter((n) => isRead(n)).map((n) => n.id);
    const filtered = visible.filter((n) => {
      if (notifCategoryFilter === 'unread') return !isRead(n);
      if (notifCategoryFilter === 'all') return true;
      return n.category === notifCategoryFilter;
    });
    return {
      visibleNotifications: visible,
      unreadCount: unread,
      readVisibleIds: readIds,
      filteredNotifications: filtered,
    };
  }, [notifications, notifState, notifCategoryFilter]);

  const visibleSections: NavSectionDef[] = useMemo(
    () =>
      getConsolidatedStaffNav(staffRole, staffPermissions, hasAssignedClasses).map((item) => ({
        ...item,
        icon: SECTION_ICON_MAP[item.id] || LayoutDashboard,
      })),
    [staffRole, staffPermissions, hasAssignedClasses]
  );

  const groupedSections = useMemo(() => {
    const usedIds = new Set<StaffPortalSection>();
    const groups = NAV_GROUPS.map((group) => {
      const items = visibleSections.filter((sec) => group.sectionIds.includes(sec.id));
      items.forEach((i) => usedIds.add(i.id));
      return { ...group, items };
    }).filter((g) => g.items.length > 0);

    const remaining = visibleSections.filter((sec) => !usedIds.has(sec.id));
    if (remaining.length > 0) {
      groups.push({ id: 'other', label: 'Tools', sectionIds: [], items: remaining });
    }
    return groups;
  }, [visibleSections]);

  const currentSectionMeta =
    visibleSections.find((s) => s.id === activeSection) ||
    STAFF_NAV_SECTIONS.find((s) => s.id === activeSection) ||
    visibleSections[0] ||
    STAFF_NAV_SECTIONS[0];

  const todayFormatted = useMemo(() => {
    return new Date().toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }, []);

  const firstStaffName = useMemo(() => {
    const clean = (staffName || '').trim();
    if (!clean) return 'Team Member';
    return clean.split(/\s+/)[0];
  }, [staffName]);

  const roleSubtitle = useMemo(() => {
    if (staffRole === 'owner') {
      return 'Executive revenue, memberships, attendance, and floor control for Gym Revolution.';
    }
    if (staffRole === 'manager') {
      return 'Daily club operations, staff coordination, occupancy, and member retention.';
    }
    if (staffRole === 'receptionist') {
      return 'Fast front-desk check-ins, QR entry verification, payments, and enquiries.';
    }
    return 'Assigned athletes, workout programming, exercise studio, and coaching schedule.';
  }, [staffRole]);

  const handleSelectNav = (section: NavSectionDef) => {
    onSelectSection(section.id);
    navigate(section.route as Parameters<typeof navigate>[0]);
    setMobileDrawerOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      activeSection !== 'members' &&
      canAccessStaffSection('members', staffPermissions, staffRole, hasAssignedClasses)
    ) {
      onSelectSection('members');
      navigate('/staff/members');
    }
  };

  return (
    <div className="gr-portal min-h-screen overflow-x-clip bg-[#0A0A0A] text-[#FFFFFF] flex">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`gr-portal-sidebar hidden lg:flex flex-col shrink-0 border-r border-[#303030] bg-[#101010] transition-all duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 border-b border-[#303030] px-4 flex items-center justify-between gap-2 shrink-0">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => handleSelectNav(STAFF_NAV_SECTIONS[0])}
              className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
            >
              <img
                src={businessProfile.logoUrl}
                alt={`${businessProfile.gymName} Logo`}
                className="h-10 w-10 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              />
              <div className="leading-tight min-w-0">
                <span className="block font-display text-sm font-bold uppercase tracking-wider text-white truncate">
                  {businessProfile.gymName}
                </span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3] truncate">
                  {staffPortalConfig.portalBadge || 'Operations Portal'}
                </span>
              </div>
            </button>
          )}
          {sidebarCollapsed && (
            <img
              src={businessProfile.logoUrl}
              alt={`${businessProfile.gymName} Logo`}
              className="h-9 w-9 object-contain mx-auto shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
            />
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white hover:bg-[#222222] hover:border-[#DC2626] cursor-pointer shrink-0 transition-colors"
          >
            {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Grouped Navigation Links */}
        <nav
          aria-label="Staff navigation"
          className={`flex-1 overflow-y-auto px-2.5 ${
            staffPortalConfig.compactNavigation ? 'py-2.5 space-y-2.5' : 'py-4 space-y-5'
          }`}
        >
          {groupedSections.map((group, groupIdx) => (
            <div key={group.id} className={staffPortalConfig.compactNavigation ? 'space-y-0.5' : 'space-y-1'}>
              {!sidebarCollapsed ? (
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#737373]">
                  {group.label}
                </p>
              ) : groupIdx > 0 ? (
                <div className="mx-3 mb-2 border-t border-[#303030]/70" />
              ) : null}

              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                const isAttendanceItem = item.id === 'staff-attendance';
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    aria-label={sidebarCollapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleSelectNav(item)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 ${
                      staffPortalConfig.compactNavigation ? 'py-1.5' : 'py-2'
                    } text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--gr-portal-accent,#DC2626)] text-white'
                        : 'text-[#A3A3A3] hover:bg-[#181818] hover:text-white'
                    } ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-[#A3A3A3]'}`} />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCollapsed && isAttendanceItem && staffAttendanceNavBadge && (
                      <span className="flex items-center gap-1 shrink-0">
                        {staffAttendanceNavBadge.attentionCount > 0 && (
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                              active
                                ? 'border-white/40 bg-white/15 text-white'
                                : 'border-[#DC2626]/40 bg-[#DC2626]/15 text-[#FCA5A5]'
                            }`}
                          >
                            {staffAttendanceNavBadge.attentionCount}
                          </span>
                        )}
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                            staffAttendanceNavBadge.isOnDuty
                              ? active
                                ? 'border-white/40 bg-white/20 text-white'
                                : 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                              : active
                              ? 'border-white/30 bg-white/10 text-white'
                              : 'border-[#303030] bg-[#181818] text-[#A3A3A3]'
                          }`}
                        >
                          {staffAttendanceNavBadge.isOnDuty ? 'IN' : 'OUT'}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-[#303030] p-3 space-y-2 bg-[#0A0A0A]/60 shrink-0">
          {!sidebarCollapsed && (
            <div className="rounded-lg border border-[#303030] bg-[#181818] px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">
                Signed-In Role
              </p>
              <p className="text-xs font-bold text-white mt-0.5 flex items-center gap-1.5 min-w-0">
                <Shield className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
                <span className="truncate">{getStaffRoleLabel(staffRole)}</span>
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              navigate('/');
            }}
            title={sidebarCollapsed ? 'Public Website' : undefined}
            className={`w-full flex items-center gap-2.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-2 text-xs font-medium text-[#A3A3A3] hover:text-white hover:bg-[#222222] hover:border-[#DC2626]/60 transition-colors cursor-pointer ${
              sidebarCollapsed ? 'justify-center px-2' : ''
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
            {!sidebarCollapsed && <span className="truncate">Public Website</span>}
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Drawer Navigation */}
      <AnimatePresence>
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: GR_TIMING.fast, ease: GR_EASE }}
            className="fixed inset-0 bg-black/80 backdrop-blur-[2px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: GR_TIMING.base, ease: GR_EASE }}
            className="gr-portal-sidebar relative z-10 w-72 max-w-[85vw] bg-[#101010] border-r border-[#303030] flex flex-col h-full shadow-2xl"
          >
            <div className="h-16 border-b border-[#303030] px-4 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={businessProfile.logoUrl}
                  alt={`${businessProfile.gymName} Logo`}
                  className="h-10 w-10 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                />
                <div className="min-w-0">
                  <span className="block font-display text-sm font-bold uppercase tracking-wider text-white truncate">
                    {businessProfile.gymName}
                  </span>
                  <span className="block text-[10px] uppercase tracking-[0.16em] text-[#A3A3A3] truncate">
                    {getStaffRoleLabel(staffRole)} Portal
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#A3A3A3] hover:text-white hover:bg-[#222222] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav aria-label="Mobile staff navigation" className="flex-1 overflow-y-auto p-3 space-y-5">
              {groupedSections.map((group) => (
                <div key={group.id} className="space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#737373]">
                    {group.label}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeSection === item.id;
                    const isAttendanceItem = item.id === 'staff-attendance';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectNav(item)}
                        className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#DC2626] text-white'
                            : 'text-[#A3A3A3] hover:bg-[#181818] hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {isAttendanceItem && staffAttendanceNavBadge && (
                          <span className="flex items-center gap-1 shrink-0">
                            {staffAttendanceNavBadge.attentionCount > 0 && (
                              <span className="rounded border border-[#DC2626]/40 bg-[#DC2626]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FCA5A5] tabular-nums">
                                {staffAttendanceNavBadge.attentionCount}
                              </span>
                            )}
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                staffAttendanceNavBadge.isOnDuty
                                  ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                                  : 'border-[#303030] bg-[#181818] text-[#A3A3A3]'
                              }`}
                            >
                              {staffAttendanceNavBadge.isOnDuty ? 'IN' : 'OUT'}
                            </span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="border-t border-[#303030] p-3 space-y-2 shrink-0 bg-[#0A0A0A]/50">
              {(isDemoPreview || staffRole === 'owner') && (
                <div className="space-y-1.5 pb-2 border-b border-[#303030]/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] px-1">
                    Inspect Role View
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['owner', 'manager', 'receptionist', 'trainer'] as StaffPortalRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          onSwitchPreviewRole(r);
                          setMobileDrawerOpen(false);
                        }}
                        className={`min-h-[38px] rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase cursor-pointer transition-colors ${
                          staffRole === r
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#181818] border border-[#303030] text-[#A3A3A3] hover:text-white'
                        }`}
                      >
                        {r === 'receptionist' ? 'Reception' : r}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setDemoRole('member');
                        setMobileDrawerOpen(false);
                        navigate('/member');
                      }}
                      className="col-span-2 min-h-[38px] rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase cursor-pointer transition-colors bg-[#181818] border border-[#303030] text-[#D4D4D4] hover:border-[#DC2626] hover:text-white"
                    >
                      Member Portal
                    </button>
                    {isDemoPreview && user && (
                      <button
                        type="button"
                        onClick={() => {
                          clearDemoRole();
                          setMobileDrawerOpen(false);
                        }}
                        className="col-span-2 min-h-[36px] flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase cursor-pointer transition-colors bg-[#101010] border border-[#DC2626]/50 text-[#EF4444] hover:bg-[#221212]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Restore My Role</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  navigate('/');
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg border border-[#303030] bg-[#181818] py-2.5 text-xs font-semibold text-white hover:bg-[#222222] cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#EF4444]" />
                <span>Public Website</span>
              </button>
            </div>
          </motion.aside>
        </div>
      )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="gr-portal-canvas flex-1 min-w-0 flex flex-col">
        {/* Unified Branded Hero Banner Header (background clipped separately so dropdowns are never clipped) */}
        <header className="relative z-30 border-b border-white/[0.08] bg-[#0A0A0A]">
          {/* Background image & scrim layer */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {!heroImgFailed && (
              <img
                src={
                  resolveWebsiteAssetUrl(
                    activeContent.sections.finalCta.backgroundImageUrl ||
                      activeContent.sections.hero.backgroundImageUrl
                  ) ||
                  resolveWebsiteAssetUrl('/src/assets/images/muscle_building_floor_1795623790016.jpg')
                }
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover object-center opacity-40"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0A] via-[#0A0A0A]/85 to-[#0A0A0A]/75" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/35 to-[#0A0A0A]/75" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--gr-color-primary-soft,rgba(220,38,38,0.22)),transparent_60%)]" />
            <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-[var(--gr-portal-accent,#DC2626)] via-[var(--gr-portal-accent-hover,#EF4444)] to-transparent" />
          </div>

          <div className="relative gr-portal-container gr-portal-header-bar">
            {/* Top Navigation Bar Row */}
            <div className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 border-b border-white/10">
              {/* Left: Mobile Drawer Trigger + Mobile Logo + Breadcrumb */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-initial">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  aria-label="Open navigation menu"
                  className="lg:hidden h-10 w-10 shrink-0 rounded-lg border border-white/15 bg-[#101010]/80 backdrop-blur-sm flex items-center justify-center text-white hover:bg-[#222222] hover:border-[#DC2626] cursor-pointer transition-colors"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <img
                  src={businessProfile.logoUrl}
                  alt={`${businessProfile.gymName} Logo`}
                  className="lg:hidden h-8 w-8 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                />
                <div className="flex items-center gap-1.5 text-[11px] text-[#A3A3A3] min-w-0">
                  <span className="hidden sm:inline whitespace-nowrap shrink-0 font-medium">
                    Staff Portal
                  </span>
                  <span className="hidden sm:inline text-white/30" aria-hidden="true">/</span>
                  <span className="text-white font-semibold truncate">
                    {currentSectionMeta.label}
                  </span>
                  <span className="hidden xl:inline text-white/30 mx-1" aria-hidden="true">&middot;</span>
                  <span className="hidden xl:inline text-[#A3A3A3] whitespace-nowrap shrink-0 tabular-nums">
                    {todayFormatted}
                  </span>
                </div>
              </div>

              {/* Middle: Quick Search (Tablet & Desktop) */}
              {staffPortalConfig.showQuickSearch && (
                <form onSubmit={handleSearchSubmit} className="hidden md:block flex-1 max-w-xs lg:max-w-sm">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#A3A3A3]" />
                    <input
                      type="search"
                      value={globalSearch}
                      onChange={(e) => onGlobalSearchChange(e.target.value)}
                      placeholder="Search members, orders, logs..."
                      className="w-full h-9 rounded-lg border border-white/15 bg-[#101010]/80 backdrop-blur-sm pl-9 pr-3 text-xs text-white placeholder:text-[#A3A3A3] focus:outline-none focus:border-[var(--gr-portal-accent,#DC2626)] transition-colors"
                    />
                  </div>
                </form>
              )}

              {/* Right: Role Switcher (Owner/Preview), Notifications, Profile */}
              <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                {(staffRole === 'owner' || (isDemoPreview && showDemoPortalSwitcher)) && (
                  <div className="hidden md:flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#101010]/85 backdrop-blur-sm p-1 max-w-full overflow-x-auto">
                    {(['owner', 'manager', 'receptionist', 'trainer'] as StaffPortalRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => onSwitchPreviewRole(r)}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                          staffRole === r
                            ? 'bg-[#DC2626] text-white'
                            : 'text-[#A3A3A3] hover:text-white hover:bg-[#222222]'
                        }`}
                      >
                        {r === 'receptionist' ? 'Reception' : r}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setDemoRole('member');
                        navigate('/member');
                      }}
                      className="rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap text-[#D4D4D4] hover:text-white hover:bg-[#222222] border-l border-white/15 ml-0.5 pl-2"
                    >
                      Member
                    </button>
                    {isDemoPreview && user && (
                      <button
                        type="button"
                        title="Restore your real authenticated role"
                        aria-label="Restore real role"
                        onClick={() => clearDemoRole()}
                        className="rounded-md p-1 text-[#EF4444] hover:bg-[#221212] transition-colors cursor-pointer ml-0.5 shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}

                {/* Personal Shift Quick Action (Clock In / Out) */}
                {staffPortalConfig.showShiftClockBanner && personalShiftAction && (
                  <button
                    type="button"
                    disabled={personalShiftAction.busy}
                    onClick={personalShiftAction.onToggle}
                    title={
                      personalShiftAction.isOnDuty
                        ? 'Currently on duty — click to clock out'
                        : 'Click to clock in for your shift'
                    }
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      personalShiftAction.isOnDuty
                        ? 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399] hover:bg-[#064E3B]/80'
                        : 'border-white/15 bg-[#101010]/80 text-[#E5E5E5] hover:border-[#DC2626] hover:text-white'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">
                      {personalShiftAction.busy
                        ? 'Updating...'
                        : personalShiftAction.isOnDuty
                        ? 'On Duty · Out'
                        : 'Clock In'}
                    </span>
                  </button>
                )}

                {/* Notifications Bell */}
                <div className="relative" ref={notificationsRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen((o) => !o);
                      setProfileMenuOpen(false);
                    }}
                    aria-label="Staff notifications"
                    aria-expanded={notificationsOpen}
                    className="relative h-10 w-10 sm:h-9 sm:w-9 rounded-lg border border-white/15 bg-[#101010]/80 backdrop-blur-sm flex items-center justify-center text-[#A3A3A3] hover:bg-[#222222] hover:text-white hover:border-[#DC2626]/60 cursor-pointer transition-colors"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  <AnimatePresence>
                  {notificationsOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: GR_TIMING.fast, ease: GR_EASE }}
                      className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[400px] sm:max-w-[calc(100vw-2rem)] rounded-xl border border-[#303030] bg-[#181818] shadow-2xl z-50 overflow-hidden sm:absolute"
                    >
                      <div className="px-4 py-3 border-b border-[#303030] flex items-center justify-between gap-2 bg-[#101010]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-bold uppercase tracking-wider text-white truncate">
                            Operational Alerts
                          </span>
                          {unreadCount > 0 && (
                            <span className="rounded bg-[#DC2626]/20 border border-[#DC2626]/40 px-1.5 py-0.5 text-[10px] font-bold text-[#FCA5A5] tabular-nums shrink-0">
                              {unreadCount} new
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {unreadCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotifState(
                                  markAllNotificationIdsRead(
                                    notifScopeKey,
                                    visibleNotifications.map((n) => n.id)
                                  )
                                );
                                const serverIds = visibleNotifications
                                  .map((n) => n.notificationId)
                                  .filter((id): id is string => Boolean(id));
                                if (serverIds.length > 0 && onMarkOperationalNotificationsRead) {
                                  onMarkOperationalNotificationsRead(serverIds);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#EF4444] hover:text-white cursor-pointer whitespace-nowrap"
                            >
                              <CheckCheck className="h-3 w-3" />
                              <span>Mark read</span>
                            </button>
                          )}
                          {readVisibleIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setNotifState(clearReadNotificationIds(notifScopeKey, readVisibleIds))
                              }
                              className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] hover:text-white cursor-pointer whitespace-nowrap"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setNotificationsOpen(false)}
                            aria-label="Close notifications"
                            className="text-[#A3A3A3] hover:text-white cursor-pointer p-1"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="px-3 py-2 border-b border-[#303030] bg-[#141414] flex flex-wrap gap-1.5">
                        {([
                          { id: 'all', label: 'All' },
                          { id: 'unread', label: 'Unread' },
                          { id: 'announcement', label: 'Notices' },
                          { id: 'task', label: 'Tasks' },
                          { id: 'support', label: 'Requests' },
                        ] as const).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setNotifCategoryFilter(tab.id)}
                            className={`rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                              notifCategoryFilter === tab.id
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-[#1D1D1D] text-[#A3A3A3] hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                      <div className="max-h-96 overflow-y-auto divide-y divide-[#303030]/60">
                        {filteredNotifications.length === 0 ? (
                          <p className="p-6 text-xs text-[#A3A3A3] text-center">
                            You&apos;re all caught up. No matching alerts right now.
                          </p>
                        ) : (
                          filteredNotifications.map((note) => {
                            const isUnread = !note.read && !notifState.readIds.includes(note.id);
                            return (
                              <div
                                key={note.id}
                                className={`relative flex items-start gap-2.5 px-4 py-3 transition-colors ${
                                  isUnread
                                    ? 'bg-[#221616] hover:bg-[#2A1A1A]'
                                    : 'bg-[#181818] hover:bg-[#222222]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNotifState(markNotificationIdRead(notifScopeKey, note.id));
                                    if (note.notificationId && onMarkOperationalNotificationsRead) {
                                      onMarkOperationalNotificationsRead([note.notificationId]);
                                    }
                                    setNotificationsOpen(false);
                                    onSelectSection(note.targetSection);
                                  }}
                                  className="flex-1 text-left cursor-pointer min-w-0"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {isUnread && (
                                        <span className="h-2 w-2 rounded-full bg-[#DC2626] shrink-0" />
                                      )}
                                      <span
                                        className={`text-xs truncate ${
                                          isUnread ? 'font-bold text-white' : 'font-semibold text-[#D4D4D4]'
                                        }`}
                                      >
                                        {note.title}
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-[#A3A3A3] uppercase shrink-0 tabular-nums">
                                      {note.timestampLabel}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#A3A3A3]">
                                    <span className="uppercase tracking-wider">{note.category}</span>
                                    {note.priority && note.priority !== 'normal' && (
                                      <>
                                        <span aria-hidden="true">&middot;</span>
                                        <span
                                          className={`font-semibold uppercase ${
                                            note.priority === 'urgent' ? 'text-[#FCA5A5]' : 'text-[#FCD34D]'
                                          }`}
                                        >
                                          {note.priority}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-[#A3A3A3] mt-1 line-clamp-2 leading-relaxed">
                                    {note.detail}
                                  </p>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setNotifState(dismissNotificationId(notifScopeKey, note.id));
                                    if (note.notificationId && onMarkOperationalNotificationsRead) {
                                      onMarkOperationalNotificationsRead([note.notificationId]);
                                    }
                                  }}
                                  aria-label="Dismiss notification"
                                  title="Dismiss"
                                  className="mt-0.5 rounded p-1 text-[#A3A3A3] hover:text-white hover:bg-[#303030] transition-colors cursor-pointer shrink-0"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </motion.div>
                  )}
                  </AnimatePresence>
                </div>

                {/* Staff Profile Menu */}
                <div className="relative" ref={profileMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen((o) => !o);
                      setNotificationsOpen(false);
                    }}
                    aria-label="Staff profile menu"
                    aria-expanded={profileMenuOpen}
                    className="flex h-10 sm:h-9 items-center gap-2 rounded-lg border border-white/15 bg-[#101010]/80 backdrop-blur-sm px-2 sm:px-2.5 hover:bg-[#222222] hover:border-[#DC2626]/60 cursor-pointer transition-colors"
                  >
                    <div className="h-6 w-6 rounded-md bg-[#DC2626] flex items-center justify-center text-[11px] font-bold uppercase text-white shrink-0">
                      {(staffName || 'S').slice(0, 1)}
                    </div>
                    <div className="hidden sm:block text-left leading-tight">
                      <p className="text-xs font-semibold text-white max-w-[120px] truncate">
                        {staffName}
                      </p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                        {getStaffRoleLabel(staffRole)}
                      </p>
                    </div>
                  </button>

                  <AnimatePresence>
                  {profileMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: GR_TIMING.fast, ease: GR_EASE }}
                      className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-64 rounded-xl border border-[#303030] bg-[#181818] shadow-2xl z-50 p-3 space-y-3 sm:absolute"
                    >
                      <div className="border-b border-[#303030] pb-2.5">
                        <p className="text-xs font-bold text-white truncate">{staffName}</p>
                        <p className="text-[11px] text-[#A3A3A3] truncate">
                          {staffEmail || 'Preview Session'}
                        </p>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#EF4444] mt-1">
                          Role: {getStaffRoleLabel(staffRole)}
                        </p>
                      </div>

                      {(isDemoPreview || staffRole === 'owner') && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                            Inspect Role View
                          </p>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(['owner', 'manager', 'receptionist', 'trainer'] as StaffPortalRole[]).map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => {
                                  onSwitchPreviewRole(r);
                                  setProfileMenuOpen(false);
                                }}
                                className={`min-h-[36px] rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase cursor-pointer transition-colors ${
                                  staffRole === r
                                    ? 'bg-[#DC2626] text-white'
                                    : 'bg-[#222222] text-[#A3A3A3] hover:text-white'
                                }`}
                              >
                                {getStaffRoleLabel(r)}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                setDemoRole('member');
                                setProfileMenuOpen(false);
                                navigate('/member');
                              }}
                              className="col-span-2 min-h-[36px] rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase cursor-pointer transition-colors bg-[#101010] border border-[#303030] text-[#D4D4D4] hover:border-[#DC2626] hover:text-white"
                            >
                              Member Portal
                            </button>
                            {isDemoPreview && user && (
                              <button
                                type="button"
                                onClick={() => {
                                  clearDemoRole();
                                  setProfileMenuOpen(false);
                                }}
                                className="col-span-2 min-h-[34px] flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase cursor-pointer transition-colors bg-[#101010] border border-[#DC2626]/50 text-[#EF4444] hover:bg-[#221212]"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Restore My Role</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {user ? (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onSignOut();
                          }}
                          className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg border border-[#303030] bg-[#101010] py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#DC2626] cursor-pointer transition-colors"
                        >
                          <LogOut className="h-3.5 w-3.5 text-[#EF4444]" />
                          <span>Sign Out</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            clearDemoRole();
                            navigate('/signin');
                          }}
                          className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer transition-colors"
                        >
                          <span>Sign In with Staff Account</span>
                        </button>
                      )}
                    </motion.div>
                  )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Editorial Brand Banner Row */}
            <div className="py-5 sm:py-7 lg:py-8 flex items-end justify-between gap-6">
              <div className="min-w-0 max-w-2xl space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A3A3A3]">
                  <span className="font-semibold uppercase tracking-[0.18em] text-[var(--gr-portal-accent-hover,#EF4444)]">
                    {getStaffRoleLabel(staffRole)}
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span className="truncate">
                    {staffRole === 'owner'
                      ? staffPortalConfig.ownerWorkspaceTitle || `${businessProfile.gymName} Executive Command`
                      : staffPortalConfig.staffWorkspaceTitle || `${businessProfile.gymName} Operations`}
                  </span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold uppercase tracking-tight text-white leading-[1.08] text-balance break-words">
                  {activeSection === 'dashboard'
                    ? `Welcome back, ${firstStaffName}`
                    : currentSectionMeta.shortTitle}
                </h1>
                <p className="text-xs sm:text-sm text-[#D4D4D4] leading-relaxed max-w-xl">
                  {roleSubtitle}
                </p>
              </div>

              <div className="hidden sm:flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigate('/');
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#101010]/80 backdrop-blur-sm px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#DC2626] hover:bg-[#181818] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>Public Site</span>
                </button>
                <img
                  src={businessProfile.logoUrl}
                  alt={`${businessProfile.gymName} Emblem`}
                  className="h-14 w-14 lg:h-16 lg:w-16 object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
                />
              </div>
            </div>
          </div>
        </header>

        {/* Demo Preview Banner */}
        {isDemoPreview && (
          <div className="border-b border-[#DC2626]/30 bg-[#1B0D0D] py-2.5 text-xs">
            <div className="gr-portal-container gr-portal-header-bar flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#FCA5A5]">
                Preview Mode Active ({getStaffRoleLabel(staffRole)} view). Changes made while signed out stay local to your browser preview.
              </span>
              {!user && (
                <button
                  type="button"
                  onClick={() => {
                    clearDemoRole();
                    navigate('/signin');
                  }}
                  className="text-[11px] font-bold uppercase tracking-wider text-white underline hover:text-[#EF4444] cursor-pointer whitespace-nowrap"
                >
                  Sign In to Persist Live
                </button>
              )}
            </div>
          </div>
        )}

        {/* Viewport Body */}
        <main className="flex-1 min-w-0 gr-portal-main">
          {/* Mobile-accessible search input */}
          {staffPortalConfig.showQuickSearch && (
            <form onSubmit={handleSearchSubmit} className="md:hidden">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3A3A3]" />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => onGlobalSearchChange(e.target.value)}
                  placeholder="Search members, orders, logs..."
                  className="w-full h-11 rounded-lg border border-[#303030] bg-[#181818] pl-10 pr-3 text-xs text-white placeholder:text-[#A3A3A3] focus:outline-none focus:border-[var(--gr-portal-accent,#DC2626)]"
                />
              </div>
            </form>
          )}

          <div className="min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
};
