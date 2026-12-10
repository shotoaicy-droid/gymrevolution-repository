import { GymFacilityPolicies } from '../types/platform';

export const DEFAULT_GYM_POLICIES: GymFacilityPolicies = {
  settingId: 'policies',
  rulesTitle: 'GYM RULES & REGULATIONS',
  rulesSubtitle:
    'Train with discipline. Respect the space. Keep the gym safe and comfortable for everyone.',
  operatingHours: {
    monday: '6:00 AM – 11:00 PM',
    tuesday: '6:00 AM – 11:00 PM',
    wednesday: '6:00 AM – 11:00 PM',
    thursday: '6:00 AM – 11:00 PM',
    friday: '6:00 AM – 11:00 PM',
    saturday: '6:00 AM – 11:00 PM',
    sunday: '7:00 AM – 2:00 PM',
  },
  defaultOpeningTime: '06:00',
  defaultClosingTime: '23:00',
  weeklyOperatingDays: [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ],
  holidayClosures: [],
  specialHours: [],
  membershipRequirement:
    'An active membership plan is mandatory to access the workout floor, steam bath and daily group fitness classes.',
  cancellationPolicy:
    'Memberships are personal and non-transferable. Freeze or extension requests for medical or travel emergencies must be submitted in writing at the front desk before expiry. Confirmed membership payments are non-refundable once the cycle begins, unless cancelled within 48 hours of purchase with zero check-ins.',
  attendanceRulesText:
    'Scan the reception QR code or check in with front desk staff upon every arrival. Members on restricted time-window plans must check in strictly within their approved batch hours.',
  memberInstructions:
    'Carry a clean pair of indoor training shoes, a personal towel, and a water bottle. Always re-rack dumbbells and plates after completing your sets and wipe down benches before leaving.',
  generalFacilityInfo:
    'Equipped with dedicated strength zones, calibrated free weights (1 kg – 45 kg), cardio deck, functional turf, changing rooms, lockers, steam bath, and studio classes.',
  groupClassesList: ['Zumba', 'Aerobics', 'Power Yoga'],
  ladiesRestriction: {
    enabled: true,
    planIds: ['plan-female-annual'],
    title: 'Ladies-Only Discounted Plan Timing',
    windowLabel: '12:00 PM – 3:00 PM',
    startHour24: 12,
    endHour24: 15,
    summary:
      'Certain discounted female membership plans have restricted access and are valid strictly during the afternoon batch from 12:00 PM to 3:00 PM.',
  },
  clientApp: {
    trackingNote:
      'Members are typically required to use the official REVOLUTION GYM Client App to log attendance and manage their membership plans.',
    buttonLabel: 'DOWNLOAD CLIENT APP',
    downloadUrl:
      'https://play.google.com/store/apps/details?id=com.ndgms.wi365.revolutiongym',
  },
  floorGuidelines: {
    title: 'STANDARD GYM FLOOR GUIDELINES',
    subtitle:
      'Follow these guidelines to maintain a clean, safe and respectful workout environment.',
    footwear:
      'Wear clean, indoor-only sports shoes.\nOutside footwear is prohibited on the gym floor.\nWear proper athletic clothing suitable for exercise.',
    hygiene:
      'Carry a personal workout towel.\nPlace your towel on benches before use.\nWipe down equipment after use.\nMaintain personal and equipment hygiene.',
    equipment:
      'Return dumbbells and weight plates to designated places.\nGym provides dumbbells ranging from 1 kg to 45 kg.\nAvoid dropping weights heavily.\nRespect equipment and shared workout spaces.',
    substances:
      'Only water bottles and shaker bottles are permitted on the workout floor.\nOutside food is prohibited.\nSmoking is strictly prohibited.\nAlcohol is strictly prohibited.',
  },
};

export const OPERATING_DAY_ROWS: {
  key: keyof GymFacilityPolicies['operatingHours'];
  day: string;
  shortLabel: string;
}[] = [
  { key: 'monday', day: 'Monday', shortLabel: 'DAY 1' },
  { key: 'tuesday', day: 'Tuesday', shortLabel: 'DAY 2' },
  { key: 'wednesday', day: 'Wednesday', shortLabel: 'DAY 3' },
  { key: 'thursday', day: 'Thursday', shortLabel: 'DAY 4' },
  { key: 'friday', day: 'Friday', shortLabel: 'DAY 5' },
  { key: 'saturday', day: 'Saturday', shortLabel: 'DAY 6' },
  { key: 'sunday', day: 'Sunday', shortLabel: 'DAY 7' },
];

export function isPlanRestrictedByLadiesBatch(
  planId: string | undefined | null,
  policies: GymFacilityPolicies
): boolean {
  if (!planId || !policies.ladiesRestriction.enabled) return false;
  return policies.ladiesRestriction.planIds.includes(planId);
}

export function isWithinAllowedHourWindow(
  now: Date,
  startHour24: number,
  endHour24: number
): boolean {
  const hourDecimal = now.getHours() + now.getMinutes() / 60;
  return hourDecimal >= startHour24 && hourDecimal < endHour24;
}

export function formatPolicyBullets(multiline: string): string[] {
  return multiline
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}
