/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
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
    <div className="space-y-10 max-w-5xl">
      {/* Contact Information Banner */}
      <div className="rounded-3xl border border-[#262626] bg-[#121212] p-6 sm:p-8 shadow-xl grid grid-cols-1 md:grid-cols-3 gap-6">
        <a
          href={`tel:${businessProfile.contactNumber.replace(/\s+/g, '')}`}
          className="flex items-center gap-4 group"
        >
          <div className="h-12 w-12 rounded-2xl bg-[#1A0A0B] border border-[#DC2626]/30 flex items-center justify-center text-[#DC2626] shrink-0">
            <Phone className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#8E8E8E]">Reception Phone</p>
            <p className="font-display text-sm font-bold text-white group-hover:text-[#EF3340] transition-colors mt-0.5 tabular-nums">
              {businessProfile.contactNumber}
            </p>
            {(() => {
              const gymWaNumber = getGymWhatsAppNumber(businessProfile);
              const supportMsg = generateGeneralSupportWhatsAppMessage({
                memberName: profile?.displayName || user?.displayName || undefined,
                gymName: businessProfile.gymName,
              });
              const chatUrl = buildWhatsAppChatUrl(gymWaNumber, supportMsg).url;
              if (!chatUrl) return null;
              return (
                <span
                  onClick={(e) => {
                    e.preventDefault();
                    window.open(chatUrl, '_blank', 'noopener,noreferrer');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#34D399] hover:underline mt-0.5 cursor-pointer"
                  title="Chat directly with Front Desk on WhatsApp"
                >
                  <MessageCircle className="h-3 w-3" />
                  <span>WhatsApp Front Desk</span>
                </span>
              );
            })()}
          </div>
        </a>

        <a href={`mailto:${businessProfile.email}`} className="flex items-center gap-4 group">
          <div className="h-12 w-12 rounded-2xl bg-[#1A0A0B] border border-[#DC2626]/30 flex items-center justify-center text-[#DC2626] shrink-0">
            <Mail className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-[#8E8E8E]">Support Email</p>
            <p className="font-display text-sm font-bold text-white group-hover:text-[#EF3340] transition-colors mt-0.5 truncate">
              {businessProfile.email}
            </p>
          </div>
        </a>

        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-2xl bg-[#1A0A0B] border border-[#DC2626]/30 flex items-center justify-center text-[#DC2626] shrink-0">
            <LifeBuoy className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#8E8E8E]">Club Location &amp; Hours</p>
            <p className="font-display text-sm font-bold text-white mt-0.5">
              {businessProfile.address}
            </p>
            <p className="text-[11px] text-[#A1A1A1] mt-0.5">
              Mon–Sat {policies.operatingHours.monday} · Sun {policies.operatingHours.sunday}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Submit Support Request Form */}
        <div className="lg:col-span-7 rounded-3xl border border-[#262626] bg-[#121212] p-8 shadow-xl space-y-6">
          <div className="border-b border-[#202020] pb-4">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#DC2626]">MEMBER ASSISTANCE</span>
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white mt-1">
              Submit Support Request
            </h2>
          </div>

          {successMsg && (
            <div className="rounded-xl border border-emerald-900 bg-emerald-950/40 p-4 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmitTicket} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Issue Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              >
                <option value="Membership">Membership</option>
                <option value="Payment">Payment</option>
                <option value="Attendance">Attendance</option>
                <option value="Workout">Workout</option>
                <option value="Account">Account</option>
                <option value="General enquiry">General Enquiry</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Subject</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your enquiry..."
                className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1A1] mb-2">Description</label>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide details so our staff can resolve your issue quickly..."
                className="w-full rounded-xl border border-[#262626] bg-[#161616] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C2B] px-8 py-3.5 font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#DC2626]/25 transition-all cursor-pointer disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Support Request'}</span>
            </button>
          </form>
        </div>

        {/* Support History */}
        <div className="lg:col-span-5 rounded-3xl border border-[#262626] bg-[#121212] p-8 shadow-xl space-y-6">
          <div className="border-b border-[#202020] pb-4">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#DC2626]">YOUR TICKETS</span>
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white mt-1">
              Support History ({tickets.length})
            </h2>
          </div>

          {tickets.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#8E8E8E]">
              No support tickets submitted yet.
            </div>
          ) : (
            <div className="space-y-4 max-h-[420px] overflow-y-auto pr-2">
              {tickets.map((t) => (
                <div key={t.ticketId} className="rounded-2xl border border-[#202020] bg-[#161616] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
                      {t.category}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        t.status === 'Resolved'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : t.status === 'In Progress'
                          ? 'bg-amber-950 text-amber-400 border border-amber-800'
                          : 'bg-[#1E1E1E] text-[#A1A1A1] border border-[#333]'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <div>
                    <h4 className="font-display text-sm font-bold uppercase text-white">{t.subject}</h4>
                    <p className="text-xs text-[#9E9E9E] mt-1 leading-relaxed">{t.description}</p>
                  </div>

                  {t.staffResponse && (
                    <div className="rounded-xl border border-[#2E1012] bg-[#1D090A] p-3 text-xs text-[#FCA5A5] space-y-1">
                      <p className="font-bold uppercase tracking-wider text-[10px]">Staff Response:</p>
                      <p>{t.staffResponse}</p>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#222] text-[10px] text-[#7A7A7A] flex items-center justify-between">
                    <span>ID: {t.ticketId}</span>
                    <span>{new Date(t.createdAtIso).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Frequently Asked Questions */}
      <div className="rounded-3xl border border-[#262626] bg-[#121212] p-8 shadow-xl space-y-6">
        <div className="border-b border-[#202020] pb-4 flex items-center gap-3">
          <HelpCircle className="h-6 w-6 text-[#DC2626]" />
          <div>
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
              Frequently Asked Questions
            </h2>
            <p className="text-xs text-[#8E8E8E]">Quick answers regarding memberships, calendar attendance, and workouts</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={idx}
                onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                className="rounded-2xl border border-[#202020] bg-[#161616] p-6 space-y-3 cursor-pointer hover:border-[#DC2626]/50 transition-all"
              >
                <div className="flex items-center justify-between gap-4">
                  <h3 className="font-display text-sm font-bold uppercase text-white">
                    {faq.q}
                  </h3>
                  {isOpen ? <ChevronUp className="h-4 w-4 text-[#DC2626]" /> : <ChevronDown className="h-4 w-4 text-[#8E8E8E]" />}
                </div>
                {isOpen && (
                  <p className="text-xs text-[#B8B8B8] leading-relaxed pt-2 border-t border-[#222]">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
