/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  FileText,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { GymPoliciesEditor } from '../../../../components/admin/GymPoliciesEditor';
import { DEFAULT_GYM_LEGAL_CONTENT } from '../../../../data/legalDocuments';
import {
  DEFAULT_CROWD_CONFIG,
  DEFAULT_MANAGER_PERMISSIONS,
  FLOOR_LEAD_MANAGER_PERMISSIONS,
  FULL_MANAGER_PERMISSIONS,
  PERMISSION_TOGGLE_DEFINITIONS,
} from '../../../../lib/permissions';
import {
  CrowdManagementConfig,
  StaffPermissionSet,
  StaffRoleRecord,
} from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffSettingsAndTeamSectionProps extends StaffPortalSharedProps {
  managerPermissionsConfig: StaffPermissionSet;
  legalDocData: {
    documentVersion: string;
    gymRulesText: string;
    liabilityWaiverText: string;
    healthDeclarationText: string;
  };
  onSaveManagerPermissions: (next: StaffPermissionSet) => Promise<void>;
  onSaveCrowdSettings: (next: Omit<CrowdManagementConfig, 'settingId' | 'updatedBy'>) => Promise<void>;
  onCreateInvitation: (fullName: string, email: string, role: 'manager' | 'receptionist' | 'trainer') => Promise<void>;
  onRevokeInvitation: (inviteId: string) => Promise<void>;
  onUpdateStaffRoleAccount: (
    row: StaffRoleRecord,
    updates: Partial<
      Pick<StaffRoleRecord, 'role' | 'active' | 'displayName' | 'specialty' | 'qualifications' | 'phone'>
    >
  ) => Promise<void>;
  onSaveLegalSettings: (payload: {
    documentVersion: string;
    gymRulesText: string;
    liabilityWaiverText: string;
    healthDeclarationText: string;
  }) => Promise<void>;
}

