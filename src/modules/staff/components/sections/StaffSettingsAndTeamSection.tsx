/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  GitBranch,
  Globe,
  History,
  ImagePlus,
  Mail,
  MapPin,
  Phone,
  Plus,
  QrCode,
  RotateCcw,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Smartphone,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { GymPoliciesEditor } from '../../../../components/admin/GymPoliciesEditor';
import { PaymentReceivingQrDisplay } from '../../../../components/shared/PaymentReceivingQrDisplay';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { DEFAULT_GYM_LEGAL_CONTENT } from '../../../../data/legalDocuments';
import {
  BRANCH_MIGRATION_CONSIDERATIONS,
  DEFAULT_BUSINESS_PROFILE,
  DEFAULT_PRIMARY_BRANCH,
  DEFAULT_SYSTEM_PREFERENCES,
  computeLegacyUnassignedSummary,
} from '../../../../lib/businessSettingsUtils';
import {
  buildUpiPaymentUri,
  DEFAULT_UPI_PAYMENT_SETTINGS,
  fetchOwnerUpiConfig,
  isUpiCheckoutEnabled,
  isValidUpiId,
  resolveEffectivePaymentQrMode,
  saveOwnerUpiConfig,
} from '../../../../lib/paymentService';
import { deleteWebsiteCloudMedia, uploadWebsiteImageToCloud } from '../../../../lib/videoMedia';
import {
  DEFAULT_CROWD_CONFIG,
  DEFAULT_MANAGER_PERMISSIONS,
  FLOOR_LEAD_MANAGER_PERMISSIONS,
  FULL_MANAGER_PERMISSIONS,
  PERMISSION_TOGGLE_DEFINITIONS,
} from '../../../../lib/permissions';
import {
  BusinessProfileSettings,
  CrowdManagementConfig,
  GymBranchRecord,
  PaymentQrDisplayMode,
  SettingsAuditEntry,
  StaffPermissionSet,
  StaffRoleRecord,
  SystemPreferencesConfig,
  UpiPaymentSettings,
} from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';
import { OwnerGlobalSettingsPanel } from './OwnerGlobalSettingsPanel';

export interface StaffSettingsAndTeamSectionProps extends StaffPortalSharedProps {
  managerPermissionsConfig: StaffPermissionSet;
  systemConfigData: SystemPreferencesConfig;
  branchesList: GymBranchRecord[];
  legalDocData: {
    documentVersion: string;
    gymRulesText: string;
    liabilityWaiverText: string;
    healthDeclarationText: string;
  };
  onSaveManagerPermissions: (next: StaffPermissionSet) => Promise<void>;
  onSaveCrowdSettings: (
    next: Omit<CrowdManagementConfig, 'settingId' | 'updatedBy'>
  ) => Promise<void>;
  onCreateInvitation: (
    fullName: string,
    email: string,
    role: 'manager' | 'receptionist' | 'trainer'
  ) => Promise<void>;
  onRevokeInvitation: (inviteId: string) => Promise<void>;
  onUpdateStaffRoleAccount: (
    row: StaffRoleRecord,
    updates: Partial<
      Pick<
        StaffRoleRecord,
        'role' | 'active' | 'displayName' | 'specialty' | 'qualifications' | 'phone'
      >
    >
  ) => Promise<void>;
  onSaveLegalSettings: (payload: {
    documentVersion: string;
    gymRulesText: string;
    liabilityWaiverText: string;
    healthDeclarationText: string;
  }) => Promise<void>;
  onSaveSystemConfig: (
    next: SystemPreferencesConfig,
    auditSummary?: string,
    auditSection?: SettingsAuditEntry['section']
  ) => Promise<void>;
  onSaveLifecycleConfig: (input: {
    timezone: string;
    expiringSoonDays: number;
    reminderIntervalsDays: number[];
  }) => Promise<void>;
  onSaveBranch: (
    branch: Partial<GymBranchRecord> & {
      name: string;
      address: string;
      phone: string;
    }
  ) => Promise<void>;
  onToggleBranchStatus: (branch: GymBranchRecord) => Promise<void>;
  onAssignBranchManager: (branchId: string, managerUid: string) => Promise<void>;
  onRecordSettingsAudit: (
    section: SettingsAuditEntry['section'],
    summary: string
  ) => Promise<void>;
  initialTab?: SettingsTabKey;
  allowedTabs?: SettingsTabKey[];
  renderMembershipPlansTab?: () => React.ReactNode;
}

export type SettingsTabKey =
  | 'global_settings'
  | 'profile'
  | 'hours'
  | 'plans'
  | 'upi_settings'
  | 'policies'
  | 'attendance_capacity'
  | 'staff_permissions'
  | 'branches'
  | 'system';

