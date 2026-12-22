import { ComparisonRow, MembershipFaq, MembershipPlan } from '../types/platform';

export interface ExtendedMembershipPlan extends MembershipPlan {
  category: 'individual' | 'group';
  termBadge: string;
  tierLabel: string;
  description: string;
  priceSubLabel: string;
  priceSuffix: string;
  amountInr: number;
  peopleCovered: number;
  topBadge?: string;
  availabilityNote?: string;
  wideSplit?: boolean;
}

export const MEMBERSHIP_PLANS: ExtendedMembershipPlan[] = [
  {
    id: 'plan-monthly',
    tierName: 'Monthly Membership',
    durationLabel: '1 Month Term',
    priceDisplay: '₹2,000 – ₹4,000',
    billingNote: 'Short-term flexible commitment without upfront annual lock-in.',
    highlighted: false,
    category: 'individual',
    termBadge: '1 MONTH TERM',
    tierLabel: 'SHORT-TERM FLEX',
    description: 'Short-term flexible commitment without upfront annual lock-in.',
    priceSubLabel: 'ESTIMATED BENCHMARK RANGE',
    priceSuffix: '/mo',
    amountInr: 2000,
    peopleCovered: 1,
    features: [
      'Full access to gym floor & heavy free weights',
      'Cardio zone & selectorized strength machinery',
      'General floor staff support for posture check',
      'Standard day locker access facility',
    ],
    ctaLabel: 'Choose Plan',
    isSample: false,
  },
  {
    id: 'plan-annual',
    tierName: 'Annual Membership',
    durationLabel: '365-Day Access',
    priceDisplay: '₹5,999',
    billingNote: 'Consistent athletes seeking maximum yearly discipline and lowest price-per-month value.',
    highlighted: true,
    category: 'individual',
    termBadge: '365-DAY ACCESS',
    tierLabel: 'BEST VALUE',
    topBadge: 'MOST POPULAR',
    description:
      'Consistent athletes seeking maximum yearly discipline and lowest price-per-month value.',
    priceSubLabel: 'ANNUAL COMMITMENT VALUE',
    priceSuffix: '/year',
    amountInr: 5999,
    peopleCovered: 1,
    features: [
      'Full 365-day facility access',
      'Complete strength, Olympic lifting & cardio zones',
      'General floor guidance & technique feedback',
      'Steam bath access (subject to timetable)',
      'Locker & shower amenities',
    ],
    ctaLabel: 'Choose Plan',
    isSample: false,
  },
  {
    id: 'plan-female-annual',
    tierName: 'Female Annual Offer',
    durationLabel: '12 Months',
    priceDisplay: '₹4,999',
    billingNote: 'Promotional annual rate for women — subject to active quota & availability.',
    highlighted: false,
    category: 'individual',
    termBadge: '12 MONTHS',
    tierLabel: 'TARGETED TIER',
    topBadge: 'LIMITED PROMOTIONAL OFFER',
    description:
      'Tailored for women fitness enthusiasts seeking structured hypertrophy, fat-loss and core conditioning.',
    priceSubLabel: 'PROMOTIONAL RATE • LIMITED AVAILABILITY',
    priceSuffix: '/year',
    amountInr: 4999,
    peopleCovered: 1,
    features: [
      '12-Month discounted promotional pass for women',
      'Afternoon batch access: strictly 12:00 PM – 3:00 PM (when batch policy active)',
      'Access to group studio classes (Zumba, Aerobics, Power Yoga)',
      'Steam bath access and locker rooms',
      'Safe, respectful & focused athletic environment',
    ],
    availabilityNote: 'Discounted female plan restricted to 12:00 PM – 3:00 PM batch · Subject to quota',
    ctaLabel: 'Choose Plan',
    isSample: false,
  },
  {
    id: 'plan-couple',
    tierName: 'Couple Membership',
    durationLabel: '12 Months · 2 Persons',
    priceDisplay: '₹10,999',
    billingNote: '2 members combined · Dual 12-month annual access passes.',
    highlighted: false,
    category: 'group',
    termBadge: '12 MONTHS • 2 PERSONS',
    tierLabel: 'DUO PASS',
    description:
      'Partners training together for mutual accountability, synced routines, and lifestyle evolution.',
    priceSubLabel: '2 MEMBERS COMBINED',
    priceSuffix: '/total annual',
    amountInr: 10999,
    peopleCovered: 2,
    features: [
      'Dual 12-month access passes',
      'Shared workout motivation & progress sync',
      'Access to all strength and cardio zones',
      'Locker & shower amenities included for both',
    ],
    ctaLabel: 'Choose Plan',
    isSample: false,
  },
  {
    id: 'plan-group',
    tierName: 'Group Membership',
    durationLabel: '12 Months · 4 Persons',
    priceDisplay: '₹19,999',
    billingNote: '4 members combined (~₹4,999 per athlete) · One billing unit.',
    highlighted: false,
    category: 'group',
    termBadge: '12 MONTHS • 4 PERSONS',
    tierLabel: 'MAX SQUAD SAVINGS',
    description:
      'Designed for friends, colleagues, and athletic squads who demand high-stakes group accountability and extreme economic efficiency.',
    priceSubLabel: 'FOUR MEMBERS COMBINED • EXCEPTIONAL VALUE',
    priceSuffix: '/total annual (~₹4,999 per athlete)',
    amountInr: 19999,
    peopleCovered: 4,
    wideSplit: true,
    features: [
      '4 Individual annual memberships under one billing unit',
      'Unrestricted gym floor access across all training zones',
      'Priority group movement orientation & onboarding session',
      'Locker & steam access for each enrolled member',
    ],
    ctaLabel: 'Choose Plan',
    isSample: false,
  },
];

