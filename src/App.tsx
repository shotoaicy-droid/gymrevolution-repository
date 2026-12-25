/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { Eye, X } from 'lucide-react';
import { Footer } from './components/layout/Footer';
import { Navbar } from './components/layout/Navbar';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { InquiryModal } from './components/ui/InquiryModal';
import { ProfileModal } from './components/ui/ProfileModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GymPoliciesProvider, useGymPolicies } from './context/GymPoliciesContext';
import { RouteLink, RouterProvider, useRouter } from './context/RouterContext';
import { WebsiteContentProvider, useWebsiteContent } from './context/WebsiteContentContext';
import { applyGlobalSettingsToDom } from './lib/globalThemeEngine';
import { AboutPage } from './modules/visitor/pages/AboutPage';
import { ContactPage } from './modules/visitor/pages/ContactPage';
import { GalleryPage } from './modules/visitor/pages/GalleryPage';
import { HomePage } from './modules/visitor/pages/HomePage';
import { LegalPage } from './modules/visitor/pages/LegalPage';
import { MembershipPage } from './modules/visitor/pages/MembershipPage';
import { NotFoundPage } from './modules/visitor/pages/NotFoundPage';
import { ProgramsPage } from './modules/visitor/pages/ProgramsPage';
import { SchedulePage } from './modules/visitor/pages/SchedulePage';
import { SignInPage } from './modules/visitor/pages/SignInPage';
import { MemberAccountPage } from './modules/member/pages/MemberAccountPage';
import { AttendanceQrGatePage } from './modules/attendance/pages/AttendanceQrGatePage';
import { ProfileCompletionPage } from './modules/member/pages/ProfileCompletionPage';
import { WaiverPage } from './modules/member/pages/WaiverPage';
import { CheckoutPage } from './modules/member/pages/CheckoutPage';
import { CheckoutPendingPage } from './modules/member/pages/CheckoutPendingPage';
import { CheckoutSuccessPage } from './modules/member/pages/CheckoutSuccessPage';
import { CheckoutFailedPage } from './modules/member/pages/CheckoutFailedPage';
import { TrainerDashboardPage } from './modules/trainer/pages/TrainerDashboardPage';
import { StaffDashboardPage } from './modules/staff/pages/StaffDashboardPage';
import { AdminDashboardPage } from './modules/admin/pages/AdminDashboardPage';

const SHOWCASE_ROUTES = new Set([
  '/',
  '/about',
  '/programs',
  '/schedule',
  '/gallery',
  '/contact',
]);

const FeatureUnavailableNotice: React.FC<{ title: string; message: string }> = ({
  title,
  message,
}) => (
  <section className="mx-auto max-w-2xl px-4 py-24 text-center space-y-4">
    <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
      {title}
    </h1>
    <p className="text-sm text-[var(--gr-color-muted,#B8B8B8)] leading-relaxed">{message}</p>
    <div className="pt-2">
      <RouteLink
        to="/"
        className="inline-flex items-center justify-center rounded-lg bg-[var(--gr-color-primary,#DC2626)] px-6 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-[var(--gr-color-primary-hover,#EF4444)]"
      >
        Return to Home
      </RouteLink>
    </div>
  </section>
);

