/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Dumbbell,
  Edit3,
  Mail,
  Phone,
  Plus,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { CustomCheckbox } from '../../../../components/ui/CustomCheckbox';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { TrainerWorkoutManagerHub } from '../../../../components/trainer/TrainerWorkoutManagerHub';
import { TrainerExerciseStudioHub } from '../../../../components/trainer/TrainerExerciseStudioHub';
import { TRAINER_PROFILES } from '../../../../data/programsData';
import {
  AdvancedWorkoutPlan,
  GymContentRecord,
  ScheduleSession,
  StaffRoleRecord,
} from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffTrainersSectionProps extends StaffPortalSharedProps {
  onUpdateStaffProfile: (
    uid: string,
    updates: Partial<Pick<StaffRoleRecord, 'displayName' | 'specialty' | 'qualifications' | 'phone' | 'active' | 'role'>>
  ) => Promise<void>;
  onAssignTrainer?: (memberUid: string, trainerUid: string) => Promise<void>;
  onAddStaffTrainer?: (record: StaffRoleRecord) => Promise<void>;
  onUpdateScheduleClass?: (session: ScheduleSession) => Promise<void>;
  onSaveWorkoutPlan?: (plan: AdvancedWorkoutPlan) => Promise<void>;
  onDeleteWorkoutPlan?: (planId: string) => Promise<void>;
  onSaveGymContent?: (item: GymContentRecord, isNew: boolean) => Promise<void>;
  onDeleteGymContent?: (contentId: string) => Promise<void>;
  initialSubTab?: 'directory' | 'workouts' | 'exercises';
  hideDirectoryTab?: boolean;
  hideInternalSubTabBar?: boolean;
}

