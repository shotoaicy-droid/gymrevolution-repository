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

export const SAMPLE_GYM_CONTENT: GymContentRecord[] = [
  {
    contentId: 'gym_content_1',
    type: 'video',
    title: 'Advanced Barbell Squat Mechanics & Depth Control',
    description:
      'Master Olympic barbell squats with proper thoracic extension, ankle mobility, and deep hip drive.',
    videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
    coverImage:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd',
    category: 'Exercise Demonstrations',
    targetMuscleGroup: 'Quadriceps & Glutes',
    equipment: 'Barbell & Rack',
    difficultyLevel: 'Advanced',
    duration: '14:25',
    authorName: 'Marcus Vance (Gym Staff)',
    authorId: 'trainer_marcus',
    visibility: 'all',
    writtenContent:
      'This masterclass breaks down biomechanical positioning for maximal power output during heavy squat sets. Pay strict attention to foot pressure distribution and core bracing.',
    publishedAtIso: '2025-12-01T08:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_content_exercise_rdl',
    type: 'exercise',
    title: 'Barbell Romanian Deadlift (RDL) Technique Guide',
    description:
      'Build posterior chain strength, hamstring hypertrophy, and safe hip-hinge mechanics without lumbar rounding.',
    coverImage:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd',
    category: 'Strength Exercise Guides',
    targetMuscleGroup: 'Hamstrings, Glutes & Erectors',
    equipment: 'Olympic Barbell',
    difficultyLevel: 'Intermediate',
    duration: '8 min read',
    authorName: 'Marcus Vance (Gym Staff)',
    authorId: 'trainer_marcus',
    visibility: 'all',
    steps: [
      'Stand with feet hip-width apart and grip the bar just outside your thighs using an overhand grip.',
      'Unlock your knees slightly (10–15 degrees) and maintain that exact knee angle throughout the set.',
      'Push your hips straight back like closing a car door, keeping the bar gliding down along your thighs.',
      'Lower until you feel a deep hamstring stretch just below the kneecap without losing upper-back tension.',
      'Drive your hips forward to lock out tall without hyperextending your lower back at the top.',
    ],
    commonMistakes: [
      'Turning the movement into a squat by bending the knees excessively.',
      'Letting the barbell drift forward away from the shins, overloading the lower spine.',
      'Looking up at a wall mirror instead of keeping a neutral cervical spine.',
    ],
    safetyTips: [
      'Engage your lats before unlocking from the rack and keep your ribcage stacked over your pelvis.',
      'Use lifting straps only after mastering grip endurance on warm-up sets.',
    ],
    trainerNotes:
      'Aim for a controlled 3-second lowering tempo on every rep. Stop the range of motion the moment your hips stop moving backward.',
    publishedAtIso: '2025-12-02T11:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_content_2',
    type: 'guide',
    title: "Beginner's Complete Gym Floor & Equipment Guide",
    description:
      'Everything you need to know about navigating the GYM REVOLUTION training floor, dumbbell racks (1–45 kg), and selectorized machines.',
    coverImage:
      'https://lh3.googleusercontent.com/aida/ALJJyrCGFjtpjYpRu1a4sU4xFzsm9WbA-iZnQuDeYJmdAhpNHx9-ZS40FPStoGlMw7f9GkqeMQILRDCL5qk69HRjaRtFZRYqt1isebuj-N8s0nVdrOBCEyN82uVwhkMb457Bt0zxHB85OuQabMSCOEwxd3lzJQfDdOrbFqfpW1He2QtS-qiqBsHrdenHXMrLIpo9d7zI8--c38MoRjcMO4nkNZg_JzLxr62PUypP31CXdgnz',
    category: 'Fitness Education',
    authorName: 'Alex Rivera (Lead Staff)',
    authorId: 'trainer_alex',
    visibility: 'all',
    writtenContent:
      'Welcome to GYM REVOLUTION. Our facility is organized into four distinct zones: Strength & Free Weights, Cardio Conditioning, Group & Floor Activity Studio, and the Recovery & Changing Area.\n\nWhen starting your first week, focus on learning controlled movement patterns before pushing heavy weights. Use lighter dumbbells from the 1 kg to 45 kg rack to dial in shoulder stability and full range of motion.',
    steps: [
      'Begin every session with 5 minutes of light cardio and dynamic joint mobility.',
      'Check rack pins and safety spotter arms before loading plates onto any barbell.',
      'Wipe benches with your workout towel and re-rack dumbbells in ascending slot order.',
    ],
    safetyTips: [
      'Never train to absolute muscular failure on squats or bench press without a spotter.',
      'Notify your floor coach immediately if any cable pin or machine pad feels loose.',
    ],
    trainerNotes:
      'Book a complimentary form check during your first 7 days so a trainer can set seat heights and starting weights on your profile.',
    publishedAtIso: '2025-11-28T10:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_content_3',
    type: 'note',
    title: 'Hydration & Electrolyte Timing for Heavy Lifting',
    description:
      'Crucial tips on maintaining cellular hydration and preventing muscle cramping during intense hypertrophy blocks.',
    category: 'Training Advice',
    authorName: 'Dr. Sarah Jenkins (Sports Nutritionist)',
    authorId: 'staff_sarah',
    visibility: 'all',
    writtenContent:
      'Hydration does not start when you step onto the Strength Floor—it begins 2 hours prior with 500 ml of water and a pinch of unrefined salt for sodium balance. Even 2% dehydration drops peak force output and slows reaction speed.',
    steps: [
      'Drink 400–500 ml of water 90 minutes before arriving at the gym.',
      'Sip 150–200 ml every 15–20 minutes between compound working sets.',
    ],
    safetyTips: ['Avoid excessive caffeine late in evening training sessions so sleep recovery remains deep.'],
    trainerNotes: 'Carry a sealed shaker or insulated water bottle—glass containers are not allowed on the floor.',
    publishedAtIso: '2025-12-02T09:30:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_content_4',
    type: 'image',
    title: 'GYM REVOLUTION Training Floor & Studio Gallery',
    description:
      'Tour our Strength & Free Weights rack (1–45 kg), Cardio line, and Group & Floor Activity Studio.',
    coverImage:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd',
    galleryImages: [
      {
        id: 'gal_1',
        url: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd',
        caption: 'Strength & Free Weights Area',
        description: 'Competition squat racks, Olympic platforms, and dumbbells spanning 1 kg to 45 kg.',
      },
      {
        id: 'gal_2',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrCGFjtpjYpRu1a4sU4xFzsm9WbA-iZnQuDeYJmdAhpNHx9-ZS40FPStoGlMw7f9GkqeMQILRDCL5qk69HRjaRtFZRYqt1isebuj-N8s0nVdrOBCEyN82uVwhkMb457Bt0zxHB85OuQabMSCOEwxd3lzJQfDdOrbFqfpW1He2QtS-qiqBsHrdenHXMrLIpo9d7zI8--c38MoRjcMO4nkNZg_JzLxr62PUypP31CXdgnz',
        caption: 'Group Studio & Floor Conditioning Space',
        description: 'Used for Friday 7:15 Power Yoga, Zumba Dance Fitness, and Aerobics sessions.',
      },
    ],
    category: 'Gym Facilities',
    authorName: 'Facility Manager',
    authorId: 'club_management',
    visibility: 'all',
    publishedAtIso: '2025-12-01T11:00:00Z',
    status: 'published',
  },
  ...DEFAULT_GYM_INFO_SECTIONS,
  {
    contentId: 'gym_content_6',
    type: 'announcement',
    title: 'Friday Power Yoga (7:15) & Zumba 3x/Week Studio Lineup',
    description:
      'Active studio schedule highlights: Friday Yoga Batch at 7:15, Zumba & Dance Fitness up to 3x weekly, and daily 12:00 PM – 3:00 PM Women-Only Hours.',
    category: 'Announcements',
    authorName: 'Studio Director',
    authorId: 'club_management',
    visibility: 'all',
    priority: 'important',
    pinned: true,
    notificationSent: true,
    writtenContent:
      'Reserve your studio class slot directly inside the Member Portal under Group Classes.\n\nHighlights:\n- Yoga & Power Yoga: Friday batch at 7:15\n- Zumba & Dance Fitness: Up to 3 times a week\n- Aerobics & Floor Activities: Scheduled regular batches\n- Dedicated Women-Only Hours: 12:00 PM to 3:00 PM daily',
    publishedAtIso: '2025-12-04T14:00:00Z',
    status: 'published',
  },
  {
    contentId: 'gym_content_other_checklist',
    type: 'other',
    title: 'First-Week Gym Orientation & Warm-Up Checklist',
    description:
      'Printable checklist & quick mobility link for new members starting their first week on the floor.',
    category: 'Member Checklists',
    resourceType: 'checklist',
    externalUrl: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity',
    authorName: 'Gym Operations Team',
    authorId: 'club_management',
    visibility: 'all',
    writtenContent:
      '1. Complete Profile & Confidential Health Disclosure\n2. Confirm Gym Rules & Indoor Shoes check\n3. Measure baseline weights on 1–45 kg dumbbell sets\n4. Book at least 1 Yoga, Zumba, or Aerobics batch this week',
    publishedAtIso: '2025-11-30T10:00:00Z',
    status: 'published',
  },
];