export const PLAN_COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: 'Gym Floor & Strength Equipment',
    values: {
      'plan-monthly': 'Included',
      'plan-annual': 'Included (365 Days)',
      'plan-female-annual': 'Included (12 Months)',
      'plan-couple': 'Included (2 Members)',
      'plan-group': 'Included (4 Members)',
    },
  },
  {
    feature: 'Group Studio Classes',
    values: {
      'plan-monthly': 'Schedule Dependent',
      'plan-annual': 'Included',
      'plan-female-annual': 'Included',
      'plan-couple': 'Included',
      'plan-group': 'Included',
    },
  },
  {
    feature: 'Steam Bath & Recovery',
    values: {
      'plan-monthly': 'Front Desk Add-on',
      'plan-annual': 'Scheduled Days',
      'plan-female-annual': 'Scheduled Days',
      'plan-couple': 'Scheduled Days',
      'plan-group': 'Scheduled Days',
    },
  },
];

export const MEMBERSHIP_BENEFITS = [
  {
    id: 'free-weights',
    title: 'Free Weights & Gear',
    detail:
      'Heavy-duty Olympic freeweights, plate-loaded machinery, power cages, dumbbells ranging from 1 kg to 45 kg, and high-traction turf sprint strip.',
    tag: 'INDUSTRIAL STANDARD',
  },
  {
    id: 'floor-guidance',
    title: 'General Floor Guidance',
    detail:
      'Certified on-duty floor coaches ready for biometric & biomechanical form checks, machine calibration, and injury prevention cues.',
    tag: 'STAFFED DAILY',
  },
  {
    id: 'studio-classes',
    title: 'Group Studio Classes',
    detail:
      'Dynamic Zumba, metabolic HIIT, and core recovery Yoga sessions conducted based on studio timetable schedules and tier access.',
    tag: 'DYNAMIC TIMETABLE',
  },
  {
    id: 'gym-amenities',
    title: 'Full Gym Amenities',
    detail:
      'Central air conditioning, sanitized restrooms, lockers, changing areas, and parking are available to all active members.',
    tag: 'HOSPITAL-GRADE HYGIENE',
  },
  {
    id: 'steam-bath',
    title: 'Steam Bath Access',
    detail:
      'Steam bath access is available on designated days and scheduled operational hours for eligible long-term passes. Please check the facility weekly timetable.',
    tag: 'TARGETED RECOVERY',
  },
];

