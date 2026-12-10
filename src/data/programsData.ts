import { TrainerProfile, TrainingProgram } from '../types/platform';

export const TRAINING_PROGRAMS: TrainingProgram[] = [
  {
    id: 'prog-strength',
    category: 'Strength',
    title: 'Barbell & Hypertrophy Training',
    summary:
      'Sample program description: Structured compound lifting and accessory work designed to build foundational strength and muscular balance.',
    equipmentFocus: 'Sample equipment focus: Squat racks, Olympic barbells, calibrated plates, benches (to be verified).',
    targetAudience: 'Beginners through experienced lifters',
    image: '/src/assets/images/program_strength_1795614767588.jpg',
    imageAlt: 'Athlete performing a barbell back squat inside a dark strength rack',
    isSample: true,
  },
  {
    id: 'prog-conditioning',
    category: 'Conditioning',
    title: 'Metabolic & Endurance Studio',
    summary:
      'Sample program description: Interval-based cardio and heart-rate conditioning blocks tailored for stamina and work capacity.',
    equipmentFocus: 'Sample equipment focus: Rowers, stationary bikes, and interval monitors (to be verified).',
    targetAudience: 'All fitness levels with scalable pace',
    image: '/src/assets/images/program_conditioning_1795614768488.jpg',
    imageAlt: 'Athletes training on rowing machines and indoor bikes in a conditioning studio',
    isSample: true,
  },
  {
    id: 'prog-functional',
    category: 'Functional & Combat',
    title: 'Turf, Sled & Bag Conditioning',
    summary:
      'Sample program description: High-output athletic movement combining heavy bag rounds, sled work, and core stability drills.',
    equipmentFocus: 'Sample equipment focus: Heavy bags, sprint turf, kettlebells, medicine balls (to be verified).',
    targetAudience: 'Athletic conditioning & stress relief',
    image: '/src/assets/images/program_boxing_1795614768341.jpg',
    imageAlt: 'Functional turf lane and suspended heavy punching bags in a training gym',
    isSample: true,
  },
  {
    id: 'prog-pt',
    category: 'Personal Coaching',
    title: '1-on-1 Personal Training',
    summary:
      'Sample program description: Dedicated coach-led sessions customized around mobility screening, specific body-composition goals, or sport prep.',
    equipmentFocus: 'Sample equipment focus: Full-facility access plus dedicated assessment tracking (to be verified).',
    targetAudience: 'Members seeking individualized programming',
    image: '/src/assets/images/facility_interior_1795614768565.jpg',
    imageAlt: 'Organized dumbbell and bench training area inside the gym',
    isSample: true,
  },
];

export const EQUIPMENT_OVERVIEW_ITEMS = [
  {
    id: 'eq-1',
    zone: 'Zone 01 · Free Weights (Sample)',
    details: 'Placeholder for verified brand names, dumbbell weight increments, and lifting platforms.',
  },
  {
    id: 'eq-2',
    zone: 'Zone 02 · Selectorized & Plate-Loaded (Sample)',
    details: 'Placeholder for confirmed cable stations, leg press, and isolation machines.',
  },
  {
    id: 'eq-3',
    zone: 'Zone 03 · Conditioning & Turf (Sample)',
    details: 'Placeholder for confirmed treadmills, air bikes, rowers, and functional rig specs.',
  },
];

export const TRAINER_PROFILES: TrainerProfile[] = [
  {
    id: 'trainer-1',
    sampleLabel: 'Sample Staff Profile 01',
    roleTitle: 'Lead Strength Staff (Role Placeholder)',
    specialty: 'Barbell Mechanics & Strength',
    qualificationStatus: 'Verified certifications & name to be added',
    bio: 'Placeholder bio: Replace with actual staff background, years of coaching experience, and training focus.',
    image: '/src/assets/images/trainer_portrait_1795614768836.jpg',
    imageAlt: 'Portrait of gym strength staff standing beside a squat rack',
    isSample: true,
  },
  {
    id: 'trainer-2',
    sampleLabel: 'Sample Staff Profile 02',
    roleTitle: 'Conditioning Staff (Role Placeholder)',
    specialty: 'Endurance & Group Sessions',
    qualificationStatus: 'Verified certifications & name to be added',
    bio: 'Placeholder bio: Replace with actual staff photo, credentials, and class specialties offered at Gym Revolution.',
    image: '/src/assets/images/program_conditioning_1795614768488.jpg',
    imageAlt: 'Group conditioning studio coaching environment',
    isSample: true,
  },
  {
    id: 'trainer-3',
    sampleLabel: 'Sample Staff Profile 03',
    roleTitle: 'Coaching Staff (Role Placeholder)',
    specialty: 'Mobility & Functional Fitness',
    qualificationStatus: 'Verified certifications & name to be added',
    bio: 'Placeholder bio: Replace with actual staff photo, qualifications, and 1-on-1 coaching availability.',
    image: '/src/assets/images/program_boxing_1795614768341.jpg',
    imageAlt: 'Functional training and bag work zone',
    isSample: true,
  },
];
