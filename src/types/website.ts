import { GalleryCategory } from './platform';

export type WebsiteSectionKey =
  | 'hero'
  | 'about'
  | 'facilities'
  | 'training'
  | 'trainers'
  | 'classes'
  | 'membership'
  | 'benefits'
  | 'offers'
  | 'testimonials'
  | 'gallery'
  | 'enquiryBanner'
  | 'faq'
  | 'contact'
  | 'location'
  | 'hours'
  | 'finalCta';

export const WEBSITE_SECTION_META: Array<{
  key: WebsiteSectionKey;
  label: string;
  anchorId: string;
  description: string;
}> = [
  { key: 'hero', label: 'Hero Banner', anchorId: 'hero', description: 'Top headline, hero photo, CTAs, and 3 key standards.' },
  { key: 'about', label: 'About Section', anchorId: 'about', description: 'Gym story introduction, featured photo, callout, and 3 pillars.' },
  { key: 'facilities', label: 'Facilities & Equipment', anchorId: 'facilities', description: 'Facility cards, imagery, and tour callout banner.' },
  { key: 'training', label: 'Training Programs', anchorId: 'training', description: 'Homepage training programs showcase and service highlights.' },
  { key: 'trainers', label: 'Coaching Staff', anchorId: 'trainers', description: 'Coaches and fitness staff roster showcase.' },
  { key: 'classes', label: 'Group Fitness Classes', anchorId: 'classes', description: 'Featured group studio classes and front-desk batch notice.' },
  { key: 'membership', label: 'Membership Plans', anchorId: 'membership', description: 'Section headings and desk notice above live membership plans.' },
  { key: 'benefits', label: 'Member Privileges', anchorId: 'benefits', description: 'Included membership benefits and 1-on-1 training note.' },
  { key: 'offers', label: 'Seasonal Offers', anchorId: 'offers', description: 'Promotional packages and limited-time offer cards.' },
  { key: 'testimonials', label: 'Testimonials', anchorId: 'testimonials', description: 'Member reviews showcase (hidden live until published reviews exist).' },
  { key: 'gallery', label: 'Gym Gallery', anchorId: 'gallery', description: 'On-site facility gallery photos and videos.' },
  { key: 'enquiryBanner', label: 'Front Desk Callout', anchorId: 'membership-enquiry', description: 'Quick Call & WhatsApp front desk registration callout.' },
  { key: 'faq', label: 'FAQs', anchorId: 'faq', description: 'Frequently asked questions accordion items.' },
  { key: 'contact', label: 'Contact & Enquiry Form', anchorId: 'contact', description: 'Homepage contact details and live Firestore enquiry form.' },
  { key: 'location', label: 'Location & Google Maps', anchorId: 'location', description: 'Address highlight, directions CTA, and embedded Google map.' },
  { key: 'hours', label: 'Opening Hours', anchorId: 'hours', description: '7-day opening hours timetable synced with Club Settings.' },
  { key: 'finalCta', label: 'Bottom Call-To-Action', anchorId: 'final-cta', description: 'Bottom banner heading, background visual, and action buttons.' },
];

export type WebsiteVisibilityMap = Record<WebsiteSectionKey, boolean>;

export interface WebsiteStandardCard {
  id: string;
  icon: string;
  title: string;
  description: string;
}

export interface WebsitePillarCard {
  id: string;
  icon: string;
  title: string;
  description: string;
}

export interface WebsiteFacilityCard {
  id: string;
  title: string;
  description: string;
  tag: string;
  imageUrl: string;
  imageAlt: string;
  storagePath?: string;
}

export interface WebsiteHighlightCard {
  id: string;
  icon: string;
  title: string;
  description: string;
  tag: string;
}

export interface WebsiteTrainerCard {
  id: string;
  name: string;
  specialty: string;
  roleTitle: string;
  credentials: string;
  bio: string;
  footerTag: string;
  imageUrl: string;
  imageAlt: string;
  storagePath?: string;
}

export interface WebsiteStudioClassCard {
  id: string;
  title: string;
  badge: string;
  icon: string;
  description: string;
  footerTag: string;
  imageUrl: string;
  imageAlt: string;
  storagePath?: string;
}

export interface WebsiteBenefitCard {
  id: string;
  icon: string;
  title: string;
  description: string;
  footerTag: string;
}

export interface WebsiteOfferCard {
  id: string;
  badge: string;
  durationBadge: string;
  title: string;
  description: string;
  priceDisplay: string;
  priceSuffix: string;
  features: string[];
  ctaLabel: string;
  ctaLink: string;
}

export interface WebsiteFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface WebsiteProgramItem {
  id: string;
  category: 'Strength' | 'Conditioning' | 'Functional & Combat' | 'Personal Coaching';
  title: string;
  summary: string;
  equipmentFocus: string;
  targetAudience: string;
  imageUrl: string;
  imageAlt: string;
  storagePath?: string;
  icon?: string;
  tag?: string;
  visible: boolean;
  featuredOnHome: boolean;
}

export interface WebsiteGalleryItem {
  id: string;
  title: string;
  description: string;
  category: Exclude<GalleryCategory, 'All'>;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  storagePath?: string;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string;
  featuredWide?: boolean;
  visible: boolean;
  createdAtIso: string;
}

