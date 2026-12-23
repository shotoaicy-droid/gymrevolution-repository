import React, { useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Eye, EyeOff, Pencil, Play, X } from 'lucide-react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { GymIntroPreloader } from '../../../../components/ui/GymIntroPreloader';
import { SmartMediaImage, SmartVideoPlayer } from '../../../../components/ui/SmartVideoPlayer';
import { useAuth } from '../../../../context/AuthContext';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { useRouter } from '../../../../context/RouterContext';
import { useWebsiteContent } from '../../../../context/WebsiteContentContext';
import { OPERATING_DAY_ROWS, isPlanRestrictedByLadiesBatch } from '../../../../data/gymPolicies';
import { SCHEDULE_DAYS, SAMPLE_SCHEDULE_SESSIONS } from '../../../../data/scheduleData';
import { buildPhoneHref, buildWhatsappHref } from '../../../../lib/businessSettingsUtils';
import { db } from '../../../../lib/firebase';
import { useManagedMembershipPlans } from '../../../../lib/managedPlansUtils';
import { scrollToSectionById } from '../../../../lib/scroll';
import type { ScheduleSession } from '../../../../types/platform';
import { resolveWebsiteAssetUrl } from '../../../../lib/websiteAssets';
import {
  DEFAULT_WEBSITE_CONTENT,
  WebsiteContentBundle,
  WebsiteGalleryItem,
  WebsiteSectionKey,
} from '../../../../types/website';
import { FacilitiesCardDeck } from './FacilitiesCardDeck';
import {
  TrainingProgramsCarousel,
  TrainingProgramsCarouselHandle,
} from './TrainingProgramsCarousel';

export type WebsiteContentShortcutTab =
  | 'plans'
  | 'programs'
  | 'schedule'
  | 'gallery'
  | 'testimonials'
  | 'about_contact';

interface StitchHomeViewProps {
  editorMode?: boolean;
  overrideContent?: WebsiteContentBundle;
  onEditSection?: (key: WebsiteSectionKey) => void;
  onToggleSectionVisibility?: (key: WebsiteSectionKey) => void;
  onOpenContentTab?: (tab: WebsiteContentShortcutTab) => void;
  onNavigateEditorPage?: (route: string) => void;
}

interface EditorChromeProps {
  sectionKey: WebsiteSectionKey;
  label: string;
  visible: boolean;
  editorMode?: boolean;
  onEditSection?: (key: WebsiteSectionKey) => void;
  onToggleSectionVisibility?: (key: WebsiteSectionKey) => void;
  extraButton?: {
    label: string;
    onClick: () => void;
  };
}

