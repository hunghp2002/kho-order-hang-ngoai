import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Boxes,
  Calculator,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Globe2,
  Image as ImageIcon,
  ImagePlus,
  LayoutGrid,
  List,
  LogIn,
  LogOut,
  MapPin,
  PackageCheck,
  PackagePlus,
  Plus,
  Printer,
  RefreshCw,
  ScanEye,
  Search,
  ShoppingBag,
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
  CountryCode,
  CurrencyCode,
  Customer,
  ForeignOrder,
  MovementType,
  OrderStatus,
  PickupStatus,
  Product,
  ReconcileStatus,
  StockMovement,
  WarehouseSetting,
} from './types';
import {
  COUNTRY_DEFAULT_CURRENCY,
  COUNTRY_SHORT_LABELS,
  CURRENCY_SYMBOLS,
  CUSTOMER_TIER_META,
  MOVEMENT_TYPE_META,
  ORDER_STATUS_META,
  PICKUP_STATUS_META,
  RECONCILE_STATUS_META,
} from './types';
import {
  compressImageToDataUrl,
  computeLandingUnitCostVnd,
  DEFAULT_WAREHOUSE_SETTING,
  exportMovementsCsv,
  exportOrdersCsv,
  exportProductsInventoryCsv,
  fetchLiveExchangeRates,
  formatDateTime,
  formatNumber,
  formatTimeOnly,
  formatVnd,
  generateCode,
  getRateForCurrency,
  LIVE_RATE_REFRESH_INTERVAL_MS,
  type LiveRateSnapshot,
  printInventorySheet,
  printStockVoucher,
} from './utils/warehouse';
import { buildSampleDataset } from './data/sampleData';
import type { ParsedSheetRow } from './utils/sourcing';
import { suggestNativeKeyword } from './utils/sourcing';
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
import { LinkFinderModal } from './components/LinkFinderModal';
import { SheetImportModal } from './components/SheetImportModal';

