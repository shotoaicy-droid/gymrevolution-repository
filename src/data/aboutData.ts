import { ValuePillar } from '../types/platform';

export const WHY_CHOOSE_PILLARS: ValuePillar[] = [
  {
    id: 'pillar-1',
    indexLabel: '01',
    title: 'Structured Training Floor',
    description:
      'Dedicated free-weight, power rack, cardio, and functional turf zones built for focused training.',
    isSample: false,
  },
  {
    id: 'pillar-2',
    indexLabel: '02',
    title: 'Guided Coaching Support',
    description:
      'On-floor coaching support, movement guidance, and optional personal training programs.',
    isSample: false,
  },
  {
    id: 'pillar-3',
    indexLabel: '03',
    title: 'Goal-Aligned Programs',
    description:
      'Structured strength, conditioning, and mobility options tailored to all experience levels.',
    isSample: false,
  },
  {
    id: 'pillar-4',
    indexLabel: '04',
    title: 'Connected Member Experience',
    description:
      'Member and Staff portals connecting class bookings, QR attendance, payments, and workout plans.',
    isSample: false,
  },
];

export const ABOUT_STORY_CONTENT = {
  eyebrow: 'About Gym Revolution',
  headline: 'Built for Focused Training and Long-Term Progression',
  storyParagraphs: [
    'GYM REVOLUTION provides a disciplined, well-equipped fitness environment where consistent effort leads to real results.',
    'From free weights and commercial cardio stations to functional turf and group studio classes, every zone supports progression at your pace.',
  ],
  philosophyTitle: 'Training Philosophy',
  philosophyPoints: [
    {
      label: 'Progressive Fundamentals',
      detail: 'Prioritize safe mechanics, measurable overload, and sustainable training habits.',
    },
    {
      label: 'Supportive Coaching Culture',
      detail: 'Pair newcomers and experienced lifters with approachable guidance on the floor.',
    },
    {
      label: 'Clean, Ready Equipment',
      detail: 'Maintain organized racks, serviced machines, and dependable daily standards.',
    },
  ],
  environmentImage: '/src/assets/images/facility_interior_1795614768565.jpg',
  environmentImageAlt: 'Organized free-weight and dumbbell zone inside a modern training facility',
  facilityZonesPreview: [
    {
      id: 'zone-strength',
      name: 'Free Weights & Power Racks',
      note: 'Dedicated strength racks, Olympic barbells, benches, and dumbbells.',
    },
    {
      id: 'zone-cardio',
      name: 'Conditioning & Cardio Floor',
      note: 'Commercial treadmills, bikes, cross-trainers, and functional turf space.',
    },
    {
      id: 'zone-studio',
      name: 'Group Class & Recovery Area',
      note: 'Studio space for group batches alongside locker and recovery amenities.',
    },
  ],
};