export const MEMBERSHIP_PROMOTIONS = [
  {
    id: 'promo-female',
    badge: 'SEASONAL OFFER',
    title: 'FEMALE ANNUAL OFFER — ₹4,999',
    detail:
      'Discounted 12-month promotional pass for women athletes (12:00 PM – 3:00 PM afternoon batch access on restricted promo slots).',
    footer: 'EDITABLE OFFER • SUBJECT TO AVAILABILITY AND RESTRICTED BATCH HOURS',
    planId: 'plan-female-annual',
  },
  {
    id: 'promo-group',
    badge: 'SQUAD SAVINGS',
    title: 'COUPLE & GROUP OF 4 SAVINGS',
    detail:
      'Train together with Duo (₹10,999/yr) or Squad of 4 (₹19,999/yr) pricing—bringing per-athlete rates down to ~₹4,999 annually.',
    footer: 'EDITABLE OFFER • SUBJECT TO AVAILABILITY AND CONFIRMATION BY GYM MANAGEMENT',
    planId: 'plan-group',
  },
  {
    id: 'promo-referral',
    badge: 'MEMBER BENEFIT',
    title: 'REFER-A-FRIEND BONUS',
    detail:
      'Introduce a fellow training partner. When your referral joins on an Annual Tier, receive 30 complimentary membership extension days added directly to your account.',
    footer: 'EDITABLE OFFER • SUBJECT TO AVAILABILITY AND CONFIRMATION BY GYM MANAGEMENT',
    planId: null,
  },
];

export const MEMBERSHIP_FAQS: MembershipFaq[] = [
  {
    id: 'faq-1',
    question: 'WHICH MEMBERSHIP SHOULD I CHOOSE?',
    answer:
      'Choose Monthly Membership if you want short-term flexibility with no annual commitment. For the lowest effective monthly rate and full year-round conditioning with steam bath access, the Annual Membership (₹5,999/yr) is our most popular tier. Couples and groups of 4 save even more with shared annual passes.',
    isSample: false,
  },
  {
    id: 'faq-2',
    question: 'IS PERSONAL TRAINING INCLUDED IN THESE PLANS?',
    answer:
      'General floor staff guidance—covering machine orientation, posture cues, and safe lifting form—is included with every membership. Dedicated 1-on-1 personal coaching packages can be added separately at the front desk or through your assigned staff.',
    isSample: false,
  },
  {
    id: 'faq-3',
    question: 'ARE GROUP CLASSES (ZUMBA, YOGA, AEROBICS) INCLUDED?',
    answer:
      'Yes, scheduled group studio batches including Zumba, Aerobics, and Yoga are included with eligible annual, couple, group, and female promotional passes according to the weekly studio timetable.',
    isSample: false,
  },
  {
    id: 'faq-4',
    question: 'CAN I RENEW OR UPGRADE MY MEMBERSHIP LATER?',
    answer:
      'Yes. You can upgrade from a Monthly Membership to an Annual, Couple, or Group tier or renew directly from your Member Portal or with assistance from our SP Ring Road front desk.',
    isSample: false,
  },
  {
    id: 'faq-5',
    question: 'HOW CAN I CONFIRM THE LATEST PRICES AND PROMOTIONS?',
    answer:
      'Displayed prices reflect current benchmark and promotional offers at our SP Ring Road, New Shahibaug club. Use the Contact Reception button or visit the front desk to confirm active seasonal quotas and batch availability.',
    isSample: false,
  },
  {
    id: 'faq-6',
    question: 'WHAT HAPPENS AFTER SELECTING A PLAN ONLINE?',
    answer:
      'Your selected membership tier stays saved while you sign in or create your GYM REVOLUTION account, complete your profile and safety waiver, and proceed to payment verification and instant membership activation.',
    isSample: false,
  },
];