type ActiveTab = 'inventory' | 'orders' | 'reconcile' | 'movements' | 'overview' | 'partners';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsStandaloneSignIn, setNeedsStandaloneSignIn] = useState(isEmbeddedPreview());
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  // Default right to Inventory & Batch Buying Sheet ("Kho & Bảng Hàng Đài/Hàn/Thái") so user immediately sees their modernized warehouse
  const [activeTab, setActiveTab] = useState<ActiveTab>('inventory');

  // Explicit workspace state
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
  const [invSearch, setInvSearch] = useState('');
  const [invCountryFilter, setInvCountryFilter] = useState<'ALL' | CountryCode>('ALL');
  const [invBatchFilter, setInvBatchFilter] = useState<string>('ALL');
  const [invQuickFilter, setInvQuickFilter] = useState<
    'ALL' | 'NO_IMAGE' | 'NO_LINK' | 'NEED_BUY' | 'LOW_STOCK'
  >('ALL');
  const [invViewMode, setInvViewMode] = useState<'table' | 'catalog'>('table');

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [orderTierFilter, setOrderTierFilter] = useState<string>('ALL');

  const [reconcileFilter, setReconcileFilter] = useState<'ALL' | ReconcileStatus>('ALL');
  const [movTypeFilter, setMovTypeFilter] = useState<'ALL' | MovementType>('ALL');

  // Quick Landing Cost Calculator on Overview (defaulting to Taiwan Dollar TWD)
  const [calcCurr, setCalcCurr] = useState<CurrencyCode>('TWD');
  const [calcPrice, setCalcPrice] = useState<number>(380);
  const [calcQty, setCalcQty] = useState<number>(12);
  const [calcWeight, setCalcWeight] = useState<number>(7.5);
  const [calcFee, setCalcFee] = useState<number>(0);

  // Hidden quick file input for 1-click inline row photo upload
  const quickPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [quickPhotoTargetId, setQuickPhotoTargetId] = useState<string>('');

  // Modals
  const [productModalState, setProductModalState] = useState<{
    open: boolean;
    editing?: Product | null;
    prefill?: Partial<ProductDraft> | null;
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
  const [linkFinderState, setLinkFinderState] = useState<{
    open: boolean;
    product?: Product | null;
  }>({ open: false });
  const [sheetImportOpen, setSheetImportOpen] = useState(false);
  const [compareOrder, setCompareOrder] = useState<ForeignOrder | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  // Settings & continuous 10-minute live exchange rate sync state
  const [teamEmailInput, setTeamEmailInput] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [liveRateSnap, setLiveRateSnap] = useState<LiveRateSnapshot | null>(null);
  const [refreshingRates, setRefreshingRates] = useState(false);
  const [autoSyncRates, setAutoSyncRates] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('khoorder_auto_sync_rates') !== '0';
    } catch {
      return true;
    }
  });
  const lastRateFetchRef = useRef<number>(0);
  const lastSyncedFirestoreKeyRef = useRef<string>('');

  const toggleAutoSyncRates = useCallback((enabled: boolean) => {
    setAutoSyncRates(enabled);
    try {
      window.localStorage.setItem('khoorder_auto_sync_rates', enabled ? '1' : '0');
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  const refreshRatesNow = useCallback(async (force = false, showToast = false) => {
    setRefreshingRates(true);
    try {
      const snap = await fetchLiveExchangeRates(force);
      lastRateFetchRef.current = snap.fetchedAt || Date.now();
      setLiveRateSnap(snap);
      if (showToast) {
        setNotice({
          tone: 'success',
          text: `Đã cập nhật tỷ giá trực tuyến lúc ${formatTimeOnly(snap.fetchedAt)}: 1 TWD = ${formatNumber(snap.rates.rateTWD)} ₫ • 1 KRW = ${formatNumber(snap.rates.rateKRW)} ₫ • 1 THB = ${formatNumber(snap.rates.rateTHB)} ₫ • 1 USD = ${formatNumber(snap.rates.rateUSD)} ₫.`,
        });
      }
    } catch (err) {
      if (showToast) {
        setNotice({
          tone: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Không thể làm mới tỷ giá trực tuyến lúc này. Hệ thống sẽ tự thử lại.',
        });
      }
    } finally {
      setRefreshingRates(false);
    }
  }, []);

  // Continuous 10-minute exchange rate auto-refresh loop
  useEffect(() => {
    void refreshRatesNow(false, false);

    const intervalId = window.setInterval(() => {
      void refreshRatesNow(false, false);
    }, LIVE_RATE_REFRESH_INTERVAL_MS);

    const handleWakeOrOnline = () => {
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - lastRateFetchRef.current;
        if (!lastRateFetchRef.current || elapsed >= LIVE_RATE_REFRESH_INTERVAL_MS) {
          void refreshRatesNow(false, false);
        }
      }
    };

    document.addEventListener('visibilitychange', handleWakeOrOnline);
    window.addEventListener('online', handleWakeOrOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleWakeOrOnline);
      window.removeEventListener('online', handleWakeOrOnline);
    };
  }, [refreshRatesNow]);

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
    let base: WarehouseSetting;
    if (user && activeWarehouseId !== user.uid) {
      const teamWh = joinedWarehouses.find((w) => w.id === activeWarehouseId);
      base = teamWh
        ? { ...DEFAULT_WAREHOUSE_SETTING, ...teamWh }
        : {
            id: user.uid,
            ...DEFAULT_WAREHOUSE_SETTING,
            ownerId: user.uid,
            ownerEmail: (user.email || '').toLowerCase(),
            invitedEmails: [],
            memberIds: [user.uid],
            updatedAt: 0,
          };
    } else if (ownSetting) {
      base = { ...DEFAULT_WAREHOUSE_SETTING, ...ownSetting };
    } else {
      base = {
        id: user?.uid || 'default',
        ...DEFAULT_WAREHOUSE_SETTING,
        ownerId: user?.uid || '',
        ownerEmail: (user?.email || '').toLowerCase(),
        invitedEmails: [],
        memberIds: user ? [user.uid] : [],
        updatedAt: 0,
      };
    }

    if (autoSyncRates && liveRateSnap) {
      return {
        ...base,
        ...liveRateSnap.rates,
      };
    }
    return base;
  }, [user, activeWarehouseId, joinedWarehouses, ownSetting, autoSyncRates, liveRateSnap]);

  // Keep owner's persisted warehouseSettings document synced with live rates every 10 minutes
  useEffect(() => {
    if (!user || !isViewingOwnWarehouse || !ownSetting || !autoSyncRates || !liveRateSnap) {
      return;
    }
    const r = liveRateSnap.rates;
    const hasDrift =
      Math.abs((ownSetting.rateTWD || 0) - r.rateTWD) > 0.05 ||
      Math.abs((ownSetting.rateKRW || 0) - r.rateKRW) > 0.02 ||
      Math.abs((ownSetting.rateTHB || 0) - r.rateTHB) > 0.05 ||
      Math.abs((ownSetting.rateCNY || 0) - r.rateCNY) > 0.05 ||
      Math.abs((ownSetting.rateJPY || 0) - r.rateJPY) > 0.05 ||
      Math.abs((ownSetting.rateUSD || 0) - r.rateUSD) > 0.5 ||
      Math.abs((ownSetting.rateEUR || 0) - r.rateEUR) > 0.5;

    if (!hasDrift) return;

    const syncKey = `${user.uid}:${liveRateSnap.fetchedAt}`;
    if (lastSyncedFirestoreKeyRef.current === syncKey) return;

    const now = Date.now();
    if (now < (ownSetting.updatedAt || 0)) return;

    lastSyncedFirestoreKeyRef.current = syncKey;
    void updateDoc(doc(db, 'warehouseSettings', user.uid), {
      rateTWD: r.rateTWD,
      rateKRW: r.rateKRW,
      rateTHB: r.rateTHB,
      rateCNY: r.rateCNY,
      rateJPY: r.rateJPY,
      rateUSD: r.rateUSD,
      rateEUR: r.rateEUR,
      updatedAt: now,
    }).catch(() => {
      // Ignore transient network errors; liveRateSnap overlay already keeps UI rates accurate
    });
  }, [user, isViewingOwnWarehouse, ownSetting, autoSyncRates, liveRateSnap]);

  const [settingDraft, setSettingDraft] = useState(DEFAULT_WAREHOUSE_SETTING);
  const [invitedEmailsDraft, setInvitedEmailsDraft] = useState<string[]>([]);
  const [memberIdsDraft, setMemberIdsDraft] = useState<string[]>([]);

  useEffect(() => {
    setSettingDraft({
      warehouseName: activeSetting.warehouseName,
      warehousePhone: activeSetting.warehousePhone,
      warehouseAddress: activeSetting.warehouseAddress,
      rateTWD: activeSetting.rateTWD || DEFAULT_WAREHOUSE_SETTING.rateTWD,
      rateKRW: activeSetting.rateKRW,
      rateTHB: activeSetting.rateTHB,
      rateCNY: activeSetting.rateCNY,
      rateJPY: activeSetting.rateJPY,
      rateUSD: activeSetting.rateUSD,
      rateEUR: activeSetting.rateEUR,
      defaultShippingPerKg: activeSetting.defaultShippingPerKg,
    });
    setInvitedEmailsDraft(activeSetting.invitedEmails || []);
    setMemberIdsDraft(activeSetting.memberIds || (user ? [user.uid] : []));
  }, [activeSetting, user]);

  // 1. Auth state + WarehouseSetting listeners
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

  // 2. Scoped data listeners for activeWarehouseId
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

  // Batch import rows from Google Sheet (chunked in groups of 8 so both owners and collaborators stay well under Firestore rule call limits)
  const handleImportSheetRows = async (params: {
    rows: ParsedSheetRow[];
    batchName: string;
    originCountry: CountryCode;
  }) => {
    const u = await requireSignedInUser();
    if (!u) throw new Error('Vui lòng đăng nhập Google để nhập bảng hàng vào kho.');

    const attr = getRecordAttribution(u);
    const rate = getRateForCurrency(COUNTRY_DEFAULT_CURRENCY[params.originCountry], activeSetting);
    const chunkSize = 8;

    try {
      if (attr.ownerId === u.uid && !ownSetting) {
        await setDoc(doc(db, 'warehouseSettings', u.uid), {
          ...DEFAULT_WAREHOUSE_SETTING,
          ownerId: u.uid,
          ownerEmail: attr.createdByEmail,
          invitedEmails: [],
          memberIds: [u.uid],
          updatedAt: Date.now(),
        });
      }

      for (let start = 0; start < params.rows.length; start += chunkSize) {
        const slice = params.rows.slice(start, start + chunkSize);
        const batch = writeBatch(db);
        const now = Date.now();

        slice.forEach((item, offset) => {
          const idx = start + offset;
          const docId = `${item.sku.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}-${attr.ownerId.slice(0, 6)}`;
          batch.set(doc(db, 'products', docId), {
            sku: item.sku,
            name: item.name,
            category: item.category,
            batchName: params.batchName.slice(0, 100),
            originCountry: params.originCountry,
            unit: item.unit,
            shelfLocation: params.batchName.slice(0, 80),
            variantBreakdown: item.variantBreakdown,
            pickupStatus: item.pickupStatus,
            foreignPrice: item.costPrice > 0 ? Math.round(item.costPrice / Math.max(1, rate)) : 0,
            foreignCurrency: COUNTRY_DEFAULT_CURRENCY[params.originCountry],
            costPrice: item.costPrice,
            wholesalePrice: item.wholesalePrice,
            minWholesaleQty: 5,
            retailPrice: item.retailPrice,
            priceNote: item.priceNote,
            stockQty: item.stockQty,
            minStockAlert: 2,
            imageUrl: '',
            supplierName: item.supplierName,
            sourceLink: item.sourceLink,
            fbLink: item.fbLink,
            nativeKeyword: item.nativeKeyword,
            notes: item.variantBreakdown
              ? `Phân loại: ${item.variantBreakdown} | Giá sheet: ${item.priceNote}`
              : `Giá sheet: ${item.priceNote}`,
            ...attr,
            createdAt: now - (params.rows.length - idx) * 10,
            updatedAt: now,
          });
        });

        await batch.commit();
      }

      setInvBatchFilter(params.batchName);
      setActiveTab('inventory');
      setNotice({
        tone: 'success',
        text: `Đã nhập thành công ${params.rows.length} mặt hàng vào đợt "${params.batchName}"! Bấm "+ Ảnh" hoặc "Tìm link" trên từng dòng để bổ sung ảnh và link mua Shopee/Coupang.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  };

  // Inline quick photo upload for any product row
  const handleQuickRowPhotoSelected = async (file?: File | null) => {
    if (!file || !quickPhotoTargetId) return;
    const u = await requireSignedInUser();
    if (!u) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      await updateDoc(doc(db, 'products', quickPhotoTargetId), {
        imageUrl: compressed,
        updatedAt: Date.now(),
      });
      setNotice({ tone: 'success', text: 'Đã cập nhật ảnh sản phẩm vào kho!' });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu ảnh.',
      });
    } finally {
      setQuickPhotoTargetId('');
    }
  };

  // Save found Shopee/Coupang link & pasted photo from LinkFinderModal
  const handleSaveFoundLinkToProduct = async (
    productId: string,
    updates: {
      imageUrl: string;
      sourceLink: string;
      fbLink: string;
      supplierName: string;
      nativeKeyword: string;
    }
  ) => {
    const u = await requireSignedInUser();
    if (!u) throw new Error('Vui lòng đăng nhập Google để lưu.');
    try {
      await updateDoc(doc(db, 'products', productId), {
        ...updates,
        updatedAt: Date.now(),
      });
      setNotice({
        tone: 'success',
        text: 'Đã lưu ảnh sản phẩm và link mua hàng vào kho!',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
    }
  };

  // 1-click toggle pickup status (Chờ mua -> Gom 1 phần -> Đã đủ 👌 -> Sẵn kho VN)
  const handleCyclePickupStatus = async (product: Product) => {
    const u = await requireSignedInUser();
    if (!u) return;
    const current: PickupStatus = product.pickupStatus || 'in_vn_stock';
    const next = PICKUP_STATUS_META[current].next;
    try {
      await updateDoc(doc(db, 'products', product.id), {
        pickupStatus: next,
        updatedAt: Date.now(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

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
        text: `Đã tham gia kho team "${inviteWh.warehouseName}"!`,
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

  // Seed sample Taiwan/Korea/Thailand dataset (split into 2 small batches for rule call quota safety)
  const handleSeedDemoData = async () => {
    const u = await requireSignedInUser();
    if (!u) return;
    setSeeding(true);
    setNotice(null);
    try {
      const attr = getRecordAttribution(u);
      const dataset = buildSampleDataset(attr.ownerId, attr.createdByUid, attr.createdByEmail);

      const batch1 = writeBatch(db);
      if (attr.ownerId === u.uid && !ownSetting) {
        batch1.set(doc(db, 'warehouseSettings', u.uid), {
          ...DEFAULT_WAREHOUSE_SETTING,
          ownerId: u.uid,
          ownerEmail: attr.createdByEmail,
          invitedEmails: [],
          memberIds: [u.uid],
          updatedAt: Date.now(),
        });
      }
      dataset.products.forEach(({ id, ...data }) => {
        batch1.set(doc(db, 'products', id), data);
      });
      dataset.customers.forEach(({ id, ...data }) => {
        batch1.set(doc(db, 'customers', id), data);
      });
      await batch1.commit();

      const batch2 = writeBatch(db);
      dataset.orders.forEach(({ id, ...data }) => {
        batch2.set(doc(db, 'orders', id), data);
      });
      dataset.movements.forEach(({ id, ...data }) => {
        batch2.set(doc(db, 'stockMovements', id), data);
      });
      await batch2.commit();

      setNotice({
        tone: 'success',
        text: 'Đã nạp dữ liệu mẫu Đài Loan (Bánh dứa Chia Te, Trà TenRen 913), Hàn Quốc (Coupang Torriden) và Thái Lan (Hong Thai)!',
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
    const productSku = targetProd?.sku || order.productSku || generateCode(order.sourceCountry);
    const stockBefore = targetProd ? targetProd.stockQty : 0;
    const stockAfter = stockBefore + qtyToImport;

    if (targetProd) {
      batch.update(doc(db, 'products', targetProd.id), {
        stockQty: stockAfter,
        pickupStatus: 'in_vn_stock',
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
      const kw = suggestNativeKeyword(order.productName, order.sourceCountry);

      batch.set(newProdRef, {
        sku: productSku,
        name: order.productName,
        category: kw.suggestedCategory,
        batchName: order.trackingCode || 'Hàng Order Mới Về',
        originCountry: order.sourceCountry,
        unit: 'Hộp/Cái',
        shelfLocation: 'Khu Hàng Mới Về',
        variantBreakdown: order.variantNote || '',
        pickupStatus: 'in_vn_stock',
        foreignPrice: order.foreignUnitPrice,
        foreignCurrency: order.foreignCurrency,
        costPrice: order.estimatedUnitCostVnd,
        wholesalePrice: autoWholesale,
        minWholesaleQty: 5,
        retailPrice: autoRetail,
        priceNote: '',
        stockQty: stockAfter,
        minStockAlert: 3,
        imageUrl: overrideArrivalImage || order.arrivalImage || order.orderImage || '',
        supplierName: order.sourcePlatform || '',
        sourceLink: order.sourceLink || '',
        fbLink: '',
        nativeKeyword: kw.nativeKeyword,
        notes: `Tự động nhập kho từ đơn ${order.orderCode}`,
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
      partnerName: order.sourcePlatform || COUNTRY_SHORT_LABELS[order.sourceCountry],
      partnerPhone: '',
      referenceCode: order.orderCode,
      proofImage: overrideArrivalImage ?? order.arrivalImage ?? '',
      note: `Nhập kho từ đơn order ${order.orderCode} (${order.trackingCode || 'K.Tracking'})`,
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
      text: `Đã cộng +${qtyToImport} sản phẩm từ đơn ${order.orderCode} vào tồn kho (${productSku})!`,
    });
  };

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

      const existingAccepted = ownSetting?.memberIds || [u.uid];
      const allowedMembers = Array.from(
        new Set([
          u.uid,
          ...memberIdsDraft.filter((uid) => existingAccepted.includes(uid)),
        ])
      ).slice(0, 21);

      await setDoc(doc(db, 'warehouseSettings', u.uid), {
        warehouseName: (settingDraft.warehouseName.trim() || 'Kho Hàng Ngoại Đài • Hàn • Thái').slice(0, 150),
        warehousePhone: settingDraft.warehousePhone.trim().slice(0, 40),
        warehouseAddress: settingDraft.warehouseAddress.trim().slice(0, 300),
        rateTWD: Math.max(0.01, Number(settingDraft.rateTWD) || DEFAULT_WAREHOUSE_SETTING.rateTWD || 788),
        rateKRW: Math.max(0.01, Number(settingDraft.rateKRW) || DEFAULT_WAREHOUSE_SETTING.rateKRW),
        rateTHB: Math.max(0.01, Number(settingDraft.rateTHB) || DEFAULT_WAREHOUSE_SETTING.rateTHB),
        rateCNY: Math.max(0.01, Number(settingDraft.rateCNY) || DEFAULT_WAREHOUSE_SETTING.rateCNY),
        rateJPY: Math.max(0.01, Number(settingDraft.rateJPY) || DEFAULT_WAREHOUSE_SETTING.rateJPY),
        rateUSD: Math.max(0.01, Number(settingDraft.rateUSD) || DEFAULT_WAREHOUSE_SETTING.rateUSD),
        rateEUR: Math.max(0.01, Number(settingDraft.rateEUR) || DEFAULT_WAREHOUSE_SETTING.rateEUR),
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
        text: 'Đã lưu cấu hình tỷ giá (TWD, KRW, THB...) và danh sách lời mời Team!',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `warehouseSettings/${u.uid}`);
    } finally {
      setSavingSettings(false);
    }
  };

  // Computed metrics & batch tabs
  const metrics = useMemo(() => {
    const totalSkus = products.length;
    const totalUnits = products.reduce((s, p) => s + p.stockQty, 0);
    const totalStockCost = products.reduce((s, p) => s + p.stockQty * p.costPrice, 0);
    const totalStockWholesale = products.reduce((s, p) => s + p.stockQty * p.wholesalePrice, 0);
    const lowStockItems = products.filter((p) => p.stockQty <= p.minStockAlert);
    const missingImageCount = products.filter((p) => !p.imageUrl).length;
    const missingLinkCount = products.filter((p) => !p.sourceLink).length;
    const needBuyCount = products.filter(
      (p) => p.pickupStatus === 'need_buy' || p.pickupStatus === 'partial_picked'
    ).length;

    const batches = Array.from(
      new Set(products.map((p) => (p.batchName || '').trim()).filter(Boolean))
    );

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
      missingImageCount,
      missingLinkCount,
      needBuyCount,
      batches,
      activeOrders,
      pendingReconcileOrders,
      totalOrderReceivable,
      totalExportRevenue,
      incomingByProd,
    };
  }, [products, orders, movements]);

  const filteredProducts = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (invCountryFilter !== 'ALL' && p.originCountry !== invCountryFilter) return false;
      if (invBatchFilter !== 'ALL' && (p.batchName || '') !== invBatchFilter) return false;
      if (invQuickFilter === 'NO_IMAGE' && p.imageUrl) return false;
      if (invQuickFilter === 'NO_LINK' && p.sourceLink) return false;
      if (
        invQuickFilter === 'NEED_BUY' &&
        p.pickupStatus !== 'need_buy' &&
        p.pickupStatus !== 'partial_picked'
      )
        return false;
      if (invQuickFilter === 'LOW_STOCK' && p.stockQty > p.minStockAlert) return false;

      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.variantBreakdown || '').toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        (p.nativeKeyword || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, invSearch, invCountryFilter, invBatchFilter, invQuickFilter]);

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
    inventory: {
      title: 'Kho Hàng & Bảng Gom Đợt (Đài Loan • Hàn Quốc • Thái Lan)',
      subtitle:
        'Nâng cấp từ Google Sheet của bạn: Thêm ảnh trực tiếp vào kho, tìm link mua Shopee TW / Coupang / Shopee TH, quản lý phân loại vị/hộp, Giá bán lẻ & Giá giao sỉ',
    },
    orders: {
      title: 'Nhận Order Khách Sỉ / Lẻ & Theo Dõi Chuyến Bay',
      subtitle:
        'Quản lý đơn khách đặt hàng Đài Loan, Hàn Quốc, Thái Lan kèm tiền cọc, công nợ và 1 chạm cộng vào tồn kho',
    },
    reconcile: {
      title: 'Đối Chiếu Hình Ảnh Mẫu Đặt Hàng & Ảnh Kiện Về Kho',
      subtitle:
        'Tải ảnh khui thùng, dán ảnh Ctrl+V hoặc chụp camera để kiểm tra mẫu mã & số lượng trước khi giao khách',
    },
    movements: {
      title: 'Xuất Tồn Kho (Giá Giao Sỉ / Giá Lẻ) & Báo Cáo Excel',
      subtitle:
        'Lập phiếu xuất giá giao sỉ, xuất bán lẻ, in phiếu giao hàng và xuất file Excel CSV chuẩn tiếng Việt',
    },
    overview: {
      title: `${activeSetting.warehouseName} — Tổng Quan & Tính Giá Ngoại Tệ`,
      subtitle:
        'Tổng hợp vốn tồn kho, công cụ quy đổi Đài tệ (TWD) / Won Hàn (KRW) / Baht Thái (THB) và cảnh báo tồn thấp',
    },
    partners: {
      title: 'Khách Sỉ / Lẻ, Tỷ Giá Đài-Hàn-Thái & Phân Quyền Team',
      subtitle:
        'Quản lý danh bạ khách lấy giá giao sỉ, chỉnh tỷ giá mặc định và mời thành viên team cùng vận hành kho',
    },
  };

  return (
    <div className="app-layout">
      {/* Hidden input for 1-click inline table thumbnail photo upload */}
      <input
        ref={quickPhotoInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          void handleQuickRowPhotoSelected(f);
          e.target.value = '';
        }}
      />

      {/* Sidebar Navigation */}
      <aside className="sidebar" aria-label="Điều hướng phân hệ kho">
        <div className="brand-box">
          <div className="brand-mark">
            <Warehouse size={20} />
          </div>
          <div>
            <div className="brand-name">KhoOrder Pro</div>
            <div className="brand-sub">Chuyên Đài • Hàn • Thái</div>
          </div>
        </div>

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

        <div className="nav-section-label">Nghiệp vụ kho & gom hàng</div>
        <nav className="nav-list">
          <button
            id="nav-tab-inventory"
            type="button"
            className={`nav-btn ${activeTab === 'inventory' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('inventory')}
          >
            <span className="nav-btn-left">
              <Boxes size={17} /> Kho & Bảng Hàng
            </span>
            <span className="nav-count">{products.length}</span>
          </button>

          <button
            id="nav-tab-find-links"
            type="button"
            className="nav-btn"
            onClick={() => setLinkFinderState({ open: true, product: null })}
          >
            <span className="nav-btn-left">
              <Search size={17} /> Tìm Link Shopee/Coupang
            </span>
          </button>

          <button
            id="nav-tab-orders"
            type="button"
            className={`nav-btn ${activeTab === 'orders' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            <span className="nav-btn-left">
              <Globe2 size={17} /> Đơn Khách Order
            </span>
            <span className="nav-count">{metrics.activeOrders.length}</span>
          </button>

          <button
            id="nav-tab-reconcile"
            type="button"
            className={`nav-btn ${activeTab === 'reconcile' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('reconcile')}
          >
            <span className="nav-btn-left">
              <ScanEye size={17} /> Đối Chiếu Ảnh Về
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
            id="nav-tab-overview"
            type="button"
            className={`nav-btn ${activeTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <span className="nav-btn-left">
              <Calculator size={17} /> Tổng Quan & Tính Giá
            </span>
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
              <span className="rate-live-badge" title="Tự động cập nhật liên tục 10 phút/lần">
                <span className={`rate-live-dot ${autoSyncRates ? '' : 'is-manual'}`} />
                <span>{autoSyncRates ? 'Tỷ giá Google (10p)' : 'Tỷ giá khóa tay'}</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button
                  id="btn-refresh-live-rates"
                  type="button"
                  className="btn-ghost-xs"
                  disabled={refreshingRates}
                  title="Cập nhật tỷ giá trực tuyến ngay"
                  onClick={() => void refreshRatesNow(true, true)}
                >
                  <RefreshCw size={12} className={refreshingRates ? 'spin-anim' : ''} />
                </button>
                <button
                  type="button"
                  className="btn-ghost-xs"
                  onClick={() => setActiveTab('partners')}
                >
                  Cài đặt
                </button>
              </div>
            </div>
            <div className="rate-mini-grid mono">
              <a
                href="https://www.google.com/search?q=1+TWD+to+VND"
                target="_blank"
                rel="noopener noreferrer"
                className="rate-mini-link"
                title="Đối chiếu 1 TWD sang VND trên Google"
              >
                🇹🇼 TWD: {formatNumber(activeSetting.rateTWD || DEFAULT_WAREHOUSE_SETTING.rateTWD || 788)}
              </a>
              <a
                href="https://www.google.com/search?q=1+KRW+to+VND"
                target="_blank"
                rel="noopener noreferrer"
                className="rate-mini-link"
                title="Đối chiếu 1 KRW sang VND trên Google"
              >
                🇰🇷 KRW: {formatNumber(activeSetting.rateKRW)}
              </a>
              <a
                href="https://www.google.com/search?q=1+THB+to+VND"
                target="_blank"
                rel="noopener noreferrer"
                className="rate-mini-link"
                title="Đối chiếu 1 THB sang VND trên Google"
              >
                🇹🇭 THB: {formatNumber(activeSetting.rateTHB)}
              </a>
              <a
                href="https://www.google.com/search?q=1+USD+to+VND"
                target="_blank"
                rel="noopener noreferrer"
                className="rate-mini-link"
                title="Đối chiếu 1 USD sang VND trên Google"
              >
                🇺🇸 USD: {formatNumber(activeSetting.rateUSD)}
              </a>
              <a
                href="https://www.google.com/search?q=1+CNY+to+VND"
                target="_blank"
                rel="noopener noreferrer"
                className="rate-mini-link"
                title="Đối chiếu 1 CNY sang VND trên Google"
              >
                🇨🇳 CNY: {formatNumber(activeSetting.rateCNY)}
              </a>
              <a
                href="https://www.google.com/search?q=1+JPY+to+VND"
                target="_blank"
                rel="noopener noreferrer"
                className="rate-mini-link"
                title="Đối chiếu 1 JPY sang VND trên Google"
              >
                🇯🇵 JPY: {formatNumber(activeSetting.rateJPY)}
              </a>
            </div>
            <div className="rate-mini-meta mono">
              <span>
                {liveRateSnap ? `Lúc ${formatTimeOnly(liveRateSnap.fetchedAt)}` : 'Đang đồng bộ...'}
              </span>
              <span>
                {autoSyncRates && liveRateSnap
                  ? `Kế: ${formatTimeOnly(liveRateSnap.nextUpdateAt)}`
                  : 'Thủ công'}
              </span>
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
              id="btn-import-google-sheet"
              type="button"
              className="btn-secondary"
              onClick={() => setSheetImportOpen(true)}
            >
              <FileSpreadsheet size={16} /> Nhập Sheet Hàng Đài 26/12
            </button>
            <button
              id="btn-open-link-finder"
              type="button"
              className="btn-secondary"
              onClick={() => setLinkFinderState({ open: true, product: null })}
            >
              <Search size={16} /> Tìm link Shopee / Coupang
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
              <ArrowUpFromLine size={16} /> Xuất kho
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
          {authReady && !user && (
            <div className="banner banner-auth">
              <div className="banner-text">
                <LogIn size={18} color="#0B6B58" />
                <div>
                  <strong>Chào mừng bạn đến với KhoOrder Pro (Đài Loan • Hàn Quốc • Thái Lan):</strong>{' '}
                  Bạn có thể mở thử công cụ <strong>Tìm link Shopee / Coupang</strong> hoặc xem trước{' '}
                  <strong>55 mặt hàng từ Sheet Hàng Đài 26/12</strong> ngay. Hãy đăng nhập Google để lưu
                  ảnh & đồng bộ kho cùng team!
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

          {user &&
            pendingInvites.map((inv) => (
              <div key={inv.id} className="banner banner-auth">
                <div className="banner-text">
                  <UserCheck size={18} color="#0B6B58" />
                  <div>
                    <strong>Lời mời tham gia kho Team:</strong> Chủ kho{' '}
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
              <button
                type="button"
                className="btn-icon"
                onClick={() => setNotice(null)}
                aria-label="Đóng thông báo"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {/* Direct 1-click Sync Banner for the user's real Google Sheet "Hàng Đài 26/12" */}
          {user && !metrics.batches.includes('Hàng Đài 26/12') && (
            <div className="banner banner-auth">
              <div className="banner-text">
                <FileSpreadsheet size={19} color="#0B6B58" />
                <div>
                  <strong>Đồng bộ ngay bảng tính "Hàng Đài 26/12" của bạn:</strong> Hệ thống đã đọc sẵn
                  toàn bộ <strong>55 mặt hàng thực tế</strong> từ Google Sheet của bạn (Quất mứt, Chiate
                  dứa, Trà 913 Tenren, Mochi PX Mart, Lạp xưởng Cầu Đen... kèm Giá lẻ - Giá giao sỉ, Địa
                  chỉ mua, Link FB & Link Shopee TW).
                </div>
              </div>
              <div className="header-inline-actions">
                <button
                  id="btn-open-hang-dai-import"
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => setSheetImportOpen(true)}
                >
                  <Sparkles size={14} /> Xem & Nhập 55 mặt hàng Hàng Đài 26/12
                </button>
                {products.length === 0 && (
                  <button
                    id="btn-seed-demo"
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={seeding}
                    onClick={() => void handleSeedDemoData()}
                  >
                    {seeding ? 'Đang nạp...' : 'Nạp thêm mẫu Hàn & Thái có ảnh'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ==================== TAB 1: MODERNIZED INVENTORY & BATCH SHEET ==================== */}
          {activeTab === 'inventory' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    Bảng Quản Lý Kho Hàng, Thêm Ảnh Nhanh & Tìm Link Mua (Shopee • Coupang)
                  </h2>
                  <p className="panel-subtitle">
                    Bấm ô <strong>+ Thêm ảnh</strong> để tải ảnh lên ngay, bấm trạng thái gom để đánh dấu{' '}
                    <strong>Đã đủ 👌</strong>, hoặc bấm <strong>Tìm link mua</strong> để lấy link Shopee TW / Coupang / Shopee TH
                  </p>
                </div>
                <div className="header-inline-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => setSheetImportOpen(true)}
                  >
                    <FileSpreadsheet size={14} /> Nhập từ Google Sheet
                  </button>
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
                    <Printer size={14} /> In Bảng Báo Giá
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => exportProductsInventoryCsv(filteredProducts)}
                    disabled={filteredProducts.length === 0}
                  >
                    <Download size={14} /> Xuất Excel Tồn Kho
                  </button>
                </div>
              </div>

              {/* Market & Batch Filter Strip */}
              <div className="toolbar">
                <div className="toolbar-group">
                  <div className="search-box">
                    <Search size={15} />
                    <input
                      id="search-inventory"
                      className="input-sm"
                      placeholder="Tìm tên SP, mã, vị/phân loại, Costco, PX Mart, từ khóa Trung/Hàn..."
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                    />
                  </div>

                  <div className="status-chip-group">
                    {(
                      [
                        { code: 'ALL', label: `Tất cả (${products.length})` },
                        { code: 'TW', label: '🇹🇼 Đài Loan' },
                        { code: 'KR', label: '🇰🇷 Hàn Quốc' },
                        { code: 'TH', label: '🇹🇭 Thái Lan' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.code}
                        type="button"
                        className={`choice-chip tone-info ${
                          invCountryFilter === m.code ? 'is-selected' : ''
                        }`}
                        onClick={() => setInvCountryFilter(m.code)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="header-inline-actions">
                  <select
                    aria-label="Lọc theo đợt gom hàng"
                    className="input-sm"
                    style={{ width: 'auto' }}
                    value={invBatchFilter}
                    onChange={(e) => setInvBatchFilter(e.target.value)}
                  >
                    <option value="ALL">Mọi đợt hàng / Chuyến bay</option>
                    {metrics.batches.map((b) => (
                      <option key={b} value={b}>
                        Đợt: {b}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className={`btn-secondary btn-sm ${invViewMode === 'table' ? 'text-success' : ''}`}
                    onClick={() => setInvViewMode('table')}
                  >
                    <List size={14} /> Bảng kho
                  </button>
                  <button
                    type="button"
                    className={`btn-secondary btn-sm ${invViewMode === 'catalog' ? 'text-success' : ''}`}
                    onClick={() => setInvViewMode('catalog')}
                  >
                    <LayoutGrid size={14} /> Thẻ ảnh
                  </button>
                </div>
              </div>

              {/* Actionable Completeness Sub-Filter (Missing Image / Missing Buy Link / Pending Pickup) */}
              <div className="toolbar-sub">
                <div className="status-chip-group">
                  <button
                    type="button"
                    className={`choice-chip tone-neutral ${invQuickFilter === 'ALL' ? 'is-selected' : ''}`}
                    onClick={() => setInvQuickFilter('ALL')}
                  >
                    Tất cả dòng ({filteredProducts.length})
                  </button>
                  <button
                    type="button"
                    className={`choice-chip tone-warning ${
                      invQuickFilter === 'NO_IMAGE' ? 'is-selected' : ''
                    }`}
                    onClick={() => setInvQuickFilter('NO_IMAGE')}
                  >
                    <Camera size={13} /> Chưa có ảnh ({metrics.missingImageCount})
                  </button>
                  <button
                    type="button"
                    className={`choice-chip tone-warning ${
                      invQuickFilter === 'NO_LINK' ? 'is-selected' : ''
                    }`}
                    onClick={() => setInvQuickFilter('NO_LINK')}
                  >
                    <ShoppingBag size={13} /> Chưa có link Shopee/Coupang ({metrics.missingLinkCount})
                  </button>
                  <button
                    type="button"
                    className={`choice-chip tone-info ${
                      invQuickFilter === 'NEED_BUY' ? 'is-selected' : ''
                    }`}
                    onClick={() => setInvQuickFilter('NEED_BUY')}
                  >
                    Chờ nhặt mua ({metrics.needBuyCount})
                  </button>
                  <button
                    type="button"
                    className={`choice-chip tone-danger ${
                      invQuickFilter === 'LOW_STOCK' ? 'is-selected' : ''
                    }`}
                    onClick={() => setInvQuickFilter('LOW_STOCK')}
                  >
                    Sắp hết tồn ({metrics.lowStockItems.length})
                  </button>
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="empty-state">
                  <Boxes size={30} />
                  <h3>Chưa có mặt hàng nào khớp bộ lọc</h3>
                  <p>
                    Bấm <strong>"Nhập Sheet Hàng Đài 26/12"</strong> để đưa ngay 55 mặt hàng từ Google
                    Trang tính của bạn vào kho, hoặc thêm mặt hàng Đài / Hàn / Thái mới.
                  </p>
                  <div className="header-inline-actions">
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={() => setSheetImportOpen(true)}
                    >
                      <FileSpreadsheet size={15} /> Nhập 55 mã Hàng Đài 26/12
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => setProductModalState({ open: true, editing: null })}
                    >
                      <Plus size={15} /> Thêm mặt hàng mới
                    </button>
                  </div>
                </div>
              ) : invViewMode === 'table' ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Ảnh & Tên sản phẩm</th>
                        <th>Số lượng & Phân loại vị/hộp</th>
                        <th className="num">Giá Bán Lẻ</th>
                        <th className="num">Giá Giao (Sỉ)</th>
                        <th>Địa chỉ mua & Link Shopee / Coupang / FB</th>
                        <th className="num">Thao tác nhanh</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.map((p) => {
                        const incoming = metrics.incomingByProd.get(p.id) || 0;
                        const pStatus: PickupStatus = p.pickupStatus || 'in_vn_stock';
                        const pMeta = PICKUP_STATUS_META[pStatus];
                        const mapUrl = p.supplierName
                          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              `${p.supplierName} ${p.originCountry === 'TW' ? 'Taiwan' : p.originCountry === 'KR' ? 'Korea' : ''}`
                            )}`
                          : '';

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
                                  <button
                                    type="button"
                                    className="row-thumb-empty"
                                    title="Bấm để chọn ảnh tải lên ngay (hoặc mở Tìm link để Ctrl+V dán ảnh)"
                                    onClick={() => {
                                      setQuickPhotoTargetId(p.id);
                                      quickPhotoInputRef.current?.click();
                                    }}
                                  >
                                    <ImagePlus size={16} />
                                    <span>+ Ảnh</span>
                                  </button>
                                )}
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: '#0B6B58' }}>
                                      {p.sku}
                                    </span>
                                    <span className="badge badge-neutral" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                                      {COUNTRY_SHORT_LABELS[p.originCountry]}
                                    </span>
                                    {p.batchName && (
                                      <span className="cell-sub" style={{ margin: 0 }}>
                                        • {p.batchName}
                                      </span>
                                    )}
                                  </div>
                                  <div className="cell-title">{p.name}</div>
                                  {p.nativeKeyword && p.nativeKeyword !== p.name && (
                                    <div className="cell-sub">{p.nativeKeyword}</div>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                                <strong className="mono" style={{ fontSize: 14 }}>
                                  {p.stockQty} {p.unit}
                                </strong>
                                <button
                                  type="button"
                                  className={`badge badge-btn badge-${pMeta.tone}`}
                                  title="Bấm để đổi trạng thái: Chờ mua → Gom 1 phần → Đã đủ 👌 → Sẵn kho VN"
                                  onClick={() => void handleCyclePickupStatus(p)}
                                >
                                  {pMeta.shortLabel}
                                </button>
                              </div>
                              {p.variantBreakdown && (
                                <div className="cell-sub" style={{ color: '#11191F', fontWeight: 500 }}>
                                  {p.variantBreakdown}
                                </div>
                              )}
                              {incoming > 0 && (
                                <div className="cell-sub text-success">+{incoming} đang bay về</div>
                              )}
                            </td>

                            <td className="num mono">
                              <div style={{ fontWeight: 700 }}>
                                {p.retailPrice > 0 ? formatVnd(p.retailPrice) : 'Chưa rõ'}
                              </div>
                              {p.priceNote && <div className="cell-sub">{p.priceNote}</div>}
                            </td>

                            <td className="num mono">
                              <div style={{ fontWeight: 700, color: '#0B6B58' }}>
                                {p.wholesalePrice > 0 ? formatVnd(p.wholesalePrice) : '—'}
                              </div>
                              <div className="cell-sub">Sỉ ≥ {p.minWholesaleQty}</div>
                            </td>

                            <td>
                              {p.supplierName ? (
                                <div className="cell-title" style={{ maxWidth: 260, fontSize: 12.5 }}>
                                  <a
                                    href={mapUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ color: 'inherit', textDecoration: 'none' }}
                                    title="Mở địa chỉ trên Google Maps"
                                  >
                                    <MapPin size={12} style={{ verticalAlign: 'middle', marginRight: 3, color: '#0B6B58' }} />
                                    {p.supplierName}
                                  </a>
                                </div>
                              ) : (
                                <div className="cell-sub">Chưa ghi điểm mua</div>
                              )}

                              <div className="link-pill-row">
                                {p.sourceLink ? (
                                  <a
                                    href={p.sourceLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="link-pill is-buy"
                                  >
                                    <ShoppingBag size={11} />
                                    {/coupang/i.test(p.sourceLink)
                                      ? 'Link Coupang'
                                      : /oliveyoung/i.test(p.sourceLink)
                                      ? 'Link OliveYoung'
                                      : 'Link Shopee'}
                                    <ExternalLink size={10} />
                                  </a>
                                ) : null}

                                <button
                                  type="button"
                                  className={`link-pill ${p.sourceLink ? '' : 'is-find'}`}
                                  onClick={() => setLinkFinderState({ open: true, product: p })}
                                >
                                  <Search size={11} />
                                  {p.sourceLink ? 'Đổi link / Ảnh' : 'Tìm link & Ảnh'}
                                </button>

                                {p.fbLink && (
                                  <a
                                    href={p.fbLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="link-pill is-fb"
                                    title="Mở bài đăng Facebook gom hàng của bạn"
                                  >
                                    Bài FB <ExternalLink size={10} />
                                  </a>
                                )}
                              </div>
                            </td>

                            <td className="num">
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn-secondary btn-sm"
                                  title="Xuất giá giao sỉ"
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
                                  title="Sửa chi tiết"
                                  onClick={() => setProductModalState({ open: true, editing: p })}
                                >
                                  <Edit3 size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon text-danger"
                                  title="Xóa"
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
                  {filteredProducts.map((p) => {
                    const pStatus: PickupStatus = p.pickupStatus || 'in_vn_stock';
                    return (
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
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => setLinkFinderState({ open: true, product: p })}
                            >
                              <ImagePlus size={15} /> Thêm ảnh & Tìm link mua
                            </button>
                          )}
                        </div>
                        <div className="catalog-card-body">
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                            <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: '#0B6B58' }}>
                              {COUNTRY_SHORT_LABELS[p.originCountry]} • {p.sku}
                            </span>
                            <button
                              type="button"
                              className={`badge badge-btn badge-${PICKUP_STATUS_META[pStatus].tone}`}
                              onClick={() => void handleCyclePickupStatus(p)}
                            >
                              {p.stockQty} • {PICKUP_STATUS_META[pStatus].shortLabel}
                            </button>
                          </div>
                          <div className="cell-title">{p.name}</div>
                          {p.variantBreakdown && (
                            <div className="cell-sub" style={{ color: '#11191F' }}>
                              {p.variantBreakdown}
                            </div>
                          )}
                          {p.supplierName && (
                            <div className="cell-sub">📍 {p.supplierName}</div>
                          )}
                          <div className="price-tiers-box">
                            <div>
                              <div className="cell-sub">Giá Giao (Sỉ)</div>
                              <strong className="mono text-success">
                                {p.wholesalePrice > 0 ? formatVnd(p.wholesalePrice) : '—'}
                              </strong>
                            </div>
                            <div>
                              <div className="cell-sub">Giá Bán Lẻ</div>
                              <strong className="mono">
                                {p.retailPrice > 0 ? formatVnd(p.retailPrice) : 'Chưa rõ'}
                              </strong>
                            </div>
                          </div>
                          <div className="link-pill-row">
                            {p.sourceLink && (
                              <a
                                href={p.sourceLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="link-pill is-buy"
                              >
                                Mở link mua <ExternalLink size={10} />
                              </a>
                            )}
                            {p.fbLink && (
                              <a
                                href={p.fbLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="link-pill is-fb"
                              >
                                Bài FB <ExternalLink size={10} />
                              </a>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 4 }}>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              style={{ flex: 1 }}
                              onClick={() => setLinkFinderState({ open: true, product: p })}
                            >
                              <Search size={13} /> Link & Ảnh
                            </button>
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
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 2: FOREIGN ORDERS ==================== */}
          {activeTab === 'orders' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Danh Sách Đơn Nhận Order Khách Sỉ / Lẻ (Đài • Hàn • Thái)</h2>
                  <p className="panel-subtitle">
                    Quản lý tiến độ mua hàng, chuyến bay về VN, tiền cọc, đối chiếu ảnh và nhập thẳng vào tồn kho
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
                      placeholder="Tìm mã đơn, tên khách, SĐT, mặt hàng, chuyến bay..."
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
                    <option value="ALL">Mọi loại đơn (Giá giao sỉ / Lẻ / Ôm kho)</option>
                    <option value="wholesale">Đơn Giá Giao / Bán Sỉ</option>
                    <option value="retail">Đơn Bán Lẻ</option>
                    <option value="stock_import">Kho Nhập Ôm Lô</option>
                  </select>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="empty-state">
                  <Globe2 size={30} />
                  <h3>Chưa có đơn order nào khớp bộ lọc</h3>
                  <p>
                    Bấm "Nhận đơn order mới" để ghi nhận đơn khách đặt từ Đài Loan, Hàn Quốc, Thái Lan.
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
                        <th>Thị trường & Điểm mua</th>
                        <th className="num">SL đặt / Về</th>
                        <th className="num">Thành tiền & Công nợ</th>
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
                                  ? 'Giá Giao / Sỉ'
                                  : o.saleTier === 'retail'
                                  ? 'Giá Bán Lẻ'
                                  : 'Nhập Ôm Kho'}
                              </span>
                            </td>

                            <td>
                              <div className="cell-title">{COUNTRY_SHORT_LABELS[o.sourceCountry]}</div>
                              <div className="cell-sub">
                                {o.sourcePlatform || 'Trực tiếp'} •{' '}
                                <span className="mono">
                                  {o.foreignUnitPrice} {o.foreignCurrency}
                                </span>
                              </div>
                              <div className="cell-sub mono">
                                Chuyến/Mã: {o.trackingCode || 'Chờ mã'}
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
                                  onClick={() => setCompareOrder(o)}
                                >
                                  <ScanEye size={14} /> Đối chiếu ảnh
                                </button>
                                {!o.importedToStock &&
                                  (o.status === 'vn_warehouse' || o.receivedQty > 0) && (
                                    <button
                                      type="button"
                                      className="btn-primary btn-sm"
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
                                  onClick={() => setOrderModalState({ open: true, editing: o })}
                                >
                                  <Edit3 size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon text-danger"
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

          {/* ==================== TAB 3: IMAGE RECONCILIATION ==================== */}
          {activeTab === 'reconcile' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    Trung Tâm Đối Chiếu Hình Ảnh Mẫu Đặt Hàng & Ảnh Thùng Hàng Về Kho
                  </h2>
                  <p className="panel-subtitle">
                    So sánh trực quan ảnh khách đặt với ảnh khui kiện thực tế để kiểm tra mẫu mã, vị bánh/trà & số lượng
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
                  <p>Khi thùng bay từ Đài Loan / Hàn Quốc / Thái Lan về tới kho, bấm mở bàn đối chiếu để chụp/dán ảnh kiểm hàng.</p>
                </div>
              ) : (
                <div className="reconcile-cards-grid">
                  {filteredReconcileOrders.map((o) => (
                    <article key={o.id} className="reconcile-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                        <div>
                          <div className="mono" style={{ fontSize: 12, fontWeight: 700, color: '#0B6B58' }}>
                            {o.orderCode} • {COUNTRY_SHORT_LABELS[o.sourceCountry]} • {o.trackingCode || 'Chưa có mã'}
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

          {/* ==================== TAB 4: STOCK EXPORT / IMPORT MOVEMENTS ==================== */}
          {activeTab === 'movements' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Xuất Tồn Kho (Giá Giao Sỉ / Giá Lẻ), Nhập Kho & Thẻ Kho</h2>
                  <p className="panel-subtitle">
                    Xuất giá giao sỉ, xuất bán lẻ, kiểm kê chốt tồn, in phiếu giao hàng và xuất báo cáo Excel
                  </p>
                </div>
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
                    className="btn-secondary btn-sm"
                    onClick={() => exportMovementsCsv(filteredMovements)}
                    disabled={filteredMovements.length === 0}
                  >
                    <Download size={14} /> Xuất Sổ Xuất-Nhập-Tồn
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => setMovementModalState({ open: true, defaultType: 'import' })}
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
                  <p>Bấm "Lập Phiếu Xuất Kho" hoặc "Lập Phiếu Nhập Kho" để tự động trừ/cộng tồn và in phiếu giao nhận.</p>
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

          {/* ==================== TAB 5: OVERVIEW & CALCULATOR ==================== */}
          {activeTab === 'overview' && (
            <>
              <section className="kpi-grid" aria-label="Chỉ số vận hành kho">
                <div className="kpi-card">
                  <div className="kpi-top">
                    <span>Tổng vốn kho & đợt gom</span>
                    <Boxes size={16} />
                  </div>
                  <div className="kpi-value mono">{formatVnd(metrics.totalStockCost)}</div>
                  <div className="kpi-foot">
                    {metrics.totalSkus} mặt hàng • {formatNumber(metrics.totalUnits)} đơn vị
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span>Tổng theo Giá Giao (Sỉ)</span>
                    <ArrowUpFromLine size={16} />
                  </div>
                  <div className="kpi-value mono text-success">
                    {formatVnd(metrics.totalStockWholesale)}
                  </div>
                  <div className="kpi-foot">
                    Đã xuất kho: {formatVnd(metrics.totalExportRevenue)}
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span>Mặt hàng thiếu ảnh / thiếu link</span>
                    <Search size={16} />
                  </div>
                  <div className="kpi-value mono text-warning">
                    {metrics.missingImageCount} ảnh / {metrics.missingLinkCount} link
                  </div>
                  <div className="kpi-foot">
                    Bấm sang Kho & Bảng Hàng để dán ảnh & tìm link Shopee/Coupang
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span>Đơn order & Công nợ phải thu</span>
                    <Globe2 size={16} />
                  </div>
                  <div className="kpi-value mono">{formatVnd(metrics.totalOrderReceivable)}</div>
                  <div className="kpi-foot">
                    {metrics.activeOrders.length} đơn đang xử lý
                  </div>
                </div>
              </section>

              <div className="two-col-grid">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">
                        Công Cụ Tính Nhanh Giá Vốn Hàng Đài (TWD) • Hàn (KRW) • Thái (THB)
                      </h2>
                      <p className="panel-subtitle">
                        {autoSyncRates
                          ? `Tỷ giá tự động cập nhật theo Google 10 phút/lần${
                              liveRateSnap ? ` (vừa đồng bộ lúc ${formatTimeOnly(liveRateSnap.fetchedAt)})` : ''
                            }`
                          : 'Đang dùng bảng tỷ giá khóa thủ công trong Cài đặt kho'}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={refreshingRates}
                        onClick={() => void refreshRatesNow(true, true)}
                      >
                        <RefreshCw size={13} className={refreshingRates ? 'spin-anim' : ''} /> Làm mới tỷ giá
                      </button>
                      {calcCurr !== 'VND' && (
                        <a
                          href={`https://www.google.com/search?q=1+${calcCurr}+to+VND`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary btn-sm"
                        >
                          <ExternalLink size={13} /> Google 1 {calcCurr}
                        </a>
                      )}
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
                          Giá mua kệ / web (1 SP)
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
                          Số lượng gom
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
                          Tổng cân nặng lô (kg) × {formatVnd(activeSetting.defaultShippingPerKg)}/kg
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
                          Phụ phí ship nội địa Đài/Hàn/Thái (VNĐ)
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
                        <div className="field-label">Giá vốn về VN / 1 SP</div>
                        <div className="mono" style={{ fontSize: 17, fontWeight: 700 }}>
                          {formatVnd(quickCalcUnitCost)}
                        </div>
                      </div>
                      <div>
                        <div className="field-label">Gợi ý Giá Giao Sỉ (+18%)</div>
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
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Lối Tắt Nghiệp Vụ Nhanh</h2>
                      <p className="panel-subtitle">
                        Các công cụ dành riêng cho quy trình gom hàng Đài Loan, Hàn Quốc, Thái Lan
                      </p>
                    </div>
                  </div>
                  <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ justifyContent: 'space-between' }}
                      onClick={() => setSheetImportOpen(true)}
                    >
                      <span>📋 Nhập 55 mặt hàng từ Sheet "Hàng Đài 26/12" (hoặc dán Sheet mới)</span>
                      <ArrowRight size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ justifyContent: 'space-between' }}
                      onClick={() => setLinkFinderState({ open: true, product: null })}
                    >
                      <span>🔍 Mở Trợ Lý Tìm Link Mua Shopee Đài • Coupang Hàn • Shopee Thái</span>
                      <ArrowRight size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ justifyContent: 'space-between' }}
                      onClick={() => {
                        setInvQuickFilter('NO_IMAGE');
                        setActiveTab('inventory');
                      }}
                    >
                      <span>📷 Lọc các mặt hàng chưa có ảnh ({metrics.missingImageCount} mã) để bổ sung</span>
                      <ArrowRight size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ justifyContent: 'space-between' }}
                      onClick={() => exportProductsInventoryCsv(products)}
                      disabled={products.length === 0}
                    >
                      <span>📊 Xuất file Excel CSV Tồn Kho & Giá Lẻ / Giá Giao Sỉ</span>
                      <Download size={16} />
                    </button>
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ==================== TAB 6: CUSTOMERS, RATES & TEAM ==================== */}
          {activeTab === 'partners' && (
            <div className="two-col-grid">
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">Danh Sách Khách Sỉ (Giá Giao), Khách Lẻ & Điểm Mua</h2>
                    <p className="panel-subtitle">
                      Lưu thông tin khách sỉ quen, tuyến gửi hàng và theo dõi công nợ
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
                    <h3>Chưa có hồ sơ khách sỉ / điểm mua</h3>
                    <p>Lưu danh bạ khách sỉ để chọn nhanh khi tạo đơn order và phiếu xuất kho.</p>
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Khách hàng / Đối tác</th>
                          <th>Phân nhóm</th>
                          <th>Tuyến giao hàng</th>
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
                                  onClick={() => setCustomerModalState({ open: true, editing: c })}
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon text-danger"
                                  onClick={() => void handleDeleteDoc('customers', c.id, c.name)}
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

              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">Cấu Hình Kho, Tỷ Giá Đài • Hàn • Thái & Team</h2>
                    <p className="panel-subtitle">
                      {isViewingOwnWarehouse
                        ? 'Chỉnh tỷ giá TWD / KRW / THB mặc định và mời Gmail nhân sự trong team cùng quản lý kho'
                        : `Đang làm việc trong kho team "${activeSetting.warehouseName}" (${activeSetting.ownerEmail})`}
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

                  <div className="form-section-title">
                    Bảng tỷ giá ngoại tệ (VNĐ) — Cập nhật liên tục 10 phút/lần
                  </div>

                  <div className={`live-rate-card ${autoSyncRates ? '' : 'is-manual'}`}>
                    <div className="live-rate-header">
                      <div className="rate-live-badge">
                        <span className={`rate-live-dot ${autoSyncRates ? '' : 'is-manual'}`} />
                        <span>
                          {autoSyncRates
                            ? 'Đang tự động cập nhật theo tỷ giá Google (10 phút/lần, liên tục)'
                            : 'Đang khóa tỷ giá thủ công (tạm dừng tự động đồng bộ)'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          disabled={refreshingRates}
                          onClick={() => {
                            if (!autoSyncRates) toggleAutoSyncRates(true);
                            void refreshRatesNow(true, true);
                          }}
                        >
                          <RefreshCw size={13} className={refreshingRates ? 'spin-anim' : ''} />{' '}
                          {refreshingRates ? 'Đang cập nhật...' : 'Cập nhật ngay'}
                        </button>
                        {isViewingOwnWarehouse && (
                          <button
                            type="button"
                            className={autoSyncRates ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                            onClick={() => {
                              const next = !autoSyncRates;
                              toggleAutoSyncRates(next);
                              if (next) {
                                void refreshRatesNow(false, true);
                              }
                            }}
                          >
                            {autoSyncRates
                              ? 'Khóa tỷ giá thủ công'
                              : 'Bật tự động 10 phút/lần'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="cell-sub">
                      {liveRateSnap
                        ? `Lần cập nhật gần nhất: ${formatTimeOnly(liveRateSnap.fetchedAt)} • Lần tự động tiếp theo: ${formatTimeOnly(liveRateSnap.nextUpdateAt)}`
                        : 'Đang tải tỷ giá trực tuyến mới nhất...'}
                    </div>

                    <div className="google-rate-links">
                      {(['TWD', 'KRW', 'THB', 'CNY', 'JPY', 'USD', 'EUR'] as const).map((code) => (
                        <a
                          key={code}
                          href={`https://www.google.com/search?q=1+${code}+to+VND`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="badge badge-neutral"
                          style={{ textDecoration: 'none' }}
                          title={`Đối chiếu tỷ giá 1 ${code} sang VND trực tiếp trên Google`}
                        >
                          Google 1 {code} ↗
                        </a>
                      ))}
                    </div>
                  </div>

                  <div className="form-grid-4">
                    <div>
                      <label htmlFor="rate-twd" className="field-label">
                        🇹🇼 Đài tệ (1 TWD)
                      </label>
                      <input
                        id="rate-twd"
                        type="number"
                        step="0.01"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateTWD || DEFAULT_WAREHOUSE_SETTING.rateTWD}
                        onChange={(e) => {
                          if (autoSyncRates) toggleAutoSyncRates(false);
                          setSettingDraft({ ...settingDraft, rateTWD: Number(e.target.value) || 0 });
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-krw" className="field-label">
                        🇰🇷 Won Hàn (1 KRW)
                      </label>
                      <input
                        id="rate-krw"
                        type="number"
                        step="0.01"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateKRW}
                        onChange={(e) => {
                          if (autoSyncRates) toggleAutoSyncRates(false);
                          setSettingDraft({ ...settingDraft, rateKRW: Number(e.target.value) || 0 });
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-thb" className="field-label">
                        🇹🇭 Baht Thái (1 THB)
                      </label>
                      <input
                        id="rate-thb"
                        type="number"
                        step="0.01"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateTHB}
                        onChange={(e) => {
                          if (autoSyncRates) toggleAutoSyncRates(false);
                          setSettingDraft({ ...settingDraft, rateTHB: Number(e.target.value) || 0 });
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-cny" className="field-label">
                        🇨🇳 Tệ Trung (1 CNY)
                      </label>
                      <input
                        id="rate-cny"
                        type="number"
                        step="0.01"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateCNY}
                        onChange={(e) => {
                          if (autoSyncRates) toggleAutoSyncRates(false);
                          setSettingDraft({ ...settingDraft, rateCNY: Number(e.target.value) || 0 });
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-jpy" className="field-label">
                        🇯🇵 Yên Nhật (1 JPY)
                      </label>
                      <input
                        id="rate-jpy"
                        type="number"
                        step="0.01"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateJPY}
                        onChange={(e) => {
                          if (autoSyncRates) toggleAutoSyncRates(false);
                          setSettingDraft({ ...settingDraft, rateJPY: Number(e.target.value) || 0 });
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-usd" className="field-label">
                        🇺🇸 Đô Mỹ (1 USD)
                      </label>
                      <input
                        id="rate-usd"
                        type="number"
                        step="0.1"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateUSD}
                        onChange={(e) => {
                          if (autoSyncRates) toggleAutoSyncRates(false);
                          setSettingDraft({ ...settingDraft, rateUSD: Number(e.target.value) || 0 });
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-eur" className="field-label">
                        🇪🇺 Euro (1 EUR)
                      </label>
                      <input
                        id="rate-eur"
                        type="number"
                        step="0.1"
                        disabled={!isViewingOwnWarehouse}
                        className="input mono"
                        value={settingDraft.rateEUR}
                        onChange={(e) => {
                          if (autoSyncRates) toggleAutoSyncRates(false);
                          setSettingDraft({ ...settingDraft, rateEUR: Number(e.target.value) || 0 });
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="rate-ship" className="field-label">
                        Cước bay mặc định / kg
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
                            placeholder="Nhập Gmail của nhân viên kho / người đi nhặt hàng..."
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
                          Người đi gom hàng tại Đài/Hàn/Thái hoặc nhân viên kho tại VN đăng nhập bằng Gmail được mời và bấm <strong>Chấp nhận tham gia</strong> là cả team cập nhật chung trực tiếp!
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
                              Thành viên đã tham gia ({memberIdsDraft.length - 1} người):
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
          prefill={productModalState.prefill}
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

      {linkFinderState.open && (
        <LinkFinderModal
          product={linkFinderState.product}
          onClose={() => setLinkFinderState({ open: false })}
          onSaveToProduct={handleSaveFoundLinkToProduct}
          onCreateNewWithFoundInfo={(prefill) =>
            setProductModalState({
              open: true,
              editing: null,
              prefill,
            })
          }
        />
      )}

      {sheetImportOpen && (
        <SheetImportModal
          onClose={() => setSheetImportOpen(false)}
          onImportRows={handleImportSheetRows}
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