const EditorSectionChrome: React.FC<EditorChromeProps> = ({
  sectionKey,
  label,
  visible,
  editorMode,
  onEditSection,
  onToggleSectionVisibility,
  extraButton,
}) => {
  if (!editorMode) return null;

  return (
    <div
      className="sticky top-3 z-30 flex justify-end px-3 sm:px-6 pointer-events-none"
      style={{ marginBottom: '-42px' }}
    >
      <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-[#DC2626]/50 bg-[#0A0A0D]/92 backdrop-blur-md px-2.5 py-1.5 shadow-xl">
        <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          {label}
        </span>
        {!visible && (
          <span className="rounded bg-[#DC2626]/20 border border-[#DC2626]/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FCA5A5]">
            Hidden Live
          </span>
        )}
        {extraButton && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              extraButton.onClick();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2A2A32] bg-[#16161B] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#E5E5E5] hover:border-white hover:text-white cursor-pointer"
          >
            {extraButton.label}
          </button>
        )}
        {onToggleSectionVisibility && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSectionVisibility(sectionKey);
            }}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              visible
                ? 'border-[#2A2A32] bg-[#16161B] text-[#B8B8B8] hover:text-white'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            }`}
          >
            {visible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            <span>{visible ? 'Hide' : 'Show'}</span>
          </button>
        )}
        {onEditSection && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditSection(sectionKey);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
            <span>Edit</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const StitchHomeView: React.FC<StitchHomeViewProps> = ({
  editorMode = false,
  overrideContent,
  onEditSection,
  onToggleSectionVisibility,
  onOpenContentTab,
  onNavigateEditorPage,
}) => {
  const { navigate, setSelectedPlan } = useRouter();
  const { user, profile, waiverAgreement, isDemoOverride } = useAuth();
  const { policies, businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const shouldReduceMotion = useReducedMotion();
  const {
    effectivePlans,
    loading: plansLoading,
    error: plansError,
  } = useManagedMembershipPlans({ onlyPublicVisible: true });

  const content = overrideContent || activeContent;
  const vis = content.sectionVisibility;
  const s = content.sections;
  const globalBehaviour = content.globalSettings.behaviour;
  const globalFeatures = globalBehaviour.features;

  // Enquiry Form State (Section 14)
  const [enqName, setEnqName] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqPlanKey, setEnqPlanKey] = useState('');
  const [enqMessage, setEnqMessage] = useState('');
  const [enqSubmitting, setEnqSubmitting] = useState(false);
  const enqSubmitLockRef = useRef(false);
  const [enqError, setEnqError] = useState('');
  const [enqSubmittedId, setEnqSubmittedId] = useState<string | null>(null);

  const [facilitiesExpanded, setFacilitiesExpanded] = useState(false);
  const [timetableTab, setTimetableTab] = useState<'hours' | 'classes'>('hours');
  const [timetableSelectedDay, setTimetableSelectedDay] =
    useState<ScheduleSession['day']>('Monday');
  const activeTimetableSessions = useMemo(
    () => SAMPLE_SCHEDULE_SESSIONS.filter((sess) => sess.day === timetableSelectedDay),
    [timetableSelectedDay]
  );

  const [openFaqIds, setOpenFaqIds] = useState<string[]>([]);
  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };
  const trainingCarouselRef = useRef<TrainingProgramsCarouselHandle>(null);
  const membershipCarouselRef = useRef<HTMLDivElement>(null);
  const benefitsCarouselRef = useRef<HTMLDivElement>(null);

  // About section 4-photo crossfade showcase
  const aboutSlides = useMemo(() => {
    const primaryUrl = resolveWebsiteAssetUrl(s.about.imageUrl);
    const candidates = [
      {
        src: primaryUrl,
        alt: s.about.imageAlt || 'Training in GYM REVOLUTION',
      },
      {
        src: resolveWebsiteAssetUrl('/src/assets/images/program_strength_1795614767588.jpg'),
        alt: 'Heavy barbell squat training at GYM REVOLUTION',
      },
      {
        src: resolveWebsiteAssetUrl('/src/assets/images/facility_personal_training.jpg'),
        alt: 'Personal coaching session at GYM REVOLUTION',
      },
      {
        src: resolveWebsiteAssetUrl('/src/assets/images/muscle_building_floor_1795623790016.jpg'),
        alt: 'Focused strength workout on the gym floor at GYM REVOLUTION',
      },
      {
        src: resolveWebsiteAssetUrl('/src/assets/images/hero_gym_floor_1795614767619.jpg'),
        alt: 'Power racks and strength floor at GYM REVOLUTION',
      },
    ];
    const seen = new Set<string>();
    const unique: { src: string; alt: string }[] = [];
    for (const item of candidates) {
      if (item.src && !seen.has(item.src)) {
        seen.add(item.src);
        unique.push(item);
      }
      if (unique.length === 4) break;
    }
    return unique;
  }, [s.about.imageUrl, s.about.imageAlt]);

  const [aboutSlideIdx, setAboutSlideIdx] = useState(0);
  const [aboutSlidePaused, setAboutSlidePaused] = useState(false);
  const aboutSectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress: aboutScrollProgress } = useScroll({
    target: aboutSectionRef,
    offset: ['start end', 'end start'],
  });
  const aboutPhotoParallaxY = useTransform(aboutScrollProgress, [0, 1], [32, -32]);

  React.useEffect(() => {
    if (editorMode || shouldReduceMotion || aboutSlidePaused || aboutSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setAboutSlideIdx((prev) => (prev + 1) % aboutSlides.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [editorMode, shouldReduceMotion, aboutSlidePaused, aboutSlides.length]);

  // Hero Option 1: Cinematic full-bleed 3-photo crossfade
  const heroSlides = useMemo(() => {
    const primaryUrl = resolveWebsiteAssetUrl(s.hero.backgroundImageUrl);
    const candidates = [
      {
        src: primaryUrl,
        alt: s.hero.backgroundImageAlt || 'Gym Revolution training environment',
      },
      {
        src: resolveWebsiteAssetUrl('/src/assets/images/hero_gym_floor_1795614767619.jpg'),
        alt: 'Gym Revolution strength floor with heavy racks',
      },
      {
        src: resolveWebsiteAssetUrl('/src/assets/images/facility_strength_machines.jpg'),
        alt: 'Gym Revolution commercial strength machines',
      },
      {
        src: resolveWebsiteAssetUrl('/src/assets/images/facility_cardio_zone.jpg'),
        alt: 'Gym Revolution cardio zone at evening',
      },
    ];
    const seen = new Set<string>();
    const unique: { src: string; alt: string }[] = [];
    for (const item of candidates) {
      if (item.src && !seen.has(item.src)) {
        seen.add(item.src);
        unique.push(item);
      }
      if (unique.length === 3) break;
    }
    return unique;
  }, [s.hero.backgroundImageUrl, s.hero.backgroundImageAlt]);

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);

  React.useEffect(() => {
    if (editorMode || shouldReduceMotion || heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [editorMode, shouldReduceMotion, heroSlides.length]);
  const scrollCarousel = (ref: React.RefObject<HTMLDivElement | null>, direction: 'left' | 'right') => {
    const el = ref.current;
    if (!el) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const styles = window.getComputedStyle(el);
    const gap = parseFloat(styles.columnGap || styles.gap || '24') || 24;
    const step = firstCard ? firstCard.offsetWidth + gap : 380;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;

    if (maxScrollLeft <= 4) return;

    if (direction === 'right') {
      if (el.scrollLeft >= maxScrollLeft - 8) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: step, behavior: 'smooth' });
      }
    } else if (el.scrollLeft <= 8) {
      el.scrollTo({ left: maxScrollLeft, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: -step, behavior: 'smooth' });
    }
  };

  React.useEffect(() => {
    if (profile) {
      setEnqName((prev) => prev || profile.displayName || '');
      setEnqEmail((prev) => prev || profile.email || '');
      setEnqPhone((prev) => prev || profile.phone || '');
    }
  }, [profile]);

  // Gallery Lightbox State (Section 11)
  const [activeGalleryItem, setActiveGalleryItem] = useState<WebsiteGalleryItem | null>(null);

  // Dynamic membership plan options strictly retrieved from live Firestore records
  const enquiryPlanOptions = useMemo(() => {
    return effectivePlans.map((p) => ({
      key: p.id,
      planId: p.id,
      planName: p.tierName,
      priceDisplay: p.priceDisplay,
      durationLabel: p.durationLabel,
      label: `${p.tierName} (${p.priceDisplay}${p.durationLabel ? ` · ${p.durationLabel}` : ''})`,
    }));
  }, [effectivePlans]);

  const selectedEnquiryOption = useMemo(() => {
    if (enquiryPlanOptions.length === 0) return null;
    return (
      enquiryPlanOptions.find((opt) => opt.key === enqPlanKey) ||
      enquiryPlanOptions[0]
    );
  }, [enquiryPlanOptions, enqPlanKey]);

  const homePrograms = useMemo(() => {
    const visible = content.programs.filter((p) => p.visible !== false);
    const featured = visible.filter((p) => p.featuredOnHome !== false);
    return featured.length > 0 ? featured : visible;
  }, [content.programs]);

  const liveGalleryItems = useMemo(
    () => content.galleryItems.filter((g) => g.visible !== false && Boolean(g.mediaUrl)),
    [content.galleryItems]
  );

  const liveTestimonials = useMemo(
    () => content.testimonials.filter((t) => t.status === 'published' && t.visible !== false),
    [content.testimonials]
  );

  const navigateActionLink = (link?: string) => {
    const target = (link || '').trim();
    if (!target) return;
    if (target.startsWith('#')) {
      scrollToSectionById(target.slice(1));
      return;
    }
    if (editorMode || onNavigateEditorPage) {
      const supportedPreviewRoutes = ['/', '/about', '/programs', '/membership', '/schedule', '/gallery', '/contact'];
      if (supportedPreviewRoutes.includes(target)) {
        onNavigateEditorPage?.(target);
      }
      return;
    }
    if (target.startsWith('http://') || target.startsWith('https://')) {
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    navigate(target);
  };

  const handleJoinPlan = (planId: string) => {
    if (editorMode) {
      onOpenContentTab?.('plans');
      return;
    }
    const plan = effectivePlans.find((p) => p.id === planId);
    if (plan) {
      setSelectedPlan({
        id: plan.id,
        tierName: plan.tierName,
        durationLabel: plan.durationLabel,
        priceDisplay: plan.priceDisplay,
        amountInr: plan.amountInr,
        peopleCovered: plan.peopleCovered,
        billingNote: plan.billingNote,
      });
    }

    if (!user && !isDemoOverride) {
      navigate('/signup?redirect=/membership');
      return;
    }
    navigate('/membership');
  };

  const handleEnquirySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (editorMode) {
      setEnqError('');
      setEnqSubmittedId('editor_preview');
      return;
    }
    if (enqSubmitting || enqSubmitLockRef.current) return;

    const cleanName = enqName.trim();
    const cleanEmail = enqEmail.trim();
    const cleanPhone = enqPhone.trim();
    const cleanMsg = enqMessage.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      setEnqError('Please enter your full name.');
      return;
    }
    if (cleanPhone.length < 7 || phoneDigits.length < 7) {
      setEnqError('Please enter a valid contact phone number.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEnqError('Please enter a valid email address.');
      return;
    }

    setEnqError('');
    enqSubmitLockRef.current = true;
    setEnqSubmitting(true);
    const enquiryId = `enq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const interestText = selectedEnquiryOption
      ? selectedEnquiryOption.label
      : 'General Membership Enquiry';

    const payload: Record<string, unknown> = {
      enquiryId,
      name: cleanName.slice(0, 80),
      phone: cleanPhone.slice(0, 24),
      interest: interestText.slice(0, 120),
      source: 'Homepage Enquiry Form',
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanEmail) {
      payload.email = cleanEmail.slice(0, 160);
    }
    if (selectedEnquiryOption?.planId) {
      payload.interestedPlanId = selectedEnquiryOption.planId.slice(0, 64);
    }
    if (cleanMsg) {
      payload.message = cleanMsg.slice(0, 600);
    }

    try {
      await setDoc(doc(db, 'enquiries', enquiryId), payload);
      setEnqSubmittedId(enquiryId);
      setEnqName('');
      setEnqEmail('');
      setEnqPhone('');
      setEnqMessage('');
    } catch (err) {
      console.error('Error submitting enquiry:', err);
      setEnqError('Unable to submit right now. Please call or WhatsApp our front desk.');
    } finally {
      enqSubmitLockRef.current = false;
      setEnqSubmitting(false);
    }
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const hash = anchor.getAttribute('href')?.slice(1);
    if (!hash) return;
    e.preventDefault();
    scrollToSectionById(hash);
  };

  const sectionDimClass = (key: WebsiteSectionKey) =>
    editorMode && !vis[key] ? 'opacity-45 ring-2 ring-inset ring-[#DC2626]/60' : '';

  const showTestimonialsSection =
    editorMode || (vis.testimonials && globalFeatures.showTestimonialsPublic && liveTestimonials.length > 0);
  const showGallerySection =
    editorMode || (vis.gallery && globalFeatures.showGalleryPublic && liveGalleryItems.length > 0);

  return (
    <div
      onClick={handleContainerClick}
      className={`stitch-home w-full ${
        editorMode ? 'pt-0' : 'pt-20'
      } bg-surface-container-lowest text-on-surface font-body-md text-body-md antialiased selection:bg-tertiary-container selection:text-tertiary min-h-screen`}
    >
      <GymIntroPreloader heroImageSrc={heroSlides[0]?.src || ''} disabled={editorMode} />
      <div className="flex flex-col w-full">
        {/* SECTION 1: HERO — Option 1: Cinematic Full-Bleed */}
        {(editorMode || vis.hero) && (
          <section
            className={`relative w-full min-h-[84vh] md:min-h-[92vh] flex items-center justify-center overflow-hidden bg-[#090909] scroll-mt-20 ${sectionDimClass(
              'hero'
            )}`}
            id="hero"
          >
            <EditorSectionChrome
              sectionKey="hero"
              label="Hero Banner"
              visible={vis.hero}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />

            {/* Full-bleed crossfading gym photography with slow Ken Burns breathing zoom */}
            <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
              {heroSlides.map((slide, idx) => {
                const isActive = idx === heroSlideIdx % heroSlides.length;
                return (
                  <img
                    key={slide.src}
                    src={slide.src}
                    alt={slide.alt}
                    aria-hidden={!isActive}
                    className={`absolute inset-0 h-full w-full object-cover object-center brightness-[0.72] contrast-[1.08] transition-[opacity,transform] duration-[1800ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.06]'
                    }`}
                  />
                );
              })}

              {/* Directional dark scrim ONLY behind left headline so the right gym floor shines */}
              <div className="absolute inset-0 bg-gradient-to-r from-[#090909]/95 via-[#090909]/62 to-[#090909]/18" />
              {/* Top navbar legibility & bottom section blend */}
              <div className="absolute inset-0 bg-gradient-to-b from-[#090909]/70 via-transparent to-[#0E0E0E]" />
              {/* Subtle athletic crimson atmospheric rim glow on the right */}
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_48%_60%_at_78%_34%,rgba(220,38,38,0.22),transparent_72%)]" />
            </div>

            <div className="relative z-20 max-w-[1440px] w-full mx-auto px-4 sm:px-gutter-mobile lg:px-margin pt-8 sm:pt-14 pb-8 sm:pb-12 flex flex-col justify-between min-h-[78vh] sm:min-h-[86vh]">
              {/* Main Focal Headline Block */}
              <div className="my-auto max-w-4xl py-6 sm:py-10">
                <motion.div
                  initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex items-center gap-2.5 sm:gap-3 mb-3 sm:mb-5"
                >
                  <span className="h-[2px] w-7 sm:w-10 bg-[#DC2626]" aria-hidden="true" />
                  <span className="text-[#EF4444] font-bold text-[11px] sm:text-xs md:text-sm tracking-[0.26em] uppercase">
                    {s.hero.eyebrow}
                  </span>
                </motion.div>

                <motion.h1
                  initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="font-display-hero uppercase tracking-tight text-white text-[42px] leading-[0.95] sm:text-[62px] md:text-[78px] lg:text-[92px] drop-shadow-[0_10px_34px_rgba(0,0,0,0.65)] mb-4 sm:mb-6"
                >
                  <span className="block">{s.hero.headlineLine1}</span>
                  <span className="block">
                    <span>{s.hero.headlineLine2} </span>
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#EF4444] via-[#DC2626] to-[#FF6B6B]">
                      {s.hero.headlineHighlight}
                    </span>
                  </span>
                </motion.h1>

                <motion.p
                  initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="font-body-md text-xs sm:text-base md:text-lg text-[#D4D4D8] max-w-xl leading-relaxed mb-6 sm:mb-9"
                >
                  {s.hero.subtitle}
                </motion.p>

                <motion.div
                  initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-wrap items-center gap-3 sm:gap-4"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!editorMode && s.hero.primaryCtaLink === '/signup') {
                        navigate(user || isDemoOverride ? '/membership' : '/signup?redirect=/membership');
                        return;
                      }
                      navigateActionLink(s.hero.primaryCtaLink || '/signup?redirect=/membership');
                    }}
                    className="inline-flex items-center justify-center gap-2 bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-label-md text-xs sm:text-label-md uppercase px-5 sm:px-8 py-3 sm:py-4 rounded-lg tracking-[0.16em] transition-all duration-200 shadow-[0_14px_34px_-12px_rgba(220,38,38,0.75)] group cursor-pointer"
                  >
                    <span>{s.hero.primaryCtaLabel}</span>
                    <span
                      aria-hidden="true"
                      className="material-symbols-outlined text-[16px] sm:text-[18px] transition-transform duration-200 group-hover:translate-x-1"
                    >
                      arrow_forward
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateActionLink(s.hero.secondaryCtaLink || '#facilities')}
                    className="inline-flex items-center justify-center bg-black/45 hover:bg-white text-white hover:text-[#0A0A0A] font-label-md text-xs sm:text-label-md uppercase px-5 sm:px-8 py-3 sm:py-4 rounded-lg tracking-[0.16em] transition-all duration-200 border border-white/25 hover:border-white cursor-pointer"
                  >
                    {s.hero.secondaryCtaLabel}
                  </button>
                </motion.div>
              </div>

              {/* Bottom Open Editorial Strip + Scroll Cue & Slide Indicators */}
              <motion.div
                initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-end justify-between gap-8"
              >
                <div className="flex-1 grid grid-cols-3 gap-4 sm:gap-8 lg:gap-12 items-start">
                  {s.hero.standards.map((std) => {
                    const iconName =
                      /cardio/i.test(std.title)
                        ? 'directions_run'
                        : /strength/i.test(std.title)
                        ? 'fitness_center'
                        : /community/i.test(std.title)
                        ? 'groups'
                        : std.icon || 'verified';
                    const targetAnchor = /community/i.test(std.title) ? '#classes' : '#facilities';
                    return (
                      <button
                        key={std.id}
                        type="button"
                        onClick={() => navigateActionLink(targetAnchor)}
                        className="group relative flex flex-col items-center sm:items-start justify-start border-t border-white/[0.15] pt-3.5 sm:pt-4 text-center sm:text-left transition-colors duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#DC2626]"
                      >
                        {/* Animated crimson accent bar along top hairline */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-px left-0 h-[2px] w-7 sm:w-10 bg-[#DC2626] transition-all duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:w-full"
                        />

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
                          <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5">
                            <span
                              aria-hidden="true"
                              className="material-symbols-outlined text-[18px] sm:text-[20px] text-[#EF4444] transition-transform duration-300 group-hover:scale-110"
                            >
                              {iconName}
                            </span>
                            <span className="font-headline-sm text-[11px] sm:text-[15px] uppercase text-white tracking-[0.08em] font-bold">
                              {std.title}
                            </span>
                          </div>
                          <span
                            aria-hidden="true"
                            className="hidden sm:inline-flex material-symbols-outlined text-[15px] text-white/0 group-hover:text-[#EF4444] transition-all duration-300 -translate-x-1 group-hover:translate-x-0"
                          >
                            north_east
                          </span>
                        </div>

                        <p className="font-body-sm text-[12px] text-[#A3A3A3] group-hover:text-[#D4D4D8] hidden sm:block leading-snug mt-1.5 max-w-[260px] transition-colors duration-300">
                          {std.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop slide dots + animated scroll indicator */}
                <div className="hidden lg:flex flex-col items-center gap-3 shrink-0 pb-1">
                  {heroSlides.length > 1 && (
                    <div className="flex flex-col gap-1.5" role="tablist" aria-label="Hero background photos">
                      {heroSlides.map((slide, idx) => {
                        const isActive = idx === heroSlideIdx % heroSlides.length;
                        return (
                          <button
                            key={slide.src}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={`Show hero image ${idx + 1}`}
                            onClick={() => setHeroSlideIdx(idx)}
                            className={`w-1.5 rounded-[999px] transition-all duration-300 cursor-pointer ${
                              isActive ? 'h-6 bg-[#DC2626]' : 'h-2 bg-white/30 hover:bg-white/60'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => scrollToSectionById('about')}
                    aria-label="Scroll to next section"
                    className="inline-flex flex-col items-center gap-1 text-[9px] font-bold uppercase tracking-[0.22em] text-white/60 hover:text-white transition-colors cursor-pointer"
                  >
                    <motion.span
                      aria-hidden="true"
                      animate={shouldReduceMotion ? undefined : { y: [0, 5, 0] }}
                      transition={
                        shouldReduceMotion
                          ? undefined
                          : { duration: 1.5, repeat: Infinity, ease: 'easeInOut' }
                      }
                      className="material-symbols-outlined text-[18px] text-[#DC2626]"
                    >
                      south
                    </motion.span>
                  </button>
                </div>
              </motion.div>
            </div>
          </section>
        )}

        {/* SECTION 2: ABOUT US */}
        {(editorMode || vis.about) && (
          <section
            ref={aboutSectionRef}
            className={`w-full bg-[#0E0E0E] py-24 relative overflow-x-clip border-t border-white/[0.07] scroll-mt-20 ${sectionDimClass(
              'about'
            )}`}
            id="about"
          >
            {/* Subtle top-edge crimson ambient glow giving depth transitioning out of Hero */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_55%_100%_at_50%_0%,rgba(220,38,38,0.12),transparent_72%)]"
            />
            <EditorSectionChrome
              sectionKey="about"
              label="About Section"
              visible={vis.about}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />
            <div className="relative z-10 max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <motion.div
                initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.25, margin: '-20px 0px -24px 0px' }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="flex items-center gap-space-sm mb-4">
                  <span className="h-[2px] w-7 bg-[#DC2626]" aria-hidden="true" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.22em] text-[#DC2626]">
                    {s.about.eyebrow}
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight mb-16 max-w-3xl">
                  {s.about.title}
                </h2>
              </motion.div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
                {/* Left Photo Showcase — scroll-in + subtle parallax drift */}
                <motion.div
                  initial={
                    editorMode || shouldReduceMotion
                      ? false
                      : { opacity: 0, x: -36, y: 24, scale: 0.96 }
                  }
                  whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                  viewport={{ once: false, amount: 0.16, margin: '-24px 0px -24px 0px' }}
                  transition={{ duration: 0.68, ease: [0.22, 1, 0.36, 1] }}
                  className="lg:col-span-6 relative"
                >
                  <motion.div
                    style={
                      editorMode || shouldReduceMotion ? undefined : { y: aboutPhotoParallaxY }
                    }
                    className="relative will-change-transform"
                  >
                    <div
                      onMouseEnter={() => setAboutSlidePaused(true)}
                      onMouseLeave={() => setAboutSlidePaused(false)}
                      onFocusCapture={() => setAboutSlidePaused(true)}
                      onBlurCapture={() => setAboutSlidePaused(false)}
                      className="relative w-full aspect-[4/5] rounded-xl overflow-hidden bg-surface-container border border-white/[0.08] shadow-2xl group"
                    >
                      {aboutSlides.map((slide, idx) => {
                        const isActive = idx === aboutSlideIdx % aboutSlides.length;
                        return (
                          <img
                            key={slide.src}
                            alt={slide.alt}
                            src={slide.src}
                            aria-hidden={!isActive}
                            decoding="async"
                            className={`absolute inset-0 w-full h-full object-cover object-center grayscale contrast-[1.18] brightness-[0.9] transition-[opacity,transform] duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                              isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.05]'
                            }`}
                          />
                        );
                      })}
                      <div className="relative z-10 h-full w-full flex flex-col justify-end">
                        <div className="p-space-lg bg-gradient-to-t from-primary-container via-primary-container/80 to-transparent flex items-end justify-between gap-4">
                          <div>
                            <p className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                              {s.about.imageBadgeLabel}
                            </p>
                            <p className="font-headline-sm text-headline-sm uppercase text-white mt-1">
                              {s.about.imageBadgeTitle}
                            </p>
                          </div>
                          {aboutSlides.length > 1 && (
                            <div
                              className="flex items-center gap-1.5 shrink-0 pb-1"
                              role="tablist"
                              aria-label="About gym photos"
                            >
                              {aboutSlides.map((slide, idx) => {
                                const isActive = idx === aboutSlideIdx % aboutSlides.length;
                                return (
                                  <button
                                    key={slide.src}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    aria-label={`Show photo ${idx + 1}`}
                                    onClick={() => setAboutSlideIdx(idx)}
                                    className={`h-1.5 rounded-[999px] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                                      isActive
                                        ? 'w-6 bg-[#DC2626]'
                                        : 'w-2 bg-white/35 hover:bg-white/70'
                                    }`}
                                  />
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="absolute -bottom-6 -right-6 w-32 h-32 bg-[#DC2626]/12 -z-10 rounded-xl hidden md:block" />
                  </motion.div>
                </motion.div>

                {/* Right Narrative & Cascading Pillar Cards */}
                <div className="lg:col-span-6 flex flex-col justify-center">
                  <motion.div
                    initial={editorMode || shouldReduceMotion ? false : { opacity: 0, x: 28, y: 16 }}
                    whileInView={{ opacity: 1, x: 0, y: 0 }}
                    viewport={{ once: false, amount: 0.2, margin: '-20px 0px -24px 0px' }}
                    transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-6 text-on-surface mb-12"
                  >
                    <p className="font-body-xl text-body-lg md:text-body-xl text-white font-normal leading-relaxed">
                      {s.about.paragraph1}
                    </p>
                    <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                      {s.about.paragraph2}
                    </p>
                    {(s.about.calloutTitle || s.about.calloutBody) && (
                      <div className="p-space-md rounded-lg bg-[#161515] border border-white/[0.06] border-l-4 border-l-[#DC2626] text-white">
                        <p className="font-headline-sm text-headline-sm uppercase tracking-wide">
                          {s.about.calloutTitle}
                        </p>
                        <p className="font-body-md text-body-md text-[#C4C7C7] mt-1">
                          {s.about.calloutBody}
                        </p>
                      </div>
                    )}
                  </motion.div>

                  <div className="grid grid-cols-1 gap-4">
                    {s.about.pillars.map((pillar, idx) => (
                      <motion.div
                        key={pillar.id}
                        initial={
                          editorMode || shouldReduceMotion ? false : { opacity: 0, x: 28, y: 16 }
                        }
                        whileInView={{ opacity: 1, x: 0, y: 0 }}
                        viewport={{ once: false, amount: 0.2, margin: '-16px 0px -20px 0px' }}
                        transition={{
                          duration: 0.52,
                          delay: shouldReduceMotion ? 0 : idx * 0.08,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="bg-[#161515]/90 border border-white/[0.07] rounded-xl p-space-lg flex items-start gap-space-md transition-colors duration-200 hover:bg-[#1C1A1A] hover:border-[#DC2626]/35"
                      >
                        <div className="w-10 h-10 rounded-lg bg-[#0B0B0B] border border-white/[0.08] flex items-center justify-center shrink-0 text-white">
                          <span className="material-symbols-outlined text-[20px] text-[#DC2626]">
                            {pillar.icon || 'bolt'}
                          </span>
                        </div>
                        <div>
                          <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-1">
                            {pillar.title}
                          </h3>
                          <p className="font-body-sm text-body-sm text-[#B8B8B8]">
                            {pillar.description}
                          </p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 3: FACILITIES AND EQUIPMENT */}
        {(editorMode || vis.facilities) && (
          <section
            className={`w-full bg-primary-container relative scroll-mt-20 ${sectionDimClass(
              'facilities'
            )}`}
            id="facilities"
          >
            <EditorSectionChrome
              sectionKey="facilities"
              label="Facilities & Equipment"
              visible={vis.facilities}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />
            <FacilitiesCardDeck
              items={s.facilities.items}
              eyebrow={s.facilities.eyebrow}
              title={s.facilities.title}
              subtitle={s.facilities.subtitle}
              disclaimerText={s.facilities.disclaimerText}
              ctaLabel={s.facilities.ctaLabel}
              onCtaClick={() => navigateActionLink(s.facilities.ctaLink || '#contact')}
              editorMode={editorMode}
            />
          </section>
        )}

        {/* SECTION 4: TRAINING SERVICES */}
        {(editorMode || vis.training) && (
          <section
            className={`w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'training'
            )}`}
            id="training"
          >
            <EditorSectionChrome
              sectionKey="training"
              label="Training Programs"
              visible={vis.training}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
              extraButton={
                onOpenContentTab
                  ? { label: 'Manage Programs', onClick: () => onOpenContentTab('programs') }
                  : undefined
              }
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <motion.div
                initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 26 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.25, margin: '-20px 0px -24px 0px' }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-12"
              >
                <div>
                  <div className="flex items-center gap-space-sm mb-3">
                    <span className="h-[2px] w-7 bg-[#DC2626]" aria-hidden="true" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ {s.training.eyebrow} ]
                    </span>
                  </div>
                  <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                    {s.training.title}
                  </h2>
                  <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                    {s.training.subtitle}
                  </p>
                </div>
                {homePrograms.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => trainingCarouselRef.current?.prev()}
                      aria-label="Scroll left"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container text-white hover:border-[#DC2626] hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => trainingCarouselRef.current?.next()}
                      aria-label="Scroll right"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container text-white hover:border-[#DC2626] hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                    </button>
                  </div>
                )}
              </motion.div>

              {homePrograms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant/40 bg-surface-container p-8 text-center space-y-3">
                  <p className="font-headline-sm text-headline-sm uppercase text-white">
                    {editorMode
                      ? 'No Visible Training Programs Selected for Homepage'
                      : 'Training Programs Being Updated'}
                  </p>
                  <p className="font-body-sm text-body-sm text-on-surface-variant max-w-lg mx-auto">
                    {editorMode
                      ? 'Add or enable training programs inside Website Management → Programs to display cards here.'
                      : 'Check the Programs page or contact the front desk for current floor coaching tracks.'}
                  </p>
                  {editorMode && onOpenContentTab && (
                    <button
                      type="button"
                      onClick={() => onOpenContentTab('programs')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold uppercase text-white cursor-pointer"
                    >
                      Open Programs Manager
                    </button>
                  )}
                </div>
              ) : (
                <motion.div
                  initial={
                    editorMode || shouldReduceMotion
                      ? false
                      : { opacity: 0, y: 32, scale: 0.985 }
                  }
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: false, amount: 0.14, margin: '-20px 0px -24px 0px' }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                >
                  <TrainingProgramsCarousel
                    ref={trainingCarouselRef}
                    programs={homePrograms}
                    editorMode={editorMode}
                    intervalMs={2000}
                  />
                </motion.div>
              )}

              <div className="mt-20 pt-16 border-t border-outline-variant/30">
                <motion.div
                  initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: false, amount: 0.25, margin: '-20px 0px -24px 0px' }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-12"
                >
                  <div>
                    <div className="flex items-center gap-space-sm mb-2">
                      <span className="h-[2px] w-7 bg-[#DC2626]" aria-hidden="true" />
                      <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                        [ {s.training.highlightsEyebrow} ]
                      </span>
                    </div>
                    <h3 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg uppercase text-white tracking-tight">
                      {s.training.highlightsTitle}
                    </h3>
                    <p className="font-body-md text-body-md text-on-surface-variant mt-1 max-w-xl">
                      {s.training.highlightsSubtitle}
                    </p>
                  </div>
                </motion.div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
                  {s.training.highlights.map((hl, idx) => (
                    <motion.div
                      key={hl.id}
                      initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 26 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: false, amount: 0.16, margin: '-16px 0px -24px 0px' }}
                      transition={{
                        duration: 0.52,
                        delay: shouldReduceMotion ? 0 : idx * 0.07,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="bg-surface-container/40 rounded-xl p-space-md border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container hover:border-[#DC2626]/35 transition-colors"
                    >
                      <div>
                        <div className="w-9 h-9 rounded bg-primary-container flex items-center justify-center shrink-0 mb-4 text-[#DC2626]">
                          <span className="material-symbols-outlined text-[20px]">
                            {hl.icon || 'check_circle'}
                          </span>
                        </div>
                        <h4 className="font-headline-sm text-headline-sm uppercase text-white mb-2">
                          {hl.title}
                        </h4>
                        <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                          {hl.description}
                        </p>
                      </div>
                      <div className="pt-4 mt-4 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                        <span>{hl.tag}</span>
                        <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                          check
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>

              <motion.div
                initial={
                  editorMode || shouldReduceMotion ? false : { opacity: 0, y: 22, scale: 0.985 }
                }
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: false, amount: 0.2, margin: '-16px 0px -20px 0px' }}
                transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
                className="mt-16 bg-gradient-to-r from-primary-container via-surface-container to-primary-container border border-outline-variant/30 rounded-xl p-space-lg flex flex-col md:flex-row items-center justify-between gap-space-md shadow-xl text-center md:text-left"
              >
                <div className="flex items-center gap-space-md">
                  <div className="w-10 h-10 rounded-lg bg-[#DC2626]/10 flex items-center justify-center shrink-0 text-[#DC2626] mx-auto md:mx-0">
                    <span className="material-symbols-outlined text-[24px]">fitness_center</span>
                  </div>
                  <div>
                    <p className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                      {s.training.philosophyEyebrow}
                    </p>
                    <h3 className="font-headline-md text-headline-md uppercase tracking-wide text-white mt-0.5">
                      {s.training.philosophyQuote}
                    </h3>
                  </div>
                </div>
                <div className="shrink-0">
                  <span className="inline-block px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant/40 text-[10px] font-label-sm uppercase tracking-wider text-on-surface-variant">
                    {s.training.philosophyBadge}
                  </span>
                </div>
              </motion.div>
            </div>
          </section>
        )}

        {/* SECTION 5: TRAINERS */}
        {(editorMode || vis.trainers) && (
          <section
            className={`w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'trainers'
            )}`}
            id="trainers"
          >
            <EditorSectionChrome
              sectionKey="trainers"
              label="Coaching Staff"
              visible={vis.trainers}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="mb-16 flex flex-col md:flex-row md:items-end justify-between gap-space-md">
                <div>
                  <div className="flex items-center gap-space-sm mb-3">
                    <span className="w-2 h-2 bg-[#DC2626]" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ {s.trainers.eyebrow} ]
                    </span>
                  </div>
                  <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                    {s.trainers.title}
                  </h2>
                  <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                    {s.trainers.subtitle}
                  </p>
                </div>
                {s.trainers.badgeText && (
                  <div className="inline-flex items-center gap-space-xs px-3 py-1.5 rounded bg-surface-container border border-outline-variant/30 text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
                    <span className="material-symbols-outlined text-[16px] text-[#DC2626]">
                      verified_user
                    </span>
                    <span>{s.trainers.badgeText}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                {s.trainers.items.map((trainer) => (
                  <div
                    key={trainer.id}
                    className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 flex flex-col justify-between group shadow-xl transition-all duration-200 hover:border-[#DC2626]/70"
                  >
                    <div className="relative w-full aspect-[4/5] bg-surface-container-lowest overflow-hidden">
                      <img
                        alt={trainer.imageAlt || trainer.name}
                        className="w-full h-full object-cover object-top filter grayscale contrast-[1.15] brightness-[0.88] group-hover:scale-105 group-hover:grayscale-0 transition-all duration-300"
                        src={resolveWebsiteAssetUrl(trainer.imageUrl)}
                      />
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-surface-container via-surface-container/60 to-transparent p-3 sm:p-space-md">
                        <span className="font-label-sm text-[10px] sm:text-label-sm uppercase tracking-widest text-[#DC2626] font-bold">
                          {trainer.specialty}
                        </span>
                        <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white mt-0.5 font-bold">
                          {trainer.name}
                        </h3>
                      </div>
                    </div>
                    <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between space-y-2 sm:space-y-4">
                      <div className="space-y-1 sm:space-y-2">
                        <p className="font-label-md text-xs sm:text-label-md text-white uppercase tracking-wide font-bold">
                          {trainer.roleTitle}
                        </p>
                        <p className="font-body-sm text-[11px] sm:text-body-sm text-on-surface-variant italic">
                          {trainer.credentials}
                        </p>
                        <p className="font-body-sm text-[11px] sm:text-body-sm text-on-surface-variant leading-relaxed pt-1 sm:pt-2 line-clamp-2 sm:line-clamp-none">
                          {trainer.bio}
                        </p>
                      </div>
                      <div className="pt-2 sm:pt-4 border-t border-outline-variant/30 flex items-center justify-between text-on-surface-variant font-label-sm text-[10px] sm:text-label-sm uppercase tracking-wider">
                        <span>{trainer.footerTag}</span>
                        <span className="material-symbols-outlined text-[16px] sm:text-[18px] text-[#DC2626]">
                          badge
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* SECTION 6: GROUP CLASSES */}
        {(editorMode || (vis.classes && globalFeatures.showClassSchedulePublic)) && (
          <section
            className={`w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'classes'
            )}`}
            id="classes"
          >
            <EditorSectionChrome
              sectionKey="classes"
              label="Group Classes"
              visible={vis.classes}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
              extraButton={
                onOpenContentTab
                  ? { label: 'Manage Timetable', onClick: () => onOpenContentTab('schedule') }
                  : undefined
              }
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="mb-16">
                <div className="flex items-center gap-space-sm mb-3">
                  <span className="w-2 h-2 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    [ {s.classes.eyebrow} ]
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                  {s.classes.title}
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                  {s.classes.subtitle}
                </p>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
                {s.classes.items.map((cls) => {
                  const fallbackClassImg = /aerobics/i.test(cls.title)
                    ? '/src/assets/images/class_aerobics.jpg'
                    : /yoga/i.test(cls.title)
                    ? '/src/assets/images/yoga_mobility_studio_1795623788299.jpg'
                    : '';
                  const isDeadAidaUrl =
                    typeof cls.imageUrl === 'string' &&
                    cls.imageUrl.includes('googleusercontent.com/aida/');
                  const resolvedClassSrc = isDeadAidaUrl
                    ? resolveWebsiteAssetUrl(fallbackClassImg)
                    : resolveWebsiteAssetUrl(cls.imageUrl) ||
                      resolveWebsiteAssetUrl(fallbackClassImg);
                  const fallbackResolved = resolveWebsiteAssetUrl(fallbackClassImg);

                  return (
                    <div
                      key={cls.id}
                      className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 flex flex-col justify-between group shadow-xl transition-all duration-200 hover:border-[#DC2626]/70 hover:bg-surface-container-high"
                    >
                      <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container-lowest">
                        <img
                          alt={cls.imageAlt || cls.title}
                          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                          src={resolvedClassSrc}
                          onError={(e) => {
                            if (fallbackResolved && e.currentTarget.src !== fallbackResolved) {
                              e.currentTarget.src = fallbackResolved;
                            }
                          }}
                        />
                      </div>
                      <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-1 sm:mb-2">
                            <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold">
                              {cls.title}
                            </h3>
                            <span className="material-symbols-outlined text-[#DC2626] text-[18px] sm:text-[20px]">
                              {cls.icon || 'directions_run'}
                            </span>
                          </div>
                          <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6">
                            {cls.description}
                          </p>
                        </div>
                        <div className="pt-2 sm:pt-4 border-t border-outline-variant/30 flex items-center justify-between">
                          <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                            {cls.footerTag}
                          </span>
                          <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                            north_east
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-16 bg-surface-container/60 border border-outline-variant/30 p-space-lg rounded-xl flex flex-col sm:flex-row items-center justify-between gap-space-md">
                <div className="flex items-center gap-space-md text-on-surface-variant">
                  <span className="material-symbols-outlined text-[#DC2626] text-[22px]">
                    event_available
                  </span>
                  <p className="font-body-sm text-body-sm italic">{s.classes.noticeText}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateActionLink(s.classes.ctaLink || '/schedule')}
                  className="shrink-0 font-label-md text-label-md uppercase text-white hover:text-[#DC2626] transition-colors flex items-center gap-space-xs cursor-pointer"
                >
                  <span>{s.classes.ctaLabel}</span>
                  <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 7: MEMBERSHIP PLANS */}
        {(editorMode || (vis.membership && globalFeatures.showPricingOnPublicSite)) && (
          <section
            className={`w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'membership'
            )}`}
            id="membership"
          >
            <EditorSectionChrome
              sectionKey="membership"
              label="Membership Plans"
              visible={vis.membership}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
              extraButton={
                onOpenContentTab
                  ? { label: 'Manage Plans', onClick: () => onOpenContentTab('plans') }
                  : undefined
              }
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-12">
                <div>
                  <div className="flex items-center gap-space-sm mb-3">
                    <span className="w-2 h-2 bg-[#DC2626]" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ {s.membership.eyebrow} ]
                    </span>
                  </div>
                  <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                    {s.membership.title}
                  </h2>
                  <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-3xl leading-relaxed">
                    {s.membership.subtitle}
                  </p>
                </div>
                {effectivePlans.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => scrollCarousel(membershipCarouselRef, 'left')}
                      aria-label="Previous plans"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container text-white hover:border-[#DC2626] hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollCarousel(membershipCarouselRef, 'right')}
                      aria-label="Next plans"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container text-white hover:border-[#DC2626] hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                    </button>
                  </div>
                )}
              </div>
              {plansLoading && effectivePlans.length === 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="rounded-xl border border-outline-variant/30 bg-surface-container/60 p-6 animate-pulse space-y-4"
                    >
                      <div className="h-4 w-24 bg-surface-container-high rounded" />
                      <div className="h-7 w-48 bg-surface-container-high rounded" />
                      <div className="h-4 w-full bg-surface-container-high rounded" />
                      <div className="h-10 w-32 bg-surface-container-high rounded" />
                      <div className="h-20 w-full bg-surface-container-high rounded" />
                    </div>
                  ))}
                </div>
              ) : plansError && effectivePlans.length === 0 ? (
                <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-8 text-center space-y-3">
                  <p className="font-headline-sm uppercase text-white">Unable to Load Membership Plans</p>
                  <p className="text-xs text-[#FCA5A5] max-w-md mx-auto">{plansError}</p>
                </div>
              ) : effectivePlans.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant/40 bg-surface-container/40 p-10 text-center space-y-3">
                  <p className="font-headline-sm uppercase text-white">No Public Membership Plans Available</p>
                  <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                    Membership tiers are currently being updated by gym management. Please call or WhatsApp our front desk for active rates and enrollment.
                  </p>
                </div>
              ) : (
                <div
                  ref={membershipCarouselRef}
                  className="flex gap-6 overflow-x-auto snap-x snap-mandatory scrollbar-none pt-6 pb-6 px-2 focus:outline-none items-stretch"
                >
                  {effectivePlans.map((plan) => {
                    const isRestricted = isPlanRestrictedByLadiesBatch(plan.id, policies);
                    const isHighlighted = Boolean(plan.highlighted);
                    return (
                      <div
                        key={plan.id}
                        className={`group relative rounded-2xl p-6 sm:p-7 flex flex-col w-[86%] sm:w-[350px] md:w-[360px] lg:w-[calc(33.333%-16px)] shrink-0 snap-start transition-[transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 ${
                          isHighlighted
                            ? 'bg-gradient-to-b from-[#231516] via-[#181414] to-[#121010] border border-[#DC2626]/65 hover:border-[#EF4444] shadow-[0_28px_68px_-24px_rgba(0,0,0,0.96),0_0_44px_-22px_rgba(220,38,38,0.5)]'
                            : 'bg-gradient-to-b from-[#1A1919] via-[#151414] to-[#111010] border border-white/[0.09] hover:border-white/[0.22] shadow-[0_24px_54px_-24px_rgba(0,0,0,0.92)]'
                        }`}
                      >
                        {/* Top subtle hairline accent */}
                        <div
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-x-6 top-0 h-[2px] rounded-[999px] ${
                            isHighlighted
                              ? 'bg-gradient-to-r from-transparent via-[#EF4444] to-transparent'
                              : 'bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-60 group-hover:via-[#DC2626]/60 group-hover:opacity-100 transition-all duration-300'
                          }`}
                        />

                        {/* Subtle ambient crimson glow on highlighted plan */}
                        {isHighlighted && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
                          >
                            <div className="absolute -right-14 -top-14 h-44 w-44 rounded-[999px] bg-[#DC2626]/18 blur-3xl" />
                          </div>
                        )}

                        {plan.topBadge && (
                          <div className="absolute -top-3.5 left-6 z-20 inline-flex items-center gap-1.5 rounded-[999px] bg-[#DC2626] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white shadow-[0_8px_22px_-6px_rgba(220,38,38,0.85)]">
                            <span
                              aria-hidden="true"
                              className="material-symbols-outlined text-[13px]"
                            >
                              star
                            </span>
                            <span>{plan.topBadge}</span>
                          </div>
                        )}

                        <div className="relative z-10 flex flex-1 flex-col">
                          {/* Top metadata row */}
                          <div className="flex items-center justify-between gap-2 mb-4 pt-1">
                            <span
                              className={`font-label-sm text-[10px] uppercase tracking-[0.16em] font-semibold ${
                                isHighlighted ? 'text-[#EF4444]' : 'text-on-surface-variant'
                              }`}
                            >
                              {plan.tierLabel}
                            </span>
                            <span
                              className={`px-2.5 py-1 rounded-[999px] text-[10px] uppercase tracking-[0.1em] font-label-sm border ${
                                isHighlighted
                                  ? 'bg-[#DC2626]/15 text-[#FCA5A5] border-[#DC2626]/40'
                                  : 'bg-[#0E0E0E]/90 text-on-surface-variant border-white/[0.1]'
                              }`}
                            >
                              {plan.termBadge}
                            </span>
                          </div>

                          {/* Plan Title & Description (min-height aligns prices across columns) */}
                          <h3 className="font-headline-md text-[24px] leading-tight uppercase text-white tracking-wide mb-2">
                            {plan.tierName}
                          </h3>
                          <p className="font-body-sm text-[13px] leading-relaxed text-on-surface-variant min-h-[42px] mb-5">
                            {plan.description}
                          </p>

                          {/* Price Display Block */}
                          <div className="mb-6 pb-6 border-b border-white/[0.08] flex items-baseline gap-1.5">
                            <span className="font-headline-xl text-[42px] sm:text-[46px] leading-none text-white font-bold tracking-tight tabular-nums">
                              {plan.priceDisplay}
                            </span>
                            {plan.priceSuffix && (
                              <span className="font-body-sm text-[13px] text-on-surface-variant">
                                {plan.priceSuffix}
                              </span>
                            )}
                          </div>

                          {/* Features List with unified circular check badges */}
                          <ul className="space-y-3 mb-6">
                            {plan.features.map((feat) => (
                              <li
                                key={feat}
                                className={`flex items-start gap-2.5 text-[13px] leading-snug ${
                                  isHighlighted ? 'text-white/95' : 'text-on-surface-variant'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`mt-0.5 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[999px] border ${
                                    isHighlighted
                                      ? 'border-[#DC2626]/60 bg-[#DC2626]/20 text-[#EF4444]'
                                      : 'border-white/[0.12] bg-white/[0.04] text-[#DC2626]'
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[12px] leading-none font-bold">
                                    check
                                  </span>
                                </span>
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>

                          {/* Optional ladies batch / availability note */}
                          {isRestricted ? (
                            <div className="mb-6 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs text-white">
                              <span className="font-bold uppercase tracking-wider text-[#EF4444] block text-[10px]">
                                {policies.ladiesRestriction.title}
                              </span>
                              <span className="text-on-surface-variant">
                                Valid strictly during ({policies.ladiesRestriction.windowLabel}).
                              </span>
                            </div>
                          ) : (
                            plan.availabilityNote && (
                              <div className="mb-6 rounded-xl border border-white/[0.08] bg-[#0D0D0D]/80 px-3.5 py-2.5 text-xs text-on-surface-variant">
                                {plan.availabilityNote}
                              </div>
                            )
                          )}

                          {/* Bottom CTA actions pinned neatly with subtle divider */}
                          <div className="mt-auto pt-5 border-t border-white/[0.07] grid grid-cols-2 gap-2.5">
                            <a
                              className="inline-flex items-center justify-center rounded-lg border border-white/[0.14] bg-white/[0.03] hover:bg-white/[0.08] hover:border-white/35 text-white font-label-md text-[11px] uppercase px-3 py-3 tracking-wider transition-all duration-150 whitespace-nowrap"
                              href="#contact"
                              onClick={() => {
                                if (!editorMode) setEnqPlanKey(plan.id);
                              }}
                            >
                              Enquire Plan
                            </a>
                            <button
                              type="button"
                              onClick={() => handleJoinPlan(plan.id)}
                              className={`inline-flex items-center justify-center rounded-lg font-label-md text-[11px] uppercase px-3 py-3 tracking-wider transition-all duration-150 whitespace-nowrap cursor-pointer ${
                                isHighlighted
                                  ? 'bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white shadow-[0_10px_24px_-10px_rgba(220,38,38,0.75)]'
                                  : 'bg-[#222020] hover:bg-[#DC2626] active:bg-[#B91C1C] text-white border border-white/[0.12] hover:border-[#DC2626]'
                              }`}
                            >
                              Join Now
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="mt-12 bg-surface-container-lowest/80 border border-outline-variant/30 p-space-md rounded-xl flex flex-col sm:flex-row items-center justify-between gap-space-md">
                <div className="flex items-center gap-space-md text-on-surface-variant">
                  <span className="material-symbols-outlined text-[#DC2626] text-[22px] shrink-0">
                    assignment_late
                  </span>
                  <p className="font-body-sm text-body-sm">{s.membership.deskNote}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateActionLink(s.membership.deskCtaLink || '#contact')}
                  className="shrink-0 font-label-md text-label-md uppercase text-white hover:text-[#DC2626] transition-colors flex items-center gap-space-xs cursor-pointer"
                >
                  <span>{s.membership.deskCtaLabel}</span>
                  <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 8: MEMBERSHIP BENEFITS */}
        {(editorMode || vis.benefits) && (
          <section
            className={`w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'benefits'
            )}`}
            id="benefits"
          >
            <EditorSectionChrome
              sectionKey="benefits"
              label="Member Privileges"
              visible={vis.benefits}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-12">
                <div>
                  <div className="flex items-center gap-space-sm mb-3">
                    <span className="w-2 h-2 bg-[#DC2626]" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ {s.benefits.eyebrow} ]
                    </span>
                  </div>
                  <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                    {s.benefits.title}
                  </h2>
                  <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                    {s.benefits.subtitle}
                  </p>
                </div>
                {s.benefits.items.length > 4 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => scrollCarousel(benefitsCarouselRef, 'left')}
                      aria-label="Previous benefits"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container text-white hover:border-[#DC2626] hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollCarousel(benefitsCarouselRef, 'right')}
                      aria-label="Next benefits"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container text-white hover:border-[#DC2626] hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                    </button>
                  </div>
                )}
              </div>
              <div
                ref={benefitsCarouselRef}
                className="flex gap-6 overflow-x-auto snap-x snap-mandatory scrollbar-none pb-4 pt-1 px-1 focus:outline-none items-stretch"
              >
                {s.benefits.items.map((benefit) => (
                  <div
                    key={benefit.id}
                    className="bg-surface-container/60 rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors w-[80%] sm:w-[300px] md:w-[320px] lg:w-[calc(25%-18px)] shrink-0 snap-start"
                  >
                    <div>
                      <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 mb-6 text-[#DC2626]">
                        <span className="material-symbols-outlined text-[22px]">
                          {benefit.icon || 'exercise'}
                        </span>
                      </div>
                      <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-3">
                        {benefit.title}
                      </h3>
                      <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                        {benefit.description}
                      </p>
                    </div>
                    <div className="pt-4 mt-6 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                      <span>{benefit.footerTag}</span>
                      <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                        done
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              {s.benefits.ptNoteTitle && (
                <div className="mt-12 bg-surface-container/40 border border-outline-variant/30 rounded-xl p-space-lg flex flex-col md:flex-row items-start md:items-center gap-space-md">
                  <div className="w-10 h-10 rounded-lg bg-[#DC2626]/10 flex items-center justify-center shrink-0 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[22px]">info</span>
                  </div>
                  <div>
                    <h4 className="font-label-md text-label-md uppercase text-white tracking-wider font-semibold mb-1">
                      {s.benefits.ptNoteTitle}
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                      {s.benefits.ptNoteBody}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION 9: SPECIAL OFFERS (PERIODIC PROMOTIONS) */}
        {(editorMode || vis.offers) && (() => {
          const offerItems = s.offers.items || [];
          const hasFlankingPair = offerItems.length >= 2;
          const leftOffer = hasFlankingPair ? offerItems[0] : offerItems[0] || null;
          const rightOffer = hasFlankingPair ? offerItems[1] : null;
          const extraOffers = hasFlankingPair ? offerItems.slice(2) : [];

          const renderPromoCard = (
            offer: (typeof offerItems)[number],
            variant: 'standard' | 'featured',
            tiltClass = ''
          ) => {
            const isFeatured = variant === 'featured';
            return (
              <div
                key={offer.id}
                className={`relative flex flex-col justify-between rounded-xl border p-6 sm:p-7 overflow-hidden group transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isFeatured
                    ? 'bg-[#1F1B1B] border-[#DC2626]/45 shadow-[0_30px_70px_-24px_rgba(0,0,0,0.92),0_0_40px_-24px_rgba(220,38,38,0.45)] hover:border-[#DC2626]/80'
                    : 'bg-[#1A1919] border-white/10 shadow-[0_28px_65px_-24px_rgba(0,0,0,0.88)] hover:border-white/25'
                } ${tiltClass}`}
              >
                {/* Top hairline accent */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${
                    isFeatured
                      ? 'bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-transparent'
                      : 'bg-gradient-to-r from-white/30 via-[#DC2626]/60 to-transparent'
                  }`}
                />
                {/* Ambient corner glow */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -right-10 -bottom-10 h-36 w-36 rounded-full blur-3xl transition-opacity duration-300 ${
                    isFeatured
                      ? 'bg-[#DC2626]/18 opacity-80 group-hover:opacity-100'
                      : 'bg-[#DC2626]/10 opacity-60 group-hover:opacity-100'
                  }`}
                />

                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] uppercase font-label-sm tracking-wider border ${
                        isFeatured
                          ? 'bg-[#DC2626]/15 text-[#EF4444] border-[#DC2626]/40'
                          : 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/25'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
                      {offer.badge}
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider shrink-0">
                      {offer.durationBadge}
                    </span>
                  </div>

                  <h3 className="font-headline-md text-headline-sm sm:text-headline-md uppercase text-white tracking-wide mb-2 leading-tight">
                    {offer.title}
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mb-5 leading-relaxed">
                    {offer.description}
                  </p>

                  <div className="mb-5 pb-5 border-b border-outline-variant/30 flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
                    <span className="font-headline-xl text-3xl sm:text-[42px] leading-none text-white font-bold tracking-tight">
                      {offer.priceDisplay}
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      {offer.priceSuffix}
                    </span>
                  </div>

                  <ul className="space-y-2.5 mb-7 font-body-sm text-body-sm text-on-surface-variant">
                    {offer.features.map((feat, fIdx) => (
                      <li key={fIdx} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="material-symbols-outlined text-[#DC2626] text-[16px] mt-0.5 shrink-0"
                        >
                          done_all
                        </span>
                        <span className="leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => navigateActionLink(offer.ctaLink || '#contact')}
                  className={`relative z-10 w-full inline-flex items-center justify-center gap-2 font-label-md text-label-md uppercase py-3 rounded-lg tracking-wider transition-all duration-150 cursor-pointer ${
                    isFeatured
                      ? 'bg-[#DC2626] hover:bg-[#EF4444] text-white shadow-[0_10px_24px_-10px_rgba(220,38,38,0.65)]'
                      : 'bg-[#0E0E0E] hover:bg-[#DC2626] text-white border border-white/15 hover:border-[#DC2626]'
                  }`}
                >
                  <span>{offer.ctaLabel}</span>
                  <span aria-hidden="true" className="material-symbols-outlined text-[16px] transition-transform duration-150 group-hover:translate-x-0.5">
                    arrow_forward
                  </span>
                </button>
              </div>
            );
          };

          return (
            <section
              className={`w-full bg-primary-container py-24 lg:py-28 lg:pb-36 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
                'offers'
              )}`}
              id="offers"
            >
              <EditorSectionChrome
                sectionKey="offers"
                label="Seasonal Offers"
                visible={vis.offers}
                editorMode={editorMode}
                onEditSection={onEditSection}
                onToggleSectionVisibility={onToggleSectionVisibility}
              />

              <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
                {/* Architectural Dark Stage Banner with Flanking Tilted Cards */}
                <div className="relative lg:pt-6">
                  {/* Clipped backdrop layer: tonal stage surface + dashed track arcs + radial glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl bg-[#131313] border border-white/[0.08] overflow-hidden shadow-[0_24px_80px_-32px_rgba(0,0,0,0.9)] lg:bottom-8"
                  >
                    {/* Subtle crimson spotlight behind center headline */}
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_70%_at_50%_18%,rgba(220,38,38,0.16),transparent_70%)]" />
                    {/* Subtle bottom vignette */}
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0A0A0A]/75 to-transparent" />

                    {/* Top-left decorative dashed track arc */}
                    <svg
                      className="hidden sm:block absolute -top-2 left-0 w-44 h-44 lg:w-64 lg:h-52 opacity-70"
                      viewBox="0 0 260 210"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <defs>
                        <linearGradient id="promoTrackLeft" x1="170" y1="0" x2="0" y2="190" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
                          <stop offset="55%" stopColor="rgba(220,38,38,0.26)" />
                          <stop offset="100%" stopColor="rgba(255,255,255,0.03)" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M170 -8 C 165 62, 108 102, -10 112"
                        stroke="url(#promoTrackLeft)"
                        strokeWidth="12"
                        strokeDasharray="6 10"
                      />
                    </svg>

                    {/* Top-right decorative dashed track arc */}
                    <svg
                      className="hidden sm:block absolute -top-2 right-0 w-44 h-44 lg:w-64 lg:h-52 opacity-70"
                      viewBox="0 0 260 210"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <defs>
                        <linearGradient id="promoTrackRight" x1="90" y1="0" x2="260" y2="190" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
                          <stop offset="55%" stopColor="rgba(220,38,38,0.26)" />
                          <stop offset="100%" stopColor="rgba(255,255,255,0.03)" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M90 -8 C 95 62, 152 102, 270 112"
                        stroke="url(#promoTrackRight)"
                        strokeWidth="12"
                        strokeDasharray="6 10"
                      />
                    </svg>
                  </div>

                  {/* Foreground 3-Column Stage Layout */}
                  <div
                    className={`relative z-10 px-5 py-10 sm:px-8 sm:py-12 lg:px-6 lg:py-14 xl:px-10 ${
                      hasFlankingPair
                        ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)_minmax(0,1fr)] gap-8 lg:gap-6 xl:gap-10 items-center'
                        : leftOffer
                        ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-8 lg:gap-10 items-center max-w-5xl mx-auto'
                        : 'flex flex-col items-center text-center'
                    }`}
                  >
                    {/* Center Headline Block (shows first on mobile, center column on desktop) */}
                    <div
                      className={`text-center flex flex-col items-center ${
                        hasFlankingPair
                          ? 'order-1 lg:order-2 lg:px-2 lg:-mt-8'
                          : leftOffer
                          ? 'order-1 lg:items-start lg:text-left'
                          : 'order-1 max-w-2xl'
                      }`}
                    >
                      <div className="inline-flex items-center gap-space-sm mb-3">
                        <span className="w-2 h-2 bg-[#DC2626]" />
                        <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                          [ {s.offers.eyebrow} ]
                        </span>
                      </div>

                      <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl lg:text-[40px] lg:leading-[44px] xl:text-[46px] xl:leading-[50px] uppercase text-white tracking-tight text-balance">
                        {s.offers.title}
                      </h2>

                      <p className="font-body-lg text-body-md lg:text-body-md text-on-surface-variant mt-3 max-w-md leading-relaxed">
                        {s.offers.subtitle}
                      </p>

                      <button
                        type="button"
                        onClick={() => navigateActionLink('#membership')}
                        className="mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-[#DC2626] text-[#0A0A0A] hover:text-white px-7 py-3.5 font-label-md text-label-md uppercase tracking-wider transition-all duration-200 shadow-xl cursor-pointer group"
                      >
                        <span>Explore Plans</span>
                        <span
                          aria-hidden="true"
                          className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-1"
                        >
                          arrow_forward
                        </span>
                      </button>
                    </div>

                    {/* Left Flanking Offer Card */}
                    {leftOffer && (
                      <div
                        className={
                          hasFlankingPair
                            ? 'order-2 lg:order-1'
                            : 'order-2 w-full max-w-md mx-auto lg:mx-0 lg:justify-self-end'
                        }
                      >
                        {renderPromoCard(
                          leftOffer,
                          'standard',
                          hasFlankingPair
                            ? 'lg:-rotate-[6deg] lg:-translate-x-1 lg:translate-y-10 lg:hover:rotate-0 lg:hover:translate-x-0 lg:hover:translate-y-4 lg:hover:z-20'
                            : 'lg:rotate-[2deg] lg:translate-y-4 lg:hover:rotate-0 lg:hover:translate-y-0'
                        )}
                      </div>
                    )}

                    {/* Right Flanking Offer Card */}
                    {rightOffer && (
                      <div className="order-3 lg:order-3">
                        {renderPromoCard(
                          rightOffer,
                          'featured',
                          'lg:rotate-[6deg] lg:translate-x-1 lg:translate-y-10 lg:hover:rotate-0 lg:hover:translate-x-0 lg:hover:translate-y-4 lg:hover:z-20'
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Extra offers if owner adds more than 2 in the CMS */}
                {extraOffers.length > 0 && (
                  <div className="mt-10 lg:mt-20 grid grid-cols-1 md:grid-cols-2 gap-6">
                    {extraOffers.map((offer, idx) =>
                      renderPromoCard(offer, idx % 2 === 1 ? 'featured' : 'standard')
                    )}
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* SECTION 10: MEMBER TESTIMONIALS */}
        {showTestimonialsSection && (
          <section
            className={`w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'testimonials'
            )}`}
            id="testimonials"
          >
            <EditorSectionChrome
              sectionKey="testimonials"
              label="Testimonials"
              visible={vis.testimonials}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
              extraButton={
                onOpenContentTab
                  ? { label: 'Manage Reviews', onClick: () => onOpenContentTab('testimonials') }
                  : undefined
              }
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="mb-16">
                <div className="flex items-center gap-space-sm mb-3">
                  <span className="w-2 h-2 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    [ {s.testimonials.eyebrow} ]
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                  {s.testimonials.title}
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                  {s.testimonials.subtitle}
                </p>
              </div>

              {liveTestimonials.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#383842] bg-[#131317] p-10 text-center space-y-3">
                  <p className="text-sm font-bold uppercase tracking-wider text-white">
                    No Published Member Testimonials Yet
                  </p>
                  <p className="mx-auto max-w-md text-xs text-[#A3A3A3]">
                    This section stays hidden on the public website until you add and publish verified member reviews.
                  </p>
                  {onOpenContentTab && (
                    <button
                      type="button"
                      onClick={() => onOpenContentTab('testimonials')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                    >
                      Open Testimonials Manager
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {liveTestimonials.map((item) => {
                    const starCount = Math.max(1, Math.min(5, Math.round(item.rating || 5)));
                    return (
                      <div
                        key={item.id}
                        className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:border-outline-variant transition-colors shadow-xl"
                      >
                        <div>
                          <div className="flex items-center gap-space-md mb-6">
                            {item.photoUrl ? (
                              <img
                                src={item.photoUrl}
                                alt={item.memberName}
                                className="w-14 h-14 rounded-full object-cover border border-outline-variant/40 shrink-0"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-full border border-outline-variant/40 flex items-center justify-center shrink-0 bg-surface-container-lowest">
                                <span className="material-symbols-outlined text-[22px] text-[#DC2626]">
                                  person
                                </span>
                              </div>
                            )}
                            <div>
                              <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                                {item.memberName}
                              </h3>
                              <span className="font-label-sm text-label-sm text-[#DC2626] uppercase tracking-wider">
                                {item.contextLabel}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 text-[#DC2626] mb-4">
                            {Array.from({ length: starCount }).map((_, idx) => (
                              <span key={idx} className="material-symbols-outlined text-[18px]">
                                star
                              </span>
                            ))}
                          </div>
                          <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed italic">
                            “{item.quote}”
                          </p>
                        </div>
                        <div className="pt-4 mt-6 border-t border-outline-variant/30 flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
                          <span>VERIFIED MEMBER REVIEW</span>
                          <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                            verified
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION 11: GYM GALLERY */}
        {showGallerySection && (
          <section
            className={`w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'gallery'
            )}`}
            id="gallery"
          >
            <EditorSectionChrome
              sectionKey="gallery"
              label="Gym Gallery"
              visible={vis.gallery}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
              extraButton={
                onOpenContentTab
                  ? { label: 'Manage Gallery', onClick: () => onOpenContentTab('gallery') }
                  : undefined
              }
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="mb-16 flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-space-sm mb-3">
                    <span className="w-2 h-2 bg-[#DC2626]" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ {s.gallery.eyebrow} ]
                    </span>
                  </div>
                  <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                    {s.gallery.title}
                  </h2>
                  <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                    {s.gallery.subtitle}
                  </p>
                </div>
                {liveGalleryItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (editorMode || onNavigateEditorPage) {
                        onNavigateEditorPage?.('/gallery');
                        return;
                      }
                      navigate('/gallery');
                    }}
                    className="shrink-0 font-label-md text-label-md uppercase text-white hover:text-[#DC2626] transition-colors flex items-center gap-space-xs cursor-pointer"
                  >
                    <span>View Full Gallery</span>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                  </button>
                )}
              </div>

              {liveGalleryItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#383842] bg-[#131317] p-10 text-center space-y-3">
                  <p className="text-sm font-bold uppercase tracking-wider text-white">
                    No Gallery Photos or Videos Uploaded Yet
                  </p>
                  <p className="mx-auto max-w-md text-xs text-[#A3A3A3]">
                    This gallery section remains hidden on the live homepage until you upload and publish real gym photos or videos.
                  </p>
                  {onOpenContentTab && (
                    <button
                      type="button"
                      onClick={() => onOpenContentTab('gallery')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                    >
                      Open Gallery Manager
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {liveGalleryItems.map((item) => {
                    const isVideo = item.mediaType === 'video';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!editorMode) setActiveGalleryItem(item);
                        }}
                        className={`group bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 hover:border-[#DC2626] transition-colors text-left cursor-pointer ${
                          item.featuredWide ? 'lg:col-span-2' : ''
                        }`}
                      >
                        <div
                          className={`relative w-full overflow-hidden bg-surface-container-lowest ${
                            item.featuredWide ? 'aspect-[21/9]' : 'aspect-[16/10]'
                          }`}
                        >
                          <SmartMediaImage
                            src={isVideo ? item.thumbnailUrl : item.mediaUrl}
                            fallbackVideoUrl={isVideo ? item.mediaUrl : undefined}
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                          {isVideo && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/20 transition-colors">
                              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#DC2626] text-white shadow-lg">
                                <Play className="h-5 w-5 fill-current ml-0.5" />
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="p-4">
                          <span className="font-label-sm text-[10px] uppercase tracking-wider text-[#DC2626]">
                            {item.category}
                          </span>
                          <h3 className="font-headline-sm text-headline-sm uppercase text-white mt-0.5">
                            {item.title}
                          </h3>
                          {item.description && (
                            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1 line-clamp-2">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION 12: MEMBERSHIP ENQUIRY CONTACT BANNER */}
        {(editorMode || vis.enquiryBanner) && (
          <section
            className={`w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'enquiryBanner'
            )}`}
            id="membership-enquiry"
          >
            <EditorSectionChrome
              sectionKey="enquiryBanner"
              label="Front Desk Callout"
              visible={vis.enquiryBanner}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="bg-gradient-to-r from-primary-container via-surface-container to-primary-container border-2 border-[#DC2626]/40 rounded-xl p-space-lg md:p-space-xl flex flex-col lg:flex-row items-center justify-between gap-12 shadow-2xl relative overflow-hidden">
                <div className="max-w-2xl relative z-10">
                  <div className="flex items-center gap-space-sm mb-4">
                    <span className="w-2.5 h-2.5 bg-[#DC2626]" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ {s.enquiryBanner.eyebrow} ]
                    </span>
                  </div>
                  <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight mb-4">
                    {s.enquiryBanner.title}
                  </h2>
                  <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mb-4 leading-relaxed">
                    {s.enquiryBanner.subtitle}
                  </p>
                  <p className="font-body-sm text-body-sm text-[#C4C7C7] italic leading-relaxed">
                    {s.enquiryBanner.footnote}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row lg:flex-col gap-4 w-full lg:w-auto shrink-0 relative z-10">
                  <a
                    className="inline-flex items-center justify-center gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-label-md uppercase px-8 py-4 rounded-lg tracking-wider transition-all duration-150 active:bg-[#B91C1C] shadow-lg shadow-black/40"
                    href={buildPhoneHref(businessProfile.contactNumber)}
                  >
                    <span className="material-symbols-outlined text-[20px]">call</span>
                    <span>Call {businessProfile.contactNumber}</span>
                  </a>
                  {globalFeatures.showWhatsappCta && (
                    <a
                      className="inline-flex items-center justify-center gap-space-sm bg-surface-container hover:bg-white text-white hover:text-primary-container font-label-md text-label-md uppercase px-8 py-4 rounded-lg tracking-wider transition-all duration-150 border border-outline-variant/40"
                      href={buildWhatsappHref(
                        businessProfile.whatsappNumber || businessProfile.contactNumber
                      )}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <span className="material-symbols-outlined text-[20px] text-[#DC2626]">
                        chat
                      </span>
                      <span>Chat on WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 13: FREQUENTLY ASKED QUESTIONS */}
        {(editorMode || vis.faq) && (
          <section
            id="faq"
            className={`w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20 overflow-x-clip ${sectionDimClass(
              'faq'
            )}`}
          >
            <EditorSectionChrome
              sectionKey="faq"
              label="FAQs"
              visible={vis.faq}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <motion.div
                initial={editorMode || shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.25, margin: '-20px 0px -24px 0px' }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="mb-12 lg:mb-16 text-center flex flex-col items-center"
              >
                <div className="inline-flex items-center gap-space-sm mb-3">
                  <span className="w-2 h-2 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    [ {s.faq.eyebrow} ]
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight text-balance">
                  {s.faq.title}
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2.5 max-w-xl">
                  {s.faq.subtitle}
                </p>
              </motion.div>
              <div className="max-w-[920px] mx-auto flex flex-col gap-3.5 sm:gap-4">
                {s.faq.items.map((item, idx) => {
                  const isOpen = openFaqIds.includes(item.id);
                  const isStaggerRight = idx % 2 === 1;
                  const triggerId = `faq-trigger-${item.id}`;
                  const panelId = `faq-panel-${item.id}`;
                  return (
                    <motion.div
                      key={item.id}
                      initial={
                        editorMode || shouldReduceMotion
                          ? false
                          : { opacity: 0, x: isStaggerRight ? 28 : -28, y: 16 }
                      }
                      whileInView={{ opacity: 1, x: 0, y: 0 }}
                      viewport={{ once: false, amount: 0.15, margin: '-20px 0px -32px 0px' }}
                      transition={{
                        duration: 0.45,
                        delay: shouldReduceMotion ? 0 : (idx % 3) * 0.04,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className={`w-full md:w-[82%] ${
                        isStaggerRight ? 'md:self-end' : 'md:self-start'
                      }`}
                    >
                      <div
                        className={`group relative w-full rounded-xl border transition-[border-color,box-shadow,background-color] duration-300 ${
                          isOpen
                            ? 'bg-gradient-to-r from-[#151313] via-[#1D1818] to-[#281E1E] border-[#DC2626]/50 shadow-[0_18px_42px_-22px_rgba(0,0,0,0.95),0_0_28px_-18px_rgba(220,38,38,0.45)]'
                            : 'bg-gradient-to-r from-[#111111] via-[#191818] to-[#242222] border-white/[0.08] shadow-[0_12px_30px_-20px_rgba(0,0,0,0.9)] hover:border-white/[0.2]'
                        }`}
                      >
                        <button
                          type="button"
                          id={triggerId}
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          onClick={() => toggleFaq(item.id)}
                          className="w-full cursor-pointer px-6 py-5 sm:px-7 sm:py-5 font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-5 text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#DC2626]"
                        >
                          <span className="leading-snug tracking-wide">{item.question}</span>
                          <span
                            aria-hidden="true"
                            className={`material-symbols-outlined shrink-0 text-[22px] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              isOpen
                                ? 'rotate-180 text-[#DC2626]'
                                : 'rotate-0 text-white/60 group-hover:text-[#DC2626]'
                            }`}
                          >
                            expand_more
                          </span>
                        </button>
                        <div
                          id={panelId}
                          role="region"
                          aria-labelledby={triggerId}
                          aria-hidden={!isOpen}
                          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                          }`}
                        >
                          <div className="min-h-0 overflow-hidden">
                            <div
                              className={`px-6 pb-5 sm:px-7 sm:pb-6 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                isOpen ? 'translate-y-0' : '-translate-y-2'
                              }`}
                            >
                              <p className="font-body-md text-body-md text-on-surface-variant pt-4 border-t border-white/[0.08] leading-relaxed">
                                {item.answer}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* FINAL CALL TO ACTION BANNER */}
        {(editorMode || vis.finalCta) && (
          <section
            id="final-cta"
            className={`w-full bg-primary-container py-12 sm:py-24 relative overflow-hidden border-t border-outline-variant/30 ${sectionDimClass(
              'finalCta'
            )}`}
          >
            <EditorSectionChrome
              sectionKey="finalCta"
              label="Bottom CTA Banner"
              visible={vis.finalCta}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />
            <img
              alt={s.finalCta.backgroundImageAlt || 'Gym Revolution facility background'}
              className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.22] contrast-[1.2]"
              src={resolveWebsiteAssetUrl(s.finalCta.backgroundImageUrl)}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-primary-container/80 to-black/70 pointer-events-none" />
            <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-gutter-mobile lg:px-margin text-center">
              <div className="inline-flex items-center gap-space-sm mb-3 sm:mb-4">
                <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 bg-[#DC2626]" />
                <span className="font-label-sm text-[10px] sm:text-label-sm uppercase tracking-[0.25em] text-[#DC2626] font-bold">
                  {s.finalCta.eyebrow}
                </span>
              </div>
              <h2 className="font-display-hero text-2xl sm:text-4xl md:text-display-hero uppercase tracking-tight text-white mb-3 sm:mb-6 max-w-4xl mx-auto">
                {s.finalCta.title}
              </h2>
              <p className="font-body-md text-xs sm:text-body-lg md:text-body-xl text-on-surface-variant max-w-2xl mx-auto mb-6 sm:mb-12 leading-relaxed">
                {s.finalCta.subtitle}
              </p>
              <div className="flex flex-row items-center justify-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => navigateActionLink(s.finalCta.primaryCtaLink || '#contact')}
                  className="inline-flex items-center justify-center gap-1.5 sm:gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-xs sm:text-label-md uppercase px-4 sm:px-8 py-2.5 sm:py-4 rounded-lg tracking-wider sm:tracking-widest transition-all duration-150 active:bg-[#B91C1C] shadow-xl shadow-black/50 group cursor-pointer"
                >
                  <span>{s.finalCta.primaryCtaLabel}</span>
                  <span className="material-symbols-outlined text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateActionLink(s.finalCta.secondaryCtaLink || '#membership')}
                  className="inline-flex items-center justify-center bg-surface-container/80 hover:bg-white text-white hover:text-primary-container font-label-md text-xs sm:text-label-md uppercase px-4 sm:px-8 py-2.5 sm:py-4 rounded-lg tracking-wider sm:tracking-widest transition-all duration-150 border border-outline-variant/40 backdrop-blur-sm cursor-pointer"
                >
                  <span>{s.finalCta.secondaryCtaLabel}</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 14: TIMETABLE & OPERATING HOURS */}
        {(editorMode || vis.hours) && (
          <section
            className={`w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'hours'
            )}`}
            id="hours"
          >
            <div id="timetable" className="absolute -top-20" />
            <EditorSectionChrome
              sectionKey="hours"
              label="Opening Hours & Timetable"
              visible={vis.hours}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
              extraButton={
                onOpenContentTab
                  ? { label: 'Edit Hours', onClick: () => onOpenContentTab('about_contact') }
                  : undefined
              }
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="mb-12 flex flex-col md:flex-row md:items-end justify-between gap-space-md">
                <div>
                  <div className="flex items-center gap-space-sm mb-3">
                    <span className="w-2 h-2 bg-[#DC2626]" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ {s.hours.eyebrow} ]
                    </span>
                  </div>
                  <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                    {s.hours.title}
                  </h2>
                  <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                    {s.hours.subtitle}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {s.hours.badgeText && (
                    <div className="inline-flex items-center gap-space-xs px-3 py-1.5 rounded-full bg-[#DC2626]/10 border border-[#DC2626]/30 text-white font-label-sm text-label-sm uppercase tracking-wider shrink-0">
                      <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
                      <span>{s.hours.badgeText}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateActionLink('/schedule')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-surface-container border border-outline-variant/40 hover:border-[#DC2626] text-white font-label-sm text-label-sm uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    <span>Full Schedule Matrix</span>
                    <span className="material-symbols-outlined text-[16px] text-[#DC2626]">arrow_forward</span>
                  </button>
                </div>
              </div>

              {/* View Switcher: Facility Operating Hours vs Studio Class Batches */}
              <div className="flex items-center gap-2 mb-8 border-b border-outline-variant/20 pb-4">
                <button
                  type="button"
                  onClick={() => setTimetableTab('hours')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-label-md text-xs sm:text-label-md uppercase tracking-wider transition-all cursor-pointer ${
                    timetableTab === 'hours'
                      ? 'bg-[#DC2626] text-white shadow-md shadow-red-900/30'
                      : 'bg-surface-container/60 text-on-surface-variant hover:text-white hover:bg-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">schedule</span>
                  <span>Facility Timetable & Operating Hours</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTimetableTab('classes')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-label-md text-xs sm:text-label-md uppercase tracking-wider transition-all cursor-pointer ${
                    timetableTab === 'classes'
                      ? 'bg-[#DC2626] text-white shadow-md shadow-red-900/30'
                      : 'bg-surface-container/60 text-on-surface-variant hover:text-white hover:bg-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">event_available</span>
                  <span>Studio Class Batches</span>
                </button>
              </div>

              {timetableTab === 'hours' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-4">
                    {OPERATING_DAY_ROWS.map((row) => {
                      const isSunday = row.key === 'sunday';
                      const isOpen =
                        !policies.weeklyOperatingDays ||
                        policies.weeklyOperatingDays.includes(
                          row.day as (typeof policies.weeklyOperatingDays)[number]
                        );
                      const hoursText = isOpen ? policies.operatingHours[row.key] : 'Closed';
                      const [openPart, closePart] = hoursText.includes('–')
                        ? hoursText.split('–').map((part) => part.trim())
                        : [hoursText, ''];
                      return (
                        <div
                          key={row.key}
                          className={`bg-surface-container rounded-xl p-space-md flex flex-col justify-between transition-colors ${
                            !isOpen
                              ? 'border border-[#7F1D1D]/60 opacity-85'
                              : isSunday
                              ? 'border-2 border-[#DC2626] relative shadow-lg'
                              : 'border border-outline-variant/30 hover:border-outline-variant'
                          }`}
                        >
                          {isSunday && isOpen && (
                            <div className="absolute -top-3 right-3 bg-[#DC2626] text-white font-label-sm text-[10px] uppercase tracking-wider px-2 py-0.5 rounded">
                              WEEKEND
                            </div>
                          )}
                          <div>
                            <span className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                              {row.shortLabel}
                            </span>
                            <h3 className="font-headline-sm text-headline-sm uppercase text-white mt-1">
                              {row.day.toUpperCase()}
                            </h3>
                          </div>
                          <div className="pt-4 mt-4 border-t border-outline-variant/30">
                            <p className="font-label-md text-label-md text-white font-semibold">
                              {openPart}
                            </p>
                            {closePart && (
                              <p
                                className={`font-body-sm text-body-sm ${
                                  isSunday ? 'text-[#DC2626]' : 'text-on-surface-variant'
                                }`}
                              >
                                to {closePart}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {((policies.specialHours && policies.specialHours.length > 0) ||
                    (policies.holidayClosures && policies.holidayClosures.length > 0)) && (
                    <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                      {policies.specialHours?.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-outline-variant/30 bg-surface-container px-5 py-4"
                        >
                          <p className="font-label-sm text-label-sm uppercase tracking-wider text-[#FACC15]">
                            Special Hours · {entry.dateOrRange}
                          </p>
                          <p className="mt-1 font-headline-sm text-headline-sm uppercase text-white">
                            {entry.label}: {entry.hours}
                          </p>
                          {entry.note && (
                            <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
                              {entry.note}
                            </p>
                          )}
                        </div>
                      ))}
                      {policies.holidayClosures?.map((holiday) => (
                        <div
                          key={holiday.id}
                          className="rounded-xl border border-[#DC2626]/40 bg-[#180A0C] px-5 py-4"
                        >
                          <p className="font-label-sm text-label-sm uppercase tracking-wider text-[#DC2626]">
                            Holiday Closure · {holiday.dateIso}
                          </p>
                          <p className="mt-1 font-headline-sm text-headline-sm uppercase text-white">
                            {holiday.title}
                          </p>
                          {holiday.note && (
                            <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
                              {holiday.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-6">
                  {/* Day Picker */}
                  <div className="flex flex-wrap items-center gap-2">
                    {SCHEDULE_DAYS.map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setTimetableSelectedDay(day)}
                        className={`px-3.5 py-1.5 rounded-lg font-label-sm text-xs uppercase tracking-wider transition-all cursor-pointer ${
                          timetableSelectedDay === day
                            ? 'bg-[#DC2626] text-white font-bold shadow-md shadow-red-900/30'
                            : 'bg-surface-container/70 text-on-surface-variant hover:text-white hover:bg-surface-container'
                        }`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>

                  {/* Sessions for selected day */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeTimetableSessions.length === 0 ? (
                      <div className="col-span-full bg-surface-container/40 border border-outline-variant/30 rounded-xl p-8 text-center">
                        <p className="text-on-surface-variant font-body-md text-sm">
                          No group classes currently scheduled on {timetableSelectedDay}. Open gym floor training is active during regular operational hours.
                        </p>
                      </div>
                    ) : (
                      activeTimetableSessions.map((session) => (
                        <div
                          key={session.id}
                          className="bg-surface-container rounded-xl p-5 border border-outline-variant/30 flex flex-col justify-between hover:border-[#DC2626]/60 transition-colors"
                        >
                          <div>
                            <div className="flex items-center justify-between text-xs text-[#DC2626] font-mono mb-2">
                              <span>{session.slotLabel}</span>
                              <span className="text-[10px] uppercase font-sans tracking-wider px-2 py-0.5 rounded bg-[#DC2626]/10 text-white border border-[#DC2626]/30">
                                {session.category}
                              </span>
                            </div>
                            <h3 className="font-headline-sm text-white uppercase font-bold text-base">
                              {session.className}
                            </h3>
                            <p className="text-xs text-on-surface-variant mt-1">
                              Coach: <span className="text-white">{session.trainerLabel}</span>
                            </p>
                            <p className="text-[11px] text-on-surface-variant mt-0.5">
                              {session.durationLabel} · {session.sampleCapacityLabel}
                            </p>
                            {session.description && (
                              <p className="text-xs text-on-surface-variant/80 mt-2 line-clamp-2">
                                {session.description}
                              </p>
                            )}
                          </div>
                          <div className="pt-4 mt-4 border-t border-outline-variant/20 flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => {
                                setEnqMessage(
                                  `I would like to enquire about attending the ${session.className} batch on ${session.day} (${session.slotLabel}).`
                                );
                                navigateActionLink('#contact');
                              }}
                              className="text-xs uppercase font-label-sm text-[#DC2626] hover:text-[#EF4444] transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <span>Enquire for Batch</span>
                              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => navigateActionLink('/schedule')}
                              className="text-[11px] text-on-surface-variant hover:text-white uppercase transition-colors cursor-pointer"
                            >
                              Matrix View
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION 15: CONTACT & MEMBERSHIP ENQUIRY FORM */}
        {(editorMode || vis.contact) && (
          <section
            className={`w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'contact'
            )}`}
            id="contact"
          >
            <div id="enquiry" className="absolute -top-20" />
            <EditorSectionChrome
              sectionKey="contact"
              label="Contact & Form"
              visible={vis.contact}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
              extraButton={
                onOpenContentTab
                  ? { label: 'Contact Settings', onClick: () => onOpenContentTab('about_contact') }
                  : undefined
              }
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="mb-16">
                <div className="flex items-center gap-space-sm mb-3">
                  <span className="w-2 h-2 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    [ {s.contact.eyebrow} ]
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                  {s.contact.titlePrefix} {businessProfile.gymName}
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                  {s.contact.subtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                <div className="lg:col-span-5 flex flex-col justify-between space-y-8">
                  <div className="space-y-6">
                    <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 shadow-xl">
                      <span className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                        MEMBERSHIP ENQUIRY ASSISTANCE
                      </span>
                      <h3 className="font-headline-md text-headline-md uppercase text-white mt-1 mb-3">
                        START YOUR REVOLUTION
                      </h3>
                      <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed mb-6">
                        Have questions about tier rates, ladies batches, couple packages, personal coaching, or looking to schedule a complimentary facility tour? Reach our front desk team directly.
                      </p>
                      <div className="space-y-3 border-t border-outline-variant/30 pt-4">
                        <div className="flex items-center gap-3 text-sm text-on-surface">
                          <span className="material-symbols-outlined text-[#DC2626] text-[20px]">
                            check_circle
                          </span>
                          <span>Fast front-desk response within operational hours</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-on-surface">
                          <span className="material-symbols-outlined text-[#DC2626] text-[20px]">
                            check_circle
                          </span>
                          <span>Free on-site equipment walkthrough and consultation</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-on-surface">
                          <span className="material-symbols-outlined text-[#DC2626] text-[20px]">
                            check_circle
                          </span>
                          <span>Custom corporate and group registration support</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                      <a
                        className="bg-surface-container rounded-xl p-space-md border border-outline-variant/30 flex items-center gap-space-md hover:border-[#DC2626] transition-colors group shadow-lg"
                        href={buildPhoneHref(businessProfile.contactNumber)}
                      >
                        <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center shrink-0 text-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white transition-colors">
                          <span className="material-symbols-outlined text-[20px]">call</span>
                        </div>
                        <div>
                          <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                            Direct Front Desk
                          </p>
                          <p className="font-headline-sm text-headline-sm uppercase text-white mt-0.5">
                            {businessProfile.contactNumber}
                          </p>
                        </div>
                      </a>
                      {globalFeatures.showWhatsappCta && (
                        <a
                          className="bg-surface-container rounded-xl p-space-md border border-outline-variant/30 flex items-center gap-space-md hover:border-[#DC2626] transition-colors group shadow-lg"
                          href={buildWhatsappHref(
                            businessProfile.whatsappNumber || businessProfile.contactNumber
                          )}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center shrink-0 text-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white transition-colors">
                            <span className="material-symbols-outlined text-[20px]">chat</span>
                          </div>
                          <div>
                            <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                              WhatsApp Support
                            </p>
                            <p className="font-headline-sm text-headline-sm uppercase text-white mt-0.5">
                              Chat with Reception
                            </p>
                          </div>
                        </a>
                      )}
                      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/30 flex items-center gap-space-md shadow-lg">
                        <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center shrink-0 text-[#DC2626]">
                          <span className="material-symbols-outlined text-[20px]">mail</span>
                        </div>
                        <div>
                          <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                            Official Email
                          </p>
                          <p className="font-headline-sm text-headline-sm uppercase text-white mt-0.5 break-all">
                            {businessProfile.email}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Firestore Enquiry Form */}
                <div className="lg:col-span-7">
                  <div className="bg-surface-container rounded-xl p-space-lg md:p-space-xl border border-outline-variant/30 shadow-2xl relative">
                    <h3 className="font-headline-md text-headline-md uppercase text-white tracking-wide mb-2">
                      {s.contact.formTitle}
                    </h3>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mb-8">
                      {s.contact.formSubtitle}
                    </p>
                    {!globalFeatures.onlineEnquiryForms && !editorMode ? (
                      <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-6 space-y-4">
                        <p className="font-headline-sm text-headline-sm uppercase text-white">
                          Direct Reception Enquiries
                        </p>
                        <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                          Online enquiry forms are temporarily paused. Please call our reception desk or visit the club directly for membership plans and tours.
                        </p>
                        <div className="flex flex-wrap gap-3 pt-1">
                          <a
                            href={buildPhoneHref(businessProfile.contactNumber)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-5 py-3 font-label-md text-label-md uppercase tracking-wider text-white hover:bg-[#EF4444] transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]">call</span>
                            <span>Call {businessProfile.contactNumber}</span>
                          </a>
                          {globalFeatures.showWhatsappCta &&
                            (businessProfile.whatsappNumber || businessProfile.contactNumber) && (
                              <a
                                href={buildWhatsappHref(
                                  businessProfile.whatsappNumber || businessProfile.contactNumber
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 rounded-lg border border-outline-variant/50 bg-surface-container px-5 py-3 font-label-md text-label-md uppercase tracking-wider text-white hover:border-[#DC2626] transition-colors"
                              >
                                <span className="material-symbols-outlined text-[18px]">chat</span>
                                <span>WhatsApp Desk</span>
                              </a>
                            )}
                        </div>
                      </div>
                    ) : (
                    <form className="space-y-6" onSubmit={handleEnquirySubmit}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div>
                          <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white mb-2">
                            Full Name
                          </label>
                          <input
                            className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors"
                            placeholder="e.g. Rahul Sharma"
                            required
                            type="text"
                            value={enqName}
                            onChange={(e) => {
                              setEnqName(e.target.value);
                              if (enqSubmittedId) setEnqSubmittedId(null);
                              if (enqError) setEnqError('');
                            }}
                          />
                        </div>
                        <div>
                          <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white mb-2">
                            Phone Number
                          </label>
                          <input
                            className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors"
                            placeholder="+91 98765 43210"
                            required
                            type="tel"
                            value={enqPhone}
                            onChange={(e) => {
                              setEnqPhone(e.target.value);
                              if (enqSubmittedId) setEnqSubmittedId(null);
                              if (enqError) setEnqError('');
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white mb-2">
                          Email Address (Optional)
                        </label>
                        <input
                          className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors"
                          placeholder="rahul@example.com"
                          type="email"
                          value={enqEmail}
                          onChange={(e) => {
                            setEnqEmail(e.target.value);
                            if (enqSubmittedId) setEnqSubmittedId(null);
                            if (enqError) setEnqError('');
                          }}
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white">
                            Interested Membership Plan
                          </label>
                          {plansLoading && (
                            <span className="text-[11px] text-[#A3A3A3] flex items-center gap-1.5 animate-pulse">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
                              Syncing plans...
                            </span>
                          )}
                        </div>

                        {plansError ? (
                          <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5] mb-2">
                            {plansError}
                          </div>
                        ) : null}

                        {enquiryPlanOptions.length === 0 && !plansLoading ? (
                          <div className="rounded-lg border border-dashed border-outline-variant/40 bg-surface-container-lowest p-3.5 text-xs text-on-surface-variant">
                            <p className="font-semibold text-white mb-0.5">
                              No membership plans currently available online
                            </p>
                            <p>
                              Plans are being updated by gym management. You can still submit your inquiry or contact our front desk directly.
                            </p>
                          </div>
                        ) : (
                          <select
                            className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors disabled:opacity-60"
                            value={selectedEnquiryOption ? selectedEnquiryOption.key : ''}
                            onChange={(e) => {
                              setEnqPlanKey(e.target.value);
                              if (enqSubmittedId) setEnqSubmittedId(null);
                              if (enqError) setEnqError('');
                            }}
                            disabled={plansLoading || enquiryPlanOptions.length === 0}
                          >
                            {plansLoading && enquiryPlanOptions.length === 0 ? (
                              <option value="" disabled>
                                Loading membership plans from live system...
                              </option>
                            ) : (
                              enquiryPlanOptions.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                  {opt.label}
                                </option>
                              ))
                            )}
                          </select>
                        )}
                      </div>
                      <div>
                        <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white mb-2">
                          Message or Fitness Goals (Optional)
                        </label>
                        <textarea
                          className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors h-32"
                          placeholder="Tell us about your fitness targets, preferred batch timings, or any questions..."
                          value={enqMessage}
                          onChange={(e) => {
                            setEnqMessage(e.target.value);
                            if (enqSubmittedId) setEnqSubmittedId(null);
                            if (enqError) setEnqError('');
                          }}
                        />
                      </div>
                      {enqError && (
                        <p role="alert" className="text-xs font-semibold text-[#F87171]">
                          {enqError}
                        </p>
                      )}
                      <button
                        className="w-full inline-flex items-center justify-center gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-label-md uppercase py-4 rounded-lg tracking-widest transition-all duration-150 active:bg-[#B91C1C] shadow-lg shadow-black/40 cursor-pointer disabled:opacity-50"
                        type="submit"
                        disabled={enqSubmitting}
                      >
                        <span>{enqSubmitting ? 'SUBMITTING...' : s.contact.submitLabel}</span>
                        <span className="material-symbols-outlined text-[18px]">send</span>
                      </button>
                      {enqSubmittedId ? (
                        <p
                          role="status"
                          className="font-body-sm text-body-sm text-emerald-300 text-center pt-2"
                        >
                          {editorMode
                            ? 'Editor Preview: Live enquiries submit directly to the Enquiries queue.'
                            : `Thank you! Your enquiry (${enqSubmittedId}) has been received by our front desk.`}
                        </p>
                      ) : (
                        <p className="font-body-sm text-body-sm text-on-surface-variant text-center pt-2 italic">
                          Front-desk enquiry form connected live. Our staff will contact you shortly.
                        </p>
                      )}
                    </form>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 17: GYM LOCATION & COMPREHENSIVE FACILITY DETAILS */}
        {(editorMode || vis.location) && (
          <section
            className={`w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20 ${sectionDimClass(
              'location'
            )}`}
            id="location"
          >
            <EditorSectionChrome
              sectionKey="location"
              label="Location & Map"
              visible={vis.location}
              editorMode={editorMode}
              onEditSection={onEditSection}
              onToggleSectionVisibility={onToggleSectionVisibility}
            />
            <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
              <div className="mb-16 flex flex-col md:flex-row md:items-end justify-between gap-space-md">
                <div>
                  <div className="flex items-center gap-space-sm mb-3">
                    <span className="w-2 h-2 bg-[#DC2626]" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ {s.location.eyebrow} ]
                    </span>
                  </div>
                  <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                    {s.location.title}
                  </h2>
                  <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                    {s.location.subtitle}
                  </p>
                </div>
                <a
                  className="inline-flex items-center justify-center gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-label-md uppercase px-6 py-3 rounded-lg tracking-wider transition-all duration-150 shrink-0 shadow-lg shadow-black/40"
                  href={
                    businessProfile.googleMapsUrl ||
                    'https://www.google.com/maps/dir/?api=1&destination=SF-3,+Vedant+Aeon,+Sardar+Patel+Ring+Rd,+Nana+Chiloda,+Ahmedabad,+Gujarat+382330'
                  }
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <span className="material-symbols-outlined text-[18px]">directions</span>
                  <span>{s.location.directionsLabel}</span>
                </a>
              </div>

              {/* Comprehensive Details Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                {/* 1. Address & Facility Headquarters */}
                <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between shadow-xl">
                  <div>
                    <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center text-[#DC2626] mb-4">
                      <span className="material-symbols-outlined text-[22px]">location_on</span>
                    </div>
                    <span className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                      FACILITY ADDRESS
                    </span>
                    <h3 className="font-headline-md text-headline-md uppercase text-white mt-1 mb-2">
                      {businessProfile.gymName}
                    </h3>
                    <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed mb-4">
                      {businessProfile.address}
                    </p>
                    {businessProfile.addressLandmark && (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#DC2626]/10 text-white border border-[#DC2626]/30 font-label-sm text-label-sm uppercase">
                        <span className="material-symbols-outlined text-[16px] text-[#DC2626]">
                          near_me
                        </span>
                        <span>{businessProfile.addressLandmark}</span>
                      </div>
                    )}
                  </div>
                  <div className="pt-4 mt-4 border-t border-outline-variant/30 text-xs text-on-surface-variant flex items-center justify-between">
                    <span>Floor SF-3 (2nd Floor)</span>
                    <span className="text-white font-medium">Elevator / Lift Access</span>
                  </div>
                </div>

                {/* 2. Accessibility & Facility Amenities */}
                <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between shadow-xl">
                  <div>
                    <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center text-[#DC2626] mb-4">
                      <span className="material-symbols-outlined text-[22px]">local_parking</span>
                    </div>
                    <span className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                      FACILITY ACCESSIBILITY
                    </span>
                    <h3 className="font-headline-md text-headline-md uppercase text-white mt-1 mb-3">
                      PARKING & CONNECTIVITY
                    </h3>
                    <ul className="space-y-2.5 text-body-sm text-on-surface-variant text-sm">
                      <li className="flex items-start gap-2">
                        <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span>Dedicated 2-wheeler and 4-wheeler member parking space</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span>Located directly on the SP Ring Road arterial corridor</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span>Accessible from New Shahibaug, Naroda & Hansol</span>
                      </li>
                    </ul>
                  </div>
                  <div className="pt-4 mt-4 border-t border-outline-variant/30 text-xs text-on-surface-variant flex items-center justify-between">
                    <span>Walk-ins Welcome</span>
                    <span className="text-[#DC2626] font-medium">Front Desk Available</span>
                  </div>
                </div>

                {/* 3. Location Contact & Social Channels */}
                <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between shadow-xl">
                  <div>
                    <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center text-[#DC2626] mb-4">
                      <span className="material-symbols-outlined text-[22px]">hub</span>
                    </div>
                    <span className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                      CONTACT AT LOCATION
                    </span>
                    <h3 className="font-headline-md text-headline-md uppercase text-white mt-1 mb-3">
                      DIRECT CHANNELS
                    </h3>
                    <div className="space-y-2">
                      <a
                        href={buildPhoneHref(businessProfile.contactNumber)}
                        className="flex items-center gap-2.5 text-sm text-on-surface-variant hover:text-white transition-colors"
                      >
                        <span className="material-symbols-outlined text-[#DC2626] text-[18px]">call</span>
                        <span className="font-semibold text-white">{businessProfile.contactNumber}</span>
                      </a>
                      {globalFeatures.showWhatsappCta && (
                        <a
                          href={buildWhatsappHref(businessProfile.whatsappNumber || businessProfile.contactNumber)}
                          rel="noopener noreferrer"
                          target="_blank"
                          className="flex items-center gap-2.5 text-sm text-on-surface-variant hover:text-white transition-colors"
                        >
                          <span className="material-symbols-outlined text-[#DC2626] text-[18px]">chat</span>
                          <span>WhatsApp Reception</span>
                        </a>
                      )}
                      <div className="flex items-center gap-2.5 text-sm text-on-surface-variant">
                        <span className="material-symbols-outlined text-[#DC2626] text-[18px]">mail</span>
                        <span className="break-all">{businessProfile.email}</span>
                      </div>
                      {businessProfile.instagramUrl && (
                        <a
                          href={businessProfile.instagramUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                          className="flex items-center gap-2.5 text-sm text-on-surface-variant hover:text-white transition-colors"
                        >
                          <span className="material-symbols-outlined text-[#DC2626] text-[18px]">photo_camera</span>
                          <span>{businessProfile.instagramHandle || '@gymrevolution23'}</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="pt-4 mt-4 border-t border-outline-variant/30 text-xs text-on-surface-variant flex items-center justify-between">
                    <span>Active Inquiries</span>
                    <a
                      href="#contact"
                      className="text-[#DC2626] hover:underline font-medium"
                    >
                      Fill Online Form
                    </a>
                  </div>
                </div>
              </div>

              {/* Full-width Map View */}
              <div className="w-full rounded-2xl overflow-hidden border border-outline-variant/30 shadow-2xl relative aspect-[16/9] md:aspect-[21/9] min-h-[380px] bg-surface-container">
                <iframe
                  allowFullScreen
                  className="w-full h-full border-0 filter contrast-[1.1] grayscale hover:grayscale-0 transition-all duration-300"
                  height="380"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  src={
                    s.location.mapEmbedUrl ||
                    DEFAULT_WEBSITE_CONTENT.sections.location.mapEmbedUrl
                  }
                  title={`${businessProfile.gymName} Location Map`}
                  width="100%"
                />
              </div>
            </div>
          </section>
        )}

        {/* SECTION 18: COMPREHENSIVE FINAL FOOTER */}
        <footer className="w-full bg-surface-container-lowest border-t border-outline-variant/30 pt-20 pb-12 relative">
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 pb-16 border-b border-outline-variant/30">
              <div className="lg:col-span-4 space-y-4">
                <div className="flex items-center gap-space-md">
                  <img
                    alt={`${businessProfile.gymName} Logo`}
                    className="h-14 w-14 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                    src={businessProfile.logoUrl}
                  />
                  <span className="font-headline-sm text-headline-sm uppercase tracking-wider text-white">
                    {businessProfile.gymName}
                  </span>
                </div>
                <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed max-w-sm">
                  {businessProfile.description}
                </p>
                <div className="pt-2 flex items-center gap-4">
                  <a
                    aria-label={`Call ${businessProfile.gymName}`}
                    className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-[#DC2626] transition-colors border border-outline-variant/30"
                    href={buildPhoneHref(businessProfile.contactNumber)}
                  >
                    <span className="material-symbols-outlined text-[20px]">call</span>
                  </a>
                  {globalFeatures.showWhatsappCta && (
                    <a
                      aria-label="Chat on WhatsApp"
                      className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-[#DC2626] transition-colors border border-outline-variant/30"
                      href={buildWhatsappHref(
                        businessProfile.whatsappNumber || businessProfile.contactNumber
                      )}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <span className="material-symbols-outlined text-[20px]">chat</span>
                    </a>
                  )}
                  {businessProfile.instagramUrl && (
                    <a
                      aria-label="Follow on Instagram"
                      className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-[#DC2626] transition-colors border border-outline-variant/30"
                      href={businessProfile.instagramUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                    </a>
                  )}
                  {businessProfile.facebookUrl &&
                    businessProfile.facebookUrl !== 'https://www.facebook.com/' && (
                      <a
                        aria-label="Follow on Facebook"
                        className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-[#DC2626] transition-colors border border-outline-variant/30"
                        href={businessProfile.facebookUrl}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        <span className="material-symbols-outlined text-[20px]">public</span>
                      </a>
                    )}
                </div>
              </div>
              {globalBehaviour.footerShowQuickLinks && (
                <div className="lg:col-span-2 space-y-4">
                  <h4 className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                    NAVIGATION
                  </h4>
                  <ul className="space-y-2.5 font-label-md text-label-md uppercase tracking-wider">
                    {vis.hero && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#hero">
                          Home
                        </a>
                      </li>
                    )}
                    {vis.about && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#about">
                          About Us
                        </a>
                      </li>
                    )}
                    {vis.facilities && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#facilities">
                          Facilities
                        </a>
                      </li>
                    )}
                    {vis.training && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#training">
                          Training
                        </a>
                      </li>
                    )}
                    {vis.trainers && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#trainers">
                          Staff
                        </a>
                      </li>
                    )}
                  </ul>
                </div>
              )}
              {globalBehaviour.footerShowPrograms && (
                <div className="lg:col-span-2 space-y-4">
                  <h4 className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                    EXPLORE
                  </h4>
                  <ul className="space-y-2.5 font-label-md text-label-md uppercase tracking-wider">
                    {vis.classes && globalFeatures.showClassSchedulePublic && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#classes">
                          Group Classes
                        </a>
                      </li>
                    )}
                    {vis.membership && globalFeatures.showPricingOnPublicSite && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#membership">
                          Memberships
                        </a>
                      </li>
                    )}
                    {vis.gallery && globalFeatures.showGalleryPublic && liveGalleryItems.length > 0 && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#gallery">
                          Gallery
                        </a>
                      </li>
                    )}
                    {vis.faq && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#faq">
                          FAQ
                        </a>
                      </li>
                    )}
                    {vis.contact && (
                      <li>
                        <a className="text-on-surface-variant hover:text-white transition-colors" href="#contact">
                          Contact
                        </a>
                      </li>
                    )}
                  </ul>
                </div>
              )}
              <div className="lg:col-span-4 space-y-4">
                <h4 className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                  LOCATION &amp; CONTACT
                </h4>
                <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                  {businessProfile.address}
                </p>
                <div className="space-y-1 pt-1 font-body-sm text-body-sm">
                  <p className="text-white">
                    <span className="text-on-surface-variant">Phone:</span>{' '}
                    {businessProfile.contactNumber}
                  </p>
                  {businessProfile.instagramHandle && (
                    <p className="text-white">
                      <span className="text-on-surface-variant">Instagram:</span>{' '}
                      {businessProfile.instagramHandle}
                    </p>
                  )}
                  {globalBehaviour.footerShowHours && (
                    <p className="text-white">
                      <span className="text-on-surface-variant">Hours:</span> Mon–Sat{' '}
                      {policies.operatingHours.monday} | Sun {policies.operatingHours.sunday}
                    </p>
                  )}
                </div>
              </div>
            </div>
            <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 font-body-sm text-body-sm text-on-surface-variant">
              <p>
                © {new Date().getFullYear()} {businessProfile.gymName}. All rights reserved.
              </p>
              <div className="flex items-center gap-6 font-label-sm text-label-sm uppercase tracking-wider">
                <a
                  className="hover:text-white transition-colors"
                  href="#hero"
                  onClick={(e) => {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Back To Top
                </a>
                <span className="text-outline-variant">•</span>
                <button
                  type="button"
                  onClick={() => {
                    if (editorMode || onNavigateEditorPage) {
                      onNavigateEditorPage?.('/contact');
                      return;
                    }
                    navigate('/contact');
                  }}
                  className="hover:text-white transition-colors uppercase cursor-pointer"
                >
                  Contact Support
                </button>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Homepage Gallery Media Lightbox */}
      {activeGalleryItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeGalleryItem.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/92 p-4"
          onClick={() => setActiveGalleryItem(null)}
        >
          <div
            className="relative w-full max-w-4xl rounded-xl border border-[#303030] bg-[#171717] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#303030] px-5 py-3.5">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#DC2626]">
                  {activeGalleryItem.category}
                </span>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  {activeGalleryItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveGalleryItem(null)}
                aria-label="Close gallery preview"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#303030] text-[#B8B8B8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#090909] p-4">
              {activeGalleryItem.mediaType === 'video' ? (
                <SmartVideoPlayer
                  src={activeGalleryItem.mediaUrl}
                  poster={activeGalleryItem.thumbnailUrl}
                  title={activeGalleryItem.title}
                  className="aspect-video w-full max-h-[70vh]"
                />
              ) : (
                <div className="max-h-[68vh] w-full overflow-hidden flex items-center justify-center">
                  <SmartMediaImage
                    src={activeGalleryItem.mediaUrl}
                    alt={activeGalleryItem.title}
                    className="max-h-[68vh] w-auto object-contain mx-auto"
                  />
                </div>
              )}
            </div>
            {activeGalleryItem.description && (
              <div className="px-5 py-3.5 text-xs text-[#B8B8B8] border-t border-[#303030]">
                {activeGalleryItem.description}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
