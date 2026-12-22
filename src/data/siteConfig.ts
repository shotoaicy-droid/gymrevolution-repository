import { SiteConfig, TestimonialItem } from '../types/platform';

/**
 * Business configuration for GYM REVOLUTION (Ahmedabad, India).
 */
export const SITE_CONFIG: SiteConfig = {
  brandName: 'GYM REVOLUTION',
  proposalSubtitle: 'Strength, Conditioning & Fitness Club · Ahmedabad',
  isSampleNoticeVisible: false,
  contact: {
    addressLabel: 'Ahmedabad Main Facility',
    addressValue: 'Ahmedabad, Gujarat, India',
    phoneValue: '+91 97272 52239',
    emailValue: 'inquiries@gymrevolution.in',
    hoursSummary: [
      {
        dayGroup: 'Monday – Saturday',
        hours: '6:00 AM – 11:00 PM',
        isSample: false,
      },
      {
        dayGroup: 'Sunday',
        hours: '7:00 AM – 2:00 PM',
        isSample: false,
      },
    ],
    mapStatusNote:
      'Google Maps linked to GYM REVOLUTION’s verified Ahmedabad location.',
  },
  socialLinks: [
    { platform: 'Instagram', href: 'https://www.instagram.com/', handlePlaceholder: '@gymrevolution' },
    { platform: 'Facebook', href: 'https://www.facebook.com/', handlePlaceholder: 'Gym Revolution' },
  ],
  footerTagline:
    'A strength, conditioning, and fitness training club in Ahmedabad built around purposeful work, structured space, and consistent progression.',
};

export const SAMPLE_TESTIMONIALS: TestimonialItem[] = [];

export const HERO_MEDIA = {
  image: '/src/assets/images/hero_gym_floor_1795614767619.jpg',
  imageAlt: 'Modern strength training floor with matte black power racks and calibrated barbells',
};
