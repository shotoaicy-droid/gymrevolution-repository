/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { MotionConfig } from 'motion/react';
import { Footer } from './components/layout/Footer';
import { Navbar } from './components/layout/Navbar';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { InquiryModal } from './components/ui/InquiryModal';
import { ProfileModal } from './components/ui/ProfileModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GymPoliciesProvider } from './context/GymPoliciesContext';
import { RouterProvider, useRouter } from './context/RouterContext';
import { WebsiteContentProvider } from './context/WebsiteContentContext';
import { AboutPage } from './modules/visitor/pages/AboutPage';
import { ContactPage } from './modules/visitor/pages/ContactPage';
import { GalleryPage } from './modules/visitor/pages/GalleryPage';
import { HomePage } from './modules/visitor/pages/HomePage';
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

const VisitorShell: React.FC = () => {
  const { matchedRoute } = useRouter();
  const { user, role, loading, roleLoading } = useAuth();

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
  const isMemberRestricted = Boolean(user && role === 'member');
  const isAuthResolvingForShowcase = isShowcaseRoute && (loading || Boolean(user && roleLoading));

  const isDashboardScreen =
    matchedRoute === '/member' ||
    matchedRoute === '/attendance' ||
    Boolean(matchedRoute && matchedRoute.startsWith('/member/')) ||
    isStaffPortalRoute ||
    (isMemberRestricted && isShowcaseRoute) ||
    isAuthResolvingForShowcase;

  const showFooter =
    !isAuthScreen && !isCheckoutScreen && !isDashboardScreen && matchedRoute !== '/';

  const resolveStaffSection = () => {
    switch (matchedRoute) {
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
      case '/staff/communication':
        return 'communication' as const;
      case '/staff/inventory':
        return 'inventory' as const;
      case '/staff/reports':
        return 'reports' as const;
      case '/staff/settings':
        return 'settings' as const;
      case '/staff/website':
        return 'website' as const;
      // Legacy routes kept intact and resolved inside StaffDashboardPage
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
        <section className="min-h-screen bg-[#090909] flex items-center justify-center px-4">
          <div className="h-8 w-8 rounded-full border-2 border-[#303030] border-t-[#E11D2E] animate-spin" />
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
        return <AttendanceQrGatePage />;
      case '/about':
        return <AboutPage />;
      case '/programs':
        return <ProgramsPage />;
      case '/membership':
        return <MembershipPage />;
      case '/schedule':
        return <SchedulePage />;
      case '/gallery':
        return <GalleryPage />;
      case '/contact':
        return <ContactPage />;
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
    <div className="min-h-screen flex flex-col bg-[#090909] text-[#FFFFFF]">
      {!isAuthScreen && !isCheckoutScreen && !isDashboardScreen && <Navbar />}
      <main className="flex-1">{renderPage()}</main>
      {showFooter && <Footer />}
      <InquiryModal />
      <ProfileModal />
    </div>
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
