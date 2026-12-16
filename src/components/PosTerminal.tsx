import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Barcode,
  BookOpen,
  CheckCircle2,
  LayoutGrid,
  List,
  Minus,
  Percent,
  Plus,
  Search,
  ShoppingBag,
  TicketPercent,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { createId, formatCurrency, playTone } from '../lib/format';
import {
  CartItem,
  CashShift,
  CustomerAccount,
  DiscountCoupon,
  DiscountType,
  PaymentEntry,
  Product,
  Sale,
  StoreSettings,
} from '../types/pos';
import { CheckoutModal } from './CheckoutModal';
import { isCouponExhausted, isCouponExpired } from './CouponsView';

interface PosTerminalProps {
  products: Product[];
  customers: CustomerAccount[];
  coupons: DiscountCoupon[];
  settings: StoreSettings;
  activeShift: CashShift | null;
  onOpenShiftRequest: () => void;
  onToggleSound: () => void;
  onQuickCreateCustomer: (name: string, phone: string) => CustomerAccount;
  onCompleteSale: (saleData: {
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
  }) => Sale;
  onShowReceipt: (sale: Sale) => void;
  onNavigateProducts: () => void;
}

export const PosTerminal: React.FC<PosTerminalProps> = ({
  products,
  customers,
  coupons,
  settings,
  activeShift,
  onOpenShiftRequest,
  onToggleSound,
  onQuickCreateCustomer,
  onCompleteSale,
  onShowReceipt,
  onNavigateProducts,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountType, setDiscountType] = useState<DiscountType>('valor');
  const [discountInput, setDiscountInput] = useState<string>('');
  const [couponInput, setCouponInput] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<DiscountCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [showDiscountBox, setShowDiscountBox] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutAccountMode, setCheckoutAccountMode] = useState(false);
  const [showQuickItemModal, setShowQuickItemModal] = useState(false);
  const [quickItemName, setQuickItemName] = useState('');
  const [quickItemPrice, setQuickItemPrice] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [scanPulse, setScanPulse] = useState<'ok' | 'err' | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [catalogViewMode, setCatalogViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('pontobase_pdv_view') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('pontobase_pdv_view', catalogViewMode);
    } catch {
      // Ignore storage errors
    }
  }, [catalogViewMode]);

  const cartQtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((item) => {
      map.set(item.productId, Number(((map.get(item.productId) ?? 0) + item.quantity).toFixed(3)));
    });
    return map;
  }, [cart]);

  const totalUnitsInCart = useMemo(
    () => Number(cart.reduce((s, i) => s + i.quantity, 0).toFixed(3)),
    [cart]
  );

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach((p) => {
      if (p.category.trim()) set.add(p.category.trim());
    });
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))];
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const matchesCat = categoryFilter === 'Todas' || p.category === categoryFilter;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.variant.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, categoryFilter, search]);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 2600);
  };

  const triggerScanPulse = (kind: 'ok' | 'err') => {
    setScanPulse(kind);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setScanPulse(null), 550);
  };

  const triggerAddedHighlight = (productId: string) => {
    setLastAddedId(productId);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setLastAddedId(null), 850);
  };

  const addProductToCart = (product: Product, qtyToAdd = 1, fromScanner = false) => {
    const existing = cart.find((i) => i.productId === product.id);
    const nextQty = Number(((existing?.quantity ?? 0) + qtyToAdd).toFixed(3));

    if (!settings.allowNegativeStock && nextQty > product.stock) {
      playTone('error', settings.soundEnabled);
      triggerScanPulse('err');
      notify('err', `Estoque insuficiente para "${product.name}" (disp.: ${product.stock}).`);
      return false;
    }

    playTone('scan', settings.soundEnabled);
    triggerAddedHighlight(product.id);
    if (fromScanner) {
      triggerScanPulse('ok');
      notify(
        'ok',
        `Bipado: ${product.name} (+${qtyToAdd} ${product.unit}) · No cupom: ${nextQty} · ${formatCurrency(
          product.price
        )}`
      );
    }

    setCart((prev) => {
      if (existing) {
        return prev.map((item) =>
          item.productId === product.id ? { ...item, quantity: nextQty } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          variant: product.variant,
          unit: product.unit,
          unitPrice: product.price,
          quantity: qtyToAdd,
          discount: 0,
        },
      ];
    });
    return true;
  };

  const updateCartQty = (productId: string, delta: number) => {
    const prod = products.find((p) => p.id === productId);
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const next = Number((item.quantity + delta).toFixed(3));
          if (next <= 0) return null;
          if (prod && !settings.allowNegativeStock && next > prod.stock) {
            playTone('error', settings.soundEnabled);
            notify('err', `Estoque máximo disponível: ${prod.stock} ${prod.unit}`);
            return item;
          }
          return { ...item, quantity: next };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const setCartItemQty = (productId: string, rawQty: number) => {
    if (!Number.isFinite(rawQty)) return;
    const prod = products.find((p) => p.id === productId);
    if (rawQty <= 0) {
      setCart((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    const clamped =
      prod && !settings.allowNegativeStock && rawQty > prod.stock ? prod.stock : rawQty;
    if (prod && !settings.allowNegativeStock && rawQty > prod.stock) {
      playTone('error', settings.soundEnabled);
      notify('err', `Estoque máximo disponível: ${prod.stock} ${prod.unit}`);
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, quantity: Number(clamped.toFixed(3)) }
          : item
      )
    );
  };

  const removeCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setDiscountInput('');
    setCouponInput('');
    setAppliedCoupon(null);
    setCouponError(null);
    setShowDiscountBox(false);
    searchInputRef.current?.focus();
  };

  const subtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.unitPrice * item.quantity - item.discount, 0),
    [cart]
  );

  const effectiveAppliedCoupon = useMemo(() => {
    if (!appliedCoupon) return null;
    const latest = coupons.find((c) => c.id === appliedCoupon.id);
    if (!latest || !latest.active || isCouponExpired(latest) || isCouponExhausted(latest)) {
      return null;
    }
    if (latest.minOrderValue > 0 && subtotal < latest.minOrderValue) {
      return null;
    }
    return latest;
  }, [appliedCoupon, coupons, subtotal]);

  const effectiveDiscountType: DiscountType = effectiveAppliedCoupon
    ? effectiveAppliedCoupon.discountType
    : discountType;

  const rawDiscountVal = effectiveAppliedCoupon
    ? effectiveAppliedCoupon.discountValue
    : Math.max(0, parseFloat(discountInput.replace(',', '.')) || 0);

  const discountTotal = useMemo(() => {
    if (subtotal <= 0 || rawDiscountVal <= 0) return 0;
    if (effectiveDiscountType === 'percentual') {
      const pct = Math.min(100, rawDiscountVal);
      return Number(((subtotal * pct) / 100).toFixed(2));
    }
    return Math.min(subtotal, Number(rawDiscountVal.toFixed(2)));
  }, [subtotal, rawDiscountVal, effectiveDiscountType]);

  const total = Math.max(0, Number((subtotal - discountTotal).toFixed(2)));

  const handleApplyCoupon = () => {
    setCouponError(null);
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Digite o código do cupom.');
      return;
    }
    const found = coupons.find((c) => c.code.toUpperCase() === code);
    if (!found) {
      setCouponError(`Cupom "${code}" não encontrado.`);
      return;
    }
    if (!found.active) {
      setCouponError(`Cupom "${found.code}" está pausado.`);
      return;
    }
    if (isCouponExpired(found)) {
      setCouponError(`Cupom "${found.code}" está expirado.`);
      return;
    }
    if (isCouponExhausted(found)) {
      setCouponError(`Cupom "${found.code}" atingiu o limite de usos.`);
      return;
    }
    if (found.minOrderValue > 0 && subtotal < found.minOrderValue) {
      setCouponError(
        `Pedido mínimo para "${found.code}" é ${formatCurrency(found.minOrderValue)}.`
      );
      return;
    }
    setAppliedCoupon(found);
    setDiscountInput('');
    setCouponInput('');
    playTone('scan', settings.soundEnabled);
    notify('ok', `Cupom ${found.code} aplicado.`);
  };

  // Global keyboard shortcuts for fast POS operation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showCheckout || showQuickItemModal) return;
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setShowDiscountBox((v) => !v);
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (cart.length > 0) clearCart();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (cart.length > 0) {
          setCheckoutAccountMode(false);
          setShowCheckout(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cart.length, showCheckout, showQuickItemModal]);

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = search.trim();
    if (!raw) return;

    // Optional multiplier syntax: e.g. "3*7891001000011"
    let qtyMultiplier = 1;
    let codeQuery = raw;
    const multMatch = raw.match(/^(\d+)\*(.+)$/);
    if (multMatch) {
      qtyMultiplier = Math.max(1, parseInt(multMatch[1], 10) || 1);
      codeQuery = multMatch[2].trim();
    }

    const exactSku = activeProducts.find(
      (p) => p.sku.trim().toLowerCase() === codeQuery.toLowerCase()
    );
    if (exactSku) {
      addProductToCart(exactSku, qtyMultiplier, true);
      setSearch('');
      searchInputRef.current?.focus();
      return;
    }

    const matchesByQuery = activeProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(codeQuery.toLowerCase()) ||
        p.sku.toLowerCase().includes(codeQuery.toLowerCase())
    );
    if (matchesByQuery.length === 1) {
      addProductToCart(matchesByQuery[0], qtyMultiplier, true);
      setSearch('');
      searchInputRef.current?.focus();
      return;
    }

    playTone('error', settings.soundEnabled);
    triggerScanPulse('err');
    notify('err', `Código "${codeQuery}" não encontrado no catálogo ativo.`);
    searchInputRef.current?.select();
  };

  const handleAddQuickItem = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(quickItemPrice.replace(',', '.'));
    if (!quickItemName.trim() || !Number.isFinite(price) || price <= 0) return;
    playTone('scan', settings.soundEnabled);
    setCart((prev) => [
      ...prev,
      {
        productId: createId('avulso'),
        sku: 'AVULSO',
        name: quickItemName.trim(),
        variant: 'Item avulso',
        unit: 'UN',
        unitPrice: Number(price.toFixed(2)),
        quantity: 1,
        discount: 0,
      },
    ]);
    setQuickItemName('');
    setQuickItemPrice('');
    setShowQuickItemModal(false);
  };

  const handleConfirmCheckout = (payload: {
    payments: PaymentEntry[];
    amountTendered: number;
    changeGiven: number;
    customerId?: string;
    customerName: string;
    customerDoc: string;
    accountDueDate?: string;
    notes: string;
  }) => {
    const sale = onCompleteSale({
      items: cart,
      subtotal: Number(subtotal.toFixed(2)),
      discountType: effectiveDiscountType,
      discountValue: rawDiscountVal,
      discountTotal,
      couponCode: effectiveAppliedCoupon?.code,
      total,
      ...payload,
    });
    playTone('success', settings.soundEnabled);
    setShowCheckout(false);
    clearCart();
    onShowReceipt(sale);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 lg:flex-row lg:items-stretch">
      {/* Left: Catalog & Barcode Scanner */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="shrink-0 border-b border-slate-200 p-4 dark:border-slate-800">
          <form onSubmit={handleBarcodeSubmit} className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Bipar código de barras, Qtd*Código ou buscar produto (F2)..."
                className={`w-full rounded-lg border py-2.5 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors dark:text-slate-100 ${
                  scanPulse === 'ok'
                    ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/25 dark:border-emerald-400 dark:bg-emerald-950/30'
                    : scanPulse === 'err'
                    ? 'border-red-500 bg-red-50/70 ring-2 ring-red-500/25 dark:border-red-400 dark:bg-red-950/30'
                    : 'border-slate-300 bg-slate-50 focus:border-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus:border-slate-400'
                }`}
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Limpar busca"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <Barcode
                  className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors ${
                    scanPulse === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : scanPulse === 'err'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-400'
                  }`}
                />
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {/* Grid / List View Switcher */}
              <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setCatalogViewMode('grid')}
                  title="Visualização em grade"
                  aria-label="Visualização em grade"
                  className={`rounded-md p-1.5 transition-colors ${
                    catalogViewMode === 'grid'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogViewMode('list')}
                  title="Visualização em lista compacta"
                  aria-label="Visualização em lista compacta"
                  className={`rounded-md p-1.5 transition-colors ${
                    catalogViewMode === 'list'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onToggleSound();
                  if (!settings.soundEnabled) {
                    playTone('scan', true);
                  }
                }}
                title={settings.soundEnabled ? 'Desativar som ao bipar' : 'Ativar som ao bipar'}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  settings.soundEnabled
                    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    : 'border-slate-200 bg-slate-100 text-slate-400 hover:text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                }`}
              >
                {settings.soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                {settings.soundEnabled ? 'Som Ativo' : 'Mudo'}
              </button>
              <button
                type="button"
                onClick={() => setShowQuickItemModal(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Item Avulso
              </button>
            </div>
          </form>

          {/* Category segmented filter + quiet count */}
          {categories.length > 1 && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                {categories.map((cat) => {
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              <span className="hidden shrink-0 font-mono text-xs text-slate-400 tabular-nums sm:inline">
                {filteredProducts.length} item(ns)
              </span>
            </div>
          )}
        </div>

        {/* Inline Toast Feedback */}
        {feedback && (
          <div
            className={`mx-4 mt-3 shrink-0 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              feedback.type === 'err'
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-300'
            }`}
          >
            {feedback.type === 'err' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Product Catalog Area */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {activeProducts.length === 0 ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 p-8 text-center dark:border-slate-800">
              <ShoppingBag className="h-8 w-8 text-slate-400" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Nenhum produto ativo no catálogo
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Cadastre seus produtos manualmente ou carregue um modelo neutro para começar a vender.
              </p>
              <button
                type="button"
                onClick={onNavigateProducts}
                className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                Ir para Produtos
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex h-full min-h-[200px] flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Nenhum item encontrado para &ldquo;{search}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('Todas');
                }}
                className="mt-2 text-xs font-medium text-slate-500 underline hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                Limpar filtros
              </button>
            </div>
          ) : catalogViewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {filteredProducts.map((product) => {
                const outOfStock = !settings.allowNegativeStock && product.stock <= 0;
                const lowStock = product.stock > 0 && product.stock <= product.minStock;
                const justAdded = lastAddedId === product.id;
                const inCartQty = cartQtyByProductId.get(product.id) ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addProductToCart(product)}
                    disabled={outOfStock}
                    className={`group flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      justAdded
                        ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/40 dark:border-emerald-400 dark:bg-emerald-950/30'
                        : inCartQty > 0
                        ? 'border-slate-400 bg-slate-50/80 hover:border-slate-500 dark:border-slate-600 dark:bg-slate-800/40 dark:hover:border-slate-500'
                        : 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-600 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate font-mono">{product.sku || 'S/SKU'}</span>
                        <span
                          className={`shrink-0 font-mono tabular-nums ${
                            outOfStock
                              ? 'text-red-600 dark:text-red-400'
                              : lowStock
                              ? 'text-amber-600 dark:text-amber-400'
                              : ''
                          }`}
                        >
                          Est. {product.stock}
                        </span>
                      </div>
                      <div className="mt-1.5 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {product.name}
                      </div>
                      <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                        {product.category}
                        {product.variant ? ` · ${product.variant}` : ''}
                      </div>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
                      <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(product.price)}
                      </span>
                      {inCartQty > 0 ? (
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {inCartQty} no cupom
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200">
                          / {product.unit}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {filteredProducts.map((product) => {
                const outOfStock = !settings.allowNegativeStock && product.stock <= 0;
                const lowStock = product.stock > 0 && product.stock <= product.minStock;
                const justAdded = lastAddedId === product.id;
                const inCartQty = cartQtyByProductId.get(product.id) ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addProductToCart(product)}
                    disabled={outOfStock}
                    className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      justAdded
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/35'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {product.name}
                        </span>
                        {product.variant && (
                          <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                            {product.variant}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{product.sku || 'S/SKU'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{product.category}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono tabular-nums ${
                            outOfStock
                              ? 'text-red-600 dark:text-red-400'
                              : lowStock
                              ? 'text-amber-600 dark:text-amber-400'
                              : ''
                          }`}
                        >
                          Est. {product.stock} {product.unit}
                        </span>
                        {inCartQty > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {inCartQty} no cupom
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(product.price)}
                      </span>
                      <Plus className="h-4 w-4 text-slate-400" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Keyboard Shortcut Bar */}
        <div className="hidden shrink-0 items-center justify-between border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400 xl:flex dark:border-slate-800 dark:text-slate-500">
          <span>F2 Buscar / Bipar · Qtd*Código Multiplicar · F4 Desconto · F8 Limpar · F9 Finalizar</span>
          <span>Ctrl+B Recolher menu</span>
        </div>
      </section>

      {/* Right: Current Cart / Checkout Panel */}
      <aside className="flex min-h-0 w-full flex-col rounded-xl border border-slate-200 bg-white lg:w-[400px] xl:w-[430px] shrink-0 dark:border-slate-800 dark:bg-slate-900">
        {!activeShift && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/40">
            <span className="font-medium text-amber-800 dark:text-amber-300">
              Caixa fechado neste turno
            </span>
            <button
              type="button"
              onClick={onOpenShiftRequest}
              className="rounded-md bg-amber-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
            >
              Abrir Caixa
            </button>
          </div>
        )}

        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Cupom Atual</h2>
            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {totalUnitsInCart} un. · {cart.length} item(ns) · {settings.operatorName}
            </p>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-red-600 whitespace-nowrap shrink-0 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar (F8)
            </button>
          )}
        </div>

        {/* Cart Items */}
        <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-slate-100 px-4 dark:divide-slate-800">
          {cart.length === 0 ? (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center py-8 text-center">
              <ShoppingBag className="h-7 w-7 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-400">
                Carrinho vazio
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Clique nos itens ao lado ou bipe um código de barras
              </p>
            </div>
          ) : (
            cart.map((item, idx) => {
              const lineTotal = item.unitPrice * item.quantity - item.discount;
              const isHighlighted = lastAddedId === item.productId;
              return (
                <div
                  key={item.productId}
                  className={`py-3 transition-colors ${
                    isHighlighted
                      ? '-mx-4 bg-emerald-50/90 px-4 dark:bg-emerald-950/35'
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {formatCurrency(item.unitPrice)} / {item.unit}
                          {item.variant ? ` · ${item.variant}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCartItem(item.productId)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
                      aria-label={`Remover ${item.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between pl-5">
                    <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, -1)}
                        className="px-2.5 py-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        aria-label="Diminuir quantidade"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        step={item.unit === 'KG' || item.unit === 'L' ? '0.1' : '1'}
                        min="0"
                        value={item.quantity}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          if (!Number.isNaN(parsed) && parsed > 0) {
                            setCartItemQty(item.productId, parsed);
                          }
                        }}
                        aria-label={`Quantidade de ${item.name}`}
                        className="w-12 bg-transparent text-center font-mono text-xs font-semibold tabular-nums text-slate-900 focus:outline-none dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, 1)}
                        className="px-2.5 py-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        aria-label="Aumentar quantidade"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(lineTotal)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Summary & Totals */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          {showDiscountBox && (
            <div className="mb-3 space-y-2.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
              {effectiveAppliedCoupon ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <span className="flex items-center gap-1.5 font-medium">
                    <TicketPercent className="h-3.5 w-3.5" />
                    Cupom <strong className="font-mono">{effectiveAppliedCoupon.code}</strong> (
                    {effectiveAppliedCoupon.discountType === 'percentual'
                      ? `${effectiveAppliedCoupon.discountValue}%`
                      : formatCurrency(effectiveAppliedCoupon.discountValue)}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={() => setAppliedCoupon(null)}
                    className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900"
                    aria-label="Remover cupom"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setDiscountType('valor')}
                        className={`rounded px-2 py-1 text-xs font-medium ${
                          discountType === 'valor'
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                            : 'text-slate-500'
                        }`}
                      >
                        R$
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscountType('percentual')}
                        className={`rounded px-2 py-1 text-xs font-medium ${
                          discountType === 'percentual'
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                            : 'text-slate-500'
                        }`}
                      >
                        %
                      </button>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={discountType === 'percentual' ? 'Ex: 10' : 'Ex: 5.00'}
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      aria-label="Valor do desconto"
                      className="w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  {coupons.length > 0 && (
                    <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase());
                            setCouponError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleApplyCoupon();
                            }
                          }}
                          placeholder="Código do cupom (ex: PROMO10)"
                          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs uppercase text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                        >
                          Aplicar
                        </button>
                      </div>
                      {couponError && (
                        <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                          {couponError}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setShowDiscountBox((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <Percent className="h-3 w-3" />
                {effectiveAppliedCoupon
                  ? `Cupom (${effectiveAppliedCoupon.code})`
                  : 'Desconto / Cupom (F4)'}
              </button>
              <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                {discountTotal > 0 ? `-${formatCurrency(discountTotal)}` : formatCurrency(0)}
              </span>
            </div>
            <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5 dark:border-slate-800">
              <span className="text-base font-semibold text-slate-900 dark:text-slate-100">Total</span>
              <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatCurrency(total)}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => {
                setCheckoutAccountMode(false);
                setShowCheckout(true);
              }}
              className="w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Finalizar Venda (F9)
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => {
                setCheckoutAccountMode(true);
                setShowCheckout(true);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/70"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Adicionar na Conta do Cliente (A Pagar)
            </button>
          </div>
        </div>
      </aside>

      {/* Quick Unregistered Item Modal */}
      {showQuickItemModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddQuickItem}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Adicionar Item Avulso
              </h3>
              <button
                type="button"
                onClick={() => setShowQuickItemModal(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Descrição
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex: Embalagem presente"
                  value={quickItemName}
                  onChange={(e) => setQuickItemName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Valor unitário (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0,00"
                  value={quickItemPrice}
                  onChange={(e) => setQuickItemPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowQuickItemModal(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Adicionar ao Cupom
              </button>
            </div>
          </form>
        </div>
      )}

      <CheckoutModal
        isOpen={showCheckout}
        total={total}
        customers={customers}
        initialAccountMode={checkoutAccountMode}
        onQuickCreateCustomer={onQuickCreateCustomer}
        onClose={() => setShowCheckout(false)}
        onConfirm={handleConfirmCheckout}
      />
    </div>
  );
};
