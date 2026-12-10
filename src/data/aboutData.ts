import { ValuePillar } from '../types/platform';

export const WHY_CHOOSE_PILLARS: ValuePillar[] = [
  {
    id: 'pillar-1',
    indexLabel: '01',
    title: 'Structured Training Floor',
    description:
      'Sample layout block: Highlight Gym Revolution’s dedicated free-weight, rack, and functional turf zones once floor specs are confirmed.',
    isSample: true,
  },
  {
    id: 'pillar-2',
    indexLabel: '02',
    title: 'Guided Coaching Support',
    description:
      'Sample layout block: Present certified coaching, movement assessments, and tailored progression plans offered by the club.',
    isSample: true,
  },
  {
    id: 'pillar-3',
    indexLabel: '03',
    title: 'Goal-Aligned Programs',
    description:
      'Sample layout block: Organize strength, conditioning, and mobility tracks so prospective members immediately find their starting path.',
    isSample: true,
  },
  {
    id: 'pillar-4',
    indexLabel: '04',
    title: 'Connected Member Experience',
    description:
      'Proposal architecture ready for future Member and Staff web portals—seamlessly connecting class bookings, attendance, and coaching.',
    isSample: false,
  },
];

export const ABOUT_STORY_CONTENT = {
  eyebrow: 'About Gym Revolution',
  headline: 'Built for Focused Training and Long-Term Progression',
  storyParagraphs: [
    'Sample Story Section: This area introduces Gym Revolution’s founding vision, local community roots, and what sets the training environment apart from standard commercial gyms.',
    'Once confirmed with your team, we will replace these paragraphs with your verified club history, floor square footage, and core training standards.',
  ],
  philosophyTitle: 'Training Philosophy (Proposal Structure)',
  philosophyPoints: [
    {
      label: 'Progressive Fundamentals',
      detail: 'Sample copy: Prioritize safe mechanics, measurable overload, and sustainable training habits.',
    },
    {
      label: 'Supportive Coaching Culture',
      detail: 'Sample copy: Pair newcomers and experienced lifters with approachable guidance on the floor.',
    },
    {
      label: 'Clean, Ready Equipment',
      detail: 'Sample copy: Emphasize organized racks, maintained machines, and dependable daily standards.',
    },
  ],
  environmentImage: '/src/assets/images/facility_interior_1795614768565.jpg',
  environmentImageAlt: 'Organized free-weight and dumbbell zone inside a modern training facility',
  facilityZonesPreview: [
    {
      id: 'zone-strength',
      name: 'Free Weights & Power Racks (Sample Zone)',
      note: 'Replace with confirmed rack count, barbell types, and dumbbell range.',
    },
    {
      id: 'zone-cardio',
      name: 'Conditioning & Cardio Floor (Sample Zone)',
      note: 'Replace with confirmed ergs, bikes, treadmills, or turf length.',
    },
    {
      id: 'zone-studio',
      name: 'Group Class & Mobility Area (Sample Zone)',
      note: 'Replace with confirmed studio capacity and recovery amenities.',
    },
  ],
};
