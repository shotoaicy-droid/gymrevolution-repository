/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  History,
  Plus,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import {
  computeTaskDeadlineState,
  createStaffTaskClient,
  formatOpsDate,
  formatOpsDateTime,
  manageStaffTaskClient,
  TASK_CATEGORY_OPTIONS,
  updateStaffTaskProgressClient,
  uploadOperationalAttachmentClient,
} from '../../../../lib/operationsHubService';
import {
  OperationalAttachmentRef,
  StaffTaskHistoryRecord,
  StaffTaskPriority,
  StaffTaskRecord,
  StaffTaskStatus,
} from '../../../../types/platform';
import { OperationalAttachmentBar } from '../../../../components/shared/OperationalAttachmentBar';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffTasksSectionProps extends StaffPortalSharedProps {
  onUpsertStaffTask?: (task: StaffTaskRecord, history?: StaffTaskHistoryRecord) => void;
}

const PRIORITY_STYLE: Record<StaffTaskPriority, string> = {
  low: 'border-[#303030] bg-[#101010] text-[#A3A3A3]',
  normal: 'border-[#1E3A8A] bg-[#172554]/40 text-[#93C5FD]',
  high: 'border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]',
  urgent: 'border-[#DC2626] bg-[#DC2626]/20 text-[#FCA5A5]',
};

const STATUS_STYLE: Record<StaffTaskStatus, string> = {
  not_started: 'border-[#303030] bg-[#101010] text-[#D4D4D4]',
  in_progress: 'border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]',
  completed: 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399]',
  cancelled: 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]',
};