export interface WebsiteTestimonialItem {
  id: string;
  memberName: string;
  contextLabel: string;
  quote: string;
  rating: number;
  photoUrl?: string;
  photoStoragePath?: string;
  status: 'draft' | 'published';
  visible: boolean;
  createdAtIso: string;
}

export interface WebsiteAboutPageContent {
  eyebrow: string;
  headline: string;
  storyParagraphs: string[];
  environmentImageUrl: string;
  environmentImageAlt: string;
  environmentStoragePath?: string;
  philosophyTitle: string;
  philosophyPoints: Array<{ id: string; label: string; detail: string }>;
  facilityZonesTitle: string;
  facilityZones: Array<{ id: string; name: string; note: string }>;
  whyChooseTitle: string;
  whyChoosePillars: Array<{ id: string; indexLabel: string; title: string; description: string }>;
  equipmentZonesTitle: string;
  equipmentOverview: Array<{ id: string; zone: string; details: string }>;
}

export interface WebsiteSectionsData {
  hero: {
    eyebrow: string;
    headlineLine1: string;
    headlineLine2: string;
    headlineHighlight: string;
    subtitle: string;
    backgroundImageUrl: string;
    backgroundImageAlt: string;
    backgroundStoragePath?: string;
    primaryCtaLabel: string;
    primaryCtaLink: string;
    secondaryCtaLabel: string;
    secondaryCtaLink: string;
    standards: WebsiteStandardCard[];
  };
  about: {
    eyebrow: string;
    title: string;
    imageUrl: string;
    imageAlt: string;
    imageStoragePath?: string;
    imageBadgeLabel: string;
    imageBadgeTitle: string;
    paragraph1: string;
    paragraph2: string;
    calloutTitle: string;
    calloutBody: string;
    pillars: WebsitePillarCard[];
  };
  facilities: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteFacilityCard[];
    disclaimerText: string;
    ctaLabel: string;
    ctaLink: string;
  };
  training: {
    eyebrow: string;
    title: string;
    subtitle: string;
    highlightsEyebrow: string;
    highlightsTitle: string;
    highlightsSubtitle: string;
    highlights: WebsiteHighlightCard[];
    philosophyEyebrow: string;
    philosophyQuote: string;
    philosophyBadge: string;
  };
  trainers: {
    eyebrow: string;
    title: string;
    subtitle: string;
    badgeText: string;
    items: WebsiteTrainerCard[];
  };
  classes: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteStudioClassCard[];
    noticeText: string;
    ctaLabel: string;
    ctaLink: string;
  };
  membership: {
    eyebrow: string;
    title: string;
    subtitle: string;
    deskNote: string;
    deskCtaLabel: string;
    deskCtaLink: string;
  };
  benefits: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteBenefitCard[];
    ptNoteTitle: string;
    ptNoteBody: string;
  };
  offers: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteOfferCard[];
  };
  testimonials: {
    eyebrow: string;
    title: string;
    subtitle: string;
  };
  gallery: {
    eyebrow: string;
    title: string;
    subtitle: string;
  };
  enquiryBanner: {
    eyebrow: string;
    title: string;
    subtitle: string;
    footnote: string;
  };
  faq: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteFaqItem[];
  };
  contact: {
    eyebrow: string;
    titlePrefix: string;
    subtitle: string;
    formTitle: string;
    formSubtitle: string;
    submitLabel: string;
  };
  location: {
    eyebrow: string;
    title: string;
    subtitle: string;
    directionsLabel: string;
    mapEmbedUrl: string;
  };
  hours: {
    eyebrow: string;
    title: string;
    subtitle: string;
    badgeText: string;
  };
  finalCta: {
    eyebrow: string;
    title: string;
    subtitle: string;
    backgroundImageUrl: string;
    backgroundImageAlt: string;
    backgroundStoragePath?: string;
    primaryCtaLabel: string;
    primaryCtaLink: string;
    secondaryCtaLabel: string;
    secondaryCtaLink: string;
  };
}

export interface WebsiteContentBundle {
  schemaVersion: number;
  sectionVisibility: WebsiteVisibilityMap;
  sections: WebsiteSectionsData;
  programs: WebsiteProgramItem[];
  galleryItems: WebsiteGalleryItem[];
  testimonials: WebsiteTestimonialItem[];
  aboutPage: WebsiteAboutPageContent;
}

export interface WebsiteAdminDoc extends WebsiteContentBundle {
  docId: 'draft';
  status: 'draft' | 'published';
  hasUnpublishedChanges: boolean;
  lastUpdatedAtIso?: string;
  lastUpdatedBy: string;
  lastUpdatedByName?: string;
  lastPublishedAtIso?: string;
  lastPublishedBy?: string;
}

export interface WebsitePublicDoc extends WebsiteContentBundle {
  docId: 'live';
  status: 'published';
  lastPublishedAtIso?: string;
  lastPublishedBy: string;
  lastPublishedByName?: string;
}

export const DEFAULT_WEBSITE_VISIBILITY: WebsiteVisibilityMap = {
  hero: true,
  about: true,
  facilities: true,
  training: true,
  trainers: true,
  classes: true,
  membership: true,
  benefits: true,
  offers: true,
  testimonials: true,
  gallery: true,
  enquiryBanner: true,
  faq: true,
  contact: true,
  location: true,
  hours: true,
  finalCta: true,
};

