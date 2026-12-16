/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  Calendar,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  Dumbbell,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  UserCog,
  Users,
  X,
  Package,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useRouter } from '../../../context/RouterContext';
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
  members: Users,
  verification: ShieldCheck,
  attendance: ClipboardCheck,
  memberships: Award,
  payments: CreditCard,
  classes: Calendar,
  trainers: Dumbbell,
  enquiries: MessageSquare,
  communication: Megaphone,
  reports: BarChart3,
  inventory: Package,
  staff: UserCog,
  website: Globe,
  settings: Settings,
};

export const STAFF_NAV_SECTIONS: NavSectionDef[] = [
  { id: 'dashboard', label: 'Dashboard', shortTitle: 'Overview', route: '/staff', icon: LayoutDashboard },
  { id: 'members', label: 'Members', shortTitle: 'Member Directory', route: '/staff/members', icon: Users },
  { id: 'verification', label: 'Verification', shortTitle: 'Member Verification', route: '/staff/verification', icon: ShieldCheck },
  { id: 'attendance', label: 'Attendance', shortTitle: 'Attendance & Occupancy', route: '/staff/attendance', icon: ClipboardCheck },
  { id: 'memberships', label: 'Memberships', shortTitle: 'Plans & Subscriptions', route: '/staff/memberships', icon: Award },
  { id: 'payments', label: 'Payments', shortTitle: 'Billing & Receipts', route: '/staff/payments', icon: CreditCard },
  { id: 'classes', label: 'Classes', shortTitle: 'Group Classes', route: '/staff/classes', icon: Calendar },
  { id: 'trainers', label: 'Trainers', shortTitle: 'Coaches & Staff', route: '/staff/trainers', icon: Dumbbell },
  { id: 'enquiries', label: 'Enquiries', shortTitle: 'Leads & Trial Desk', route: '/staff/enquiries', icon: MessageSquare },
  { id: 'communication', label: 'Communication', shortTitle: 'Announcements', route: '/staff/communication', icon: Megaphone },
  { id: 'reports', label: 'Reports', shortTitle: 'Analytics & Reports', route: '/staff/reports', icon: BarChart3 },
  { id: 'inventory', label: 'Inventory', shortTitle: 'Equipment & Stock', route: '/staff/inventory', icon: Package },
  { id: 'staff', label: 'Staff', shortTitle: 'Staff Management', route: '/staff/staff', icon: UserCog },
  { id: 'website', label: 'Website Management', shortTitle: 'Website & Content Management', route: '/staff/website', icon: Globe },
  { id: 'settings', label: 'Settings', shortTitle: 'Team, Roles & Settings', route: '/staff/settings', icon: Settings },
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
  isDemoPreview: boolean;
  onSwitchPreviewRole: (targetRole: StaffPortalRole) => void;
  onSignOut: () => void;
  authBusy: boolean;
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
  isDemoPreview,
  onSwitchPreviewRole,
  onSignOut,
  authBusy,
  children,
}) => {
  const { navigate } = useRouter();
  const { user, clearDemoRole } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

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
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [notificationsOpen, profileMenuOpen]);

  const { visibleNotifications, unreadCount, readVisibleIds } = useMemo(() => {
    const visible = notifications.filter((n) => !notifState.dismissedIds.includes(n.id));
    const unread = visible.filter((n) => !notifState.readIds.includes(n.id)).length;
    const readIds = visible.filter((n) => notifState.readIds.includes(n.id)).map((n) => n.id);
    return {
      visibleNotifications: visible,
      unreadCount: unread,
      readVisibleIds: readIds,
    };
  }, [notifications, notifState]);

  const visibleSections: NavSectionDef[] = useMemo(
    () =>
      getConsolidatedStaffNav(staffRole, staffPermissions, hasAssignedClasses).map((item) => ({
        ...item,
        icon: SECTION_ICON_MAP[item.id] || LayoutDashboard,
      })),
    [staffRole, staffPermissions, hasAssignedClasses]
  );

  const currentSectionMeta =
    visibleSections.find((s) => s.id === activeSection) ||
    STAFF_NAV_SECTIONS.find((s) => s.id === activeSection) ||
    visibleSections[0] ||
    STAFF_NAV_SECTIONS[0];

  const handleSelectNav = (section: NavSectionDef) => {
    onSelectSection(section.id);
    navigate(section.route as Parameters<typeof navigate>[0]);
    setMobileDrawerOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      activeSection !== 'members' &&
      canAccessStaffSection('members', staffPermissions)
    ) {
      onSelectSection('members');
      navigate('/staff/members');
    }
  };

  return (
    <div className="min-h-screen bg-[#080808] text-[#FFFFFF] flex">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[#1E1E1E] bg-[#0B0B0B] transition-all duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 border-b border-[#1E1E1E] px-4 flex items-center justify-between gap-2">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => handleSelectNav(STAFF_NAV_SECTIONS[0])}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="h-8 w-8 rounded-lg bg-[#E11D2E] flex items-center justify-center shrink-0">
                <Dumbbell className="h-4 w-4 text-white" />
              </div>
              <div className="leading-tight">
                <span className="block font-display text-sm font-bold uppercase tracking-wider text-white">
                  GYM REVOLUTION
                </span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8E8E8E]">
                  Staff Portal
                </span>
              </div>
            </button>
          )}
          {sidebarCollapsed && (
            <div className="h-8 w-8 rounded-lg bg-[#E11D2E] flex items-center justify-center mx-auto">
              <Dumbbell className="h-4 w-4 text-white" />
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md border border-[#242424] bg-[#121212] text-[#9E9E9E] hover:text-white cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1">
          {visibleSections.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => handleSelectNav(item)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E11D2E] text-white'
                    : 'text-[#A3A3A3] hover:bg-[#141414] hover:text-white'
                } ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-[#1E1E1E] p-3 space-y-2">
          {!sidebarCollapsed && (
            <div className="rounded-lg border border-[#222222] bg-[#121212] px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
                Active Role
              </p>
              <p className="text-xs font-bold text-white mt-0.5 flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-[#EF3340]" />
                <span>{getStaffRoleLabel(staffRole)}</span>
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (isDemoPreview) clearDemoRole();
              navigate('/');
            }}
            title={sidebarCollapsed ? 'Public Website' : undefined}
            className={`w-full flex items-center gap-2.5 rounded-lg border border-[#242424] bg-[#121212] px-3 py-2 text-xs font-medium text-[#B8B8B8] hover:text-white hover:border-[#3A3A3A] cursor-pointer ${
              sidebarCollapsed ? 'justify-center px-2' : ''
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#EF3340] shrink-0" />
            {!sidebarCollapsed && <span>Public Website</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#0B0B0B] border-r border-[#242424] flex flex-col h-full">
            <div className="h-16 border-b border-[#1E1E1E] px-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[#E11D2E] flex items-center justify-center">
                  <Dumbbell className="h-4 w-4 text-white" />
                </div>
                <div>
                  <span className="block font-display text-sm font-bold uppercase tracking-wider text-white">
                    GYM REVOLUTION
                  </span>
                  <span className="block text-[10px] uppercase tracking-widest text-[#8E8E8E]">
                    {getStaffRoleLabel(staffRole)} Portal
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 text-[#A3A3A3] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleSections.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#E11D2E] text-white'
                        : 'text-[#B8B8B8] hover:bg-[#161616] hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-[#1E1E1E] p-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  if (isDemoPreview) clearDemoRole();
                  navigate('/');
                }}
                className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#262626] bg-[#141414] py-2.5 text-xs font-semibold text-[#D4D4D4]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#EF3340]" />
                <span>Public Website</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#1E1E1E] bg-[#0B0B0B]/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Hamburger + Breadcrumbs */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-9 w-9 rounded-lg border border-[#262626] bg-[#141414] flex items-center justify-center text-[#D4D4D4] hover:text-white"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[#7A7A7A] uppercase tracking-wider">
                <span>Staff Portal</span>
                <span>/</span>
                <span className="text-[#EF3340] font-semibold truncate">
                  {currentSectionMeta.label}
                </span>
              </div>
              <h1 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wide text-white truncate">
                {currentSectionMeta.shortTitle}
              </h1>
            </div>
          </div>

          {/* Middle: Quick Search */}
          <form onSubmit={handleSearchSubmit} className="hidden md:block flex-1 max-w-sm">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Quick search members, orders, logs..."
                className="w-full h-9 rounded-lg border border-[#242424] bg-[#121212] pl-9 pr-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#E11D2E]"
              />
            </div>
          </form>

          {/* Right: Preview Role Switcher, Notifications, Profile & Sign Out */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {(isDemoPreview || staffRole === 'owner') && (
              <div className="hidden xl:flex items-center gap-1 rounded-lg border border-[#242424] bg-[#121212] p-1">
                {(['owner', 'manager', 'receptionist', 'trainer'] as StaffPortalRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onSwitchPreviewRole(r)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                      staffRole === r
                        ? 'bg-[#E11D2E] text-white'
                        : 'text-[#8E8E8E] hover:text-white'
                    }`}
                  >
                    {r === 'receptionist' ? 'Reception' : r}
                  </button>
                ))}
              </div>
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
                className="relative h-9 w-9 rounded-lg border border-[#242424] bg-[#121212] flex items-center justify-center text-[#D4D4D4] hover:border-[#3A3A3A] hover:text-white cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full bg-[#E11D2E] px-1 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-[400px] max-w-[calc(100vw-2rem)] rounded-xl border border-[#262626] bg-[#111111] shadow-2xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#202020] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-white">
                        Operational Alerts
                      </span>
                      {unreadCount > 0 && (
                        <span className="rounded bg-[#E11D2E]/15 border border-[#E11D2E]/40 px-1.5 py-0.5 text-[10px] font-bold text-[#FCA5A5] tabular-nums">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNotifState(
                              markAllNotificationIdsRead(
                                notifScopeKey,
                                visibleNotifications.map((n) => n.id)
                              )
                            )
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#EF3340] hover:text-white cursor-pointer"
                        >
                          <CheckCheck className="h-3 w-3" />
                          <span>Mark all read</span>
                        </button>
                      )}
                      {readVisibleIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNotifState(clearReadNotificationIds(notifScopeKey, readVisibleIds))
                          }
                          className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] hover:text-white cursor-pointer"
                        >
                          Clear read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotificationsOpen(false)}
                        aria-label="Close notifications"
                        className="text-[#8E8E8E] hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-96 overflow-y-auto divide-y divide-[#1D1D1D]">
                    {visibleNotifications.length === 0 ? (
                      <p className="p-6 text-xs text-[#8E8E8E] text-center">
                        You&apos;re all caught up. No active alerts for your role right now.
                      </p>
                    ) : (
                      visibleNotifications.map((note) => {
                        const isUnread = !notifState.readIds.includes(note.id);
                        return (
                          <div
                            key={note.id}
                            className={`relative flex items-start gap-2.5 px-4 py-3 transition-colors ${
                              isUnread
                                ? 'bg-[#171112] hover:bg-[#1E1517]'
                                : 'bg-[#0F0F0F] hover:bg-[#161616]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setNotifState(markNotificationIdRead(notifScopeKey, note.id));
                                setNotificationsOpen(false);
                                onSelectSection(note.targetSection);
                              }}
                              className="flex-1 text-left cursor-pointer min-w-0"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {isUnread && (
                                    <span className="h-2 w-2 rounded-full bg-[#E11D2E] shrink-0" />
                                  )}
                                  <span
                                    className={`text-xs truncate ${
                                      isUnread ? 'font-bold text-white' : 'font-semibold text-[#C8C8C8]'
                                    }`}
                                  >
                                    {note.title}
                                  </span>
                                </div>
                                <span className="text-[10px] text-[#7A7A7A] uppercase shrink-0 tabular-nums">
                                  {note.timestampLabel}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-1.5">
                                <span className="rounded border border-[#2B2B2B] bg-[#171717] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#A1A1A1]">
                                  {note.category}
                                </span>
                                {note.priority && note.priority !== 'normal' && (
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                      note.priority === 'urgent'
                                        ? 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]'
                                        : 'border-[#593D10] bg-[#211808] text-[#FCD34D]'
                                    }`}
                                  >
                                    {note.priority}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#9E9E9E] mt-1 line-clamp-2 leading-relaxed">
                                {note.detail}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setNotifState(dismissNotificationId(notifScopeKey, note.id));
                              }}
                              aria-label="Dismiss notification"
                              title="Dismiss"
                              className="mt-0.5 rounded p-1 text-[#737373] hover:text-white hover:bg-[#242424] transition-colors cursor-pointer shrink-0"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Staff Profile Menu */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-lg border border-[#242424] bg-[#121212] px-2.5 py-1.5 hover:border-[#3A3A3A] cursor-pointer"
              >
                <div className="h-6 w-6 rounded-md bg-[#E11D2E] flex items-center justify-center text-[11px] font-bold uppercase text-white shrink-0">
                  {(staffName || 'S').slice(0, 1)}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-white max-w-[120px] truncate">
                    {staffName}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF3340]">
                    {getStaffRoleLabel(staffRole)}
                  </p>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#262626] bg-[#111111] shadow-2xl z-40 p-3 space-y-3">
                  <div className="border-b border-[#202020] pb-2.5">
                    <p className="text-xs font-bold text-white truncate">{staffName}</p>
                    <p className="text-[11px] text-[#8E8E8E] truncate">
                      {staffEmail || 'Preview Session'}
                    </p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#EF3340] mt-1">
                      Role: {getStaffRoleLabel(staffRole)}
                    </p>
                  </div>

                  {(isDemoPreview || staffRole === 'owner') && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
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
                            className={`rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase cursor-pointer ${
                              staffRole === r
                                ? 'bg-[#E11D2E] text-white'
                                : 'bg-[#1A1A1A] text-[#B8B8B8] hover:text-white'
                            }`}
                          >
                            {getStaffRoleLabel(r)}
                          </button>
                        ))}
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
                      className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#303030] bg-[#181818] py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5 text-[#EF3340]" />
                      <span>Sign Out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        clearDemoRole();
                        navigate('/signin');
                      }}
                      className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#E11D2E] py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer"
                    >
                      <span>Sign In with Staff Account</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Demo Preview Banner */}
        {isDemoPreview && (
          <div className="border-b border-[#3A161A] bg-[#160A0B] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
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
                className="text-[11px] font-bold uppercase tracking-wider text-white underline hover:text-[#EF3340] cursor-pointer"
              >
                Sign In to Persist Live
              </button>
            )}
          </div>
        )}

        {/* Viewport Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