export const SAMPLE_ADVANCED_WORKOUT_PLANS: AdvancedWorkoutPlan[] = [
  {
    planId: 'plan_hypertrophy_1',
    title: 'Hypertrophy & Upper Body Power Block A',
    description:
      'Designed for maximal chest, shoulder, and back muscle fiber recruitment using progressive overload principles.',
    category: 'Hypertrophy & Strength',
    coverImage:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd',
    trainerName: 'Marcus Vance (Gym Staff)',
    trainerId: 'trainer_marcus',
    scheduleFrequency: '3 Days / Week (Mon, Wed, Fri)',
    startDate: '2025-12-01',
    endDate: '2025-12-31',
    trainerInstructions: 'Focus on 2-second eccentric lowering phases. Do not sacrifice form for heavier weights.',
    assignmentType: 'all',
    status: 'in_progress',
    createdAtIso: '2025-12-01T09:00:00Z',
    exercises: [
      {
        exerciseId: 'ex_1',
        name: 'Incline Barbell Bench Press',
        description: 'Upper chest and anterior deltoid compound press.',
        sets: 4,
        repetitions: '8 - 10',
        restDuration: '90 seconds',
        weightOrResistance: '75% 1RM',
        instructions: 'Set bench to 30 degrees. Lower bar with control to upper sternum, press explosively.',
        notes: 'Keep shoulder blades retracted and pinned against bench pad.',
        precautions: 'Avoid locking out elbows aggressively at the top.',
      },
      {
        exerciseId: 'ex_2',
        name: 'Wide-Grip Lat Pulldown',
        description: 'Lats and upper back width builder.',
        sets: 3,
        repetitions: '12',
        restDuration: '60 seconds',
        weightOrResistance: 'Moderate',
        instructions: 'Lean back slightly, pull bar down toward upper chest while driving elbows down.',
        notes: 'Do not use momentum from your lower back.',
      },
      {
        exerciseId: 'ex_3',
        name: 'Dumbbell Lateral Raises',
        description: 'Side deltoid isolation for shoulder width.',
        sets: 4,
        repetitions: '15',
        restDuration: '45 seconds',
        weightOrResistance: 'Light to Moderate',
        instructions: 'Raise dumbbells out to sides with a slight bend in elbows, leading with elbows.',
        notes: 'Control the negative on every rep.',
      },
    ],
  },
  {
    planId: 'plan_conditioning_2',
    title: 'Full Body Functional Conditioning & Core',
    description:
      'High-intensity metabolic conditioning designed to torch body fat and build functional core endurance.',
    category: 'Conditioning & Fat Loss',
    coverImage:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd',
    trainerName: 'Alex Rivera (Lead Staff)',
    trainerId: 'trainer_alex',
    scheduleFrequency: '2 Days / Week (Tue, Thu)',
    startDate: '2025-12-01',
    endDate: '2025-12-31',
    trainerInstructions: 'Keep rest intervals strict. Maintain steady breathing throughout rounds.',
    assignmentType: 'all',
    status: 'new',
    createdAtIso: '2025-12-01T10:00:00Z',
    exercises: [
      {
        exerciseId: 'ex_4',
        name: 'Kettlebell Swings',
        description: 'Explosive hip hinge movement for posterior chain power.',
        sets: 4,
        repetitions: '20',
        restDuration: '45 seconds',
        weightOrResistance: '20kg / 16kg',
        instructions: 'Drive hips backward, snap hips forward explosively to propel kettlebell to chest height.',
        notes: 'Keep core braced and spine neutral.',
      },
      {
        exerciseId: 'ex_5',
        name: 'Battle Rope Waves',
        description: 'High-intensity upper body cardiovascular endurance.',
        sets: 4,
        repetitions: '30 seconds continuous',
        restDuration: '30 seconds',
        instructions: 'Create alternating high-frequency waves with battle ropes while maintaining athletic squat stance.',
      },
    ],
  },
];
