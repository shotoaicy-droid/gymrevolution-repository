import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LiveGymLogo } from '../components/ui/LiveGymLogo';
import { scrollToSectionById } from '../lib/scroll';
import { SelectedMembershipPlan, VisitorRoute } from '../types/platform';

const VALID_ROUTES: VisitorRoute[] = [
  '/',
  '/about',
  '/programs',
  '/membership',
  '/schedule',
  '/gallery',
  '/contact',
  '/privacy',
  '/terms',
  '/refund-policy',
  '/signin',
  '/signup',
  '/activate',
  '/onboarding/profile',
  '/onboarding/waiver',
  '/checkout',
  '/checkout/pending',
  '/checkout/success',
  '/checkout/failed',
  '/member',
  '/member/profile',
  '/member/membership',
  '/member/payments',
  '/member/attendance',
  '/attendance',
  '/member/training',
  '/member/workouts',
  '/member/classes',
  '/member/security',
  '/trainer',
  '/staff',
  '/staff/staff-attendance',
  '/staff/members',
  '/staff/front-desk',
  '/staff/finance',
  '/staff/training',
  '/staff/team',
  '/staff/announcements',
  '/staff/tasks',
  '/staff/support-requests',
  '/staff/inventory',
  '/staff/reports',
  '/staff/settings',
  '/staff/website',
  // Legacy staff routes preserved for backward compatibility
  '/staff/verification',
  '/staff/attendance',
  '/staff/memberships',
  '/staff/payments',
  '/staff/classes',
  '/staff/trainers',
  '/staff/enquiries',
  '/staff/staff',
  '/admin',
  '/member/support',
];

const SELECTED_PLAN_STORAGE_KEY = 'gymrev_selected_plan';

function loadInitialSelectedPlan(): SelectedMembershipPlan | null {
  try {
    const raw = window.sessionStorage.getItem(SELECTED_PLAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SelectedMembershipPlan;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.tierName === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function normalizePath(pathname: string): VisitorRoute | null {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (VALID_ROUTES.includes(clean as VisitorRoute)) {
    return clean as VisitorRoute;
  }
  return null;
}

export interface InquiryPreset {
  mode: 'trial' | 'membership' | 'general';
  subjectLabel?: string;
  planId?: string;
}

interface RouterContextValue {
  currentPath: string;
  currentSearch: string;
  matchedRoute: VisitorRoute | null;
  navigate: (to: string) => void;
  inquiryModal: InquiryPreset | null;
  openInquiryModal: (preset: InquiryPreset) => void;
  closeInquiryModal: () => void;
  selectedPlan: SelectedMembershipPlan | null;
  setSelectedPlan: (plan: SelectedMembershipPlan) => void;
  clearSelectedPlan: () => void;
}

const RouterContext = createContext<RouterContextValue | undefined>(undefined);

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname || '/');
  const [currentSearch, setCurrentSearch] = useState<string>(() => window.location.search || '');
  const [inquiryModal, setInquiryModal] = useState<InquiryPreset | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const navSwapTimerRef = useRef<number | null>(null);
  const navEndTimerRef = useRef<number | null>(null);
  const [selectedPlan, setSelectedPlanState] = useState<SelectedMembershipPlan | null>(
    loadInitialSelectedPlan
  );

  useEffect(() => {
    return () => {
      if (navSwapTimerRef.current) window.clearTimeout(navSwapTimerRef.current);
      if (navEndTimerRef.current) window.clearTimeout(navEndTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
      setCurrentSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const [urlWithoutHash, hash] = to.split('#');
    const qIdx = urlWithoutHash.indexOf('?');
    const pathOnly = qIdx >= 0 ? urlWithoutHash.slice(0, qIdx) : urlWithoutHash;
    const searchOnly = qIdx >= 0 ? urlWithoutHash.slice(qIdx) : '';
    const targetPath = pathOnly || '/';
    const currentBasePath = window.location.pathname || '/';
    const currentFull = `${currentBasePath}${window.location.search || ''}`;
    const targetFull = `${targetPath}${searchOnly}`;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.grReducedMotion === 'true');

    const isSamePortalSubNav =
      (currentBasePath.startsWith('/staff') && targetPath.startsWith('/staff')) ||
      (currentBasePath.startsWith('/member') && targetPath.startsWith('/member'));

    const isPathChange = targetPath !== currentBasePath;
    const shouldShowLoader = isPathChange && !isSamePortalSubNav && !prefersReducedMotion;

    const commitNavigation = (instantScroll = false) => {
      if (currentFull !== targetFull) {
        window.history.pushState({}, '', to);
        setCurrentPath(targetPath);
        setCurrentSearch(searchOnly);
      }
      if (hash) {
        window.setTimeout(() => {
          scrollToSectionById(hash);
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: instantScroll ? 'auto' : 'smooth' });
      }
    };

    if (!shouldShowLoader) {
      commitNavigation(false);
      return;
    }

    if (navSwapTimerRef.current) window.clearTimeout(navSwapTimerRef.current);
    if (navEndTimerRef.current) window.clearTimeout(navEndTimerRef.current);

    setIsTransitioning(true);

    // Swap page underneath the veil at midpoint so new screen appears seamlessly
    navSwapTimerRef.current = window.setTimeout(() => {
      commitNavigation(true);
    }, 220);

    // Smoothly lift the loader veil after the page mounts
    navEndTimerRef.current = window.setTimeout(() => {
      setIsTransitioning(false);
    }, 460);
  }, []);

  const openInquiryModal = useCallback((preset: InquiryPreset) => {
    setInquiryModal(preset);
  }, []);

  const closeInquiryModal = useCallback(() => {
    setInquiryModal(null);
  }, []);

  const setSelectedPlan = useCallback((plan: SelectedMembershipPlan) => {
    setSelectedPlanState(plan);
    try {
      window.sessionStorage.setItem(SELECTED_PLAN_STORAGE_KEY, JSON.stringify(plan));
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }, []);

  const clearSelectedPlan = useCallback(() => {
    setSelectedPlanState(null);
    try {
      window.sessionStorage.removeItem(SELECTED_PLAN_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
  }, []);

  return (
    <RouterContext.Provider
      value={{
        currentPath,
        currentSearch,
        matchedRoute: normalizePath(currentPath),
        navigate,
        inquiryModal,
        openInquiryModal,
        closeInquiryModal,
        selectedPlan,
        setSelectedPlan,
        clearSelectedPlan,
      }}
    >
      {children}

      {/* Branded smooth route transition curtain with crimson loader */}
      <AnimatePresence>
        {isTransitioning && (
          <motion.div
            key="gr-route-transition"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#090909]/96"
          >
            {/* Top racing crimson progress hairline */}
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: 'left center' }}
              className="fixed inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#DC2626]"
            />

            {/* Minimal centered live GR logo pressing reps inside spinning crimson ring */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex h-24 w-24 items-center justify-center"
            >
              <span className="absolute inset-0 rounded-[999px] border-2 border-white/[0.08]" />
              <span className="absolute inset-0 rounded-[999px] border-2 border-transparent border-t-[#DC2626] animate-spin" />
              <LiveGymLogo mode="always" speed="fast" className="h-16 w-16" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </RouterContext.Provider>
  );
};

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used inside RouterProvider');
  }
  return ctx;
}

interface NavLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  to: VisitorRoute | `${VisitorRoute}?${string}` | `${VisitorRoute}#${string}`;
  children: React.ReactNode;
}

export const RouteLink: React.FC<NavLinkProps> = ({ to, onClick, children, ...rest }) => {
  const { navigate } = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onClick?.(e);
    navigate(to);
  };

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
};
