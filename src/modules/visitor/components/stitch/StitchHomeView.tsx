import React, { useState } from 'react';
import { useAuth } from '../../../../context/AuthContext';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { useRouter } from '../../../../context/RouterContext';
import { OPERATING_DAY_ROWS, isPlanRestrictedByLadiesBatch } from '../../../../data/gymPolicies';
import { MEMBERSHIP_PLANS } from '../../../../data/membershipData';
import { buildPhoneHref, buildWhatsappHref } from '../../../../lib/businessSettingsUtils';
import { scrollToSectionById } from '../../../../lib/scroll';

export const StitchHomeView: React.FC = () => {
  const { navigate, setSelectedPlan } = useRouter();
  const { user, profile, waiverAgreement } = useAuth();
  const { policies, businessProfile } = useGymPolicies();
  const [enquirySubmitted, setEnquirySubmitted] = useState(false);
  const isFemaleAnnualRestricted = isPlanRestrictedByLadiesBatch('plan-female-annual', policies);

  const handleJoinPlan = (planId: string) => {
    const plan = MEMBERSHIP_PLANS.find((p) => p.id === planId);
    if (plan) {
      setSelectedPlan({
        id: plan.id,
        tierName: plan.tierName,
        durationLabel: plan.durationLabel,
        priceDisplay: plan.priceDisplay,
        amountInr: plan.amountInr,
        peopleCovered: plan.peopleCovered,
        billingNote: plan.billingNote,
      });
    }

    if (!user) {
      navigate('/signup');
      return;
    }
    if (!profile?.profileCompleted) {
      navigate('/onboarding/profile');
      return;
    }
    if (!waiverAgreement) {
      navigate('/onboarding/waiver');
      return;
    }
    navigate('/checkout');
  };

  const handleEnquirySubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEnquirySubmitted(true);
    e.currentTarget.reset();
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const hash = anchor.getAttribute('href')?.slice(1);
    if (!hash) return;
    e.preventDefault();
    scrollToSectionById(hash);
  };

  return (
    <div
      onClick={handleContainerClick}
      className="stitch-home w-full pt-20 bg-surface-container-lowest text-on-surface font-body-md text-body-md antialiased selection:bg-tertiary-container selection:text-tertiary min-h-screen"
    >
      <div className="flex flex-col w-full">
        {/* SECTION 1: HERO */}
        <section
          className="relative w-full min-h-[82vh] md:min-h-[92vh] flex items-center justify-center overflow-hidden bg-primary-container scroll-mt-20"
          id="hero"
        >
          {/* Atmospheric Visual Layer - High Impact Photography Background */}
          <div className="absolute inset-0 z-0">
            <img
              alt="Gym Revolution elite training environment featuring heavy racks and dark architectural lighting"
              className="w-full h-full object-cover object-center filter brightness-[0.55] sm:brightness-[0.42] contrast-[1.18]"
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuDICmgGuBEMvd93xdxapzlSAOVCOT8BUu-5hogrLXIc8kx__Rx_sbn-rL0l7Jgt526cKAwkZMadZlGTDf7yEj1YsjLqWIxIFn_d5qHq-tagFDOA6QNS7aFN4MHZXgCbe1_ckweCuOrDcnR0l6icC9mLuSm7Fj1wbMc1Cn6DTppHYO5A8IdzCTTM0V_bjb6xk4iKwpKzOUiSjL9tTtigDowHkYOMDQCdDTcB3Z_B-geB"
            />
            {/* Disciplined Precision Gradients allowing image prominence */}
            <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest via-primary-container/40 to-black/30 sm:via-primary-container/60 sm:to-primary-container/80" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-black/60 sm:from-primary-container/90 sm:via-transparent sm:to-primary-container/70" />
          </div>
          {/* Architectural Coordinate Grid / Ambient Framing */}
          <div className="absolute inset-0 pointer-events-none z-10 flex justify-between max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin opacity-20">
            <div className="w-px h-full bg-outline-variant" />
            <div className="w-px h-full bg-outline-variant hidden md:block" />
            <div className="w-px h-full bg-outline-variant" />
          </div>
          {/* Hero Content Container - Proportional mobile scaling */}
          <div className="relative z-20 max-w-[1440px] w-full mx-auto px-4 sm:px-gutter-mobile lg:px-margin pt-6 sm:pt-12 pb-8 sm:pb-20 flex flex-col justify-between min-h-[75vh] sm:min-h-[82vh]">
            {/* Main Headline Block */}
            <div className="my-auto max-w-4xl">
              <div className="inline-flex items-center gap-2 text-[#DC2626] font-bold text-xs sm:text-lg md:text-2xl tracking-widest uppercase mb-2 sm:mb-4">
                <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#DC2626]" />
                <span>THE BIGGEST GYM IN NEW SHAHIBAUG</span>
              </div>
              <h1 className="font-display-hero text-2xl sm:text-4xl md:text-display-hero uppercase tracking-tight text-white mb-2 sm:mb-space-md">
                TRANSFORM <br className="hidden sm:inline" />
                <span className="text-white">YOUR </span>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-white to-primary/80">
                  LIMITS
                </span>
              </h1>
              <p className="font-body-md text-xs sm:text-body-lg md:text-body-xl text-on-surface-variant max-w-2xl font-normal leading-relaxed mb-4 sm:mb-space-xl">
                Welcome to GYM REVOLUTION. A dedicated fitness space equipped for strength training,
                cardio, and everyday workout goals.
              </p>
              {/* CTA Cluster - Compact and proportional */}
              <div className="flex flex-row items-center gap-3 sm:gap-space-md">
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      navigate('/signup');
                    } else {
                      navigate('/membership');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 sm:gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-xs sm:text-label-md uppercase px-4 sm:px-8 py-2.5 sm:py-4 rounded-lg tracking-wider sm:tracking-widest transition-all duration-150 active:bg-[#B91C1C] shadow-lg shadow-black/40 group cursor-pointer"
                >
                  <span>Join Now</span>
                  <span className="material-symbols-outlined text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </button>
                <a
                  className="inline-flex items-center justify-center bg-surface-container/70 hover:bg-white text-white hover:text-primary-container font-label-md text-xs sm:text-label-md uppercase px-4 sm:px-8 py-2.5 sm:py-4 rounded-lg tracking-wider sm:tracking-widest transition-all duration-150 backdrop-blur-sm border border-white/10"
                  href="#facilities"
                >
                  Explore Gym
                </a>
              </div>
            </div>
            {/* Minimalist Key Standards Bar - Horizontal & Compact on Mobile */}
            <div className="w-full pt-3 sm:pt-8 mt-4 sm:mt-12 bg-surface-container-lowest/80 backdrop-blur-md rounded-xl p-3 sm:p-space-lg border border-white/5">
              <div className="grid grid-cols-3 gap-2 sm:gap-x-8">
                <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-1 sm:gap-space-md">
                  <div className="w-6 h-6 sm:w-8 sm:h-8 rounded bg-surface-container flex items-center justify-center shrink-0 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[14px] sm:text-[20px]">verified</span>
                  </div>
                  <div>
                    <p className="font-headline-sm text-[10px] sm:text-headline-sm uppercase text-white tracking-wide font-bold">
                      STRENGTH
                    </p>
                    <p className="font-body-sm text-[9px] sm:text-body-sm text-on-surface-variant hidden sm:block">
                      Barbells, dumbbells, benches, and workout racks
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-1 sm:gap-space-md">
                  <div className="w-6 h-6 sm:w-8 sm:h-8 rounded bg-surface-container flex items-center justify-center shrink-0 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[14px] sm:text-[20px]">lock_open_right</span>
                  </div>
                  <div>
                    <p className="font-headline-sm text-[10px] sm:text-headline-sm uppercase text-white tracking-wide font-bold">
                      CARDIO
                    </p>
                    <p className="font-body-sm text-[9px] sm:text-body-sm text-on-surface-variant hidden sm:block">
                      Equipment for endurance and everyday fitness
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-1 sm:gap-space-md">
                  <div className="w-6 h-6 sm:w-8 sm:h-8 rounded bg-surface-container flex items-center justify-center shrink-0 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[14px] sm:text-[20px]">layers</span>
                  </div>
                  <div>
                    <p className="font-headline-sm text-[10px] sm:text-headline-sm uppercase text-white tracking-wide font-bold">
                      COMMUNITY
                    </p>
                    <p className="font-body-sm text-[9px] sm:text-body-sm text-on-surface-variant hidden sm:block">
                      A welcoming space for all fitness levels
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: ABOUT US */}
        <section className="w-full bg-surface-container-lowest py-24 relative overflow-hidden scroll-mt-20" id="about">
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Section Header Label */}
            <div className="flex items-center gap-space-sm mb-4">
              <span className="w-2 h-2 bg-[#DC2626]" />
              <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                WHO WE ARE
              </span>
            </div>
            {/* Main Section Heading */}
            <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight mb-16 max-w-3xl">
              MORE THAN JUST A GYM
            </h2>
            {/* Editorial Grid: Image + Manifesto */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
              {/* Visual Asset (Black & White Athlete Focus) */}
              <div className="lg:col-span-6 relative">
                <div className="relative w-full aspect-[4/5] rounded-xl overflow-hidden bg-surface-container shadow-2xl">
                  <img
                    alt="Focused athletic man training in GYM REVOLUTION"
                    className="w-full h-full object-cover object-center filter grayscale contrast-[1.25] brightness-[0.9]"
                    src="/src/assets/images/regenerated_image_1796311908036.png"
                  />
                  {/* Monolithic Architectural Framing Tag */}
                  <div className="absolute bottom-0 left-0 right-0 p-space-lg bg-gradient-to-t from-primary-container via-primary-container/80 to-transparent flex items-end justify-between">
                    <div>
                      <p className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                        CONSISTENCY &amp; EFFORT
                      </p>
                      <p className="font-headline-sm text-headline-sm uppercase text-white mt-1">
                        TRAIN AT YOUR OWN PACE.
                      </p>
                    </div>
                  </div>
                </div>
                {/* Clean Geometric Underlay */}
                <div className="absolute -bottom-6 -right-6 w-32 h-32 bg-[#DC2626]/10 -z-10 rounded-xl hidden md:block" />
              </div>
              {/* Narrative & Value Pillars */}
              <div className="lg:col-span-6 flex flex-col justify-center">
                <div className="space-y-6 text-on-surface mb-12">
                  <p className="font-body-xl text-body-lg md:text-body-xl text-white font-normal leading-relaxed">
                    GYM REVOLUTION is a welcoming fitness space where members can work towards their
                    personal health and fitness goals using our available gym facilities and training
                    services.
                  </p>
                  <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                    Whether you are focused on building strength, improving cardiovascular endurance,
                    or maintaining an active routine, our gym provides the essential equipment and
                    environment to support your progress.
                  </p>
                  <div className="p-space-md rounded-lg bg-surface-container/60 border-l-4 border-[#DC2626] text-white">
                    <p className="font-headline-sm text-headline-sm uppercase tracking-wide">
                      Strength starts here!
                    </p>
                    <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                      Be strong, be healthy — only at Gym Revolution.
                    </p>
                  </div>
                </div>
                {/* 3 Foundational Pillars Cards */}
                <div className="grid grid-cols-1 gap-4">
                  {/* Pillar 1 */}
                  <div className="bg-surface-container/70 rounded-xl p-space-lg flex items-start gap-space-md transition-colors hover:bg-surface-container">
                    <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 text-white">
                      <span className="material-symbols-outlined text-[20px] text-[#DC2626]">
                        hardware
                      </span>
                    </div>
                    <div>
                      <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-1">
                        STRENGTH EQUIPMENT
                      </h3>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Access to barbells, dumbbells, benches, and workout machines for full-body
                        training.
                      </p>
                    </div>
                  </div>
                  {/* Pillar 2 */}
                  <div className="bg-surface-container/70 rounded-xl p-space-lg flex items-start gap-space-md transition-colors hover:bg-surface-container">
                    <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 text-white">
                      <span className="material-symbols-outlined text-[20px] text-[#DC2626]">
                        bolt
                      </span>
                    </div>
                    <div>
                      <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-1">
                        WELCOMING ATMOSPHERE
                      </h3>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        A focused, supportive environment suited for both beginners and experienced
                        lifters.
                      </p>
                    </div>
                  </div>
                  {/* Pillar 3 */}
                  <div className="bg-surface-container/70 rounded-xl p-space-lg flex items-start gap-space-md transition-colors hover:bg-surface-container">
                    <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 text-white">
                      <span className="material-symbols-outlined text-[20px] text-[#DC2626]">
                        space_dashboard
                      </span>
                    </div>
                    <div>
                      <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-1">
                        TRAINING SERVICES
                      </h3>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Guidance and structured workout options available to help you stay consistent.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: FACILITIES AND EQUIPMENT */}
        <section className="w-full bg-primary-container py-24 relative scroll-mt-20" id="facilities">
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Section Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-16">
              <div>
                <div className="flex items-center gap-space-sm mb-3">
                  <span className="w-2 h-2 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    FACILITY OVERVIEW
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                  GYM FACILITIES &amp; EQUIPMENT
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-xl">
                  Essential equipment and training areas available for strength, cardio, and general
                  fitness.
                </p>
              </div>
            </div>
            {/* Facilities Bento Grid (5 Categories) */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
              {/* CARD 1: Strength Training */}
              <div className="group bg-surface-container rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:bg-surface-container-high shadow-xl">
                <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container-lowest">
                  <img
                    alt=""
                    className="w-full h-full object-cover object-center filter grayscale group-hover:scale-105 transition-transform duration-300"
                    data-alt="Heavy duty power rack station in dark gym, steel barbell with Olympic calibrated competition weight plates, chalk on rubber platform, high contrast architectural lighting"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuC3aXcGrFTWulo3oartHu6yMzxBMuJa8Lhk4Ol19bdr2iUMib8BiSafP34ZPCQYra4SQKzCC-juznOE10Bqt5xHFUwE9-XtRCF1-ysV9EpuGep2RHMU6_3JDsLOxFPW-uTAiwTYgsnzWiQVnammVm9NaFi7uqWvFUUXhTDj7bOtrVAZSQw7sFlYwuh8I4J9xOdZDzxZ0hSASkNMyfgjIIT4K-R-ZRvNjrHrCh3cWALm"
                  />
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold mb-1 sm:mb-2">
                      TITANIUM IRON &amp; PLATE MATRIX
                    </h3>
                    <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6">
                      Equipped with biometric resistance pods and precision-calibrated dumbbells ranging from 2 kg to 60 kg.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 flex items-center justify-between">
                    <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                      BIOMETRIC RESISTANCE
                    </span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                      north_east
                    </span>
                  </div>
                </div>
              </div>
              {/* CARD 2: Cardio Training */}
              <div className="group bg-surface-container rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:bg-surface-container-high shadow-xl">
                <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container-lowest">
                  <img
                    alt=""
                    className="w-full h-full object-cover object-center filter grayscale group-hover:scale-105 transition-transform duration-300"
                    data-alt="Row of curved non-motorized treadmills, Concept2 rowing machines and SkiErgs in modern industrial gym studio with dim spotlighting"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuBgaxZxwUUnxGOXkMx_PC6XhNjRf_PgO9vuuXFTPT__uFWPUh0oGEBvFPyghn2c2iWTkseTkKsSRsYxURRU60wSz33Fd5Opqlaf9q5gR0Od3_vwTAvPF25mkuh7j1O7yCYrccUzZ57QGnb78YudMaimIim9SXN3o06p6Eh9gAmDcL3An3_pHCgaFe7zUlaJjeFxRIOBveQAv_WEYsmofk4vIsLfFBecoog4vays605i"
                  />
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold mb-1 sm:mb-2">
                      HYPER-VELOCITY CARDIO ARENA
                    </h3>
                    <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6">
                      Features kinetic self-powered runners, simulated altitude stair climbers, and virtual rowing decks.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 flex items-center justify-between">
                    <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                      KINETIC ENDURANCE
                    </span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                      north_east
                    </span>
                  </div>
                </div>
              </div>
              {/* CARD 3: Free Weights */}
              <div className="group bg-surface-container rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:bg-surface-container-high shadow-xl">
                <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container-lowest">
                  <img
                    alt="Heavy custom urethane dumbbells tiered precisely on luxury black steel weight racks in clean modern gym facility"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuACknMGCa3k9_qCmg06lDrCWp5-9bgQ15eiMx4lhLZ0M1OikQCsknm4doQQ8_4vrgtvf_7RfHAbvbU4TWn58iY4QS88rJExG-nJLgsETBWDYdcrqfYsYu6q1DgSn46BU-pira3KKyFrS-RVdXfIogACo0A7aeE76T1otcylFzRGhH9TFmHwY6VH_c1J1N8Sw75Z6uNBTlVsEUgfoMf8t9iZg1WTVHS1Ec96BU14ukOJ"
                  />
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold mb-1 sm:mb-2">
                      KINETIC RHYTHM &amp; HOLOGRAPHIC STUDIO
                    </h3>
                    <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6">
                      Dedicated ambient LED space used for immersive group sessions including pulse Zumba, antigravity aerobics, and sound-bath power yoga.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 flex items-center justify-between">
                    <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                      IMMERSIVE GROUP SESSIONS
                    </span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                      north_east
                    </span>
                  </div>
                </div>
              </div>
              {/* CARD 4: Studio & Recovery Facilities */}
              <div className="group bg-surface-container rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:bg-surface-container-high shadow-xl lg:col-span-1">
                <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container-lowest">
                  <img
                    alt=""
                    className="w-full h-full object-cover object-center filter grayscale group-hover:scale-105 transition-transform duration-300"
                    data-alt="Selectorized plate-loaded chest press, hack squat and lat pulldown gym machines made of matte black steel and carbon accents in moody dark fitness club"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuCp0Vq4q9KjEPEG0ZGLKfEN7HcVAdkXWO43N3QH5_QEXztwqNy3abNBtm_kfhH26IE9QiflcYZNW4IZnPq3URPBUy_twzlN760ihTsZJ3xlLgt69x1zDklFYTPIeg5nCcK-1JQzQJWgHNbZJsTdJWkKu4xT6h8aU39_r1GAhzfZK2KsYqnff6eRIA5rQ2egCvVSvwWWolWux5xL7nq2RV3MUYF-h6A5fSBfFY0LXdmt"
                  />
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold mb-1 sm:mb-2">
                      CRYO-THERMAL SANCTUARY &amp; LOUNGE
                    </h3>
                    <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6">
                      Includes infrared rejuvenation saunas, cold plunge immersion tubs, eucalyptus steam baths, and sanitized private restrooms.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 flex items-center justify-between">
                    <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                      SAUNA, STEAM &amp; RECOVERY
                    </span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                      north_east
                    </span>
                  </div>
                </div>
              </div>
              {/* CARD 5: Functional Training */}
              <div className="group bg-surface-container rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:bg-surface-container-high shadow-xl lg:col-span-2">
                <div className="relative w-full aspect-[21/9] overflow-hidden bg-surface-container-lowest">
                  <img
                    alt=""
                    className="w-full h-full object-cover object-center filter grayscale group-hover:scale-105 transition-transform duration-300"
                    data-alt="Turf sprint sled lane inside luxury gym, weighted push sled, kettlebell row, medicine balls, battle ropes, high resolution industrial interior with dark ceiling"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuB8M0hkim3RGXX6BEc1M-dW1ZncH_PkEuuMTXlI7JJA3ggTVRG3g_u1EWaauvNuxvEAglURLqxMUHR7vWKZsRfd4A8LGh59tbl-onbWI79amGfxAFNzRX5-OPah4vMMFWpv_9SDYBswVoOGDcJe9NvY1Q6WsmqyBXpZNVWySCZ5yZt1-qn0PPXlPgR6lFBikhf6d0Y7rM5nHwNuTzHynsPbbWh6Ln7HQn__rNymyk3-"
                  />
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold mb-1 sm:mb-2">
                        FUNCTIONAL &amp; CROSSFIT AREA
                      </h3>
                    </div>
                    <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6 max-w-2xl">
                      Artificial green turf strip, battle ropes, heavy tractor tires, medicine balls,
                      and an overhead monkey-bar ladder rig.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 flex items-center justify-between">
                    <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                      TURF &amp; CONDITIONING RIG
                    </span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                      north_east
                    </span>
                  </div>
                </div>
              </div>
            </div>
            {/* Facility Operational Disclaimer & Callout */}
            <div className="mt-16 pt-8 bg-surface-container-lowest p-space-lg rounded-xl flex flex-col sm:flex-row items-center justify-between gap-space-md">
              <div className="flex items-center gap-space-md text-on-surface-variant">
                <span className="material-symbols-outlined text-[#DC2626] text-[22px]">info</span>
                <p className="font-body-sm text-body-sm italic">
                  Facility specifications subject to on-site tour and customized member programs.
                  Private orientation sessions available upon enrollment.
                </p>
              </div>
              <a
                className="shrink-0 font-label-md text-label-md uppercase text-white hover:text-[#DC2626] transition-colors flex items-center gap-space-xs"
                href="#contact"
              >
                <span>Schedule A Facility Tour</span>
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </a>
            </div>
          </div>
        </section>

        {/* SECTION 4: TRAINING SERVICES */}
        <section
          className="w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="training"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Section Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ TRAINING SERVICES ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                PURPOSE-BUILT TRAINING PROGRAMS
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                Structured workout solutions and dedicated facility access designed around your
                individual fitness, conditioning, and physique aspirations.
              </p>
            </div>
            {/* Main 6 Training Programs Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
              {/* Program 1: Strength Training */}
              <div className="relative rounded-xl overflow-hidden border border-outline-variant/30 group shadow-xl min-h-[220px] sm:min-h-[280px] flex flex-col justify-between p-4 sm:p-space-lg transition-all duration-200 hover:border-[#DC2626]/70">
                <img
                  alt="Strength training with barbells and racks"
                  className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.15] group-hover:scale-105 transition-transform duration-500"
                  src="/src/assets/images/program_strength_1795614767588.jpg"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35 pointer-events-none" />
                <div className="relative z-10">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center shrink-0 mb-3 sm:mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[18px] sm:text-[22px]">fitness_center</span>
                  </div>
                  <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white tracking-wide mb-1 sm:mb-2 font-bold">
                    STRENGTH TRAINING
                  </h3>
                  <p className="text-[11px] sm:text-body-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                    Progressive strength workouts utilizing our pin-loaded and plate-loaded isolation machines, Olympic barbells, and dumbbells.
                  </p>
                </div>
                <div className="relative z-10 pt-3 sm:pt-4 border-t border-white/15 flex items-center justify-between text-[10px] sm:text-label-sm uppercase tracking-wider text-gray-300">
                  <span>MACHINES &amp; FREE WEIGHTS</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </div>
              </div>

              {/* Program 2: Weight Loss Training */}
              <div className="relative rounded-xl overflow-hidden border border-outline-variant/30 group shadow-xl min-h-[220px] sm:min-h-[280px] flex flex-col justify-between p-4 sm:p-space-lg transition-all duration-200 hover:border-[#DC2626]/70">
                <img
                  alt="Weight loss and conditioning workouts"
                  className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.15] group-hover:scale-105 transition-transform duration-500"
                  src="/src/assets/images/program_conditioning_1795614768488.jpg"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35 pointer-events-none" />
                <div className="relative z-10">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center shrink-0 mb-3 sm:mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[18px] sm:text-[22px]">local_fire_department</span>
                  </div>
                  <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white tracking-wide mb-1 sm:mb-2 font-bold">
                    WEIGHT LOSS TRAINING
                  </h3>
                  <p className="text-[11px] sm:text-body-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                    Active fitness training combining metabolic conditioning, cardio floor equipment, steady floor guidance, and practical diet tips.
                  </p>
                </div>
                <div className="relative z-10 pt-3 sm:pt-4 border-t border-white/15 flex items-center justify-between text-[10px] sm:text-label-sm uppercase tracking-wider text-gray-300">
                  <span>CARDIO &amp; NUTRITION</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </div>
              </div>

              {/* Program 3: Muscle Building */}
              <div className="relative rounded-xl overflow-hidden border border-outline-variant/30 group shadow-xl min-h-[220px] sm:min-h-[280px] flex flex-col justify-between p-4 sm:p-space-lg transition-all duration-200 hover:border-[#DC2626]/70">
                <img
                  alt="Muscle building gym floor and heavy weights"
                  className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.15] group-hover:scale-105 transition-transform duration-500"
                  src="/src/assets/images/muscle_building_floor_1795623790016.jpg"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35 pointer-events-none" />
                <div className="relative z-10">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center shrink-0 mb-3 sm:mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[18px] sm:text-[22px]">view_in_ar</span>
                  </div>
                  <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white tracking-wide mb-1 sm:mb-2 font-bold">
                    MUSCLE BUILDING
                  </h3>
                  <p className="text-[11px] sm:text-body-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                    Targeted resistance regimens integrating heavy free weights, specialized machines, and hypertrophy volume training.
                  </p>
                </div>
                <div className="relative z-10 pt-3 sm:pt-4 border-t border-white/15 flex items-center justify-between text-[10px] sm:text-label-sm uppercase tracking-wider text-gray-300">
                  <span>HYPERTROPHY &amp; VOLUME</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </div>
              </div>

              {/* Program 4: Cardio Training */}
              <div className="relative rounded-xl overflow-hidden border border-outline-variant/30 group shadow-xl min-h-[220px] sm:min-h-[280px] flex flex-col justify-between p-4 sm:p-space-lg transition-all duration-200 hover:border-[#DC2626]/70">
                <img
                  alt="Cardio endurance and gym interior equipment"
                  className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.15] group-hover:scale-105 transition-transform duration-500"
                  src="/src/assets/images/facility_interior_1795614768565.jpg"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35 pointer-events-none" />
                <div className="relative z-10">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center shrink-0 mb-3 sm:mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[18px] sm:text-[22px]">monitor_heart</span>
                  </div>
                  <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white tracking-wide mb-1 sm:mb-2 font-bold">
                    CARDIO TRAINING
                  </h3>
                  <p className="text-[11px] sm:text-body-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                    Cardiovascular endurance workouts utilizing commercial treadmills, cross-trainers, stationary bikes, and studio sessions.
                  </p>
                </div>
                <div className="relative z-10 pt-3 sm:pt-4 border-t border-white/15 flex items-center justify-between text-[10px] sm:text-label-sm uppercase tracking-wider text-gray-300">
                  <span>ENDURANCE &amp; STUDIO</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </div>
              </div>

              {/* Program 5: Functional Training */}
              <div className="relative rounded-xl overflow-hidden border border-outline-variant/30 group shadow-xl min-h-[220px] sm:min-h-[280px] flex flex-col justify-between p-4 sm:p-space-lg transition-all duration-200 hover:border-[#DC2626]/70">
                <img
                  alt="Functional training with boxing and turf drills"
                  className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.15] group-hover:scale-105 transition-transform duration-500"
                  src="/src/assets/images/program_boxing_1795614768341.jpg"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35 pointer-events-none" />
                <div className="relative z-10">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center shrink-0 mb-3 sm:mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[18px] sm:text-[22px]">sprint</span>
                  </div>
                  <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white tracking-wide mb-1 sm:mb-2 font-bold">
                    FUNCTIONAL TRAINING
                  </h3>
                  <p className="text-[11px] sm:text-body-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                    Dynamic movement routines executed on our dedicated artificial green turf strip with battle ropes, tires, and rig drills.
                  </p>
                </div>
                <div className="relative z-10 pt-3 sm:pt-4 border-t border-white/15 flex items-center justify-between text-[10px] sm:text-label-sm uppercase tracking-wider text-gray-300">
                  <span>TURF &amp; RIG DRILLS</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </div>
              </div>

              {/* Program 6: Personal Training */}
              <div className="relative rounded-xl overflow-hidden border border-outline-variant/30 group shadow-xl min-h-[220px] sm:min-h-[280px] flex flex-col justify-between p-4 sm:p-space-lg transition-all duration-200 hover:border-[#DC2626]/70">
                <img
                  alt="Personal training coach guidance"
                  className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.15] group-hover:scale-105 transition-transform duration-500"
                  src="/src/assets/images/trainer_portrait_1795614768836.jpg"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35 pointer-events-none" />
                <div className="relative z-10">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center shrink-0 mb-3 sm:mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[18px] sm:text-[22px]">sports</span>
                  </div>
                  <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white tracking-wide mb-1 sm:mb-2 font-bold">
                    PERSONAL TRAINING
                  </h3>
                  <p className="text-[11px] sm:text-body-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                    Dedicated 1-on-1 personalized coaching addressing specific goals like fat loss, muscular development, and form technique.
                  </p>
                </div>
                <div className="relative z-10 pt-3 sm:pt-4 border-t border-white/15 flex items-center justify-between text-[10px] sm:text-label-sm uppercase tracking-wider text-gray-300">
                  <span>1-ON-1 COACHING</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </div>
              </div>
            </div>
            {/* Additional Service Highlights Sub-Section */}
            <div className="mt-20 pt-16 border-t border-outline-variant/30">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-12">
                <div>
                  <div className="flex items-center gap-space-sm mb-2">
                    <span className="w-2 h-2 bg-[#DC2626]" />
                    <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                      [ ADDED VALUE ]
                    </span>
                  </div>
                  <h3 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg uppercase text-white tracking-tight">
                    FACILITY &amp; SERVICE HIGHLIGHTS
                  </h3>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1 max-w-xl">
                    Essential amenities and daily support available across the facility to maximize
                    member consistency and recovery.
                  </p>
                </div>
              </div>
              {/* 4 Service Highlight Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
                {/* Highlight 1 */}
                <div className="bg-surface-container/40 rounded-xl p-space-md border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors">
                  <div>
                    <div className="w-9 h-9 rounded bg-primary-container flex items-center justify-center shrink-0 mb-4 text-[#DC2626]">
                      <span className="material-symbols-outlined text-[20px]">support_agent</span>
                    </div>
                    <h4 className="font-headline-sm text-headline-sm uppercase text-white mb-2">
                      GENERAL FLOOR GUIDANCE
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                      Everyday on-floor staff presence to assist with exercise execution, machine
                      adjustments, and proper lifting form.
                    </p>
                  </div>
                  <div className="pt-4 mt-4 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                    <span>DAILY FLOOR SUPPORT</span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px]">check</span>
                  </div>
                </div>
                {/* Highlight 2 */}
                <div className="bg-surface-container/40 rounded-xl p-space-md border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors">
                  <div>
                    <div className="w-9 h-9 rounded bg-primary-container flex items-center justify-center shrink-0 mb-4 text-[#DC2626]">
                      <span className="material-symbols-outlined text-[20px]">groups</span>
                    </div>
                    <h4 className="font-headline-sm text-headline-sm uppercase text-white mb-2">
                      GROUP BATCH CLASSES
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                      Dynamic group studio batches for Zumba, aerobics, Power Yoga, and standard Yoga
                      conducted on the dedicated wooden studio floor.
                    </p>
                  </div>
                  <div className="pt-4 mt-4 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                    <span>STUDIO SESSIONS</span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px]">check</span>
                  </div>
                </div>
                {/* Highlight 3 */}
                <div className="bg-surface-container/40 rounded-xl p-space-md border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors">
                  <div>
                    <div className="w-9 h-9 rounded bg-primary-container flex items-center justify-center shrink-0 mb-4 text-[#DC2626]">
                      <span className="material-symbols-outlined text-[20px]">restaurant</span>
                    </div>
                    <h4 className="font-headline-sm text-headline-sm uppercase text-white mb-2">
                      DIET &amp; NUTRITION
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                      Personalized dietary recommendations and nutritional advice designed to
                      complement and fuel your training routine.
                    </p>
                  </div>
                  <div className="pt-4 mt-4 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                    <span>NUTRITIONAL GUIDANCE</span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px]">check</span>
                  </div>
                </div>
                {/* Highlight 4 */}
                <div className="bg-surface-container/40 rounded-xl p-space-md border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors">
                  <div>
                    <div className="w-9 h-9 rounded bg-primary-container flex items-center justify-center shrink-0 mb-4 text-[#DC2626]">
                      <span className="material-symbols-outlined text-[20px]">hot_tub</span>
                    </div>
                    <h4 className="font-headline-sm text-headline-sm uppercase text-white mb-2">
                      STEAM BATH &amp; SAUNA
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                      On-site wellness and therapeutic steam bath facilities designed for muscle
                      relaxation, detoxification, and post-workout recovery.
                    </p>
                  </div>
                  <div className="pt-4 mt-4 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                    <span>RECOVERY FACILITY</span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px]">check</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-16 bg-gradient-to-r from-primary-container via-surface-container to-primary-container border border-outline-variant/30 rounded-xl p-space-lg flex flex-col md:flex-row items-center justify-between gap-space-md shadow-xl text-center md:text-left">
              <div className="flex items-center gap-space-md">
                <div className="w-10 h-10 rounded-lg bg-[#DC2626]/10 flex items-center justify-center shrink-0 text-[#DC2626] mx-auto md:mx-0">
                  <span className="material-symbols-outlined text-[24px]">fitness_center</span>
                </div>
                <div>
                  <p className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                    ATHLETIC PHILOSOPHY
                  </p>
                  <h3 className="font-headline-md text-headline-md uppercase tracking-wide text-white mt-0.5">
                    FLEX YOUR EFFORT, NOT JUST YOUR MUSCLES.
                  </h3>
                </div>
              </div>
              <div className="shrink-0">
                <span className="inline-block px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant/40 text-[10px] font-label-sm uppercase tracking-wider text-on-surface-variant">
                  GYM REVOLUTION ETHOS
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: TRAINERS */}
        <section
          className="w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="trainers"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Section Header */}
            <div className="mb-16 flex flex-col md:flex-row md:items-end justify-between gap-space-md">
              <div>
                <div className="flex items-center gap-space-sm mb-3">
                  <span className="w-2 h-2 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    [ COACHING STAFF ]
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                  CERTIFIED FITNESS STAFF
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                  Dedicated gym staff available for personal guidance, technique instruction, and
                  motivation. Staff details and roster can be updated below.
                </p>
              </div>
              <div className="inline-flex items-center gap-space-xs px-3 py-1.5 rounded bg-surface-container border border-outline-variant/30 text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
                <span className="material-symbols-outlined text-[16px] text-[#DC2626]">
                  edit_note
                </span>
                <span>ROSTER READY TO CUSTOMIZE</span>
              </div>
            </div>
            {/* Trainers Grid (3 Cards) */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Trainer Card 1 */}
              <div className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 flex flex-col justify-between group shadow-xl transition-all duration-200 hover:border-[#DC2626]/70">
                <div className="relative w-full aspect-[4/5] bg-surface-container-lowest overflow-hidden">
                  <img
                    alt="GYM REVOLUTION Strength &amp; Conditioning Coach"
                    className="w-full h-full object-cover object-top filter grayscale contrast-[1.15] brightness-[0.88] group-hover:scale-105 group-hover:grayscale-0 transition-all duration-300"
                    src="/src/assets/images/trainer_portrait_1795614768836.jpg"
                  />
                  <div className="absolute top-3 right-3 bg-surface-container-lowest/80 backdrop-blur-md px-2.5 py-1 rounded text-[10px] uppercase font-label-sm tracking-wider text-on-surface-variant border border-outline-variant/30">
                    STAFF PROFILE
                  </div>
                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-surface-container via-surface-container/60 to-transparent p-3 sm:p-space-md">
                    <span className="font-label-sm text-[10px] sm:text-label-sm uppercase tracking-widest text-[#DC2626] font-bold">
                      STRENGTH &amp; CONDITIONING
                    </span>
                    <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white mt-0.5 font-bold">
                      LEAD STAFF COACH
                    </h3>
                  </div>
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between space-y-2 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <p className="font-label-md text-xs sm:text-label-md text-white uppercase tracking-wide font-bold">
                      Senior Strength Instructor
                    </p>
                    <p className="font-body-sm text-[11px] sm:text-body-sm text-on-surface-variant italic">
                      Certified Coaching Staff &amp; CSCS
                    </p>
                    <p className="font-body-sm text-[11px] sm:text-body-sm text-on-surface-variant leading-relaxed pt-1 sm:pt-2 line-clamp-2 sm:line-clamp-none">
                      Dedicated to barbell mastery, structural symmetry, progressive overload, and injury-free athletic performance.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 border-t border-outline-variant/30 flex items-center justify-between text-on-surface-variant font-label-sm text-[10px] sm:text-label-sm uppercase tracking-wider">
                    <span>1-ON-1 INSTRUCTION</span>
                    <span className="material-symbols-outlined text-[16px] sm:text-[18px] text-[#DC2626]">
                      badge
                    </span>
                  </div>
                </div>
              </div>

              {/* Trainer Card 2 */}
              <div className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 flex flex-col justify-between group shadow-xl transition-all duration-200 hover:border-[#DC2626]/70">
                <div className="relative w-full aspect-[4/5] bg-surface-container-lowest overflow-hidden">
                  <img
                    alt="GYM REVOLUTION Weight Loss &amp; Hypertrophy Specialist"
                    className="w-full h-full object-cover object-top filter grayscale contrast-[1.15] brightness-[0.88] group-hover:scale-105 group-hover:grayscale-0 transition-all duration-300"
                    src="/src/assets/images/program_conditioning_1795614768488.jpg"
                  />
                  <div className="absolute top-3 right-3 bg-surface-container-lowest/80 backdrop-blur-md px-2.5 py-1 rounded text-[10px] uppercase font-label-sm tracking-wider text-on-surface-variant border border-outline-variant/30">
                    STAFF PROFILE
                  </div>
                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-surface-container via-surface-container/60 to-transparent p-3 sm:p-space-md">
                    <span className="font-label-sm text-[10px] sm:text-label-sm uppercase tracking-widest text-[#DC2626] font-bold">
                      FAT LOSS &amp; HYPERTROPHY
                    </span>
                    <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white mt-0.5 font-bold">
                      RECOMPOSITION COACH
                    </h3>
                  </div>
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between space-y-2 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <p className="font-label-md text-xs sm:text-label-md text-white uppercase tracking-wide font-bold">
                      Conditioning Specialist
                    </p>
                    <p className="font-body-sm text-[11px] sm:text-body-sm text-on-surface-variant italic">
                      Certified Nutrition &amp; Metabolic Coach
                    </p>
                    <p className="font-body-sm text-[11px] sm:text-body-sm text-on-surface-variant leading-relaxed pt-1 sm:pt-2 line-clamp-2 sm:line-clamp-none">
                      Guides sustainable fat loss, metabolic conditioning, and structured muscle definition programs.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 border-t border-outline-variant/30 flex items-center justify-between text-on-surface-variant font-label-sm text-[10px] sm:text-label-sm uppercase tracking-wider">
                    <span>TECHNIQUE &amp; FORM</span>
                    <span className="material-symbols-outlined text-[16px] sm:text-[18px] text-[#DC2626]">
                      badge
                    </span>
                  </div>
                </div>
              </div>

              {/* Trainer Card 3 */}
              <div className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 flex flex-col justify-between group shadow-xl transition-all duration-200 hover:border-[#DC2626]/70">
                <div className="relative w-full aspect-[4/5] bg-surface-container-lowest overflow-hidden">
                  <img
                    alt="GYM REVOLUTION Functional &amp; Mobility Coach"
                    className="w-full h-full object-cover object-top filter grayscale contrast-[1.15] brightness-[0.88] group-hover:scale-105 group-hover:grayscale-0 transition-all duration-300"
                    src="/src/assets/images/program_boxing_1795614768341.jpg"
                  />
                  <div className="absolute top-3 right-3 bg-surface-container-lowest/80 backdrop-blur-md px-2.5 py-1 rounded text-[10px] uppercase font-label-sm tracking-wider text-on-surface-variant border border-outline-variant/30">
                    STAFF PROFILE
                  </div>
                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-surface-container via-surface-container/60 to-transparent p-3 sm:p-space-md">
                    <span className="font-label-sm text-[10px] sm:text-label-sm uppercase tracking-widest text-[#DC2626] font-bold">
                      FUNCTIONAL &amp; MOBILITY
                    </span>
                    <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white mt-0.5 font-bold">
                      MOBILITY STAFF
                    </h3>
                  </div>
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between space-y-2 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <p className="font-label-md text-xs sm:text-label-md text-white uppercase tracking-wide font-bold">
                      Functional Movement Expert
                    </p>
                    <p className="font-body-sm text-[11px] sm:text-body-sm text-on-surface-variant italic">
                      Joint Mobility &amp; Calisthenics Staff
                    </p>
                    <p className="font-body-sm text-[11px] sm:text-body-sm text-on-surface-variant leading-relaxed pt-1 sm:pt-2 line-clamp-2 sm:line-clamp-none">
                      Focuses on joint health, dynamic flexibility, rotational power, and full-body kinetic mobility.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 border-t border-outline-variant/30 flex items-center justify-between text-on-surface-variant font-label-sm text-[10px] sm:text-label-sm uppercase tracking-wider">
                    <span>PROGRAM DESIGN</span>
                    <span className="material-symbols-outlined text-[16px] sm:text-[18px] text-[#DC2626]">
                      badge
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: GROUP CLASSES */}
        <section
          className="w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="classes"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Section Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ STUDIO SESSIONS ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                GROUP FITNESS CLASSES
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                Dynamic group sessions hosted in our dedicated studio floor. Group classes run in
                batches designed for energy, community, and active wellness.
              </p>
            </div>
            {/* 3 Activity Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
              {/* Class 1: Zumba */}
              <div className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 flex flex-col justify-between group shadow-xl transition-all duration-200 hover:border-[#DC2626]/70 hover:bg-surface-container-high">
                <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container-lowest">
                  <img
                    alt="Zumba group class in studio"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuDDi1xWUypu59PcVJ2UR0S-ZSeU2E2hE5fBLFZ-fCIFR4q3v9odg02IfrOovRuOgcDYH42u8_frr9ARycKbY1UNw50Vg6tRPjXtiM7mtMzfkUw9Tp_ck4jnRTUwIksV9AWHGBsSX0X5m36jDxMMtlihQMaIXdId2E-Nb9w1ODNOzdvifq22hZgpm30VrQ9-iwjyEehf57KWq9mlEnHWCW7rRLHhUrSwjHp0NlEXQxdd"
                  />
                  <div className="absolute top-3 left-3 bg-surface-container-lowest/80 backdrop-blur-md px-2.5 py-1 rounded text-[10px] uppercase font-label-sm tracking-wider text-white border border-outline-variant/30">
                    STUDIO FLOOR
                  </div>
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1 sm:mb-2">
                      <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold">
                        ZUMBA
                      </h3>
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] sm:text-[20px]">
                        music_note
                      </span>
                    </div>
                    <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6">
                      High-energy dance fitness sessions set to upbeat music that make cardio fun
                      and engaging. Held in group batches on the studio floor.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 border-t border-outline-variant/30 flex items-center justify-between">
                    <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                      DANCE &amp; CARDIO
                    </span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                      north_east
                    </span>
                  </div>
                </div>
              </div>
              {/* Class 2: Aerobics */}
              <div className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 flex flex-col justify-between group shadow-xl transition-all duration-200 hover:border-[#DC2626]/70 hover:bg-surface-container-high">
                <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container-lowest">
                  <img
                    alt="Gym aerobics studio floor"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                    src="https://lh3.googleusercontent.com/aida/ALJJyrD2OTF4eTIU3rXRnNGaqFPerFLsTWFrgzDYzZD2KaXKRMKwpKabEd7T_BGi6Ef9Z7fEcp_zBbU6v06CP_LFJY9IdVUxdXWMmZU3X6jMqI4Jh7kpwvOH-yawHJFAos4aO7PyMPCeEqNYe6Ow0yKUz-AxhoWPxm20jjJeovcKcch29tR1L1vVaAUmtERsvGBUSyt9R-_IN8vFxYklu_z7nI0DKTleKxKlVcdrrXA29UA16Q"
                  />
                  <div className="absolute top-3 left-3 bg-surface-container-lowest/80 backdrop-blur-md px-2.5 py-1 rounded text-[10px] uppercase font-label-sm tracking-wider text-white border border-outline-variant/30">
                    STUDIO FLOOR
                  </div>
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1 sm:mb-2">
                      <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold">
                        AEROBICS
                      </h3>
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] sm:text-[20px]">
                        directions_run
                      </span>
                    </div>
                    <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6">
                      Rhythmic aerobic conditioning and step workouts aimed at boosting stamina,
                      agility, and overall cardiovascular health in a supportive group environment.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 border-t border-outline-variant/30 flex items-center justify-between">
                    <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                      STAMINA &amp; AGILITY
                    </span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                      north_east
                    </span>
                  </div>
                </div>
              </div>
              {/* Class 3: Yoga */}
              <div className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant/30 flex flex-col justify-between group shadow-xl transition-all duration-200 hover:border-[#DC2626]/70 hover:bg-surface-container-high">
                <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container-lowest">
                  <img
                    alt="Yoga and stretching in studio"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                    src="/src/assets/images/yoga_mobility_studio_1795623788299.jpg"
                  />
                  <div className="absolute top-3 left-3 bg-surface-container-lowest/80 backdrop-blur-md px-2.5 py-1 rounded text-[10px] uppercase font-label-sm tracking-wider text-white border border-outline-variant/30">
                    STUDIO FLOOR
                  </div>
                </div>
                <div className="p-3 sm:p-space-lg flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1 sm:mb-2">
                      <h3 className="font-headline-lg text-xs sm:text-headline-sm md:text-headline-lg uppercase text-white font-bold">
                        YOGA
                      </h3>
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] sm:text-[20px]">
                        self_improvement
                      </span>
                    </div>
                    <p className="font-body-md text-[11px] sm:text-body-md text-on-surface-variant line-clamp-2 sm:line-clamp-none mb-2 sm:mb-6">
                      Mindful movement, flexibility, and core stability sessions focusing on mobility,
                      breathing, and balanced physical wellness.
                    </p>
                  </div>
                  <div className="pt-2 sm:pt-4 border-t border-outline-variant/30 flex items-center justify-between">
                    <span className="font-label-md text-[10px] sm:text-label-md uppercase text-on-surface-variant group-hover:text-white transition-colors">
                      FLEXIBILITY &amp; MOBILITY
                    </span>
                    <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[20px] transition-transform duration-150 group-hover:translate-x-1">
                      north_east
                    </span>
                  </div>
                </div>
              </div>
            </div>
            {/* Registration & Batch Notice */}
            <div className="mt-16 bg-surface-container/60 border border-outline-variant/30 p-space-lg rounded-xl flex flex-col sm:flex-row items-center justify-between gap-space-md">
              <div className="flex items-center gap-space-md text-on-surface-variant">
                <span className="material-symbols-outlined text-[#DC2626] text-[22px]">
                  event_available
                </span>
                <p className="font-body-sm text-body-sm italic">
                  Studio batches and enrollment schedules are provided directly on-site at member
                  registration. Please contact or visit the front desk for current batch
                  availability.
                </p>
              </div>
              <a
                className="shrink-0 font-label-md text-label-md uppercase text-white hover:text-[#DC2626] transition-colors flex items-center gap-space-xs"
                href="#contact"
              >
                <span>Inquire At Desk</span>
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </a>
            </div>
          </div>
        </section>

        {/* SECTION 7: MEMBERSHIP PLANS */}
        <section
          className="w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="membership"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ MEMBERSHIP TIERS &amp; RATES ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                MEMBERSHIP PLANS
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-3xl leading-relaxed">
                Flexible membership packages designed for individual fitness, couples, and training
                groups. Rates represent reported and listed price indications; all terms and package
                confirmations subject to front-desk verification.
              </p>
            </div>
            {/* Pricing Grid (5 Cards) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {/* Plan 1: Monthly Membership */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between transition-all duration-200 hover:border-outline-variant/60 shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                      MONTHLY TIER
                    </span>
                    <span className="px-2.5 py-1 rounded bg-surface-container-lowest text-[10px] uppercase font-label-sm text-on-surface-variant border border-outline-variant/30">
                      1 MONTH
                    </span>
                  </div>
                  <h3 className="font-headline-md text-headline-md uppercase text-white mb-2">
                    MONTHLY MEMBERSHIP
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant italic mb-6">
                    Indicative reported member range (subject to confirmation)
                  </p>
                  <div className="mb-6 pb-6 border-b border-outline-variant/30">
                    <span className="font-headline-xl text-headline-xl text-white font-bold">
                      ₹2,000 – ₹4,000
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant ml-1">
                      / month
                    </span>
                  </div>
                  <ul className="space-y-3 mb-8">
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Full gym floor access &amp; machines</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Standard equipment &amp; free weights</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>General floor staff guidance</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Clean locker &amp; changing facilities</span>
                    </li>
                  </ul>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <a
                    className="inline-flex items-center justify-center border border-outline-variant/50 hover:border-white text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap"
                    href="#membership-enquiry"
                  >
                    Enquire Plan
                  </a>
                  <button
                    type="button"
                    onClick={() => handleJoinPlan('plan-monthly')}
                    className="inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap cursor-pointer"
                  >
                    Join Now
                  </button>
                </div>
              </div>
              {/* Plan 2: Female Yearly Membership (Highlighted) */}
              <div className="bg-surface-container rounded-xl p-space-lg border-2 border-[#DC2626] flex flex-col justify-between relative shadow-2xl transition-all duration-200 hover:border-[#EF4444]">
                <div className="absolute -top-3.5 left-6 bg-[#DC2626] text-white font-label-sm text-label-sm uppercase tracking-widest px-3 py-1 rounded-full shadow-md">
                  SPECIAL PROMOTIONAL OFFER
                </div>
                <div>
                  <div className="flex items-center justify-between mb-4 pt-1">
                    <span className="font-label-sm text-label-sm uppercase tracking-wider text-[#DC2626] font-semibold">
                      ANNUAL WOMEN&apos;S PASS
                    </span>
                    <span className="px-2.5 py-1 rounded bg-surface-container-lowest text-[10px] uppercase font-label-sm text-[#DC2626] border border-[#DC2626]/30">
                      12 MONTHS
                    </span>
                  </div>
                  <h3 className="font-headline-md text-headline-md uppercase text-white mb-2">
                    FEMALE YEARLY MEMBERSHIP
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant italic mb-6">
                    Limited-slot promotional rate for women
                  </p>
                  <div className="mb-6 pb-6 border-b border-outline-variant/30">
                    <span className="font-headline-xl text-headline-xl text-white font-bold">
                      ₹4,999
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant ml-1">
                      / year
                    </span>
                  </div>
                  <ul className="space-y-3 mb-8">
                    <li className="flex items-start gap-space-sm text-body-sm text-white">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check_circle
                      </span>
                      <span>365-day complete facility access</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-white">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check_circle
                      </span>
                      <span>Group studio batches (Zumba, Aerobics, Yoga)</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-white">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check_circle
                      </span>
                      <span>Steam bath &amp; recovery access</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-white">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check_circle
                      </span>
                      <span>General floor staff guidance</span>
                    </li>
                  </ul>
                  {isFemaleAnnualRestricted && (
                    <div className="mb-6 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs text-white">
                      <span className="font-bold uppercase tracking-wider text-[#DC2626] block text-[10px]">
                        Restricted Batch Timing
                      </span>
                      <span className="text-on-surface-variant">
                        Valid strictly during the afternoon batch ({policies.ladiesRestriction.windowLabel}).
                      </span>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <a
                    className="inline-flex items-center justify-center border border-outline-variant/60 hover:border-white text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap"
                    href="#membership-enquiry"
                  >
                    Enquire Plan
                  </a>
                  <button
                    type="button"
                    onClick={() => handleJoinPlan('plan-female-annual')}
                    className="inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 shadow-lg shadow-black/40 whitespace-nowrap cursor-pointer"
                  >
                    Join Now
                  </button>
                </div>
              </div>
              {/* Plan 3: Standard Yearly Membership */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between transition-all duration-200 hover:border-outline-variant/60 shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                      STANDARD ANNUAL
                    </span>
                    <span className="px-2.5 py-1 rounded bg-surface-container-lowest text-[10px] uppercase font-label-sm text-on-surface-variant border border-outline-variant/30">
                      12 MONTHS
                    </span>
                  </div>
                  <h3 className="font-headline-md text-headline-md uppercase text-white mb-2">
                    STANDARD YEARLY MEMBERSHIP
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant italic mb-6">
                    Listed annual individual membership
                  </p>
                  <div className="mb-6 pb-6 border-b border-outline-variant/30">
                    <span className="font-headline-xl text-headline-xl text-white font-bold">
                      ₹5,999
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant ml-1">
                      / year
                    </span>
                  </div>
                  <ul className="space-y-3 mb-8">
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>12-month complete access</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Strength &amp; cardio floor equipment</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Functional turf &amp; rig area access</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Studio batch inclusion &amp; steam bath</span>
                    </li>
                  </ul>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <a
                    className="inline-flex items-center justify-center border border-outline-variant/50 hover:border-white text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap"
                    href="#membership-enquiry"
                  >
                    Enquire Plan
                  </a>
                  <button
                    type="button"
                    onClick={() => handleJoinPlan('plan-annual')}
                    className="inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap cursor-pointer"
                  >
                    Join Now
                  </button>
                </div>
              </div>
              {/* Plan 4: Couple Membership */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between transition-all duration-200 hover:border-outline-variant/60 shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                      COUPLE TIER
                    </span>
                    <span className="px-2.5 py-1 rounded bg-[#DC2626]/10 text-[10px] uppercase font-label-sm text-[#DC2626] border border-[#DC2626]/30">
                      ₹5,500 / PERSON
                    </span>
                  </div>
                  <h3 className="font-headline-md text-headline-md uppercase text-white mb-2">
                    COUPLE MEMBERSHIP
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant italic mb-6">
                    12 Months · 2 Members
                  </p>
                  <div className="mb-6 pb-6 border-b border-outline-variant/30">
                    <span className="font-headline-xl text-headline-xl text-white font-bold">
                      ₹10,999
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant ml-1">
                      / year
                    </span>
                  </div>
                  <ul className="space-y-3 mb-8">
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Annual dual-access for 2 members</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Shared workout journey &amp; all floor zones</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Studio classes access included</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Steam bath recovery sessions</span>
                    </li>
                  </ul>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <a
                    className="inline-flex items-center justify-center border border-outline-variant/50 hover:border-white text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap"
                    href="#membership-enquiry"
                  >
                    Enquire Plan
                  </a>
                  <button
                    type="button"
                    onClick={() => handleJoinPlan('plan-couple')}
                    className="inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap cursor-pointer"
                  >
                    Join Now
                  </button>
                </div>
              </div>
              {/* Plan 5: Group of 4 Membership */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between transition-all duration-200 hover:border-outline-variant/60 shadow-xl md:col-span-2 lg:col-span-1">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                      GROUP / SQUAD TIER
                    </span>
                    <span className="px-2.5 py-1 rounded bg-[#DC2626]/10 text-[10px] uppercase font-label-sm text-[#DC2626] border border-[#DC2626]/30">
                      ₹5,000 / PERSON
                    </span>
                  </div>
                  <h3 className="font-headline-md text-headline-md uppercase text-white mb-2">
                    GROUP OF 4 MEMBERSHIP
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant italic mb-6">
                    12 Months · 4 Members
                  </p>
                  <div className="mb-6 pb-6 border-b border-outline-variant/30">
                    <span className="font-headline-xl text-headline-xl text-white font-bold">
                      ₹19,999
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant ml-1">
                      / year
                    </span>
                  </div>
                  <ul className="space-y-3 mb-8">
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Annual membership for four workout partners</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Group training motivation &amp; synergy</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Full strength, cardio &amp; functional rig access</span>
                    </li>
                    <li className="flex items-start gap-space-sm text-body-sm text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#DC2626] text-[18px] shrink-0 mt-0.5">
                        check
                      </span>
                      <span>Studio group classes &amp; steam facilities</span>
                    </li>
                  </ul>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <a
                    className="inline-flex items-center justify-center border border-outline-variant/50 hover:border-white text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap"
                    href="#membership-enquiry"
                  >
                    Enquire Plan
                  </a>
                  <button
                    type="button"
                    onClick={() => handleJoinPlan('plan-group')}
                    className="inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-label-md text-[11px] sm:text-label-md uppercase px-3 py-3 rounded-lg tracking-wider transition-all duration-150 whitespace-nowrap cursor-pointer"
                  >
                    Join Now
                  </button>
                </div>
              </div>
            </div>
            {/* Front Desk Note Banner */}
            <div className="mt-12 bg-surface-container-lowest/80 border border-outline-variant/30 p-space-md rounded-xl flex flex-col sm:flex-row items-center justify-between gap-space-md">
              <div className="flex items-center gap-space-md text-on-surface-variant">
                <span className="material-symbols-outlined text-[#DC2626] text-[22px] shrink-0">
                  assignment_late
                </span>
                <p className="font-body-sm text-body-sm">
                  Quarterly and half-yearly membership prices are available directly from the front
                  desk and are not currently listed as confirmed prices. Enquire with our management
                  team for customized durations.
                </p>
              </div>
              <a
                className="shrink-0 font-label-md text-label-md uppercase text-white hover:text-[#DC2626] transition-colors flex items-center gap-space-xs"
                href="#membership-enquiry"
              >
                <span>Enquire At Desk</span>
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </a>
            </div>
          </div>
        </section>

        {/* SECTION 8: MEMBERSHIP BENEFITS */}
        <section
          className="w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="benefits"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ MEMBER PRIVILEGES ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                WHAT&apos;S INCLUDED IN YOUR MEMBERSHIP
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                Reported membership benefits provided across general membership packages. Subject to
                official owner confirmation.
              </p>
            </div>
            {/* 4 Benefits Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Benefit 1 */}
              <div className="bg-surface-container/60 rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors">
                <div>
                  <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[22px]">exercise</span>
                  </div>
                  <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-3">
                    STANDARD GYM FLOOR ACCESS
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    Full use of pin-loaded, plate-loaded machines, Olympic barbells, dumbbells
                    1kg–45kg, and imported cardio units.
                  </p>
                </div>
                <div className="pt-4 mt-6 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                  <span>UNRESTRICTED ACCESS</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px]">done</span>
                </div>
              </div>
              {/* Benefit 2 */}
              <div className="bg-surface-container/60 rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors">
                <div>
                  <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[22px]">fitness_center</span>
                  </div>
                  <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-3">
                    GENERAL FLOOR STAFF GUIDANCE
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    Floor staff available to assist with proper form, equipment orientation,
                    machine setups, and safe lifting routines.
                  </p>
                </div>
                <div className="pt-4 mt-6 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                  <span>DAILY SUPERVISION</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px]">done</span>
                </div>
              </div>
              {/* Benefit 3 */}
              <div className="bg-surface-container/60 rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors">
                <div>
                  <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[22px]">
                      sports_gymnastics
                    </span>
                  </div>
                  <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-3">
                    GROUP STUDIO BATCHES
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    Access to scheduled studio sessions including Zumba, Aerobics, Power Yoga, and
                    standard Yoga on the dedicated studio floor.
                  </p>
                </div>
                <div className="pt-4 mt-6 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                  <span>COMMUNITY BATCHES</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px]">done</span>
                </div>
              </div>
              {/* Benefit 4 */}
              <div className="bg-surface-container/60 rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container transition-colors">
                <div>
                  <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 mb-6 text-[#DC2626]">
                    <span className="material-symbols-outlined text-[22px]">hot_tub</span>
                  </div>
                  <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide mb-3">
                    STEAM BATH &amp; RECOVERY
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    Access to on-site steam bath and sauna facilities for post-workout muscle relief,
                    tension release, and accelerated recovery.
                  </p>
                </div>
                <div className="pt-4 mt-6 border-t border-outline-variant/30 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
                  <span>POST-WORKOUT CARE</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px]">done</span>
                </div>
              </div>
            </div>
            {/* Personal Training Callout Box */}
            <div className="mt-12 bg-surface-container/40 border border-outline-variant/30 rounded-xl p-space-lg flex flex-col md:flex-row items-start md:items-center gap-space-md">
              <div className="w-10 h-10 rounded-lg bg-[#DC2626]/10 flex items-center justify-center shrink-0 text-[#DC2626]">
                <span className="material-symbols-outlined text-[22px]">info</span>
              </div>
              <div>
                <h4 className="font-label-md text-label-md uppercase text-white tracking-wider font-semibold mb-1">
                  Note on 1-on-1 Personal Training
                </h4>
                <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                  Dedicated one-to-one personal training is a separately paid service tailored to
                  specific bodybuilding, fat loss, and athletic goals. Specialized coaching may
                  occasionally be bundled into selected promotional packages. Contact our coaching staff or
                  front desk for personalized consultation.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 9: SPECIAL OFFERS */}
        <section
          className="w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="offers"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ PERIODIC PROMOTIONS ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                SEASONAL &amp; LIMITED-TIME OFFERS
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                Periodic promotional packages reported by members. Offer availability, active dates,
                and slot allocations are subject to owner confirmation.
              </p>
            </div>
            {/* 2 Featured Promotional Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Promo Card 1 */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between relative overflow-hidden group shadow-xl hover:border-outline-variant transition-all">
                <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-[#DC2626]/10 rounded-full blur-2xl pointer-events-none" />
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="px-2.5 py-1 rounded bg-[#DC2626]/10 text-[10px] uppercase font-label-sm text-[#DC2626] border border-[#DC2626]/30">
                      PROMOTIONAL ARCHIVE / VERIFY AT DESK
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      12 + 1 MONTH
                    </span>
                  </div>
                  <h3 className="font-headline-lg text-headline-sm md:text-headline-lg uppercase text-white mb-2">
                    13-MONTH EXTENDED PLAN
                  </h3>
                  <p className="font-body-md text-body-md text-on-surface-variant mb-6 leading-relaxed">
                    Receive an extra 1 month complimentary on an annual membership registration.
                    Maximizing your continuous training commitment with zero disruption.
                  </p>
                  <div className="mb-6 pb-6 border-b border-outline-variant/30 flex items-baseline gap-space-sm">
                    <span className="font-headline-xl text-headline-xl text-white font-bold">
                      ₹4,999
                    </span>
                    <span className="font-body-md text-body-md text-on-surface-variant">
                      for 13 Months
                    </span>
                  </div>
                  <ul className="space-y-2 mb-8 font-body-sm text-body-sm text-on-surface-variant">
                    <li className="flex items-center gap-space-sm">
                      <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                        alarm_add
                      </span>
                      <span>Extra 1 month complimentary athletic training</span>
                    </li>
                    <li className="flex items-center gap-space-sm">
                      <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                        done_all
                      </span>
                      <span>All gym facilities, turf, and studio batches included</span>
                    </li>
                  </ul>
                </div>
                <a
                  className="w-full inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-label-md uppercase py-3 rounded-lg tracking-wider transition-all duration-150"
                  href="#membership-enquiry"
                >
                  Enquire Now
                </a>
              </div>
              {/* Promo Card 2 */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between relative overflow-hidden group shadow-xl hover:border-outline-variant transition-all">
                <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-[#DC2626]/10 rounded-full blur-2xl pointer-events-none" />
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="px-2.5 py-1 rounded bg-[#DC2626]/10 text-[10px] uppercase font-label-sm text-[#DC2626] border border-[#DC2626]/30">
                      SEASONAL SPECIAL / VERIFY AT DESK
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      24 MONTHS
                    </span>
                  </div>
                  <h3 className="font-headline-lg text-headline-sm md:text-headline-lg uppercase text-white mb-2">
                    24-MONTH TWO-YEAR COMMITMENT
                  </h3>
                  <p className="font-body-md text-body-md text-on-surface-variant mb-6 leading-relaxed">
                    The ultimate long-term fitness investment for committed members. Lock in our
                    lowest per-month athletic rate for a full two consecutive years.
                  </p>
                  <div className="mb-6 pb-6 border-b border-outline-variant/30 flex items-baseline gap-space-sm">
                    <span className="font-headline-xl text-headline-xl text-white font-bold">
                      ₹7,999
                    </span>
                    <span className="font-body-md text-body-md text-on-surface-variant">
                      for 24 Months
                    </span>
                  </div>
                  <ul className="space-y-2 mb-8 font-body-sm text-body-sm text-on-surface-variant">
                    <li className="flex items-center gap-space-sm">
                      <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                        lock
                      </span>
                      <span>Guaranteed price freeze for 2 full calendar years</span>
                    </li>
                    <li className="flex items-center gap-space-sm">
                      <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                        done_all
                      </span>
                      <span>Unrestricted floor, studio floor &amp; recovery steam bath</span>
                    </li>
                  </ul>
                </div>
                <a
                  className="w-full inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-label-md uppercase py-3 rounded-lg tracking-wider transition-all duration-150"
                  href="#membership-enquiry"
                >
                  Enquire Now
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 10: MEMBER TESTIMONIALS */}
        <section
          className="w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="testimonials"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ COMMUNITY VOICES ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                MEMBER EXPERIENCES
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                Genuine feedback and training stories from GYM REVOLUTION members. Review cards are
                prepared with editable placeholders for verified member submissions.
              </p>
            </div>
            {/* Testimonial Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Testimonial 1 */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:border-outline-variant transition-colors shadow-xl">
                <div>
                  <div className="flex items-center gap-space-md mb-6">
                    <div className="w-14 h-14 rounded-full border-2 border-dashed border-outline-variant flex flex-col items-center justify-center shrink-0 bg-surface-container-lowest text-center p-1">
                      <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                        person
                      </span>
                      <span className="text-[6px] uppercase tracking-wider text-on-surface-variant leading-none mt-0.5">
                        PHOTO
                      </span>
                    </div>
                    <div>
                      <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                        [ MEMBER NAME / EDITABLE PLACEHOLDER ]
                      </h3>
                      <span className="font-label-sm text-label-sm text-[#DC2626] uppercase tracking-wider">
                        [ Member Since 2023 · Strength Training ]
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-[#DC2626] mb-4">
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                  </div>
                  <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed italic">
                    “[ Member training experience, transformation journey, and facility feedback to be
                    provided by owner. Exceptional environment for progressive strength development
                    and daily fitness routines. ]”
                  </p>
                </div>
                <div className="pt-4 mt-6 border-t border-outline-variant/30 flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
                  <span>VERIFIED MEMBER REVIEW</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                    verified
                  </span>
                </div>
              </div>
              {/* Testimonial 2 */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:border-outline-variant transition-colors shadow-xl">
                <div>
                  <div className="flex items-center gap-space-md mb-6">
                    <div className="w-14 h-14 rounded-full border-2 border-dashed border-outline-variant flex flex-col items-center justify-center shrink-0 bg-surface-container-lowest text-center p-1">
                      <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                        person
                      </span>
                      <span className="text-[6px] uppercase tracking-wider text-on-surface-variant leading-none mt-0.5">
                        PHOTO
                      </span>
                    </div>
                    <div>
                      <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                        [ MEMBER NAME / EDITABLE PLACEHOLDER ]
                      </h3>
                      <span className="font-label-sm text-label-sm text-[#DC2626] uppercase tracking-wider">
                        [ Member Since 2023 · Studio &amp; Cardio ]
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-[#DC2626] mb-4">
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                  </div>
                  <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed italic">
                    “[ Member training experience, transformation journey, and facility feedback to be
                    provided by owner. The energetic Zumba and Aerobics studio sessions have helped
                    maintain regular fitness habits. ]”
                  </p>
                </div>
                <div className="pt-4 mt-6 border-t border-outline-variant/30 flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
                  <span>VERIFIED MEMBER REVIEW</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                    verified
                  </span>
                </div>
              </div>
              {/* Testimonial 3 */}
              <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30 flex flex-col justify-between hover:border-outline-variant transition-colors shadow-xl">
                <div>
                  <div className="flex items-center gap-space-md mb-6">
                    <div className="w-14 h-14 rounded-full border-2 border-dashed border-outline-variant flex flex-col items-center justify-center shrink-0 bg-surface-container-lowest text-center p-1">
                      <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                        person
                      </span>
                      <span className="text-[6px] uppercase tracking-wider text-on-surface-variant leading-none mt-0.5">
                        PHOTO
                      </span>
                    </div>
                    <div>
                      <h3 className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                        [ MEMBER NAME / EDITABLE PLACEHOLDER ]
                      </h3>
                      <span className="font-label-sm text-label-sm text-[#DC2626] uppercase tracking-wider">
                        [ Member Since 2024 · Functional Fitness ]
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-[#DC2626] mb-4">
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                    <span className="material-symbols-outlined text-[18px]">star</span>
                  </div>
                  <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed italic">
                    “[ Member training experience, transformation journey, and facility feedback to be
                    provided by owner. Quality equipment, dedicated turf track, and supportive
                    staff who guide every movement. ]”
                  </p>
                </div>
                <div className="pt-4 mt-6 border-t border-outline-variant/30 flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
                  <span>VERIFIED MEMBER REVIEW</span>
                  <span className="material-symbols-outlined text-[#DC2626] text-[16px]">
                    verified
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 11: GYM GALLERY */}
        <section
          className="w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="gallery"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ ON-SITE ENVIRONMENT ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                GYM REVOLUTION GALLERY
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                Photographic preview of our training zones, equipment floors, and studio spaces.
                Designed with blank image frames ready for actual high-resolution gym photographs.
              </p>
            </div>
            {/* Editorial Blank Image Frames Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Frame 1 */}
              <div className="lg:col-span-2 aspect-[21/9] bg-surface-container rounded-xl border-2 border-dashed border-outline-variant/50 hover:border-[#DC2626]/70 transition-colors flex flex-col items-center justify-center p-space-lg text-center group">
                <div className="w-12 h-12 rounded-full bg-primary-container flex items-center justify-center text-on-surface-variant group-hover:text-[#DC2626] transition-colors mb-3">
                  <span className="material-symbols-outlined text-[28px]">add_photo_alternate</span>
                </div>
                <p className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                  [ GYM INTERIOR &amp; MAIN WORKOUT FLOOR / INSERT IMAGE ]
                </p>
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest mt-1">
                  Panoramic Floor View · High Resolution Ready
                </span>
              </div>
              {/* Frame 2 */}
              <div className="aspect-[16/10] bg-surface-container rounded-xl border-2 border-dashed border-outline-variant/50 hover:border-[#DC2626]/70 transition-colors flex flex-col items-center justify-center p-space-md text-center group">
                <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-on-surface-variant group-hover:text-[#DC2626] transition-colors mb-2">
                  <span className="material-symbols-outlined text-[24px]">add_photo_alternate</span>
                </div>
                <p className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                  [ STRENGTH &amp; ISOLATION MACHINES / INSERT IMAGE ]
                </p>
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest mt-1">
                  Machine Zone · Photo Slot
                </span>
              </div>
              {/* Frame 3 */}
              <div className="aspect-[16/10] bg-surface-container rounded-xl border-2 border-dashed border-outline-variant/50 hover:border-[#DC2626]/70 transition-colors flex flex-col items-center justify-center p-space-md text-center group">
                <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-on-surface-variant group-hover:text-[#DC2626] transition-colors mb-2">
                  <span className="material-symbols-outlined text-[24px]">add_photo_alternate</span>
                </div>
                <p className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                  [ FREE WEIGHTS &amp; DUMBBELL RACKS / INSERT IMAGE ]
                </p>
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest mt-1">
                  Dumbbells 1-45kg · Photo Slot
                </span>
              </div>
              {/* Frame 4 */}
              <div className="aspect-[16/10] bg-surface-container rounded-xl border-2 border-dashed border-outline-variant/50 hover:border-[#DC2626]/70 transition-colors flex flex-col items-center justify-center p-space-md text-center group">
                <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-on-surface-variant group-hover:text-[#DC2626] transition-colors mb-2">
                  <span className="material-symbols-outlined text-[24px]">add_photo_alternate</span>
                </div>
                <p className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                  [ IMPORTED CARDIO EQUIPMENT / INSERT IMAGE ]
                </p>
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest mt-1">
                  Treadmills &amp; Cross Trainers · Photo Slot
                </span>
              </div>
              {/* Frame 5 */}
              <div className="aspect-[16/10] bg-surface-container rounded-xl border-2 border-dashed border-outline-variant/50 hover:border-[#DC2626]/70 transition-colors flex flex-col items-center justify-center p-space-md text-center group">
                <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-on-surface-variant group-hover:text-[#DC2626] transition-colors mb-2">
                  <span className="material-symbols-outlined text-[24px]">add_photo_alternate</span>
                </div>
                <p className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                  [ FUNCTIONAL TRAINING &amp; TURF STRIP / INSERT IMAGE ]
                </p>
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest mt-1">
                  Green Turf &amp; Rig Area · Photo Slot
                </span>
              </div>
              {/* Frame 6 */}
              <div className="aspect-[16/10] bg-surface-container rounded-xl border-2 border-dashed border-outline-variant/50 hover:border-[#DC2626]/70 transition-colors flex flex-col items-center justify-center p-space-md text-center group">
                <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-on-surface-variant group-hover:text-[#DC2626] transition-colors mb-2">
                  <span className="material-symbols-outlined text-[24px]">add_photo_alternate</span>
                </div>
                <p className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                  [ GROUP FITNESS STUDIO FLOOR / INSERT IMAGE ]
                </p>
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest mt-1">
                  Zumba &amp; Yoga Space · Photo Slot
                </span>
              </div>
              {/* Frame 7 */}
              <div className="lg:col-span-2 aspect-[21/9] bg-surface-container rounded-xl border-2 border-dashed border-outline-variant/50 hover:border-[#DC2626]/70 transition-colors flex flex-col items-center justify-center p-space-lg text-center group">
                <div className="w-12 h-12 rounded-full bg-primary-container flex items-center justify-center text-on-surface-variant group-hover:text-[#DC2626] transition-colors mb-3">
                  <span className="material-symbols-outlined text-[28px]">add_photo_alternate</span>
                </div>
                <p className="font-headline-sm text-headline-sm uppercase text-white tracking-wide">
                  [ STEAM BATH &amp; RECOVERY FACILITIES / INSERT IMAGE ]
                </p>
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest mt-1">
                  On-Site Wellness &amp; Steam Room · Photo Slot
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 12: MEMBERSHIP ENQUIRY CONTACT */}
        <section
          className="w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="membership-enquiry"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            <div className="bg-gradient-to-r from-primary-container via-surface-container to-primary-container border-2 border-[#DC2626]/40 rounded-xl p-space-lg md:p-space-xl flex flex-col lg:flex-row items-center justify-between gap-12 shadow-2xl relative overflow-hidden">
              <div className="max-w-2xl relative z-10">
                <div className="flex items-center gap-space-sm mb-4">
                  <span className="w-2.5 h-2.5 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    [ FRONT DESK &amp; REGISTRATION ]
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight mb-4">
                  READY TO START YOUR FITNESS JOURNEY?
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mb-4 leading-relaxed">
                  Get in touch directly with our front desk for confirmed rates, batch timings,
                  quarterly &amp; half-yearly options, or an on-site gym walkthrough.
                </p>
                <p className="font-body-sm text-body-sm text-[#C4C7C7] italic leading-relaxed">
                  Quarterly and half-yearly membership plans are available on request at the front
                  desk. Reach out via Call or WhatsApp to get the latest pricing and ongoing seasonal
                  offers.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row lg:flex-col gap-4 w-full lg:w-auto shrink-0 relative z-10">
                <a
                  className="inline-flex items-center justify-center gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-label-md uppercase px-8 py-4 rounded-lg tracking-wider transition-all duration-150 active:bg-[#B91C1C] shadow-lg shadow-black/40"
                  href={buildPhoneHref(businessProfile.contactNumber)}
                >
                  <span className="material-symbols-outlined text-[20px]">call</span>
                  <span>Call {businessProfile.contactNumber}</span>
                </a>
                <a
                  className="inline-flex items-center justify-center gap-space-sm bg-surface-container hover:bg-white text-white hover:text-primary-container font-label-md text-label-md uppercase px-8 py-4 rounded-lg tracking-wider transition-all duration-150 border border-outline-variant/40"
                  href={buildWhatsappHref(businessProfile.whatsappNumber || businessProfile.contactNumber)}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <span className="material-symbols-outlined text-[20px] text-[#DC2626]">chat</span>
                  <span>Chat on WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 13: FREQUENTLY ASKED QUESTIONS */}
        <section
          className="w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="faq"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ FREQUENTLY ASKED QUESTIONS ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                CLEAR ANSWERS FOR YOUR FITNESS JOURNEY
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                Find key information regarding our gym equipment, personal coaching options,
                membership terms, and facility schedules.
              </p>
            </div>
            {/* FAQ Accordion List (8 Items) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* FAQ 1 */}
              <details className="group bg-surface-container/70 border border-outline-variant/30 rounded-xl p-6 transition-all duration-200 hover:border-outline-variant/60">
                <summary className="cursor-pointer font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-4 list-none">
                  <span>What facilities and equipment are available at GYM REVOLUTION?</span>
                  <span className="material-symbols-outlined text-[#DC2626] transition-transform duration-200 group-open:rotate-180 shrink-0">
                    expand_more
                  </span>
                </summary>
                <p className="font-body-md text-body-md text-on-surface-variant mt-4 pt-4 border-t border-outline-variant/30 leading-relaxed">
                  We offer pin-loaded and plate-loaded strength and isolation machines, Olympic
                  barbells and dumbbells up to 45kg, commercial treadmills, cross-trainers, stationary
                  bikes, a functional CrossFit area with turf strip, battle ropes, and tires, a
                  dedicated group fitness studio, and an on-site steam bath.
                </p>
              </details>
              {/* FAQ 2 */}
              <details className="group bg-surface-container/70 border border-outline-variant/30 rounded-xl p-6 transition-all duration-200 hover:border-outline-variant/60">
                <summary className="cursor-pointer font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-4 list-none">
                  <span>Do you provide personal training?</span>
                  <span className="material-symbols-outlined text-[#DC2626] transition-transform duration-200 group-open:rotate-180 shrink-0">
                    expand_more
                  </span>
                </summary>
                <p className="font-body-md text-body-md text-on-surface-variant mt-4 pt-4 border-t border-outline-variant/30 leading-relaxed">
                  Yes, dedicated 1-on-1 personal coaching is available with tailored workout
                  programming, form correction, and goal tracking. Personal training is a separately
                  scheduled service—contact our front desk for personal coaching packages.
                </p>
              </details>
              {/* FAQ 3 */}
              <details className="group bg-surface-container/70 border border-outline-variant/30 rounded-xl p-6 transition-all duration-200 hover:border-outline-variant/60">
                <summary className="cursor-pointer font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-4 list-none">
                  <span>Are group classes like Zumba, aerobics and yoga available?</span>
                  <span className="material-symbols-outlined text-[#DC2626] transition-transform duration-200 group-open:rotate-180 shrink-0">
                    expand_more
                  </span>
                </summary>
                <p className="font-body-md text-body-md text-on-surface-variant mt-4 pt-4 border-t border-outline-variant/30 leading-relaxed">
                  Yes, we run regular group batch sessions on our dedicated studio floor covering
                  Zumba, aerobics, standard yoga, and power yoga. Batches are open to all active
                  members.
                </p>
              </details>
              {/* FAQ 4 */}
              <details className="group bg-surface-container/70 border border-outline-variant/30 rounded-xl p-6 transition-all duration-200 hover:border-outline-variant/60">
                <summary className="cursor-pointer font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-4 list-none">
                  <span>Is staff guidance included with membership?</span>
                  <span className="material-symbols-outlined text-[#DC2626] transition-transform duration-200 group-open:rotate-180 shrink-0">
                    expand_more
                  </span>
                </summary>
                <p className="font-body-md text-body-md text-on-surface-variant mt-4 pt-4 border-t border-outline-variant/30 leading-relaxed">
                  General gym floor staff are on duty during standard operational hours to assist
                  with machine setup, proper lifting form, and exercise safety at no extra cost.
                  Dedicated 1-on-1 personal coaching is available separately.
                </p>
              </details>
              {/* FAQ 5 */}
              <details className="group bg-surface-container/70 border border-outline-variant/30 rounded-xl p-6 transition-all duration-200 hover:border-outline-variant/60">
                <summary className="cursor-pointer font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-4 list-none">
                  <span>Do you provide diet and nutrition guidance?</span>
                  <span className="material-symbols-outlined text-[#DC2626] transition-transform duration-200 group-open:rotate-180 shrink-0">
                    expand_more
                  </span>
                </summary>
                <p className="font-body-md text-body-md text-on-surface-variant mt-4 pt-4 border-t border-outline-variant/30 leading-relaxed">
                  Basic dietary recommendations and nutrition guidance are available to complement
                  your training routine. Please consult our coaching staff or front desk for custom meal
                  plans.
                </p>
              </details>
              {/* FAQ 6 */}
              <details className="group bg-surface-container/70 border border-outline-variant/30 rounded-xl p-6 transition-all duration-200 hover:border-outline-variant/60">
                <summary className="cursor-pointer font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-4 list-none">
                  <span>What membership plans are available?</span>
                  <span className="material-symbols-outlined text-[#DC2626] transition-transform duration-200 group-open:rotate-180 shrink-0">
                    expand_more
                  </span>
                </summary>
                <p className="font-body-md text-body-md text-on-surface-variant mt-4 pt-4 border-t border-outline-variant/30 leading-relaxed">
                  We provide monthly, annual female promotional, standard 12-month, couple (2 people),
                  and group of 4 packages, along with seasonal promotions. Quarterly and half-yearly
                  options can be inquired directly at the front desk.
                </p>
              </details>
              {/* FAQ 7 */}
              <details className="group bg-surface-container/70 border border-outline-variant/30 rounded-xl p-6 transition-all duration-200 hover:border-outline-variant/60">
                <summary className="cursor-pointer font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-4 list-none">
                  <span>Is steam bath access included?</span>
                  <span className="material-symbols-outlined text-[#DC2626] transition-transform duration-200 group-open:rotate-180 shrink-0">
                    expand_more
                  </span>
                </summary>
                <p className="font-body-md text-body-md text-on-surface-variant mt-4 pt-4 border-t border-outline-variant/30 leading-relaxed">
                  Yes, access to our on-site steam bath and recovery facilities is included in general
                  membership for post-workout rejuvenation. Contact our team for specific batch
                  timings.
                </p>
              </details>
              {/* FAQ 8 */}
              <details className="group bg-surface-container/70 border border-outline-variant/30 rounded-xl p-6 transition-all duration-200 hover:border-outline-variant/60">
                <summary className="cursor-pointer font-headline-sm text-headline-sm uppercase text-white flex items-center justify-between gap-4 list-none">
                  <span>How can I enquire about membership?</span>
                  <span className="material-symbols-outlined text-[#DC2626] transition-transform duration-200 group-open:rotate-180 shrink-0">
                    expand_more
                  </span>
                </summary>
                <p className="font-body-md text-body-md text-on-surface-variant mt-4 pt-4 border-t border-outline-variant/30 leading-relaxed">
                  You can reach us directly via phone or WhatsApp at {businessProfile.contactNumber},
                  submit our online enquiry form below, or visit our front desk at{' '}
                  {businessProfile.address}.
                </p>
              </details>
            </div>
          </div>
        </section>

        {/* SECTION 14: CONTACT & MEMBERSHIP ENQUIRY FORM */}
        <section
          className="w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="contact"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16">
              <div className="flex items-center gap-space-sm mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  [ GET IN TOUCH ]
                </span>
              </div>
              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                CONNECT WITH {businessProfile.gymName}
              </h2>
              <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                Contact our front desk directly or submit your membership enquiry below for quick
                registration assistance.
              </p>
            </div>
            {/* Two Column Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
              {/* Left Column: Details & Landmarks */}
              <div className="lg:col-span-5 flex flex-col justify-between space-y-8">
                <div className="space-y-6">
                  <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/30">
                    <span className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                      FACILITY HEADQUARTERS
                    </span>
                    <h3 className="font-headline-md text-headline-md uppercase text-white mt-1 mb-4">
                      {businessProfile.gymName}
                    </h3>
                    <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed mb-4">
                      {businessProfile.address}
                    </p>
                    {businessProfile.addressLandmark && (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#DC2626]/10 text-white border border-[#DC2626]/30 font-label-sm text-label-sm uppercase">
                        <span className="material-symbols-outlined text-[16px] text-[#DC2626]">
                          near_me
                        </span>
                        <span>{businessProfile.addressLandmark}</span>
                      </div>
                    )}
                  </div>
                  {/* Direct Communication Channels */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                    <a
                      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/30 flex items-center gap-space-md hover:border-[#DC2626] transition-colors group"
                      href={buildPhoneHref(businessProfile.contactNumber)}
                    >
                      <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 text-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white transition-colors">
                        <span className="material-symbols-outlined text-[20px]">call</span>
                      </div>
                      <div>
                        <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                          Front Desk Phone
                        </p>
                        <p className="font-headline-sm text-headline-sm uppercase text-white mt-0.5">
                          {businessProfile.contactNumber}
                        </p>
                      </div>
                    </a>
                    <a
                      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/30 flex items-center gap-space-md hover:border-[#DC2626] transition-colors group"
                      href={buildWhatsappHref(businessProfile.whatsappNumber || businessProfile.contactNumber)}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 text-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white transition-colors">
                        <span className="material-symbols-outlined text-[20px]">chat</span>
                      </div>
                      <div>
                        <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                          WhatsApp Enquiries
                        </p>
                        <p className="font-headline-sm text-headline-sm uppercase text-white mt-0.5">
                          Chat with Front Desk
                        </p>
                      </div>
                    </a>
                    {businessProfile.instagramUrl && (
                      <a
                        className="bg-surface-container rounded-xl p-space-md border border-outline-variant/30 flex items-center gap-space-md hover:border-[#DC2626] transition-colors group"
                        href={businessProfile.instagramUrl}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 text-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white transition-colors">
                          <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                        </div>
                        <div>
                          <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                            Official Instagram
                          </p>
                          <p className="font-headline-sm text-headline-sm uppercase text-white mt-0.5">
                            {businessProfile.instagramHandle || '@gymrevolution23'}
                          </p>
                        </div>
                      </a>
                    )}
                    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/30 flex items-center gap-space-md">
                      <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center shrink-0 text-[#DC2626]">
                        <span className="material-symbols-outlined text-[20px]">mail</span>
                      </div>
                      <div>
                        <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                          Email Address
                        </p>
                        <p className="font-headline-sm text-headline-sm uppercase text-white mt-0.5 break-all">
                          {businessProfile.email}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              {/* Right Column: Frontend Enquiry Form */}
              <div className="lg:col-span-7">
                <div className="bg-surface-container rounded-xl p-space-lg md:p-space-xl border border-outline-variant/30 shadow-2xl relative">
                  <h3 className="font-headline-md text-headline-md uppercase text-white tracking-wide mb-2">
                    SUBMIT A MEMBERSHIP ENQUIRY
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mb-8">
                    Fill out your training preferences and our front desk will get in touch with
                    registration details.
                  </p>
                  <form className="space-y-6" onSubmit={handleEnquirySubmit}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div>
                        <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white mb-2">
                          Full Name
                        </label>
                        <input
                          className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors"
                          placeholder="e.g. Rahul Sharma"
                          required
                          type="text"
                          onChange={() => enquirySubmitted && setEnquirySubmitted(false)}
                        />
                      </div>
                      <div>
                        <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white mb-2">
                          Phone Number
                        </label>
                        <input
                          className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors"
                          placeholder="+91 98765 43210"
                          required
                          type="tel"
                          onChange={() => enquirySubmitted && setEnquirySubmitted(false)}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white mb-2">
                        Interested Membership Plan
                      </label>
                      <select
                        className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors"
                        defaultValue="monthly"
                      >
                        <option value="monthly">Monthly Membership (₹2,000 – ₹4,000 / mo)</option>
                        <option value="female_yearly">
                          Female Yearly Special Offer (₹4,999 / yr)
                        </option>
                        <option value="standard_yearly">
                          Standard Yearly Membership (₹5,999 / yr)
                        </option>
                        <option value="couple">Couple Membership (₹10,999 / yr)</option>
                        <option value="group_of_4">Group of 4 Membership (₹19,999 / yr)</option>
                        <option value="quarterly_half">
                          Quarterly / Half-Yearly (Front Desk Rate)
                        </option>
                        <option value="personal_training">Personal 1-on-1 Coaching</option>
                        <option value="general_enquiry">Other / General Question</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-label-sm text-label-sm uppercase tracking-wider text-white mb-2">
                        Message or Fitness Goals (Optional)
                      </label>
                      <textarea
                        className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-4 py-3 text-white font-body-md focus:outline-none hover:border-outline-variant focus:border-[#DC2626] transition-colors h-32"
                        placeholder="Tell us about your fitness targets, preferred batch timings, or any questions..."
                      />
                    </div>
                    <button
                      className="w-full inline-flex items-center justify-center gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-label-md uppercase py-4 rounded-lg tracking-widest transition-all duration-150 active:bg-[#B91C1C] shadow-lg shadow-black/40"
                      type="submit"
                    >
                      <span>SUBMIT ENQUIRY</span>
                      <span className="material-symbols-outlined text-[18px]">send</span>
                    </button>
                    {enquirySubmitted ? (
                      <p
                        role="status"
                        className="font-body-sm text-body-sm text-white text-center pt-2"
                      >
                        Thank you! Your enquiry has been received. Our team will contact you shortly.
                      </p>
                    ) : (
                      <p className="font-body-sm text-body-sm text-on-surface-variant text-center pt-2 italic">
                        Front-desk enquiry form ready for submission. We typically respond within 24
                        hours.
                      </p>
                    )}
                  </form>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 15: LOCATION & GOOGLE MAPS */}
        <section
          className="w-full bg-primary-container py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="location"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16 flex flex-col md:flex-row md:items-end justify-between gap-space-md">
              <div>
                <div className="flex items-center gap-space-sm mb-3">
                  <span className="w-2 h-2 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    [ VISIT OUR FACILITY ]
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                  CONVENIENT ACCESS ON SP RING ROAD
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                  Located conveniently on Sardar Patel Ring Road in Nana Chiloda with seamless
                  connectivity and dedicated parking.
                </p>
              </div>
              <a
                className="inline-flex items-center justify-center gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-label-md uppercase px-6 py-3 rounded-lg tracking-wider transition-all duration-150 shrink-0 shadow-lg shadow-black/40"
                href={
                  businessProfile.googleMapsUrl ||
                  'https://www.google.com/maps/dir/?api=1&destination=SF-3,+Vedant+Aeon,+Sardar+Patel+Ring+Rd,+Nana+Chiloda,+Ahmedabad,+Gujarat+382330'
                }
                rel="noopener noreferrer"
                target="_blank"
              >
                <span className="material-symbols-outlined text-[18px]">directions</span>
                <span>GET DIRECTIONS</span>
              </a>
            </div>
            {/* Address Highlight Card & Map Embed */}
            <div className="space-y-6">
              <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-space-md">
                  <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center text-[#DC2626] shrink-0">
                    <span className="material-symbols-outlined text-[22px]">location_on</span>
                  </div>
                  <div>
                    <p className="font-headline-sm text-headline-sm uppercase text-white">
                      {businessProfile.gymName}
                    </p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {businessProfile.address}
                    </p>
                  </div>
                </div>
                {businessProfile.addressLandmark && (
                  <div className="shrink-0 font-label-sm text-label-sm uppercase tracking-wider text-[#DC2626] bg-[#DC2626]/10 px-3 py-1.5 rounded-lg border border-[#DC2626]/30">
                    {businessProfile.addressLandmark}
                  </div>
                )}
              </div>
              {/* Interactive Google Maps Frame */}
              <div className="w-full rounded-2xl overflow-hidden border border-outline-variant/30 shadow-2xl relative aspect-[16/9] md:aspect-[21/9] min-h-[380px] bg-surface-container">
                <iframe
                  allowFullScreen
                  className="w-full h-full border-0 filter contrast-[1.1] grayscale hover:grayscale-0 transition-all duration-300"
                  height="380"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  src="https://maps.google.com/maps?q=SF-3,+Vedant+Aeon,+Sardar+Patel+Ring+Rd,+Nana+Chiloda,+Ahmedabad,+Gujarat+382330&t=&z=15&ie=UTF8&iwloc=&output=embed"
                  title="GYM REVOLUTION Location Map"
                  width="100%"
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 16: OPENING HOURS */}
        <section
          className="w-full bg-surface-container-lowest py-24 relative border-t border-outline-variant/30 scroll-mt-20"
          id="hours"
        >
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            {/* Header */}
            <div className="mb-16 flex flex-col md:flex-row md:items-end justify-between gap-space-md">
              <div>
                <div className="flex items-center gap-space-sm mb-3">
                  <span className="w-2 h-2 bg-[#DC2626]" />
                  <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                    [ OPERATING HOURS ]
                  </span>
                </div>
                <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
                  TRAIN ON YOUR SCHEDULE
                </h2>
                <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-2xl">
                  Flexible daily gym hours from early morning to late night, open seven days a week to
                  support consistent training routines.
                </p>
              </div>
              <div className="inline-flex items-center gap-space-xs px-3 py-1.5 rounded-full bg-[#DC2626]/10 border border-[#DC2626]/30 text-white font-label-sm text-label-sm uppercase tracking-wider shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
                <span>OPEN 7 DAYS A WEEK</span>
              </div>
            </div>
            {/* 7-Day Timetable Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-4">
              {OPERATING_DAY_ROWS.map((row) => {
                const isSunday = row.key === 'sunday';
                const isOpen =
                  !policies.weeklyOperatingDays ||
                  policies.weeklyOperatingDays.includes(
                    row.day as (typeof policies.weeklyOperatingDays)[number]
                  );
                const hoursText = isOpen ? policies.operatingHours[row.key] : 'Closed';
                const [openPart, closePart] = hoursText.includes('–')
                  ? hoursText.split('–').map((s) => s.trim())
                  : [hoursText, ''];
                return (
                  <div
                    key={row.key}
                    className={`bg-surface-container rounded-xl p-space-md flex flex-col justify-between transition-colors ${
                      !isOpen
                        ? 'border border-[#7F1D1D]/60 opacity-85'
                        : isSunday
                        ? 'border-2 border-[#DC2626] relative shadow-lg'
                        : 'border border-outline-variant/30 hover:border-outline-variant'
                    }`}
                  >
                    {isSunday && isOpen && (
                      <div className="absolute -top-3 right-3 bg-[#DC2626] text-white font-label-sm text-[10px] uppercase tracking-wider px-2 py-0.5 rounded">
                        WEEKEND
                      </div>
                    )}
                    <div>
                      <span className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                        {row.shortLabel}
                      </span>
                      <h3 className="font-headline-sm text-headline-sm uppercase text-white mt-1">
                        {row.day.toUpperCase()}
                      </h3>
                    </div>
                    <div className="pt-4 mt-4 border-t border-outline-variant/30">
                      <p className="font-label-md text-label-md text-white font-semibold">{openPart}</p>
                      {closePart && (
                        <p
                          className={`font-body-sm text-body-sm ${
                            isSunday ? 'text-[#DC2626]' : 'text-on-surface-variant'
                          }`}
                        >
                          to {closePart}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {((policies.specialHours && policies.specialHours.length > 0) ||
              (policies.holidayClosures && policies.holidayClosures.length > 0)) && (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                {policies.specialHours?.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-outline-variant/30 bg-surface-container px-5 py-4"
                  >
                    <p className="font-label-sm text-label-sm uppercase tracking-wider text-[#FACC15]">
                      Special Hours · {entry.dateOrRange}
                    </p>
                    <p className="mt-1 font-headline-sm text-headline-sm uppercase text-white">
                      {entry.label}: {entry.hours}
                    </p>
                    {entry.note && (
                      <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
                        {entry.note}
                      </p>
                    )}
                  </div>
                ))}
                {policies.holidayClosures?.map((holiday) => (
                  <div
                    key={holiday.id}
                    className="rounded-xl border border-[#DC2626]/40 bg-[#180A0C] px-5 py-4"
                  >
                    <p className="font-label-sm text-label-sm uppercase tracking-wider text-[#DC2626]">
                      Holiday Closure · {holiday.dateIso}
                    </p>
                    <p className="mt-1 font-headline-sm text-headline-sm uppercase text-white">
                      {holiday.title}
                    </p>
                    {holiday.note && (
                      <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
                        {holiday.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 17: FINAL CALL TO ACTION BANNER */}
        <section className="w-full bg-primary-container py-12 sm:py-24 relative overflow-hidden border-t border-outline-variant/30">
          <img
            alt="Gym Revolution facility background"
            className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.22] contrast-[1.2]"
            src="/src/assets/images/hero_gym_floor_1795614767619.jpg"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-primary-container/80 to-black/70 pointer-events-none" />
          <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-gutter-mobile lg:px-margin text-center">
            <div className="inline-flex items-center gap-space-sm mb-3 sm:mb-4">
              <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 bg-[#DC2626]" />
              <span className="font-label-sm text-[10px] sm:text-label-sm uppercase tracking-[0.25em] text-[#DC2626] font-bold">
                START TRAINING TODAY
              </span>
            </div>
            <h2 className="font-display-hero text-2xl sm:text-4xl md:text-display-hero uppercase tracking-tight text-white mb-3 sm:mb-6 max-w-4xl mx-auto">
              YOUR FITNESS REVOLUTION STARTS NOW!
            </h2>
            <p className="font-body-md text-xs sm:text-body-lg md:text-body-xl text-on-surface-variant max-w-2xl mx-auto mb-6 sm:mb-12 leading-relaxed">
              STRONGER. FITTER. BETTER. ONE REP AT A TIME!
            </p>
            <div className="flex flex-row items-center justify-center gap-3 sm:gap-4">
              <a
                className="inline-flex items-center justify-center gap-1.5 sm:gap-space-sm bg-[#DC2626] hover:bg-[#EF4444] text-white font-label-md text-xs sm:text-label-md uppercase px-4 sm:px-8 py-2.5 sm:py-4 rounded-lg tracking-wider sm:tracking-widest transition-all duration-150 active:bg-[#B91C1C] shadow-xl shadow-black/50 group"
                href="#contact"
              >
                <span>ENQUIRE NOW</span>
                <span className="material-symbols-outlined text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                  arrow_forward
                </span>
              </a>
              <a
                className="inline-flex items-center justify-center bg-surface-container/80 hover:bg-white text-white hover:text-primary-container font-label-md text-xs sm:text-label-md uppercase px-4 sm:px-8 py-2.5 sm:py-4 rounded-lg tracking-wider sm:tracking-widest transition-all duration-150 border border-outline-variant/40 backdrop-blur-sm"
                href="#membership"
              >
                <span>MEMBERSHIPS</span>
              </a>
            </div>
          </div>
        </section>

        {/* SECTION 18: COMPREHENSIVE FINAL FOOTER */}
        <footer className="w-full bg-surface-container-lowest border-t border-outline-variant/30 pt-20 pb-12 relative">
          <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 pb-16 border-b border-outline-variant/30">
              {/* Brand Column */}
              <div className="lg:col-span-4 space-y-4">
                <div className="flex items-center gap-space-md">
                  <img
                    alt={`${businessProfile.gymName} Logo`}
                    className="h-8 w-auto object-contain"
                    src={businessProfile.logoUrl}
                  />
                  <span className="font-headline-sm text-headline-sm uppercase tracking-wider text-white">
                    {businessProfile.gymName}
                  </span>
                </div>
                <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed max-w-sm">
                  {businessProfile.description}
                </p>
                <div className="pt-2 flex items-center gap-4">
                  <a
                    aria-label={`Call ${businessProfile.gymName}`}
                    className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-[#DC2626] transition-colors border border-outline-variant/30"
                    href={buildPhoneHref(businessProfile.contactNumber)}
                  >
                    <span className="material-symbols-outlined text-[20px]">call</span>
                  </a>
                  <a
                    aria-label="Chat on WhatsApp"
                    className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-[#DC2626] transition-colors border border-outline-variant/30"
                    href={buildWhatsappHref(businessProfile.whatsappNumber || businessProfile.contactNumber)}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <span className="material-symbols-outlined text-[20px]">chat</span>
                  </a>
                  {businessProfile.instagramUrl && (
                    <a
                      aria-label="Follow on Instagram"
                      className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-[#DC2626] transition-colors border border-outline-variant/30"
                      href={businessProfile.instagramUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                    </a>
                  )}
                </div>
              </div>
              {/* Quick Links 1 */}
              <div className="lg:col-span-2 space-y-4">
                <h4 className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                  NAVIGATION
                </h4>
                <ul className="space-y-2.5 font-label-md text-label-md uppercase tracking-wider">
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#hero"
                    >
                      Home
                    </a>
                  </li>
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#about"
                    >
                      About Us
                    </a>
                  </li>
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#facilities"
                    >
                      Facilities
                    </a>
                  </li>
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#training"
                    >
                      Training
                    </a>
                  </li>
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#trainers"
                    >
                      Staff
                    </a>
                  </li>
                </ul>
              </div>
              {/* Quick Links 2 */}
              <div className="lg:col-span-2 space-y-4">
                <h4 className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                  EXPLORE
                </h4>
                <ul className="space-y-2.5 font-label-md text-label-md uppercase tracking-wider">
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#classes"
                    >
                      Group Classes
                    </a>
                  </li>
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#membership"
                    >
                      Memberships
                    </a>
                  </li>
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#gallery"
                    >
                      Gallery
                    </a>
                  </li>
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#faq"
                    >
                      FAQ
                    </a>
                  </li>
                  <li>
                    <a
                      className="text-on-surface-variant hover:text-white transition-colors"
                      href="#contact"
                    >
                      Contact
                    </a>
                  </li>
                </ul>
              </div>
              {/* Contact Info */}
              <div className="lg:col-span-4 space-y-4">
                <h4 className="font-label-sm text-label-sm uppercase tracking-widest text-[#DC2626]">
                  LOCATION &amp; CONTACT
                </h4>
                <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                  {businessProfile.address}
                </p>
                <div className="space-y-1 pt-1 font-body-sm text-body-sm">
                  <p className="text-white">
                    <span className="text-on-surface-variant">Phone:</span>{' '}
                    {businessProfile.contactNumber}
                  </p>
                  {businessProfile.instagramHandle && (
                    <p className="text-white">
                      <span className="text-on-surface-variant">Instagram:</span>{' '}
                      {businessProfile.instagramHandle}
                    </p>
                  )}
                  <p className="text-white">
                    <span className="text-on-surface-variant">Hours:</span> Mon–Sat{' '}
                    {policies.operatingHours.monday} | Sun {policies.operatingHours.sunday}
                  </p>
                </div>
              </div>
            </div>
            {/* Bottom Copyright & Legal Links */}
            <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 font-body-sm text-body-sm text-on-surface-variant">
              <p>© {new Date().getFullYear()} {businessProfile.gymName}. All rights reserved.</p>
              <div className="flex items-center gap-6 font-label-sm text-label-sm uppercase tracking-wider">
                <a
                  className="hover:text-white transition-colors"
                  href="#hero"
                  onClick={(e) => {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Privacy Policy
                </a>
                <span className="text-outline-variant">•</span>
                <a
                  className="hover:text-white transition-colors"
                  href="#hero"
                  onClick={(e) => {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Terms and Conditions
                </a>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