async function convertLogoFileToCompactDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/png');
        resolve(
          dataUrl.length <= 100000 ? dataUrl : canvas.toDataURL('image/jpeg', 0.82)
        );
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export const StaffSettingsAndTeamSection: React.FC<StaffSettingsAndTeamSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  members,
  orders,
  attendanceRecords,
  scheduleSessions,
  staffRoles,
  invitations,
  crowdConfig,
  managerPermissionsConfig,
  systemConfigData,
  branchesList,
  legalDocData,
  onSaveManagerPermissions,
  onSaveCrowdSettings,
  onCreateInvitation,
  onRevokeInvitation,
  onUpdateStaffRoleAccount,
  onSaveLegalSettings,
  onSaveSystemConfig,
  onSaveLifecycleConfig,
  onSaveBranch,
  onToggleBranchStatus,
  onAssignBranchManager,
  onRecordSettingsAudit,
  onNavigateSection,
  onSetStatus,
  onSetError,
  initialTab,
  allowedTabs,
  renderMembershipPlansTab,
}) => {
  const isOwner = staffRole === 'owner';
  const {
    policies,
    businessProfile,
    upiConfig: liveUpiConfig,
    isProfileLiveFromFirestore,
    isUpiLiveFromFirestore,
    saveBusinessProfile,
  } = useGymPolicies();

  const canManageBusinessAndPolicies = isOwner || staffPermissions.manageSettings;
  const canManageMembershipPlans =
    Boolean(renderMembershipPlansTab) &&
    (isOwner || staffPermissions.viewMemberships || staffPermissions.manageMemberships);
  const canManageAttendanceAndCapacity =
    isOwner || staffPermissions.manageSettings || staffPermissions.manageCrowdSettings;
  const canManageStaffAndPermissions =
    isOwner || staffPermissions.manageStaff || staffPermissions.manageSettings;

  const isTabAllowedByProp = (key: SettingsTabKey) => {
    if (!allowedTabs || allowedTabs.length === 0) return true;
    if (allowedTabs.includes(key)) return true;
    if (
      allowedTabs.includes('system') &&
      (key === 'attendance_capacity' || key === 'staff_permissions')
    ) {
      return true;
    }
    return false;
  };

  const resolveInitialTab = (): SettingsTabKey => {
    if (initialTab === 'system') return 'attendance_capacity';
    if (initialTab === 'upi_settings' && !isOwner) return 'profile';
    if (initialTab === 'global_settings' && !isOwner) return 'profile';
    if (initialTab && isTabAllowedByProp(initialTab)) return initialTab;
    if (isOwner && isTabAllowedByProp('global_settings')) return 'global_settings';
    if (canManageBusinessAndPolicies && isTabAllowedByProp('profile')) return 'profile';
    if (canManageAttendanceAndCapacity && isTabAllowedByProp('attendance_capacity'))
      return 'attendance_capacity';
    if (canManageStaffAndPermissions && isTabAllowedByProp('staff_permissions'))
      return 'staff_permissions';
    return 'branches';
  };

  const [tab, setTab] = useState<SettingsTabKey>(resolveInitialTab);
  const [showMigrationDiagnostics, setShowMigrationDiagnostics] = useState(false);

  useEffect(() => {
    if (initialTab === 'upi_settings' && isOwner && isTabAllowedByProp('upi_settings')) {
      setTab('upi_settings');
    } else if (initialTab === 'plans' && canManageMembershipPlans && isTabAllowedByProp('plans')) {
      setTab('plans');
    }
  }, [initialTab, isOwner, canManageMembershipPlans]);

  useEffect(() => {
    const allowed: SettingsTabKey[] = [];
    if (isOwner && isTabAllowedByProp('global_settings')) {
      allowed.push('global_settings');
    }
    if (canManageBusinessAndPolicies) {
      if (isTabAllowedByProp('profile')) allowed.push('profile');
      if (isTabAllowedByProp('hours')) allowed.push('hours');
    }
    if (canManageMembershipPlans && isTabAllowedByProp('plans')) {
      allowed.push('plans');
    }
    if (isOwner && isTabAllowedByProp('upi_settings')) {
      allowed.push('upi_settings');
    }
    if (canManageBusinessAndPolicies && isTabAllowedByProp('policies')) {
      allowed.push('policies');
    }
    if (canManageAttendanceAndCapacity && isTabAllowedByProp('attendance_capacity')) {
      allowed.push('attendance_capacity');
    }
    if (canManageStaffAndPermissions && isTabAllowedByProp('staff_permissions')) {
      allowed.push('staff_permissions');
    }
    if ((isOwner || staffPermissions.manageSettings) && isTabAllowedByProp('branches')) {
      allowed.push('branches');
    }
    if (allowed.length > 0 && !allowed.includes(tab)) {
      setTab(allowed[0]);
    }
  }, [
    tab,
    isOwner,
    canManageBusinessAndPolicies,
    canManageMembershipPlans,
    canManageAttendanceAndCapacity,
    canManageStaffAndPermissions,
    staffPermissions.manageSettings,
    allowedTabs,
  ]);

  // 1. Business Profile State
  const [profileDraft, setProfileDraft] = useState<BusinessProfileSettings>(businessProfile);
  const [profileBusy, setProfileBusy] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setProfileDraft(businessProfile);
  }, [businessProfile]);

  // 2b. Owner Direct UPI & Payment Receiving QR Configuration State
  const [upiDraft, setUpiDraft] = useState<UpiPaymentSettings>(liveUpiConfig || DEFAULT_UPI_PAYMENT_SETTINGS);
  const [upiDirty, setUpiDirty] = useState(false);
  const [upiBusy, setUpiBusy] = useState(false);
  const [qrUploading, setQrUploading] = useState(false);
  const [qrUploadPct, setQrUploadPct] = useState(0);
  const [savedQrStoragePath, setSavedQrStoragePath] = useState<string>(
    liveUpiConfig?.paymentQrStoragePath || ''
  );
  const paymentQrInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!upiDirty) {
      setUpiDraft(liveUpiConfig);
      setSavedQrStoragePath(liveUpiConfig.paymentQrStoragePath || '');
    }
  }, [liveUpiConfig, upiDirty]);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    fetchOwnerUpiConfig()
      .then((cfg) => {
        if (active && !upiDirty) {
          setUpiDraft(cfg);
          setSavedQrStoragePath(cfg.paymentQrStoragePath || '');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOwner]);

  const upiPreviewUri = useMemo(() => {
    if (!isValidUpiId(upiDraft.upiId)) return '';
    return buildUpiPaymentUri({
      upiId: upiDraft.upiId,
      beneficiaryName: upiDraft.beneficiaryName || businessProfile.gymName || 'GYM REVOLUTION',
      amountInr: 1000,
      transactionRef: 'GRSAMPLE1000',
      description: upiDraft.description || 'GYM REVOLUTION Membership',
    });
  }, [upiDraft.upiId, upiDraft.beneficiaryName, upiDraft.description, businessProfile.gymName]);

  const effectiveDraftQrMode = resolveEffectivePaymentQrMode(upiDraft);

  // 3b. Legal Settings State (Owner only inside Policies tab)
  const [docVer, setDocVer] = useState(
    legalDocData.documentVersion || DEFAULT_GYM_LEGAL_CONTENT.documentVersion
  );
  const [rulesTxt, setRulesTxt] = useState(
    legalDocData.gymRulesText || DEFAULT_GYM_LEGAL_CONTENT.gymRulesText
  );
  const [waiverTxt, setWaiverTxt] = useState(
    legalDocData.liabilityWaiverText || DEFAULT_GYM_LEGAL_CONTENT.liabilityWaiverText
  );
  const [healthTxt, setHealthTxt] = useState(
    legalDocData.healthDeclarationText || DEFAULT_GYM_LEGAL_CONTENT.healthDeclarationText
  );
  const [legalBusy, setLegalBusy] = useState(false);

  useEffect(() => {
    setDocVer(legalDocData.documentVersion || DEFAULT_GYM_LEGAL_CONTENT.documentVersion);
    setRulesTxt(legalDocData.gymRulesText || DEFAULT_GYM_LEGAL_CONTENT.gymRulesText);
    setWaiverTxt(
      legalDocData.liabilityWaiverText || DEFAULT_GYM_LEGAL_CONTENT.liabilityWaiverText
    );
    setHealthTxt(
      legalDocData.healthDeclarationText || DEFAULT_GYM_LEGAL_CONTENT.healthDeclarationText
    );
  }, [legalDocData]);

  // 4. System Preferences State
  const [sysDraft, setSysDraft] = useState<SystemPreferencesConfig>(systemConfigData);
  const [intervalsInput, setIntervalsInput] = useState(
    (systemConfigData.expiryReminders.reminderIntervalsDays || [7, 3, 0]).join(', ')
  );
  const [sysBusy, setSysBusy] = useState(false);

  useEffect(() => {
    setSysDraft(systemConfigData);
    setIntervalsInput(
      (systemConfigData.expiryReminders.reminderIntervalsDays || [7, 3, 0]).join(', ')
    );
  }, [systemConfigData]);

  // Crowd Capacity Form
  const [safeCap, setSafeCap] = useState(crowdConfig.safeCapacity);
  const [warnPct, setWarnPct] = useState(crowdConfig.warningThresholdPercent);
  const [critPct, setCritPct] = useState(crowdConfig.criticalThresholdPercent);
  const [crowdBusy, setCrowdBusy] = useState(false);

  useEffect(() => {
    setSafeCap(crowdConfig.safeCapacity);
    setWarnPct(crowdConfig.warningThresholdPercent);
    setCritPct(crowdConfig.criticalThresholdPercent);
  }, [crowdConfig]);

  // Manager Permissions Matrix (Owner only)
  const [draftManagerPerms, setDraftManagerPerms] = useState<StaffPermissionSet>(
    managerPermissionsConfig
  );
  const [permBusy, setPermBusy] = useState(false);
  const [permSaved, setPermSaved] = useState('');

  useEffect(() => {
    setDraftManagerPerms(managerPermissionsConfig);
  }, [managerPermissionsConfig]);

  // Staff Invite Form
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'receptionist' | 'trainer'>('trainer');
  const [inviteBusy, setInviteBusy] = useState(false);

  // 5. Branch Management Modal / State
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<GymBranchRecord | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchEmail, setBranchEmail] = useState('');
  const [branchHoursSummary, setBranchHoursSummary] = useState('');
  const [branchManagerUid, setBranchManagerUid] = useState('');
  const [branchIsPrimary, setBranchIsPrimary] = useState(false);
  const [branchBusy, setBranchBusy] = useState(false);

  const effectiveBranches = useMemo(
    () => (branchesList.length > 0 ? branchesList : [DEFAULT_PRIMARY_BRANCH]),
    [branchesList]
  );

  const branchSummaryStats = useMemo(() => {
    const active = effectiveBranches.filter((b) => b.status === 'active').length;
    const inactive = effectiveBranches.filter((b) => b.status === 'inactive').length;
    const assignedManagers = effectiveBranches.filter((b) => Boolean(b.managerUid)).length;
    return {
      total: effectiveBranches.length,
      active,
      inactive,
      assignedManagers,
    };
  }, [effectiveBranches]);

  const legacyUnassigned = useMemo(
    () =>
      computeLegacyUnassignedSummary({
        members,
        orders,
        attendanceRecords,
        scheduleSessions,
        staffRoles,
      }),
    [members, orders, attendanceRecords, scheduleSessions, staffRoles]
  );

  const eligibleBranchManagers = useMemo(
    () =>
      staffRoles.filter(
        (s) => s.active && (s.role === 'owner' || s.role === 'admin' || s.role === 'manager')
      ),
    [staffRoles]
  );

  const openCreateBranchModal = () => {
    setEditingBranch(null);
    setBranchName('');
    setBranchCode(`GR-BR-${String(effectiveBranches.length + 1).padStart(2, '0')}`);
    setBranchAddress('');
    setBranchPhone(businessProfile.contactNumber);
    setBranchEmail(businessProfile.email);
    setBranchHoursSummary('Mon–Sat 6:00 AM – 11:00 PM | Sun 7:00 AM – 2:00 PM');
    setBranchManagerUid('');
    setBranchIsPrimary(false);
    setBranchModalOpen(true);
  };

  const openEditBranchModal = (b: GymBranchRecord) => {
    setEditingBranch(b);
    setBranchName(b.name);
    setBranchCode(b.code || '');
    setBranchAddress(b.address);
    setBranchPhone(b.phone);
    setBranchEmail(b.email || '');
    setBranchHoursSummary(b.operatingHoursSummary);
    setBranchManagerUid(b.managerUid || '');
    setBranchIsPrimary(Boolean(b.isPrimary));
    setBranchModalOpen(true);
  };

  const handleSaveBusinessProfileForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileDraft.gymName.trim() || !profileDraft.contactNumber.trim() || !profileDraft.address.trim()) {
      onSetError('Gym name, contact number, and gym address are required.');
      return;
    }
    setProfileBusy(true);
    try {
      await saveBusinessProfile(profileDraft, currentStaffUid, currentStaffName);
      await onRecordSettingsAudit(
        'business_profile',
        `Updated gym business profile (${profileDraft.gymName.trim()}, ${profileDraft.contactNumber.trim()})`
      );
      onSetStatus('Business profile published across website header, footer, and contact pages.');
    } catch {
      onSetError('Unable to save business profile. Check your staff permissions.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handlePaymentQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isOwner) {
      onSetError('Only the Club Owner can upload the Payment Receiving QR code.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      onSetError('Please select a valid image file (PNG, JPG, or WebP) for the payment QR.');
      return;
    }
    setQrUploading(true);
    setQrUploadPct(0);
    const prevDraftStoragePath = upiDraft.paymentQrStoragePath || '';
    try {
      const uploaded = await uploadWebsiteImageToCloud(file, {
        maxWidth: 1000,
        onProgress: (pct) => setQrUploadPct(pct),
      });
      if (uploaded.mediaUrl.startsWith('data:')) {
        onSetError('Please sign in with your Owner account to upload the QR image live across the website.');
        return;
      }
      // If replacing a previous unsaved temp upload, delete it right away.
      if (
        prevDraftStoragePath &&
        prevDraftStoragePath !== savedQrStoragePath &&
        prevDraftStoragePath !== uploaded.storagePath
      ) {
        void deleteWebsiteCloudMedia(prevDraftStoragePath).catch(() => {});
      }
      setUpiDirty(true);
      setUpiDraft((prev) => ({
        ...prev,
        qrDisplayMode: 'uploaded',
        paymentQrImageUrl: uploaded.mediaUrl,
        paymentQrStoragePath: uploaded.storagePath,
      }));
      onSetStatus(
        'Payment receiving QR uploaded. Click "Save Payment QR Settings" to publish it live across the entire website.'
      );
    } catch (err: any) {
      onSetError(err?.message || 'Unable to upload payment receiving QR image.');
    } finally {
      setQrUploading(false);
      setQrUploadPct(0);
      if (paymentQrInputRef.current) paymentQrInputRef.current.value = '';
    }
  };

  const handleClearPaymentQrToBlank = () => {
    const currentDraftPath = upiDraft.paymentQrStoragePath || '';
    if (currentDraftPath && currentDraftPath !== savedQrStoragePath) {
      void deleteWebsiteCloudMedia(currentDraftPath).catch(() => {});
    }
    setUpiDirty(true);
    setUpiDraft((prev) => ({
      ...prev,
      qrDisplayMode: 'blank',
      paymentQrImageUrl: '',
      paymentQrStoragePath: '',
    }));
    onSetStatus('Cleared to blank reserved QR space. Click Save to apply live across the website.');
  };

  const handleSaveUpiSettingsForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      onSetError('Only the Club Owner can configure Direct UPI & Payment QR settings.');
      return;
    }
    setUpiBusy(true);
    const oldSavedPath = savedQrStoragePath;
    try {
      const saved = await saveOwnerUpiConfig({
        enabled: upiDraft.enabled,
        upiId: upiDraft.upiId,
        beneficiaryName: upiDraft.beneficiaryName,
        description: upiDraft.description,
        qrDisplayMode: upiDraft.qrDisplayMode || 'blank',
        paymentQrImageUrl: upiDraft.paymentQrImageUrl || '',
        paymentQrStoragePath: upiDraft.paymentQrStoragePath || '',
        paymentQrLabel: upiDraft.paymentQrLabel || '',
        updatedBy: currentStaffUid,
        updatedByName: currentStaffName,
      });
      if (oldSavedPath && oldSavedPath !== (saved.paymentQrStoragePath || '')) {
        void deleteWebsiteCloudMedia(oldSavedPath).catch(() => {});
      }
      setSavedQrStoragePath(saved.paymentQrStoragePath || '');
      setUpiDraft(saved);
      setUpiDirty(false);
      const modeLabel =
        saved.qrDisplayMode === 'uploaded'
          ? 'Uploaded QR'
          : saved.qrDisplayMode === 'dynamic'
          ? 'Dynamic UPI QR'
          : 'Blank Reserved Space';
      await onRecordSettingsAudit(
        'upi_settings',
        `${saved.enabled ? 'Enabled' : 'Disabled'} Direct UPI/QR (${modeLabel} · ${saved.upiId || 'No UPI ID'} · ${saved.beneficiaryName})`
      );
      onSetStatus(
        saved.enabled
          ? `Payment QR settings published live across the entire website (${modeLabel}).`
          : `Payment QR settings saved (${modeLabel}; online UPI/QR checkout currently disabled).`
      );
    } catch (err: any) {
      onSetError(err?.message || 'Unable to save Direct UPI & Payment QR settings.');
    } finally {
      setUpiBusy(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compactUrl = await convertLogoFileToCompactDataUrl(file);
      setProfileDraft((prev) => ({ ...prev, logoUrl: compactUrl }));
      onSetStatus('Logo loaded into Business Profile editor. Click Save Business Profile to publish.');
    } catch {
      onSetError('Unable to process the selected logo image.');
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSaveSystemPrefsForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedIntervals = intervalsInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 60)
      .slice(0, 8);

    const nextConfig: SystemPreferencesConfig = {
      ...sysDraft,
      expiryReminders: {
        ...sysDraft.expiryReminders,
        reminderIntervalsDays: parsedIntervals.length > 0 ? parsedIntervals : [7, 3, 0],
      },
    };

    setSysBusy(true);
    try {
      await onSaveSystemConfig(
        nextConfig,
        'Updated attendance, QR check-in, expiry reminder, notification, and staff access rules',
        'system_preferences'
      );
      await onSaveLifecycleConfig({
        timezone: nextConfig.expiryReminders.timezone,
        expiringSoonDays: nextConfig.expiryReminders.expiringSoonDays,
        reminderIntervalsDays: nextConfig.expiryReminders.reminderIntervalsDays,
      });
    } finally {
      setSysBusy(false);
    }
  };

  const handleSaveBranchForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      onSetError('Only the Owner can add or edit branches.');
      return;
    }
    if (!branchName.trim() || !branchAddress.trim() || !branchPhone.trim()) {
      onSetError('Branch name, address, and contact phone are required.');
      return;
    }
    const selectedMgr = staffRoles.find((s) => s.uid === branchManagerUid);
    setBranchBusy(true);
    try {
      await onSaveBranch({
        ...(editingBranch || {}),
        branchId: editingBranch?.branchId,
        name: branchName.trim(),
        code: branchCode.trim() || undefined,
        address: branchAddress.trim(),
        phone: branchPhone.trim(),
        email: branchEmail.trim() || undefined,
        operatingHoursSummary:
          branchHoursSummary.trim() || 'Mon–Sat 6:00 AM – 11:00 PM | Sun 7:00 AM – 2:00 PM',
        managerUid: branchManagerUid || undefined,
        managerName: selectedMgr?.displayName || undefined,
        status: editingBranch?.status || 'active',
        isPrimary: branchIsPrimary,
      });
      setBranchModalOpen(false);
    } finally {
      setBranchBusy(false);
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
      await onRecordSettingsAudit(
        'legal',
        `Published digital waiver & legal terms (${docVer.trim()})`
      );
    } finally {
      setLegalBusy(false);
    }
  };

  const handleSavePerms = async () => {
    setPermBusy(true);
    setPermSaved('');
    try {
      await onSaveManagerPermissions(draftManagerPerms);
      await onRecordSettingsAudit(
        'permissions',
        'Updated Manager role permission controls'
      );
      setPermSaved('Manager permissions updated across portal & database security rules.');
    } finally {
      setPermBusy(false);
    }
  };

  const handleSaveCrowd = async (e: React.FormEvent) => {
    e.preventDefault();
    setCrowdBusy(true);
    try {
      const totalCap = Math.max(10, Number(safeCap) || 80);
      const strength = Math.max(5, Math.round(totalCap * 0.4));
      const cardio = Math.max(5, Math.round(totalCap * 0.25));
      const turf = Math.max(5, Math.round(totalCap * 0.15));
      const studio = Math.max(5, totalCap - strength - cardio - turf);
      await onSaveCrowdSettings({
        safeCapacity: totalCap,
        warningThresholdPercent: Math.min(95, Math.max(40, Number(warnPct) || 75)),
        criticalThresholdPercent: Math.min(100, Math.max(50, Number(critPct) || 90)),
        zoneCapacities: {
          strengthFloor: strength,
          cardioZone: cardio,
          functionalTurf: turf,
          groupStudio: studio,
        },
      });
      await onRecordSettingsAudit(
        'system_preferences',
        `Updated floor capacity limit to ${totalCap} athletes`
      );
    } finally {
      setCrowdBusy(false);
    }
  };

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

  const permissionGroups = ['Operations', 'Financials', 'Content & Leads', 'Administration'] as const;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#EF4444]" />
            <span>Business Settings Hub</span>
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-0.5">
            One organized home for Business Profile, Opening Hours, Membership Plans, Gym Policies, Attendance &amp; Capacity, and Staff Permissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`rounded-lg border px-3 py-1 font-bold uppercase tracking-wider ${
              systemConfigData.multiBranchEnabled
                ? 'border-[#DC2626]/60 bg-[#1B0A0C] text-[#FCA5A5]'
                : 'border-[#065F46] bg-[#062E22] text-[#34D399]'
            }`}
          >
            {systemConfigData.multiBranchEnabled
              ? `Multi-Branch Active (${branchSummaryStats.active} Active)`
              : 'Single-Gym Mode'}
          </span>
        </div>
      </div>

      {/* Consolidated Settings Section Tabs (Grouped by Category) */}
      <div className="space-y-3 rounded-xl border border-[#303030] bg-[#181818] p-4">
        {[
          {
            group: 'Owner Global Config',
            items: [
              {
                id: 'global_settings' as SettingsTabKey,
                label: 'Global Theme & Site Config',
                icon: Globe,
                show: isOwner && isTabAllowedByProp('global_settings'),
              },
            ],
          },
          {
            group: 'General',
            items: [
              {
                id: 'profile' as SettingsTabKey,
                label: 'Business Profile',
                icon: Building2,
                show: canManageBusinessAndPolicies && isTabAllowedByProp('profile'),
              },
              {
                id: 'hours' as SettingsTabKey,
                label: 'Opening Hours',
                icon: Clock,
                show: canManageBusinessAndPolicies && isTabAllowedByProp('hours'),
              },
            ],
          },
          {
            group: 'Memberships & Plans',
            items: [
              {
                id: 'plans' as SettingsTabKey,
                label: 'Membership Plans',
                icon: CreditCard,
                show: canManageMembershipPlans && isTabAllowedByProp('plans'),
              },
            ],
          },
          {
            group: 'Payments',
            items: [
              {
                id: 'upi_settings' as SettingsTabKey,
                label: 'Direct UPI Settings',
                icon: Smartphone,
                show: isOwner && isTabAllowedByProp('upi_settings'),
              },
            ],
          },
          {
            group: 'Gym Operations',
            items: [
              {
                id: 'attendance_capacity' as SettingsTabKey,
                label: 'Attendance & Capacity',
                icon: Sliders,
                show: canManageAttendanceAndCapacity && isTabAllowedByProp('attendance_capacity'),
              },
            ],
          },
          {
            group: 'Policies',
            items: [
              {
                id: 'policies' as SettingsTabKey,
                label: 'Gym Policies',
                icon: ShieldCheck,
                show: canManageBusinessAndPolicies && isTabAllowedByProp('policies'),
              },
            ],
          },
          {
            group: 'Team & Permissions',
            items: [
              {
                id: 'staff_permissions' as SettingsTabKey,
                label: 'Staff & Permissions',
                icon: Users,
                show: canManageStaffAndPermissions && isTabAllowedByProp('staff_permissions'),
              },
              {
                id: 'branches' as SettingsTabKey,
                label: 'Multi-Branch',
                icon: GitBranch,
                show: (isOwner || staffPermissions.manageSettings) && isTabAllowedByProp('branches'),
              },
            ],
          },
        ]
          .map((g) => ({ ...g, items: g.items.filter((t) => t.show) }))
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <div key={g.group} className="flex flex-wrap items-center gap-2">
              <span className="min-w-[138px] text-[10px] font-bold uppercase tracking-wider text-[#737373]">
                {g.group}
              </span>
              <div className="flex flex-wrap gap-2">
                {g.items.map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                        tab === t.id
                          ? 'bg-[#DC2626] text-white'
                          : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
      </div>

      {/* TAB 0: OWNER GLOBAL SETTINGS & WEBSITE THEME ENGINE */}
      {tab === 'global_settings' && isOwner && (
        <OwnerGlobalSettingsPanel
          onNavigateSection={onNavigateSection}
          onSetStatus={onSetStatus}
          onSetError={onSetError}
          onRecordSettingsAudit={onRecordSettingsAudit}
        />
      )}

      {/* TAB 1: BUSINESS PROFILE */}
      {tab === 'profile' && canManageBusinessAndPolicies && (
        <form
          onSubmit={handleSaveBusinessProfileForm}
          className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 sm:p-7 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#303030] pb-4">
            <div>
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Gym Business Profile
              </h3>
              <p className="text-xs text-[#A3A3A3] mt-1">
                Synchronizes live across the public Header, Footer, Contact page, and Maps directions.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-lg border px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${
                  isProfileLiveFromFirestore
                    ? 'border-[#065F46] bg-[#062E22] text-[#34D399]'
                    : 'border-[#303030] bg-[#171717] text-[#B8B8B8]'
                }`}
              >
                {isProfileLiveFromFirestore ? 'Live Firestore Profile' : 'Default Club Profile'}
              </span>
              <button
                type="button"
                onClick={() => setProfileDraft({ ...DEFAULT_BUSINESS_PROFILE })}
                className="inline-flex items-center gap-1 rounded-lg border border-[#303030] bg-[#101010] px-3 py-1.5 text-[11px] font-semibold uppercase text-[#B8B8B8] hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Brand Logo + Core Name */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Gym Logo Preview
              </p>
              <div className="flex items-center gap-3">
                <div className="h-20 w-20 rounded-xl border border-[#303030] bg-[#181818] flex items-center justify-center overflow-hidden p-1 shrink-0">
                  {profileDraft.logoUrl ? (
                    <img
                      src={profileDraft.logoUrl}
                      alt={`${profileDraft.gymName} Logo`}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <Building2 className="h-6 w-6 text-[#666]" />
                  )}
                </div>
                <div className="space-y-2 flex-1">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#171717] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[#EF4444]" />
                    <span>Upload Logo</span>
                  </button>
                  <p className="text-[10px] text-[#A3A3A3]">
                    PNG/JPG resized automatically for fast header loading.
                  </p>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                  Or Logo Image URL
                </label>
                <input
                  type="text"
                  value={profileDraft.logoUrl}
                  onChange={(e) => setProfileDraft({ ...profileDraft, logoUrl: e.target.value })}
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Gym Business Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={profileDraft.gymName}
                  onChange={(e) => setProfileDraft({ ...profileDraft, gymName: e.target.value })}
                  className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Brand Tagline / City Label
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={profileDraft.tagline}
                  onChange={(e) => setProfileDraft({ ...profileDraft, tagline: e.target.value })}
                  className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Business Contact Number *
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={profileDraft.contactNumber}
                  onChange={(e) =>
                    setProfileDraft({ ...profileDraft, contactNumber: e.target.value })
                  }
                  className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  WhatsApp Enquiries Number
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={profileDraft.whatsappNumber || ''}
                  onChange={(e) =>
                    setProfileDraft({ ...profileDraft, whatsappNumber: e.target.value })
                  }
                  className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Business Email Address *
                </label>
                <input
                  type="email"
                  required
                  maxLength={160}
                  value={profileDraft.email}
                  onChange={(e) => setProfileDraft({ ...profileDraft, email: e.target.value })}
                  className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Website URL
                </label>
                <input
                  type="url"
                  maxLength={240}
                  value={profileDraft.websiteUrl || ''}
                  onChange={(e) => setProfileDraft({ ...profileDraft, websiteUrl: e.target.value })}
                  className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border-t border-[#303030] pt-5">
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Primary Gym Address *
              </label>
              <textarea
                rows={3}
                required
                maxLength={400}
                value={profileDraft.address}
                onChange={(e) => setProfileDraft({ ...profileDraft, address: e.target.value })}
                className="w-full rounded-xl border border-[#303030] bg-[#101010] p-3 text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Business Description *
              </label>
              <textarea
                rows={3}
                required
                maxLength={800}
                value={profileDraft.description}
                onChange={(e) => setProfileDraft({ ...profileDraft, description: e.target.value })}
                className="w-full rounded-xl border border-[#303030] bg-[#101010] p-3 text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Address Landmark Badge
              </label>
              <input
                type="text"
                maxLength={180}
                value={profileDraft.addressLandmark || ''}
                onChange={(e) =>
                  setProfileDraft({ ...profileDraft, addressLandmark: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Google Maps Directions Link
              </label>
              <input
                type="url"
                maxLength={400}
                value={profileDraft.googleMapsUrl || ''}
                onChange={(e) =>
                  setProfileDraft({ ...profileDraft, googleMapsUrl: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Instagram Handle
              </label>
              <input
                type="text"
                maxLength={80}
                value={profileDraft.instagramHandle || ''}
                onChange={(e) =>
                  setProfileDraft({ ...profileDraft, instagramHandle: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Instagram Profile URL
              </label>
              <input
                type="url"
                maxLength={240}
                value={profileDraft.instagramUrl || ''}
                onChange={(e) =>
                  setProfileDraft({ ...profileDraft, instagramUrl: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Facebook Page URL
              </label>
              <input
                type="url"
                maxLength={240}
                value={profileDraft.facebookUrl || ''}
                onChange={(e) => setProfileDraft({ ...profileDraft, facebookUrl: e.target.value })}
                className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#303030] pt-4">
            <p className="text-[11px] text-[#A3A3A3]">
              {businessProfile.updatedAtIso
                ? `Last updated by ${businessProfile.updatedByName || 'Owner'} on ${new Date(
                    businessProfile.updatedAtIso
                  ).toLocaleString()}`
                : 'Using official GYM REVOLUTION baseline profile.'}
            </p>
            <button
              type="submit"
              disabled={profileBusy}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#DC2626] px-6 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{profileBusy ? 'Saving Profile...' : 'Save Business Profile'}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: OPERATING HOURS */}
      {tab === 'hours' && canManageBusinessAndPolicies && (
        <GymPoliciesEditor
          mode="hours"
          onSavedAudit={(sec, summary) => onRecordSettingsAudit(sec, summary)}
        />
      )}

      {/* TAB 3: MEMBERSHIP PLANS (Live Catalog Editor) */}
      {tab === 'plans' && canManageMembershipPlans && renderMembershipPlansTab && (
        <div>{renderMembershipPlansTab()}</div>
      )}

      {/* TAB 3B: OWNER DIRECT UPI & PAYMENT RECEIVING QR SETTINGS */}
      {tab === 'upi_settings' && isOwner && (
        <form
          onSubmit={handleSaveUpiSettingsForm}
          className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 sm:p-7 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#303030] pb-4">
            <div>
              <h3 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-[#EF4444]" />
                <span>Direct UPI &amp; Payment Receiving QR (Owner Only)</span>
              </h3>
              <p className="text-xs text-[#A3A3A3] mt-1">
                Leave a blank reserved QR slot, upload your gym&apos;s real receiving QR image, or generate a dynamic UPI QR. Any saved change syncs live across Checkout, Pending Payment, and Reception Desk.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isUpiLiveFromFirestore && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E3A5F] bg-[#0B1929] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#60A5FA]">
                  <Globe className="h-3 w-3" />
                  <span>Synced Live Across Entire Website</span>
                </span>
              )}
              <span
                className={`rounded-lg border px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${
                  isUpiCheckoutEnabled(upiDraft)
                    ? 'border-[#065F46] bg-[#062E22] text-[#34D399]'
                    : 'border-[#303030] bg-[#171717] text-[#B8B8B8]'
                }`}
              >
                {isUpiCheckoutEnabled(upiDraft)
                  ? 'Online UPI/QR Active'
                  : 'Online UPI/QR Disabled'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4 text-xs">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#303030] bg-[#101010] p-4 cursor-pointer">
                <div>
                  <p className="font-semibold text-white">Enable Online Direct UPI / QR Payments</p>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                    Allows members to pay via your uploaded Payment QR image or Business UPI ID before staff verification.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={upiDraft.enabled}
                  onChange={(e) => {
                    setUpiDirty(true);
                    setUpiDraft((prev) => ({ ...prev, enabled: e.target.checked }));
                  }}
                  className="h-4 w-4 accent-[#DC2626] shrink-0"
                />
              </label>

              {/* 3-Mode Selector for Payment Receiving QR */}
              <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold uppercase text-[#B8B8B8]">
                    Payment Receiving QR Display Mode
                  </p>
                  <span className="text-[10px] font-mono uppercase text-[#A3A3A3]">
                    Active: {effectiveDraftQrMode}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'blank' as PaymentQrDisplayMode,
                        title: 'Blank Space',
                        desc: 'Leave empty slot ready to update later',
                      },
                      {
                        id: 'uploaded' as PaymentQrDisplayMode,
                        title: 'Upload Receiving QR',
                        desc: 'Use your bank / merchant QR image',
                      },
                      {
                        id: 'dynamic' as PaymentQrDisplayMode,
                        title: 'Dynamic UPI QR',
                        desc: 'Auto-generate from Business UPI ID',
                      },
                    ] as const
                  ).map((opt) => {
                    const selected = (upiDraft.qrDisplayMode || 'blank') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setUpiDirty(true);
                          setUpiDraft((prev) => ({ ...prev, qrDisplayMode: opt.id }));
                        }}
                        className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#DC2626] bg-[#1B0B0C] text-white'
                            : 'border-[#303030] bg-[#161618] text-[#B8B8B8] hover:border-[#52525B]'
                        }`}
                      >
                        <p className="font-bold text-[11px] uppercase tracking-wider">{opt.title}</p>
                        <p className="text-[10px] text-[#A3A3A3] mt-0.5 leading-snug">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Upload / Replace / Clear QR Image Controls */}
                <div className="border-t border-[#26262A] pt-3 flex flex-wrap items-center gap-2.5">
                  <input
                    ref={paymentQrInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handlePaymentQrUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={qrUploading}
                    onClick={() => paymentQrInputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3.5 text-[11px] font-bold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {qrUploading
                        ? `Uploading ${qrUploadPct}%...`
                        : upiDraft.paymentQrImageUrl
                        ? 'Replace QR Image'
                        : 'Upload Payment QR Image'}
                    </span>
                  </button>

                  {(upiDraft.paymentQrImageUrl || upiDraft.qrDisplayMode !== 'blank') && (
                    <button
                      type="button"
                      disabled={qrUploading}
                      onClick={handleClearPaymentQrToBlank}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#3F3F46] bg-[#18181B] hover:border-[#EF4444] px-3 text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D8] hover:text-white cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#EF4444]" />
                      <span>Clear to Blank Space</span>
                    </button>
                  )}

                  <span className="text-[10px] text-[#8E8E93]">
                    PNG, JPG, or WebP · Uploaded securely to cloud media
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold uppercase text-[#B8B8B8]">
                    Business UPI ID (VPA){' '}
                    {upiDraft.qrDisplayMode === 'dynamic' ? '*' : '(Optional if QR uploaded)'}
                  </label>
                  {upiDraft.upiId.trim() && (
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        isValidUpiId(upiDraft.upiId) ? 'text-[#34D399]' : 'text-[#FCA5A5]'
                      }`}
                    >
                      {isValidUpiId(upiDraft.upiId) ? 'Valid UPI ID' : 'Use format name@bank'}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={100}
                  value={upiDraft.upiId}
                  onChange={(e) => {
                    setUpiDirty(true);
                    setUpiDraft((prev) => ({ ...prev, upiId: e.target.value }));
                  }}
                  placeholder="gymrevolution@icici"
                  className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 font-mono text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Registered Beneficiary Name *
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={upiDraft.beneficiaryName}
                    onChange={(e) => {
                      setUpiDirty(true);
                      setUpiDraft((prev) => ({ ...prev, beneficiaryName: e.target.value }));
                    }}
                    placeholder="GYM REVOLUTION FITNESS"
                    className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    QR Caption Label (Sitewide)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={upiDraft.paymentQrLabel || ''}
                    onChange={(e) => {
                      setUpiDirty(true);
                      setUpiDraft((prev) => ({ ...prev, paymentQrLabel: e.target.value }));
                    }}
                    placeholder="Scan to pay GYM REVOLUTION"
                    className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Business Payment Description
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={upiDraft.description}
                  onChange={(e) => {
                    setUpiDirty(true);
                    setUpiDraft((prev) => ({ ...prev, description: e.target.value }));
                  }}
                  placeholder="GYM REVOLUTION Membership Fee"
                  className="h-10 w-full rounded-xl border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#303030] pt-4">
                <p className="text-[11px] text-[#A3A3A3]">
                  {upiDirty
                    ? 'Unsaved changes — click Save to publish live across the entire website.'
                    : upiDraft.updatedAtIso
                    ? `Last updated by ${upiDraft.updatedByName || 'Owner'} on ${new Date(
                        upiDraft.updatedAtIso
                      ).toLocaleString()}`
                    : 'Stored securely in Firebase gymSettings/upiConfig.'}
                </p>
                <button
                  type="submit"
                  disabled={upiBusy || qrUploading}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#DC2626] px-6 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{upiBusy ? 'Publishing Live...' : 'Save Payment QR Settings'}</span>
                </button>
              </div>
            </div>

            {/* Live Sitewide Payment QR Preview */}
            <div className="lg:col-span-5 rounded-2xl border border-[#303030] bg-[#101010] p-5 space-y-4 text-center">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                <span className="flex items-center gap-1.5 text-white">
                  <QrCode className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>Live Payment QR Preview</span>
                </span>
                <span className="uppercase">
                  {effectiveDraftQrMode === 'uploaded'
                    ? 'Uploaded QR'
                    : effectiveDraftQrMode === 'dynamic'
                    ? 'Sample ₹1,000'
                    : 'Blank Slot'}
                </span>
              </div>

              <div className="flex justify-center">
                <PaymentReceivingQrDisplay
                  upiConfig={upiDraft}
                  amountInr={1000}
                  transactionRef="GRSAMPLE1000"
                  size="md"
                  onEditClick={
                    effectiveDraftQrMode === 'blank'
                      ? () => paymentQrInputRef.current?.click()
                      : undefined
                  }
                  editLabel="Upload QR"
                />
              </div>

              <div className="rounded-xl border border-[#303030] bg-[#181818] p-3 text-left text-[11px] space-y-1">
                <p className="text-[#A3A3A3]">
                  Mode:{' '}
                  <span className="font-semibold text-white uppercase">
                    {effectiveDraftQrMode === 'uploaded'
                      ? 'Uploaded Receiving QR Image'
                      : effectiveDraftQrMode === 'dynamic'
                      ? 'Dynamic UPI QR Code'
                      : 'Blank Reserved Space'}
                  </span>
                </p>
                <p className="text-[#A3A3A3]">
                  Payee:{' '}
                  <span className="font-semibold text-white">
                    {upiDraft.beneficiaryName || 'GYM REVOLUTION'}
                  </span>
                </p>
                <p className="text-[#A3A3A3]">
                  UPI ID:{' '}
                  <span className="font-mono text-white">{upiDraft.upiId || 'Not configured'}</span>
                </p>
                {effectiveDraftQrMode === 'dynamic' && upiPreviewUri && (
                  <p className="font-mono text-[10px] text-[#A3A3A3] break-all pt-1">
                    {upiPreviewUri}
                  </p>
                )}
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 4: GYM POLICIES & LEGAL WAIVER */}
      {tab === 'policies' && canManageBusinessAndPolicies && (
        <div className="space-y-6">
          <GymPoliciesEditor
            mode="policies"
            onSavedAudit={(sec, summary) => onRecordSettingsAudit(sec, summary)}
          />

          {isOwner && (
            <form
              onSubmit={handleSaveLegal}
              className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs"
            >
              <div className="border-b border-[#303030] pb-4">
                <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#EF4444]" />
                  <span>Digital Waiver &amp; Legal Acceptance Documents (Owner Only)</span>
                </h3>
                <p className="text-[#A3A3A3] mt-0.5">
                  Published legal terms apply during member onboarding waiver acceptance.
                </p>
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Document Version
                </label>
                <input
                  type="text"
                  required
                  value={docVer}
                  onChange={(e) => setDocVer(e.target.value)}
                  className="w-48 h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Gym Rules Agreement Text
                </label>
                <textarea
                  rows={3}
                  required
                  value={rulesTxt}
                  onChange={(e) => setRulesTxt(e.target.value)}
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Liability Waiver Text
                </label>
                <textarea
                  rows={3}
                  required
                  value={waiverTxt}
                  onChange={(e) => setWaiverTxt(e.target.value)}
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Health Declaration Text
                </label>
                <textarea
                  rows={3}
                  required
                  value={healthTxt}
                  onChange={(e) => setHealthTxt(e.target.value)}
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>
              <button
                type="submit"
                disabled={legalBusy}
                className="h-10 rounded-lg bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {legalBusy ? 'Publishing...' : 'Save Legal Waiver Terms'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 5: ATTENDANCE & CAPACITY */}
      {tab === 'attendance_capacity' && canManageAttendanceAndCapacity && (
        <div className="space-y-6">
          {/* Quick Opening Hours Snapshot */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-semibold text-white">
                Current Club Schedule: Mon–Sat {policies.operatingHours.monday} · Sun {policies.operatingHours.sunday}
              </p>
              <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                Used alongside capacity alerts across Staff Attendance and Member Check-In.
              </p>
            </div>
            {canManageBusinessAndPolicies && isTabAllowedByProp('hours') && (
              <button
                type="button"
                onClick={() => setTab('hours')}
                className="rounded-lg border border-[#303030] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
              >
                Edit Opening Hours
              </button>
            )}
          </div>

          {/* Core System Rules Form */}
          {(isOwner || staffPermissions.manageSettings) && (
            <form
              onSubmit={handleSaveSystemPrefsForm}
              className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-6 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#303030] pb-4">
                <div>
                  <h3 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
                    <QrCode className="h-5 w-5 text-[#EF4444]" />
                    <span>Attendance, QR &amp; Expiry Reminder Settings</span>
                  </h3>
                  <p className="text-[#A3A3A3] mt-1">
                    Restricted to Owners and authorized Managers. Not accessible to ordinary members.
                  </p>
                </div>
                {canManageMembershipPlans && isTabAllowedByProp('plans') && (
                  <button
                    type="button"
                    onClick={() => setTab('plans')}
                    className="h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                  >
                    Open Membership Plans
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Attendance Rules */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="font-display text-sm font-bold uppercase text-[#EF4444]">
                    Attendance Rules
                  </p>
                  {[
                    {
                      key: 'requireActiveMembership' as const,
                      label: 'Require active membership for floor check-in',
                    },
                    {
                      key: 'preventDuplicateCheckIn' as const,
                      label: 'Prevent duplicate member check-ins in same window',
                    },
                    {
                      key: 'allowManualCorrections' as const,
                      label: 'Allow authorized reception/manager corrections',
                    },
                    {
                      key: 'trackMemberDepartures' as const,
                      label: 'Track departure checkout timestamps for occupancy',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#1B1B1B] bg-[#181818] px-3 py-2 cursor-pointer"
                    >
                      <span className="text-white">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={sysDraft.attendanceRules[item.key]}
                        onChange={(e) =>
                          setSysDraft((prev) => ({
                            ...prev,
                            attendanceRules: {
                              ...prev.attendanceRules,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                    </label>
                  ))}
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                      Duplicate Check-In Guard Window (Hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={sysDraft.attendanceRules.duplicateWindowHours}
                      onChange={(e) =>
                        setSysDraft((prev) => ({
                          ...prev,
                          attendanceRules: {
                            ...prev.attendanceRules,
                            duplicateWindowHours: Number(e.target.value) || 12,
                          },
                        }))
                      }
                      className="h-9 w-36 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white tabular-nums"
                    />
                  </div>
                </div>

                {/* QR Check-In Preferences */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="font-display text-sm font-bold uppercase text-[#EF4444]">
                    QR Check-In Settings
                  </p>
                  {[
                    {
                      key: 'qrEnabled' as const,
                      label: 'Enable Reception Desk QR scanning',
                    },
                    {
                      key: 'requireLocationVerification' as const,
                      label: 'Request on-premise location verification during QR check-in',
                    },
                    {
                      key: 'allowReceptionFallback' as const,
                      label: 'Allow front-desk manual fallback when member device lacks camera',
                    },
                    {
                      key: 'allowMemberSelfCheckout' as const,
                      label: 'Allow members to mark departure from their dashboard',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#1B1B1B] bg-[#181818] px-3 py-2 cursor-pointer"
                    >
                      <span className="text-white">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={sysDraft.qrCheckIn[item.key]}
                        onChange={(e) =>
                          setSysDraft((prev) => ({
                            ...prev,
                            qrCheckIn: {
                              ...prev.qrCheckIn,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                    </label>
                  ))}
                </div>

                {/* Expiry Reminder Settings */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="font-display text-sm font-bold uppercase text-[#EF4444]">
                    Membership Expiry &amp; Reminder Rules
                  </p>
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-[#1B1B1B] bg-[#181818] px-3 py-2 cursor-pointer">
                    <span className="text-white">
                      Automatically emit renewal reminders &amp; expiring-soon flags
                    </span>
                    <input
                      type="checkbox"
                      checked={sysDraft.expiryReminders.enabled}
                      onChange={(e) =>
                        setSysDraft((prev) => ({
                          ...prev,
                          expiryReminders: {
                            ...prev.expiryReminders,
                            enabled: e.target.checked,
                          },
                        }))
                      }
                      className="h-4 w-4 accent-[#DC2626]"
                    />
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                        Club Timezone
                      </label>
                      <input
                        type="text"
                        value={sysDraft.expiryReminders.timezone}
                        onChange={(e) =>
                          setSysDraft((prev) => ({
                            ...prev,
                            expiryReminders: {
                              ...prev.expiryReminders,
                              timezone: e.target.value,
                            },
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-[#303030] bg-[#181818] px-3 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                        Expiring Soon Window (Days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={sysDraft.expiryReminders.expiringSoonDays}
                        onChange={(e) =>
                          setSysDraft((prev) => ({
                            ...prev,
                            expiryReminders: {
                              ...prev.expiryReminders,
                              expiringSoonDays: Number(e.target.value) || 7,
                            },
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-[#303030] bg-[#181818] px-3 text-white tabular-nums"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                      Reminder Trigger Offsets (Days before expiry, comma separated)
                    </label>
                    <input
                      type="text"
                      value={intervalsInput}
                      onChange={(e) => setIntervalsInput(e.target.value)}
                      placeholder="7, 3, 0"
                      className="h-9 w-full rounded-lg border border-[#303030] bg-[#181818] px-3 text-white font-mono"
                    />
                  </div>
                </div>

                {/* Notifications & Staff Access Preferences */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="font-display text-sm font-bold uppercase text-[#EF4444]">
                    Alerts &amp; Staff Access Preferences
                  </p>
                  {[
                    {
                      group: 'notifications' as const,
                      key: 'enableExpiryAlerts' as const,
                      label: 'Notify staff on upcoming membership expirations',
                    },
                    {
                      group: 'notifications' as const,
                      key: 'enableEnquiryAlerts' as const,
                      label: 'Notify front desk on new visitor enquiries & trials',
                    },
                    {
                      group: 'notifications' as const,
                      key: 'enablePaymentAlerts' as const,
                      label: 'Notify desk on pending verification & offline payments',
                    },
                    {
                      group: 'notifications' as const,
                      key: 'enableCapacityAlerts' as const,
                      label: 'Show busy/critical gym crowd occupancy warnings',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#1B1B1B] bg-[#181818] px-3 py-2 cursor-pointer"
                    >
                      <span className="text-white">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={sysDraft.notifications[item.key]}
                        onChange={(e) =>
                          setSysDraft((prev) => ({
                            ...prev,
                            notifications: {
                              ...prev.notifications,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                    </label>
                  ))}
                  {[
                    {
                      key: 'requireVerifiedEmail' as const,
                      label: 'Require verified Google/Email before activating staff invites',
                    },
                    {
                      key: 'enableSelfDutyClockIn' as const,
                      label: 'Allow staff self duty clock-in via portal QR terminal',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#1B1B1B] bg-[#181818] px-3 py-2 cursor-pointer"
                    >
                      <span className="text-white">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={sysDraft.staffAccess[item.key]}
                        onChange={(e) =>
                          setSysDraft((prev) => ({
                            ...prev,
                            staffAccess: {
                              ...prev.staffAccess,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#303030] pt-4">
                <p className="text-[11px] text-[#A3A3A3]">
                  {systemConfigData.updatedAtIso
                    ? `Last saved by ${systemConfigData.updatedByName || 'Owner'} on ${new Date(
                        systemConfigData.updatedAtIso
                      ).toLocaleString()}`
                    : `Default baseline (${DEFAULT_SYSTEM_PREFERENCES.expiryReminders.timezone})`}
                </p>
                <button
                  type="submit"
                  disabled={sysBusy}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{sysBusy ? 'Saving...' : 'Save System Preferences'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Crowd Capacity Thresholds */}
          {staffPermissions.manageCrowdSettings && (
            <form
              onSubmit={handleSaveCrowd}
              className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs"
            >
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#EF4444]" />
                  <span>Facility Capacity &amp; Crowd Alert Thresholds</span>
                </h3>
                <p className="text-[#A3A3A3] mt-0.5">
                  Default floor baseline: {DEFAULT_CROWD_CONFIG.safeCapacity} simultaneous athletes.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Safe Floor Capacity
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={safeCap}
                    onChange={(e) => setSafeCap(Number(e.target.value))}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Busy Alert (%)
                  </label>
                  <input
                    type="number"
                    min={40}
                    max={95}
                    value={warnPct}
                    onChange={(e) => setWarnPct(Number(e.target.value))}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Near Full Alert (%)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={critPct}
                    onChange={(e) => setCritPct(Number(e.target.value))}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={crowdBusy}
                className="h-10 rounded-lg bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {crowdBusy ? 'Saving...' : 'Save Overall Floor Capacity'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 6: STAFF & PERMISSIONS */}
      {tab === 'staff_permissions' && canManageStaffAndPermissions && (
        <div className="space-y-6">
          {/* Owner Exclusive Manager Permissions Matrix */}
          {isOwner && (
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#303030] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                      <Shield className="h-4 w-4 text-[#EF4444]" />
                      <span>Manager Role Permission Controls (Owner Exclusive)</span>
                    </h3>
                    <span className="rounded border border-[#303030] bg-[#181818] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#EF4444] tabular-nums">
                      {PERMISSION_TOGGLE_DEFINITIONS.filter((d) => Boolean(draftManagerPerms[d.key])).length} /{' '}
                      {PERMISSION_TOGGLE_DEFINITIONS.length} Active
                    </span>
                  </div>
                  <p className="text-xs text-[#A3A3A3] mt-0.5">
                    Configure which operational, financial, and administrative controls Managers can use.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPermSaved('');
                      setDraftManagerPerms({ ...FULL_MANAGER_PERMISSIONS });
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                  >
                    Full Operations
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPermSaved('');
                      setDraftManagerPerms({ ...FLOOR_LEAD_MANAGER_PERMISSIONS });
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                  >
                    Floor Lead
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPermSaved('');
                      setDraftManagerPerms({ ...DEFAULT_MANAGER_PERMISSIONS });
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Defaults</span>
                  </button>
                  <button
                    type="button"
                    disabled={permBusy}
                    onClick={() => void handleSavePerms()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{permBusy ? 'Saving...' : 'Save Permissions'}</span>
                  </button>
                </div>
              </div>

              {permSaved && (
                <div className="rounded-lg border border-[#164E35] bg-[#0B2218] px-4 py-2.5 text-xs text-[#6EE7B7]">
                  {permSaved}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {permissionGroups.map((group) => {
                  const items = PERMISSION_TOGGLE_DEFINITIONS.filter((d) => d.category === group);
                  return (
                    <div
                      key={group}
                      className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-2.5"
                    >
                      <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#EF4444]">
                        {group}
                      </h4>
                      {items.map((item) => {
                        const enabled = Boolean(draftManagerPerms[item.key]);
                        return (
                          <label
                            key={item.key}
                            className="flex items-start justify-between gap-3 rounded-lg border border-[#1D1D1D] bg-[#181818] p-2.5 cursor-pointer hover:border-[#333]"
                          >
                            <div>
                              <p className="text-xs font-semibold text-white">{item.label}</p>
                              <p className="text-[11px] text-[#A3A3A3] mt-0.5">{item.description}</p>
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
                              className="mt-1 h-4 w-4 accent-[#DC2626] shrink-0"
                            />
                          </label>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Staff Invitations & Quick Access Roster */}
          {staffPermissions.manageStaff && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSendInvite}
                className="lg:col-span-5 rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4 h-fit text-xs"
              >
                <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                  <Plus className="h-4 w-4 text-[#EF4444]" />
                  <span>Invite Staff Account</span>
                </h3>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Staff member name"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Google Email
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="coach@gmail.com"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Assigned Staff Role
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as 'manager' | 'receptionist' | 'trainer')
                    }
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    <option value="trainer">Trainer (Fitness &amp; Workouts Only)</option>
                    <option value="receptionist">Receptionist (Check-Ins &amp; Enquiries)</option>
                    <option value="manager">Manager (Owner Configurable)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={inviteBusy}
                  className="w-full h-10 rounded-lg bg-[#DC2626] font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                >
                  {inviteBusy ? 'Issuing Invite...' : 'Send Role Invitation'}
                </button>

                {invitations.length > 0 && (
                  <div className="border-t border-[#303030] pt-3 space-y-2">
                    <p className="font-bold uppercase tracking-wider text-[#A3A3A3]">
                      Invitations ({invitations.length})
                    </p>
                    <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010]">
                      {invitations.map((inv) => (
                        <div
                          key={inv.inviteId}
                          className="p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{inv.fullName}</p>
                            <p className="text-[11px] text-[#A3A3A3] truncate">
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
                  </div>
                )}
              </form>

              <div className="lg:col-span-7 rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#EF4444]" />
                    <span>Staff Role Assignments ({staffRoles.length})</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('staff')}
                    className="h-8 rounded-lg border border-[#303030] bg-[#181818] px-3 text-[11px] font-bold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                  >
                    Open Staff Management
                  </button>
                </div>
                <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010] text-xs">
                  {staffRoles.map((st) => {
                    const isTargetOwner = st.role === 'owner' || st.role === 'admin';
                    return (
                      <div
                        key={st.uid}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-semibold text-white">{st.displayName}</p>
                          <p className="text-[11px] text-[#A3A3A3]">{st.email}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {!isTargetOwner || isOwner ? (
                            <select
                              value={st.role}
                              onChange={(e) =>
                                void onUpdateStaffRoleAccount(st, {
                                  role: e.target.value as StaffRoleRecord['role'],
                                })
                              }
                              className="h-8 rounded border border-[#303030] bg-[#181818] px-2 text-[11px] font-semibold uppercase text-white"
                            >
                              {isOwner && <option value="owner">Owner</option>}
                              <option value="manager">Manager</option>
                              <option value="receptionist">Receptionist</option>
                              <option value="trainer">Trainer</option>
                            </select>
                          ) : (
                            <span className="rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-bold uppercase text-[#EF4444]">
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
              </div>
            </div>
          )}

          {/* Settings Audit Log */}
          <div className="rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-3">
            <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
              <History className="h-4 w-4 text-[#EF4444]" />
              <span>Important Settings Audit History</span>
            </h3>
            {(!systemConfigData.auditLogs || systemConfigData.auditLogs.length === 0) ? (
              <p className="text-xs text-[#A3A3A3]">
                Recent configuration changes made by Owner or authorized Managers will appear here with actor and timestamp.
              </p>
            ) : (
              <div className="divide-y divide-[#1D1D1D] rounded-xl border border-[#303030] bg-[#101010] text-xs">
                {systemConfigData.auditLogs.slice(0, 10).map((entry) => (
                  <div
                    key={entry.id}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="inline-block rounded bg-[#181818] border border-[#303030] px-2 py-0.5 text-[10px] font-bold uppercase text-[#EF4444] mr-2">
                        {entry.section.replace('_', ' ')}
                      </span>
                      <span className="text-white">{entry.summary}</span>
                    </div>
                    <span className="text-[11px] text-[#A3A3A3]">
                      {entry.updatedByName} · {new Date(entry.updatedAtIso).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: BRANCH MANAGEMENT */}
      {tab === 'branches' && (isOwner || staffPermissions.manageSettings) && (
        <div className="space-y-6">
          {/* Top Multi-Branch Mode & Overview Bar */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#303030] pb-4">
              <div>
                <h3 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
                  <GitBranch className="h-5 w-5 text-[#EF4444]" />
                  <span>Branch Directory &amp; Expansion Mode</span>
                </h3>
                <p className="text-xs text-[#A3A3A3] mt-1">
                  Runs smoothly as a single gym by default. Enable Multi-Branch Mode when expanding to additional clubs with branch-isolated staff &amp; data.
                </p>
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={openCreateBranchModal}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#DC2626] px-4 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add New Branch</span>
                </button>
              )}
            </div>

            {/* Overview Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border border-[#303030] bg-[#101010] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Total Branches
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                  {branchSummaryStats.total}
                </p>
              </div>
              <div className="rounded-xl border border-[#303030] bg-[#101010] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Active Branches
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-[#34D399] tabular-nums">
                  {branchSummaryStats.active}
                </p>
              </div>
              <div className="rounded-xl border border-[#303030] bg-[#101010] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Inactive Branches
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-[#FCA5A5] tabular-nums">
                  {branchSummaryStats.inactive}
                </p>
              </div>
              <div className="rounded-xl border border-[#303030] bg-[#101010] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Assigned Managers
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                  {branchSummaryStats.assignedManagers}
                </p>
              </div>
            </div>

            {/* Multi-Branch Toggle & Default Branch */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#303030] bg-[#101010] p-4 cursor-pointer">
                <div>
                  <p className="font-semibold text-white">Enable Multi-Branch Isolation Mode</p>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                    When OFF, all records run seamlessly as a unified single club. When ON, non-owner staff only see their assigned branch records.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={systemConfigData.multiBranchEnabled}
                  onChange={(e) => {
                    if (!isOwner) return;
                    const nextVal = e.target.checked;
                    void onSaveSystemConfig(
                      {
                        ...systemConfigData,
                        multiBranchEnabled: nextVal,
                      },
                      `${nextVal ? 'Enabled' : 'Disabled'} Multi-Branch Mode`,
                      'branches'
                    );
                  }}
                  className="h-4 w-4 accent-[#DC2626] shrink-0"
                />
              </label>

              <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 flex flex-col justify-center">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] mb-1.5">
                  Default / Primary Branch (For Unassigned Walk-Ins &amp; Single-Club Compatibility)
                </label>
                <select
                  disabled={!isOwner}
                  value={systemConfigData.defaultBranchId || 'branch_main'}
                  onChange={(e) => {
                    if (!isOwner) return;
                    void onSaveSystemConfig(
                      {
                        ...systemConfigData,
                        defaultBranchId: e.target.value,
                      },
                      `Changed default branch to ${e.target.value}`,
                      'branches'
                    );
                  }}
                  className="h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white text-xs"
                >
                  {effectiveBranches.map((b) => (
                    <option key={b.branchId} value={b.branchId}>
                      {b.name} ({b.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Branch Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {effectiveBranches.map((branch) => {
              const memberCount = members.filter(
                (m) => (m.branchId || 'branch_main') === branch.branchId
              ).length;
              const staffCount = staffRoles.filter(
                (s) =>
                  (s.primaryBranchId || s.branchId || 'branch_main') === branch.branchId ||
                  s.assignedBranchIds?.includes(branch.branchId)
              ).length;
              const isDefault =
                branch.isPrimary || branch.branchId === (systemConfigData.defaultBranchId || 'branch_main');

              return (
                <div
                  key={branch.branchId}
                  className="rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#303030] pb-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-lg font-bold uppercase text-white">
                          {branch.name}
                        </h4>
                        {branch.code && (
                          <span className="rounded bg-[#181818] border border-[#303030] px-2 py-0.5 font-mono text-[10px] text-[#B8B8B8]">
                            {branch.code}
                          </span>
                        )}
                        {isDefault && (
                          <span className="rounded bg-[#1E0A0C] border border-[#DC2626]/60 px-2 py-0.5 text-[10px] font-bold uppercase text-[#EF4444]">
                            Primary
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#A3A3A3] mt-0.5 font-mono">{branch.branchId}</p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        branch.status === 'active'
                          ? 'bg-[#062E22] text-[#34D399] border border-[#065F46]'
                          : 'bg-[#2D0F12] text-[#FCA5A5] border border-[#7F1D1D]'
                      }`}
                    >
                      {branch.status}
                    </span>
                  </div>

                  <div className="space-y-2 text-[#D4D4D8]">
                    <p className="flex items-start gap-2">
                      <MapPin className="h-3.5 w-3.5 text-[#EF4444] shrink-0 mt-0.5" />
                      <span>{branch.address}</span>
                    </p>
                    <div className="flex flex-wrap gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-[#EF4444]" />
                        <span>{branch.phone}</span>
                      </span>
                      {branch.email && (
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-[#EF4444]" />
                          <span>{branch.email}</span>
                        </span>
                      )}
                    </div>
                    <p className="flex items-start gap-2 text-[#B8B8B8]">
                      <Clock className="h-3.5 w-3.5 text-[#EF4444] shrink-0 mt-0.5" />
                      <span>{branch.operatingHoursSummary}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#303030] bg-[#101010] p-3 text-center">
                    <div>
                      <p className="text-[10px] uppercase text-[#A3A3A3]">Members</p>
                      <p className="font-display text-base font-bold text-white tabular-nums">
                        {memberCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-[#A3A3A3]">Staff</p>
                      <p className="font-display text-base font-bold text-white tabular-nums">
                        {staffCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-[#A3A3A3]">Manager</p>
                      <p className="font-semibold text-white truncate px-1">
                        {branch.managerName || 'Unassigned'}
                      </p>
                    </div>
                  </div>

                  {isOwner && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <select
                        value={branch.managerUid || ''}
                        onChange={(e) =>
                          void onAssignBranchManager(branch.branchId, e.target.value)
                        }
                        aria-label={`Assign manager for ${branch.name}`}
                        className="h-9 flex-1 min-w-[170px] rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-white"
                      >
                        <option value="">Assign Branch Manager...</option>
                        {eligibleBranchManagers.map((mgr) => (
                          <option key={mgr.uid} value={mgr.uid}>
                            {mgr.displayName} ({mgr.role})
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditBranchModal(branch)}
                          className="h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                        >
                          Edit Branch
                        </button>
                        {!isDefault && (
                          <button
                            type="button"
                            onClick={() => void onToggleBranchStatus(branch)}
                            className={`h-9 rounded-lg border px-3 font-semibold uppercase cursor-pointer ${
                              branch.status === 'active'
                                ? 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                                : 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                            }`}
                          >
                            {branch.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Owner-only collapsible Migration Diagnostics (hidden by default to reduce clutter) */}
          {isOwner && systemConfigData.multiBranchEnabled && (
            <div className="rounded-2xl border border-[#303030] bg-[#181818] p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#FACC15]" />
                  <h4 className="font-display text-base font-bold uppercase text-white">
                    Single-Gym Compatibility &amp; Legacy Record Diagnostics
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMigrationDiagnostics((prev) => !prev)}
                  className="rounded-lg border border-[#303030] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                >
                  {showMigrationDiagnostics ? 'Hide Diagnostics' : 'Show Migration Diagnostics'}
                </button>
              </div>
              {showMigrationDiagnostics && (
                <div className="space-y-4 border-t border-[#303030] pt-4">
                  <p className="text-[#B8B8B8]">
                    Existing production records without a <code className="text-white">branchId</code> are preserved untouched and resolve automatically to the Primary Club (<code className="text-white">branch_main</code>) to guarantee zero broken historical data.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { label: 'Unassigned Members', count: legacyUnassigned.membersWithoutBranch },
                      { label: 'Unassigned Orders', count: legacyUnassigned.ordersWithoutBranch },
                      { label: 'Unassigned Check-Ins', count: legacyUnassigned.attendanceWithoutBranch },
                      { label: 'Unassigned Classes', count: legacyUnassigned.classesWithoutBranch },
                      { label: 'Unassigned Staff', count: legacyUnassigned.staffWithoutBranch },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-lg border border-[#303030] bg-[#101010] p-3 text-center"
                      >
                        <p className="text-[10px] uppercase text-[#A3A3A3]">{stat.label}</p>
                        <p className="mt-1 font-display text-lg font-bold text-white tabular-nums">
                          {stat.count}
                        </p>
                      </div>
                    ))}
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-[#A3A3A3] border-t border-[#303030] pt-3">
                    {BRANCH_MIGRATION_CONSIDERATIONS.map((note) => (
                      <li key={note} className="flex items-start gap-2">
                        <Globe className="h-3.5 w-3.5 text-[#EF4444] shrink-0 mt-0.5" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Branch Modal */}
      {branchModalOpen && isOwner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingBranch ? 'Edit Branch' : 'Add New Branch'}
        >
          <form
            onSubmit={handleSaveBranchForm}
            className="w-full max-w-xl rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                {editingBranch ? `Edit Branch: ${editingBranch.name}` : 'Create New Gym Branch'}
              </h3>
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                className="text-xs font-bold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Branch Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="GYM REVOLUTION — Bopal"
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Branch Code
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  placeholder="GR-AMD-02"
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Contact Number *
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={branchPhone}
                  onChange={(e) => setBranchPhone(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Branch Email
                </label>
                <input
                  type="email"
                  maxLength={160}
                  value={branchEmail}
                  onChange={(e) => setBranchEmail(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Branch Address *
              </label>
              <textarea
                rows={2}
                required
                maxLength={350}
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Operating Hours Summary
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={branchHoursSummary}
                  onChange={(e) => setBranchHoursSummary(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Assigned Manager
                </label>
                <select
                  value={branchManagerUid}
                  onChange={(e) => setBranchManagerUid(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                >
                  <option value="">No Manager Assigned Yet</option>
                  {eligibleBranchManagers.map((mgr) => (
                    <option key={mgr.uid} value={mgr.uid}>
                      {mgr.displayName} ({mgr.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-white cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={branchIsPrimary}
                onChange={(e) => setBranchIsPrimary(e.target.checked)}
                className="h-4 w-4 accent-[#DC2626]"
              />
              <span>Mark as Primary Headquarters Branch</span>
            </label>

            <div className="flex justify-end gap-2 border-t border-[#303030] pt-4">
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                className="h-10 rounded-lg border border-[#303030] bg-[#181818] px-4 font-semibold uppercase text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={branchBusy}
                className="h-10 rounded-lg bg-[#DC2626] px-5 font-display font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {branchBusy ? 'Saving...' : editingBranch ? 'Save Branch Changes' : 'Create Branch'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
