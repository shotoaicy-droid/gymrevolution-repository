import { SiteConfig, TestimonialItem } from '../types/platform';

/**
 * Editable business configuration for GYM REVOLUTION (Ahmedabad, India).
 * Replace placeholder/sample values below once confirmed with gym management.
 */
export const SITE_CONFIG: SiteConfig = {
  brandName: 'GYM REVOLUTION',
  proposalSubtitle: 'Strength, Conditioning & Fitness Club · Ahmedabad',
  isSampleNoticeVisible: true,
  contact: {
    addressLabel: 'Ahmedabad Location (Placeholder)',
    addressValue: 'Ahmedabad, Gujarat, India — Exact street address & landmark to be confirmed',
    phoneValue: 'Phone Number To Be Confirmed',
    emailValue: 'inquiries@gymrevolution-example.com (Sample)',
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
      'Google Maps pin and embed will be linked to GYM REVOLUTION’s verified Ahmedabad coordinates prior to launch.',
  },
  socialLinks: [
    { platform: 'Instagram', href: 'https://www.instagram.com/', handlePlaceholder: 'Instagram (TBD)' },
    { platform: 'Facebook', href: 'https://www.facebook.com/', handlePlaceholder: 'Facebook (TBD)' },
  ],
  footerTagline:
    'A strength, conditioning, and fitness training club in Ahmedabad built around purposeful work, structured space, and consistent progression.',
};

export const SAMPLE_TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'sample-review-1',
    quote:
      'Sample Testimonial Slot: Showcase verified member stories here—covering their starting goals, coaching experience, and measurable progress over time.',
    authorLabel: 'Member Spotlight Slot 01 (Sample)',
    contextLabel: 'Strength & Conditioning Track · Placeholder',
    isSample: true,
  },
  {
    id: 'sample-review-2',
    quote:
      'Sample Testimonial Slot: Highlight group training energy, equipment upkeep, or personal coaching accountability once real member feedback is collected.',
    authorLabel: 'Member Spotlight Slot 02 (Sample)',
    contextLabel: 'Group Training Member · Placeholder',
    isSample: true,
  },
];

export const HERO_MEDIA = {
  image: '/src/assets/images/hero_gym_floor_1795614767619.jpg',
  imageAlt: 'Modern strength training floor with matte black power racks and calibrated barbells',
};