export const StaffTrainersSection: React.FC<StaffTrainersSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  members = [],
  staffRoles = [],
  workoutPlans = [],
  gymContent = [],
  scheduleSessions = [],
  onUpdateStaffProfile,
  onAssignTrainer,
  onAddStaffTrainer,
  onUpdateScheduleClass,
  onSaveWorkoutPlan,
  onDeleteWorkoutPlan,
  onSaveGymContent,
  onDeleteGymContent,
  initialSubTab,
  hideDirectoryTab = false,
  hideInternalSubTabBar = false,
}) => {
  const canViewTrainerDirectory = staffRole !== 'trainer' && !hideDirectoryTab;
  const [subTab, setSubTab] = useState<'directory' | 'workouts' | 'exercises'>(
    initialSubTab || (!canViewTrainerDirectory ? 'workouts' : 'directory')
  );

  React.useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Modals
  const [selectedTrainer, setSelectedTrainer] = useState<StaffRoleRecord | null>(null);
  const [editingStaff, setEditingStaff] = useState<StaffRoleRecord | null>(null);
  const [isAddingTrainer, setIsAddingTrainer] = useState(false);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editSpecialty, setEditSpecialty] = useState('');
  const [editQual, setEditQual] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editBusy, setEditBusy] = useState(false);

  // Add trainer form state
  const [addName, setAddName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addSpecialty, setAddSpecialty] = useState('');
  const [addQual, setAddQual] = useState('');
  const [addBusy, setAddBusy] = useState(false);

  // Quick member assign dropdown state in profile modal
  const [selectedMemberToAssign, setSelectedMemberToAssign] = useState('');

  const scopedMembersForCoaching = useMemo(() => {
    if (staffRole !== 'trainer') return members;
    return members.filter((m) => m.assignedTrainerId === currentStaffUid);
  }, [members, staffRole, currentStaffUid]);

  const coachingStaff = useMemo(() => {
    if (!canViewTrainerDirectory) return [];
    return staffRoles.filter(
      (s) => s.role === 'trainer' || s.role === 'staff' || s.role === 'manager' || s.role === 'owner'
    );
  }, [staffRoles, canViewTrainerDirectory]);

  const filteredCoachingStaff = useMemo(() => {
    return coachingStaff.filter((staff) => {
      const matchQuery =
        !searchQuery ||
        staff.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        staff.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (staff.specialty && staff.specialty.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && staff.active) ||
        (statusFilter === 'inactive' && !staff.active);
      return matchQuery && matchStatus;
    });
  }, [coachingStaff, searchQuery, statusFilter]);

  const activeTrainersCount = coachingStaff.filter((s) => s.active).length;
  const inactiveTrainersCount = coachingStaff.filter((s) => !s.active).length;
  const totalAssignedMembersCount = scopedMembersForCoaching.filter((m) => m.assignedTrainerId).length;

  const openEdit = (row: StaffRoleRecord) => {
    setEditingStaff(row);
    setEditName(row.displayName);
    setEditSpecialty(row.specialty || '');
    setEditQual(row.qualifications || '');
    setEditPhone(row.phone || '');
    setEditActive(Boolean(row.active));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !editName.trim()) return;
    setEditBusy(true);
    try {
      await onUpdateStaffProfile(editingStaff.uid, {
        displayName: editName.trim(),
        specialty: editSpecialty.trim(),
        qualifications: editQual.trim(),
        phone: editPhone.trim(),
        active: editActive,
      });
      setEditingStaff(null);
    } finally {
      setEditBusy(false);
    }
  };

  const handleCreateTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim() || !addEmail.trim() || !onAddStaffTrainer) return;
    setAddBusy(true);
    try {
      const newUid = `trainer_${Date.now()}`;
      const newRecord: StaffRoleRecord = {
        uid: newUid,
        email: addEmail.trim().toLowerCase(),
        displayName: addName.trim(),
        role: 'trainer',
        active: true,
        specialty: addSpecialty.trim() || 'Strength & Conditioning',
        qualifications: addQual.trim() || 'Certified Fitness Coach',
        phone: addPhone.trim(),
      };
      await onAddStaffTrainer(newRecord);
      setIsAddingTrainer(false);
      setAddName('');
      setAddEmail('');
      setAddPhone('');
      setAddSpecialty('');
      setAddQual('');
    } finally {
      setAddBusy(false);
    }
  };

  const handleToggleActiveStatus = async (staff: StaffRoleRecord) => {
    const nextActive = !staff.active;
    await onUpdateStaffProfile(staff.uid, { active: nextActive });
  };

  const shouldReduceMotion = useReducedMotion();
  const exerciseCount = gymContent.filter((c) => c.type === 'exercise').length;
  const effectiveSubTab = !canViewTrainerDirectory && subTab === 'directory' ? 'workouts' : subTab;

  return (
    <div className="space-y-5">
      {/* Switch between Exercise Studio, Workout Programming Hub & Trainer Directory */}
      {!hideInternalSubTabBar && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Dumbbell className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>{canViewTrainerDirectory ? 'Trainer Management & Staff Operations' : 'Workouts & Exercise Studio'}</span>
            </h2>
            <p className="text-xs text-[#A3A3A3]">
              {canViewTrainerDirectory
                ? 'Manage coaching staff, member allocations, specializations, and class responsibilities.'
                : 'Build workout plans for assigned athletes, submit session coaching feedback, and manage exercise demonstrations.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Training studio sections"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#262626] bg-[#101010] p-1"
          >
            {[
              ...(canViewTrainerDirectory
                ? [{ id: 'directory' as const, label: `Trainer Directory (${coachingStaff.length})` }]
                : []),
              { id: 'workouts' as const, label: `Workout Plans Hub (${workoutPlans.length})` },
              { id: 'exercises' as const, label: `Exercise Studio (${exerciseCount})` },
            ].map((tab) => {
              const active = effectiveSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(tab.id)}
                  className={`relative rounded-md px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                    active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="training-internal-subtab-pill"
                      className="absolute inset-0 bg-[#DC2626]"
                      style={{ borderRadius: 6 }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                      }
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`trainers-subtab-${effectiveSubTab}`}
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
      {effectiveSubTab === 'exercises' ? (
        <TrainerExerciseStudioHub
          gymContent={gymContent}
          canManage={
            staffRole === 'owner' || staffRole === 'trainer' || staffPermissions.manageTrainers || staffPermissions.manageGymContent
          }
          currentStaffUid={currentStaffUid}
          currentStaffName={currentStaffName}
          onSaveGymContent={onSaveGymContent}
          onDeleteGymContent={onDeleteGymContent}
        />
      ) : effectiveSubTab === 'workouts' ? (
        <TrainerWorkoutManagerHub
          plans={workoutPlans}
          members={scopedMembersForCoaching}
          gymContent={gymContent}
          canManage={
            staffRole === 'owner' || staffRole === 'trainer' || staffPermissions.manageTrainers
          }
          staffRole={staffRole}
          currentStaffUid={currentStaffUid}
          currentStaffName={currentStaffName}
          onSavePlan={onSaveWorkoutPlan}
          onDeletePlan={onDeleteWorkoutPlan}
        />
      ) : (
        <div className="space-y-5">
          {/* Trainer Overview KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
            <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                  Total Trainers
                </p>
                <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
                  {coachingStaff.length}
                </p>
              </div>
              <Users className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
            </div>

            <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                  Active Trainers
                </p>
                <p
                  className={`text-[20px] leading-tight font-semibold tabular-nums ${
                    activeTrainersCount > 0 ? 'text-[#10B981]' : 'text-white'
                  }`}
                >
                  {activeTrainersCount}
                </p>
              </div>
              <UserCheck className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
            </div>

            <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                  Inactive / On Leave
                </p>
                <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
                  {inactiveTrainersCount}
                </p>
              </div>
              <UserX className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
            </div>

            <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                  Assigned Members
                </p>
                <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
                  {totalAssignedMembersCount}
                </p>
              </div>
              <Dumbbell className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
            </div>
          </div>

          {/* Search, Filter & Add Trainer Bar */}
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search trainers by name, email or specialty..."
                className="w-full sm:w-80 h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
              />
              <div
                role="tablist"
                aria-label="Trainer status filter"
                className="inline-flex items-center gap-1 bg-[#101010] border border-[#262626] rounded-lg p-1"
              >
                {(['all', 'active', 'inactive'] as const).map((st) => {
                  const active = statusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(st)}
                      className={`relative rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                        active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="training-trainers-status-pill"
                          className="absolute inset-0 bg-[#DC2626]"
                          style={{ borderRadius: 6 }}
                          transition={
                            shouldReduceMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                          }
                        />
                      )}
                      <span className="relative z-10">{st}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {(staffRole === 'owner' || staffRole === 'manager' || staffPermissions.manageTrainers) && (
              <button
                type="button"
                onClick={() => setIsAddingTrainer(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Add New Trainer</span>
              </button>
            )}
          </div>

          {/* Trainer Directory Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCoachingStaff.length === 0 ? (
              <div className="col-span-full rounded-xl border border-[#262626] bg-[#161616] p-12 text-center text-[#737373]">
                <Users className="h-7 w-7 mx-auto mb-2 text-[#525252]" strokeWidth={1.75} />
                <p className="text-xs">No trainers found matching your search.</p>
              </div>
            ) : (
              filteredCoachingStaff.map((staff) => {
                const assignedCount = members.filter((m) => m.assignedTrainerId === staff.uid).length;
                const assignedWorkoutsCount = workoutPlans.filter((w) => w.trainerId === staff.uid).length;
                const upcomingClassesCount = scheduleSessions.filter(
                  (s) => s.trainerLabel?.toLowerCase().includes(staff.displayName.toLowerCase())
                ).length;

                return (
                  <div
                    key={staff.uid}
                    className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-col justify-between space-y-4 hover:border-[#343434] transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[15px] font-semibold tracking-tight text-white">
                            {staff.displayName}
                          </p>
                          <p className="text-xs text-[#A3A3A3] flex items-center gap-1.5 mt-0.5">
                            <Mail className="h-3 w-3 text-[#737373]" strokeWidth={1.75} />
                            <span>{staff.email}</span>
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                              staff.active
                                ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                : 'border-[#262626] bg-[#121212] text-[#A3A3A3]'
                            }`}
                          >
                            {staff.active ? 'Active' : 'Inactive'}
                          </span>
                          <span className="rounded border border-[#262626] bg-[#121212] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3]">
                            {staff.role}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 text-xs text-[#D4D4D4]">
                        <p>
                          <span className="text-[#737373]">Specialty:</span>{' '}
                          {staff.specialty || 'General Floor & Strength'}
                        </p>
                        {staff.qualifications && (
                          <p className="text-xs text-[#A3A3A3]">
                            <span className="text-[#737373]">Certs:</span> {staff.qualifications}
                          </p>
                        )}
                        {staff.phone && (
                          <p className="text-xs text-[#A3A3A3] flex items-center gap-1.5">
                            <Phone className="h-3 w-3 text-[#737373]" strokeWidth={1.75} />
                            <span>{staff.phone}</span>
                          </p>
                        )}
                      </div>

                      {/* Workload summary strip */}
                      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-[#262626] bg-[#262626] text-center">
                        <div className="bg-[#121212] p-2">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#737373]">Members</p>
                          <p className="text-sm font-semibold text-white tabular-nums mt-0.5">{assignedCount}</p>
                        </div>
                        <div className="bg-[#121212] p-2">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#737373]">Workouts</p>
                          <p className="text-sm font-semibold text-white tabular-nums mt-0.5">{assignedWorkoutsCount}</p>
                        </div>
                        <div className="bg-[#121212] p-2">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#737373]">Classes</p>
                          <p className="text-sm font-semibold text-white tabular-nums mt-0.5">{upcomingClassesCount}</p>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[#262626] pt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTrainer(staff)}
                        className="flex-1 h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                      >
                        Trainer Profile &amp; Load
                      </button>

                      {(staffRole === 'owner' || staffRole === 'manager' || staffPermissions.manageTrainers) && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(staff)}
                            title="Edit Trainer Profile"
                            className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] text-[#A3A3A3] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActiveStatus(staff)}
                            title={staff.active ? 'Deactivate Trainer' : 'Activate Trainer'}
                            className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] text-[#A3A3A3] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                          >
                            {staff.active ? (
                              <UserX className="h-3.5 w-3.5" strokeWidth={1.75} />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {TRAINER_PROFILES.length > 0 && (
            <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
              <div className="space-y-1">
                <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                  <span>Public Website Role Placeholders (Reference)</span>
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Sample public showcase bios displayed on the visitor website until live staff profiles are appointed.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {TRAINER_PROFILES.map((tp) => (
                  <div key={tp.id} className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-2 text-xs">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
                      {tp.sampleLabel}
                    </span>
                    <p className="text-[15px] font-semibold tracking-tight text-white">{tp.roleTitle}</p>
                    <p className="text-[#D4D4D4] font-medium">{tp.specialty}</p>
                    <p className="text-xs text-[#A3A3A3]">{tp.bio}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
        </motion.div>
      </AnimatePresence>

      {/* Trainer Profile & Workload Modal */}
      <AnimatePresence>
        {selectedTrainer && (
          <motion.div
            key="trainer-profile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setSelectedTrainer(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                <div className="flex items-center gap-3">
                  <Dumbbell className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                  <div>
                    <h3 className="text-[15px] font-semibold tracking-tight text-white">
                      {selectedTrainer.displayName}
                    </h3>
                    <p className="text-xs text-[#A3A3A3]">
                      {selectedTrainer.email} &middot; Role: <span className="text-white uppercase font-semibold">{selectedTrainer.role}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTrainer(null)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {/* Trainer Personal & Specialization Info */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626] text-xs">
                <div className="bg-[#121212] p-4 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Specialization</p>
                  <p className="font-semibold text-white">
                    {selectedTrainer.specialty || 'General Strength Coaching'}
                  </p>
                </div>
                <div className="bg-[#121212] p-4 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Qualifications &amp; Certs</p>
                  <p className="font-semibold text-white">
                    {selectedTrainer.qualifications || 'Certified Professional Trainer'}
                  </p>
                </div>
                <div className="bg-[#121212] p-4 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Contact Number</p>
                  <p className="font-semibold text-white tabular-nums">
                    {selectedTrainer.phone || 'Not provided'}
                  </p>
                </div>
              </div>

              {/* Assigned Members Section */}
              <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-[13px] font-semibold text-white flex items-center gap-2">
                      <Users className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                      <span>
                        Assigned Members ({members.filter((m) => m.assignedTrainerId === selectedTrainer.uid).length})
                      </span>
                    </h4>
                    <p className="text-xs text-[#737373]">Members managed directly by this coach.</p>
                  </div>

                  {onAssignTrainer && (
                    <div className="flex items-center gap-2">
                      <div className="w-60">
                        <CustomSelect
                          value={selectedMemberToAssign}
                          onChange={setSelectedMemberToAssign}
                          placeholder="Select member to assign..."
                          ariaLabel="Select member to assign"
                          align="right"
                          options={[
                            { value: '', label: 'Select member to assign...' },
                            ...members
                              .filter((m) => m.assignedTrainerId !== selectedTrainer.uid)
                              .map((m) => ({
                                value: m.uid,
                                label: `${m.displayName} (${m.phone || m.email})`,
                              })),
                          ]}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!selectedMemberToAssign}
                        onClick={async () => {
                          if (!selectedMemberToAssign) return;
                          await onAssignTrainer(selectedMemberToAssign, selectedTrainer.uid);
                          setSelectedMemberToAssign('');
                        }}
                        className="h-9 rounded-lg bg-[#DC2626] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                      >
                        Assign
                      </button>
                    </div>
                  )}
                </div>

                {members.filter((m) => m.assignedTrainerId === selectedTrainer.uid).length === 0 ? (
                  <p className="text-xs text-[#737373]">No members currently assigned to this trainer.</p>
                ) : (
                  <div className="space-y-2">
                    {members
                      .filter((m) => m.assignedTrainerId === selectedTrainer.uid)
                      .map((m) => (
                        <div
                          key={m.uid}
                          className="rounded-lg border border-[#262626] bg-[#161616] p-3 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-white">{m.displayName}</p>
                            <p className="text-xs text-[#A3A3A3]">
                              {m.planName} &middot; Expiry: {m.expiryDateIso || 'N/A'}
                            </p>
                          </div>
                          {onAssignTrainer && (
                            <button
                              type="button"
                              onClick={() => onAssignTrainer(m.uid, '')}
                              className="rounded-md border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FCA5A5] hover:border-[#DC2626] cursor-pointer"
                            >
                              Unassign
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Assigned Workout Plans & Class Responsibilities */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
                  <h4 className="text-[13px] font-semibold text-white flex items-center gap-2">
                    <Dumbbell className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                    <span>Assigned Workout Templates</span>
                  </h4>
                  {workoutPlans.filter((w) => w.trainerId === selectedTrainer.uid).length === 0 ? (
                    <p className="text-xs text-[#737373]">No workout plans associated with this trainer.</p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {workoutPlans
                        .filter((w) => w.trainerId === selectedTrainer.uid)
                        .map((wp) => (
                          <div key={wp.planId} className="rounded-lg border border-[#262626] bg-[#161616] p-2.5 text-xs">
                            <p className="font-semibold text-white">{wp.title}</p>
                            <p className="text-xs text-[#A3A3A3]">{wp.trainingLevel} &middot; {wp.category}</p>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
                  <h4 className="text-[13px] font-semibold text-white flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                    <span>Class Responsibilities</span>
                  </h4>
                  {scheduleSessions.filter((s) => s.trainerLabel?.toLowerCase().includes(selectedTrainer.displayName.toLowerCase())).length === 0 ? (
                    <p className="text-xs text-[#737373]">No upcoming scheduled classes assigned to this trainer.</p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {scheduleSessions
                        .filter((s) => s.trainerLabel?.toLowerCase().includes(selectedTrainer.displayName.toLowerCase()))
                        .map((cls) => (
                          <div key={cls.id} className="rounded-lg border border-[#262626] bg-[#161616] p-2.5 text-xs">
                            <p className="font-semibold text-white">{cls.className}</p>
                            <p className="text-xs text-[#A3A3A3]">{cls.day} &middot; {cls.slotLabel}</p>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setSelectedTrainer(null)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                >
                  Close Profile
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Trainer Modal */}
      <AnimatePresence>
        {editingStaff && (
          <motion.div
            key="edit-trainer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setEditingStaff(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  Edit Trainer Profile
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
              <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Display Name <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Specialty
                  </label>
                  <input
                    type="text"
                    value={editSpecialty}
                    onChange={(e) => setEditSpecialty(e.target.value)}
                    placeholder="e.g. Strength, Powerlifting, Yoga"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Qualifications
                  </label>
                  <input
                    type="text"
                    value={editQual}
                    onChange={(e) => setEditQual(e.target.value)}
                    placeholder="e.g. ACE Certified PT, CrossFit L1"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div className="pt-1">
                  <CustomCheckbox
                    id="editActiveStatus"
                    checked={editActive}
                    onChange={setEditActive}
                    label={
                      <span className="text-xs text-[#D4D4D4]">Active Employment Status</span>
                    }
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => setEditingStaff(null)}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editBusy}
                    className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                  >
                    {editBusy ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add New Trainer Modal */}
      <AnimatePresence>
        {isAddingTrainer && (
          <motion.div
            key="add-trainer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setIsAddingTrainer(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  Add New Trainer Account
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAddingTrainer(false)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
              <form onSubmit={handleCreateTrainer} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Full Name <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Email Address <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                    placeholder="rahul@gymrevolution.in"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={addPhone}
                    onChange={(e) => setAddPhone(e.target.value)}
                    placeholder="+91 98250 00000"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Specialization
                  </label>
                  <input
                    type="text"
                    value={addSpecialty}
                    onChange={(e) => setAddSpecialty(e.target.value)}
                    placeholder="e.g. Strength & Conditioning"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Qualifications / Certifications
                  </label>
                  <input
                    type="text"
                    value={addQual}
                    onChange={(e) => setAddQual(e.target.value)}
                    placeholder="e.g. ACE CPT, NASM"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => setIsAddingTrainer(false)}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addBusy}
                    className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                  >
                    {addBusy ? 'Adding...' : 'Create Trainer'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
