import { TrainerProfile, TrainingProgram } from '../types/platform';

export const TRAINING_PROGRAMS: TrainingProgram[] = [
  {
    id: 'prog-strength',
    category: 'Strength',
    title: 'Barbell & Hypertrophy Training',
    summary:
      'Structured compound lifting and accessory work designed to build foundational strength and muscular balance.',
    equipmentFocus: 'Squat racks, Olympic barbells, calibrated plates, and dedicated benches.',
    targetAudience: 'Beginners through experienced lifters',
    image: '/src/assets/images/program_strength_1795614767588.jpg',
    imageAlt: 'Athlete performing a barbell back squat inside a dark strength rack',
    isSample: false,
  },
  {
    id: 'prog-conditioning',
    category: 'Conditioning',
    title: 'Metabolic & Endurance Studio',
    summary:
      'Interval-based cardio and heart-rate conditioning blocks tailored for stamina and work capacity.',
    equipmentFocus: 'Rowers, stationary bikes, and performance interval monitors.',
    targetAudience: 'All fitness levels with scalable pace',
    image: '/src/assets/images/program_conditioning_1795614768488.jpg',
    imageAlt: 'Athletes training on rowing machines and indoor bikes in a conditioning studio',
    isSample: false,
  },
  {
    id: 'prog-functional',
    category: 'Functional & Combat',
    title: 'Turf, Sled & Bag Conditioning',
    summary:
      'High-output athletic movement combining heavy bag rounds, sled work, and core stability drills.',
    equipmentFocus: 'Heavy bags, sprint turf, kettlebells, and medicine balls.',
    targetAudience: 'Athletic conditioning & stress relief',
    image: '/src/assets/images/program_boxing_1795614768341.jpg',
    imageAlt: 'Functional turf lane and suspended heavy punching bags in a training gym',
    isSample: false,
  },
  {
    id: 'prog-pt',
    category: 'Personal Coaching',
    title: '1-on-1 Personal Training',
    summary:
      'Dedicated coach-led sessions customized around mobility screening, specific body-composition goals, or sport prep.',
    equipmentFocus: 'Full-facility access plus dedicated assessment tracking.',
    targetAudience: 'Members seeking individualized programming',
    image: '/src/assets/images/facility_interior_1795614768565.jpg',
    imageAlt: 'Organized dumbbell and bench training area inside the gym',
    isSample: false,
  },
];

export const EQUIPMENT_OVERVIEW_ITEMS = [
  {
    id: 'eq-1',
    zone: 'Zone 01 · Free Weights',
    details: 'Calibrated steel plates, urethane dumbbells up to 50kg, and heavy-duty competition benches.',
  },
  {
    id: 'eq-2',
    zone: 'Zone 02 · Selectorized & Plate-Loaded',
    details: 'Ergonomic cable stations, leg press, hack squat, and targeted isolation machines.',
  },
  {
    id: 'eq-3',
    zone: 'Zone 03 · Conditioning & Turf',
    details: 'Commercial treadmills, Concept2 rowers, air bikes, and functional sled turf tracks.',
  },
];

export const TRAINER_PROFILES: TrainerProfile[] = [];
