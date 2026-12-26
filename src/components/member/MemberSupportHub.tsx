/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CustomSelect } from '../ui/CustomSelect';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  LifeBuoy,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  Send,
} from 'lucide-react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { db } from '../../lib/firebase';
import {
  getStoredSupportTickets,
  saveStoredSupportTickets,
  SharedSupportTicketRecord,
  SUPPORT_TICKETS_CHANGE_EVENT,
} from '../../lib/notifications';
import {
  buildWhatsAppChatUrl,
  generateGeneralSupportWhatsAppMessage,
  getGymWhatsAppNumber,
} from '../../lib/whatsappService';

type SupportTicket = SharedSupportTicketRecord;

const FAQS = [
  {
    q: 'How do I check in when I arrive at the gym?',
    a: 'Open Attendance in your Member Portal and tap Check In Online, or scan the Reception Desk QR code at the front desk. Your visit and departure timestamps sync automatically.',
  },
  {
    q: 'What happens when I purchase or renew a membership?',
    a: 'When you select a membership plan and complete payment, our staff confirms the transaction. Once confirmed, your membership status updates to Active and your validity dates adjust automatically.',
  },
  {
    q: 'Can I change my personal workouts or follow staff-assigned routines?',
    a: 'Gym staff assign structured workout plans directly to your Workouts section. You can track exercise completion, review instructions, and log completed sessions.',
  },
  {
    q: 'How do I book or reserve group fitness classes?',
    a: 'Open Workouts -> Group Classes in your member portal, review available batches such as Zumba, Yoga, or Aerobics, and reserve your spot instantly.',
  },
];