export const DEFAULT_WEBSITE_CONTENT: WebsiteContentBundle = {
  schemaVersion: 1,
  sectionVisibility: { ...DEFAULT_WEBSITE_VISIBILITY },
  sections: {
    hero: {
      eyebrow: 'THE BIGGEST GYM IN NEW SHAHIBAUG',
      headlineLine1: 'TRANSFORM',
      headlineLine2: 'YOUR',
      headlineHighlight: 'LIMITS',
      subtitle:
        'Welcome to GYM REVOLUTION. A dedicated fitness space equipped for strength training, cardio, and everyday workout goals.',
      backgroundImageUrl:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDICmgGuBEMvd93xdxapzlSAOVCOT8BUu-5hogrLXIc8kx__Rx_sbn-rL0l7Jgt526cKAwkZMadZlGTDf7yEj1YsjLqWIxIFn_d5qHq-tagFDOA6QNS7aFN4MHZXgCbe1_ckweCuOrDcnR0l6icC9mLuSm7Fj1wbMc1Cn6DTppHYO5A8IdzCTTM0V_bjb6xk4iKwpKzOUiSjL9tTtigDowHkYOMDQCdDTcB3Z_B-geB',
      backgroundImageAlt: 'Gym Revolution elite training environment featuring heavy racks and dark architectural lighting',
      primaryCtaLabel: 'Join Now',
      primaryCtaLink: '/signup',
      secondaryCtaLabel: 'Explore Gym',
      secondaryCtaLink: '#facilities',
      standards: [
        {
          id: 'std-1',
          icon: 'verified',
          title: 'STRENGTH',
          description: 'Barbells, dumbbells, benches, and workout racks',
        },
        {
          id: 'std-2',
          icon: 'lock_open_right',
          title: 'CARDIO',
          description: 'Equipment for endurance and everyday fitness',
        },
        {
          id: 'std-3',
          icon: 'layers',
          title: 'COMMUNITY',
          description: 'A welcoming space for all fitness levels',
        },
      ],
    },
    about: {
      eyebrow: 'WHO WE ARE',
      title: 'MORE THAN JUST A GYM',
      imageUrl: '/src/assets/images/regenerated_image_1796311908036.png',
      imageAlt: 'Focused athletic man training in GYM REVOLUTION',
      imageBadgeLabel: 'CONSISTENCY & EFFORT',
      imageBadgeTitle: 'TRAIN AT YOUR OWN PACE.',
      paragraph1:
        'GYM REVOLUTION is a welcoming fitness space where members can work towards their personal health and fitness goals using our available gym facilities and training services.',
      paragraph2:
        'Whether you are focused on building strength, improving cardiovascular endurance, or maintaining an active routine, our gym provides the essential equipment and environment to support your progress.',
      calloutTitle: 'Strength starts here!',
      calloutBody: 'Be strong, be healthy — only at Gym Revolution.',
      pillars: [
        {
          id: 'abt-p1',
          icon: 'hardware',
          title: 'STRENGTH EQUIPMENT',
          description: 'Access to barbells, dumbbells, benches, and workout machines for full-body training.',
        },
        {
          id: 'abt-p2',
          icon: 'bolt',
          title: 'WELCOMING ATMOSPHERE',
          description: 'A focused, supportive environment suited for both beginners and experienced lifters.',
        },
        {
          id: 'abt-p3',
          icon: 'space_dashboard',
          title: 'TRAINING SERVICES',
          description: 'Guidance and structured workout options available to help you stay consistent.',
        },
      ],
    },
    facilities: {
      eyebrow: 'FACILITY OVERVIEW',
      title: 'GYM FACILITIES & EQUIPMENT',
      subtitle: 'Essential equipment and training areas available for strength, cardio, and general fitness.',
      items: [
        {
          id: 'fac-1',
          title: 'TITANIUM IRON & PLATE MATRIX',
          description: 'Equipped with biometric resistance pods and precision-calibrated dumbbells ranging from 2 kg to 60 kg.',
          tag: 'BIOMETRIC RESISTANCE',
          imageUrl:
            'https://lh3.googleusercontent.com/aida-public/AB6AXuC3aXcGrFTWulo3oartHu6yMzxBMuJa8Lhk4Ol19bdr2iUMib8BiSafP34ZPCQYra4SQKzCC-juznOE10Bqt5xHFUwE9-XtRCF1-ysV9EpuGep2RHMU6_3JDsLOxFPW-uTAiwTYgsnzWiQVnammVm9NaFi7uqWvFUUXhTDj7bOtrVAZSQw7sFlYwuh8I4J9xOdZDzxZ0hSASkNMyfgjIIT4K-R-ZRvNjrHrCh3cWALm',
          imageAlt: 'Heavy duty power rack station with calibrated weight plates',
        },
        {
          id: 'fac-2',
          title: 'HYPER-VELOCITY CARDIO ARENA',
          description: 'Features kinetic self-powered runners, simulated altitude stair climbers, and virtual rowing decks.',
          tag: 'KINETIC ENDURANCE',
          imageUrl:
            'https://lh3.googleusercontent.com/aida-public/AB6AXuBgaxZxwUUnxGOXkMx_PC6XhNjRf_PgO9vuuXFTPT__uFWPUh0oGEBvFPyghn2c2iWTkseTkKsSRsYxURRU60wSz33Fd5Opqlaf9q5gR0Od3_vwTAvPF25mkuh7j1O7yCYrccUzZ57QGnb78YudMaimIim9SXN3o06p6Eh9gAmDcL3An3_pHCgaFe7zUlaJjeFxRIOBveQAv_WEYsmofk4vIsLfFBecoog4vays605i',
          imageAlt: 'Commercial treadmills and conditioning cardio arena',
        },
        {
          id: 'fac-3',
          title: 'FREE WEIGHTS & GROUP STUDIO',
          description: 'Dedicated free-weight racks plus studio space used for immersive Zumba, aerobics, and power yoga sessions.',
          tag: 'IMMERSIVE GROUP SESSIONS',
          imageUrl:
            'https://lh3.googleusercontent.com/aida-public/AB6AXuACknMGCa3k9_qCmg06lDrCWp5-9bgQ15eiMx4lhLZ0M1OikQCsknm4doQQ8_4vrgtvf_7RfHAbvbU4TWn58iY4QS88rJExG-nJLgsETBWDYdcrqfYsYu6q1DgSn46BU-pira3KKyFrS-RVdXfIogACo0A7aeE76T1otcylFzRGhH9TFmHwY6VH_c1J1N8Sw75Z6uNBTlVsEUgfoMf8t9iZg1WTVHS1Ec96BU14ukOJ',
          imageAlt: 'Tiered urethane dumbbells on steel weight racks',
        },
        {
          id: 'fac-4',
          title: 'STEAM BATH & RECOVERY LOUNGE',
          description: 'On-site eucalyptus steam bath facilities, private changing rooms, and sanitized recovery lounges.',
          tag: 'SAUNA, STEAM & RECOVERY',
          imageUrl:
            'https://lh3.googleusercontent.com/aida-public/AB6AXuCp0Vq4q9KjEPEG0ZGLKfEN7HcVAdkXWO43N3QH5_QEXztwqNy3abNBtm_kfhH26IE9QiflcYZNW4IZnPq3URPBUy_twzlN760ihTsZJ3xlLgt69x1zDklFYTPIeg5nCcK-1JQzQJWgHNbZJsTdJWkKu4xT6h8aU39_r1GAhzfZK2KsYqnff6eRIA5rQ2egCvVSvwWWolWux5xL7nq2RV3MUYF-h6A5fSBfFY0LXdmt',
          imageAlt: 'Selectorized and plate-loaded machines in dark club interior',
        },
        {
          id: 'fac-5',
          title: 'FUNCTIONAL & CROSSFIT AREA',
          description: 'Artificial green turf strip, battle ropes, heavy tractor tires, medicine balls, and an overhead monkey-bar ladder rig.',
          tag: 'TURF & CONDITIONING RIG',
          imageUrl:
            'https://lh3.googleusercontent.com/aida-public/AB6AXuB8M0hkim3RGXX6BEc1M-dW1ZncH_PkEuuMTXlI7JJA3ggTVRG3g_u1EWaauvNuxvEAglURLqxMUHR7vWKZsRfd4A8LGh59tbl-onbWI79amGfxAFNzRX5-OPah4vMMFWpv_9SDYBswVoOGDcJe9NvY1Q6WsmqyBXpZNVWySCZ5yZt1-qn0PPXlPgR6lFBikhf6d0Y7rM5nHwNuTzHynsPbbWh6Ln7HQn__rNymyk3-',
          imageAlt: 'Turf sprint sled lane with kettlebells and battle ropes',
        },
      ],
      disclaimerText:
        'Facility specifications and equipment orientations are provided during your club walkthrough. Private orientation sessions are available upon enrollment.',
      ctaLabel: 'Schedule A Facility Tour',
      ctaLink: '#contact',
    },
    training: {
      eyebrow: 'TRAINING SERVICES',
      title: 'PURPOSE-BUILT TRAINING PROGRAMS',
      subtitle:
        'Structured workout solutions and dedicated facility access designed around your individual fitness, conditioning, and physique aspirations.',
      highlightsEyebrow: 'ADDED VALUE',
      highlightsTitle: 'FACILITY & SERVICE HIGHLIGHTS',
      highlightsSubtitle:
        'Essential amenities and daily support available across the facility to maximize member consistency and recovery.',
      highlights: [
        {
          id: 'hl-1',
          icon: 'support_agent',
          title: 'GENERAL FLOOR GUIDANCE',
          description:
            'Everyday on-floor staff presence to assist with exercise execution, machine adjustments, and proper lifting form.',
          tag: 'DAILY FLOOR SUPPORT',
        },
        {
          id: 'hl-2',
          icon: 'groups',
          title: 'GROUP BATCH CLASSES',
          description:
            'Dynamic group studio batches for Zumba, aerobics, Power Yoga, and standard Yoga conducted on the dedicated studio floor.',
          tag: 'STUDIO SESSIONS',
        },
        {
          id: 'hl-3',
          icon: 'restaurant',
          title: 'DIET & NUTRITION',
          description:
            'Personalized dietary recommendations and nutritional advice designed to complement and fuel your training routine.',
          tag: 'NUTRITIONAL GUIDANCE',
        },
        {
          id: 'hl-4',
          icon: 'hot_tub',
          title: 'STEAM BATH & SAUNA',
          description:
            'On-site wellness and therapeutic steam bath facilities designed for muscle relaxation, detoxification, and post-workout recovery.',
          tag: 'RECOVERY FACILITY',
        },
      ],
      philosophyEyebrow: 'ATHLETIC PHILOSOPHY',
      philosophyQuote: 'FLEX YOUR EFFORT, NOT JUST YOUR MUSCLES.',
      philosophyBadge: 'GYM REVOLUTION ETHOS',
    },
    trainers: {
      eyebrow: 'COACHING STAFF',
      title: 'CERTIFIED FITNESS STAFF',
      subtitle:
        'Dedicated gym staff available for personal guidance, technique instruction, and motivation.',
      badgeText: 'EXPERIENCED FLOOR COACHES',
      items: [
        {
          id: 'trn-1',
          name: 'Lead Strength Coach',
          specialty: 'STRENGTH & CONDITIONING',
          roleTitle: 'Senior Strength Instructor',
          credentials: 'Certified Strength & Conditioning Specialist',
          bio: 'Dedicated to barbell mastery, structural symmetry, progressive overload, and injury-free athletic performance.',
          footerTag: '1-ON-1 INSTRUCTION',
          imageUrl: '/src/assets/images/trainer_portrait_1795614768836.jpg',
          imageAlt: 'GYM REVOLUTION Strength & Conditioning Coach',
        },
        {
          id: 'trn-2',
          name: 'Recomposition Coach',
          specialty: 'FAT LOSS & HYPERTROPHY',
          roleTitle: 'Conditioning Specialist',
          credentials: 'Certified Nutrition & Metabolic Coach',
          bio: 'Guides sustainable fat loss, metabolic conditioning, and structured muscle definition programs.',
          footerTag: 'TECHNIQUE & FORM',
          imageUrl: '/src/assets/images/program_conditioning_1795614768488.jpg',
          imageAlt: 'GYM REVOLUTION Weight Loss & Hypertrophy Specialist',
        },
        {
          id: 'trn-3',
          name: 'Mobility Specialist',
          specialty: 'FUNCTIONAL & MOBILITY',
          roleTitle: 'Functional Movement Expert',
          credentials: 'Joint Mobility & Calisthenics Specialist',
          bio: 'Focuses on joint health, dynamic flexibility, rotational power, and full-body kinetic mobility.',
          footerTag: 'PROGRAM DESIGN',
          imageUrl: '/src/assets/images/program_boxing_1795614768341.jpg',
          imageAlt: 'GYM REVOLUTION Functional & Mobility Coach',
        },
      ],
    },
    classes: {
      eyebrow: 'STUDIO SESSIONS',
      title: 'GROUP FITNESS CLASSES',
      subtitle:
        'Dynamic group sessions hosted in our dedicated studio floor. Group classes run in batches designed for energy, community, and active wellness.',
      items: [
        {
          id: 'cls-home-1',
          title: 'ZUMBA',
          badge: 'STUDIO FLOOR',
          icon: 'music_note',
          description:
            'High-energy dance fitness sessions set to upbeat music that make cardio fun and engaging. Held in group batches on the studio floor.',
          footerTag: 'DANCE & CARDIO',
          imageUrl:
            'https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd',
          imageAlt: 'Zumba group class in studio',
        },
        {
          id: 'cls-home-2',
          title: 'AEROBICS',
          badge: 'STUDIO FLOOR',
          icon: 'directions_run',
          description:
            'Rhythmic aerobic conditioning and step workouts aimed at boosting stamina, agility, and overall cardiovascular health in a supportive group environment.',
          footerTag: 'STAMINA & AGILITY',
          imageUrl:
            'https://lh3.googleusercontent.com/aida/ALJJyrD2OTF4eTIU3rXRnNGaqFPerFLsTWFrgzDYzZD2KaXKRMKwpKabEd7T_BGi6Ef9Z7fEcp_zBbU6v06CP_LFJY9IdVUxdXWMmZU3X6jMqI4Jh7kpwvOH-yawHJFAos4aO7PyMPCeEqNYe6Ow0yKUz-AxhoWPxm20jjJeovcKcch29tR1L1vVaAUmtERsvGBUSyt9R-_IN8vFxYklu_z7nI0DKTleKxKlVcdrrXA29UA16Q',
          imageAlt: 'Gym aerobics studio floor',
        },
        {
          id: 'cls-home-3',
          title: 'YOGA',
          badge: 'STUDIO FLOOR',
          icon: 'self_improvement',
          description:
            'Mindful movement, flexibility, and core stability sessions focusing on mobility, breathing, and balanced physical wellness.',
          footerTag: 'FLEXIBILITY & MOBILITY',
          imageUrl: '/src/assets/images/yoga_mobility_studio_1795623788299.jpg',
          imageAlt: 'Yoga and stretching in studio',
        },
      ],
      noticeText:
        'Studio batches and enrollment schedules are updated live in our Class Schedule. Contact or visit the front desk for batch timings.',
      ctaLabel: 'View Full Class Schedule',
      ctaLink: '/schedule',
    },
    membership: {
      eyebrow: 'MEMBERSHIP TIERS & RATES',
      title: 'MEMBERSHIP PLANS',
      subtitle:
        'Flexible membership packages designed for individual fitness, couples, and training groups.',
      deskNote:
        'Quarterly and half-yearly options are available through our membership plans and front desk. Reach out for custom corporate or group enrollment.',
      deskCtaLabel: 'Enquire At Desk',
      deskCtaLink: '#contact',
    },
    benefits: {
      eyebrow: 'MEMBER PRIVILEGES',
      title: "WHAT'S INCLUDED IN YOUR MEMBERSHIP",
      subtitle: 'Core membership benefits included across general floor and studio packages.',
      items: [
        {
          id: 'ben-1',
          icon: 'exercise',
          title: 'STANDARD GYM FLOOR ACCESS',
          description:
            'Full use of pin-loaded, plate-loaded machines, Olympic barbells, dumbbells 1kg–45kg, and imported cardio units.',
          footerTag: 'UNRESTRICTED ACCESS',
        },
        {
          id: 'ben-2',
          icon: 'fitness_center',
          title: 'GENERAL FLOOR STAFF GUIDANCE',
          description:
            'Floor staff available to assist with proper form, equipment orientation, machine setups, and safe lifting routines.',
          footerTag: 'DAILY SUPERVISION',
        },
        {
          id: 'ben-3',
          icon: 'sports_gymnastics',
          title: 'GROUP STUDIO BATCHES',
          description:
            'Access to scheduled studio sessions including Zumba, Aerobics, Power Yoga, and standard Yoga on the dedicated studio floor.',
          footerTag: 'COMMUNITY BATCHES',
        },
        {
          id: 'ben-4',
          icon: 'hot_tub',
          title: 'STEAM BATH & RECOVERY',
          description:
            'Access to on-site steam bath and sauna facilities for post-workout muscle relief, tension release, and accelerated recovery.',
          footerTag: 'POST-WORKOUT CARE',
        },
      ],
      ptNoteTitle: 'Note on 1-on-1 Personal Training',
      ptNoteBody:
        'Dedicated one-to-one personal training is a separately billed coaching service tailored to bodybuilding, fat loss, and athletic goals. Contact our coaching staff or front desk for personalized consultation.',
    },
    offers: {
      eyebrow: 'PERIODIC PROMOTIONS',
      title: 'SEASONAL & LIMITED-TIME OFFERS',
      subtitle: 'Featured promotional packages available at reception and during membership onboarding.',
      items: [
        {
          id: 'off-1',
          badge: 'SEASONAL OFFER',
          durationBadge: '12 + 1 MONTH',
          title: '13-MONTH EXTENDED PLAN',
          description:
            'Receive an extra 1 month complimentary on an annual membership registration. Maximizing your continuous training commitment with zero disruption.',
          priceDisplay: '₹4,999',
          priceSuffix: 'for 13 Months',
          features: [
            'Extra 1 month complimentary athletic training',
            'All gym facilities, turf, and studio batches included',
          ],
          ctaLabel: 'Enquire Now',
          ctaLink: '#contact',
        },
        {
          id: 'off-2',
          badge: 'SEASONAL SPECIAL',
          durationBadge: '24 MONTHS',
          title: '24-MONTH TWO-YEAR COMMITMENT',
          description:
            'The ultimate long-term fitness investment for committed members. Lock in our lowest per-month rate for a full two consecutive years.',
          priceDisplay: '₹7,999',
          priceSuffix: 'for 24 Months',
          features: [
            'Guaranteed price freeze for 2 full calendar years',
            'Unrestricted floor, studio floor & recovery steam bath',
          ],
          ctaLabel: 'Enquire Now',
          ctaLink: '#contact',
        },
      ],
    },
    testimonials: {
      eyebrow: 'COMMUNITY VOICES',
      title: 'MEMBER EXPERIENCES',
      subtitle: 'Verified stories and training feedback from GYM REVOLUTION members.',
    },
    gallery: {
      eyebrow: 'ON-SITE ENVIRONMENT',
      title: 'GYM REVOLUTION GALLERY',
      subtitle: 'Explore real photographs and training highlights from our workout zones and studio floor.',
    },
    enquiryBanner: {
      eyebrow: 'FRONT DESK & REGISTRATION',
      title: 'READY TO START YOUR FITNESS JOURNEY?',
      subtitle:
        'Get in touch directly with our front desk for confirmed rates, batch timings, quarterly & half-yearly options, or an on-site gym walkthrough.',
      footnote:
        'Reach out via Call or WhatsApp to get the latest pricing, trial visits, and ongoing seasonal offers.',
    },
    faq: {
      eyebrow: 'FREQUENTLY ASKED QUESTIONS',
      title: 'CLEAR ANSWERS FOR YOUR FITNESS JOURNEY',
      subtitle:
        'Find key information regarding our gym equipment, personal coaching options, membership terms, and facility schedules.',
      items: [
        {
          id: 'faq-1',
          question: 'What facilities and equipment are available at GYM REVOLUTION?',
          answer:
            'We offer pin-loaded and plate-loaded strength and isolation machines, Olympic barbells and dumbbells up to 45kg, commercial treadmills, cross-trainers, stationary bikes, a functional CrossFit area with turf strip, battle ropes, and tires, a dedicated group fitness studio, and an on-site steam bath.',
        },
        {
          id: 'faq-2',
          question: 'Do you provide personal training?',
          answer:
            'Yes, dedicated 1-on-1 personal coaching is available with tailored workout programming, form correction, and goal tracking. Personal training is a separately scheduled service—contact our front desk for personal coaching packages.',
        },
        {
          id: 'faq-3',
          question: 'Are group classes like Zumba, aerobics and yoga available?',
          answer:
            'Yes, we run regular group batch sessions on our dedicated studio floor covering Zumba, aerobics, standard yoga, and power yoga. Batches are open to active members.',
        },
        {
          id: 'faq-4',
          question: 'Is staff guidance included with membership?',
          answer:
            'General gym floor staff are on duty during operational hours to assist with machine setup, proper lifting form, and exercise safety at no extra cost. Dedicated 1-on-1 personal coaching is available separately.',
        },
        {
          id: 'faq-5',
          question: 'Do you provide diet and nutrition guidance?',
          answer:
            'Basic dietary recommendations and nutrition guidance are available to complement your training routine. Please consult our coaching staff or front desk for custom meal plans.',
        },
        {
          id: 'faq-6',
          question: 'What membership plans are available?',
          answer:
            'We provide monthly, annual, couple, and group packages, along with seasonal promotions. Quarterly and half-yearly options can be inquired directly at the front desk.',
        },
        {
          id: 'faq-7',
          question: 'Is steam bath access included?',
          answer:
            'Yes, access to our on-site steam bath and recovery facilities is included in general membership for post-workout rejuvenation.',
        },
        {
          id: 'faq-8',
          question: 'How can I enquire about membership?',
          answer:
            'You can reach us directly via phone or WhatsApp, submit our online enquiry form on this page, or visit our front desk at New Shahibaug.',
        },
      ],
    },
    contact: {
      eyebrow: 'GET IN TOUCH',
      titlePrefix: 'CONNECT WITH',
      subtitle:
        'Contact our front desk directly or submit your membership enquiry below for quick registration assistance.',
      formTitle: 'SUBMIT A MEMBERSHIP ENQUIRY',
      formSubtitle:
        'Fill out your training preferences and our front desk will get in touch with registration details.',
      submitLabel: 'SUBMIT ENQUIRY',
    },
    location: {
      eyebrow: 'VISIT OUR FACILITY',
      title: 'CONVENIENT ACCESS ON SP RING ROAD',
      subtitle:
        'Located conveniently on Sardar Patel Ring Road in Nana Chiloda with seamless connectivity and dedicated parking.',
      directionsLabel: 'GET DIRECTIONS',
      mapEmbedUrl:
        'https://maps.google.com/maps?q=SF-3,+Vedant+Aeon,+Sardar+Patel+Ring+Rd,+Nana+Chiloda,+Ahmedabad,+Gujarat+382330&t=&z=15&ie=UTF8&iwloc=&output=embed',
    },
    hours: {
      eyebrow: 'OPERATING HOURS',
      title: 'TRAIN ON YOUR SCHEDULE',
      subtitle:
        'Flexible daily gym hours from early morning to late night, open seven days a week to support consistent training routines.',
      badgeText: 'OPEN 7 DAYS A WEEK',
    },
    finalCta: {
      eyebrow: 'START TRAINING TODAY',
      title: 'YOUR FITNESS REVOLUTION STARTS NOW!',
      subtitle: 'STRONGER. FITTER. BETTER. ONE REP AT A TIME!',
      backgroundImageUrl: '/src/assets/images/hero_gym_floor_1795614767619.jpg',
      backgroundImageAlt: 'Gym Revolution facility background',
      primaryCtaLabel: 'ENQUIRE NOW',
      primaryCtaLink: '#contact',
      secondaryCtaLabel: 'MEMBERSHIPS',
      secondaryCtaLink: '#membership',
    },
  },
  programs: [
    {
      id: 'prog-strength',
      category: 'Strength',
      title: 'STRENGTH TRAINING',
      summary:
        'Progressive strength workouts utilizing our pin-loaded and plate-loaded isolation machines, Olympic barbells, and dumbbells.',
      equipmentFocus: 'Squat racks, Olympic barbells, calibrated plates, and benches.',
      targetAudience: 'Beginners through experienced lifters',
      imageUrl: '/src/assets/images/program_strength_1795614767588.jpg',
      imageAlt: 'Strength training with barbells and racks',
      icon: 'fitness_center',
      tag: 'MACHINES & FREE WEIGHTS',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-weight-loss',
      category: 'Conditioning',
      title: 'WEIGHT LOSS TRAINING',
      summary:
        'Active fitness training combining metabolic conditioning, cardio floor equipment, steady floor guidance, and practical diet tips.',
      equipmentFocus: 'Rowers, curved treadmills, air bikes, and conditioning floor.',
      targetAudience: 'All fitness levels with scalable pace',
      imageUrl: '/src/assets/images/program_conditioning_1795614768488.jpg',
      imageAlt: 'Weight loss and conditioning workouts',
      icon: 'local_fire_department',
      tag: 'CARDIO & NUTRITION',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-hypertrophy',
      category: 'Strength',
      title: 'MUSCLE BUILDING',
      summary:
        'Targeted resistance regimens integrating heavy free weights, specialized machines, and hypertrophy volume training.',
      equipmentFocus: 'Full free-weight section, plate-loaded machines, and cable stations.',
      targetAudience: 'Lifters focused on physique & lean mass',
      imageUrl: '/src/assets/images/muscle_building_floor_1795623790016.jpg',
      imageAlt: 'Muscle building gym floor and heavy weights',
      icon: 'view_in_ar',
      tag: 'HYPERTROPHY & VOLUME',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-cardio',
      category: 'Conditioning',
      title: 'CARDIO TRAINING',
      summary:
        'Cardiovascular endurance workouts utilizing commercial treadmills, cross-trainers, stationary bikes, and studio sessions.',
      equipmentFocus: 'Commercial treadmills, stair climbers, cross-trainers, and bikes.',
      targetAudience: 'Endurance builders & heart-health focused members',
      imageUrl: '/src/assets/images/facility_interior_1795614768565.jpg',
      imageAlt: 'Cardio endurance and gym interior equipment',
      icon: 'monitor_heart',
      tag: 'ENDURANCE & STUDIO',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-functional',
      category: 'Functional & Combat',
      title: 'FUNCTIONAL TRAINING',
      summary:
        'Dynamic movement routines executed on our dedicated artificial green turf strip with battle ropes, tires, and rig drills.',
      equipmentFocus: 'Artificial turf track, battle ropes, kettlebells, medicine balls, and rig.',
      targetAudience: 'Athletic conditioning & mobility development',
      imageUrl: '/src/assets/images/program_boxing_1795614768341.jpg',
      imageAlt: 'Functional training with boxing and turf drills',
      icon: 'sprint',
      tag: 'TURF & RIG DRILLS',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-pt',
      category: 'Personal Coaching',
      title: 'PERSONAL TRAINING',
      summary:
        'Dedicated 1-on-1 personalized coaching addressing specific goals like fat loss, muscular development, and form technique.',
      equipmentFocus: 'Full-facility access plus dedicated assessment and coach tracking.',
      targetAudience: 'Members seeking individualized programming',
      imageUrl: '/src/assets/images/trainer_portrait_1795614768836.jpg',
      imageAlt: 'Personal training coach guidance',
      icon: 'sports',
      tag: '1-ON-1 COACHING',
      visible: true,
      featuredOnHome: true,
    },
  ],
  galleryItems: [],
  testimonials: [],
  aboutPage: {
    eyebrow: 'About Gym Revolution',
    headline: 'Built for Focused Training and Long-Term Progression',
    storyParagraphs: [
      'GYM REVOLUTION is built in New Shahibaug to give members a disciplined, well-equipped space where consistent effort leads to measurable results.',
      'From heavy free weights and commercial cardio equipment to turf conditioning and dedicated group studio batches, every zone supports real progression at every fitness level.',
    ],
    environmentImageUrl: '/src/assets/images/facility_interior_1795614768565.jpg',
    environmentImageAlt: 'Organized free-weight and dumbbell zone inside GYM REVOLUTION',
    philosophyTitle: 'Training Philosophy',
    philosophyPoints: [
      {
        id: 'phil-1',
        label: 'Progressive Fundamentals',
        detail: 'Prioritize safe mechanics, measurable overload, and sustainable training habits.',
      },
      {
        id: 'phil-2',
        label: 'Supportive Coaching Culture',
        detail: 'Pair newcomers and experienced lifters with approachable guidance on the floor.',
      },
      {
        id: 'phil-3',
        label: 'Clean, Ready Equipment',
        detail: 'Maintain organized racks, calibrated machines, and dependable daily facility standards.',
      },
    ],
    facilityZonesTitle: 'Training Floor Breakdown',
    facilityZones: [
      {
        id: 'zone-strength',
        name: 'Free Weights & Power Racks',
        note: 'Olympic barbells, dumbbells from 1kg to 45kg+, power racks, and plate-loaded stations.',
      },
      {
        id: 'zone-cardio',
        name: 'Conditioning & Cardio Floor',
        note: 'Commercial treadmills, cross-trainers, stationary bikes, and green functional turf track.',
      },
      {
        id: 'zone-studio',
        name: 'Group Class & Recovery Area',
        note: 'Dedicated studio floor for Zumba, Aerobics, and Yoga alongside on-site steam bath facilities.',
      },
    ],
    whyChooseTitle: 'What Sets the Experience Apart',
    whyChoosePillars: [
      {
        id: 'pillar-1',
        indexLabel: '01',
        title: 'Structured Training Floor',
        description: 'Dedicated free-weight, selectorized machine, cardio, and functional turf zones built for uninterrupted workouts.',
      },
      {
        id: 'pillar-2',
        indexLabel: '02',
        title: 'Guided Coaching Support',
        description: 'On-floor fitness staff assistance for technique, machine setups, and optional 1-on-1 personal training.',
      },
      {
        id: 'pillar-3',
        indexLabel: '03',
        title: 'Goal-Aligned Programs',
        description: 'Clear strength, hypertrophy, fat loss, and studio fitness tracks tailored for beginners and experienced lifters.',
      },
      {
        id: 'pillar-4',
        indexLabel: '04',
        title: 'Connected Member Experience',
        description: 'Digital member portal with QR attendance tracking, class booking, workout plans, and transparent billing.',
      },
    ],
    equipmentZonesTitle: 'Floor & Equipment Zones',
    equipmentOverview: [
      {
        id: 'eq-1',
        zone: 'Zone 01 · Free Weights & Racks',
        details: 'Olympic barbells, heavy dumbbells, adjustable benches, squat racks, and calibrated weight plates.',
      },
      {
        id: 'eq-2',
        zone: 'Zone 02 · Selectorized & Plate-Loaded',
        details: 'Dual-pulley cable stations, leg press, chest press, lat pulldown, and targeted isolation machines.',
      },
      {
        id: 'eq-3',
        zone: 'Zone 03 · Conditioning, Turf & Recovery',
        details: 'Commercial treadmills, air bikes, sprint turf with battle ropes, and post-workout steam bath.',
      },
    ],
  },
};
