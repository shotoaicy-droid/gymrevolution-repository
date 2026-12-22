/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AdvancedWorkoutPlan, GymContentRecord } from '../types/platform';

export const DEFAULT_GYM_INFO_SECTIONS: GymContentRecord[] = [
  {
    contentId: 'gym_info_about',
    type: 'info',
    infoSectionKey: 'about_gym',
    infoOrder: 1,
    infoIcon: 'Building2',
    infoEnabled: true,
    title: 'About GYM REVOLUTION',
    description:
      'High-discipline strength, conditioning, cardio, and group training facility structured into four purpose-built training zones.',
    category: 'Gym Information',
    authorName: 'Gym Operations Team',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      'GYM REVOLUTION combines heavy free-weight strength progression with dedicated studio group batches and recovery amenities. Every training zone is organized for safe traffic flow, structured warm-ups, and attentive floor supervision.',
    ruleCards: [
      {
        id: 'about_zones',
        title: 'Four Specialized Training Zones',
        badge: 'Floor Layout',
        description:
          'Our facility is divided into dedicated areas so members can move cleanly between lifts, conditioning, and group sessions.',
        bullets: [
          'Strength & Free Weights Area with 1 kg to 45 kg dumbbell sets and competition racks',
          'Cardio Section featuring treadmills, bikes, and elliptical conditioning stations',
          'Group & Floor Activity Studio hosting Yoga, Zumba, and Aerobics batches',
          'Recovery & Changing Area with clean lockers and steam bath facilities',
        ],
      },
    ],
    publishedAtIso: '2025-11-10T08:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_info_facilities',
    type: 'info',
    infoSectionKey: 'facilities',
    infoOrder: 2,
    infoIcon: 'Dumbbell',
    infoEnabled: true,
    title: 'Training Zones & Equipment Facilities',
    description:
      'Complete breakdown of free weights (1–45 kg dumbbells), cardio machines, studio floor gear, and changing amenities.',
    category: 'Gym Information',
    authorName: 'Facility Manager',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      'All equipment stations are maintained on daily inspection cycles. Please re-rack dumbbells in ascending order and wipe down benches and mats after every set.',
    ruleCards: [
      {
        id: 'fac_strength',
        title: 'Strength & Free Weights Area',
        badge: 'Zone 01',
        description:
          'Equipped with dumbbells ranging from 1 kg to 45 kg, Olympic barbells, squat racks, and plate-loaded hypertrophy machines.',
      },
      {
        id: 'fac_cardio',
        title: 'Cardio Conditioning Section',
        badge: 'Zone 02',
        description:
          'Dedicated endurance line for steady-state heart rate blocks, incline walks, and metabolic intervals.',
      },
      {
        id: 'fac_studio',
        title: 'Group & Floor Activity Studio',
        badge: 'Zone 03',
        description:
          'Acoustic studio floor used for Power Yoga, Zumba & Dance Fitness, Aerobics, and core mobility drills.',
      },
      {
        id: 'fac_recovery',
        title: 'Recovery & Changing Area',
        badge: 'Zone 04',
        description:
          'Lockers, clean changing rooms, and scheduled steam bath access sanitized between shifts.',
      },
    ],
    publishedAtIso: '2025-11-11T08:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_info_hours',
    type: 'info',
    infoSectionKey: 'opening_hours',
    infoOrder: 3,
    infoIcon: 'Clock',
    infoEnabled: true,
    title: 'Opening Hours & Dedicated Time Windows',
    description:
      'Daily operating hours across Monday–Saturday plus dedicated Women-Only floor hours from 12:00 PM to 3:00 PM.',
    category: 'Gym Information',
    authorName: 'Club Operations',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      'Members must check in at reception upon entry. Members holding restricted timing plans must plan floor entry strictly inside their designated slot.',
    ruleCards: [
      {
        id: 'hours_standard',
        title: 'Monday – Saturday Floor Access',
        badge: '06:00 AM – 10:00 PM',
        description: 'Open daily across morning, afternoon, and evening shifts.',
      },
      {
        id: 'hours_sunday',
        title: 'Sunday Recovery & Maintenance',
        badge: '08:00 AM – 01:00 PM',
        description: 'Morning training window followed by deep equipment sanitation.',
      },
      {
        id: 'hours_women',
        title: 'Women-Only Dedicated Slot',
        badge: '12:00 PM – 03:00 PM',
        description:
          'Exclusive female-only gym slot running daily from 12:00 PM to 3:00 PM for focused strength, cardio, and floor training.',
      },
    ],
    publishedAtIso: '2025-11-12T08:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_info_activities',
    type: 'info',
    infoSectionKey: 'group_activities',
    infoOrder: 4,
    infoIcon: 'Users',
    infoEnabled: true,
    title: 'Group Activities & Studio Batches',
    description:
      'Yoga & Power Yoga (Friday 7:15 batch), Zumba & Dance Fitness (up to 3x/week), Aerobics & floor activities.',
    category: 'Gym Information',
    authorName: 'Studio Team',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      'Reserve your studio batch inside the Member Portal under Group Classes at least 30 minutes before session start.',
    ruleCards: [
      {
        id: 'act_yoga',
        title: 'Yoga & Power Yoga',
        badge: 'Friday 7:15',
        description:
          'Structured Friday Power Yoga batch at 7:15 focusing on mobility, breath control, spine decompression, and core endurance.',
      },
      {
        id: 'act_zumba',
        title: 'Zumba & Dance Fitness',
        badge: 'Up to 3x / Week',
        description:
          'High-energy Zumba and dance training sessions scheduled up to three times weekly for cardiovascular conditioning.',
      },
      {
        id: 'act_aerobics',
        title: 'Aerobics & Floor Activities',
        badge: 'Regular Batches',
        description:
          'Group floor cardio, endurance circuits, and rhythm aerobics conducted alongside open gym floor access.',
      },
    ],
    publishedAtIso: '2025-11-13T08:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_info_membership',
    type: 'info',
    infoSectionKey: 'membership_info',
    infoOrder: 5,
    infoIcon: 'CreditCard',
    infoEnabled: true,
    title: 'Membership Plans & Verification Policy',
    description:
      'Active membership rules, offline register claim linking, and discounted plan access windows.',
    category: 'Gym Information',
    authorName: 'Front Desk Team',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      'Floor entry and studio booking require an active membership. Existing offline members can submit a membership claim inside the Member Portal for front-desk verification.',
    ruleCards: [
      {
        id: 'mem_tiers',
        title: 'Individual & Group Membership Options',
        badge: 'Flexible Passes',
        description:
          'Choose monthly, quarterly, half-yearly, annual, couple, or multi-member packs at transparent front-desk pricing.',
      },
      {
        id: 'mem_women',
        title: 'Female Annual Offer Window',
        badge: 'Restricted Slot',
        description:
          'Promotional female-only discounted plans apply specifically to the 12:00 PM – 3:00 PM dedicated floor slot.',
      },
    ],
    publishedAtIso: '2025-11-14T08:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_info_rules',
    type: 'info',
    infoSectionKey: 'gym_rules',
    infoOrder: 6,
    infoIcon: 'ShieldCheck',
    infoEnabled: true,
    title: 'GYM RULES & REGULATIONS',
    description:
      'Mandatory floor etiquette, footwear, towel hygiene, rack discipline, and prohibited substances.',
    category: 'Gym Information',
    authorName: 'Gym Operations Team',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      'Train with discipline and respect the shared training floor. Violations of safety etiquette or equipment conduct may result in suspension of floor access.',
    ruleCards: [
      {
        id: 'rule_footwear',
        title: 'Footwear & Attire',
        badge: 'Mandatory',
        description:
          'Clean indoor-only athletic shoes and proper workout clothing are required at all times on the floor.',
        bullets: ['No outdoor street shoes or open sandals', 'Carry indoor training shoes in your gym bag'],
      },
      {
        id: 'rule_hygiene',
        title: 'Towel & Machine Hygiene',
        badge: 'Hygiene',
        description: 'Bring a personal workout towel, lay it over benches, and wipe down upholstery after sets.',
        bullets: ['Sanitize cardio consoles and handles after completion'],
      },
      {
        id: 'rule_weights',
        title: 'Weight & Dumbbell Care',
        badge: 'Equipment',
        description:
          'Re-rack dumbbells (1 kg – 45 kg) and plates to their labelled slots. Do not slam or drop iron dumbbells.',
        bullets: ['Use collar clips on all barbell lifts'],
      },
      {
        id: 'rule_substances',
        title: 'Floor Beverage & Substance Code',
        badge: 'Strict Ban',
        description:
          'Only sealed water bottles and shaker bottles are allowed. Outside food, tobacco, smoking, and alcohol are prohibited.',
      },
    ],
    publishedAtIso: '2025-11-15T08:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_info_safety',
    type: 'info',
    infoSectionKey: 'safety_guidelines',
    infoOrder: 7,
    infoIcon: 'HeartPulse',
    infoEnabled: true,
    title: 'Safety Guidelines & Spotter Protocol',
    description:
      'Safe barbell setup, spotter usage, warm-up protocol, and health disclosure expectations.',
    category: 'Gym Information',
    authorName: 'Head Strength Coach',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      'Before attempting heavy compound lifts, set rack safety pins at the right height, perform warm-up feeder sets, and request a floor coach or spotter.',
    ruleCards: [
      {
        id: 'safety_racks',
        title: 'Spotter Arms & Clips',
        badge: 'Barbell Safety',
        description: 'Always engage squat rack safety arms and lock Olympic collars before heavy sets.',
      },
      {
        id: 'safety_health',
        title: 'Medical & Injury Disclosure',
        badge: 'Member Profile',
        description:
          'Keep your confidential health & injury disclosure updated in your account so trainers adapt movements safely.',
      },
    ],
    publishedAtIso: '2025-11-16T08:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_info_contact',
    type: 'info',
    infoSectionKey: 'contact_info',
    infoOrder: 8,
    infoIcon: 'PhoneCall',
    infoEnabled: true,
    title: 'Club Desk & Support Contact Information',
    description:
      'Reach the GYM REVOLUTION reception desk for membership help, trainer scheduling, and urgent support.',
    category: 'Gym Information',
    authorName: 'Member Support Desk',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      'For membership billing questions, class slot holds, or feedback, open a Support Ticket inside the Member Portal or contact the front desk directly.',
    ruleCards: [
      {
        id: 'contact_desk',
        title: 'Front Desk Assistance',
        badge: 'In-Club & Portal',
        description:
          'Reception staff are available during all open club hours for check-in assistance, offline claim verification, and trial visits.',
      },
    ],
    publishedAtIso: '2025-11-17T08:00:00Z',
    status: 'published',
  },
];

export const SAMPLE_GYM_CONTENT: GymContentRecord[] = [];

export const SAMPLE_ADVANCED_WORKOUT_PLANS: AdvancedWorkoutPlan[] = [];

