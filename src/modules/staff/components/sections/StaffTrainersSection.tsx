/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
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
}) => {
  const canViewTrainerDirectory = staffRole !== 'trainer';
  const [subTab, setSubTab] = useState<'directory' | 'workouts' | 'exercises'>(
    initialSubTab || (staffRole === 'trainer' ? 'workouts' : 'directory')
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

  const exerciseCount = gymContent.filter((c) => c.type === 'exercise').length;
  const effectiveSubTab = !canViewTrainerDirectory && subTab === 'directory' ? 'workouts' : subTab;

  return (
    <div className="space-y-6">
      {/* Switch between Exercise Studio, Workout Programming Hub & Trainer Directory */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <Dumbbell className="h-5 w-5 text-[#EF3340]" />
            <span>{canViewTrainerDirectory ? 'Trainer Management & Staff Operations' : 'Workouts & Exercise Studio'}</span>
          </h2>
          <p className="text-xs text-[#8E8E8E] mt-0.5">
            {canViewTrainerDirectory
              ? 'Manage coaching staff, member allocations, specializations, and class responsibilities.'
              : 'Build workout plans for assigned athletes, submit session coaching feedback, and manage exercise demonstrations.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canViewTrainerDirectory && (
            <button
              type="button"
              onClick={() => setSubTab('directory')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                effectiveSubTab === 'directory'
                  ? 'bg-[#E11D2E] text-white'
                  : 'border border-[#262626] bg-[#161616] text-[#A3A3A3] hover:text-white'
              }`}
            >
              Trainer Directory ({coachingStaff.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('workouts')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
              effectiveSubTab === 'workouts'
                ? 'bg-[#E11D2E] text-white'
                : 'border border-[#262626] bg-[#161616] text-[#A3A3A3] hover:text-white'
            }`}
          >
            Workout Plans Hub ({workoutPlans.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('exercises')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
              effectiveSubTab === 'exercises'
                ? 'bg-[#E11D2E] text-white'
                : 'border border-[#262626] bg-[#161616] text-[#A3A3A3] hover:text-white'
            }`}
          >
            Exercise Studio ({exerciseCount})
          </button>
        </div>
      </div>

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
        <div className="space-y-6">
          {/* Trainer Overview KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Total Trainers</p>
                <p className="font-display text-2xl font-extrabold text-white mt-1">{coachingStaff.length}</p>
              </div>
              <div className="rounded-xl bg-[#1A1A1A] p-3 text-[#EF3340]">
                <Users className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Active Trainers</p>
                <p className="font-display text-2xl font-extrabold text-emerald-400 mt-1">{activeTrainersCount}</p>
              </div>
              <div className="rounded-xl bg-[#1A1A1A] p-3 text-emerald-400">
                <UserCheck className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Inactive / On Leave</p>
                <p className="font-display text-2xl font-extrabold text-[#A3A3A3] mt-1">{inactiveTrainersCount}</p>
              </div>
              <div className="rounded-xl bg-[#1A1A1A] p-3 text-[#A3A3A3]">
                <UserX className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Assigned Members</p>
                <p className="font-display text-2xl font-extrabold text-[#EF3340] mt-1">{totalAssignedMembersCount}</p>
              </div>
              <div className="rounded-xl bg-[#1A1A1A] p-3 text-[#EF3340]">
                <Dumbbell className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Search, Filter & Add Trainer Bar */}
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search trainers by name, email or specialty..."
                className="w-full sm:w-80 h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-xs text-white placeholder-[#6E6E6E] focus:border-[#E11D2E]"
              />
              <div className="flex items-center gap-1.5 bg-[#090909] border border-[#262626] rounded-lg p-1">
                {(['all', 'active', 'inactive'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#E11D2E] text-white'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {(staffRole === 'owner' || staffRole === 'manager' || staffPermissions.manageTrainers) && (
              <button
                type="button"
                onClick={() => setIsAddingTrainer(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#E11D2E] px-4 py-2.5 text-xs font-bold uppercase text-white hover:bg-[#DC2626] cursor-pointer shadow-lg shadow-red-950/40"
              >
                <Plus className="h-4 w-4" />
                <span>Add New Trainer</span>
              </button>
            )}
          </div>

          {/* Trainer Directory Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCoachingStaff.length === 0 ? (
              <div className="col-span-full rounded-xl border border-[#242424] bg-[#111111] p-12 text-center text-[#8E8E8E]">
                <Users className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm font-semibold uppercase">No trainers found matching your search.</p>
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
                    className="rounded-xl border border-[#242424] bg-[#111111] p-5 flex flex-col justify-between space-y-4 hover:border-[#383838] transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-base font-bold uppercase text-white">
                            {staff.displayName}
                          </p>
                          <p className="text-[11px] text-[#8E8E8E] flex items-center gap-1 mt-0.5">
                            <Mail className="h-3 w-3 text-[#EF3340]" />
                            <span>{staff.email}</span>
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              staff.active
                                ? 'border border-emerald-900 bg-emerald-950/60 text-emerald-400'
                                : 'border border-zinc-800 bg-zinc-900 text-[#8E8E8E]'
                            }`}
                          >
                            {staff.active ? 'Active' : 'Inactive'}
                          </span>
                          <span className="rounded border border-[#2C2C2C] bg-[#161616] px-2 py-0.5 text-[9px] font-bold uppercase text-[#EF3340]">
                            {staff.role}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 text-xs text-[#D4D4D4]">
                        <p>
                          <strong className="text-[#8E8E8E]">Specialty:</strong>{' '}
                          {staff.specialty || 'General Floor & Strength'}
                        </p>
                        {staff.qualifications && (
                          <p className="text-[11px] text-[#9E9E9E]">
                            <strong className="text-[#7A7A7A]">Certs:</strong> {staff.qualifications}
                          </p>
                        )}
                        {staff.phone && (
                          <p className="text-[11px] text-[#9E9E9E] flex items-center gap-1">
                            <Phone className="h-3 w-3 text-[#EF3340]" />
                            <span>{staff.phone}</span>
                          </p>
                        )}
                      </div>

                      {/* Workload summary chips */}
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#1E1E1E] text-center">
                        <div className="rounded-lg bg-[#090909] p-2 border border-[#1C1C1C]">
                          <p className="text-[10px] text-[#8E8E8E] uppercase">Members</p>
                          <p className="font-display text-sm font-bold text-white mt-0.5">{assignedCount}</p>
                        </div>
                        <div className="rounded-lg bg-[#090909] p-2 border border-[#1C1C1C]">
                          <p className="text-[10px] text-[#8E8E8E] uppercase">Workouts</p>
                          <p className="font-display text-sm font-bold text-white mt-0.5">{assignedWorkoutsCount}</p>
                        </div>
                        <div className="rounded-lg bg-[#090909] p-2 border border-[#1C1C1C]">
                          <p className="text-[10px] text-[#8E8E8E] uppercase">Classes</p>
                          <p className="font-display text-sm font-bold text-white mt-0.5">{upcomingClassesCount}</p>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[#1C1C1C] pt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTrainer(staff)}
                        className="flex-1 rounded-lg border border-[#2C2C2C] bg-[#181818] py-2 text-xs font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
                      >
                        Trainer Profile &amp; Load
                      </button>

                      {(staffRole === 'owner' || staffRole === 'manager' || staffPermissions.manageTrainers) && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(staff)}
                            title="Edit Trainer Profile"
                            className="p-2 rounded-lg border border-[#2C2C2C] bg-[#181818] text-white hover:border-[#E11D2E] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#EF3340]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActiveStatus(staff)}
                            title={staff.active ? 'Deactivate Trainer' : 'Activate Trainer'}
                            className="p-2 rounded-lg border border-[#2C2C2C] bg-[#181818] text-white hover:border-[#E11D2E] cursor-pointer"
                          >
                            {staff.active ? (
                              <UserX className="h-3.5 w-3.5 text-amber-400" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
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

          {/* Public Website Role Placeholders Reference */}
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <Award className="h-4 w-4 text-[#EF3340]" />
                <span>Public Website Role Placeholders (Reference)</span>
              </h3>
              <p className="text-xs text-[#8E8E8E] mt-0.5">
                Sample public showcase bios displayed on the visitor website until live staff profiles are appointed.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {TRAINER_PROFILES.map((tp) => (
                <div key={tp.id} className="rounded-xl border border-[#202020] bg-[#0B0B0B] p-4 space-y-2 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                    {tp.sampleLabel}
                  </span>
                  <p className="font-display text-base font-bold uppercase text-white">{tp.roleTitle}</p>
                  <p className="text-[#EF3340] font-semibold">{tp.specialty}</p>
                  <p className="text-[11px] text-[#9E9E9E]">{tp.bio}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Trainer Profile & Workload Modal */}
      {selectedTrainer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#202020] pb-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-[#1C1C1C] p-3 text-[#EF3340] border border-[#2C2C2C]">
                  <Dumbbell className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold uppercase text-white">
                    {selectedTrainer.displayName}
                  </h3>
                  <p className="text-xs text-[#8E8E8E]">
                    {selectedTrainer.email} &middot; Role: <strong className="text-white uppercase">{selectedTrainer.role}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTrainer(null)}
                className="text-[#8E8E8E] hover:text-white cursor-pointer"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            {/* Trainer Personal & Specialization Info */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl border border-[#202020] bg-[#090909] p-4 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Specialization</p>
                <p className="font-semibold text-white text-sm">
                  {selectedTrainer.specialty || 'General Strength Coaching'}
                </p>
              </div>
              <div className="rounded-xl border border-[#202020] bg-[#090909] p-4 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Qualifications &amp; Certs</p>
                <p className="font-semibold text-white text-sm">
                  {selectedTrainer.qualifications || 'Certified Professional Trainer'}
                </p>
              </div>
              <div className="rounded-xl border border-[#202020] bg-[#090909] p-4 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">Contact Number</p>
                <p className="font-semibold text-white text-sm">
                  {selectedTrainer.phone || 'Not provided'}
                </p>
              </div>
            </div>

            {/* Assigned Members Section */}
            <div className="rounded-xl border border-[#202020] bg-[#090909] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-sm font-bold uppercase text-white flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#EF3340]" />
                    <span>Assigned Members (</span>
                    <span>
                      {members.filter((m) => m.assignedTrainerId === selectedTrainer.uid).length}
                    </span>
                    <span>)</span>
                  </h4>
                  <p className="text-[11px] text-[#8E8E8E]">Members managed directly by this coach.</p>
                </div>

                {onAssignTrainer && (
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedMemberToAssign}
                      onChange={(e) => setSelectedMemberToAssign(e.target.value)}
                      className="h-9 rounded-lg border border-[#262626] bg-[#161616] px-3 text-xs text-white"
                    >
                      <option value="">Select member to assign...</option>
                      {members
                        .filter((m) => m.assignedTrainerId !== selectedTrainer.uid)
                        .map((m) => (
                          <option key={m.uid} value={m.uid}>
                            {m.displayName} ({m.phone || m.email})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedMemberToAssign}
                      onClick={async () => {
                        if (!selectedMemberToAssign) return;
                        await onAssignTrainer(selectedMemberToAssign, selectedTrainer.uid);
                        setSelectedMemberToAssign('');
                      }}
                      className="h-9 rounded-lg bg-[#E11D2E] px-3 text-xs font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50 cursor-pointer"
                    >
                      Assign
                    </button>
                  </div>
                )}
              </div>

              {members.filter((m) => m.assignedTrainerId === selectedTrainer.uid).length === 0 ? (
                <p className="text-xs text-[#7A7A7A] py-2">No members currently assigned to this trainer.</p>
              ) : (
                <div className="space-y-2">
                  {members
                    .filter((m) => m.assignedTrainerId === selectedTrainer.uid)
                    .map((m) => (
                      <div
                        key={m.uid}
                        className="rounded-lg border border-[#202020] bg-[#111111] p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-white uppercase">{m.displayName}</p>
                          <p className="text-[11px] text-[#8E8E8E]">
                            {m.planName} &middot; Expiry: {m.expiryDateIso || 'N/A'}
                          </p>
                        </div>
                        {onAssignTrainer && (
                          <button
                            type="button"
                            onClick={() => onAssignTrainer(m.uid, '')}
                            className="rounded border border-[#2C2C2C] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#EF3340] hover:border-[#E11D2E] cursor-pointer"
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
              <div className="rounded-xl border border-[#202020] bg-[#090909] p-4 space-y-3">
                <h4 className="font-display text-sm font-bold uppercase text-white flex items-center gap-2">
                  <Dumbbell className="h-4 w-4 text-[#EF3340]" />
                  <span>Assigned Workout Templates</span>
                </h4>
                {workoutPlans.filter((w) => w.trainerId === selectedTrainer.uid).length === 0 ? (
                  <p className="text-xs text-[#7A7A7A]">No workout plans associated with this trainer.</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {workoutPlans
                      .filter((w) => w.trainerId === selectedTrainer.uid)
                      .map((wp) => (
                        <div key={wp.planId} className="rounded-lg border border-[#202020] bg-[#111111] p-2.5 text-xs">
                          <p className="font-bold text-white">{wp.title}</p>
                          <p className="text-[10px] text-[#8E8E8E]">{wp.trainingLevel} &middot; {wp.category}</p>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#202020] bg-[#090909] p-4 space-y-3">
                <h4 className="font-display text-sm font-bold uppercase text-white flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#EF3340]" />
                  <span>Class Responsibilities</span>
                </h4>
                {scheduleSessions.filter((s) => s.trainerLabel?.toLowerCase().includes(selectedTrainer.displayName.toLowerCase())).length === 0 ? (
                  <p className="text-xs text-[#7A7A7A]">No upcoming scheduled classes assigned to this trainer.</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {scheduleSessions
                      .filter((s) => s.trainerLabel?.toLowerCase().includes(selectedTrainer.displayName.toLowerCase()))
                      .map((cls) => (
                        <div key={cls.id} className="rounded-lg border border-[#202020] bg-[#111111] p-2.5 text-xs">
                          <p className="font-bold text-white">{cls.className}</p>
                          <p className="text-[10px] text-[#8E8E8E]">{cls.day} &middot; {cls.slotLabel}</p>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#202020]">
              <button
                type="button"
                onClick={() => setSelectedTrainer(null)}
                className="h-10 rounded-lg bg-[#222222] px-6 text-xs font-semibold uppercase text-white hover:bg-[#333333] cursor-pointer"
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Trainer Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Edit Trainer Profile
              </h3>
              <button type="button" onClick={() => setEditingStaff(null)} className="text-[#8E8E8E] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Specialty</label>
                <input
                  type="text"
                  value={editSpecialty}
                  onChange={(e) => setEditSpecialty(e.target.value)}
                  placeholder="e.g. Strength, Powerlifting, Yoga"
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Qualifications</label>
                <input
                  type="text"
                  value={editQual}
                  onChange={(e) => setEditQual(e.target.value)}
                  placeholder="e.g. ACE Certified PT, CrossFit L1"
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="editActiveStatus"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="h-4 w-4 rounded border-[#262626] bg-[#090909] text-[#E11D2E]"
                />
                <label htmlFor="editActiveStatus" className="font-semibold uppercase text-[#D4D4D4]">
                  Active Employment Status
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#202020]">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="h-9 rounded-lg bg-[#E11D2E] px-4 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {editBusy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Trainer Modal */}
      {isAddingTrainer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Add New Trainer Account
              </h3>
              <button type="button" onClick={() => setIsAddingTrainer(false)} className="text-[#8E8E8E] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTrainer} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  placeholder="rahul@gymrevolution.in"
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={addPhone}
                  onChange={(e) => setAddPhone(e.target.value)}
                  placeholder="+91 98250 00000"
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Specialization</label>
                <input
                  type="text"
                  value={addSpecialty}
                  onChange={(e) => setAddSpecialty(e.target.value)}
                  placeholder="e.g. Strength & Conditioning"
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Qualifications / Certifications</label>
                <input
                  type="text"
                  value={addQual}
                  onChange={(e) => setAddQual(e.target.value)}
                  placeholder="e.g. ACE CPT, NASM"
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#202020]">
                <button
                  type="button"
                  onClick={() => setIsAddingTrainer(false)}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addBusy}
                  className="h-9 rounded-lg bg-[#E11D2E] px-4 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {addBusy ? 'Adding...' : 'Create Trainer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