export const MemberSupportHub: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const { user, profile, role } = useAuth();
  const { businessProfile, policies } = useGymPolicies();
  const cleanWaDigits = (businessProfile.whatsappNumber || businessProfile.contactNumber || '').replace(/[^\d]/g, '');
  const [tickets, setTickets] = useState<SupportTicket[]>(() => getStoredSupportTickets());
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('General enquiry');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useEffect(() => {
    const handleTicketSync = (e: Event) => {
      const custom = e as CustomEvent<SupportTicket[]>;
      if (Array.isArray(custom.detail)) {
        setTickets(custom.detail);
      }
    };
    window.addEventListener(SUPPORT_TICKETS_CHANGE_EVENT, handleTicketSync);
    return () => window.removeEventListener(SUPPORT_TICKETS_CHANGE_EVENT, handleTicketSync);
  }, []);

  useEffect(() => {
    if (!user) return;
    try {
      const ticketsQuery =
        role === 'admin' || role === 'staff'
          ? collection(db, 'supportTickets')
          : query(collection(db, 'supportTickets'), where('uid', '==', user.uid));
      const unsub = onSnapshot(
        ticketsQuery,
        (snapshot) => {
          const list: SupportTicket[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (d.uid === user.uid || role === 'admin' || role === 'staff') {
              list.push({
                ticketId: String(d.ticketId || docSnap.id),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || 'Member'),
                subject: String(d.subject || ''),
                category: d.category || 'General enquiry',
                description: String(d.description || ''),
                status: d.status || 'Open',
                staffResponse: d.staffResponse ? String(d.staffResponse) : undefined,
                createdAtIso:
                  d.createdAt && typeof d.createdAt.toDate === 'function'
                    ? d.createdAt.toDate().toISOString()
                    : String(d.createdAtIso || new Date().toISOString()),
              });
            }
          });
          setTickets(list);
          saveStoredSupportTickets(list);
        },
        () => {}
      );
      return () => unsub();
    } catch {
      // offline fallback
    }
  }, [user, role]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim() || !user) return;
    setSubmitting(true);

    const ticketId = `tkt_${Date.now().toString(36)}`;
    const newTicket: SupportTicket = {
      ticketId,
      uid: user.uid,
      memberName: profile?.displayName || user.displayName || 'Member',
      subject: subject.trim(),
      category,
      description: description.trim(),
      status: 'Open',
      createdAtIso: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'supportTickets', ticketId), {
        ticketId,
        uid: user.uid,
        memberName: newTicket.memberName.slice(0, 80),
        subject: newTicket.subject.slice(0, 140),
        category: newTicket.category,
        description: newTicket.description.slice(0, 2000),
        status: 'Open',
        createdAtIso: newTicket.createdAtIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTickets((prev) => {
        const next = [newTicket, ...prev.filter((t) => t.ticketId !== newTicket.ticketId)];
        saveStoredSupportTickets(next);
        return next;
      });
      setSubject('');
      setDescription('');
      setSuccessMsg('Support request successfully submitted. Our team will respond shortly.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch {
      setTickets((prev) => {
        const next = [newTicket, ...prev.filter((t) => t.ticketId !== newTicket.ticketId)];
        saveStoredSupportTickets(next);
        return next;
      });
      setSubject('');
      setDescription('');
      setSuccessMsg('Support request submitted.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Inline Contact Strip */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        <a
          href={`tel:${businessProfile.contactNumber.replace(/\s+/g, '')}`}
          className="inline-flex items-center gap-2 text-[#D4D4D4] hover:text-white transition-colors tabular-nums shrink-0"
        >
          <Phone className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          <span>{businessProfile.contactNumber}</span>
        </a>

        {(() => {
          const gymWaNumber = getGymWhatsAppNumber(businessProfile);
          const supportMsg = generateGeneralSupportWhatsAppMessage({
            memberName: profile?.displayName || user?.displayName || undefined,
            gymName: businessProfile.gymName,
          });
          const chatUrl = buildWhatsAppChatUrl(gymWaNumber, supportMsg).url;
          if (!chatUrl) return null;
          return (
            <a
              href={chatUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 transition-colors shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>WhatsApp Desk</span>
            </a>
          );
        })()}

        <a
          href={`mailto:${businessProfile.email}`}
          className="inline-flex items-center gap-2 text-[#D4D4D4] hover:text-white transition-colors shrink-0"
        >
          <Mail className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          <span>{businessProfile.email}</span>
        </a>

        <span className="inline-flex items-center gap-2 text-[#A3A3A3] min-w-0">
          <LifeBuoy className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          <span className="truncate">
            Mon–Sat {policies.operatingHours.monday} · Sun {policies.operatingHours.sunday}
          </span>
        </span>
      </div>

      {/* Submit Support Request (Full Width, Clean Flat Layout) */}
      <section className="space-y-4">
        <div className="border-b border-[#242424] pb-2.5">
          <h2 className="text-[15px] font-semibold tracking-tight text-white">
            Submit Support Request
          </h2>
        </div>

        <AnimatePresence>
          {successMsg && (
            <motion.div
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
              className="rounded-lg border border-emerald-700/60 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
              <span>{successMsg}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmitTicket} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Issue Category
              </label>
              <CustomSelect
                value={category}
                onChange={(val) => setCategory(val as SupportTicket['category'])}
                ariaLabel="Issue category"
                className="w-full"
                options={[
                  { value: 'Membership', label: 'Membership' },
                  { value: 'Payment', label: 'Payment' },
                  { value: 'Attendance', label: 'Attendance' },
                  { value: 'Workout', label: 'Workout' },
                  { value: 'Account', label: 'Account' },
                  { value: 'General enquiry', label: 'General Enquiry' },
                ]}
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Subject <span className="text-[#EF4444]">*</span>
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your enquiry..."
                className="w-full min-w-0 h-10 rounded-lg border border-[#262626] bg-[#141414] px-3.5 text-xs text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
              Description <span className="text-[#EF4444]">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide details so our staff can resolve your issue quickly..."
              className="w-full min-w-0 rounded-lg border border-[#262626] bg-[#141414] p-3.5 text-xs text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{submitting ? 'Submitting...' : 'Submit Support Request'}</span>
          </button>
        </form>
      </section>

      {/* Subtle Support History Below */}
      <section className="border-t border-[#242424] pt-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold tracking-tight text-white">
            Support History
          </h2>
          <span className="text-[11px] font-medium text-[#737373] tabular-nums">
            {tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}
          </span>
        </div>

        {tickets.length === 0 ? (
          <p className="text-xs text-[#737373]">
            No support tickets submitted yet.
          </p>
        ) : (
          <div className="gr-dark-scroll max-h-[320px] overflow-y-auto divide-y divide-[#242424] border-t border-b border-[#242424]">
            {tickets.map((t) => (
              <div key={t.ticketId} className="py-3.5 space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h4 className="text-sm font-semibold text-white break-words">{t.subject}</h4>
                    <span className="text-[10px] font-medium text-[#737373]">
                      &middot; {t.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-[11px] text-[#737373] tabular-nums">
                      {new Date(t.createdAtIso).toLocaleDateString()}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                        t.status === 'Resolved'
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/60'
                          : t.status === 'In Progress'
                          ? 'bg-amber-950/50 text-[#FCD34D] border border-amber-700/60'
                          : 'bg-[#1C1C1C] text-[#D4D4D4] border border-[#2A2A2A]'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#A3A3A3] leading-relaxed break-words">{t.description}</p>

                {t.staffResponse && (
                  <div className="rounded-lg border border-[#DC2626]/30 bg-[#1B1010] px-3 py-2 text-xs text-[#FCA5A5] space-y-0.5">
                    <p className="font-semibold text-[10px] uppercase tracking-wider">Staff Response</p>
                    <p className="break-words">{t.staffResponse}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Frequently Asked Questions (Single Column) */}
      <section className="border-t border-[#242424] pt-6 space-y-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              Frequently Asked Questions
            </h2>
          </div>
        </div>

        <div className="space-y-2">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={idx}
                className="rounded-lg border border-[#262626] bg-[#141414] overflow-hidden hover:border-[#363636] transition-colors"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold text-white/95 leading-snug tracking-normal">
                      {faq.q}
                    </span>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 text-[#EF4444] shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#A3A3A3] shrink-0" />
                  )}
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={shouldReduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="text-xs text-[#A3A3A3] leading-relaxed px-4 pb-3.5 pt-2.5 border-t border-[#242424]">
                        {faq.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