export const StaffTasksSection: React.FC<StaffTasksSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  isDemoPreview,
  staffRoles,
  staffTasks = [],
  staffTaskHistory = [],
  onUploadOperationalAttachment,
  onUpsertStaffTask,
  onSetStatus,
  onSetError,
}) => {
  const { user } = useAuth();
  const canManageTasks = staffRole === 'owner' || staffPermissions.manageTasks;

  const [scopeTab, setScopeTab] = useState<'my' | 'team'>(canManageTasks ? 'team' : 'my');
  const [statusFilter, setStatusFilter] = useState<'all' | 'not_started' | 'in_progress' | 'overdue' | 'completed' | 'cancelled'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Composer / Edit Modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<StaffTaskRecord | null>(null);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [category, setCategory] = useState<string>(TASK_CATEGORY_OPTIONS[0]);
  const [priority, setPriority] = useState<StaffTaskPriority>('normal');
  const [dueDateIso, setDueDateIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueTime, setDueTime] = useState('');
  const [assigneeUids, setAssigneeUids] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<OperationalAttachmentRef[]>([]);
  const [savingTask, setSavingTask] = useState(false);

  // Staff progress update state
  const [draftProgressStatus, setDraftProgressStatus] = useState<'not_started' | 'in_progress' | 'completed'>('in_progress');
  const [completionNotes, setCompletionNotes] = useState('');
  const [proofAttachments, setProofAttachments] = useState<OperationalAttachmentRef[]>([]);
  const [updatingProgress, setUpdatingProgress] = useState(false);

  // Management cancel dialog
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);

  const visibleBase = useMemo(() => {
    const list = canManageTasks
      ? scopeTab === 'my'
        ? staffTasks.filter((t) => t.assigneeUids.includes(currentStaffUid))
        : staffTasks
      : staffTasks.filter((t) => t.assigneeUids.includes(currentStaffUid));
    return [...list].sort((a, b) => new Date(b.updatedAtIso).getTime() - new Date(a.updatedAtIso).getTime());
  }, [staffTasks, canManageTasks, scopeTab, currentStaffUid]);

  const metrics = useMemo(() => {
    let notStarted = 0;
    let inProgress = 0;
    let completed = 0;
    let overdue = 0;
    for (const t of visibleBase) {
      if (t.status === 'not_started') notStarted += 1;
      if (t.status === 'in_progress') inProgress += 1;
      if (t.status === 'completed') completed += 1;
      if (computeTaskDeadlineState(t).isOverdue) overdue += 1;
    }
    return {
      total: visibleBase.filter((t) => t.status !== 'cancelled').length,
      pending: notStarted,
      inProgress,
      completed,
      overdue,
    };
  }, [visibleBase]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleBase.filter((t) => {
      const deadline = computeTaskDeadlineState(t);
      if (statusFilter === 'overdue') {
        if (!deadline.isOverdue) return false;
      } else if (statusFilter !== 'all' && t.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.instructions.toLowerCase().includes(q) ||
        t.assigneeNames.join(', ').toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [visibleBase, statusFilter, categoryFilter, searchQuery]);

  const selectedTask = useMemo(() => {
    if (selectedTaskId) {
      const exact = visibleBase.find((t) => t.taskId === selectedTaskId);
      if (exact) return exact;
    }
    return filteredTasks[0] || null;
  }, [selectedTaskId, visibleBase, filteredTasks]);

  React.useEffect(() => {
    if (selectedTask) {
      setDraftProgressStatus(
        selectedTask.status === 'completed' || selectedTask.status === 'in_progress'
          ? selectedTask.status
          : 'not_started'
      );
      setCompletionNotes(selectedTask.completionNotes || '');
      setProofAttachments(selectedTask.proofAttachments || []);
      setShowCancelBox(false);
      setCancelReason('');
    }
  }, [selectedTask?.taskId, selectedTask?.status]);

  const selectedTaskHistory = useMemo(() => {
    if (!selectedTask) return [];
    return staffTaskHistory
      .filter((h) => h.taskId === selectedTask.taskId)
      .sort((a, b) => new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime());
  }, [selectedTask, staffTaskHistory]);

  const activeStaffDirectory = useMemo(
    () => staffRoles.filter((s) => s.active !== false),
    [staffRoles]
  );

  const resetForm = () => {
    setEditingTask(null);
    setTitle('');
    setInstructions('');
    setCategory(TASK_CATEGORY_OPTIONS[0]);
    setPriority('normal');
    setDueDateIso(new Date().toISOString().slice(0, 10));
    setDueTime('');
    setAssigneeUids([]);
    setAttachments([]);
  };

  const openEditTask = (task: StaffTaskRecord) => {
    setEditingTask(task);
    setTitle(task.title);
    setInstructions(task.instructions);
    setCategory(task.category || TASK_CATEGORY_OPTIONS[0]);
    setPriority(task.priority);
    setDueDateIso(task.dueDateIso.slice(0, 10));
    setDueTime(task.dueTime || '');
    setAssigneeUids(task.assigneeUids || []);
    setAttachments(task.attachments || []);
    setComposerOpen(true);
  };

  const handleUploadAttachment = async (file: File) => {
    if (onUploadOperationalAttachment) return onUploadOperationalAttachment(file);
    return uploadOperationalAttachmentClient({ user, file });
  };

  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTasks) return;
    if (!title.trim() || !instructions.trim() || !dueDateIso) {
      onSetError('Title, instructions, and due date are required.');
      return;
    }
    if (assigneeUids.length === 0) {
      onSetError('Assign this task to at least one staff member.');
      return;
    }
    const assigneeNames = assigneeUids.map(
      (uid) => activeStaffDirectory.find((s) => s.uid === uid)?.displayName || uid
    );

    setSavingTask(true);
    try {
      if (user && !isDemoPreview) {
        if (editingTask) {
          const res = await manageStaffTaskClient({
            user,
            actorName: currentStaffName,
            taskId: editingTask.taskId,
            title: title.trim(),
            instructions: instructions.trim(),
            category,
            priority,
            dueDateIso,
            dueTime: dueTime || undefined,
            assigneeUids,
            assigneeNames,
            attachments,
          });
          if (!res.success || !res.task) {
            onSetError(res.error || 'Could not update task.');
            return;
          }
          onUpsertStaffTask?.(res.task, res.history);
          setSelectedTaskId(res.task.taskId);
        } else {
          const res = await createStaffTaskClient({
            user,
            actorName: currentStaffName,
            title: title.trim(),
            instructions: instructions.trim(),
            category,
            priority,
            dueDateIso,
            dueTime: dueTime || undefined,
            assigneeUids,
            assigneeNames,
            attachments,
          });
          if (!res.success || !res.task) {
            onSetError(res.error || 'Could not create task.');
            return;
          }
          onUpsertStaffTask?.(res.task, res.history);
          setSelectedTaskId(res.task.taskId);
        }
      } else {
        const nowIso = new Date().toISOString();
        const taskRecord: StaffTaskRecord = editingTask
          ? {
              ...editingTask,
              title: title.trim(),
              instructions: instructions.trim(),
              category,
              priority,
              dueDateIso,
              dueTime: dueTime || undefined,
              assigneeUids,
              assigneeNames,
              attachments,
              updatedAtIso: nowIso,
            }
          : {
              taskId: `tsk_${Date.now().toString(36)}`,
              title: title.trim(),
              instructions: instructions.trim(),
              category,
              priority,
              status: 'not_started',
              dueDateIso,
              dueTime: dueTime || undefined,
              assigneeUids,
              assigneeNames,
              createdByUid: currentStaffUid,
              createdByName: currentStaffName,
              createdByRole: staffRole,
              attachments,
              proofAttachments: [],
              createdAtIso: nowIso,
              updatedAtIso: nowIso,
            };
        const historyRecord: StaffTaskHistoryRecord = {
          historyId: `thist_${Date.now().toString(36)}`,
          taskId: taskRecord.taskId,
          taskTitle: taskRecord.title,
          action: editingTask ? 'edited' : 'created',
          actorUid: currentStaffUid,
          actorName: currentStaffName,
          actorRole: staffRole,
          assigneeUids,
          previousStatus: editingTask?.status,
          nextStatus: taskRecord.status,
          note: editingTask
            ? 'Task details updated.'
            : `Assigned to ${assigneeNames.join(', ')}`,
          timestampIso: nowIso,
        };
        onUpsertStaffTask?.(taskRecord, historyRecord);
        setSelectedTaskId(taskRecord.taskId);
      }

      onSetStatus(editingTask ? 'Task updated and history logged.' : 'Task assigned to staff.');
      resetForm();
      setComposerOpen(false);
    } catch (err: any) {
      onSetError(err?.message || 'Task submission failed.');
    } finally {
      setSavingTask(false);
    }
  };

  const handleUpdateProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    if (selectedTask.status === 'cancelled') {
      onSetError('Cancelled tasks cannot be updated.');
      return;
    }

    setUpdatingProgress(true);
    try {
      if (user && !isDemoPreview) {
        const res = await updateStaffTaskProgressClient({
          user,
          actorName: currentStaffName,
          taskId: selectedTask.taskId,
          status: draftProgressStatus,
          completionNotes: completionNotes.trim() || undefined,
          proofAttachments,
        });
        if (!res.success || !res.task) {
          onSetError(res.error || 'Failed to save task update.');
          return;
        }
        onUpsertStaffTask?.(res.task, res.history);
      } else {
        const nowIso = new Date().toISOString();
        const updated: StaffTaskRecord = {
          ...selectedTask,
          status: draftProgressStatus,
          completionNotes: completionNotes.trim() || selectedTask.completionNotes,
          proofAttachments,
          updatedAtIso: nowIso,
          ...(draftProgressStatus === 'completed'
            ? {
                completedByUid: currentStaffUid,
                completedByName: currentStaffName,
                completedAtIso: nowIso,
              }
            : {}),
        };
        const historyRecord: StaffTaskHistoryRecord = {
          historyId: `thist_${Date.now().toString(36)}`,
          taskId: selectedTask.taskId,
          taskTitle: selectedTask.title,
          action: draftProgressStatus === 'completed' ? 'completed' : 'status_changed',
          actorUid: currentStaffUid,
          actorName: currentStaffName,
          actorRole: staffRole,
          assigneeUids: selectedTask.assigneeUids,
          previousStatus: selectedTask.status,
          nextStatus: draftProgressStatus,
          note: completionNotes.trim() || `Marked as ${draftProgressStatus.replace('_', ' ')}`,
          timestampIso: nowIso,
        };
        onUpsertStaffTask?.(updated, historyRecord);
      }
      onSetStatus(
        draftProgressStatus === 'completed'
          ? 'Task marked completed and management notified.'
          : 'Task progress updated.'
      );
    } catch (err: any) {
      onSetError(err?.message || 'Could not update task progress.');
    } finally {
      setUpdatingProgress(false);
    }
  };

  const handleCancelTask = async () => {
    if (!selectedTask || !canManageTasks) return;
    setUpdatingProgress(true);
    try {
      const reason = cancelReason.trim() || 'Cancelled by management';
      if (user && !isDemoPreview) {
        const res = await manageStaffTaskClient({
          user,
          actorName: currentStaffName,
          taskId: selectedTask.taskId,
          cancelTask: true,
          cancelledReason: reason,
        });
        if (!res.success || !res.task) {
          onSetError(res.error || 'Could not cancel task.');
          return;
        }
        onUpsertStaffTask?.(res.task, res.history);
      } else {
        const nowIso = new Date().toISOString();
        onUpsertStaffTask?.(
          {
            ...selectedTask,
            status: 'cancelled',
            cancelledReason: reason,
            updatedAtIso: nowIso,
          },
          {
            historyId: `thist_${Date.now().toString(36)}`,
            taskId: selectedTask.taskId,
            taskTitle: selectedTask.title,
            action: 'cancelled',
            actorUid: currentStaffUid,
            actorName: currentStaffName,
            actorRole: staffRole,
            assigneeUids: selectedTask.assigneeUids,
            previousStatus: selectedTask.status,
            nextStatus: 'cancelled',
            note: `Cancelled: ${reason}`,
            timestampIso: nowIso,
          }
        );
      }
      setShowCancelBox(false);
      onSetStatus('Task cancelled and audit trail recorded.');
    } finally {
      setUpdatingProgress(false);
    }
  };

  const canActOnSelected =
    Boolean(selectedTask) &&
    selectedTask?.status !== 'cancelled' &&
    (selectedTask?.assigneeUids.includes(currentStaffUid) || canManageTasks);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-[#EF4444]" />
            <span>Tasks and Instructions</span>
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-0.5">
            Assign actionable floor duties, track completion status with proof attachments, and audit every milestone.
          </p>
        </div>
        {canManageTasks && (
          <button
            type="button"
            onClick={() => {
              if (composerOpen) {
                resetForm();
                setComposerOpen(false);
              } else {
                resetForm();
                setComposerOpen(true);
              }
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DC2626] px-4 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
          >
            {composerOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{composerOpen ? 'Close Form' : 'Assign New Task'}</span>
          </button>
        )}
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Active', value: metrics.total, tone: 'text-white' },
          { label: 'Not Started', value: metrics.pending, tone: 'text-[#D4D4D4]' },
          { label: 'In Progress', value: metrics.inProgress, tone: 'text-[#FBBF24]' },
          { label: 'Completed', value: metrics.completed, tone: 'text-[#34D399]' },
          { label: 'Overdue', value: metrics.overdue, tone: 'text-[#EF4444]' },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-[#303030] bg-[#181818] p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
              {card.label}
            </p>
            <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${card.tone}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Management Create/Edit Form */}
      {canManageTasks && composerOpen && (
        <form
          onSubmit={handleSubmitTask}
          className="rounded-xl border border-[#DC2626]/40 bg-[#181818] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#303030] pb-3">
            <h3 className="font-display text-base font-bold uppercase text-white">
              {editingTask ? 'Edit / Reassign Task' : 'Create Staff Task'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setComposerOpen(false);
              }}
              className="text-xs text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Task Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Lubricate treadmill belts & log tension check"
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              >
                {TASK_CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Priority Level
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as StaffTaskPriority)}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={dueDateIso}
                onChange={(e) => setDueDateIso(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Deadline Time (Optional)
              </label>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2 rounded-lg border border-[#303030] bg-[#101010] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Assign Staff Members * ({assigneeUids.length} selected)
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setAssigneeUids(
                      assigneeUids.length === activeStaffDirectory.length
                        ? []
                        : activeStaffDirectory.map((s) => s.uid)
                    )
                  }
                  className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444] hover:text-white cursor-pointer"
                >
                  {assigneeUids.length === activeStaffDirectory.length ? 'Clear All' : 'Select All Active'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                {activeStaffDirectory.map((staff) => {
                  const checked = assigneeUids.includes(staff.uid);
                  return (
                    <label
                      key={staff.uid}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer ${
                        checked
                          ? 'border-[#DC2626] bg-[#221212] text-white'
                          : 'border-[#303030] bg-[#181818] text-[#A3A3A3]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAssigneeUids((prev) =>
                            prev.includes(staff.uid)
                              ? prev.filter((u) => u !== staff.uid)
                              : [...prev, staff.uid]
                          )
                        }
                      />
                      <span className="truncate">{staff.displayName}</span>
                      <span className="ml-auto text-[10px] uppercase text-[#737373]">{staff.role}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Detailed Instructions *
              </label>
              <textarea
                rows={4}
                required
                maxLength={4000}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Provide step-by-step SOP or floor instructions..."
                className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <OperationalAttachmentBar
                attachments={attachments}
                editable
                label="Reference Images / SOP Documents"
                onUploadFile={handleUploadAttachment}
                onChangeAttachments={setAttachments}
                onError={onSetError}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#303030]">
            <button
              type="submit"
              disabled={savingTask}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{savingTask ? 'Saving...' : editingTask ? 'Update Task' : 'Assign Task'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {canManageTasks && (
            <>
              <button
                type="button"
                onClick={() => setScopeTab('team')}
                className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                  scopeTab === 'team'
                    ? 'bg-white text-black'
                    : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:text-white'
                }`}
              >
                All Team Tasks
              </button>
              <button
                type="button"
                onClick={() => setScopeTab('my')}
                className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                  scopeTab === 'my'
                    ? 'bg-white text-black'
                    : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:text-white'
                }`}
              >
                Assigned to Me
              </button>
            </>
          )}

          {(
            [
              { id: 'all', label: 'All' },
              { id: 'not_started', label: 'Not Started' },
              { id: 'in_progress', label: 'In Progress' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'completed', label: 'Completed' },
              { id: 'cancelled', label: 'Cancelled' },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                statusFilter === st.id
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-xs text-white focus:border-[#DC2626] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {TASK_CATEGORY_OPTIONS.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#A3A3A3]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks or staff..."
              className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] pl-9 pr-3 text-xs text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Master-Detail Task Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] overflow-hidden">
          <div className="border-b border-[#303030] px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3]">
              Task Queue ({filteredTasks.length})
            </span>
          </div>
          {filteredTasks.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <ClipboardList className="h-7 w-7 text-[#525252] mx-auto" />
              <p className="text-xs font-semibold text-white">No tasks match this filter</p>
            </div>
          ) : (
            <div className="divide-y divide-[#262626] max-h-[640px] overflow-y-auto">
              {filteredTasks.map((task) => {
                const isSelected = selectedTask?.taskId === task.taskId;
                const deadline = computeTaskDeadlineState(task);
                return (
                  <button
                    key={task.taskId}
                    type="button"
                    onClick={() => setSelectedTaskId(task.taskId)}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#221212] border-l-2 border-l-[#DC2626]' : 'hover:bg-[#202020]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white line-clamp-1">{task.title}</p>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[task.status]}`}
                      >
                        {task.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className={`rounded border px-1.5 py-0.5 font-bold uppercase ${PRIORITY_STYLE[task.priority]}`}>
                        {task.priority}
                      </span>
                      <span className="text-[#A3A3A3]">{task.category}</span>
                      {deadline.isOverdue && (
                        <span className="inline-flex items-center gap-1 text-[#EF4444] font-bold uppercase">
                          <AlertTriangle className="h-3 w-3" /> Overdue
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#8C8C8C]">
                      <span className="truncate">
                        {task.assigneeNames.length ? task.assigneeNames.join(', ') : `${task.assigneeUids.length} assigned`}
                      </span>
                      <span className="tabular-nums shrink-0 ml-2">
                        Due {formatOpsDate(task.dueDateIso)}
                        {task.dueTime ? ` · ${task.dueTime}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Task Details, Execution & History */}
        <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-5">
          {!selectedTask ? (
            <div className="py-12 text-center space-y-2">
              <ClipboardList className="h-8 w-8 text-[#525252] mx-auto" />
              <p className="text-sm font-semibold text-white">Select a task to view instructions</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="border-b border-[#303030] pb-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${PRIORITY_STYLE[selectedTask.priority]}`}
                    >
                      {selectedTask.priority} priority
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[selectedTask.status]}`}
                    >
                      {selectedTask.status.replace('_', ' ')}
                    </span>
                    <span className="rounded border border-[#303030] bg-[#101010] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#D4D4D4]">
                      {selectedTask.category}
                    </span>
                  </div>

                  {canManageTasks && selectedTask.status !== 'cancelled' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditTask(selectedTask)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-[11px] font-semibold text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" /> Edit / Reassign
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCancelBox((v) => !v)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#451417] bg-[#19090A] px-2.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#DC2626] hover:text-white cursor-pointer"
                      >
                        <Ban className="h-3 w-3" /> Cancel Task
                      </button>
                    </div>
                  )}
                </div>

                <h3 className="font-display text-xl font-bold uppercase text-white">
                  {selectedTask.title}
                </h3>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A3A3A3]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    <strong className="text-white">
                      {selectedTask.assigneeNames.join(', ') || `${selectedTask.assigneeUids.length} staff`}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3.5 w-3.5" />
                    Due {formatOpsDate(selectedTask.dueDateIso)}
                    {selectedTask.dueTime ? ` at ${selectedTask.dueTime}` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> Assigned by {selectedTask.createdByName}
                  </span>
                </div>
              </div>

              {showCancelBox && canManageTasks && (
                <div className="rounded-lg border border-[#5C1A20] bg-[#19090A] p-3.5 space-y-2.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#FCA5A5]">
                    Reason for cancelling this task
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Optional reason..."
                    className="w-full h-9 rounded-lg border border-[#5C1A20] bg-[#101010] px-3 text-xs text-white focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCancelBox(false)}
                      className="h-8 px-3 rounded border border-[#303030] text-xs text-[#A3A3A3] cursor-pointer"
                    >
                      Keep Active
                    </button>
                    <button
                      type="button"
                      disabled={updatingProgress}
                      onClick={handleCancelTask}
                      className="h-8 px-3 rounded bg-[#DC2626] text-xs font-bold uppercase text-white cursor-pointer"
                    >
                      Confirm Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Detailed Instructions
                </p>
                <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 text-xs text-[#E5E5E5] leading-relaxed whitespace-pre-line">
                  {selectedTask.instructions}
                </div>
              </div>

              <OperationalAttachmentBar
                attachments={selectedTask.attachments || []}
                editable={false}
                label="Reference Files"
                onError={onSetError}
              />

              {selectedTask.status === 'cancelled' && selectedTask.cancelledReason && (
                <div className="rounded-lg border border-[#5C1A20] bg-[#210B0D] p-3 text-xs text-[#FCA5A5]">
                  Cancelled: {selectedTask.cancelledReason}
                </div>
              )}

              {/* Staff Execution & Proof Upload Form */}
              {canActOnSelected && (
                <form onSubmit={handleUpdateProgress} className="space-y-4 border-t border-[#303030] pt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                        Update Task Status
                      </label>
                      <select
                        value={draftProgressStatus}
                        onChange={(e) =>
                          setDraftProgressStatus(
                            e.target.value as 'not_started' | 'in_progress' | 'completed'
                          )
                        }
                        className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                      Completion Notes / Progress Summary
                    </label>
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={completionNotes}
                      onChange={(e) => setCompletionNotes(e.target.value)}
                      placeholder="Document actions completed, issues found, or equipment readings..."
                      className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <OperationalAttachmentBar
                    attachments={proofAttachments}
                    editable
                    label="Completion Proof Images / Documents"
                    onUploadFile={handleUploadAttachment}
                    onChangeAttachments={setProofAttachments}
                    onError={onSetError}
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={updatingProgress}
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DC2626] px-4 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{updatingProgress ? 'Saving...' : 'Save Progress'}</span>
                    </button>
                  </div>
                </form>
              )}

              {!canActOnSelected && (selectedTask.proofAttachments?.length || selectedTask.completionNotes) && (
                <div className="space-y-3 border-t border-[#303030] pt-4">
                  {selectedTask.completionNotes && (
                    <div className="rounded-lg border border-[#065F46] bg-[#064E3B]/20 p-3 text-xs text-[#E5E5E5]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#34D399] mb-1">
                        Completion Note {selectedTask.completedByName ? `(${selectedTask.completedByName})` : ''}
                      </p>
                      {selectedTask.completionNotes}
                    </div>
                  )}
                  <OperationalAttachmentBar
                    attachments={selectedTask.proofAttachments || []}
                    editable={false}
                    label="Submitted Proof Files"
                    onError={onSetError}
                  />
                </div>
              )}

              {/* Chronological Audit History */}
              <div className="space-y-2 border-t border-[#303030] pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3] flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>Task Audit History ({selectedTaskHistory.length})</span>
                </h4>
                {selectedTaskHistory.length === 0 ? (
                  <p className="text-xs text-[#737373]">No audit events recorded yet.</p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {selectedTaskHistory.map((h) => (
                      <div
                        key={h.historyId}
                        className="rounded-lg border border-[#262626] bg-[#101010] px-3 py-2 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            {h.actorName}{' '}
                            <span className="text-[10px] font-normal uppercase text-[#8C8C8C]">
                              ({h.action.replace('_', ' ')})
                            </span>
                          </span>
                          <span className="text-[10px] text-[#737373] tabular-nums">
                            {formatOpsDateTime(h.timestampIso)}
                          </span>
                        </div>
                        {h.note && <p className="text-[11px] text-[#A3A3A3]">{h.note}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
