import { GymLegalContent } from '../types/platform';

/**
 * Editable template content for GYM REVOLUTION legal & safety agreements.
 * Gym owners/administrators can review, customize, and publish updates from Admin Settings.
 */
export const DEFAULT_GYM_LEGAL_CONTENT: GymLegalContent = {
  documentVersion: 'v1.0-draft',
  gymRulesText: [
    'GYM REVOLUTION — CLUB RULES & FACILITY GUIDELINES (EDITABLE OWNER TEMPLATE)',
    '',
    '1. Check-In & Access: Every member must check in at reception using their registered member profile and active membership credentials. Membership access is strictly personal and non-transferable.',
    '2. Training Attire & Footwear: Clean athletic footwear and appropriate workout attire are required on the gym floor and group studio.',
    '3. Equipment Etiquette: Return weights, dumbbells, and attachments to their designated racks after use, and wipe down benches and cardio machines.',
    '4. Safety & Spotting: Use barbell collars during heavy lifts and request floor staff assistance before attempting unfamiliar movements.',
    '5. Conduct: Respect all fellow members and gym staff. Any unsafe or disruptive conduct may result in membership suspension.',
  ].join('\n'),
  liabilityWaiverText: [
    'GYM REVOLUTION — ACKNOWLEDGEMENT & ASSUMPTION OF RISK (EDITABLE OWNER TEMPLATE)',
    '',
    'This template document should be reviewed and approved by the GYM REVOLUTION owner/legal counsel before live production use.',
    '',
    '1. Voluntary Participation: You acknowledge that strength training, cardiovascular conditioning, and group studio activities involve physical exertion.',
    '2. Personal Responsibility: You agree to train within your safe physical capability, follow coach instructions, and report any equipment malfunction immediately to staff.',
    '3. Belongings: Please secure personal valuables in lockers; the facility is not responsible for unattended items.',
  ].join('\n'),
  healthDeclarationText: [
    'GYM REVOLUTION — HEALTH & SAFETY DECLARATION (EDITABLE OWNER TEMPLATE)',
    '',
    '1. Physical Readiness: You confirm that to the best of your knowledge, you are fit to participate in physical exercise or have disclosed any relevant conditions in the confidential Health & Safety section.',
    '2. Medical Consultation: If you experience dizziness, chest discomfort, or acute pain during training, stop exercising immediately and notify facility staff.',
    '3. Confidential Handling: Health disclosures are stored separately from general profiles and used solely for safe training guidance and emergency response.',
  ].join('\n'),
};

/**
 * Editable template copy for Checkout policy links.
 * Gym management should review and finalize official refund/cancellation terms before live launch.
 */
export const DEFAULT_CHECKOUT_POLICIES = {
  cancellationAndRefundText: [
    'GYM REVOLUTION — CANCELLATION & REFUND POLICY (OWNER-EDITABLE TEMPLATE)',
    '',
    '1. Verification Before Activation: Membership access activates only after payment verification via the configured payment gateway or GYM REVOLUTION front desk.',
    '2. Cancellation & Transfers: Membership cancellation, freeze eligibility, and refund terms are governed by GYM REVOLUTION management policy at the SP Ring Road, New Shahibaug club.',
    '3. Promotional & Group Tiers: Discounted annual, female promotional, couple, and group passes are subject to active club eligibility and reception confirmation.',
    '4. Support: For billing or cancellation questions before activation, contact reception at +91 97272 52239.',
  ].join('\n'),
  privacyPolicyText: [
    'GYM REVOLUTION — CHECKOUT PRIVACY NOTICE (OWNER-EDITABLE TEMPLATE)',
    '',
    '1. Contact & Membership Records: Your name, mobile number, email address, and selected plan are stored solely to process membership enrollment, verification, and club access.',
    '2. Payment Credentials: GYM REVOLUTION never collects or stores raw debit/credit card numbers, CVVs, or UPI PINs inside this website.',
    '3. Security & Access: Billing records and membership status are protected by verified account authentication and role-based access controls.',
  ].join('\n'),
};

