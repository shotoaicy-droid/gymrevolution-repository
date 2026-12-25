/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  History,
  Package,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { CustomCheckbox } from '../../../../components/ui/CustomCheckbox';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { ImageSourceInput } from '../../../../components/ui/VideoSourceInput';
import { SmartMediaImage } from '../../../../components/ui/SmartVideoPlayer';
import {
  ExpenseCategory,
  ExpenseRecord,
  InventoryCategory,
  InventoryItemRecord,
  InventoryMovementRecord,
  InventoryMovementType,
  ItemCondition,
  PaymentMethodType,
} from '../../../../types/platform';
import { formatInr, StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffInventorySectionProps extends StaffPortalSharedProps {
  inventoryItems: InventoryItemRecord[];
  inventoryMovements: InventoryMovementRecord[];
  onSaveInventoryItem: (
    item: InventoryItemRecord,
    isNew: boolean,
    initialOrAdjustmentMovement?: InventoryMovementRecord
  ) => Promise<void>;
  onDeleteInventoryItem: (itemId: string) => Promise<void>;
  onRecordStockMovement: (
    movement: InventoryMovementRecord,
    updatedItem: InventoryItemRecord,
    optionalExpense?: ExpenseRecord
  ) => Promise<void>;
}

const CATEGORIES: InventoryCategory[] = [
  'Gym equipment',
  'Accessories',
  'Cleaning supplies',
  'Maintenance supplies',
  'Retail products',
  'Other',
];

const CONDITIONS: ItemCondition[] = ['Good', 'Needs maintenance', 'Under repair', 'Unusable'];

const MOVEMENT_TYPE_LABELS: Record<InventoryMovementType, string> = {
  stock_added: 'Stock Added',
  stock_used: 'Stock Used',
  damaged: 'Damaged',
  lost: 'Lost / Missing',
  adjusted: 'Audit Adjustment',
};

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const RESTOCK_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Equipment',
  'Maintenance',
  'Cleaning',
  'Other',
];

function suggestExpenseCategory(invCategory: InventoryCategory): ExpenseCategory {
  if (invCategory === 'Gym equipment' || invCategory === 'Accessories') return 'Equipment';
  if (invCategory === 'Maintenance supplies') return 'Maintenance';
  if (invCategory === 'Cleaning supplies') return 'Cleaning';
  return 'Other';
}

function isSafeAttachmentUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const StaffInventorySection: React.FC<StaffInventorySectionProps> = ({
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  staffRole,
  inventoryItems = [],
  inventoryMovements = [],
  onSaveInventoryItem,
  onDeleteInventoryItem,
  onRecordStockMovement,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const canManageInventory = staffPermissions.manageInventory || staffRole === 'owner';
  const canViewInventoryPricing =
    staffRole === 'owner' || staffPermissions.viewFinancialReports;

  const [subTab, setSubTab] = useState<'inventory' | 'alerts' | 'movements'>('inventory');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | InventoryCategory>('all');
  const [stockStatusFilter, setStockStatusFilter] = useState<
    'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'needs_service'
  >('all');
  const [movementTypeFilter, setMovementTypeFilter] = useState<'all' | InventoryMovementType>('all');
  const [movementSearch, setMovementSearch] = useState('');

  // Modals
  const [editorOpen, setEditorOpen] = useState(false);
  const [isNewItem, setIsNewItem] = useState(true);
  const [editingOriginalQty, setEditingOriginalQty] = useState<number>(0);
  const [movementModalItem, setMovementModalItem] = useState<InventoryItemRecord | null>(null);
  const [conditionModalItem, setConditionModalItem] = useState<InventoryItemRecord | null>(null);

  // Item form state
  const [itemId, setItemId] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('Gym equipment');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [quantityChangeReason, setQuantityChangeReason] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [minStockLevel, setMinStockLevel] = useState('3');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [supplierInfo, setSupplierInfo] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [condition, setCondition] = useState<ItemCondition>('Good');
  const [maintenanceNotes, setMaintenanceNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Stock movement & optional restock-expense form state
  const [movementType, setMovementType] = useState<InventoryMovementType>('stock_added');
  const [movementQty, setMovementQty] = useState('1');
  const [adjustedTargetQty, setAdjustedTargetQty] = useState('0');
  const [movementReason, setMovementReason] = useState('');
  const [movementError, setMovementError] = useState('');
  const [movementBusy, setMovementBusy] = useState(false);
  const [pendingMovementId, setPendingMovementId] = useState('');
  const [logAsExpense, setLogAsExpense] = useState(false);
  const [restockUnitCost, setRestockUnitCost] = useState('');
  const [restockTotalCost, setRestockTotalCost] = useState('');
  const [restockTotalManual, setRestockTotalManual] = useState(false);
  const [restockDate, setRestockDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [restockSupplier, setRestockSupplier] = useState('');
  const [restockPaymentMethod, setRestockPaymentMethod] = useState<PaymentMethodType>('cash');
  const [restockExpenseCategory, setRestockExpenseCategory] = useState<ExpenseCategory>('Equipment');
  const [restockExpenseNote, setRestockExpenseNote] = useState('');
  const [restockReceiptUrl, setRestockReceiptUrl] = useState('');

  // Condition quick-update modal state
  const [quickCondition, setQuickCondition] = useState<ItemCondition>('Good');
  const [quickMaintenanceNotes, setQuickMaintenanceNotes] = useState('');
  const [conditionBusy, setConditionBusy] = useState(false);

  // KPI Calculations
  const totalItemsCount = inventoryItems.length;
  const lowStockItems = useMemo(
    () => inventoryItems.filter((i) => i.quantity <= i.minStockLevel && i.quantity > 0),
    [inventoryItems]
  );
  const outOfStockItems = useMemo(
    () => inventoryItems.filter((i) => i.quantity === 0),
    [inventoryItems]
  );
  const lowStockCount = lowStockItems.length;
  const outOfStockCount = outOfStockItems.length;
  const alertItemsCount = lowStockCount + outOfStockCount;
  const equipmentCount = useMemo(
    () => inventoryItems.filter((i) => i.category === 'Gym equipment').length,
    [inventoryItems]
  );
  const needsServiceCount = useMemo(
    () => inventoryItems.filter((i) => i.condition !== 'Good').length,
    [inventoryItems]
  );

  const recentMovements = useMemo(() => inventoryMovements.slice(0, 4), [inventoryMovements]);

  const filteredItems = useMemo(() => {
    return inventoryItems.filter((item) => {
      const q = search.trim().toLowerCase();
      const matchesQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        (canViewInventoryPricing &&
          item.supplierInfo &&
          item.supplierInfo.toLowerCase().includes(q)) ||
        (item.maintenanceNotes && item.maintenanceNotes.toLowerCase().includes(q));
      const matchesCat = categoryFilter === 'all' || item.category === categoryFilter;
      const isLow = item.quantity <= item.minStockLevel && item.quantity > 0;
      const isOut = item.quantity === 0;
      const isHealthy = item.quantity > item.minStockLevel;
      const needsService = item.condition !== 'Good';

      let matchesStatus = true;
      if (stockStatusFilter === 'in_stock') matchesStatus = isHealthy;
      if (stockStatusFilter === 'low_stock') matchesStatus = isLow;
      if (stockStatusFilter === 'out_of_stock') matchesStatus = isOut;
      if (stockStatusFilter === 'needs_service') matchesStatus = needsService;

      return matchesQ && matchesCat && matchesStatus;
    });
  }, [inventoryItems, search, categoryFilter, stockStatusFilter]);

  const filteredMovements = useMemo(() => {
    const q = movementSearch.trim().toLowerCase();
    return inventoryMovements.filter((m) => {
      const matchesType = movementTypeFilter === 'all' || m.movementType === movementTypeFilter;
      const matchesQ =
        !q ||
        m.itemName.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q) ||
        m.recordedByName.toLowerCase().includes(q);
      return matchesType && matchesQ;
    });
  }, [inventoryMovements, movementTypeFilter, movementSearch]);

  const openCreate = () => {
    if (!canManageInventory) return;
    setIsNewItem(true);
    setEditingOriginalQty(0);
    setItemId(`inv_${Date.now().toString(36)}`);
    setName('');
    setCategory('Gym equipment');
    setDescription('');
    setQuantity('10');
    setQuantityChangeReason('');
    setUnit('pcs');
    setMinStockLevel('3');
    setPurchasePrice('');
    setSupplierInfo('');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setCondition('Good');
    setMaintenanceNotes('');
    setImageUrl('');
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (item: InventoryItemRecord) => {
    if (!canManageInventory) return;
    setIsNewItem(false);
    setEditingOriginalQty(item.quantity);
    setItemId(item.itemId);
    setName(item.name);
    setCategory(item.category);
    setDescription(item.description || '');
    setQuantity(String(item.quantity));
    setQuantityChangeReason('');
    setUnit(item.unit || 'pcs');
    setMinStockLevel(String(item.minStockLevel));
    setPurchasePrice(
      canViewInventoryPricing && item.purchasePriceInr !== undefined
        ? String(item.purchasePriceInr)
        : ''
    );
    setSupplierInfo(canViewInventoryPricing ? item.supplierInfo || '' : '');
    setPurchaseDate(item.purchaseDateIso || '');
    setCondition(item.condition);
    setMaintenanceNotes(item.maintenanceNotes || '');
    setImageUrl(item.imageUrl || '');
    setFormError('');
    setEditorOpen(true);
  };

  const openStockMovementModal = (
    item: InventoryItemRecord,
    presetType: InventoryMovementType = 'stock_added'
  ) => {
    if (!canManageInventory) return;
    const defaultRestockQty =
      presetType === 'stock_added' && item.quantity <= item.minStockLevel
        ? Math.max(1, item.minStockLevel * 2 - item.quantity)
        : 1;
    const defaultUnitCost =
      canViewInventoryPricing && typeof item.purchasePriceInr === 'number'
        ? item.purchasePriceInr
        : 0;

    setMovementModalItem(item);
    setMovementType(presetType);
    setMovementQty(String(defaultRestockQty));
    setAdjustedTargetQty(String(item.quantity));
    setMovementReason('');
    setMovementError('');
    setPendingMovementId(
      `mov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    );
    setLogAsExpense(false);
    setRestockUnitCost(defaultUnitCost > 0 ? String(defaultUnitCost) : '');
    setRestockTotalCost(
      defaultUnitCost > 0 ? String(Math.round(defaultUnitCost * defaultRestockQty * 100) / 100) : ''
    );
    setRestockTotalManual(false);
    setRestockDate(new Date().toISOString().slice(0, 10));
    setRestockSupplier(canViewInventoryPricing ? item.supplierInfo || '' : '');
    setRestockPaymentMethod('cash');
    setRestockExpenseCategory(suggestExpenseCategory(item.category));
    setRestockExpenseNote('');
    setRestockReceiptUrl('');
  };

  const openConditionModal = (item: InventoryItemRecord) => {
    if (!canManageInventory) return;
    setConditionModalItem(item);
    setQuickCondition(item.condition);
    setQuickMaintenanceNotes(item.maintenanceNotes || '');
  };

  const parsedFormQty = Math.max(0, Number.parseInt(quantity, 10) || 0);
  const editQuantityChanged = !isNewItem && parsedFormQty !== editingOriginalQty;

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Item name is required.');
      return;
    }
    if (editQuantityChanged && !quantityChangeReason.trim()) {
      setFormError('Please provide an audit reason when changing stock quantity.');
      return;
    }

    setSaving(true);
    try {
      const parsedMin = Math.max(0, Number.parseInt(minStockLevel, 10) || 0);
      const parsedPrice = purchasePrice.trim() ? Number.parseFloat(purchasePrice) : undefined;
      const nowIso = new Date().toISOString();
      const existingItem = inventoryItems.find((i) => i.itemId === itemId);

      const itemRecord: InventoryItemRecord = {
        itemId,
        name: name.trim().slice(0, 120),
        category,
        description: description.trim().slice(0, 500) || undefined,
        quantity: parsedFormQty,
        unit: unit.trim().slice(0, 20) || 'pcs',
        minStockLevel: parsedMin,
        purchasePriceInr: canViewInventoryPricing
          ? parsedPrice !== undefined && !Number.isNaN(parsedPrice) && parsedPrice >= 0
            ? parsedPrice
            : undefined
          : existingItem?.purchasePriceInr,
        supplierInfo: canViewInventoryPricing
          ? supplierInfo.trim().slice(0, 120) || undefined
          : existingItem?.supplierInfo,
        purchaseDateIso: purchaseDate || undefined,
        condition,
        maintenanceNotes: maintenanceNotes.trim().slice(0, 500) || undefined,
        imageUrl: imageUrl.trim().slice(0, 1000) || undefined,
        lastUpdatedByName: currentStaffName || 'Staff Member',
        lastUpdatedIso: nowIso,
        createdAtIso: isNewItem ? nowIso : existingItem?.createdAtIso || nowIso,
      };

      let movementToRecord: InventoryMovementRecord | undefined;
      if (isNewItem && parsedFormQty > 0) {
        movementToRecord = {
          movementId: `mov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          itemId,
          itemName: itemRecord.name,
          delta: parsedFormQty,
          previousQuantity: 0,
          newQuantity: parsedFormQty,
          movementType: 'stock_added',
          reason: 'Initial inventory item stock added',
          recordedByUid: currentStaffUid || 'staff_admin',
          recordedByName: currentStaffName || 'Staff Member',
          recordedByRole: staffRole,
          timestampIso: nowIso,
        };
      } else if (editQuantityChanged) {
        movementToRecord = {
          movementId: `mov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          itemId,
          itemName: itemRecord.name,
          delta: parsedFormQty - editingOriginalQty,
          previousQuantity: editingOriginalQty,
          newQuantity: parsedFormQty,
          movementType: 'adjusted',
          reason: quantityChangeReason.trim().slice(0, 240),
          recordedByUid: currentStaffUid || 'staff_admin',
          recordedByName: currentStaffName || 'Staff Member',
          recordedByRole: staffRole,
          timestampIso: nowIso,
        };
      }

      await onSaveInventoryItem(itemRecord, isNewItem, movementToRecord);
      setEditorOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const movementPreview = useMemo(() => {
    if (!movementModalItem) return { nextQty: 0, delta: 0, valid: false };
    const prev = movementModalItem.quantity;
    if (movementType === 'adjusted') {
      const target = Number.parseInt(adjustedTargetQty, 10);
      if (Number.isNaN(target) || target < 0) return { nextQty: prev, delta: 0, valid: false };
      const delta = target - prev;
      return { nextQty: target, delta, valid: delta !== 0 };
    }
    const qtyVal = Number.parseInt(movementQty, 10) || 0;
    if (qtyVal <= 0) return { nextQty: prev, delta: 0, valid: false };
    if (movementType === 'stock_added') {
      return { nextQty: prev + qtyVal, delta: qtyVal, valid: true };
    }
    if (qtyVal > prev) {
      return { nextQty: 0, delta: -prev, valid: false };
    }
    return { nextQty: prev - qtyVal, delta: -qtyVal, valid: true };
  }, [movementModalItem, movementType, movementQty, adjustedTargetQty]);

  const handleExecuteMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (movementBusy) return;
    setMovementError('');
    if (!movementModalItem) return;

    const prevQty = movementModalItem.quantity;
    if (movementType === 'adjusted') {
      const target = Number.parseInt(adjustedTargetQty, 10);
      if (Number.isNaN(target) || target < 0) {
        setMovementError('Counted quantity must be 0 or greater.');
        return;
      }
      if (target === prevQty) {
        setMovementError('Adjusted quantity must differ from current stock.');
        return;
      }
    } else {
      const qtyVal = Number.parseInt(movementQty, 10) || 0;
      if (qtyVal <= 0) {
        setMovementError('Quantity change must be at least 1.');
        return;
      }
      if (movementType !== 'stock_added' && qtyVal > prevQty) {
        setMovementError(
          `Cannot deduct ${qtyVal} ${movementModalItem.unit}; only ${prevQty} currently in stock.`
        );
        return;
      }
    }

    if (!movementReason.trim()) {
      setMovementError('Reason / audit note is required for every stock movement.');
      return;
    }

    const shouldCreateExpense =
      movementType === 'stock_added' && logAsExpense && canViewInventoryPricing;

    let optionalExpense: ExpenseRecord | undefined;
    const stableMovementId =
      pendingMovementId ||
      `mov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    if (!pendingMovementId) setPendingMovementId(stableMovementId);

    const parsedUnitCost = restockUnitCost.trim() ? Number.parseFloat(restockUnitCost) : undefined;
    const parsedTotalCost = restockTotalCost.trim()
      ? Number.parseFloat(restockTotalCost)
      : undefined;

    if (shouldCreateExpense) {
      if (parsedUnitCost !== undefined && (Number.isNaN(parsedUnitCost) || parsedUnitCost < 0)) {
        setMovementError('Unit cost must be 0 or greater.');
        return;
      }
      if (
        parsedTotalCost === undefined ||
        Number.isNaN(parsedTotalCost) ||
        parsedTotalCost <= 0
      ) {
        setMovementError('Total purchase cost must be greater than ₹0 when logging as an expense.');
        return;
      }
      if (!restockDate) {
        setMovementError('Purchase date is required when logging as an expense.');
        return;
      }
      if (!isSafeAttachmentUrl(restockReceiptUrl)) {
        setMovementError('Receipt / attachment URL must start with https:// or http://.');
        return;
      }
    }

    setMovementBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const qtyPurchased = movementPreview.delta;
      const expenseId = shouldCreateExpense ? `exp_${stableMovementId}` : undefined;
      const cleanSupplier =
        canViewInventoryPricing && restockSupplier.trim()
          ? restockSupplier.trim().slice(0, 120)
          : undefined;

      const updatedItem: InventoryItemRecord = {
        ...movementModalItem,
        quantity: movementPreview.nextQty,
        ...(movementType === 'stock_added'
          ? {
              purchaseDateIso: restockDate || movementModalItem.purchaseDateIso,
              ...(canViewInventoryPricing && parsedUnitCost !== undefined && !Number.isNaN(parsedUnitCost) && parsedUnitCost >= 0
                ? { purchasePriceInr: parsedUnitCost }
                : {}),
              ...(canViewInventoryPricing && cleanSupplier ? { supplierInfo: cleanSupplier } : {}),
            }
          : {}),
        lastUpdatedByName: currentStaffName || 'Staff Member',
        lastUpdatedIso: nowIso,
      };

      const movementRecord: InventoryMovementRecord = {
        movementId: stableMovementId,
        itemId: movementModalItem.itemId,
        itemName: movementModalItem.name,
        delta: movementPreview.delta,
        previousQuantity: prevQty,
        newQuantity: movementPreview.nextQty,
        movementType,
        reason: movementReason.trim().slice(0, 240),
        linkedExpenseId: expenseId,
        ...(movementType === 'stock_added' && canViewInventoryPricing
          ? {
              supplierName: cleanSupplier,
              unitCostInr:
                parsedUnitCost !== undefined && !Number.isNaN(parsedUnitCost)
                  ? parsedUnitCost
                  : undefined,
              purchaseDateIso: restockDate || undefined,
            }
          : {}),
        recordedByUid: currentStaffUid || 'staff_admin',
        recordedByName: currentStaffName || 'Staff Member',
        recordedByRole: staffRole,
        timestampIso: nowIso,
      };

      if (shouldCreateExpense && expenseId && parsedTotalCost !== undefined) {
        const noteParts = [
          `Restocked ${qtyPurchased} ${movementModalItem.unit} of ${movementModalItem.name}`,
          cleanSupplier ? `Supplier: ${cleanSupplier}` : '',
          parsedUnitCost !== undefined && !Number.isNaN(parsedUnitCost)
            ? `Unit cost: ₹${parsedUnitCost.toLocaleString('en-IN')}`
            : '',
          restockExpenseNote.trim() || movementReason.trim(),
        ].filter(Boolean);

        optionalExpense = {
          expenseId,
          title: `Restock: ${movementModalItem.name} (+${qtyPurchased} ${movementModalItem.unit})`.slice(
            0,
            140
          ),
          category: restockExpenseCategory,
          amountInr: Math.round(parsedTotalCost * 100) / 100,
          dateIso: restockDate,
          paymentMethod: restockPaymentMethod,
          description: noteParts.join(' · ').slice(0, 600),
          receiptUrl: restockReceiptUrl.trim().slice(0, 600) || undefined,
          linkedMovementId: stableMovementId,
          linkedInventoryItemId: movementModalItem.itemId,
          supplierName: cleanSupplier,
          unitCostInr:
            parsedUnitCost !== undefined && !Number.isNaN(parsedUnitCost)
              ? parsedUnitCost
              : undefined,
          quantityPurchased: qtyPurchased,
          recordedByUid: currentStaffUid || 'staff_admin',
          recordedByName: currentStaffName || 'Staff Member',
          recordedByRole: staffRole,
          createdAtIso: nowIso,
        };
      }

      await onRecordStockMovement(movementRecord, updatedItem, optionalExpense);
      setMovementModalItem(null);
      setMovementQty('1');
      setMovementReason('');
      setLogAsExpense(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to save stock update and expense. No changes were finalized.';
      setMovementError(msg);
    } finally {
      setMovementBusy(false);
    }
  };

  const handleSaveCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conditionModalItem) return;
    setConditionBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedItem: InventoryItemRecord = {
        ...conditionModalItem,
        condition: quickCondition,
        maintenanceNotes: quickMaintenanceNotes.trim().slice(0, 500) || undefined,
        lastUpdatedByName: currentStaffName || 'Staff Member',
        lastUpdatedIso: nowIso,
      };
      await onSaveInventoryItem(updatedItem, false);
      setConditionModalItem(null);
    } finally {
      setConditionBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <Package className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Gym Inventory &amp; Equipment Management</span>
          </h2>
          <p className="text-xs text-[#A3A3A3]">
            Track gym equipment conditions, supplies, retail stock, low-stock alerts, and full stock audit movements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Inventory sections"
            className="inline-flex flex-wrap items-center gap-1 bg-[#101010] border border-[#262626] rounded-lg p-1"
          >
            {(
              [
                { id: 'inventory' as const, label: `Inventory (${inventoryItems.length})` },
                {
                  id: 'alerts' as const,
                  label: alertItemsCount > 0 ? `Low-Stock Alerts (${alertItemsCount})` : 'Low-Stock Alerts',
                },
                { id: 'movements' as const, label: `Stock Audit Log (${inventoryMovements.length})` },
              ] as const
            ).map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(tab.id)}
                  className={`relative rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                    active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="inventory-subtab-pill"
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

          {canManageInventory ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Add Item</span>
            </button>
          ) : (
            <span className="inline-flex h-9 items-center rounded-lg border border-[#262626] bg-[#121212] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
              Read-Only Access
            </span>
          )}
        </div>
      </div>

      {/* Overview KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
        <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Total Items</p>
            <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">{totalItemsCount}</p>
          </div>
          <Boxes className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </div>

        <button
          type="button"
          onClick={() => setSubTab('alerts')}
          className="text-left bg-[#121212] p-4 flex items-center justify-between gap-3 hover:bg-[#171717] transition-colors cursor-pointer"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Low Stock</p>
            <p className={`text-[20px] leading-tight font-semibold tabular-nums ${lowStockCount > 0 ? 'text-[#F59E0B]' : 'text-white'}`}>{lowStockCount}</p>
          </div>
          <AlertTriangle className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={() => setSubTab('alerts')}
          className="text-left bg-[#121212] p-4 flex items-center justify-between gap-3 hover:bg-[#171717] transition-colors cursor-pointer"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Out of Stock</p>
            <p className={`text-[20px] leading-tight font-semibold tabular-nums ${outOfStockCount > 0 ? 'text-[#EF4444]' : 'text-white'}`}>{outOfStockCount}</p>
          </div>
          <ShieldAlert className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </button>

        <div className="bg-[#121212] p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Equipment</p>
            <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">{equipmentCount}</p>
          </div>
          <Package className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </div>

        <button
          type="button"
          onClick={() => {
            setSubTab('inventory');
            setStockStatusFilter('needs_service');
          }}
          className="text-left bg-[#121212] p-4 flex items-center justify-between gap-3 hover:bg-[#171717] transition-colors cursor-pointer"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Needs Service</p>
            <p className={`text-[20px] leading-tight font-semibold tabular-nums ${needsServiceCount > 0 ? 'text-[#F59E0B]' : 'text-white'}`}>{needsServiceCount}</p>
          </div>
          <Wrench className="h-4 w-4 text-[#525252] shrink-0" strokeWidth={1.75} />
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={`inventory-tab-${subTab}`}
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-5"
      >

      {/* Overview Recent Stock Updates Summary */}
      {subTab === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold tracking-tight text-white flex items-center gap-2">
                <History className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Recent Stock Updates</span>
              </h3>
              <button
                type="button"
                onClick={() => setSubTab('movements')}
                className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
              >
                View All ({inventoryMovements.length}) →
              </button>
            </div>
            {recentMovements.length === 0 ? (
              <p className="text-xs text-[#A3A3A3] py-2">
                No stock movements recorded yet. Use &ldquo;Stock +/-&rdquo; to log restocks, usage, damage, or counts.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {recentMovements.map((m) => (
                  <div
                    key={m.movementId}
                    className="rounded-lg border border-[#303030] bg-[#101010] p-3 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{m.itemName}</p>
                      <p className="text-[11px] text-[#A3A3A3] truncate">
                        {MOVEMENT_TYPE_LABELS[m.movementType]} · {m.reason}
                      </p>
                      <p className="text-[10px] text-[#737373] mt-1">
                        {m.recordedByName} · {formatDateTime(m.timestampIso)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                        m.delta > 0
                          ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-900'
                          : 'bg-red-950/60 text-[#EF4444] border border-red-900'
                      }`}
                    >
                      {m.delta > 0 ? (
                        <ArrowUpRight className="h-3 w-3" />
                      ) : (
                        <ArrowDownRight className="h-3 w-3" />
                      )}
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#161616] p-4 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold tracking-tight text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Stock Alert Monitor</span>
              </h3>
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${
                  alertItemsCount > 0
                    ? 'bg-[#19090A] border-[#451417] text-[#FCA5A5]'
                    : 'bg-[#121212] border-[#2E2E2E] text-[#D4D4D4]'
                }`}
              >
                {alertItemsCount > 0 ? `${alertItemsCount} Attention` : 'Healthy'}
              </span>
            </div>

            {alertItemsCount === 0 ? (
              <div className="flex items-center gap-2 text-xs text-[#A3A3A3] py-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>All inventory items are above minimum stock levels.</span>
              </div>
            ) : (
              <div className="space-y-1.5 text-xs">
                {[...outOfStockItems, ...lowStockItems].slice(0, 3).map((item) => (
                  <div
                    key={item.itemId}
                    className="flex items-center justify-between rounded-lg border border-[#303030] bg-[#101010] px-3 py-1.5"
                  >
                    <span className="text-white font-medium truncate pr-2">{item.name}</span>
                    <span
                      className={`font-mono text-[11px] font-bold shrink-0 ${
                        item.quantity === 0 ? 'text-[#EF4444]' : 'text-amber-400'
                      }`}
                    >
                      {item.quantity}/{item.minStockLevel} {item.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSubTab('alerts')}
              className="w-full h-8 rounded-lg border border-[#2E2E2E] bg-[#121212] text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:border-[#444444] cursor-pointer"
            >
              Open Low-Stock Alerts View ({alertItemsCount})
            </button>
          </div>
        </div>
      )}

      {subTab === 'inventory' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  canViewInventoryPricing
                    ? 'Search item name, description, supplier, or maintenance notes...'
                    : 'Search item name, description, or maintenance notes...'
                }
                className="w-full h-9 rounded-lg border border-[#303030] bg-[#0A0A0A] pl-8 pr-3 text-xs text-white"
              />
            </div>

            <div className="w-48">
              <CustomSelect
                value={categoryFilter}
                onChange={(val) => setCategoryFilter(val as typeof categoryFilter)}
                ariaLabel="Filter by category"
                options={[
                  { value: 'all', label: 'All Categories' },
                  ...CATEGORIES.map((c) => ({ value: c, label: c })),
                ]}
              />
            </div>

            <div className="w-52">
              <CustomSelect
                value={stockStatusFilter}
                onChange={(val) => setStockStatusFilter(val as typeof stockStatusFilter)}
                ariaLabel="Filter by stock status"
                align="right"
                options={[
                  { value: 'all', label: 'All Stock Status' },
                  { value: 'in_stock', label: 'Healthy Stock' },
                  { value: 'low_stock', label: 'Low Stock Alerts' },
                  { value: 'out_of_stock', label: 'Out of Stock' },
                  { value: 'needs_service', label: 'Needs Maintenance / Repair' },
                ]}
              />
            </div>
          </div>

          {/* Inventory Table */}
          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-[#262626] bg-[#161616] p-12 text-center text-xs text-[#A3A3A3]">
              <Boxes className="h-6 w-6 mx-auto mb-2 text-[#525252]" strokeWidth={1.75} />
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em]">No inventory items found matching your filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#303030] bg-[#181818]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    <th className="py-3 px-4">Item</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Stock Qty</th>
                    <th className="py-3 px-4">Min Stock</th>
                    {canViewInventoryPricing && <th className="py-3 px-4">Purchase Price</th>}
                    <th className="py-3 px-4">Condition</th>
                    <th className="py-3 px-4">Last Updated</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303030]/70">
                  {filteredItems.map((item) => {
                    const isLow = item.quantity <= item.minStockLevel && item.quantity > 0;
                    const isOut = item.quantity === 0;

                    return (
                      <tr key={item.itemId} className="hover:bg-[#181818]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {item.imageUrl ? (
                              <div className="h-10 w-10 rounded-lg overflow-hidden border border-[#282828] bg-[#101010] shrink-0">
                                <SmartMediaImage src={item.imageUrl} alt={item.name} />
                              </div>
                            ) : (
                              <div className="h-10 w-10 rounded-lg border border-[#303030] bg-[#181818] flex items-center justify-center text-[#737373] shrink-0">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                            <div>
                              <p className="font-semibold text-white">{item.name}</p>
                              {canViewInventoryPricing && item.supplierInfo && (
                                <p className="text-[11px] text-[#A3A3A3]">Supplier: {item.supplierInfo}</p>
                              )}
                              {item.description && (
                                <p className="text-[11px] text-[#737373] line-clamp-1 max-w-[260px]">
                                  {item.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="rounded border border-[#303030] bg-[#181818] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#D4D4D4] whitespace-nowrap">
                            {item.category}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-white tabular-nums whitespace-nowrap">
                              {item.quantity} {item.unit}
                            </span>
                            {isOut ? (
                              <span className="rounded bg-red-950/85 border border-red-900 px-1.5 py-0.5 text-[9px] font-bold text-red-400 uppercase whitespace-nowrap">
                                Out of Stock
                              </span>
                            ) : isLow ? (
                              <span className="rounded bg-amber-950/85 border border-amber-900 px-1.5 py-0.5 text-[9px] font-bold text-amber-400 uppercase whitespace-nowrap">
                                Low Stock
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#A3A3A3] whitespace-nowrap">
                          {item.minStockLevel} {item.unit}
                        </td>
                        {canViewInventoryPricing && (
                          <td className="py-3 px-4 font-mono text-white">
                            <div>{item.purchasePriceInr !== undefined ? formatInr(item.purchasePriceInr) : '—'}</div>
                            {item.purchaseDateIso && (
                              <div className="text-[10px] text-[#737373]">
                                {formatDateOnly(item.purchaseDateIso)}
                              </div>
                            )}
                          </td>
                        )}
                        <td className="py-3 px-4">
                          <div className="space-y-1">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${
                                item.condition === 'Good'
                                  ? 'border-emerald-900 bg-emerald-950/50 text-emerald-400'
                                  : item.condition === 'Unusable'
                                  ? 'border-red-900 bg-red-950/60 text-red-400'
                                  : 'border-amber-900 bg-amber-950/50 text-amber-400'
                              }`}
                            >
                              {item.condition}
                            </span>
                            {item.maintenanceNotes && (
                              <p className="text-[10px] text-[#9E9E9E] max-w-[180px] line-clamp-2">
                                {item.maintenanceNotes}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#9E9E9E] whitespace-nowrap">
                          <div className="font-mono text-[11px]">{formatDateOnly(item.lastUpdatedIso)}</div>
                          {item.lastUpdatedByName && (
                            <div className="text-[10px] text-[#737373]">by {item.lastUpdatedByName}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canManageInventory ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openStockMovementModal(item, 'stock_added')}
                                  className="rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-emerald-400 hover:border-emerald-500 cursor-pointer whitespace-nowrap"
                                  title="Add, Use, Damage, or Audit Stock"
                                >
                                  Stock +/-
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openConditionModal(item)}
                                  className="rounded border border-[#303030] bg-[#181818] p-1 text-amber-300 hover:border-amber-500 cursor-pointer"
                                  title="Update Equipment Condition & Maintenance Notes"
                                >
                                  <Wrench className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEdit(item)}
                                  className="rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteInventoryItem(item.itemId)}
                                  className="rounded border border-[#303030] bg-[#181818] p-1 text-[#FCA5A5] hover:border-[#DC2626] cursor-pointer"
                                  title="Delete item"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] uppercase text-[#737373]">View only</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'alerts' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Low-Stock &amp; Out-of-Stock Alerts ({alertItemsCount})</span>
              </h3>
              <p className="text-xs text-[#A3A3A3] mt-0.5">
                All items whose current quantity has reached or fallen below their configured minimum stock level.
              </p>
            </div>
          </div>

          {alertItemsCount === 0 ? (
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-10 text-center space-y-2">
              <CheckCircle2 className="h-6 w-6 mx-auto text-[#A3A3A3]" strokeWidth={1.75} />
              <p className="text-[13px] font-semibold tracking-tight text-white">No Low-Stock Alerts</p>
              <p className="text-xs text-[#A3A3A3]">
                Every item in your gym inventory is currently above its minimum stock threshold.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {outOfStockItems.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                    Out of Stock — Immediate Restock Needed ({outOfStockItems.length})
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {outOfStockItems.map((item) => (
                      <div
                        key={item.itemId}
                        className="rounded-xl border border-red-900/60 bg-[#180A0C] p-4 flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-red-950 border border-red-800 px-2 py-0.5 text-[10px] font-bold uppercase text-red-300">
                              Out of Stock
                            </span>
                            <span className="text-[11px] text-[#A3A3A3]">{item.category}</span>
                          </div>
                          <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                          <p className="text-xs text-[#FCA5A5] font-mono">
                            Current: 0 {item.unit} · Min required: {item.minStockLevel} {item.unit}
                          </p>
                          {canViewInventoryPricing && item.supplierInfo && (
                            <p className="text-[11px] text-[#9E9E9E]">Supplier: {item.supplierInfo}</p>
                          )}
                        </div>
                        {canManageInventory && (
                          <button
                            type="button"
                            onClick={() => openStockMovementModal(item, 'stock_added')}
                            className="shrink-0 h-9 rounded-lg bg-[#DC2626] px-3.5 text-xs font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                          >
                            Restock +
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lowStockItems.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    Running Low — At or Below Minimum Threshold ({lowStockItems.length})
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {lowStockItems.map((item) => (
                      <div
                        key={item.itemId}
                        className="rounded-xl border border-amber-900/50 bg-[#171209] p-4 flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-amber-950 border border-amber-800 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                              Low Stock
                            </span>
                            <span className="text-[11px] text-[#A3A3A3]">{item.category}</span>
                          </div>
                          <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                          <p className="text-xs text-amber-200 font-mono">
                            Current: {item.quantity} {item.unit} · Min threshold: {item.minStockLevel} {item.unit}
                          </p>
                          {canViewInventoryPricing && item.supplierInfo && (
                            <p className="text-[11px] text-[#9E9E9E]">Supplier: {item.supplierInfo}</p>
                          )}
                        </div>
                        {canManageInventory && (
                          <button
                            type="button"
                            onClick={() => openStockMovementModal(item, 'stock_added')}
                            className="shrink-0 h-9 rounded-lg border border-amber-700 bg-amber-950/60 px-3.5 text-xs font-bold uppercase text-amber-200 hover:bg-amber-900/60 cursor-pointer"
                          >
                            Restock +
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'movements' && (
        /* Stock Audit Log */
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <History className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Stock Movement History ({filteredMovements.length})</span>
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
                <input
                  type="search"
                  value={movementSearch}
                  onChange={(e) => setMovementSearch(e.target.value)}
                  placeholder="Search item, reason, staff..."
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#0A0A0A] pl-8 pr-3 text-xs text-white"
                />
              </div>
              <div className="w-48">
                <CustomSelect
                  value={movementTypeFilter}
                  onChange={(val) => setMovementTypeFilter(val as typeof movementTypeFilter)}
                  ariaLabel="Filter by movement type"
                  align="right"
                  options={[
                    { value: 'all', label: 'All Movement Types' },
                    ...(Object.keys(MOVEMENT_TYPE_LABELS) as InventoryMovementType[]).map((mt) => ({
                      value: mt,
                      label: MOVEMENT_TYPE_LABELS[mt],
                    })),
                  ]}
                />
              </div>
            </div>
          </div>

          {filteredMovements.length === 0 ? (
            <p className="text-xs text-[#A3A3A3]">No stock movements recorded matching your filters.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#303030] bg-[#101010]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    <th className="py-2.5 px-4">Date &amp; Time</th>
                    <th className="py-2.5 px-4">Item Name</th>
                    <th className="py-2.5 px-4">Movement</th>
                    <th className="py-2.5 px-4">Qty Changed</th>
                    <th className="py-2.5 px-4">Reason</th>
                    <th className="py-2.5 px-4">Staff Responsible</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303030]/70">
                  {filteredMovements.map((m) => (
                    <tr key={m.movementId} className="hover:bg-[#181818]">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#A3A3A3] whitespace-nowrap">
                        {formatDateTime(m.timestampIso)}
                      </td>
                      <td className="py-2.5 px-4 font-bold text-white">
                        <div>{m.itemName}</div>
                        {canViewInventoryPricing && m.linkedExpenseId && (
                          <span className="mt-1 inline-block rounded border border-emerald-900/70 bg-emerald-950/50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                            Expense Logged
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 uppercase text-[11px] font-semibold text-[#D4D4D4] whitespace-nowrap">
                        {MOVEMENT_TYPE_LABELS[m.movementType]}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold tabular-nums whitespace-nowrap">
                        <span className={m.delta > 0 ? 'text-emerald-400' : 'text-[#EF4444]'}>
                          {m.delta > 0 ? `+${m.delta}` : m.delta} ({m.previousQuantity} → {m.newQuantity})
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-[#9E9E9E]">
                        <div>{m.reason}</div>
                        {canViewInventoryPricing && (m.supplierName || m.unitCostInr !== undefined) && (
                          <div className="text-[10px] text-[#737373] mt-0.5">
                            {m.supplierName ? `Supplier: ${m.supplierName}` : ''}
                            {m.supplierName && m.unitCostInr !== undefined ? ' · ' : ''}
                            {m.unitCostInr !== undefined ? `Unit cost: ${formatInr(m.unitCostInr)}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[#B8B8B8] whitespace-nowrap">
                        {m.recordedByName}{' '}
                        <span className="text-[10px] uppercase text-[#A3A3A3]">({m.recordedByRole})</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      </motion.div>
      </AnimatePresence>

      {/* Add / Edit Inventory Item Modal */}
      <AnimatePresence>
      {editorOpen && (
        <motion.div
          key="inventory-editor-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setEditorOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                {isNewItem ? 'Add Inventory Item' : 'Edit Inventory Item'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-xs text-[#FCA5A5]"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveItem} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Item Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rubber Hex Dumbbell 15kg"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Category</label>
                  <CustomSelect
                    value={category}
                    onChange={(val) => setCategory(val as InventoryCategory)}
                    ariaLabel="Item category"
                    align="right"
                    options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Quantity</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Unit</label>
                  <input
                    type="text"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="pcs / kg / bottles"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Min Stock Level
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={minStockLevel}
                    onChange={(e) => setMinStockLevel(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white font-mono"
                  />
                </div>
              </div>

              {editQuantityChanged && (
                <div className="rounded-lg border border-amber-800/70 bg-amber-950/30 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase text-amber-300 flex items-center gap-1.5">
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Stock Audit Reason Required
                    </span>
                    <span className="font-mono text-white">
                      {editingOriginalQty} → {parsedFormQty} (
                      {parsedFormQty - editingOriginalQty > 0
                        ? `+${parsedFormQty - editingOriginalQty}`
                        : parsedFormQty - editingOriginalQty}
                      )
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    value={quantityChangeReason}
                    onChange={(e) => setQuantityChangeReason(e.target.value)}
                    placeholder="Reason for quantity adjustment (logged in audit history)"
                    className="w-full h-9 rounded-lg border border-amber-700/60 bg-[#0A0A0A] px-3 text-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {canViewInventoryPricing && (
                  <div>
                    <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                      Purchase Price (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={purchasePrice}
                      onChange={(e) => setPurchasePrice(e.target.value)}
                      placeholder="2500"
                      className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white font-mono"
                    />
                  </div>
                )}
                <div className={canViewInventoryPricing ? '' : 'sm:col-span-2'}>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Condition</label>
                  <CustomSelect
                    value={condition}
                    onChange={(val) => setCondition(val as ItemCondition)}
                    ariaLabel="Item condition"
                    align="right"
                    options={CONDITIONS.map((cond) => ({ value: cond, label: cond }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {canViewInventoryPricing && (
                  <div>
                    <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                      Supplier Info (Optional)
                    </label>
                    <input
                      type="text"
                      value={supplierInfo}
                      onChange={(e) => setSupplierInfo(e.target.value)}
                      placeholder="e.g. FitPro Equipment Co."
                      className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white"
                    />
                  </div>
                )}
                <div className={canViewInventoryPricing ? '' : 'sm:col-span-2'}>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Purchase / Stock Date (Optional)
                  </label>
                  <CustomDatePicker
                    value={purchaseDate}
                    onChange={setPurchaseDate}
                    placeholder="Select date"
                    ariaLabel="Purchase date"
                    align="right"
                    allowClear
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Description / Storage Location
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Floor zone, specification, warranty details..."
                  className="w-full rounded-lg border border-[#303030] bg-[#0A0A0A] p-3 text-white"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Maintenance Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={maintenanceNotes}
                  onChange={(e) => setMaintenanceNotes(e.target.value)}
                  placeholder="Inspection status, repair schedule, technician remarks..."
                  className="w-full rounded-lg border border-[#303030] bg-[#0A0A0A] p-3 text-white"
                />
              </div>

              <ImageSourceInput
                value={imageUrl}
                onChange={setImageUrl}
                label="Item Photo (Optional)"
              />

              <div className="flex justify-end gap-2 pt-3 border-t border-[#303030]">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Item'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Stock Movement Modal (+ / - / Usage / Damage / Audit Adjustment + Optional Expense) */}
      <AnimatePresence>
      {movementModalItem && (
        <motion.div
          key="stock-movement-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setMovementModalItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <div className="space-y-0.5">
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  {movementModalItem.name}
                </h3>
                <p className="text-xs text-[#A3A3A3]">Stock movement and audit</p>
              </div>
              <button
                type="button"
                onClick={() => setMovementModalItem(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {movementError && (
              <div
                role="alert"
                className="rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-xs text-[#FCA5A5]"
              >
                {movementError}
              </div>
            )}

            <form onSubmit={handleExecuteMovement} className="space-y-3.5 text-xs">
              <div className="rounded-lg bg-[#0A0A0A] p-3 border border-[#303030] flex items-center justify-between">
                <div>
                  <span className="text-[#A3A3A3] uppercase font-semibold block">Current Stock</span>
                  <span className="text-[10px] text-[#737373]">
                    Min threshold: {movementModalItem.minStockLevel} {movementModalItem.unit}
                  </span>
                </div>
                <span className="font-mono text-sm font-bold text-white">
                  {movementModalItem.quantity} {movementModalItem.unit}
                </span>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Movement Type
                </label>
                <CustomSelect
                  value={movementType}
                  onChange={(val) => {
                    const nextType = val as InventoryMovementType;
                    setMovementType(nextType);
                    setMovementError('');
                    if (nextType !== 'stock_added') {
                      setLogAsExpense(false);
                    }
                    if (nextType === 'adjusted') {
                      setAdjustedTargetQty(String(movementModalItem.quantity));
                    }
                  }}
                  ariaLabel="Movement type"
                  options={[
                    { value: 'stock_added', label: 'Add Stock (Restock / Purchase)' },
                    { value: 'stock_used', label: 'Record Stock Usage' },
                    { value: 'damaged', label: 'Record Damaged Item' },
                    { value: 'lost', label: 'Record Lost / Missing Item' },
                    { value: 'adjusted', label: 'Adjust Count (Audit Up / Down)' },
                  ]}
                />
              </div>

              {movementType === 'adjusted' ? (
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Verified Physical Count ({movementModalItem.unit})
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={adjustedTargetQty}
                    onChange={(e) => setAdjustedTargetQty(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white font-mono"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Quantity ({movementModalItem.unit})
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={movementType === 'stock_added' ? undefined : movementModalItem.quantity}
                    value={movementQty}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMovementQty(val);
                      if (movementType === 'stock_added' && !restockTotalManual) {
                        const qNum = Number.parseInt(val, 10) || 0;
                        const uNum = Number.parseFloat(restockUnitCost);
                        if (qNum > 0 && !Number.isNaN(uNum) && uNum >= 0) {
                          setRestockTotalCost(String(Math.round(qNum * uNum * 100) / 100));
                        }
                      }
                    }}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white font-mono"
                  />
                </div>
              )}

              <div className="rounded-lg border border-[#303030] bg-[#101010] px-3 py-2 flex items-center justify-between">
                <span className="text-[#A3A3A3]">Resulting Stock:</span>
                <span
                  className={`font-mono font-bold ${
                    movementPreview.delta > 0
                      ? 'text-emerald-400'
                      : movementPreview.delta < 0
                      ? 'text-[#EF4444]'
                      : 'text-[#A3A3A3]'
                  }`}
                >
                  {movementModalItem.quantity} → {movementPreview.nextQty} {movementModalItem.unit} (
                  {movementPreview.delta > 0 ? `+${movementPreview.delta}` : movementPreview.delta})
                </span>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Reason / Audit Notes
                </label>
                <input
                  type="text"
                  required
                  value={movementReason}
                  onChange={(e) => setMovementReason(e.target.value)}
                  placeholder="e.g. Monthly supplier delivery / Physical audit count"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white"
                />
              </div>

              {movementType === 'stock_added' && canViewInventoryPricing && (
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <CustomCheckbox
                      checked={logAsExpense}
                      onChange={setLogAsExpense}
                      label={
                        <span>
                          <span className="font-semibold uppercase text-white block text-[11px] tracking-[0.06em]">
                            Log as Expense (Optional)
                          </span>
                          <span className="text-xs text-[#A3A3A3]">
                            Record this restock purchase directly in the Gym Expenses Ledger.
                          </span>
                        </span>
                      }
                    />
                  </div>

                  {logAsExpense && (
                    <div className="space-y-3 border-t border-[#303030] pt-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#B8B8B8] mb-1">
                            Unit Cost (INR)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={restockUnitCost}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRestockUnitCost(val);
                              setRestockTotalManual(false);
                              const qNum = Number.parseInt(movementQty, 10) || 0;
                              const uNum = Number.parseFloat(val);
                              if (qNum > 0 && !Number.isNaN(uNum) && uNum >= 0) {
                                setRestockTotalCost(String(Math.round(qNum * uNum * 100) / 100));
                              }
                            }}
                            placeholder="e.g. 500"
                            className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#B8B8B8] mb-1">
                            Total Purchase Cost (INR) <span className="text-[#EF4444]">*</span>
                          </label>
                          <input
                            type="number"
                            required={logAsExpense}
                            min={1}
                            step="0.01"
                            value={restockTotalCost}
                            onChange={(e) => {
                              setRestockTotalManual(true);
                              setRestockTotalCost(e.target.value);
                            }}
                            placeholder="Auto from Qty × Unit Cost"
                            className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#B8B8B8] mb-1">
                            Purchase Date <span className="text-[#EF4444]">*</span>
                          </label>
                          <CustomDatePicker
                            value={restockDate}
                            onChange={setRestockDate}
                            placeholder="Select date"
                            ariaLabel="Restock purchase date"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#B8B8B8] mb-1">
                            Payment Method
                          </label>
                          <CustomSelect
                            value={restockPaymentMethod}
                            onChange={(val) =>
                              setRestockPaymentMethod(val as PaymentMethodType)
                            }
                            ariaLabel="Restock payment method"
                            align="right"
                            options={[
                              { value: 'cash', label: 'Cash' },
                              { value: 'upi', label: 'UPI' },
                              { value: 'bank_transfer', label: 'Bank Transfer' },
                              { value: 'card', label: 'Card' },
                            ]}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#B8B8B8] mb-1">
                            Supplier Name (Optional)
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            value={restockSupplier}
                            onChange={(e) => setRestockSupplier(e.target.value)}
                            placeholder="e.g. FitPro Distributors"
                            className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#B8B8B8] mb-1">
                            Expense Category
                          </label>
                          <CustomSelect
                            value={restockExpenseCategory}
                            onChange={(val) =>
                              setRestockExpenseCategory(val as ExpenseCategory)
                            }
                            ariaLabel="Restock expense category"
                            align="right"
                            options={RESTOCK_EXPENSE_CATEGORIES.map((cat) => ({
                              value: cat,
                              label: cat,
                            }))}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-[#B8B8B8] mb-1">
                          Expense Note (Optional)
                        </label>
                        <input
                          type="text"
                          maxLength={240}
                          value={restockExpenseNote}
                          onChange={(e) => setRestockExpenseNote(e.target.value)}
                          placeholder="Invoice #, bill remarks..."
                          className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-[#B8B8B8] mb-1">
                          Bill / Receipt Link (Optional URL)
                        </label>
                        <input
                          type="url"
                          maxLength={600}
                          value={restockReceiptUrl}
                          onChange={(e) => setRestockReceiptUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#303030]">
                <button
                  type="button"
                  onClick={() => setMovementModalItem(null)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={movementBusy || !movementPreview.valid}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {movementBusy
                    ? 'Saving...'
                    : movementType === 'stock_added' && logAsExpense && canViewInventoryPricing
                    ? 'Confirm Restock & Log Expense'
                    : 'Confirm Stock Change'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Equipment Condition & Maintenance Notes Modal */}
      <AnimatePresence>
      {conditionModalItem && (
        <motion.div
          key="condition-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setConditionModalItem(null)}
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
              <div className="space-y-0.5">
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  {conditionModalItem.name}
                </h3>
                <p className="text-xs text-[#A3A3A3]">Condition &amp; maintenance</p>
              </div>
              <button
                type="button"
                onClick={() => setConditionModalItem(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCondition} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Equipment / Item Condition
                </label>
                <CustomSelect
                  value={quickCondition}
                  onChange={(val) => setQuickCondition(val as ItemCondition)}
                  ariaLabel="Equipment condition"
                  options={CONDITIONS.map((cond) => ({ value: cond, label: cond }))}
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Maintenance Notes
                </label>
                <textarea
                  rows={3}
                  value={quickMaintenanceNotes}
                  onChange={(e) => setQuickMaintenanceNotes(e.target.value)}
                  placeholder="Describe repair issues, scheduled technician visit, or inspection result..."
                  className="w-full rounded-lg border border-[#303030] bg-[#0A0A0A] p-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#303030]">
                <button
                  type="button"
                  onClick={() => setConditionModalItem(null)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={conditionBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {conditionBusy ? 'Updating...' : 'Save Condition'}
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
