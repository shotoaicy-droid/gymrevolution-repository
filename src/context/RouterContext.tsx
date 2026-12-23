import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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
  '/staff/members',
  '/staff/front-desk',
  '/staff/finance',
  '/staff/training',
  '/staff/team',
  '/staff/communication',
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
  const [selectedPlan, setSelectedPlanState] = useState<SelectedMembershipPlan | null>(
    loadInitialSelectedPlan
  );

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
    const currentFull = `${window.location.pathname || '/'}${window.location.search || ''}`;
    const targetFull = `${targetPath}${searchOnly}`;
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
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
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
