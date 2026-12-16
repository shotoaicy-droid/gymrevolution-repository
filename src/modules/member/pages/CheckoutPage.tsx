import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  Landmark,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
  Users,
  X,
} from 'lucide-react';
import { doc, getDoc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { DEFAULT_CHECKOUT_POLICIES, DEFAULT_GYM_LEGAL_CONTENT } from '../../../data/legalDocuments';
import { isPlanRestrictedByLadiesBatch } from '../../../data/gymPolicies';
import { useManagedMembershipPlans } from '../../../lib/managedPlansUtils';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useRouter } from '../../../context/RouterContext';
import { OperationType, db, handleFirestoreError } from '../../../lib/firebase';
import {
  CheckoutPaymentMethod,
  activateMembershipAfterVerification,
  fetchOrderStatusFromServer,
  findExistingPendingOrder,
  getGatewayCapabilities,
  markOrderFailedInFirestore,
  submitMembershipOrder,
  verifyPaymentOnBackend,
} from '../../../lib/paymentService';
import { MembershipOrder } from '../../../types/platform';

type CheckoutPolicyModal = 'refund' | 'privacy' | null;

export const CheckoutPage: React.FC = () => {
  const { navigate, selectedPlan, clearSelectedPlan } = useRouter();
  const { user, profile, role, membership, waiverAgreement, isVerifiedUser, loading, resendEmailVerification } =
    useAuth();
  const { policies, businessProfile } = useGymPolicies();
  const { effectivePlans } = useManagedMembershipPlans();

  const gateway = useMemo(() => getGatewayCapabilities(), []);

  // Default to the first configured active payment method
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>(
    gateway.onlineGatewayConfigured ? 'upi' : 'front_desk'
  );
  const [upiId, setUpiId] = useState('');
  const [selectedBank, setSelectedBank] = useState(gateway.supportedBanks[0] || '');
  const [autoPayConsent, setAutoPayConsent] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [rulesAcknowledged, setRulesAcknowledged] = useState(false);

  // Editable member contact state (no re-registration required)
  const [editingContact, setEditingContact] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  // Submission & backend-verified status state
  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [allowRetryAttempt, setAllowRetryAttempt] = useState(false);
  const [activeOrder, setActiveOrder] = useState<MembershipOrder | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [verificationResent, setVerificationResent] = useState(false);

  // Policy modal state backed by owner-editable gymSettings/legal + template fallbacks
  const [policyModal, setPolicyModal] = useState<CheckoutPolicyModal>(null);
  const [ownerRulesText, setOwnerRulesText] = useState(DEFAULT_GYM_LEGAL_CONTENT.gymRulesText);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/signin');
    }
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!profile) return;
    setContactName(profile.displayName || '');
    setContactPhone(profile.phone || '');
    setContactEmail(profile.email || '');
  }, [profile]);

  // Load owner-published gym rules from Firestore when available
  useEffect(() => {
    let mounted = true;
    getDoc(doc(db, 'gymSettings', 'legal'))
      .then((snap) => {
        if (!mounted || !snap.exists()) return;
        const d = snap.data();
        if (d.gymRulesText) setOwnerRulesText(String(d.gymRulesText));
      })
      .catch(() => {
        // Fallback to owner-editable template defaults
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Prevent duplicate pending checkout orders across refreshes
  useEffect(() => {
    if (!user || !selectedPlan || activeOrder || allowRetryAttempt) return;
    let active = true;
    findExistingPendingOrder(user.uid, selectedPlan.id)
      .then((existing) => {
        if (active && existing) {
          setActiveOrder(existing);
        }
      })
      .catch(() => {
        // Non-blocking lookup
      });
    return () => {
      active = false;
    };
  }, [user, selectedPlan, activeOrder, allowRetryAttempt]);

  // Live backend order listener while on Pending / Status view
  useEffect(() => {
    if (!user || !activeOrder?.orderId) return;
    const orderRef = doc(db, 'membershipOrders', activeOrder.orderId);
    const unsub = onSnapshot(
      orderRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const nextStatus = (data.status as MembershipOrder['status']) || 'pending_verification';
        setActiveOrder((prev) =>
          prev
            ? {
                ...prev,
                status: nextStatus,
              }
            : prev
        );
        if (nextStatus === 'verified') {
          clearSelectedPlan();
        }
      },
      () => {
        setStatusNote('Live status listener paused. Use Check Payment Status to refresh from server.');
      }
    );
    return () => unsub();
  }, [user, activeOrder?.orderId, clearSelectedPlan]);

  // Enrich selected plan metadata from live catalog without inventing prices
  const planMeta = useMemo(() => {
    if (!selectedPlan) return null;
    return effectivePlans.find((p) => p.id === selectedPlan.id) || null;
  }, [selectedPlan, effectivePlans]);

  const peopleCovered = selectedPlan?.peopleCovered ?? planMeta?.peopleCovered ?? 1;
  const isSelectedPlanRestricted = isPlanRestrictedByLadiesBatch(selectedPlan?.id, policies);
  const formattedTotal = useMemo(() => {
    if (!selectedPlan) return '';
    if (selectedPlan.priceDisplay.includes('–') || selectedPlan.priceDisplay.includes('-')) {
      return selectedPlan.priceDisplay;
    }
    return `₹${selectedPlan.amountInr.toLocaleString('en-IN')}`;
  }, [selectedPlan]);

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);

    const safeName = contactName.trim();
    const safePhone = contactPhone.trim();
    const safeEmail = contactEmail.trim();

    if (safeName.length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!safePhone && !safeEmail) {
      setErrorMsg('Please provide at least a valid mobile number or email address.');
      return;
    }
    if (safeEmail && !safeEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!isVerifiedUser) {
      setErrorMsg('Please verify your account email or mobile number before saving changes.');
      return;
    }

    setSavingContact(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: safeName.slice(0, 80),
        phone: safePhone.slice(0, 24),
        email: safeEmail.slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      setEditingContact(false);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      } catch {
        setErrorMsg('Unable to update contact details right now. Please try again.');
      }
    } finally {
      setSavingContact(false);
    }
  };

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !selectedPlan || submitting) return;

    setErrorMsg(null);
    setStatusNote(null);

    if (!isVerifiedUser) {
      setErrorMsg('Please verify your email or mobile number before submitting payment.');
      return;
    }

    const effectiveName = (contactName || profile.displayName || '').trim();
    const effectivePhone = (contactPhone || profile.phone || '').trim();
    const effectiveEmail = (contactEmail || profile.email || '').trim();

    if (effectiveName.length < 2) {
      setErrorMsg('Full name is required before checkout.');
      return;
    }
    if (!effectivePhone && !effectiveEmail) {
      setErrorMsg('A registered mobile number or email address is required.');
      return;
    }
    if (!rulesAcknowledged) {
      setErrorMsg('Please confirm that you have read and agree to the applicable membership conditions and gym rules.');
      return;
    }
    if (!termsAccepted) {
      setErrorMsg('Please accept the gym membership terms, refund policy, and privacy notice.');
      return;
    }

    if (paymentMethod !== 'front_desk' && !gateway.onlineGatewayConfigured) {
      setErrorMsg(
        'Selected online payment method requires gateway configuration. Please select Pay at Front Desk / Reception Verification.'
      );
      return;
    }

    if (paymentMethod === 'upi' && gateway.upiSupported && upiId.trim() && !upiId.includes('@')) {
      setErrorMsg('Please enter a valid UPI ID (e.g. name@bank) or leave blank for app intent.');
      return;
    }

    setSubmitting(true);
    try {
      const { order, razorpayDetails } = await submitMembershipOrder({
        uid: user.uid,
        memberName: effectiveName,
        memberContact: effectivePhone || effectiveEmail,
        plan: selectedPlan,
        paymentMethod,
        autoPayConsent: gateway.recurringSupported ? autoPayConsent : false,
        allowNewAttempt: allowRetryAttempt,
      });

      setAllowRetryAttempt(false);
      setActiveOrder(order);
      try {
        sessionStorage.setItem('gymrev_last_order_id', order.orderId);
      } catch {
        // Ignore storage failure
      }

      // Only launch Razorpay Standard Checkout widget when live merchant keys are configured;
      // otherwise navigate to /checkout/pending for Sandbox HMAC verification or front-desk confirmation.
      const RazorpayConstructor = (window as any).Razorpay;
      if (
        paymentMethod !== 'front_desk' &&
        razorpayDetails?.isLiveMerchant &&
        typeof RazorpayConstructor === 'function'
      ) {
        const options = {
          key: razorpayDetails.keyId,
          amount: razorpayDetails.amount || selectedPlan.amountInr * 100,
          currency: 'INR',
          name: 'GYM REVOLUTION',
          description: `${selectedPlan.tierName} Enrollment`,
          order_id: razorpayDetails.razorpayOrderId,
          prefill: {
            name: effectiveName,
            contact: effectivePhone,
            email: effectiveEmail,
          },
          theme: {
            color: '#DC2626',
          },
          handler: async (response: any) => {
            setSubmitting(true);
            try {
              const verifyResult = await verifyPaymentOnBackend({
                orderId: order.orderId,
                razorpayOrderId: response.razorpay_order_id || razorpayDetails.razorpayOrderId,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                uid: user.uid,
              });

              if (verifyResult.success) {
                if (verifyResult.awaitingStaffVerification || verifyResult.status !== 'verified') {
                  clearSelectedPlan();
                  navigate('/checkout/pending');
                  return;
                }
                if (!verifyResult.persistedInFirestore) {
                  await activateMembershipAfterVerification({
                    uid: user.uid,
                    orderId: order.orderId,
                    paymentId: verifyResult.paymentId,
                    planId: selectedPlan.id,
                    planName: selectedPlan.tierName,
                    durationLabel: selectedPlan.durationLabel,
                    priceDisplay: selectedPlan.priceDisplay,
                    amountInr: selectedPlan.amountInr,
                    autoPayConsent,
                    startDateIso: verifyResult.startDateIso,
                    expiryDateIso: verifyResult.expiryDateIso,
                  });
                }
                clearSelectedPlan();
                navigate('/checkout/success');
              } else {
                await markOrderFailedInFirestore(
                  order.orderId,
                  response.razorpay_payment_id,
                  user.uid,
                  selectedPlan.id,
                  'Signature verification failed'
                );
                navigate('/checkout/failed');
              }
            } catch (vErr: any) {
              setErrorMsg(vErr.message || 'Payment signature verification failed.');
              navigate('/checkout/pending');
            } finally {
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => {
              navigate('/checkout/pending');
            },
          },
        };
        const rzp = new RazorpayConstructor(options);
        if (typeof rzp.on === 'function') {
          rzp.on('payment.failed', async (failResp: any) => {
            const failPaymentId = failResp?.error?.metadata?.payment_id;
            const failDesc = String(failResp?.error?.description || 'Transaction declined by payment gateway.');
            await markOrderFailedInFirestore(
              order.orderId,
              failPaymentId,
              user.uid,
              selectedPlan.id,
              failDesc
            );
            try {
              sessionStorage.setItem('gymrev_last_failure_reason', failDesc);
            } catch {
              // Ignore storage failure
            }
            navigate('/checkout/failed');
          });
        }
        rzp.open();
        return;
      }

      navigate('/checkout/pending');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to initiate payment request right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckPaymentStatus = async () => {
    if (!activeOrder || checkingStatus) return;
    setCheckingStatus(true);
    setStatusNote(null);
    try {
      const latest = await fetchOrderStatusFromServer(activeOrder.orderId);
      if (latest) {
        setActiveOrder(latest);
        if (latest.status === 'pending_verification') {
          setStatusNote(
            'Payment confirmation is still pending verification. Your membership remains inactive until verified.'
          );
        } else if (latest.status === 'verified') {
          clearSelectedPlan();
        }
      } else {
        setStatusNote('Order record not found on server. Please contact reception for assistance.');
      }
    } catch {
      setStatusNote('Unable to check live status right now. Please retry in a moment.');
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleRetryFromFailure = () => {
    setActiveOrder(null);
    setAllowRetryAttempt(true);
    setErrorMsg(null);
    setStatusNote(null);
  };

  // Minimal Header (Section 2)
  const CheckoutHeader = () => (
    <header className="sticky top-0 z-30 border-b border-[#1E1E22] bg-[#0A0A0A]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <a
            href={role === 'member' ? '/member' : '/'}
            onClick={(e) => {
              e.preventDefault();
              navigate(role === 'member' ? '/member' : '/');
            }}
            className="inline-flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-[#DC2626]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded bg-[#DC2626] font-display text-sm font-bold tracking-tight text-[#FFFFFF] shrink-0">
              GR
            </span>
            <span className="font-display text-base font-bold uppercase tracking-wider text-[#FFFFFF]">
              GYM <span className="text-[#DC2626]">REVOLUTION</span>
            </span>
          </a>

          <span className="hidden sm:inline-flex items-center gap-1.5 rounded border border-[#27272A] bg-[#141414] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#A1A1AA]">
            <Lock className="h-3 w-3 text-[#DC2626]" />
            <span>Secure Checkout</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => navigate('/membership')}
          className="inline-flex items-center gap-1.5 rounded border border-[#27272A] bg-[#141414] hover:border-[#FFFFFF] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D8] hover:text-[#FFFFFF] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Plan Details</span>
        </button>
      </div>
    </header>
  );

  if (loading || !user || !profile) {
    return (
      <div className="min-h-screen bg-[#090909] text-[#FFFFFF]">
        <CheckoutHeader />
        <div className="min-h-[70vh] flex items-center justify-center px-4">
          <div className="h-8 w-8 rounded-full border-2 border-[#303030] border-t-[#DC2626] animate-spin" />
        </div>
      </div>
    );
  }

  // Block self-checkout if membership is suspended by management
  if (membership?.status === 'suspended') {
    return (
      <div className="min-h-screen bg-[#090909] text-[#FFFFFF]">
        <CheckoutHeader />
        <section className="min-h-[75vh] py-16 px-4 flex items-center justify-center">
          <div className="w-full max-w-lg rounded-xl border border-[#5C1A20] bg-[#121212] p-8 text-center space-y-4">
            <AlertCircle className="mx-auto h-10 w-10 text-[#EF4444]" />
            <h1 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
              Membership Currently Suspended
            </h1>
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              {membership.suspensionReason
                ? `Reason: ${membership.suspensionReason}. `
                : ''}
              Online renewals are paused while your pass is suspended. Please visit reception or submit a support request for club management to review and reinstate your account.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/member/membership')}
                className="inline-flex h-11 items-center justify-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] cursor-pointer"
              >
                <span>View Membership Status</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/member/support')}
                className="inline-flex h-11 items-center justify-center rounded border border-[#2E2E34] bg-[#18181C] px-5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#FFFFFF] cursor-pointer"
              >
                Contact Support
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Enforce digital waiver acceptance before checkout/activation
  if (!waiverAgreement) {
    return (
      <div className="min-h-screen bg-[#090909] text-[#FFFFFF]">
        <CheckoutHeader />
        <section className="min-h-[75vh] py-16 px-4 flex items-center justify-center">
          <div className="w-full max-w-lg rounded-xl border border-[#242428] bg-[#121212] p-8 text-center space-y-4">
            <ShieldCheck className="mx-auto h-10 w-10 text-[#DC2626]" />
            <h1 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
              Digital Waiver Required First
            </h1>
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              Please review and accept the Gym Rules, Liability Waiver, and Health &amp; Safety
              Declaration before proceeding to membership checkout.
            </p>
            <button
              type="button"
              onClick={() => navigate('/onboarding/waiver')}
              className="inline-flex h-11 items-center justify-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] cursor-pointer"
            >
              <span>Review &amp; Accept Waiver</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  // If no plan selected and no active order reference exists
  if (!selectedPlan && !activeOrder) {
    return (
      <div className="min-h-screen bg-[#090909] text-[#FFFFFF]">
        <CheckoutHeader />
        <section className="min-h-[75vh] py-16 px-4 flex items-center justify-center">
          <div className="w-full max-w-lg rounded-xl border border-[#242428] bg-[#121212] p-8 text-center space-y-4">
            <CreditCard className="mx-auto h-10 w-10 text-[#DC2626]" />
            <h1 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
              No Plan Selected Yet
            </h1>
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              Your GYM REVOLUTION account is ready. Select a membership plan to review pricing and
              proceed to checkout.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/membership')}
                className="inline-flex h-11 items-center justify-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] cursor-pointer"
              >
                <span>Explore Membership Plans</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/member')}
                className="inline-flex h-11 items-center justify-center rounded border border-[#2E2E34] bg-[#18181C] px-5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#FFFFFF] cursor-pointer"
              >
                Member Dashboard
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // SECTION 11: PAYMENT STATUS SCREENS (Success / Failed / Pending)
  if (activeOrder) {
    return (
      <div className="min-h-screen bg-[#090909] text-[#FFFFFF]">
        <CheckoutHeader />

        <section className="mx-auto max-w-2xl px-4 sm:px-6 py-14 sm:py-20">
          {activeOrder.status === 'verified' ? (
            /* PAYMENT SUCCESSFUL */
            <div className="rounded-xl border border-[#27272A] bg-[#121212] p-7 sm:p-10 space-y-6">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 shrink-0">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">
                    Payment Verified &amp; Active
                  </p>
                  <h1 className="mt-1 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                    PAYMENT SUCCESSFUL
                  </h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                    Your GYM REVOLUTION membership has been verified and activated. Your member
                    portal access and attendance calendar are now ready.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#242428] bg-[#0B0B0B] p-4 text-xs">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Transaction Reference
                  </p>
                  <p className="mt-1 font-mono text-[#FFFFFF]">{activeOrder.orderId}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Paid Amount
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-[#FFFFFF] tabular-nums">
                    {activeOrder.priceDisplay}
                  </p>
                </div>
                <div className="sm:col-span-2 border-t border-[#1E1E22] pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Selected Membership
                  </p>
                  <p className="mt-1 font-semibold text-[#FFFFFF]">
                    {activeOrder.planName} &middot; {activeOrder.durationLabel}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/member')}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors cursor-pointer"
                >
                  <span>Continue to Member Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/member/attendance')}
                  className="inline-flex h-12 items-center justify-center rounded border border-[#2E2E34] bg-[#18181C] px-5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#FFFFFF] transition-colors cursor-pointer"
                >
                  Open Attendance Calendar
                </button>
              </div>
            </div>
          ) : activeOrder.status === 'cancelled' || activeOrder.status === 'failed' ? (
            /* PAYMENT FAILED / CANCELLED */
            <div className="rounded-xl border border-[#45181D] bg-[#121212] p-7 sm:p-10 space-y-6">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#DC2626]/40 bg-[#220B0D] text-[#EF4444] shrink-0">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#EF4444]">
                    Transaction Declined or Cancelled
                  </p>
                  <h1 className="mt-1 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                    PAYMENT NOT COMPLETED
                  </h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                    Payment reference <span className="font-mono text-[#FFFFFF]">{activeOrder.orderId}</span>{' '}
                    was not verified or was cancelled. Your membership remains inactive and no
                    verified charge is active.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleRetryFromFailure}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Retry Payment</span>
                </button>
                <button
                  type="button"
                  onClick={handleRetryFromFailure}
                  className="inline-flex h-12 items-center justify-center rounded border border-[#2E2E34] bg-[#18181C] px-5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#FFFFFF] transition-colors cursor-pointer"
                >
                  Return to Checkout
                </button>
              </div>
            </div>
          ) : (
            /* PAYMENT PENDING */
            <div className="rounded-xl border border-[#27272A] bg-[#121212] p-7 sm:p-10 space-y-6">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#5A181D] bg-[#220B0D] text-[#EF4444] shrink-0">
                  <Clock className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#EF4444]">
                    Awaiting Backend Verification
                  </p>
                  <h1 className="mt-1 font-display text-3xl font-bold uppercase text-[#FFFFFF]">
                    PAYMENT PENDING
                  </h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                    Payment confirmation is currently pending. Your membership will remain inactive
                    until payment is verified by the payment gateway or confirmed at the GYM
                    REVOLUTION reception desk.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#242428] bg-[#0B0B0B] p-4 text-xs">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Order Reference
                  </p>
                  <p className="mt-1 font-mono text-[#FFFFFF]">{activeOrder.orderId}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Payable Amount
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-[#FFFFFF] tabular-nums">
                    {activeOrder.priceDisplay}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Selected Membership
                  </p>
                  <p className="mt-1 font-semibold text-[#FFFFFF]">
                    {activeOrder.planName} ({activeOrder.durationLabel})
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Payment Channel
                  </p>
                  <p className="mt-1 font-semibold uppercase text-[#D4D4D8]">
                    {activeOrder.paymentMethod === 'front_desk'
                      ? 'Front-Desk Reception'
                      : activeOrder.paymentMethod.replace('_', ' ')}
                  </p>
                </div>
              </div>

              {statusNote && (
                <div className="rounded-lg border border-[#27272A] bg-[#0B0B0B] px-4 py-3 text-xs text-[#D4D4D8]">
                  {statusNote}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={checkingStatus}
                  onClick={() => void handleCheckPaymentStatus()}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] px-6 font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>{checkingStatus ? 'CHECKING STATUS...' : 'Check Payment Status'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/member')}
                  className="inline-flex h-12 items-center justify-center rounded border border-[#2E2E34] bg-[#18181C] px-5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#FFFFFF] transition-colors cursor-pointer"
                >
                  Go to Member Dashboard
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090909] text-[#FFFFFF]">
      <CheckoutHeader />

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        {/* SECTION 3: CHECKOUT HEADING */}
        <div className="border-b border-[#1E1E22] pb-7 mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2626]">
              MEMBERSHIP ENROLLMENT &bull; VERIFIED CHECKOUT
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#FFFFFF]">
              COMPLETE YOUR MEMBERSHIP
            </h1>
            <p className="mt-2 text-sm text-[#A1A1AA]">
              You&apos;re one step away from beginning your fitness journey at GYM REVOLUTION.
            </p>
          </div>

          <div className="inline-flex self-start sm:self-auto items-center gap-2 rounded border border-[#242428] bg-[#121212] px-3.5 py-2 text-[11px] font-semibold text-[#D4D4D8]">
            <ShieldCheck className="h-4 w-4 text-[#DC2626]" />
            <span>Encrypted Session &middot; No Raw Card Storage</span>
          </div>
        </div>

        {/* Unverified Email / Phone Guard Notice */}
        {!isVerifiedUser && (
          <div className="mb-6 rounded-xl border border-[#5A181D] bg-[#19090A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#FCA5A5]">
              <p className="font-bold uppercase tracking-wider text-[#FFFFFF]">
                Account Verification Required
              </p>
              <p className="mt-1">
                Verify your email address before submitting checkout so your order and membership
                access can be safely linked to your account.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setErrorMsg(null);
                const ok = await resendEmailVerification();
                if (ok) {
                  setVerificationResent(true);
                } else {
                  setErrorMsg('Unable to send verification email right now. Please wait a moment and try again.');
                }
              }}
              className="shrink-0 rounded border border-[#DC2626] bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#FFFFFF] cursor-pointer"
            >
              {verificationResent ? 'Verification Link Sent' : 'Resend Verification Email'}
            </button>
          </div>
        )}

        <form onSubmit={handlePayNow} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Member Info, Payment Methods, Optional Auto-Renewal, Terms */}
          <div className="lg:col-span-7 space-y-6">
            {/* SECTION 5: MEMBER INFORMATION */}
            <section className="rounded-xl border border-[#242428] bg-[#121212] p-6 space-y-4">
              <div className="flex items-center justify-between gap-4 border-b border-[#1E1E22] pb-3.5">
                <div>
                  <h2 className="font-display text-lg font-bold uppercase tracking-wide text-[#FFFFFF]">
                    Member Information
                  </h2>
                  <p className="text-xs text-[#8E8E93]">
                    Verified account details for your membership registration.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setEditingContact((prev) => {
                      if (prev && profile) {
                        setContactName(profile.displayName || '');
                        setContactPhone(profile.phone || '');
                        setContactEmail(profile.email || '');
                      }
                      return !prev;
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded border border-[#2E2E34] bg-[#18181C] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D8] hover:border-[#FFFFFF] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" />
                  <span>{editingContact ? 'Cancel' : 'Edit Contact'}</span>
                </button>
              </div>

              {editingContact ? (
                <div className="space-y-3.5 pt-1">
                  <div>
                    <label
                      htmlFor="co-name"
                      className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#A1A1AA] mb-1.5"
                    >
                      FULL NAME
                    </label>
                    <input
                      id="co-name"
                      type="text"
                      maxLength={80}
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="h-11 w-full rounded border border-[#2E2E34] bg-[#0B0B0B] px-3.5 text-sm text-[#FFFFFF] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="co-phone"
                        className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#A1A1AA] mb-1.5"
                      >
                        MOBILE NUMBER
                      </label>
                      <input
                        id="co-phone"
                        type="tel"
                        maxLength={24}
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+91 97272 52239"
                        className="h-11 w-full rounded border border-[#2E2E34] bg-[#0B0B0B] px-3.5 text-sm text-[#FFFFFF] focus:border-[#DC2626] focus:outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="co-email"
                        className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#A1A1AA] mb-1.5"
                      >
                        EMAIL ADDRESS
                      </label>
                      <input
                        id="co-email"
                        type="email"
                        maxLength={160}
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="h-11 w-full rounded border border-[#2E2E34] bg-[#0B0B0B] px-3.5 text-sm text-[#FFFFFF] focus:border-[#DC2626] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingContact}
                      onClick={(e) => void handleSaveContact(e)}
                      className="rounded bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#FFFFFF] cursor-pointer disabled:opacity-50"
                    >
                      {savingContact ? 'Saving...' : 'Save Contact Details'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-[#202024] bg-[#0B0B0B] p-3.5">
                    <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                      <User className="h-3 w-3 text-[#DC2626]" />
                      <span>Full Name</span>
                    </p>
                    <p className="mt-1.5 font-semibold text-[#FFFFFF] truncate">
                      {profile.displayName || 'Not provided'}
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#202024] bg-[#0B0B0B] p-3.5">
                    <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                      <Phone className="h-3 w-3 text-[#DC2626]" />
                      <span>Mobile Number</span>
                    </p>
                    <p className="mt-1.5 font-semibold text-[#FFFFFF] tabular-nums truncate">
                      {profile.phone || 'Not added'}
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#202024] bg-[#0B0B0B] p-3.5">
                    <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                      <Mail className="h-3 w-3 text-[#DC2626]" />
                      <span>Email Address</span>
                    </p>
                    <p className="mt-1.5 font-semibold text-[#FFFFFF] truncate">
                      {profile.email || 'Not added'}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* SECTION 6: PAYMENT METHODS */}
            <section className="rounded-xl border border-[#242428] bg-[#121212] p-6 space-y-4">
              <div className="border-b border-[#1E1E22] pb-3.5">
                <h2 className="font-display text-lg font-bold uppercase tracking-wide text-[#FFFFFF]">
                  Payment Method
                </h2>
                <p className="mt-1 text-xs text-[#8E8E93]">
                  Only payment methods backed by active verification or a configured gateway are
                  enabled. Raw card numbers and UPI PINs are never collected on this website.
                </p>
              </div>

              <div className="space-y-3">
                {/* Active Configured Method: Front-Desk / Reception Verification */}
                {gateway.frontDeskSupported && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('front_desk')}
                    className={`w-full rounded-lg border p-4 text-left transition-colors cursor-pointer flex items-start justify-between gap-4 ${
                      paymentMethod === 'front_desk'
                        ? 'border-[#DC2626] bg-[#19090A]'
                        : 'border-[#27272A] bg-[#0E0E10] hover:border-[#3F3F46]'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <Building2 className="h-5 w-5 text-[#DC2626] mt-0.5 shrink-0" />
                      <div>
                        <p className="font-display text-sm font-bold uppercase tracking-wide text-[#FFFFFF]">
                          Club Reception / Front-Desk Verification
                        </p>
                        <p className="mt-1 text-xs text-[#A1A1AA] leading-relaxed">
                          Record your enrollment order securely and complete payment at the{' '}
                          {businessProfile.gymName} ({businessProfile.address}) reception desk via
                          UPI, card terminal, or cash.
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-[#45181D] bg-[#220B0D] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#EF4444]">
                      Active
                    </span>
                  </button>
                )}

                {/* Gateway-Dependent Methods (Enabled only when onlineGatewayConfigured is true) */}
                {gateway.onlineGatewayConfigured ? (
                  <>
                    {/* UPI */}
                    {gateway.upiSupported && (
                      <div
                        className={`rounded-lg border transition-colors ${
                          paymentMethod === 'upi'
                            ? 'border-[#DC2626] bg-[#19090A]'
                            : 'border-[#27272A] bg-[#0E0E10]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('upi')}
                          className="w-full p-4 text-left flex items-start justify-between gap-4 cursor-pointer"
                        >
                          <div className="flex items-start gap-3.5">
                            <Smartphone className="h-5 w-5 text-[#DC2626] mt-0.5 shrink-0" />
                            <div>
                              <p className="font-display text-sm font-bold uppercase tracking-wide text-[#FFFFFF]">
                                UPI (Google Pay, PhonePe, Paytm, BHIM)
                              </p>
                              <p className="mt-1 text-xs text-[#A1A1AA]">
                                Pay via UPI ID, supported UPI apps
                                {gateway.dynamicQrSupported ? ', or dynamic gateway QR.' : '.'}
                              </p>
                            </div>
                          </div>
                        </button>
                        {paymentMethod === 'upi' && (
                          <div className="border-t border-[#2C1618] px-4 pb-4 pt-3 space-y-2">
                            <label
                              htmlFor="upi-id-input"
                              className="block text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]"
                            >
                              UPI ID (OPTIONAL FOR GATEWAY APP INTENT)
                            </label>
                            <input
                              id="upi-id-input"
                              type="text"
                              value={upiId}
                              onChange={(e) => setUpiId(e.target.value)}
                              placeholder="name@okaxis"
                              className="h-10 w-full rounded border border-[#2E2E34] bg-[#0B0B0B] px-3 text-xs text-[#FFFFFF] focus:border-[#DC2626] focus:outline-none"
                            />
                            <p className="text-[11px] text-[#8E8E93]">
                              Supported apps: {gateway.upiApps.join(' · ')}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Debit & Credit Cards */}
                    {gateway.cardsSupported && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('card_gateway')}
                        className={`w-full rounded-lg border p-4 text-left transition-colors cursor-pointer flex items-start gap-3.5 ${
                          paymentMethod === 'card_gateway'
                            ? 'border-[#DC2626] bg-[#19090A]'
                            : 'border-[#27272A] bg-[#0E0E10] hover:border-[#3F3F46]'
                        }`}
                      >
                        <CreditCard className="h-5 w-5 text-[#DC2626] mt-0.5 shrink-0" />
                        <div>
                          <p className="font-display text-sm font-bold uppercase tracking-wide text-[#FFFFFF]">
                            Debit &amp; Credit Cards
                          </p>
                          <p className="mt-1 text-xs text-[#A1A1AA]">
                            Handled securely inside the hosted payment gateway window. No card
                            numbers are entered or saved here.
                          </p>
                        </div>
                      </button>
                    )}

                    {/* Net Banking */}
                    {gateway.netBankingSupported && (
                      <div className="rounded-lg border border-[#27272A] bg-[#0E0E10] p-4 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#FFFFFF]">
                          <Landmark className="h-4 w-4 text-[#DC2626]" />
                          <span>Net Banking</span>
                        </div>
                        <select
                          value={selectedBank}
                          onChange={(e) => setSelectedBank(e.target.value)}
                          className="h-10 w-full rounded border border-[#2E2E34] bg-[#0B0B0B] px-3 text-xs text-[#FFFFFF]"
                        >
                          {gateway.supportedBanks.map((bank) => (
                            <option key={bank} value={bank}>
                              {bank}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-lg border border-[#222226] bg-[#0B0B0B] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                        Online Payment Gateway (UPI, Cards, Net Banking)
                      </p>
                      <span className="rounded border border-[#2E2E34] bg-[#141416] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#8E8E93]">
                        Not Configured
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#71717A]">
                      Online UPI, debit/credit card, and net-banking checkout options will activate
                      once a merchant payment gateway is connected by club management. Use Front-Desk
                      Verification above to submit your enrollment order now.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 7: OPTIONAL AUTO-RENEWAL (Strictly hidden if recurring payments not supported) */}
            {gateway.recurringSupported && (
              <section className="rounded-xl border border-[#242428] bg-[#121212] p-6 space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC2626]">
                  Optional Auto-Renewal
                </p>
                <p className="text-xs leading-relaxed text-[#A1A1AA]">
                  Renewal amount: {formattedTotal} ({selectedPlan?.durationLabel}). You can cancel
                  automatic renewal anytime from your Member Dashboard under My Membership before
                  the next billing cycle.
                </p>
                <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={autoPayConsent}
                    onChange={(e) => setAutoPayConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#333333] accent-[#DC2626] cursor-pointer shrink-0"
                  />
                  <span className="text-xs text-[#D4D4D8]">
                    I explicitly opt in to authorize automatic membership renewal via the payment
                    gateway.
                  </span>
                </label>
              </section>
            )}

            {/* SECTION 9: MEMBERSHIP CONDITIONS, GYM RULES & TERMS */}
            <section className="rounded-xl border border-[#242428] bg-[#121212] p-6 space-y-4">
              <h2 className="font-display text-base font-bold uppercase tracking-wide text-[#FFFFFF]">
                Membership Conditions &amp; Gym Rules
              </h2>

              {isSelectedPlanRestricted && (
                <div className="rounded-lg border-2 border-[#DC2626]/70 bg-[#1B0A0C] p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                      Important Plan Access Restriction
                    </span>
                    <span className="rounded bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold uppercase text-[#FFFFFF] tabular-nums">
                      {policies.ladiesRestriction.windowLabel}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#FFFFFF]">
                    {policies.ladiesRestriction.title}
                  </p>
                  <p className="text-xs leading-relaxed text-[#E5E5E5]">
                    {policies.ladiesRestriction.summary}
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-[#222226] bg-[#0B0B0B] p-4 space-y-2 text-xs text-[#A1A1AA]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#FFFFFF]">
                  Key Facility Rules &amp; Operating Hours
                </p>
                <p className="leading-relaxed">{policies.membershipRequirement}</p>
                <ul className="list-disc pl-4 space-y-1 text-[11px]">
                  <li>
                    Hours: Mon–Sat {policies.operatingHours.monday} · Sun{' '}
                    {policies.operatingHours.sunday}
                  </li>
                  <li>Clean indoor sports shoes and a personal workout towel are required on the floor.</li>
                  <li>Return all dumbbells (1 kg – 45 kg) and plates after use; outside food, smoking, and alcohol are prohibited.</li>
                </ul>
              </div>

              <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={rulesAcknowledged}
                  onChange={(e) => setRulesAcknowledged(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#3F3F46] accent-[#DC2626] cursor-pointer shrink-0"
                />
                <span className="text-xs leading-relaxed text-[#FFFFFF] font-medium">
                  I have read and agree to the applicable membership conditions and gym rules.
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#3F3F46] accent-[#DC2626] cursor-pointer shrink-0"
                />
                <span className="text-xs leading-relaxed text-[#D4D4D8]">
                  I have reviewed my selected membership details and accept GYM REVOLUTION&apos;s{' '}
                  <button
                    type="button"
                    onClick={() => setPolicyModal('refund')}
                    className="font-semibold text-[#FFFFFF] underline underline-offset-2 hover:text-[#DC2626] cursor-pointer"
                  >
                    Cancellation &amp; Refund Policy
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => setPolicyModal('privacy')}
                    className="font-semibold text-[#FFFFFF] underline underline-offset-2 hover:text-[#DC2626] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
            </section>
          </div>

          {/* RIGHT COLUMN: Selected Membership Summary, Order Breakdown, PAY NOW */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
            {/* SECTION 4: SELECTED MEMBERSHIP SUMMARY */}
            <div className="rounded-xl border border-[#27272A] bg-[#121212] p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-[#1E1E22] pb-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#DC2626]">
                    Selected Plan
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold uppercase text-[#FFFFFF]">
                    {selectedPlan?.tierName}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/membership')}
                  className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[#EF4444] hover:text-[#FFFFFF] underline underline-offset-4 cursor-pointer"
                >
                  Edit Plan
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-[#A1A1AA]">
                  <span>Duration</span>
                  <span className="font-semibold text-[#FFFFFF]">
                    {selectedPlan?.durationLabel}
                  </span>
                </div>

                {peopleCovered > 1 && (
                  <div className="flex items-center justify-between text-[#A1A1AA]">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#DC2626]" />
                      <span>People Covered</span>
                    </span>
                    <span className="font-semibold text-[#FFFFFF]">
                      {peopleCovered} Members
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[#A1A1AA]">
                  <span>Membership Price</span>
                  <span className="font-semibold text-[#FFFFFF] tabular-nums">
                    {selectedPlan?.priceDisplay}
                  </span>
                </div>

                {isSelectedPlanRestricted && (
                  <div className="rounded-lg border border-[#DC2626]/50 bg-[#1B0A0C] px-3 py-2 text-[11px] text-[#FCA5A5]">
                    <span className="font-bold uppercase tracking-wider text-[#FFFFFF] block">
                      Restricted Access Batch
                    </span>
                    <span>Valid strictly during {policies.ladiesRestriction.windowLabel}</span>
                  </div>
                )}
              </div>

              {/* SECTION 8: ORDER BREAKDOWN */}
              <div className="border-t border-[#1E1E22] pt-4 space-y-2.5 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#71717A]">
                  Order Breakdown
                </p>

                <div className="flex items-center justify-between text-[#A1A1AA]">
                  <span>Membership Price</span>
                  <span className="text-[#FFFFFF] tabular-nums">{selectedPlan?.priceDisplay}</span>
                </div>

                <div className="flex items-center justify-between text-[#A1A1AA]">
                  <span>Discount</span>
                  <span className="text-[#D4D4D8]">None applied</span>
                </div>

                <div className="flex items-center justify-between text-[#A1A1AA]">
                  <span>Taxes &amp; Additional Fees</span>
                  <span className="text-[#D4D4D8]">None added</span>
                </div>

                <div className="flex items-baseline justify-between border-t border-[#222226] pt-3.5">
                  <span className="font-display text-sm font-bold uppercase tracking-wider text-[#FFFFFF]">
                    Total Payable
                  </span>
                  <span className="font-display text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {formattedTotal}
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                >
                  {errorMsg}
                </div>
              )}

              {/* SECTION 10: PRIMARY PAYMENT ACTION */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] font-display text-sm font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>{submitting ? 'PROCESSING...' : 'PAY NOW'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <p className="text-center text-[11px] leading-relaxed text-[#8E8E93]">
                  Your membership will be activated after successful payment verification.
                </p>
              </div>
            </div>
          </aside>
        </form>
      </main>

      {/* Owner-Approved Policy Modal (Cancellation/Refund & Privacy) */}
      {policyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-policy-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          onClick={() => setPolicyModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[#27272A] bg-[#141414] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#242428] pb-3.5">
              <h3
                id="checkout-policy-title"
                className="font-display text-lg font-bold uppercase tracking-wide text-[#FFFFFF]"
              >
                {policyModal === 'refund'
                  ? 'Cancellation & Refund Policy'
                  : 'Privacy Policy & Club Terms'}
              </h3>
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                aria-label="Close policy dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#2E2E34] text-[#8E8E93] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-[60vh] overflow-y-auto space-y-4 pr-1 text-xs leading-relaxed text-[#A1A1AA] whitespace-pre-line">
              {policyModal === 'refund' ? (
                <div className="space-y-3">
                  {policies.cancellationPolicy && (
                    <p className="text-[#FFFFFF]">{policies.cancellationPolicy}</p>
                  )}
                  <p>{DEFAULT_CHECKOUT_POLICIES.cancellationAndRefundText}</p>
                </div>
              ) : (
                <>
                  <p>{DEFAULT_CHECKOUT_POLICIES.privacyPolicyText}</p>
                  <div className="border-t border-[#222226] pt-3">
                    <p className="font-bold uppercase tracking-wider text-[#FFFFFF] mb-1.5">
                      Club Membership Rules
                    </p>
                    <p>{ownerRulesText}</p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
