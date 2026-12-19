import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Boxes,
  Calculator,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Globe2,
  Image as ImageIcon,
  LayoutGrid,
  List,
  LogIn,
  LogOut,
  PackageCheck,
  PackagePlus,
  Plus,
  Printer,
  ScanEye,
  Search,
  Sparkles,
  Trash2,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  OperationType,
  signInWithGooglePopup,
  signOutUser,
} from './firebase';
import type {
  CurrencyCode,
  Customer,
  ForeignOrder,
  MovementType,
  OrderStatus,
  Product,
  ReconcileStatus,
  StockMovement,
  WarehouseSetting,
} from './types';
import {
  COUNTRY_LABELS,
  CURRENCY_SYMBOLS,
  CUSTOMER_TIER_META,
  MOVEMENT_TYPE_META,
  ORDER_STATUS_META,
  RECONCILE_STATUS_META,
} from './types';
import {
  computeLandingUnitCostVnd,
  DEFAULT_WAREHOUSE_SETTING,
  exportMovementsCsv,
  exportOrdersCsv,
  exportProductsInventoryCsv,
  formatDateTime,
  formatNumber,
  formatVnd,
  generateCode,
  getRateForCurrency,
  printInventorySheet,
  printStockVoucher,
} from './utils/warehouse';
import { buildSampleDataset } from './data/sampleData';
import {
  CustomerModal,
  type CustomerDraft,
  type MovementDraft,
  type OrderDraft,
  OrderModal,
  type ProductDraft,
  ProductModal,
  StockMovementModal,
} from './components/EntityModals';
import { ImageCompareModal } from './components/ImageCompareModal';

