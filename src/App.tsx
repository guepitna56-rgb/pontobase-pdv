import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calculator,
  Download,
  History,
  KeyRound,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  ShoppingCart,
  Tags,
  TicketPercent,
  Users,
  WifiOff,
} from 'lucide-react';
import { LoginView } from './components/LoginView';
import { PosTerminal } from './components/PosTerminal';
import { ReceiptModal } from './components/ReceiptModal';

const CashRegisterView = lazy(() =>
  import('./components/CashRegisterView').then((m) => ({ default: m.CashRegisterView }))
);
const CouponsView = lazy(() =>
  import('./components/CouponsView').then((m) => ({ default: m.CouponsView }))
);
const CustomersView = lazy(() =>
  import('./components/CustomersView').then((m) => ({ default: m.CustomersView }))
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const LabelsView = lazy(() =>
  import('./components/LabelsView').then((m) => ({ default: m.LabelsView }))
);
const ProductsView = lazy(() =>
  import('./components/ProductsView').then((m) => ({ default: m.ProductsView }))
);
const SalesHistoryView = lazy(() =>
  import('./components/SalesHistoryView').then((m) => ({ default: m.SalesHistoryView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
import { DEFAULT_SETTINGS } from './data/presets';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  authenticateUser,
  buildBackupPayload,
  clearCurrentSession,
  getCurrentSession,
  getUserById,
  getUsers,
  hasDefaultAdminPending,
  loadPosState,
  restoreBackupPayload,
  saveCoupons,
  saveCustomers,
  saveCustomerTransactions,
  saveProducts,
  saveReturns,
  saveSales,
  saveSettings,
  saveShifts,
  updateUserCredentials,
} from './lib/db';
import { generateValidEan13 } from './lib/barcode';
import { cancelNfseForSale, emitNfseForSale } from './lib/nfse';
import { createId, formatReceiptNumber, PAYMENT_METHOD_LABELS } from './lib/format';
import {
  ActiveTab,
  AuthSession,
  BackupPayload,
  CartItem,
  CashMovementType,
  CashShift,
  CustomerAccount,
  CustomerTransaction,
  DiscountCoupon,
  DiscountType,
  LabelQueueItem,
  PaymentEntry,
  PaymentMethod,
  Product,
  ReturnItemEntry,
  ReturnRefundMethod,
  Sale,
  SaleReturn,
  StorePreset,
  StoreSettings,
  UserAccount,
} from './types/pos';
import type { UpdateStatusPayload } from './types/electron';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
  { id: 'pdv', label: 'Frente de Caixa', icon: <ShoppingCart className="h-4 w-4" /> },
  { id: 'dashboard', label: 'Dashboard', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'produtos', label: 'Produtos', icon: <Package className="h-4 w-4" /> },
  { id: 'etiquetas', label: 'Etiquetas', icon: <Tags className="h-4 w-4" /> },
  { id: 'clientes', label: 'Clientes', icon: <Users className="h-4 w-4" /> },
  { id: 'cupons', label: 'Cupons', icon: <TicketPercent className="h-4 w-4" /> },
  { id: 'caixa', label: 'Caixa', icon: <Calculator className="h-4 w-4" /> },
  { id: 'historico', label: 'Histórico', icon: <History className="h-4 w-4" /> },
  { id: 'configuracoes', label: 'Configurações', icon: <Settings className="h-4 w-4" /> },
];

export default function App() {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [showInitialHint, setShowInitialHint] = useState(false);
  const [appVersion, setAppVersion] = useState('1.0.0');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusPayload>({ status: 'idle' });
  const [activeTab, setActiveTab] = useState<ActiveTab>('pdv');
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [returns, setReturns] = useState<SaleReturn[]>([]);
  const [shifts, setShifts] = useState<CashShift[]>([]);
  const [customers, setCustomers] = useState<CustomerAccount[]>([]);
  const [customerTransactions, setCustomerTransactions] = useState<CustomerTransaction[]>([]);
  const [coupons, setCoupons] = useState<DiscountCoupon[]>([]);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [labelQueue, setLabelQueue] = useState<LabelQueueItem[]>([]);
  const [labelNotice, setLabelNotice] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pontobase_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const isOnline = useOnlineStatus();

  useEffect(() => {
    try {
      localStorage.setItem('pontobase_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([loadPosState(), getCurrentSession(), hasDefaultAdminPending()]).then(
      async ([loaded, activeSession, pendingDefault]) => {
        if (!mounted) return;
        setSettings(loaded.settings);
        setProducts(loaded.products);
        setSales(loaded.sales);
        setReturns(loaded.returns);
        setShifts(loaded.shifts);
        setCustomers(loaded.customers);
        setCustomerTransactions(loaded.customerTransactions);
        setCoupons(loaded.coupons);
        setShowInitialHint(pendingDefault);

        if (activeSession) {
          const user = await getUserById(activeSession.userId);
          if (!mounted) return;
          setSession(activeSession);
          setCurrentUser(user);
        }
        setLoading(false);
      }
    );
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  useEffect(() => {
    const updater = window.electronUpdater;
    if (!updater) return;
    updater.getAppVersion().then(setAppVersion).catch(() => {});
    return updater.onStatus((payload) => {
      setUpdateStatus(payload);
    });
  }, []);

  const activeOperatorName = useMemo(
    () => currentUser?.name?.trim() || settings.operatorName,
    [currentUser?.name, settings.operatorName]
  );

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'aberto') ?? null,
    [shifts]
  );

  const lowStockAlertCount = useMemo(
    () =>
      products.filter(
        (p) => p.active && (p.stock <= 0 || (p.minStock > 0 && p.stock <= p.minStock))
      ).length,
    [products]
  );

  const handleUpdateSettings = (next: StoreSettings) => {
    setSettings(next);
    void saveSettings(next);
  };

  const handleSaveProduct = (product: Product) => {
    setProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      const next = exists
        ? prev.map((p) => (p.id === product.id ? product : p))
        : [product, ...prev];
      void saveProducts(next);
      return next;
    });
  };

  const handlePrintLabelFromProduct = (product: Product) => {
    const effectiveSku = product.sku.trim() || generateValidEan13('789');
    if (!product.sku.trim()) {
      handleSaveProduct({
        ...product,
        sku: effectiveSku,
        updatedAt: new Date().toISOString(),
      });
    }

    setLabelQueue((prev) => {
      const existing = prev.find(
        (item) =>
          item.productId === product.id ||
          item.sku.toLowerCase() === effectiveSku.toLowerCase()
      );
      if (existing) {
        const updated: LabelQueueItem = {
          ...existing,
          sku: effectiveSku,
          name: product.name,
          variant: product.variant,
          price: product.price,
          quantity: Math.max(1, existing.quantity),
        };
        return [updated, ...prev.filter((item) => item.id !== existing.id)];
      }
      return [
        {
          id: createId('lbl'),
          productId: product.id,
          sku: effectiveSku,
          name: product.name,
          variant: product.variant,
          price: product.price,
          quantity: 1,
        },
        ...prev,
      ];
    });

    setLabelNotice(`"${product.name}" selecionado na fila para impressão.`);
    setActiveTab('etiquetas');
  };

  const handleDeleteProduct = (id: string) => {
    setProducts((prev) => {
      const next = prev.filter((p) => p.id !== id);
      void saveProducts(next);
      return next;
    });
  };

  const handleReplaceAllProducts = (nextProducts: Product[], preset: StorePreset) => {
    setProducts(nextProducts);
    void saveProducts(nextProducts);
    const nextSettings = { ...settings, presetApplied: preset };
    setSettings(nextSettings);
    void saveSettings(nextSettings);
  };

  const handleSaveCustomer = (customer: CustomerAccount) => {
    let isNew = false;
    setCustomers((prev) => {
      const exists = prev.some((c) => c.id === customer.id);
      isNew = !exists;
      const next = exists
        ? prev.map((c) => (c.id === customer.id ? customer : c))
        : [customer, ...prev];
      void saveCustomers(next);
      return next;
    });

    if (isNew && customer.balance > 0) {
      const initTx: CustomerTransaction = {
        id: createId('ctx'),
        customerId: customer.id,
        type: 'ajuste',
        amount: customer.balance,
        description: 'Saldo inicial cadastrado',
        createdAt: new Date().toISOString(),
        operatorName: activeOperatorName,
      };
      setCustomerTransactions((prev) => {
        const next = [initTx, ...prev];
        void saveCustomerTransactions(next);
        return next;
      });
    }
  };

  const handleDeleteCustomer = (id: string) => {
    setCustomers((prev) => {
      const next = prev.filter((c) => c.id !== id);
      void saveCustomers(next);
      return next;
    });
    setCustomerTransactions((prev) => {
      const next = prev.filter((t) => t.customerId !== id);
      void saveCustomerTransactions(next);
      return next;
    });
  };

  const handleQuickCreateCustomer = (name: string, phone: string): CustomerAccount => {
    const now = new Date().toISOString();
    const created: CustomerAccount = {
      id: createId('cli'),
      name,
      phone,
      documentId: '',
      creditLimit: 0,
      balance: 0,
      notes: '',
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    const next = [created, ...customers];
    setCustomers(next);
    void saveCustomers(next);
    return created;
  };

  const handleRegisterAccountPayment = ({
    customerId,
    amount,
    paymentMethod,
    description,
  }: {
    customerId: string;
    amount: number;
    paymentMethod: Exclude<PaymentMethod, 'conta'>;
    description: string;
  }) => {
    const now = new Date().toISOString();
    setCustomers((prev) => {
      const next = prev.map((c) =>
        c.id === customerId
          ? {
              ...c,
              balance: Number(Math.max(0, c.balance - amount).toFixed(2)),
              updatedAt: now,
            }
          : c
      );
      void saveCustomers(next);
      return next;
    });

    const tx: CustomerTransaction = {
      id: createId('ctx'),
      customerId,
      type: 'pagamento',
      amount,
      paymentMethod,
      description: description || `Pagamento (${PAYMENT_METHOD_LABELS[paymentMethod]})`,
      createdAt: now,
      operatorName: activeOperatorName,
    };
    setCustomerTransactions((prev) => {
      const next = [tx, ...prev];
      void saveCustomerTransactions(next);
      return next;
    });
  };

  const handleRegisterAccountAdjustment = ({
    customerId,
    amount,
    description,
  }: {
    customerId: string;
    amount: number;
    description: string;
  }) => {
    const now = new Date().toISOString();
    setCustomers((prev) => {
      const next = prev.map((c) =>
        c.id === customerId
          ? {
              ...c,
              balance: Number((c.balance + amount).toFixed(2)),
              updatedAt: now,
            }
          : c
      );
      void saveCustomers(next);
      return next;
    });

    const tx: CustomerTransaction = {
      id: createId('ctx'),
      customerId,
      type: 'ajuste',
      amount,
      description,
      createdAt: now,
      operatorName: activeOperatorName,
    };
    setCustomerTransactions((prev) => {
      const next = [tx, ...prev];
      void saveCustomerTransactions(next);
      return next;
    });
  };

  const handleOpenShift = (openingBalance: number) => {
    if (activeShift) return;
    const newShift: CashShift = {
      id: createId('shift'),
      openedAt: new Date().toISOString(),
      operatorName: activeOperatorName,
      openingBalance,
      movements: [],
      status: 'aberto',
    };
    setShifts((prev) => {
      const next = [newShift, ...prev];
      void saveShifts(next);
      return next;
    });
  };

  const handleAddCashMovement = (type: CashMovementType, amount: number, reason: string) => {
    if (!activeShift) return;
    setShifts((prev) => {
      const next = prev.map((s) =>
        s.id === activeShift.id
          ? {
              ...s,
              movements: [
                {
                  id: createId('mov'),
                  type,
                  amount,
                  reason,
                  createdAt: new Date().toISOString(),
                  operatorName: activeOperatorName,
                },
                ...s.movements,
              ],
            }
          : s
      );
      void saveShifts(next);
      return next;
    });
  };

  const handleCloseShift = (countedCash: number, notes: string) => {
    if (!activeShift) return;
    const shiftSales = sales.filter(
      (s) => s.shiftId === activeShift.id && s.status === 'concluida'
    );
    const cashSales = shiftSales.reduce(
      (sum, sale) =>
        sum +
        sale.payments
          .filter((p) => p.method === 'dinheiro')
          .reduce((pSum, p) => pSum + p.amount, 0),
      0
    );
    const suprimentos = activeShift.movements
      .filter((m) => m.type === 'suprimento')
      .reduce((acc, m) => acc + m.amount, 0);
    const sangrias = activeShift.movements
      .filter((m) => m.type === 'sangria')
      .reduce((acc, m) => acc + m.amount, 0);
    const expectedCash = Number(
      (activeShift.openingBalance + cashSales + suprimentos - sangrias).toFixed(2)
    );
    const difference = Number((countedCash - expectedCash).toFixed(2));

    setShifts((prev) => {
      const next = prev.map((s) =>
        s.id === activeShift.id
          ? {
              ...s,
              closedAt: new Date().toISOString(),
              expectedCash,
              countedCash,
              difference,
              notes,
              status: 'fechado' as const,
            }
          : s
      );
      void saveShifts(next);
      return next;
    });
  };

  const handleSaveCoupon = (coupon: DiscountCoupon) => {
    setCoupons((prev) => {
      const exists = prev.some((c) => c.id === coupon.id);
      const next = exists
        ? prev.map((c) => (c.id === coupon.id ? coupon : c))
        : [coupon, ...prev];
      void saveCoupons(next);
      return next;
    });
  };

  const handleDeleteCoupon = (id: string) => {
    setCoupons((prev) => {
      const next = prev.filter((c) => c.id !== id);
      void saveCoupons(next);
      return next;
    });
  };

  const handleCompleteSale = (saleData: {
    items: CartItem[];
    subtotal: number;
    discountType: DiscountType;
    discountValue: number;
    discountTotal: number;
    couponCode?: string;
    total: number;
    payments: PaymentEntry[];
    amountTendered: number;
    changeGiven: number;
    customerId?: string;
    customerName: string;
    customerDoc: string;
    accountDueDate?: string;
    notes: string;
  }): Sale => {
    const now = new Date().toISOString();
    const newSale: Sale = {
      id: createId('sale'),
      receiptNumber: settings.nextReceiptNumber,
      createdAt: now,
      ...saleData,
      shiftId: activeShift?.id ?? null,
      operatorName: activeOperatorName,
      status: 'concluida',
    };

    const nextSales = [newSale, ...sales];
    setSales(nextSales);
    void saveSales(nextSales);

    // Deduct stock for catalog items
    const qtyByProductId = new Map<string, number>();
    saleData.items.forEach((item) => {
      qtyByProductId.set(
        item.productId,
        (qtyByProductId.get(item.productId) ?? 0) + item.quantity
      );
    });

    const nextProducts = products.map((p) => {
      if (p.itemType === 'servico') return p;
      const soldQty = qtyByProductId.get(p.id);
      if (!soldQty) return p;
      return {
        ...p,
        stock: Number((p.stock - soldQty).toFixed(3)),
        updatedAt: now,
      };
    });
    setProducts(nextProducts);
    void saveProducts(nextProducts);

    // Charge store account if paid via 'conta'
    const contaCharge = saleData.payments
      .filter((p) => p.method === 'conta')
      .reduce((sum, p) => sum + p.amount, 0);

    if (contaCharge > 0 && saleData.customerId) {
      const nextCustomers = customers.map((c) =>
        c.id === saleData.customerId
          ? {
              ...c,
              balance: Number((c.balance + contaCharge).toFixed(2)),
              updatedAt: now,
            }
          : c
      );
      setCustomers(nextCustomers);
      void saveCustomers(nextCustomers);

      const newTx: CustomerTransaction = {
        id: createId('ctx'),
        customerId: saleData.customerId,
        type: 'compra',
        amount: Number(contaCharge.toFixed(2)),
        description: `Compra no PDV (${saleData.items.reduce((s, i) => s + i.quantity, 0)} item(ns))`,
        saleId: newSale.id,
        receiptNumber: newSale.receiptNumber,
        dueDate: saleData.accountDueDate,
        createdAt: now,
        operatorName: activeOperatorName,
      };
      const nextTxs = [newTx, ...customerTransactions];
      setCustomerTransactions(nextTxs);
      void saveCustomerTransactions(nextTxs);
    }

    const nextSettings: StoreSettings = {
      ...settings,
      nextReceiptNumber: settings.nextReceiptNumber + 1,
    };
    setSettings(nextSettings);
    void saveSettings(nextSettings);

    if (saleData.couponCode) {
      const usedCode = saleData.couponCode.toUpperCase();
      setCoupons((prev) => {
        const next = prev.map((c) =>
          c.code.toUpperCase() === usedCode
            ? { ...c, usedCount: c.usedCount + 1, updatedAt: now }
            : c
        );
        void saveCoupons(next);
        return next;
      });
    }

    return newSale;
  };

  const handleCancelSale = (saleId: string) => {
    const target = sales.find((s) => s.id === saleId);
    if (!target || target.status === 'cancelada') return;
    const now = new Date().toISOString();

    const nextSales = sales.map((s) =>
      s.id === saleId
        ? { ...s, status: 'cancelada' as const, canceledAt: now }
        : s
    );
    setSales(nextSales);
    void saveSales(nextSales);

    // Restore stock
    const restoreQty = new Map<string, number>();
    target.items.forEach((item) => {
      restoreQty.set(
        item.productId,
        (restoreQty.get(item.productId) ?? 0) + item.quantity
      );
    });

    const nextProducts = products.map((p) => {
      if (p.itemType === 'servico') return p;
      const qty = restoreQty.get(p.id);
      if (!qty) return p;
      return {
        ...p,
        stock: Number((p.stock + qty).toFixed(3)),
        updatedAt: now,
      };
    });
    setProducts(nextProducts);
    void saveProducts(nextProducts);

    // Reverse customer store account charge if applicable
    const contaCharge = target.payments
      .filter((p) => p.method === 'conta')
      .reduce((sum, p) => sum + p.amount, 0);

    if (contaCharge > 0 && target.customerId) {
      const nextCustomers = customers.map((c) =>
        c.id === target.customerId
          ? {
              ...c,
              balance: Number(Math.max(0, c.balance - contaCharge).toFixed(2)),
              updatedAt: now,
            }
          : c
      );
      setCustomers(nextCustomers);
      void saveCustomers(nextCustomers);

      const reverseTx: CustomerTransaction = {
        id: createId('ctx'),
        customerId: target.customerId,
        type: 'pagamento',
        amount: Number(contaCharge.toFixed(2)),
        description: `Estorno de venda cancelada ${formatReceiptNumber(target.receiptNumber)}`,
        saleId: target.id,
        receiptNumber: target.receiptNumber,
        createdAt: now,
        operatorName: activeOperatorName,
      };
      const nextTxs = [reverseTx, ...customerTransactions];
      setCustomerTransactions(nextTxs);
      void saveCustomerTransactions(nextTxs);
    }

    if (target.couponCode) {
      const code = target.couponCode.toUpperCase();
      setCoupons((prev) => {
        const next = prev.map((c) =>
          c.code.toUpperCase() === code
            ? { ...c, usedCount: Math.max(0, c.usedCount - 1), updatedAt: now }
            : c
        );
        void saveCoupons(next);
        return next;
      });
    }
  };

  const handleCreateReturn = (payload: {
    saleId: string;
    items: ReturnItemEntry[];
    totalRefund: number;
    refundMethod: ReturnRefundMethod;
    reason: string;
  }) => {
    const targetSale = sales.find((s) => s.id === payload.saleId);
    if (!targetSale || payload.items.length === 0) return;

    const now = new Date().toISOString();
    const nextReturnNumber =
      returns.reduce((max, r) => Math.max(max, r.returnNumber), 0) + 1;

    const newReturn: SaleReturn = {
      id: createId('ret'),
      returnNumber: nextReturnNumber,
      saleId: targetSale.id,
      receiptNumber: targetSale.receiptNumber,
      createdAt: now,
      operatorName: activeOperatorName,
      customerId: targetSale.customerId,
      customerName: targetSale.customerName,
      items: payload.items,
      totalRefund: payload.totalRefund,
      refundMethod: payload.refundMethod,
      reason: payload.reason,
    };

    const nextReturns = [newReturn, ...returns];
    setReturns(nextReturns);
    void saveReturns(nextReturns);

    // Restock physical items marked for restock
    const restockQty = new Map<string, number>();
    payload.items.forEach((item) => {
      if (item.restock) {
        restockQty.set(
          item.productId,
          (restockQty.get(item.productId) ?? 0) + item.quantity
        );
      }
    });

    if (restockQty.size > 0) {
      const nextProducts = products.map((p) => {
        if (p.itemType === 'servico') return p;
        const qty = restockQty.get(p.id);
        if (!qty) return p;
        return {
          ...p,
          stock: Number((p.stock + qty).toFixed(3)),
          updatedAt: now,
        };
      });
      setProducts(nextProducts);
      void saveProducts(nextProducts);
    }

    // Register sangria in open cash shift when refunded in cash
    if (payload.refundMethod === 'dinheiro' && activeShift && payload.totalRefund > 0) {
      handleAddCashMovement(
        'sangria',
        payload.totalRefund,
        `Devolução Cupom ${formatReceiptNumber(targetSale.receiptNumber)} (${payload.reason})`
      );
    }

    // Credit customer store account when refunded as store credit
    if (
      payload.refundMethod === 'credito_loja' &&
      targetSale.customerId &&
      payload.totalRefund > 0
    ) {
      const nextCustomers = customers.map((c) =>
        c.id === targetSale.customerId
          ? {
              ...c,
              balance: Number(Math.max(0, c.balance - payload.totalRefund).toFixed(2)),
              updatedAt: now,
            }
          : c
      );
      setCustomers(nextCustomers);
      void saveCustomers(nextCustomers);

      const creditTx: CustomerTransaction = {
        id: createId('ctx'),
        customerId: targetSale.customerId,
        type: 'pagamento',
        amount: payload.totalRefund,
        description: `Crédito por devolução (${formatReceiptNumber(targetSale.receiptNumber)})`,
        saleId: targetSale.id,
        receiptNumber: targetSale.receiptNumber,
        createdAt: now,
        operatorName: activeOperatorName,
      };
      const nextTxs = [creditTx, ...customerTransactions];
      setCustomerTransactions(nextTxs);
      void saveCustomerTransactions(nextTxs);
    }
  };

  const handleEmitNfse = async (saleId: string) => {
    const target = sales.find((s) => s.id === saleId);
    if (!target) return;
    if (!settings.nfse?.enabled) {
      throw new Error('Habilite a emissão de NFS-e em Configurações primeiro.');
    }
    const nfseRecord = await emitNfseForSale(target, settings.nfse, settings.documentId);
    setSales((prev) => {
      const next = prev.map((s) => (s.id === saleId ? { ...s, nfse: nfseRecord } : s));
      void saveSales(next);
      return next;
    });
    if (nfseRecord.status === 'issued') {
      const nextSettings: StoreSettings = {
        ...settings,
        nfse: {
          ...settings.nfse,
          nextDpsNumber: (settings.nfse.nextDpsNumber || 1) + 1,
        },
      };
      setSettings(nextSettings);
      void saveSettings(nextSettings);
    }
  };

  const handleCancelNfse = async (saleId: string) => {
    const target = sales.find((s) => s.id === saleId);
    if (!target) return;
    if (!settings.nfse?.enabled) {
      throw new Error('Habilite a emissão de NFS-e em Configurações primeiro.');
    }
    const canceledRecord = await cancelNfseForSale(target, settings.nfse, settings.documentId);
    setSales((prev) => {
      const next = prev.map((s) => (s.id === saleId ? { ...s, nfse: canceledRecord } : s));
      void saveSales(next);
      return next;
    });
  };

  const handleExportBackup = async () => {
    const users = await getUsers();
    const payload = buildBackupPayload(
      {
        settings,
        products,
        sales,
        returns,
        shifts,
        customers,
        customerTransactions,
        coupons,
      },
      users
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-pontobase-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (payload: BackupPayload) => {
    const restored = await restoreBackupPayload(payload);
    setSettings(restored.settings);
    setProducts(restored.products);
    setSales(restored.sales);
    setReturns(restored.returns);
    setShifts(restored.shifts);
    setCustomers(restored.customers);
    setCustomerTransactions(restored.customerTransactions);
    setCoupons(restored.coupons);
    if (session) {
      const refreshedUser = await getUserById(session.userId);
      setCurrentUser(refreshedUser);
    }
    setShowInitialHint(await hasDefaultAdminPending());
  };

  const handleLogin = async (email: string, password: string, rememberMe: boolean) => {
    const result = await authenticateUser(email, password, rememberMe);
    setSession(result.session);
    setCurrentUser(result.user);
    setShowInitialHint(await hasDefaultAdminPending());
  };

  const handleLogout = async () => {
    await clearCurrentSession();
    setSession(null);
    setCurrentUser(null);
    setReceiptSale(null);
    setLabelNotice(null);
    setActiveTab('pdv');
    setShowInitialHint(await hasDefaultAdminPending());
  };

  const handleUpdateCredentials = async (params: {
    name: string;
    email: string;
    currentPassword?: string;
    newPassword?: string;
  }) => {
    if (!currentUser) {
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    const updated = await updateUserCredentials({
      userId: currentUser.id,
      ...params,
    });
    setCurrentUser(updated);
    setSession((prev) =>
      prev
        ? {
            ...prev,
            name: updated.name,
            email: updated.email,
          }
        : prev
    );
    setShowInitialHint(await hasDefaultAdminPending());
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Carregando banco local do PDV...
      </div>
    );
  }

  if (!session) {
    return (
      <LoginView
        storeName={settings.storeName}
        showInitialHint={showInitialHint}
        onLogin={handleLogin}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 md:h-screen md:flex-row md:overflow-hidden dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Retractable Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 ease-out md:flex md:h-full dark:border-slate-800 dark:bg-slate-900 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[220px]'
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-slate-200 dark:border-slate-800 ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Expandir menu lateral (Ctrl+B)"
              aria-label="Expandir menu lateral"
              className="flex h-9 w-9 items-center justify-center rounded-lg font-display text-sm font-bold tracking-tight text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              PB
            </button>
          ) : (
            <>
              <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100">
                PontoBase
              </span>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Recolher menu lateral (Ctrl+B)"
                aria-label="Recolher menu lateral"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <nav
          className={`min-h-0 flex-1 space-y-1 overflow-y-auto ${sidebarCollapsed ? 'p-2' : 'p-3'}`}
          aria-label="Navegação principal"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                aria-label={item.label}
                className={`relative flex w-full items-center rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-2 px-3 py-2'
                } ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </span>
                {item.id === 'produtos' && lowStockAlertCount > 0 && (
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      sidebarCollapsed
                        ? 'absolute right-1.5 top-1 text-[10px] leading-none'
                        : 'text-xs'
                    } ${
                      active
                        ? 'text-amber-300 dark:text-amber-700'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                    title={`${lowStockAlertCount} produto(s) abaixo do estoque mínimo`}
                  >
                    {lowStockAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title={`${settings.storeName} · Operador: ${settings.operatorName} — Clique para expandir`}
              aria-label="Expandir barra lateral"
              className="flex w-full items-center justify-center rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : (
            <div className="px-1 py-0.5">
              <div className="truncate font-medium text-slate-700 dark:text-slate-200">
                {settings.storeName}
              </div>
              <div className="mt-0.5 truncate">
                {currentUser?.name ?? settings.operatorName}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 md:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              title={
                sidebarCollapsed
                  ? 'Expandir menu lateral (Ctrl+B)'
                  : 'Recolher menu lateral (Ctrl+B)'
              }
              aria-label={sidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
              className="hidden rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 md:inline-flex dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 md:hidden whitespace-nowrap dark:text-slate-100">
              PontoBase
            </span>
            <span className="hidden text-sm font-medium text-slate-700 md:inline truncate dark:text-slate-200">
              {settings.storeName}
            </span>
            <span className="hidden text-slate-300 md:inline dark:text-slate-700">/</span>
            <span className="hidden text-sm text-slate-500 md:inline whitespace-nowrap dark:text-slate-400">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('caixa')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeShift
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
              }`}
            >
              {activeShift ? 'Caixa Aberto' : 'Caixa Fechado'}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Sair e bloquear tela de login"
              aria-label="Sair"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        {currentUser?.mustChangePassword && activeTab !== 'configuracoes' && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 md:px-6 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Você está usando o e-mail e a senha iniciais padrão. Recomendamos alterá-los nas configurações.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('configuracoes')}
              className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-950"
            >
              Alterar agora
            </button>
          </div>
        )}

        {(updateStatus.status === 'available' ||
          updateStatus.status === 'downloading' ||
          updateStatus.status === 'downloaded') && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900 md:px-6 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            <div className="flex items-center gap-2">
              <Download className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                {updateStatus.status === 'available' &&
                  `Nova versão v${updateStatus.version} disponível! Seus dados locais serão mantidos intactos.`}
                {updateStatus.status === 'downloading' &&
                  `Baixando atualização... ${updateStatus.percent ?? 0}%`}
                {updateStatus.status === 'downloaded' &&
                  `Atualização v${updateStatus.version} baixada e pronta para instalar.`}
              </span>
            </div>
            {updateStatus.status === 'available' && (
              <button
                type="button"
                onClick={() => void window.electronUpdater?.downloadUpdate()}
                className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-emerald-950"
              >
                Baixar atualização
              </button>
            )}
            {updateStatus.status === 'downloaded' && (
              <button
                type="button"
                onClick={() => void window.electronUpdater?.quitAndInstall()}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-slate-950"
              >
                <RefreshCw className="h-3 w-3" />
                Reiniciar e atualizar
              </button>
            )}
          </div>
        )}

        {/* Mobile / Tablet Navigation Bar */}
        <nav
          className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 md:hidden dark:border-slate-800 dark:bg-slate-900"
          aria-label="Navegação móvel"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {item.icon}
                {item.label}
                {item.id === 'produtos' && lowStockAlertCount > 0 && (
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'text-amber-300 dark:text-amber-700'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    ({lowStockAlertCount})
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Viewport Workspace */}
        <main
          className={`min-h-0 flex-1 p-4 md:overflow-y-auto md:p-6 ${
            activeTab === 'pdv' ? 'lg:overflow-hidden' : ''
          }`}
        >
          <Suspense
            fallback={
              <div className="flex h-40 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                Carregando módulo...
              </div>
            }
          >
            {activeTab === 'dashboard' && (
              <DashboardView
                sales={sales}
                products={products}
                customers={customers}
                isDark={settings.theme === 'dark'}
                onNavigatePos={() => setActiveTab('pdv')}
              />
            )}

            {activeTab === 'pdv' && (
              <PosTerminal
                products={products}
                customers={customers}
                coupons={coupons}
                settings={settings}
                activeShift={activeShift}
                onOpenShiftRequest={() => setActiveTab('caixa')}
                onToggleSound={() =>
                  handleUpdateSettings({
                    ...settings,
                    soundEnabled: !settings.soundEnabled,
                  })
                }
                onQuickCreateCustomer={handleQuickCreateCustomer}
                onCompleteSale={handleCompleteSale}
                onShowReceipt={(sale) => setReceiptSale(sale)}
                onNavigateProducts={() => setActiveTab('produtos')}
              />
            )}

            {activeTab === 'produtos' && (
              <ProductsView
                products={products}
                businessNiche={settings.businessNiche}
                onSaveProduct={handleSaveProduct}
                onDeleteProduct={handleDeleteProduct}
                onReplaceAllProducts={handleReplaceAllProducts}
                onPrintLabel={handlePrintLabelFromProduct}
              />
            )}

            {activeTab === 'etiquetas' && (
              <LabelsView
                products={products}
                settings={settings}
                queue={labelQueue}
                onChangeQueue={setLabelQueue}
                initialNotice={labelNotice}
                onClearInitialNotice={() => setLabelNotice(null)}
                onSaveProduct={handleSaveProduct}
              />
            )}

            {activeTab === 'clientes' && (
              <CustomersView
                customers={customers}
                transactions={customerTransactions}
                onSaveCustomer={handleSaveCustomer}
                onDeleteCustomer={handleDeleteCustomer}
                onRegisterAccountPayment={handleRegisterAccountPayment}
                onRegisterAccountAdjustment={handleRegisterAccountAdjustment}
              />
            )}

            {activeTab === 'cupons' && (
              <CouponsView
                coupons={coupons}
                onSaveCoupon={handleSaveCoupon}
                onDeleteCoupon={handleDeleteCoupon}
              />
            )}

            {activeTab === 'caixa' && (
              <CashRegisterView
                shifts={shifts}
                activeShift={activeShift}
                sales={sales}
                operatorName={activeOperatorName}
                onOpenShift={handleOpenShift}
                onAddMovement={handleAddCashMovement}
                onCloseShift={handleCloseShift}
              />
            )}

            {activeTab === 'historico' && (
              <SalesHistoryView
                sales={sales}
                returns={returns}
                nfseEnabled={Boolean(settings.nfse?.enabled)}
                onShowReceipt={(sale) => setReceiptSale(sale)}
                onCancelSale={handleCancelSale}
                onCreateReturn={handleCreateReturn}
                onEmitNfse={handleEmitNfse}
                onCancelNfse={handleCancelNfse}
              />
            )}

            {activeTab === 'configuracoes' && (
              <SettingsView
                settings={settings}
                currentUser={currentUser}
                appVersion={appVersion}
                updateStatus={updateStatus}
                onCheckUpdates={() => void window.electronUpdater?.checkForUpdates()}
                onDownloadUpdate={() => void window.electronUpdater?.downloadUpdate()}
                onInstallUpdate={() => void window.electronUpdater?.quitAndInstall()}
                onUpdateSettings={handleUpdateSettings}
                onUpdateCredentials={handleUpdateCredentials}
                onExportBackup={() => void handleExportBackup()}
                onImportBackup={handleImportBackup}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Offline Mode Indicator */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 shadow-md dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <WifiOff className="h-3.5 w-3.5" />
          Modo Offline · Dados salvos localmente
        </div>
      )}

      <ReceiptModal
        sale={receiptSale}
        settings={settings}
        onClose={() => setReceiptSale(null)}
      />
    </div>
  );
}
