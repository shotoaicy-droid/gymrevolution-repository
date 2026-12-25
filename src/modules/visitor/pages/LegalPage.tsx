import React from 'react';
import { PageHero } from '../../../components/layout/PageHero';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { RouteLink } from '../../../context/RouterContext';
import { formatOperatingHoursCompact } from '../../../lib/businessSettingsUtils';

export type LegalDocumentKind = 'privacy' | 'terms' | 'refund';

interface LegalPageProps {
  kind: LegalDocumentKind;
}

const LEGAL_HERO_META: Record<
  LegalDocumentKind,
  { title: string; subtitle: string; breadcrumb: string }
> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle:
      'How we collect, store, protect, and use member registration, safety disclosure, and attendance records.',
    breadcrumb: 'Privacy Policy',
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle:
      'Membership usage rules, digital account access, floor safety expectations, and facility terms.',
    breadcrumb: 'Terms & Conditions',
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    subtitle:
      'Rules governing membership cancellations, cycle transfers, medical freezes, and verified payment adjustments.',
    breadcrumb: 'Refund Policy',
  },
};

export const LegalPage: React.FC<LegalPageProps> = ({ kind }) => {
  const { businessProfile, policies } = useGymPolicies();
  const meta = LEGAL_HERO_META[kind];
  const compactHours = formatOperatingHoursCompact(policies);

  return (
    <div className="bg-[var(--gr-color-bg,#090909)] text-[var(--gr-color-text,#FFFFFF)]">
      <PageHero
        title={meta.title}
        subtitle={meta.subtitle}
        breadcrumbCurrent={meta.breadcrumb}
      />

      <section className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-14 sm:py-18 space-y-10">
        {/* Top quick-switch strip */}
        <nav
          aria-label="Legal policy navigation"
          className="flex flex-wrap items-center gap-3 border-b border-[var(--gr-color-border,#303030)] pb-6 text-xs font-semibold uppercase tracking-wider"
        >
          <RouteLink
            to="/privacy"
            className={`px-4 py-2 rounded-md border transition-colors ${
              kind === 'privacy'
                ? 'border-[var(--gr-color-primary,#DC2626)] bg-[var(--gr-color-primary,#DC2626)] text-white'
                : 'border-[var(--gr-color-border,#303030)] bg-[var(--gr-color-surface,#171717)] text-[var(--gr-color-muted,#B8B8B8)] hover:text-white'
            }`}
          >
            Privacy Policy
          </RouteLink>
          <RouteLink
            to="/terms"
            className={`px-4 py-2 rounded-md border transition-colors ${
              kind === 'terms'
                ? 'border-[var(--gr-color-primary,#DC2626)] bg-[var(--gr-color-primary,#DC2626)] text-white'
                : 'border-[var(--gr-color-border,#303030)] bg-[var(--gr-color-surface,#171717)] text-[var(--gr-color-muted,#B8B8B8)] hover:text-white'
            }`}
          >
            Terms &amp; Conditions
          </RouteLink>
          <RouteLink
            to="/refund-policy"
            className={`px-4 py-2 rounded-md border transition-colors ${
              kind === 'refund'
                ? 'border-[var(--gr-color-primary,#DC2626)] bg-[var(--gr-color-primary,#DC2626)] text-white'
                : 'border-[var(--gr-color-border,#303030)] bg-[var(--gr-color-surface,#171717)] text-[var(--gr-color-muted,#B8B8B8)] hover:text-white'
            }`}
          >
            Refund &amp; Cancellation
          </RouteLink>
        </nav>

        {kind === 'privacy' && (
          <div className="space-y-8 text-sm leading-relaxed text-[var(--gr-color-muted,#B8B8B8)]">
            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                01. Information We Collect
              </h2>
              <p>
                {businessProfile.gymName} collects only the information needed to administer your
                club membership, member ID verification, front-desk attendance check-ins, and
                emergency safety readiness—including your full name, mobile phone number, email
                address, date of birth, profile photo (if provided), and emergency contact details.
              </p>
            </article>

            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                02. Health &amp; Safety Disclosures
              </h2>
              <p>
                Any medical or physical readiness notes submitted during digital onboarding and waiver
                acceptance are stored in restricted records accessible only to your authenticated
                account and authorized {businessProfile.gymName} management for gym-floor safety.
              </p>
            </article>

            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                03. Attendance, Payments &amp; Account Security
              </h2>
              <p>
                Check-in/check-out timestamps, class bookings, and payment verification references
                (such as UPI UTR references or front-desk receipt IDs) are retained strictly for
                membership validity tracking, accounting, and club access auditing. We do not sell
                or rent member personal data to third parties.
              </p>
            </article>

            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                04. Your Rights &amp; Data Requests
              </h2>
              <p>
                You can review and update your profile details through your Member Portal or request
                corrections at the reception desk. For privacy inquiries, email{' '}
                <span className="text-[var(--gr-color-text,#FFFFFF)]">{businessProfile.email}</span>{' '}
                or call{' '}
                <span className="text-[var(--gr-color-text,#FFFFFF)]">
                  {businessProfile.contactNumber}
                </span>
                .
              </p>
            </article>
          </div>
        )}

        {kind === 'terms' && (
          <div className="space-y-8 text-sm leading-relaxed text-[var(--gr-color-muted,#B8B8B8)]">
            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                01. Membership &amp; Access Eligibility
              </h2>
              <p>{policies.membershipRequirement}</p>
              <p>
                Your Member ID and digital account are strictly personal and may not be shared or
                transferred to another individual. Time-window restricted plans (such as{' '}
                {policies.ladiesRestriction.windowLabel} batch plans) are valid strictly within their
                approved hours.
              </p>
            </article>

            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                02. Attendance Check-In &amp; Facility Hours
              </h2>
              <p>{policies.attendanceRulesText}</p>
              <p>
                Standard club operating hours: <strong className="text-white">{compactHours}</strong>.
                Holiday closures or maintenance schedules may be announced by club management.
              </p>
            </article>

            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                03. Floor Safety, Hygiene &amp; Conduct
              </h2>
              <p>{policies.memberInstructions}</p>
              <p>
                All members must complete the digital safety waiver before first floor entry and
                maintain respectful conduct toward members, coaches, and staff. Management reserves
                the right to suspend access for safety violations or property misuse.
              </p>
            </article>

            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                04. Staff &amp; Portal Authorization
              </h2>
              <p>
                Staff, Trainer, Manager, and Owner portal permissions are granted solely by
                authorized club administration. Unauthorized access attempts are logged and blocked.
              </p>
            </article>
          </div>
        )}

        {kind === 'refund' && (
          <div className="space-y-8 text-sm leading-relaxed text-[var(--gr-color-muted,#B8B8B8)]">
            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                01. Cancellation &amp; Non-Transferability
              </h2>
              <p>{policies.cancellationPolicy}</p>
            </article>

            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                02. Direct UPI &amp; Front-Desk Payment Verification
              </h2>
              <p>
                When paying via bank-to-bank UPI, members submit their UTR transaction reference for
                front-desk confirmation. If a UPI transfer was debited twice or rejected before
                membership activation, contact reception with your transaction ID for verification
                and manual reversal or credit adjustment.
              </p>
            </article>

            <article className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-[var(--gr-color-text,#FFFFFF)]">
                03. Freeze &amp; Extension Requests
              </h2>
              <p>
                Medical or travel freeze requests must be submitted at the front desk prior to the
                current membership expiry date with supporting details, subject to club management
                approval.
              </p>
            </article>
          </div>
        )}

        <div className="rounded-xl border border-[var(--gr-color-border,#303030)] bg-[var(--gr-color-surface,#171717)] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1 text-xs text-[var(--gr-color-muted,#B8B8B8)]">
            <p className="font-semibold uppercase tracking-wider text-[var(--gr-color-text,#FFFFFF)]">
              Questions About Our Policies?
            </p>
            <p>
              {businessProfile.gymName} · {businessProfile.address}
            </p>
          </div>
          <RouteLink
            to="/contact"
            className="inline-flex items-center justify-center rounded-md bg-[var(--gr-color-primary,#DC2626)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[var(--gr-color-primary-hover,#EF4444)] whitespace-nowrap shrink-0 transition-colors"
          >
            Contact Front Desk
          </RouteLink>
        </div>
      </section>
    </div>
  );
};