type ActiveTab = 'overview' | 'orders' | 'inventory' | 'reconcile' | 'movements' | 'partners';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsStandaloneSignIn, setNeedsStandaloneSignIn] = useState(isEmbeddedPreview());
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');

  // Explicit workspace state (always defaults to user's own UID warehouse, never auto-hijacked)
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [ownSetting, setOwnSetting] = useState<WarehouseSetting | null>(null);
  const [joinedWarehouses, setJoinedWarehouses] = useState<WarehouseSetting[]>([]);
  const [pendingInvites, setPendingInvites] = useState<WarehouseSetting[]>([]);

  // Active warehouse collections
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<ForeignOrder[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  // Filters & UI states
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [orderTierFilter, setOrderTierFilter] = useState<string>('ALL');

  const [invSearch, setInvSearch] = useState('');
  const [invStockFilter, setInvStockFilter] = useState<'ALL' | 'LOW' | 'OUT'>('ALL');
  const [invViewMode, setInvViewMode] = useState<'table' | 'catalog'>('table');

  const [reconcileFilter, setReconcileFilter] = useState<'ALL' | ReconcileStatus>('ALL');
  const [movTypeFilter, setMovTypeFilter] = useState<'ALL' | MovementType>('ALL');

  // Quick Landing Cost Calculator on Overview
  const [calcCurr, setCalcCurr] = useState<CurrencyCode>('CNY');
  const [calcPrice, setCalcPrice] = useState<number>(85);
  const [calcQty, setCalcQty] = useState<number>(20);
  const [calcWeight, setCalcWeight] = useState<number>(12);
  const [calcFee, setCalcFee] = useState<number>(100000);

  // Modals
  const [productModalState, setProductModalState] = useState<{
    open: boolean;
    editing?: Product | null;
  }>({ open: false });
  const [orderModalState, setOrderModalState] = useState<{
    open: boolean;
    editing?: ForeignOrder | null;
  }>({ open: false });
  const [movementModalState, setMovementModalState] = useState<{
    open: boolean;
    defaultType?: MovementType;
    defaultProductId?: string;
  }>({ open: false });
  const [customerModalState, setCustomerModalState] = useState<{
    open: boolean;
    editing?: Customer | null;
  }>({ open: false });
  const [compareOrder, setCompareOrder] = useState<ForeignOrder | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  // Settings form state
  const [teamEmailInput, setTeamEmailInput] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Compute effective activeWarehouseId (strictly user.uid unless user explicitly selected an accepted warehouse)
  const activeWarehouseId = useMemo(() => {
    if (!user) return '';
    if (
      selectedWarehouseId &&
      selectedWarehouseId !== user.uid &&
      joinedWarehouses.some((w) => w.id === selectedWarehouseId && w.memberIds.includes(user.uid))
    ) {
      return selectedWarehouseId;
    }
    return user.uid;
  }, [user, selectedWarehouseId, joinedWarehouses]);

  const isViewingOwnWarehouse = !user || activeWarehouseId === user.uid;

  const activeSetting: WarehouseSetting = useMemo(() => {
    if (user && activeWarehouseId !== user.uid) {
      const teamWh = joinedWarehouses.find((w) => w.id === activeWarehouseId);
      if (teamWh) return teamWh;
    }
    if (ownSetting) return ownSetting;
    return {
      id: user?.uid || 'default',
      ...DEFAULT_WAREHOUSE_SETTING,
      ownerId: user?.uid || '',
      ownerEmail: (user?.email || '').toLowerCase(),
      invitedEmails: [],
      memberIds: user ? [user.uid] : [],
      updatedAt: 0,
    };
  }, [user, activeWarehouseId, joinedWarehouses, ownSetting]);

  const [settingDraft, setSettingDraft] = useState(DEFAULT_WAREHOUSE_SETTING);
  const [invitedEmailsDraft, setInvitedEmailsDraft] = useState<string[]>([]);
  const [memberIdsDraft, setMemberIdsDraft] = useState<string[]>([]);

  useEffect(() => {
    setSettingDraft({
      warehouseName: activeSetting.warehouseName,
      warehousePhone: activeSetting.warehousePhone,
      warehouseAddress: activeSetting.warehouseAddress,
      rateCNY: activeSetting.rateCNY,
      rateKRW: activeSetting.rateKRW,
      rateJPY: activeSetting.rateJPY,
      rateUSD: activeSetting.rateUSD,
      rateTHB: activeSetting.rateTHB,
      rateEUR: activeSetting.rateEUR,
      defaultShippingPerKg: activeSetting.defaultShippingPerKg,
    });
    setInvitedEmailsDraft(activeSetting.invitedEmails || []);
    setMemberIdsDraft(activeSetting.memberIds || (user ? [user.uid] : []));
  }, [activeSetting, user]);

  // 1. Auth state + WarehouseSetting listeners (own doc + joined memberIds + pending invitedEmails)
  useEffect(() => {
    let unsubs: Unsubscribe[] = [];

    const cleanup = () => {
      unsubs.forEach((u) => u());
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      cleanup();
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setSelectedWarehouseId('');
        setOwnSetting(null);
        setJoinedWarehouses([]);
        setPendingInvites([]);
        setProducts([]);
        setOrders([]);
        setMovements([]);
        setCustomers([]);
        return;
      }

      setSelectedWarehouseId((prev) => prev || currentUser.uid);

      // Own warehouseSettings doc
      unsubs.push(
        onSnapshot(
          doc(db, 'warehouseSettings', currentUser.uid),
          (snap) => {
            if (snap.exists()) {
              setOwnSetting({
                ...(snap.data() as Omit<WarehouseSetting, 'id'>),
                id: snap.id,
              });
            } else {
              setOwnSetting(null);
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `warehouseSettings/${currentUser.uid}`)
        )
      );

      // Accepted team warehouses where currentUser.uid is in memberIds
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'warehouseSettings'),
            where('memberIds', 'array-contains', currentUser.uid)
          ),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ ...(d.data() as Omit<WarehouseSetting, 'id'>), id: d.id }))
              .filter((w) => w.ownerId !== currentUser.uid);
            setJoinedWarehouses(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'warehouseSettings')
        )
      );

      // Two-party pending invitations where verified email is in invitedEmails
      if (currentUser.email && currentUser.emailVerified) {
        const lowerEmail = currentUser.email.toLowerCase();
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'warehouseSettings'),
              where('invitedEmails', 'array-contains', lowerEmail)
            ),
            (snap) => {
              const invites = snap.docs
                .map((d) => ({ ...(d.data() as Omit<WarehouseSetting, 'id'>), id: d.id }))
                .filter(
                  (w) => w.ownerId !== currentUser.uid && !w.memberIds.includes(currentUser.uid)
                );
              setPendingInvites(invites);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'warehouseSettings')
          )
        );
      }
    });

    return () => {
      cleanup();
      unsubAuth();
    };
  }, []);

  // 2. Scoped data listeners for the explicitly selected activeWarehouseId
  useEffect(() => {
    if (!user || !activeWarehouseId) {
      setProducts([]);
      setOrders([]);
      setMovements([]);
      setCustomers([]);
      return;
    }

    const unsubs: Unsubscribe[] = [];

    const subscribeCollection = <T extends { id: string; createdAt?: number; updatedAt?: number }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const q = query(collection(db, colName), where('ownerId', '==', activeWarehouseId));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const rows = snap.docs
              .map((d) => ({ ...(d.data() as Omit<T, 'id'>), id: d.id } as T))
              .sort((a, b) => (b.createdAt ?? b.updatedAt ?? 0) - (a.createdAt ?? a.updatedAt ?? 0));
            setter(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, colName)
        )
      );
    };

    subscribeCollection<Product>('products', setProducts);
    subscribeCollection<ForeignOrder>('orders', setOrders);
    subscribeCollection<StockMovement>('stockMovements', setMovements);
    subscribeCollection<Customer>('customers', setCustomers);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, activeWarehouseId]);

  const requireSignedInUser = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    const res = await signInWithGooglePopup();
    if (res.needsStandaloneTab) {
      setNeedsStandaloneSignIn(true);
    }
    if (res.errorMessage) {
      setNotice({ tone: 'error', text: res.errorMessage });
    }
    return res.user;
  };

  const getRecordAttribution = (currentUser: User) => {
    const targetOwnerId = activeWarehouseId || currentUser.uid;
    return {
      ownerId: targetOwnerId,
      createdByUid: currentUser.uid,
      createdByEmail: (currentUser.email || '').toLowerCase(),
    };
  };

  // Two-party invitation acceptance: append ONLY currentUser.uid to memberIds
  const handleAcceptInvite = async (inviteWh: WarehouseSetting) => {
    const u = await requireSignedInUser();
    if (!u) return;
    try {
      const nextMembers = Array.from(new Set([...inviteWh.memberIds, u.uid]));
      await updateDoc(doc(db, 'warehouseSettings', inviteWh.id), {
        memberIds: nextMembers,
        updatedAt: Date.now(),
      });
      setSelectedWarehouseId(inviteWh.id);
      setNotice({
        tone: 'success',
        text: `Đã tham gia kho team "${inviteWh.warehouseName}" và chuyển sang không gian làm việc chung!`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `warehouseSettings/${inviteWh.id}`);
    }
  };

  const handleLeaveSharedWarehouse = async (sharedWh: WarehouseSetting) => {
    const u = await requireSignedInUser();
    if (!u) return;
    if (!window.confirm(`Rời khỏi kho team "${sharedWh.warehouseName}"?`)) return;
    try {
      const nextMembers = sharedWh.memberIds.filter((id) => id !== u.uid);
      await updateDoc(doc(db, 'warehouseSettings', sharedWh.id), {
        memberIds: nextMembers,
        updatedAt: Date.now(),
      });
      setSelectedWarehouseId(u.uid);
      setNotice({ tone: 'success', text: `Đã rời khỏi kho "${sharedWh.warehouseName}".` });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `warehouseSettings/${sharedWh.id}`);
    }
  };

  // Seed realistic sample warehouse data
  const handleSeedDemoData = async () => {
    const u = await requireSignedInUser();
    if (!u) return;
    setSeeding(true);
    setNotice(null);
    try {
      const attr = getRecordAttribution(u);
      const dataset = buildSampleDataset(attr.ownerId, attr.createdByUid, attr.createdByEmail);
      const batch = writeBatch(db);

      if (attr.ownerId === u.uid && !ownSetting) {
        batch.set(doc(db, 'warehouseSettings', u.uid), {
          ...DEFAULT_WAREHOUSE_SETTING,
          ownerId: u.uid,
          ownerEmail: attr.createdByEmail,
          invitedEmails: [],
          memberIds: [u.uid],
          updatedAt: Date.now(),
        });
      }

      dataset.products.forEach(({ id, ...data }) => {
        batch.set(doc(db, 'products', id), data);
      });
      dataset.orders.forEach(({ id, ...data }) => {
        batch.set(doc(db, 'orders', id), data);
      });
      dataset.movements.forEach(({ id, ...data }) => {
        batch.set(doc(db, 'stockMovements', id), data);
      });
      dataset.customers.forEach(({ id, ...data }) => {
        batch.set(doc(db, 'customers', id), data);
      });

      await batch.commit();
      setNotice({
        tone: 'success',
        text: 'Đã nạp bộ dữ liệu mẫu Kho Buôn (Sản phẩm, Đơn order Trung/Hàn/Mỹ, Ảnh đối chiếu và Phiếu xuất nhập kho)!',
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'sampleSeed');
      } catch (formatted) {
        setNotice({
          tone: 'error',
          text: formatted instanceof Error ? formatted.message : 'Không thể nạp dữ liệu mẫu.',
        });
      }
    } finally {
      setSeeding(false);
    }
  };

  // CRUD: Products
  const handleSaveProduct = async (draft: ProductDraft, existingId?: string) => {
    const u = await requireSignedInUser();
    if (!u) throw new Error('Vui lòng đăng nhập Google để lưu dữ liệu kho.');
    const now = Date.now();

    try {
      if (existingId) {
        await updateDoc(doc(db, 'products', existingId), {
          ...draft,
          updatedAt: now,
        });
        setNotice({ tone: 'success', text: `Đã cập nhật mặt hàng ${draft.sku}.` });
      } else {
        const attr = getRecordAttribution(u);
        const newRef = doc(collection(db, 'products'));
        await setDoc(newRef, {
          ...draft,
          ...attr,
          createdAt: now,
          updatedAt: now,
        });
        setNotice({ tone: 'success', text: `Đã thêm mặt hàng ${draft.sku} vào kho.` });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existingId ? OperationType.UPDATE : OperationType.CREATE,
        'products'
      );
    }
  };

  const handleDeleteDoc = async (colName: string, id: string, label: string) => {
    const u = await requireSignedInUser();
    if (!u) return;
    if (!window.confirm(`Bạn có chắc chắn muốn xóa ${label}?`)) return;
    try {
      await deleteDoc(doc(db, colName, id));
      setNotice({ tone: 'success', text: `Đã xóa ${label}.` });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
      } catch {
        setNotice({
          tone: 'error',
          text: 'Chỉ chủ kho hoặc người trực tiếp tạo bản ghi mới có quyền xóa.',
        });
      }
    }
  };

  // CRUD: Foreign Orders
  const handleSaveOrder = async (draft: OrderDraft, existingId?: string) => {
    const u = await requireSignedInUser();
    if (!u) throw new Error('Vui lòng đăng nhập Google để lưu đơn order.');
    const now = Date.now();
    try {
      if (existingId) {
        await updateDoc(doc(db, 'orders', existingId), {
          ...draft,
          updatedAt: now,
        });
        setNotice({ tone: 'success', text: `Đã cập nhật đơn order ${draft.orderCode}.` });
      } else {
        const attr = getRecordAttribution(u);
        const newRef = doc(collection(db, 'orders'));
        await setDoc(newRef, {
          ...draft,
          ...attr,
          createdAt: now,
          updatedAt: now,
        });
        setNotice({ tone: 'success', text: `Đã tạo đơn nhận order ${draft.orderCode}.` });
      }
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'orders');
    }
  };

  const handleAdvanceOrderStatus = async (order: ForeignOrder, nextStatus: OrderStatus) => {
    const u = await requireSignedInUser();
    if (!u) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        receivedQty:
          nextStatus === 'vn_warehouse' && order.receivedQty === 0
            ? order.quantity
            : order.receivedQty,
        updatedAt: Date.now(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  // Import arrived foreign order directly into warehouse stock + create StockMovement
  const importOrderIntoWarehouseStock = async (
    order: ForeignOrder,
    qtyToImport: number,
    overrideArrivalImage?: string
  ) => {
    const u = await requireSignedInUser();
    if (!u) return;
    if (order.importedToStock || qtyToImport <= 0) return;

    const now = Date.now();
    const attr = getRecordAttribution(u);
    const batch = writeBatch(db);

    const targetProd = products.find(
      (p) =>
        (order.productId && p.id === order.productId) ||
        (order.productSku && p.sku.toLowerCase() === order.productSku.toLowerCase())
    );

    let productId = targetProd?.id || '';
    const productSku = targetProd?.sku || order.productSku || generateCode('SKU');
    const stockBefore = targetProd ? targetProd.stockQty : 0;
    const stockAfter = stockBefore + qtyToImport;

    if (targetProd) {
      batch.update(doc(db, 'products', targetProd.id), {
        stockQty: stockAfter,
        costPrice: order.estimatedUnitCostVnd || targetProd.costPrice,
        updatedAt: now,
      });
    } else {
      const newProdRef = doc(collection(db, 'products'));
      productId = newProdRef.id;
      const autoWholesale =
        order.saleTier === 'wholesale' && order.unitSellPriceVnd > 0
          ? order.unitSellPriceVnd
          : Math.round(order.estimatedUnitCostVnd * 1.18);
      const autoRetail =
        order.saleTier === 'retail' && order.unitSellPriceVnd > 0
          ? order.unitSellPriceVnd
          : Math.round(order.estimatedUnitCostVnd * 1.42);

      batch.set(newProdRef, {
        sku: productSku,
        name: order.productName,
        category: 'Hàng order mới về',
        originCountry: order.sourceCountry,
        unit: 'Cái',
        shelfLocation: 'Khu Hàng Mới Về',
        foreignPrice: order.foreignUnitPrice,
        foreignCurrency: order.foreignCurrency,
        costPrice: order.estimatedUnitCostVnd,
        wholesalePrice: autoWholesale,
        minWholesaleQty: 10,
        retailPrice: autoRetail,
        stockQty: stockAfter,
        minStockAlert: 10,
        imageUrl: overrideArrivalImage || order.arrivalImage || order.orderImage || '',
        supplierName: order.sourcePlatform || '',
        sourceLink: order.sourceLink || '',
        notes: `Tự động tạo từ đơn order ${order.orderCode}`,
        ...attr,
        createdAt: now,
        updatedAt: now,
      });
    }

    const movRef = doc(collection(db, 'stockMovements'));
    batch.set(movRef, {
      movementCode: generateCode('NK'),
      type: 'import',
      productId,
      productSku,
      productName: order.productName,
      quantity: qtyToImport,
      stockBefore,
      stockAfter,
      unitPriceVnd: order.estimatedUnitCostVnd,
      totalAmountVnd: Math.round(order.estimatedUnitCostVnd * qtyToImport),
      partnerName: order.sourcePlatform || COUNTRY_LABELS[order.sourceCountry],
      partnerPhone: '',
      referenceCode: order.orderCode,
      proofImage: overrideArrivalImage ?? order.arrivalImage ?? '',
      note: `Nhập kho từ đơn order nước ngoài ${order.orderCode} (${order.trackingCode || 'K.Tracking'})`,
      ...attr,
      createdAt: now,
    });

    batch.update(doc(db, 'orders', order.id), {
      productId,
      productSku,
      importedToStock: true,
      receivedQty: qtyToImport,
      updatedAt: now,
    });

    await batch.commit();
    setNotice({
      tone: 'success',
      text: `Đã cộng +${qtyToImport} sản phẩm từ đơn ${order.orderCode} vào tồn kho (${productSku}) và ghi sổ nhập kho!`,
    });
  };

  // Save Image Reconciliation
  const handleSaveReconcile = async (
    order: ForeignOrder,
    updates: {
      orderImage: string;
      arrivalImage: string;
      receivedQty: number;
      reconcileStatus: ReconcileStatus;
      reconcileNote: string;
      importNow: boolean;
    }
  ) => {
    const u = await requireSignedInUser();
    if (!u) return;
    try {
      const nextOrderStatus: OrderStatus =
        updates.reconcileStatus === 'wrong_item' || updates.reconcileStatus === 'shortage'
          ? 'issue'
          : order.status === 'shipping' || order.status === 'cn_warehouse'
          ? 'vn_warehouse'
          : order.status;

      await updateDoc(doc(db, 'orders', order.id), {
        orderImage: updates.orderImage,
        arrivalImage: updates.arrivalImage,
        receivedQty: updates.receivedQty,
        reconcileStatus: updates.reconcileStatus,
        reconcileNote: updates.reconcileNote,
        status: nextOrderStatus,
        updatedAt: Date.now(),
      });

      if (updates.importNow && !order.importedToStock && updates.receivedQty > 0) {
        await importOrderIntoWarehouseStock(order, updates.receivedQty, updates.arrivalImage);
      } else {
        setNotice({
          tone: 'success',
          text: `Đã lưu kết quả đối chiếu hình ảnh cho đơn ${order.orderCode}.`,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  // Create Stock Export / Import / Adjustment Movement
  const handleSaveStockMovement = async (draft: MovementDraft) => {
    const u = await requireSignedInUser();
    if (!u) throw new Error('Vui lòng đăng nhập Google để lập phiếu kho.');
    const prod = products.find((p) => p.id === draft.productId);
    if (!prod) throw new Error('Không tìm thấy sản phẩm trong kho.');

    const stockBefore = prod.stockQty;
    const stockAfter =
      draft.type === 'import'
        ? stockBefore + draft.quantity
        : draft.type === 'adjustment'
        ? draft.quantity
        : stockBefore - draft.quantity;

    if (stockAfter < 0) {
      throw new Error('Số lượng tồn kho không đủ để xuất.');
    }

    const effectiveQty =
      draft.type === 'adjustment' ? Math.max(1, Math.abs(stockAfter - stockBefore)) : draft.quantity;

    const now = Date.now();
    const attr = getRecordAttribution(u);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'products', prod.id), {
        stockQty: stockAfter,
        updatedAt: now,
      });

      const movRef = doc(collection(db, 'stockMovements'));
      batch.set(movRef, {
        movementCode: draft.movementCode.slice(0, 60),
        type: draft.type,
        productId: prod.id,
        productSku: prod.sku,
        productName: prod.name,
        quantity: effectiveQty,
        stockBefore,
        stockAfter,
        unitPriceVnd: draft.unitPriceVnd,
        totalAmountVnd: Math.round(effectiveQty * draft.unitPriceVnd),
        partnerName: draft.partnerName,
        partnerPhone: draft.partnerPhone,
        referenceCode: draft.referenceCode,
        proofImage: draft.proofImage,
        note: draft.note,
        ...attr,
        createdAt: now,
      });

      await batch.commit();
      setNotice({
        tone: 'success',
        text: `Đã lập phiếu ${draft.movementCode}: Tồn kho [${prod.sku}] cập nhật ${stockBefore} → ${stockAfter} ${prod.unit}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'stockMovements');
    }
  };

  // CRUD: Customers
  const handleSaveCustomer = async (draft: CustomerDraft, existingId?: string) => {
    const u = await requireSignedInUser();
    if (!u) throw new Error('Vui lòng đăng nhập Google.');
    const now = Date.now();
    try {
      if (existingId) {
        await updateDoc(doc(db, 'customers', existingId), {
          ...draft,
          updatedAt: now,
        });
      } else {
        const attr = getRecordAttribution(u);
        await setDoc(doc(collection(db, 'customers')), {
          ...draft,
          ...attr,
          createdAt: now,
          updatedAt: now,
        });
      }
      setNotice({ tone: 'success', text: `Đã lưu thông tin đối tác ${draft.name}.` });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'customers');
    }
  };

  // Save Own Warehouse Settings & Team Invitations
  const handleSaveSettingsAndTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = await requireSignedInUser();
    if (!u || !isViewingOwnWarehouse) return;
    setSavingSettings(true);
    try {
      const normalizedInvites = Array.from(
        new Set(
          invitedEmailsDraft
            .map((em) => em.trim().toLowerCase())
            .filter((em) => em.length >= 5 && em.includes('@') && em !== (u.email || '').toLowerCase())
        )
      ).slice(0, 20);

      // Preserve only existing accepted memberIds (never force-inject unaccepted UIDs; always keep owner u.uid)
      const existingAccepted = ownSetting?.memberIds || [u.uid];
      const allowedMembers = Array.from(
        new Set([
          u.uid,
          ...memberIdsDraft.filter((uid) => existingAccepted.includes(uid)),
        ])
      ).slice(0, 21);

      await setDoc(doc(db, 'warehouseSettings', u.uid), {
        warehouseName: (settingDraft.warehouseName.trim() || 'Kho Buôn Hàng Ngoại').slice(0, 150),
        warehousePhone: settingDraft.warehousePhone.trim().slice(0, 40),
        warehouseAddress: settingDraft.warehouseAddress.trim().slice(0, 300),
        rateCNY: Math.max(0.01, Number(settingDraft.rateCNY) || 3620),
        rateKRW: Math.max(0.01, Number(settingDraft.rateKRW) || 19.2),
        rateJPY: Math.max(0.01, Number(settingDraft.rateJPY) || 172),
        rateUSD: Math.max(0.01, Number(settingDraft.rateUSD) || 25600),
        rateTHB: Math.max(0.01, Number(settingDraft.rateTHB) || 765),
        rateEUR: Math.max(0.01, Number(settingDraft.rateEUR) || 27900),
        defaultShippingPerKg: Math.max(0, Math.round(Number(settingDraft.defaultShippingPerKg) || 0)),
        ownerId: u.uid,
        ownerEmail: (u.email || '').toLowerCase(),
        invitedEmails: normalizedInvites,
        memberIds: allowedMembers,
        updatedAt: Date.now(),
      });

      setInvitedEmailsDraft(normalizedInvites);
      setMemberIdsDraft(allowedMembers);
      setNotice({
        tone: 'success',
        text: 'Đã lưu cấu hình tỷ giá kho và danh sách lời mời thành viên Team!',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `warehouseSettings/${u.uid}`);
    } finally {
      setSavingSettings(false);
    }
  };

  // Computed metrics
  const metrics = useMemo(() => {
    const totalSkus = products.length;
    const totalUnits = products.reduce((s, p) => s + p.stockQty, 0);
    const totalStockCost = products.reduce((s, p) => s + p.stockQty * p.costPrice, 0);
    const totalStockWholesale = products.reduce((s, p) => s + p.stockQty * p.wholesalePrice, 0);
    const lowStockItems = products.filter((p) => p.stockQty <= p.minStockAlert);

    const activeOrders = orders.filter((o) => o.status !== 'delivered');
    const pendingReconcileOrders = orders.filter(
      (o) =>
        o.reconcileStatus === 'pending' ||
        o.reconcileStatus === 'shortage' ||
        o.reconcileStatus === 'wrong_item'
    );
    const totalOrderReceivable = orders.reduce(
      (s, o) => s + Math.max(0, o.totalSellVnd - o.depositVnd),
      0
    );
    const totalExportRevenue = movements
      .filter((m) => m.type === 'export_wholesale' || m.type === 'export_retail')
      .reduce((s, m) => s + m.totalAmountVnd, 0);

    const incomingByProd = new Map<string, number>();
    orders.forEach((o) => {
      if (!o.importedToStock && o.productId && o.status !== 'delivered') {
        incomingByProd.set(o.productId, (incomingByProd.get(o.productId) || 0) + o.quantity);
      }
    });

    return {
      totalSkus,
      totalUnits,
      totalStockCost,
      totalStockWholesale,
      lowStockItems,
      activeOrders,
      pendingReconcileOrders,
      totalOrderReceivable,
      totalExportRevenue,
      incomingByProd,
    };
  }, [products, orders, movements]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
      if (orderTierFilter !== 'ALL' && o.saleTier !== orderTierFilter) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q) ||
        o.trackingCode.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter, orderTierFilter]);

  const filteredProducts = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (invStockFilter === 'OUT' && p.stockQty > 0) return false;
      if (invStockFilter === 'LOW' && p.stockQty > p.minStockAlert) return false;
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.shelfLocation.toLowerCase().includes(q)
      );
    });
  }, [products, invSearch, invStockFilter]);

  const filteredReconcileOrders = useMemo(() => {
    return orders.filter((o) => {
      if (reconcileFilter === 'ALL') return true;
      return o.reconcileStatus === reconcileFilter;
    });
  }, [orders, reconcileFilter]);

  const filteredMovements = useMemo(() => {
    return movements.filter((m) => (movTypeFilter === 'ALL' ? true : m.type === movTypeFilter));
  }, [movements, movTypeFilter]);

  const quickCalcUnitCost = computeLandingUnitCostVnd({
    foreignUnitPrice: calcPrice,
    exchangeRate: getRateForCurrency(calcCurr, activeSetting),
    quantity: calcQty,
    weightKg: calcWeight,
    shippingRatePerKg: activeSetting.defaultShippingPerKg,
    serviceFeeVnd: calcFee,
  });

  const tabMeta: Record<ActiveTab, { title: string; subtitle: string }> = {
    overview: {
      title: `${activeSetting.warehouseName} — Điều Hành Kho Buôn`,
      subtitle:
        'Theo dõi tồn kho, đơn order quốc tế đang về, cảnh báo hàng sắp hết và công cụ tính giá vốn ngoại tệ',
    },
    orders: {
      title: 'Nhận Order Hàng Nước Ngoài & Theo Dõi Vận Đơn',
      subtitle:
        'Quản lý đơn khách sỉ, khách lẻ và lô nhập kho đa tiền tệ (Trung, Hàn, Nhật, Mỹ, Thái, Âu)',
    },
    inventory: {
      title: 'Kho Hàng, Quản Lý Số Lượng & Bảng Giá Bán Buôn / Bán Lẻ',
      subtitle:
        'Kiểm soát số lượng tồn thực tế, hàng đang về, vị trí kệ kho và biên lợi nhuận giá sỉ / giá lẻ',
    },
    reconcile: {
      title: 'Đối Chiếu Hình Ảnh Mẫu Đặt Hàng & Hàng Thực Tế Về Kho',
      subtitle:
        'Tải ảnh khui kiện, dán ảnh Ctrl+V hoặc chụp camera tại kho để kiểm tra mẫu mã & số lượng trước khi nhập tồn',
    },
    movements: {
      title: 'Xuất Tồn Kho, Nhập Kho & Báo Cáo Thẻ Kho',
      subtitle:
        'Lập phiếu xuất bán buôn, xuất bán lẻ, kiểm kê tồn thực tế, in phiếu giao hàng và xuất file Excel CSV',
    },
    partners: {
      title: 'Khách Sỉ / Lẻ, Nguồn Hàng & Phân Quyền Team Kho',
      subtitle:
        'Quản lý đại lý lấy buôn, công nợ, bảng tỷ giá mặc định và mời thành viên team cùng vận hành kho',
    },
  };

  return (
    <div className="app-layout">
      {/* Sidebar Navigation */}
      <aside className="sidebar" aria-label="Điều hướng phân hệ kho">
        <div className="brand-box">
          <div className="brand-mark">
            <Warehouse size={20} />
          </div>
          <div>
            <div className="brand-name">KhoOrder Pro</div>
            <div className="brand-sub">Kho Buôn & Order Quốc Tế</div>
          </div>
        </div>

        {/* Workspace Switcher when user has joined team warehouses */}
        {user && joinedWarehouses.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <label htmlFor="workspace-switcher" className="field-label">
              Không gian kho đang chọn
            </label>
            <select
              id="workspace-switcher"
              className="input-sm"
              value={activeWarehouseId}
              onChange={(e) => setSelectedWarehouseId(e.target.value)}
            >
              <option value={user.uid}>Kho của tôi ({ownSetting?.warehouseName || 'Chính'})</option>
              {joinedWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  Kho Team: {w.warehouseName} ({w.ownerEmail})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="nav-section-label">Nghiệp vụ kho buôn</div>
        <nav className="nav-list">
          <button
            id="nav-tab-overview"
            type="button"
            className={`nav-btn ${activeTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <span className="nav-btn-left">
              <Calculator size={17} /> Tổng quan & Tính giá
            </span>
          </button>

          <button
            id="nav-tab-orders"
            type="button"
            className={`nav-btn ${activeTab === 'orders' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            <span className="nav-btn-left">
              <Globe2 size={17} /> Nhận Order Nước Ngoài
            </span>
            <span className="nav-count">{metrics.activeOrders.length}</span>
          </button>

          <button
            id="nav-tab-inventory"
            type="button"
            className={`nav-btn ${activeTab === 'inventory' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('inventory')}
          >
            <span className="nav-btn-left">
              <Boxes size={17} /> Kho & Giá Buôn / Lẻ
            </span>
            <span
              className={`nav-count ${metrics.lowStockItems.length > 0 ? 'is-alert' : ''}`}
            >
              {products.length}
            </span>
          </button>

          <button
            id="nav-tab-reconcile"
            type="button"
            className={`nav-btn ${activeTab === 'reconcile' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('reconcile')}
          >
            <span className="nav-btn-left">
              <ScanEye size={17} /> Đối Chiếu Hình Ảnh
            </span>
            <span
              className={`nav-count ${
                metrics.pendingReconcileOrders.length > 0 ? 'is-alert' : ''
              }`}
            >
              {metrics.pendingReconcileOrders.length}
            </span>
          </button>

          <button
            id="nav-tab-movements"
            type="button"
            className={`nav-btn ${activeTab === 'movements' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('movements')}
          >
            <span className="nav-btn-left">
              <Truck size={17} /> Xuất / Nhập Tồn Kho
            </span>
            <span className="nav-count">{movements.length}</span>
          </button>

          <button
            id="nav-tab-partners"
            type="button"
            className={`nav-btn ${activeTab === 'partners' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('partners')}
          >
            <span className="nav-btn-left">
              <Users size={17} /> Khách Sỉ & Team Kho
            </span>
            <span className={`nav-count ${pendingInvites.length > 0 ? 'is-alert' : ''}`}>
              {pendingInvites.length > 0 ? `+${pendingInvites.length}` : customers.length}
            </span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="rate-mini-box">
            <div className="rate-mini-title">
              <span>Tỷ giá kho hôm nay</span>
              <button
                type="button"
                className="btn-ghost-xs"
                onClick={() => setActiveTab('partners')}
              >
                Sửa
              </button>
            </div>
            <div className="rate-mini-grid mono">
              <span>CNY: {formatNumber(activeSetting.rateCNY)}</span>
              <span>KRW: {formatNumber(activeSetting.rateKRW)}</span>
              <span>JPY: {formatNumber(activeSetting.rateJPY)}</span>
              <span>USD: {formatNumber(activeSetting.rateUSD)}</span>
            </div>
          </div>

          {user ? (
            <div className="user-card">
              <div style={{ minWidth: 0 }}>
                <div className="user-email" title={user.email || ''}>
                  {user.displayName || user.email}
                </div>
                <div className="user-role">{user.email}</div>
              </div>
              <button
                id="btn-sign-out"
                type="button"
                className="btn-icon"
                title="Đăng xuất"
                onClick={() => void signOutUser()}
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <button
              id="btn-sidebar-signin"
              type="button"
              className="btn-primary"
              onClick={() => void requireSignedInUser()}
            >
              <LogIn size={16} /> Đăng nhập với Google
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="page-heading">
            <h1>{tabMeta[activeTab].title}</h1>
            <p>{tabMeta[activeTab].subtitle}</p>
          </div>

          <div className="topbar-actions">
            <button
              id="btn-quick-new-order"
              type="button"
              className="btn-secondary"
              onClick={() => setOrderModalState({ open: true, editing: null })}
            >
              <Globe2 size={16} /> Nhận đơn order
            </button>
            <button
              id="btn-quick-export-stock"
              type="button"
              className="btn-secondary"
              onClick={() => {
                if (products.length === 0) {
                  setProductModalState({ open: true, editing: null });
                } else {
                  setMovementModalState({ open: true, defaultType: 'export_wholesale' });
                }
              }}
            >
              <ArrowUpFromLine size={16} /> Xuất tồn kho
            </button>
            <button
              id="btn-quick-new-product"
              type="button"
              className="btn-primary"
              onClick={() => setProductModalState({ open: true, editing: null })}
            >
              <Plus size={16} /> Thêm mặt hàng
            </button>
          </div>
        </header>

        <main className="content-wrap">
          {/* Sign-In & Embedded Preview Guidance */}
          {authReady && !user && (
            <div className="banner banner-auth">
              <div className="banner-text">
                <LogIn size={18} color="#0B6B58" />
                <div>
                  <strong>Chế độ xem trước kho buôn:</strong> Bạn có thể mở thử các biểu mẫu tính giá
                  ngay bây giờ. Hãy đăng nhập Google để lưu đơn order, tải ảnh đối chiếu và đồng bộ tồn
                  kho thời gian thực cùng team.
                </div>
              </div>
              <div className="header-inline-actions">
                <button
                  id="btn-banner-signin"
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => void requireSignedInUser()}
                >
                  Đăng nhập với Google
                </button>
                {needsStandaloneSignIn && (
                  <a
                    href={getStandaloneBrowserUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary btn-sm"
                  >
                    <ExternalLink size={14} /> Open in Browser to Sign In
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Two-Party Pending Team Invitations */}
          {user &&
            pendingInvites.map((inv) => (
              <div key={inv.id} className="banner banner-auth">
                <div className="banner-text">
                  <UserCheck size={18} color="#0B6B58" />
                  <div>
                    <strong>Lời mời tham gia vận hành kho Team:</strong> Chủ kho{' '}
                    <strong>{inv.ownerEmail}</strong> mời bạn cùng quản lý{' '}
                    <strong>{inv.warehouseName}</strong>.
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => void handleAcceptInvite(inv)}
                >
                  <UserCheck size={14} /> Chấp nhận tham gia kho
                </button>
              </div>
            ))}

          {notice && (
            <div
              className={`banner ${notice.tone === 'error' ? 'banner-error' : 'banner-success'}`}
              role="alert"
            >
              <div className="banner-text">
                {notice.tone === 'error' ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
                <span>{notice.text}</span>
              </div>
              <div className="header-inline-actions">
                {needsStandaloneSignIn && !user && (
                  <a
                    href={getStandaloneBrowserUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary btn-sm"
                  >
                    <ExternalLink size={14} /> Open in Browser to Sign In
                  </a>
                )}
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setNotice(null)}
                  aria-label="Đóng thông báo"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          )}

          {/* Quick Demo Seeder when signed-in warehouse is empty */}
          {user && products.length === 0 && orders.length === 0 && (
            <div className="banner banner-auth">
              <div className="banner-text">
                <Sparkles size={18} color="#0B6B58" />
                <div>
                  <strong>Kho hiện tại đang trống.</strong> Bạn muốn tự thêm mặt hàng đầu tiên hay nạp
                  nhanh 1 bộ dữ liệu mẫu Kho Buôn (Hàng Quảng Châu 1688, Hàn, Nhật, Mỹ kèm ảnh đối chiếu)
                  để trải nghiệm ngay toàn bộ tính năng?
                </div>
              </div>
              <button
                id="btn-seed-demo"
                type="button"
                className="btn-primary btn-sm"
                disabled={seeding}
                onClick={() => void handleSeedDemoData()}
              >
                <Sparkles size={14} />
                {seeding ? 'Đang khởi tạo...' : 'Nạp dữ liệu mẫu kho buôn'}
              </button>
            </div>
          )}

          {/* ==================== TAB 1: OVERVIEW ==================== */}
          {activeTab === 'overview' && (
            <>
              <section className="kpi-grid" aria-label="Chỉ số vận hành kho">
                <div className="kpi-card">
                  <div className="kpi-top">
                    <span>Tổng vốn tồn kho thực tế</span>
                    <Boxes size={16} />
                  </div>
                  <div className="kpi-value mono">{formatVnd(metrics.totalStockCost)}</div>
                  <div className="kpi-foot">
                    {metrics.totalSkus} mã SKU • {formatNumber(metrics.totalUnits)} đơn vị hàng
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span>Giá trị kho theo Giá Bán Buôn</span>
                    <ArrowUpFromLine size={16} />
                  </div>
                  <div className="kpi-value mono text-success">
                    {formatVnd(metrics.totalStockWholesale)}
                  </div>
                  <div className="kpi-foot">
                    Doanh thu phiếu xuất đã lập: {formatVnd(metrics.totalExportRevenue)}
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span>Đơn order nước ngoài đang xử lý</span>
                    <Globe2 size={16} />
                  </div>
                  <div className="kpi-value mono">{metrics.activeOrders.length} đơn</div>
                  <div className="kpi-foot">
                    Còn phải thu khách: <strong>{formatVnd(metrics.totalOrderReceivable)}</strong>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span>Cần đối chiếu ảnh / Sắp hết tồn</span>
                    <AlertTriangle size={16} />
                  </div>
                  <div className="kpi-value mono text-warning">
                    {metrics.pendingReconcileOrders.length} kiện / {metrics.lowStockItems.length} mã
                  </div>
                  <div className="kpi-foot">
                    Bấm sang Đối Chiếu Hình Ảnh hoặc Kho Hàng để xử lý
                  </div>
                </div>
              </section>

              <div className="two-col-grid">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">
                        Công Cụ Tính Nhanh Giá Vốn Order Về Tay & Báo Giá Sỉ / Lẻ
                      </h2>
                      <p className="panel-subtitle">
                        Tính tức thì giá nhập ngoại tệ + cước cân nặng để báo giá khách buôn / khách lẻ
                      </p>
                    </div>
                  </div>
                  <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="form-grid-3">
                      <div>
                        <label htmlFor="calc-curr" className="field-label">
                          Ngoại tệ
                        </label>
                        <select
                          id="calc-curr"
                          className="input"
                          value={calcCurr}
                          onChange={(e) => setCalcCurr(e.target.value as CurrencyCode)}
                        >
                          {(Object.keys(CURRENCY_SYMBOLS) as CurrencyCode[]).map((c) => (
                            <option key={c} value={c}>
                              {CURRENCY_SYMBOLS[c]} (Tỷ giá: {getRateForCurrency(c, activeSetting)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="calc-price" className="field-label">
                          Giá web / xưởng (1 SP)
                        </label>
                        <input
                          id="calc-price"
                          type="number"
                          min={0}
                          step="0.01"
                          className="input mono"
                          value={calcPrice}
                          onChange={(e) => setCalcPrice(Number(e.target.value) || 0)}
                        />
                      </div>
                      <div>
                        <label htmlFor="calc-qty" className="field-label">
                          Số lượng đặt
                        </label>
                        <input
                          id="calc-qty"
                          type="number"
                          min={1}
                          className="input mono"
                          value={calcQty}
                          onChange={(e) => setCalcQty(Math.max(1, Number(e.target.value) || 1))}
                        />
                      </div>
                    </div>

                    <div className="form-grid-2">
                      <div>
                        <label htmlFor="calc-weight" className="field-label">
                          Tổng cân nặng lô hàng (kg) × {formatVnd(activeSetting.defaultShippingPerKg)}/kg
                        </label>
                        <input
                          id="calc-weight"
                          type="number"
                          min={0}
                          step="0.1"
                          className="input mono"
                          value={calcWeight}
                          onChange={(e) => setCalcWeight(Number(e.target.value) || 0)}
                        />
                      </div>
                      <div>
                        <label htmlFor="calc-fee" className="field-label">
                          Phí ship nội địa ngoại / phí kiểm đếm (VNĐ)
                        </label>
                        <input
                          id="calc-fee"
                          type="number"
                          min={0}
                          className="input mono"
                          value={calcFee}
                          onChange={(e) => setCalcFee(Number(e.target.value) || 0)}
                        />
                      </div>
                    </div>

                    <div className="calc-summary-strip">
                      <div>
                        <div className="field-label">Giá vốn về kho / 1 SP</div>
                        <div className="mono" style={{ fontSize: 17, fontWeight: 700 }}>
                          {formatVnd(quickCalcUnitCost)}
                        </div>
                      </div>
                      <div>
                        <div className="field-label">Gợi ý Giá Bán Buôn (+18%)</div>
                        <div className="mono text-success" style={{ fontSize: 17, fontWeight: 700 }}>
                          {formatVnd(Math.round(quickCalcUnitCost * 1.18))}
                        </div>
                      </div>
                      <div>
                        <div className="field-label">Gợi ý Giá Bán Lẻ (+42%)</div>
                        <div className="mono" style={{ fontSize: 17, fontWeight: 700 }}>
                          {formatVnd(Math.round(quickCalcUnitCost * 1.42))}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <span className="cell-sub">
                        Tổng vốn cả lô ({calcQty} SP):{' '}
                        <strong className="mono">{formatVnd(quickCalcUnitCost * calcQty)}</strong>
                      </span>
                      <div className="header-inline-actions">
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => exportProductsInventoryCsv(products)}
                          disabled={products.length === 0}
                        >
                          <FileSpreadsheet size={14} /> Xuất Excel Tồn Kho
                        </button>
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() => setOrderModalState({ open: true, editing: null })}
                        >
                          Lên đơn order từ báo giá này <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Cảnh Báo Tồn Kho Thấp & Kiện Chờ Kiểm</h2>
                      <p className="panel-subtitle">
                        Các mặt hàng chạm ngưỡng cảnh báo cần gom nhập bù sớm
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-ghost-xs"
                      onClick={() => {
                        setInvStockFilter('LOW');
                        setActiveTab('inventory');
                      }}
                    >
                      Xem tất cả
                    </button>
                  </div>

                  {metrics.lowStockItems.length === 0 &&
                  metrics.pendingReconcileOrders.length === 0 ? (
                    <div className="empty-state">
                      <CheckCircle2 size={28} color="#116438" />
                      <h3>Kho vận hành ổn định</h3>
                      <p>
                        Chưa có mặt hàng nào dưới định mức tồn tối thiểu hoặc kiện hàng lệch đối chiếu.
                      </p>
                    </div>
                  ) : (
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Mặt hàng / Vận đơn</th>
                            <th>Tình trạng</th>
                            <th className="num">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.pendingReconcileOrders.slice(0, 3).map((o) => (
                            <tr key={o.id}>
                              <td>
                                <div className="cell-title">
                                  [{o.orderCode}] {o.productName}
                                </div>
                                <div className="cell-sub">
                                  Khách: {o.customerName} • SL đặt: {o.quantity}
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`badge badge-${
                                    RECONCILE_STATUS_META[o.reconcileStatus].tone
                                  }`}
                                >
                                  {RECONCILE_STATUS_META[o.reconcileStatus].label}
                                </span>
                              </td>
                              <td className="num">
                                <button
                                  type="button"
                                  className="btn-secondary btn-sm"
                                  onClick={() => setCompareOrder(o)}
                                >
                                  <ScanEye size={13} /> Đối chiếu
                                </button>
                              </td>
                            </tr>
                          ))}
                          {metrics.lowStockItems.slice(0, 4).map((p) => (
                            <tr key={p.id}>
                              <td>
                                <div className="cell-title">
                                  [{p.sku}] {p.name}
                                </div>
                                <div className="cell-sub">Vị trí: {p.shelfLocation || '—'}</div>
                              </td>
                              <td>
                                <span className="badge badge-danger">
                                  Tồn {p.stockQty} / Định mức {p.minStockAlert}
                                </span>
                              </td>
                              <td className="num">
                                <button
                                  type="button"
                                  className="btn-secondary btn-sm"
                                  onClick={() =>
                                    setMovementModalState({
                                      open: true,
                                      defaultType: 'import',
                                      defaultProductId: p.id,
                                    })
                                  }
                                >
                                  <ArrowDownToLine size={13} /> Nhập bù
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {/* ==================== TAB 2: FOREIGN ORDERS ==================== */}
          {activeTab === 'orders' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Danh Sách Đơn Nhận Order Hàng Nước Ngoài</h2>
                  <p className="panel-subtitle">
                    Quản lý tiến độ mua hàng, mã vận đơn quốc tế, tiền cọc, đối chiếu ảnh và nhập thẳng vào tồn kho
                  </p>
                </div>
                <div className="header-inline-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => exportOrdersCsv(filteredOrders)}
                    disabled={filteredOrders.length === 0}
                  >
                    <Download size={14} /> Xuất Excel Đơn Order
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => setOrderModalState({ open: true, editing: null })}
                  >
                    <Plus size={15} /> Nhận đơn order mới
                  </button>
                </div>
              </div>

              <div className="toolbar">
                <div className="toolbar-group">
                  <div className="search-box">
                    <Search size={15} />
                    <input
                      id="search-orders"
                      className="input-sm"
                      placeholder="Tìm mã đơn, tên khách, SĐT, mặt hàng, mã vận đơn..."
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                    />
                  </div>

                  <select
                    aria-label="Lọc trạng thái đơn"
                    className="input-sm"
                    style={{ width: 'auto' }}
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                  >
                    <option value="ALL">Tất cả trạng thái ({orders.length})</option>
                    {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Lọc loại khách buôn lẻ"
                    className="input-sm"
                    style={{ width: 'auto' }}
                    value={orderTierFilter}
                    onChange={(e) => setOrderTierFilter(e.target.value)}
                  >
                    <option value="ALL">Mọi loại đơn (Buôn / Lẻ / Ôm kho)</option>
                    <option value="wholesale">Đơn Bán Buôn (Giá sỉ)</option>
                    <option value="retail">Đơn Bán Lẻ</option>
                    <option value="stock_import">Kho Nhập Ôm Lô</option>
                  </select>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="empty-state">
                  <Globe2 size={30} />
                  <h3>Chưa có đơn order nước ngoài nào khớp bộ lọc</h3>
                  <p>
                    Bấm "Nhận đơn order mới" để ghi nhận đơn khách đặt từ Trung Quốc, Hàn, Nhật, Mỹ, Thái, Âu.
                  </p>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => setOrderModalState({ open: true, editing: null })}
                  >
                    <Plus size={15} /> Tạo đơn order đầu tiên
                  </button>
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Mã đơn & Mặt hàng</th>
                        <th>Khách hàng & Loại giá</th>
                        <th>Nguồn & Tracking</th>
                        <th className="num">SL đặt / Về</th>
                        <th className="num">Giá bán & Công nợ</th>
                        <th>Tiến độ & Đối chiếu ảnh</th>
                        <th className="num">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map((o) => {
                        const debt = Math.max(0, o.totalSellVnd - o.depositVnd);
                        const nextSt = ORDER_STATUS_META[o.status]?.next;
                        return (
                          <tr key={o.id}>
                            <td>
                              <div className="cell-product">
                                {o.orderImage ? (
                                  <img
                                    src={o.orderImage}
                                    alt={o.productName}
                                    className="row-thumb"
                                    onClick={() =>
                                      setLightbox({
                                        url: o.orderImage,
                                        title: `${o.orderCode} — ${o.productName}`,
                                      })
                                    }
                                  />
                                ) : (
                                  <div className="row-thumb-empty">K.Ảnh</div>
                                )}
                                <div>
                                  <div className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: '#0B6B58' }}>
                                    {o.orderCode}
                                  </div>
                                  <div className="cell-title">{o.productName}</div>
                                  {o.variantNote && <div className="cell-sub">{o.variantNote}</div>}
                                </div>
                              </div>
                            </td>

                            <td>
                              <div className="cell-title">{o.customerName}</div>
                              <div className="cell-sub">{o.customerPhone || 'Chưa có SĐT'}</div>
                              <span
                                className={`badge ${
                                  o.saleTier === 'wholesale'
                                    ? 'badge-info'
                                    : o.saleTier === 'retail'
                                    ? 'badge-neutral'
                                    : 'badge-warning'
                                }`}
                                style={{ marginTop: 4 }}
                              >
                                {o.saleTier === 'wholesale'
                                  ? 'Giá Bán Buôn'
                                  : o.saleTier === 'retail'
                                  ? 'Giá Bán Lẻ'
                                  : 'Nhập Ôm Kho'}
                              </span>
                            </td>

                            <td>
                              <div className="cell-title">{COUNTRY_LABELS[o.sourceCountry]}</div>
                              <div className="cell-sub">
                                {o.sourcePlatform || 'Trực tiếp'} •{' '}
                                <span className="mono">
                                  {o.foreignUnitPrice} {o.foreignCurrency}
                                </span>
                              </div>
                              <div className="cell-sub mono">
                                Vận đơn: {o.trackingCode || 'Chờ mã'}
                              </div>
                            </td>

                            <td className="num mono">
                              <div>
                                <strong>{o.quantity}</strong> đặt
                              </div>
                              <div className="cell-sub">
                                Về: {o.receivedQty}/{o.quantity}
                              </div>
                            </td>

                            <td className="num mono">
                              <div style={{ fontWeight: 700 }}>{formatVnd(o.totalSellVnd)}</div>
                              <div className="cell-sub">
                                Vốn/SP: {formatVnd(o.estimatedUnitCostVnd)}
                              </div>
                              <div
                                className="cell-sub"
                                style={{ color: debt > 0 ? '#9A4A06' : '#116438', fontWeight: 600 }}
                              >
                                {debt > 0 ? `Còn thu: ${formatVnd(debt)}` : 'Đã thanh toán đủ'}
                              </div>
                            </td>

                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' }}>
                                <span className={`badge badge-${ORDER_STATUS_META[o.status].tone}`}>
                                  {ORDER_STATUS_META[o.status].label}
                                </span>
                                <span
                                  className={`badge badge-${
                                    RECONCILE_STATUS_META[o.reconcileStatus].tone
                                  }`}
                                >
                                  {o.arrivalImage ? '📷 ' : ''}
                                  {RECONCILE_STATUS_META[o.reconcileStatus].label}
                                </span>
                                {o.importedToStock && (
                                  <span className="badge badge-success">Đã cộng tồn kho</span>
                                )}
                              </div>
                            </td>

                            <td className="num">
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn-secondary btn-sm"
                                  title="Tải ảnh & Đối chiếu mẫu đặt vs hàng về"
                                  onClick={() => setCompareOrder(o)}
                                >
                                  <ScanEye size={14} /> Đối chiếu ảnh
                                </button>
                                {!o.importedToStock &&
                                  (o.status === 'vn_warehouse' || o.receivedQty > 0) && (
                                    <button
                                      type="button"
                                      className="btn-primary btn-sm"
                                      title="Cộng số lượng thực về vào tồn kho"
                                      onClick={() =>
                                        void importOrderIntoWarehouseStock(
                                          o,
                                          o.receivedQty > 0 ? o.receivedQty : o.quantity
                                        )
                                      }
                                    >
                                      <PackagePlus size={14} /> Nhập kho
                                    </button>
                                  )}
                                {nextSt && (
                                  <button
                                    type="button"
                                    className="btn-secondary btn-sm"
                                    title={`Chuyển sang: ${ORDER_STATUS_META[nextSt].label}`}
                                    onClick={() => void handleAdvanceOrderStatus(o, nextSt)}
                                  >
                                    <ArrowRight size={14} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn-icon"
                                  title="Sửa đơn"
                                  onClick={() => setOrderModalState({ open: true, editing: o })}
                                >
                                  <Edit3 size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon text-danger"
                                  title="Xóa đơn"
                                  onClick={() =>
                                    void handleDeleteDoc('orders', o.id, `đơn ${o.orderCode}`)
                                  }
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 3: INVENTORY & WHOLESALE/RETAIL PRICING ==================== */}
          {activeTab === 'inventory' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    Danh Mục Tồn Kho, Vị Trí Kệ & Bảng Giá Bán Buôn / Bán Lẻ
                  </h2>
                  <p className="panel-subtitle">
                    Quản lý chặt chẽ số lượng tồn thực tế, số lượng đang về và chính sách giá sỉ / giá lẻ
                  </p>
                </div>
                <div className="header-inline-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() =>
                      printInventorySheet(
                        filteredProducts,
                        activeSetting.warehouseName,
                        activeSetting.warehouseAddress
                      )
                    }
                    disabled={filteredProducts.length === 0}
                  >
                    <Printer size={14} /> In Bảng Tồn & Báo Giá
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => exportProductsInventoryCsv(filteredProducts)}
                    disabled={filteredProducts.length === 0}
                  >
                    <FileSpreadsheet size={14} /> Xuất Excel Tồn Kho
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => setProductModalState({ open: true, editing: null })}
                  >
                    <Plus size={15} /> Thêm mặt hàng mới
                  </button>
                </div>
              </div>

              <div className="toolbar">
                <div className="toolbar-group">
                  <div className="search-box">
                    <Search size={15} />
                    <input
                      id="search-inventory"
                      className="input-sm"
                      placeholder="Tìm theo mã SKU, tên sản phẩm, nhóm hàng, vị trí kệ..."
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                    />
                  </div>

                  <select
                    aria-label="Lọc tình trạng tồn kho"
                    className="input-sm"
                    style={{ width: 'auto' }}
                    value={invStockFilter}
                    onChange={(e) => setInvStockFilter(e.target.value as 'ALL' | 'LOW' | 'OUT')}
                  >
                    <option value="ALL">Tất cả mặt hàng ({products.length})</option>
                    <option value="LOW">Sắp hết / Dưới định mức ({metrics.lowStockItems.length})</option>
                    <option value="OUT">Đã hết hàng (Tồn = 0)</option>
                  </select>
                </div>

                <div className="header-inline-actions">
                  <button
                    type="button"
                    className={`btn-secondary btn-sm ${invViewMode === 'table' ? 'text-success' : ''}`}
                    onClick={() => setInvViewMode('table')}
                  >
                    <List size={14} /> Bảng quản lý kho
                  </button>
                  <button
                    type="button"
                    className={`btn-secondary btn-sm ${invViewMode === 'catalog' ? 'text-success' : ''}`}
                    onClick={() => setInvViewMode('catalog')}
                  >
                    <LayoutGrid size={14} /> Thẻ ảnh báo giá sỉ/lẻ
                  </button>
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="empty-state">
                  <Boxes size={30} />
                  <h3>Không có sản phẩm nào trong danh sách</h3>
                  <p>Thêm mặt hàng mới để quản lý số lượng tồn kho, giá vốn, giá bán buôn và giá bán lẻ.</p>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => setProductModalState({ open: true, editing: null })}
                  >
                    <Plus size={15} /> Thêm sản phẩm vào kho
                  </button>
                </div>
              ) : invViewMode === 'table' ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Sản phẩm & Mã SKU</th>
                        <th>Vị trí kệ / Xuất xứ</th>
                        <th className="num">Tồn thực tế</th>
                        <th className="num">Giá vốn nhập</th>
                        <th className="num">Giá Bán Buôn (SL sỉ)</th>
                        <th className="num">Giá Bán Lẻ</th>
                        <th className="num">Giá trị tồn (Vốn)</th>
                        <th className="num">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.map((p) => {
                        const incoming = metrics.incomingByProd.get(p.id) || 0;
                        const isLow = p.stockQty <= p.minStockAlert;
                        const wsMargin =
                          p.costPrice > 0
                            ? Math.round(((p.wholesalePrice - p.costPrice) / p.costPrice) * 100)
                            : 0;
                        const rtMargin =
                          p.costPrice > 0
                            ? Math.round(((p.retailPrice - p.costPrice) / p.costPrice) * 100)
                            : 0;
                        return (
                          <tr key={p.id}>
                            <td>
                              <div className="cell-product">
                                {p.imageUrl ? (
                                  <img
                                    src={p.imageUrl}
                                    alt={p.name}
                                    className="row-thumb"
                                    onClick={() =>
                                      setLightbox({ url: p.imageUrl, title: `[${p.sku}] ${p.name}` })
                                    }
                                  />
                                ) : (
                                  <div className="row-thumb-empty">K.Ảnh</div>
                                )}
                                <div>
                                  <div className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: '#0B6B58' }}>
                                    {p.sku}
                                  </div>
                                  <div className="cell-title">{p.name}</div>
                                  <div className="cell-sub">{p.category}</div>
                                </div>
                              </div>
                            </td>

                            <td>
                              <div className="cell-title">{p.shelfLocation || 'Chưa xếp kệ'}</div>
                              <div className="cell-sub">{COUNTRY_LABELS[p.originCountry]}</div>
                            </td>

                            <td className="num mono">
                              <div>
                                <span
                                  className={`badge ${
                                    p.stockQty === 0
                                      ? 'badge-danger'
                                      : isLow
                                      ? 'badge-warning'
                                      : 'badge-success'
                                  }`}
                                >
                                  {p.stockQty} {p.unit}
                                </span>
                              </div>
                              {incoming > 0 && (
                                <div className="cell-sub text-success">+{incoming} đang về</div>
                              )}
                            </td>

                            <td className="num mono">
                              <div>{formatVnd(p.costPrice)}</div>
                              {p.foreignPrice > 0 && (
                                <div className="cell-sub">
                                  ({p.foreignPrice} {p.foreignCurrency})
                                </div>
                              )}
                            </td>

                            <td className="num mono">
                              <div style={{ fontWeight: 700, color: '#0B6B58' }}>
                                {formatVnd(p.wholesalePrice)}
                              </div>
                              <div className="cell-sub">
                                Sỉ ≥ {p.minWholesaleQty} • Lãi {wsMargin}%
                              </div>
                            </td>

                            <td className="num mono">
                              <div style={{ fontWeight: 700 }}>{formatVnd(p.retailPrice)}</div>
                              <div className="cell-sub">Lãi {rtMargin}%</div>
                            </td>

                            <td className="num mono" style={{ fontWeight: 600 }}>
                              {formatVnd(p.stockQty * p.costPrice)}
                            </td>

                            <td className="num">
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn-secondary btn-sm"
                                  title="Xuất bán buôn mặt hàng này"
                                  onClick={() =>
                                    setMovementModalState({
                                      open: true,
                                      defaultType: 'export_wholesale',
                                      defaultProductId: p.id,
                                    })
                                  }
                                >
                                  Xuất sỉ
                                </button>
                                <button
                                  type="button"
                                  className="btn-secondary btn-sm"
                                  title="Xuất bán lẻ"
                                  onClick={() =>
                                    setMovementModalState({
                                      open: true,
                                      defaultType: 'export_retail',
                                      defaultProductId: p.id,
                                    })
                                  }
                                >
                                  Xuất lẻ
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon"
                                  title="Chỉnh sửa giá & tồn"
                                  onClick={() => setProductModalState({ open: true, editing: p })}
                                >
                                  <Edit3 size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon text-danger"
                                  title="Xóa sản phẩm"
                                  onClick={() =>
                                    void handleDeleteDoc('products', p.id, `mặt hàng ${p.sku}`)
                                  }
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="catalog-grid">
                  {filteredProducts.map((p) => (
                    <article key={p.id} className="catalog-card">
                      <div className="catalog-img-wrap">
                        {p.imageUrl ? (
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            onClick={() =>
                              setLightbox({ url: p.imageUrl, title: `[${p.sku}] ${p.name}` })
                            }
                          />
                        ) : (
                          <span className="cell-sub">Chưa có ảnh mẫu</span>
                        )}
                      </div>
                      <div className="catalog-card-body">
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: '#0B6B58' }}>
                            {p.sku}
                          </span>
                          <span
                            className={`badge ${
                              p.stockQty <= p.minStockAlert ? 'badge-warning' : 'badge-success'
                            }`}
                          >
                            Tồn: {p.stockQty} {p.unit}
                          </span>
                        </div>
                        <div className="cell-title">{p.name}</div>
                        <div className="cell-sub">
                          Kệ: {p.shelfLocation || '—'} • {COUNTRY_LABELS[p.originCountry]}
                        </div>
                        <div className="price-tiers-box">
                          <div>
                            <div className="cell-sub">Giá Buôn (≥{p.minWholesaleQty})</div>
                            <strong className="mono text-success">{formatVnd(p.wholesalePrice)}</strong>
                          </div>
                          <div>
                            <div className="cell-sub">Giá Bán Lẻ</div>
                            <strong className="mono">{formatVnd(p.retailPrice)}</strong>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            style={{ flex: 1 }}
                            onClick={() =>
                              setMovementModalState({
                                open: true,
                                defaultType: 'export_wholesale',
                                defaultProductId: p.id,
                              })
                            }
                          >
                            Xuất kho
                          </button>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => setProductModalState({ open: true, editing: p })}
                          >
                            Sửa
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 4: IMAGE RECONCILIATION ==================== */}
          {activeTab === 'reconcile' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    Trung Tâm Đối Chiếu Hình Ảnh Mẫu Đặt Hàng & Ảnh Kiện Về Kho
                  </h2>
                  <p className="panel-subtitle">
                    So sánh trực quan ảnh khách đặt với ảnh khui thùng thực tế để phát hiện sai màu, vỡ hỏng, thiếu số lượng trước khi nhập tồn
                  </p>
                </div>
                <div className="status-chip-group">
                  <button
                    type="button"
                    className={`choice-chip tone-neutral ${reconcileFilter === 'ALL' ? 'is-selected' : ''}`}
                    onClick={() => setReconcileFilter('ALL')}
                  >
                    Tất cả ({orders.length})
                  </button>
                  {(Object.keys(RECONCILE_STATUS_META) as ReconcileStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`choice-chip tone-${RECONCILE_STATUS_META[st].tone} ${
                        reconcileFilter === st ? 'is-selected' : ''
                      }`}
                      onClick={() => setReconcileFilter(st)}
                    >
                      {RECONCILE_STATUS_META[st].label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredReconcileOrders.length === 0 ? (
                <div className="empty-state">
                  <ImageIcon size={30} />
                  <h3>Không có kiện hàng nào trong mục đối chiếu này</h3>
                  <p>Khi hàng nước ngoài về tới kho, nhân viên bấm "Tải ảnh & Đối chiếu" để chụp ảnh khui kiện.</p>
                </div>
              ) : (
                <div className="reconcile-cards-grid">
                  {filteredReconcileOrders.map((o) => (
                    <article key={o.id} className="reconcile-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                        <div>
                          <div className="mono" style={{ fontSize: 12, fontWeight: 700, color: '#0B6B58' }}>
                            {o.orderCode} • Tracking: {o.trackingCode || 'Chưa có'}
                          </div>
                          <div className="cell-title">{o.productName}</div>
                          <div className="cell-sub">
                            Khách: {o.customerName} • Đặt: <strong>{o.quantity}</strong> | Thực kiểm:{' '}
                            <strong>{o.receivedQty}</strong>
                          </div>
                        </div>
                        <span
                          className={`badge badge-${RECONCILE_STATUS_META[o.reconcileStatus].tone}`}
                        >
                          {RECONCILE_STATUS_META[o.reconcileStatus].label}
                        </span>
                      </div>

                      <div className="reconcile-pair">
                        <div className="reconcile-slot">
                          <div className="reconcile-slot-label">Ảnh mẫu đặt hàng</div>
                          {o.orderImage ? (
                            <img
                              src={o.orderImage}
                              alt="Ảnh mẫu đặt"
                              onClick={() =>
                                setLightbox({
                                  url: o.orderImage,
                                  title: `Ảnh mẫu đặt — ${o.orderCode}`,
                                })
                              }
                            />
                          ) : (
                            <div className="reconcile-slot-empty">Chưa có ảnh mẫu</div>
                          )}
                        </div>

                        <div className="reconcile-slot">
                          <div className="reconcile-slot-label">Ảnh thực tế về kho</div>
                          {o.arrivalImage ? (
                            <img
                              src={o.arrivalImage}
                              alt="Ảnh thực tế về kho"
                              onClick={() =>
                                setLightbox({
                                  url: o.arrivalImage,
                                  title: `Ảnh kiện về kho — ${o.orderCode}`,
                                })
                              }
                            />
                          ) : (
                            <div className="reconcile-slot-empty">
                              Chưa tải ảnh hàng về — Bấm nút dưới để chụp / dán ảnh đối chiếu
                            </div>
                          )}
                        </div>
                      </div>

                      {o.reconcileNote && (
                        <div className="cell-sub" style={{ background: '#F4F6F3', padding: '8px 10px', borderRadius: 6 }}>
                          <strong>Biên bản kiểm:</strong> {o.reconcileNote}
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className="cell-sub">
                          {o.importedToStock ? '✓ Đã nhập vào tồn kho' : 'Chưa cộng vào tồn kho'}
                        </span>
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() => setCompareOrder(o)}
                        >
                          <ScanEye size={14} /> Mở bàn đối chiếu & Up ảnh
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 5: STOCK EXPORT / IMPORT MOVEMENTS ==================== */}
          {activeTab === 'movements' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Xuất Tồn Kho, Nhập Kho & Nhật Ký Thẻ Kho</h2>
                  <p className="panel-subtitle">
                    Xuất bán buôn, xuất bán lẻ, kiểm kê chốt tồn, in phiếu giao hàng và xuất báo cáo Excel
                  </p>
                </div>
                <div className="header-inline-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => exportProductsInventoryCsv(products)}
                    disabled={products.length === 0}
                  >
                    <FileSpreadsheet size={14} /> Xuất Excel Tồn Kho Hiện Tại
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => exportMovementsCsv(filteredMovements)}
                    disabled={filteredMovements.length === 0}
                  >
                    <Download size={14} /> Xuất Sổ Xuất-Nhập-Tồn
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() =>
                      setMovementModalState({ open: true, defaultType: 'import' })
                    }
                    disabled={products.length === 0}
                  >
                    <ArrowDownToLine size={14} /> Lập Phiếu Nhập Kho
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() =>
                      setMovementModalState({ open: true, defaultType: 'export_wholesale' })
                    }
                    disabled={products.length === 0}
                  >
                    <ArrowUpFromLine size={14} /> Lập Phiếu Xuất Kho
                  </button>
                </div>
              </div>

              <div className="toolbar">
                <div className="status-chip-group">
                  <button
                    type="button"
                    className={`choice-chip tone-neutral ${movTypeFilter === 'ALL' ? 'is-selected' : ''}`}
                    onClick={() => setMovTypeFilter('ALL')}
                  >
                    Tất cả phiếu ({movements.length})
                  </button>
                  {(Object.keys(MOVEMENT_TYPE_META) as MovementType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`choice-chip tone-${MOVEMENT_TYPE_META[t].tone} ${
                        movTypeFilter === t ? 'is-selected' : ''
                      }`}
                      onClick={() => setMovTypeFilter(t)}
                    >
                      {MOVEMENT_TYPE_META[t].label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredMovements.length === 0 ? (
                <div className="empty-state">
                  <PackageCheck size={30} />
                  <h3>Chưa có phiếu xuất / nhập tồn kho</h3>
                  <p>
                    Hãy thêm sản phẩm vào kho rồi bấm "Lập Phiếu Xuất Kho" hoặc "Lập Phiếu Nhập Kho" để hệ thống tự động trừ/cộng tồn và in phiếu giao nhận.
                  </p>
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Mã phiếu & Thời gian</th>
                        <th>Loại giao dịch</th>
                        <th>Sản phẩm</th>
                        <th className="num">SL biến động</th>
                        <th className="num">Tồn Trước → Sau</th>
                        <th className="num">Đơn giá & Thành tiền</th>
                        <th>Đối tác / Chứng từ</th>
                        <th className="num">In phiếu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMovements.map((m) => {
                        const meta = MOVEMENT_TYPE_META[m.type];
                        return (
                          <tr key={m.id}>
                            <td>
                              <div className="mono" style={{ fontWeight: 700 }}>
                                {m.movementCode}
                              </div>
                              <div className="cell-sub">{formatDateTime(m.createdAt)}</div>
                            </td>
                            <td>
                              <span className={`badge badge-${meta.tone}`}>{meta.label}</span>
                            </td>
                            <td>
                              <div className="cell-title">{m.productName}</div>
                              <div className="cell-sub mono">SKU: {m.productSku}</div>
                            </td>
                            <td className="num mono" style={{ fontWeight: 700 }}>
                              {meta.direction === 'in'
                                ? `+${m.quantity}`
                                : meta.direction === 'out'
                                ? `-${m.quantity}`
                                : `${m.quantity}`}
                            </td>
                            <td className="num mono">
                              {m.stockBefore} → <strong>{m.stockAfter}</strong>
                            </td>
                            <td className="num mono">
                              <div style={{ fontWeight: 700 }}>{formatVnd(m.totalAmountVnd)}</div>
                              <div className="cell-sub">{formatVnd(m.unitPriceVnd)}/SP</div>
                            </td>
                            <td>
                              <div className="cell-title">{m.partnerName || '—'}</div>
                              <div className="cell-sub">
                                {m.referenceCode ? `Ref: ${m.referenceCode}` : m.note || '—'}
                              </div>
                              {m.proofImage && (
                                <button
                                  type="button"
                                  className="btn-ghost-xs"
                                  onClick={() =>
                                    setLightbox({
                                      url: m.proofImage,
                                      title: `Ảnh chứng từ phiếu ${m.movementCode}`,
                                    })
                                  }
                                >
                                  📷 Xem ảnh chứng từ
                                </button>
                              )}
                            </td>
                            <td className="num">
                              <button
                                type="button"
                                className="btn-secondary btn-sm"
                                onClick={() =>
                                  printStockVoucher(
                                    m,
                                    activeSetting.warehouseName,
                                    activeSetting.warehousePhone,
                                    activeSetting.warehouseAddress
                                  )
                                }
                              >
                                <Printer size={14} /> In phiếu
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 6: CUSTOMERS, RATES & TEAM COLLABORATION ==================== */}
          {activeTab === 'partners' && (
            <div className="two-col-grid">
              {/* Customers & Suppliers */}
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">Danh Sách Đại Lý Sỉ, Khách Lẻ & Xưởng Ngoại</h2>
                    <p className="panel-subtitle">
                      Lưu tuyến nhà xe gửi hàng, chính sách giá và công nợ phải thu
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => setCustomerModalState({ open: true, editing: null })}
                  >
                    <UserPlus size={14} /> Thêm đối tác
                  </button>
                </div>

                {customers.length === 0 ? (
                  <div className="empty-state">
                    <Users size={28} />
                    <h3>Chưa có hồ sơ khách sỉ / nhà cung cấp</h3>
                    <p>Lưu danh bạ đại lý lấy buôn để chọn nhanh khi tạo đơn order và phiếu xuất kho.</p>
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Khách hàng / Đối tác</th>
                          <th>Phân nhóm</th>
                          <th>Tuyến vận chuyển</th>
                          <th className="num">Công nợ</th>
                          <th className="num">Sửa</th>
                        </tr>
                      </thead>
                      <tbody>
                        {customers.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <div className="cell-title">{c.name}</div>
                              <div className="cell-sub">{c.phone || '—'}</div>
                            </td>
                            <td>
                              <span className={`badge badge-${CUSTOMER_TIER_META[c.tier].tone}`}>
                                {CUSTOMER_TIER_META[c.tier].label}
                              </span>
                            </td>
                            <td>
                              <div className="cell-sub">{c.address || '—'}</div>
                              <div className="cell-sub">{c.shippingNote}</div>
                            </td>
                            <td className="num mono" style={{ fontWeight: 700 }}>
                              {c.debtVnd > 0 ? (
                                <span className="text-warning">{formatVnd(c.debtVnd)}</span>
                              ) : (
                                '0 ₫'
                              )}
                            </td>
                            <td className="num">
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn-icon"
                                  onClick={() =>
                                    setCustomerModalState({ open: true, editing: c })
                                  }
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon text-danger"
                                  onClick={() =>
                                    void handleDeleteDoc('customers', c.id, c.name)
                                  }
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Warehouse Settings, Currency Rates & Team Invitations */}
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">Cấu Hình Kho, Bảng Tỷ Giá & Phân Quyền Team</h2>
                    <p className="panel-subtitle">
                      {isViewingOwnWarehouse
                        ? 'Mời email Google của nhân sự trong team để mọi người chấp nhận và cùng quản lý kho'
                        : `Bạn đang làm việc trong kho team "${activeSetting.warehouseName}" của chủ kho ${activeSetting.ownerEmail}`}
                    </p>
                  </div>
                  {!isViewingOwnWarehouse && user && (
                    <button
                      type="button"
                      className="btn-danger btn-sm"
                      onClick={() => void handleLeaveSharedWarehouse(activeSetting)}
                    >
                      Rời kho Team
                    </button>
                  )}
                </div>

                <form
                  className="panel-body"
                  onSubmit={handleSaveSettingsAndTeam}
                  style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
                >
                  <div className="form-grid-2">
                    <div>
                      <label htmlFor="set-wname" className="field-label">
                        Tên kho buôn (in trên phiếu xuất kho)
                      </label>
                      <input
                        id="set-wname"
                        className="input"
                        disabled={!isViewingOwnWarehouse}
                        value={settingDraft.warehouseName}
                        onChange={(e) =>
                          setSettingDraft({ ...settingDraft, warehouseName: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label htmlFor="set-wphone" className="field-label">
                        Hotline kho
                      </label>
                      <input
                        id="set-wphone"
                        className="input"
                        disabled={!isViewingOwnWarehouse}
                        value={settingDraft.warehousePhone}
                        onChange={(e) =>
                          setSettingDraft({ ...settingDraft, warehousePhone: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="set-waddr" className="field-label">
                      Địa chỉ kho tại Việt Nam
                    </label>
                    <input
                      id="set-waddr"
                      className="input"
                      disabled={!isViewingOwnWarehouse}
                      value={settingDraft.warehouseAddress}
                      onChange={(e) =>
                        setSettingDraft({ ...settingDraft, warehouseAddress: e.target.value })
                      }
                    />
                  </div>

                  <div className="form-section-title">Bảng tỷ giá ngoại tệ mặc định (VNĐ)</div>
                  <div className="form-grid-3">
                    <div>
                      <label htmlFor="rate-cny" className="field-label">
                        Tệ Trung (1 CNY)
                      </label>
                      <input
                        id="rate-cny"
                        type="number"
                        step="0.1"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateCNY}
                        onChange={(e) =>
                          setSettingDraft({ ...settingDraft, rateCNY: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-krw" className="field-label">
                        Won Hàn (1 KRW)
                      </label>
                      <input
                        id="rate-krw"
                        type="number"
                        step="0.01"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateKRW}
                        onChange={(e) =>
                          setSettingDraft({ ...settingDraft, rateKRW: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-jpy" className="field-label">
                        Yên Nhật (1 JPY)
                      </label>
                      <input
                        id="rate-jpy"
                        type="number"
                        step="0.1"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateJPY}
                        onChange={(e) =>
                          setSettingDraft({ ...settingDraft, rateJPY: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-usd" className="field-label">
                        Đô Mỹ (1 USD)
                      </label>
                      <input
                        id="rate-usd"
                        type="number"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateUSD}
                        onChange={(e) =>
                          setSettingDraft({ ...settingDraft, rateUSD: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-thb" className="field-label">
                        Baht Thái (1 THB)
                      </label>
                      <input
                        id="rate-thb"
                        type="number"
                        step="0.1"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateTHB}
                        onChange={(e) =>
                          setSettingDraft({ ...settingDraft, rateTHB: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-ship" className="field-label">
                        Cước mặc định / kg
                      </label>
                      <input
                        id="rate-ship"
                        type="number"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.defaultShippingPerKg}
                        onChange={(e) =>
                          setSettingDraft({
                            ...settingDraft,
                            defaultShippingPerKg: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </div>

                  {isViewingOwnWarehouse && (
                    <>
                      <div className="form-section-title">
                        Mời Thành Viên Team Vận Hành Kho (Tối đa 20 email)
                      </div>
                      <div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input
                            id="team-email-add"
                            type="email"
                            className="input"
                            placeholder="Nhập Gmail của nhân viên kho / đồng đội..."
                            value={teamEmailInput}
                            onChange={(e) => setTeamEmailInput(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              const clean = teamEmailInput.trim().toLowerCase();
                              if (!clean || !clean.includes('@')) return;
                              if (invitedEmailsDraft.length >= 20) return;
                              if (!invitedEmailsDraft.includes(clean)) {
                                setInvitedEmailsDraft([...invitedEmailsDraft, clean]);
                              }
                              setTeamEmailInput('');
                            }}
                          >
                            Thêm lời mời
                          </button>
                        </div>
                        <div className="field-hint">
                          Khi thành viên đăng nhập bằng Gmail được mời và bấm <strong>Chấp nhận tham gia</strong>, họ sẽ có quyền tạo đơn order, đối chiếu ảnh và xuất nhập kho chung.
                        </div>

                        <div className="email-chip-list">
                          {invitedEmailsDraft.length === 0 ? (
                            <span className="cell-sub">Chưa gửi lời mời email phụ nào.</span>
                          ) : (
                            invitedEmailsDraft.map((em) => (
                              <span key={em} className="badge badge-info">
                                {em}
                                <button
                                  type="button"
                                  className="btn-ghost-xs"
                                  onClick={() =>
                                    setInvitedEmailsDraft(invitedEmailsDraft.filter((x) => x !== em))
                                  }
                                  aria-label={`Thu hồi lời mời ${em}`}
                                >
                                  ×
                                </button>
                              </span>
                            ))
                          )}
                        </div>

                        {memberIdsDraft.filter((uid) => uid !== user?.uid).length > 0 && (
                          <div style={{ marginTop: 10 }}>
                            <div className="field-label">
                              Thành viên đã chấp nhận ({memberIdsDraft.length - 1} thành viên):
                            </div>
                            <div className="email-chip-list">
                              {memberIdsDraft
                                .filter((uid) => uid !== user?.uid)
                                .map((uid) => (
                                  <span key={uid} className="badge badge-success">
                                    UID: {uid.slice(0, 10)}...
                                    <button
                                      type="button"
                                      className="btn-ghost-xs"
                                      onClick={() =>
                                        setMemberIdsDraft(memberIdsDraft.filter((x) => x !== uid))
                                      }
                                      title="Thu hồi quyền thành viên này"
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                        <button type="submit" className="btn-primary" disabled={savingSettings}>
                          {savingSettings ? 'Đang lưu...' : 'Lưu cài đặt & Lời mời Team'}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      {productModalState.open && (
        <ProductModal
          initial={productModalState.editing}
          setting={activeSetting}
          onClose={() => setProductModalState({ open: false })}
          onSave={handleSaveProduct}
        />
      )}

      {orderModalState.open && (
        <OrderModal
          initial={orderModalState.editing}
          products={products}
          customers={customers}
          setting={activeSetting}
          onClose={() => setOrderModalState({ open: false })}
          onSave={handleSaveOrder}
        />
      )}

      {movementModalState.open && (
        <StockMovementModal
          products={products}
          customers={customers}
          defaultType={movementModalState.defaultType}
          defaultProductId={movementModalState.defaultProductId}
          onClose={() => setMovementModalState({ open: false })}
          onSave={handleSaveStockMovement}
        />
      )}

      {customerModalState.open && (
        <CustomerModal
          initial={customerModalState.editing}
          onClose={() => setCustomerModalState({ open: false })}
          onSave={handleSaveCustomer}
        />
      )}

      {compareOrder && (
        <ImageCompareModal
          order={compareOrder}
          onClose={() => setCompareOrder(null)}
          onSaveReconcile={handleSaveReconcile}
        />
      )}

      {lightbox && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
        >
          <div
            className="modal-panel"
            style={{ maxWidth: 880 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title">{lightbox.title}</h2>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setLightbox(null)}
                aria-label="Đóng ảnh phóng to"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ background: '#11191F' }}>
              <img src={lightbox.url} alt={lightbox.title} className="lightbox-img" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