export const StaffSettingsAndTeamSection: React.FC<StaffSettingsAndTeamSectionProps> = ({
  staffRole,
  staffPermissions,
  staffRoles,
  invitations,
  crowdConfig,
  managerPermissionsConfig,
  legalDocData,
  onSaveManagerPermissions,
  onSaveCrowdSettings,
  onCreateInvitation,
  onRevokeInvitation,
  onUpdateStaffRoleAccount,
  onSaveLegalSettings,
}) => {
  const isOwner = staffRole === 'owner';

  const [tab, setTab] = useState<'team' | 'permissions' | 'crowd' | 'policies' | 'legal'>(
    staffPermissions.manageStaff
      ? 'team'
      : isOwner
      ? 'permissions'
      : staffPermissions.manageCrowdSettings
      ? 'crowd'
      : 'policies'
  );

  // Keep active settings tab valid whenever role or Owner-configured manager permissions change
  useEffect(() => {
    const allowed: ('team' | 'permissions' | 'crowd' | 'policies' | 'legal')[] = [];
    if (staffPermissions.manageStaff) allowed.push('team');
    if (isOwner) allowed.push('permissions');
    if (staffPermissions.manageCrowdSettings) allowed.push('crowd');
    if (staffPermissions.manageSettings) allowed.push('policies');
    if (isOwner) allowed.push('legal');
    if (allowed.length > 0 && !allowed.includes(tab)) {
      setTab(allowed[0]);
    }
  }, [tab, isOwner, staffPermissions.manageStaff, staffPermissions.manageCrowdSettings, staffPermissions.manageSettings]);

  // Staff Invitation Form
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'receptionist' | 'trainer'>('trainer');
  const [inviteBusy, setInviteBusy] = useState(false);

  // Manager Permissions Form (Owner only)
  const [draftManagerPerms, setDraftManagerPerms] = useState<StaffPermissionSet>(
    managerPermissionsConfig
  );
  const [permBusy, setPermBusy] = useState(false);
  const [permSaved, setPermSaved] = useState('');

  useEffect(() => {
    setDraftManagerPerms(managerPermissionsConfig);
  }, [managerPermissionsConfig]);

  // Crowd Settings Form
  const [safeCap, setSafeCap] = useState(crowdConfig.safeCapacity);
  const [warnPct, setWarnPct] = useState(crowdConfig.warningThresholdPercent);
  const [critPct, setCritPct] = useState(crowdConfig.criticalThresholdPercent);
  const [strengthCap, setStrengthCap] = useState(crowdConfig.zoneCapacities.strengthFloor);
  const [cardioCap, setCardioCap] = useState(crowdConfig.zoneCapacities.cardioZone);
  const [turfCap, setTurfCap] = useState(crowdConfig.zoneCapacities.functionalTurf);
  const [studioCap, setStudioCap] = useState(crowdConfig.zoneCapacities.groupStudio);
  const [crowdBusy, setCrowdBusy] = useState(false);

  useEffect(() => {
    setSafeCap(crowdConfig.safeCapacity);
    setWarnPct(crowdConfig.warningThresholdPercent);
    setCritPct(crowdConfig.criticalThresholdPercent);
    setStrengthCap(crowdConfig.zoneCapacities.strengthFloor);
    setCardioCap(crowdConfig.zoneCapacities.cardioZone);
    setTurfCap(crowdConfig.zoneCapacities.functionalTurf);
    setStudioCap(crowdConfig.zoneCapacities.groupStudio);
  }, [crowdConfig]);

  // Legal Settings Form (Owner only)
  const [docVer, setDocVer] = useState(legalDocData.documentVersion || DEFAULT_GYM_LEGAL_CONTENT.documentVersion);
  const [rulesTxt, setRulesTxt] = useState(legalDocData.gymRulesText || DEFAULT_GYM_LEGAL_CONTENT.gymRulesText);
  const [waiverTxt, setWaiverTxt] = useState(legalDocData.liabilityWaiverText || DEFAULT_GYM_LEGAL_CONTENT.liabilityWaiverText);
  const [healthTxt, setHealthTxt] = useState(legalDocData.healthDeclarationText || DEFAULT_GYM_LEGAL_CONTENT.healthDeclarationText);
  const [legalBusy, setLegalBusy] = useState(false);

  useEffect(() => {
    setDocVer(legalDocData.documentVersion || DEFAULT_GYM_LEGAL_CONTENT.documentVersion);
    setRulesTxt(legalDocData.gymRulesText || DEFAULT_GYM_LEGAL_CONTENT.gymRulesText);
    setWaiverTxt(legalDocData.liabilityWaiverText || DEFAULT_GYM_LEGAL_CONTENT.liabilityWaiverText);
    setHealthTxt(legalDocData.healthDeclarationText || DEFAULT_GYM_LEGAL_CONTENT.healthDeclarationText);
  }, [legalDocData]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;
    setInviteBusy(true);
    try {
      await onCreateInvitation(inviteName.trim(), inviteEmail.trim().toLowerCase(), inviteRole);
      setInviteName('');
      setInviteEmail('');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleSavePerms = async () => {
    setPermBusy(true);
    setPermSaved('');
    try {
      await onSaveManagerPermissions(draftManagerPerms);
      setPermSaved('Manager permissions updated across portal & database security rules.');
    } finally {
      setPermBusy(false);
    }
  };

  const handleSaveCrowd = async (e: React.FormEvent) => {
    e.preventDefault();
    setCrowdBusy(true);
    try {
      await onSaveCrowdSettings({
        safeCapacity: Math.max(10, Number(safeCap) || 80),
        warningThresholdPercent: Math.min(95, Math.max(40, Number(warnPct) || 75)),
        criticalThresholdPercent: Math.min(100, Math.max(50, Number(critPct) || 90)),
        zoneCapacities: {
          strengthFloor: Math.max(5, Number(strengthCap) || 35),
          cardioZone: Math.max(5, Number(cardioCap) || 20),
          functionalTurf: Math.max(5, Number(turfCap) || 15),
          groupStudio: Math.max(5, Number(studioCap) || 20),
        },
      });
    } finally {
      setCrowdBusy(false);
    }
  };

  const handleSaveLegal = async (e: React.FormEvent) => {
    e.preventDefault();
    setLegalBusy(true);
    try {
      await onSaveLegalSettings({
        documentVersion: docVer.trim(),
        gymRulesText: rulesTxt.trim(),
        liabilityWaiverText: waiverTxt.trim(),
        healthDeclarationText: healthTxt.trim(),
      });
    } finally {
      setLegalBusy(false);
    }
  };

  const permissionGroups = ['Operations', 'Financials', 'Content & Leads', 'Administration'] as const;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5">
        <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
          <Settings className="h-5 w-5 text-[#EF3340]" />
          <span>Team Access, Role Permissions &amp; Facility Settings</span>
        </h2>
        <p className="text-xs text-[#8E8E8E] mt-0.5">
          Manage staff invitations, Owner-configurable Manager controls, Crowd capacity thresholds, and official club policies.
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'team', label: 'Staff & Invitations', icon: Users, show: staffPermissions.manageStaff },
          { id: 'permissions', label: 'Manager Permissions (Owner)', icon: Shield, show: isOwner },
          { id: 'crowd', label: 'Crowd & Capacity', icon: Activity, show: staffPermissions.manageCrowdSettings },
          { id: 'policies', label: 'Gym Rules & Hours', icon: ShieldCheck, show: staffPermissions.manageSettings },
          { id: 'legal', label: 'Legal & Waivers', icon: FileText, show: isOwner },
        ]
          .filter((t) => t.show)
          .map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#E11D2E] text-white'
                    : 'border border-[#262626] bg-[#141414] text-[#A3A3A3] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
      </div>

      {/* 1. STAFF TEAM & INVITATIONS */}
      {tab === 'team' && staffPermissions.manageStaff && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSendInvite}
            className="lg:col-span-5 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4 h-fit text-xs"
          >
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#EF3340]" />
              <span>Invite Staff Member</span>
            </h3>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Staff member name"
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Google Email</label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="coach@gmail.com"
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Assigned Staff Role</label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'manager' | 'receptionist' | 'trainer')}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
              >
                <option value="trainer">Trainer (Fitness &amp; Workouts Only)</option>
                <option value="receptionist">Receptionist (Check-Ins, Payments &amp; Enquiries)</option>
                <option value="manager">Manager (Operations — Owner Configurable)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={inviteBusy}
              className="w-full h-10 rounded-lg bg-[#E11D2E] font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
            >
              {inviteBusy ? 'Issuing Invite...' : 'Send Role Invitation'}
            </button>

            {/* Pending Invites */}
            <div className="border-t border-[#1E1E1E] pt-4 space-y-2">
              <p className="font-bold uppercase tracking-wider text-[#8E8E8E]">
                Invitations ({invitations.length})
              </p>
              {invitations.length === 0 ? (
                <p className="text-[#7A7A7A]">No invitations sent yet.</p>
              ) : (
                <div className="divide-y divide-[#1C1C1C] rounded-lg border border-[#202020] bg-[#0B0B0B]">
                  {invitations.map((inv) => (
                    <div key={inv.inviteId} className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{inv.fullName}</p>
                        <p className="text-[11px] text-[#8E8E8E] truncate">
                          {inv.email} &middot; {inv.role} ({inv.status})
                        </p>
                      </div>
                      {inv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void onRevokeInvitation(inv.inviteId)}
                          className="text-[10px] font-bold uppercase text-[#FCA5A5] hover:underline shrink-0 cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </form>

          {/* Active Staff Roster */}
          <div className="lg:col-span-7 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Staff &amp; Leadership Roster ({staffRoles.length})
            </h3>
            {staffRoles.length === 0 ? (
              <p className="text-xs text-[#8E8E8E]">No staff accounts registered yet.</p>
            ) : (
              <div className="divide-y divide-[#1E1E1E] rounded-lg border border-[#202020] bg-[#0B0B0B] text-xs">
                {staffRoles.map((st) => {
                  const isTargetOwner = st.role === 'owner' || st.role === 'admin';
                  return (
                    <div key={st.uid} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white">{st.displayName}</p>
                        <p className="text-[11px] text-[#8E8E8E]">{st.email}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {(!isTargetOwner || isOwner) ? (
                          <select
                            value={st.role}
                            onChange={(e) =>
                              void onUpdateStaffRoleAccount(st, {
                                role: e.target.value as StaffRoleRecord['role'],
                              })
                            }
                            className="h-8 rounded border border-[#2C2C2C] bg-[#161616] px-2 text-[11px] font-semibold uppercase text-white"
                          >
                            {isOwner && <option value="owner">Owner</option>}
                            <option value="manager">Manager</option>
                            <option value="receptionist">Receptionist</option>
                            <option value="trainer">Trainer</option>
                          </select>
                        ) : (
                          <span className="rounded border border-[#2C2C2C] bg-[#161616] px-2.5 py-1 text-[10px] font-bold uppercase text-[#EF3340]">
                            Owner
                          </span>
                        )}

                        {!isTargetOwner && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateStaffRoleAccount(st, { active: !st.active })
                            }
                            className={`h-8 rounded border px-2.5 text-[10px] font-bold uppercase cursor-pointer ${
                              st.active
                                ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                : 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                            }`}
                          >
                            {st.active ? 'Active' : 'Disabled'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. OWNER MANAGER PERMISSIONS MATRIX */}
      {tab === 'permissions' && isOwner && (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E1E1E] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Manager Permission Controls (Owner Exclusive)
                </h3>
                <span className="rounded border border-[#2C2C2C] bg-[#181818] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#EF3340] tabular-nums">
                  {PERMISSION_TOGGLE_DEFINITIONS.filter((d) => Boolean(draftManagerPerms[d.key])).length} /{' '}
                  {PERMISSION_TOGGLE_DEFINITIONS.length} Active
                </span>
              </div>
              <p className="text-xs text-[#8E8E8E] mt-0.5">
                Configure exactly which operational, financial, and administrative powers the Manager role can access across the portal &amp; database rules.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPermSaved('');
                  setDraftManagerPerms({ ...FULL_MANAGER_PERMISSIONS });
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2C2C2C] bg-[#181818] px-3 text-xs font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
              >
                <span>Full Operations</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPermSaved('');
                  setDraftManagerPerms({ ...FLOOR_LEAD_MANAGER_PERMISSIONS });
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2C2C2C] bg-[#181818] px-3 text-xs font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
              >
                <span>Floor Lead</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPermSaved('');
                  setDraftManagerPerms({ ...DEFAULT_MANAGER_PERMISSIONS });
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2C2C2C] bg-[#181818] px-3 text-xs font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                disabled={permBusy}
                onClick={() => void handleSavePerms()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 text-xs font-semibold uppercase text-white hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{permBusy ? 'Saving...' : 'Save Manager Permissions'}</span>
              </button>
            </div>
          </div>

          {permSaved && (
            <div className="rounded-lg border border-[#164E35] bg-[#0B2218] px-4 py-2.5 text-xs text-[#6EE7B7]">
              {permSaved}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {permissionGroups.map((group) => {
              const items = PERMISSION_TOGGLE_DEFINITIONS.filter((d) => d.category === group);
              return (
                <div key={group} className="rounded-xl border border-[#202020] bg-[#0B0B0B] p-4 space-y-3">
                  <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#EF3340]">
                    {group}
                  </h4>
                  <div className="space-y-2.5">
                    {items.map((item) => {
                      const enabled = Boolean(draftManagerPerms[item.key]);
                      return (
                        <label
                          key={item.key}
                          className="flex items-start justify-between gap-3 rounded-lg border border-[#1D1D1D] bg-[#121212] p-3 cursor-pointer hover:border-[#333]"
                        >
                          <div>
                            <p className="text-xs font-semibold text-white">{item.label}</p>
                            <p className="text-[11px] text-[#8E8E8E] mt-0.5">{item.description}</p>
                          </div>
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) => {
                              setPermSaved('');
                              setDraftManagerPerms((prev) => ({
                                ...prev,
                                [item.key]: e.target.checked,
                              }));
                            }}
                            className="mt-1 h-4 w-4 accent-[#E11D2E] shrink-0"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. CROWD & CAPACITY SETTINGS */}
      {tab === 'crowd' && staffPermissions.manageCrowdSettings && (
        <form
          onSubmit={handleSaveCrowd}
          className="rounded-xl border border-[#242424] bg-[#111111] p-6 space-y-5 text-xs max-w-3xl"
        >
          <div>
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Facility Capacity &amp; Crowd Alert Thresholds
            </h3>
            <p className="text-[#8E8E8E] mt-0.5">
              Default baseline capacity is {DEFAULT_CROWD_CONFIG.safeCapacity} simultaneous floor athletes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Safe Floor Capacity</label>
              <input
                type="number"
                min={10}
                max={1000}
                value={safeCap}
                onChange={(e) => setSafeCap(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Busy Alert (%)</label>
              <input
                type="number"
                min={40}
                max={95}
                value={warnPct}
                onChange={(e) => setWarnPct(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Near Full Alert (%)</label>
              <input
                type="number"
                min={50}
                max={100}
                value={critPct}
                onChange={(e) => setCritPct(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[#1E1E1E] pt-4">
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Strength Floor</label>
              <input
                type="number"
                min={5}
                value={strengthCap}
                onChange={(e) => setStrengthCap(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Cardio Zone</label>
              <input
                type="number"
                min={5}
                value={cardioCap}
                onChange={(e) => setCardioCap(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Functional Turf</label>
              <input
                type="number"
                min={5}
                value={turfCap}
                onChange={(e) => setTurfCap(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Group Studio</label>
              <input
                type="number"
                min={5}
                value={studioCap}
                onChange={(e) => setStudioCap(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={crowdBusy}
            className="h-10 rounded-lg bg-[#E11D2E] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
          >
            {crowdBusy ? 'Saving...' : 'Save Crowd Capacity Rules'}
          </button>
        </form>
      )}

      {/* 4. FACILITY RULES & POLICIES */}
      {tab === 'policies' && staffPermissions.manageSettings && <GymPoliciesEditor />}

      {/* 5. LEGAL & WAIVER DOCUMENTS (OWNER) */}
      {tab === 'legal' && isOwner && (
        <form
          onSubmit={handleSaveLegal}
          className="rounded-xl border border-[#242424] bg-[#111111] p-6 space-y-4 text-xs max-w-4xl"
        >
          <div>
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Digital Waiver &amp; Legal Acceptance Documents
            </h3>
            <p className="text-[#8E8E8E] mt-0.5">
              Changes published here apply to member digital waiver sign-off during onboarding.
            </p>
          </div>
          <div>
            <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Document Version</label>
            <input
              type="text"
              required
              value={docVer}
              onChange={(e) => setDocVer(e.target.value)}
              className="w-48 h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Gym Rules Text</label>
            <textarea
              rows={4}
              required
              value={rulesTxt}
              onChange={(e) => setRulesTxt(e.target.value)}
              className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
            />
          </div>
          <div>
            <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Liability Waiver Text</label>
            <textarea
              rows={4}
              required
              value={waiverTxt}
              onChange={(e) => setWaiverTxt(e.target.value)}
              className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
            />
          </div>
          <div>
            <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Health Declaration Text</label>
            <textarea
              rows={3}
              required
              value={healthTxt}
              onChange={(e) => setHealthTxt(e.target.value)}
              className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
            />
          </div>
          <button
            type="submit"
            disabled={legalBusy}
            className="h-10 rounded-lg bg-[#E11D2E] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
          >
            {legalBusy ? 'Publishing...' : 'Save Legal Settings'}
          </button>
        </form>
      )}
    </div>
  );
};