const VisitorShell: React.FC = () => {
  const { matchedRoute } = useRouter();
  const { user, role, loading, roleLoading } = useAuth();
  const { businessProfile } = useGymPolicies();
  const { activeContent, ownerPreviewEnabled, setOwnerPreviewEnabled } = useWebsiteContent();

  useEffect(() => {
    applyGlobalSettingsToDom(activeContent.globalSettings, businessProfile, matchedRoute);
  }, [activeContent.globalSettings, businessProfile, matchedRoute]);

  const features = activeContent.globalSettings.behaviour.features;
  const reducedMotionMode = activeContent.globalSettings.theme.preferences.reducedMotion
    ? 'always'
    : 'user';

  const isAuthScreen =
    matchedRoute === '/signin' ||
    matchedRoute === '/signup' ||
    matchedRoute === '/activate';
  const isCheckoutScreen = matchedRoute === '/checkout';
  const isStaffPortalRoute =
    matchedRoute === '/staff' ||
    Boolean(matchedRoute && matchedRoute.startsWith('/staff/')) ||
    matchedRoute === '/admin' ||
    matchedRoute === '/trainer';
  const isShowcaseRoute = Boolean(matchedRoute && SHOWCASE_ROUTES.has(matchedRoute));
  const isAuthResolvingForShowcase =
    isShowcaseRoute && (loading || (Boolean(user) && roleLoading));
  const isMemberRestricted = Boolean(user && role === 'member');
  const isDashboardScreen =
    matchedRoute === '/member' ||
    matchedRoute === '/attendance' ||
    Boolean(matchedRoute && matchedRoute.startsWith('/member/')) ||
    isStaffPortalRoute ||
    (isMemberRestricted && isShowcaseRoute);

  const showFooter =
    !isAuthScreen && !isCheckoutScreen && !isDashboardScreen && matchedRoute !== '/';

  const resolveStaffSection = () => {
    switch (matchedRoute) {
      case '/staff/staff-attendance':
        return 'staff-attendance' as const;
      case '/staff/members':
        return 'members' as const;
      case '/staff/front-desk':
        return 'front-desk' as const;
      case '/staff/finance':
        return 'finance' as const;
      case '/staff/training':
        return 'training' as const;
      case '/staff/team':
        return 'team' as const;
      case '/staff/announcements':
        return 'announcements' as const;
      case '/staff/tasks':
        return 'tasks' as const;
      case '/staff/support-requests':
        return 'support-requests' as const;
      case '/staff/inventory':
        return 'inventory' as const;
      case '/staff/reports':
        return 'reports' as const;
      case '/staff/settings':
        return 'settings' as const;
      case '/staff/website':
        return 'website' as const;
      case '/staff/verification':
        return 'verification' as const;
      case '/staff/attendance':
        return 'attendance' as const;
      case '/staff/memberships':
        return 'memberships' as const;
      case '/staff/payments':
        return 'payments' as const;
      case '/staff/classes':
        return 'classes' as const;
      case '/staff/trainers':
        return 'trainers' as const;
      case '/staff/enquiries':
        return 'enquiries' as const;
      case '/staff/staff':
        return 'staff' as const;
      default:
        return 'dashboard' as const;
    }
  };

  const renderPage = () => {
    if (isAuthResolvingForShowcase) {
      return (
        <section className="min-h-screen bg-[var(--gr-color-bg,#090909)] flex items-center justify-center px-4">
          <div className="h-8 w-8 rounded-full border-2 border-[var(--gr-color-border,#303030)] border-t-[var(--gr-color-primary,#E11D2E)] animate-spin" />
        </section>
      );
    }

    if (isMemberRestricted && isShowcaseRoute) {
      return <MemberAccountPage />;
    }

    if (isStaffPortalRoute) {
      if (matchedRoute === '/trainer') {
        return <TrainerDashboardPage />;
      }
      if (matchedRoute === '/admin') {
        return <AdminDashboardPage />;
      }
      return <StaffDashboardPage initialSection={resolveStaffSection()} />;
    }

    switch (matchedRoute) {
      case '/':
        return <HomePage />;
      case '/member':
      case '/member/profile':
      case '/member/membership':
      case '/member/payments':
      case '/member/attendance':
      case '/member/training':
      case '/member/workouts':
      case '/member/classes':
      case '/member/security':
      case '/member/support':
        return <MemberAccountPage />;
      case '/attendance':
        if (!features.showQrEntranceFeature && role !== 'staff' && role !== 'admin') {
          return (
            <FeatureUnavailableNotice
              title="QR Gate Check-In Unavailable"
              message="Self-service QR check-in is currently paused by the club administrator. Please check in at the front desk."
            />
          );
        }
        return <AttendanceQrGatePage />;
      case '/about':
        return <AboutPage />;
      case '/programs':
        return <ProgramsPage />;
      case '/membership':
        return <MembershipPage />;
      case '/schedule':
        if (!features.showClassSchedulePublic && role !== 'staff' && role !== 'admin') {
          return (
            <FeatureUnavailableNotice
              title="Class Schedule Currently Hidden"
              message="The public class timetable is currently disabled by club administration. Please contact the front desk for live studio timings."
            />
          );
        }
        return <SchedulePage />;
      case '/gallery':
        if (!features.showGalleryPublic && role !== 'staff' && role !== 'admin') {
          return (
            <FeatureUnavailableNotice
              title="Gallery Currently Private"
              message="The public gym gallery is currently hidden. Contact the front desk to schedule an in-person facility tour."
            />
          );
        }
        return <GalleryPage />;
      case '/contact':
        return <ContactPage />;
      case '/privacy':
        return <LegalPage kind="privacy" />;
      case '/terms':
        return <LegalPage kind="terms" />;
      case '/refund-policy':
        return <LegalPage kind="refund" />;
      case '/signin':
        return <SignInPage initialTab="signin" />;
      case '/signup':
        return <SignInPage initialTab="signup" />;
      case '/activate':
        return <SignInPage initialTab="activate" />;
      case '/onboarding/profile':
        return <ProfileCompletionPage />;
      case '/onboarding/waiver':
        return <WaiverPage />;
      case '/checkout':
        return <CheckoutPage />;
      case '/checkout/pending':
        return <CheckoutPendingPage />;
      case '/checkout/success':
        return <CheckoutSuccessPage />;
      case '/checkout/failed':
        return <CheckoutFailedPage />;
      default:
        return <NotFoundPage />;
    }
  };

  return (
    <MotionConfig reducedMotion={reducedMotionMode}>
      <div className="min-h-screen flex flex-col bg-[var(--gr-color-bg,#090909)] text-[var(--gr-color-text,#FFFFFF)]">
        {!isAuthScreen && !isCheckoutScreen && !isDashboardScreen && <Navbar />}
        <main className="flex-1">{renderPage()}</main>
        {showFooter && <Footer />}
        <InquiryModal />
        <ProfileModal />

        {ownerPreviewEnabled && (
          <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-xl border border-[#F59E0B] bg-[#14110A]/95 px-4 py-2.5 text-xs text-[#FEF3C7] shadow-2xl backdrop-blur-md">
            <Eye className="h-4 w-4 text-[#FBBF24] shrink-0" />
            <div>
              <p className="font-bold uppercase tracking-wider text-[11px] text-[#FCD34D]">
                Owner Draft Preview Active
              </p>
              <p className="text-[10px] text-[#D4D4D8]">
                Unpublished global config visible only to you.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOwnerPreviewEnabled(false)}
              className="inline-flex items-center gap-1 rounded-md border border-[#F59E0B]/40 bg-[#1F1A10] px-2.5 py-1 text-[10px] font-bold uppercase text-white hover:bg-[#2E2616] cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Exit</span>
            </button>
          </div>
        )}
      </div>
    </MotionConfig>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AuthProvider>
          <GymPoliciesProvider>
            <WebsiteContentProvider>
              <RouterProvider>
                <VisitorShell />
              </RouterProvider>
            </WebsiteContentProvider>
          </GymPoliciesProvider>
        </AuthProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
