import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Download,
  Edit3,
  Package,
  PackagePlus,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getPresetProducts } from '../data/presets';
import { generateValidEan13 } from '../lib/barcode';
import { createId, escapeCsvCell, formatCurrency } from '../lib/format';
import { BusinessNiche, Product, ProductItemType, ProductUnit, StorePreset } from '../types/pos';

interface ProductsViewProps {
  products: Product[];
  businessNiche?: BusinessNiche;
  onSaveProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onReplaceAllProducts: (products: Product[], preset: StorePreset) => void;
  onPrintLabel: (product: Product) => void;
}

const UNITS: ProductUnit[] = ['UN', 'PC', 'KG', 'L', 'CX', 'PAR'];

const emptyForm = (): Omit<Product, 'id' | 'updatedAt'> => ({
  sku: '',
  name: '',
  category: 'Geral',
  variant: '',
  unit: 'UN',
  price: 0,
  cost: 0,
  stock: 0,
  minStock: 5,
  active: true,
  itemType: 'produto',
  size: '',
  color: '',
  brand: '',
  expiresAt: '',
});

function getStockStatus(product: Product): 'esgotado' | 'abaixo' | 'normal' {
  if (product.stock <= 0) return 'esgotado';
  if (product.minStock > 0 && product.stock <= product.minStock) return 'abaixo';
  return 'normal';
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  businessNiche = 'geral',
  onSaveProduct,
  onDeleteProduct,
  onReplaceAllProducts,
  onPrintLabel,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'todos' | 'alertas' | 'esgotados' | 'inativos'>('todos');
  const [sortByUrgency, setSortByUrgency] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [priceStr, setPriceStr] = useState('0.00');
  const [costStr, setCostStr] = useState('0.00');
  const [pendingPreset, setPendingPreset] = useState<StorePreset | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [replenishProduct, setReplenishProduct] = useState<Product | null>(null);
  const [replenishQtyStr, setReplenishQtyStr] = useState('10');
  const [saveNotice, setSaveNotice] = useState<{ type: 'warn' | 'ok'; text: string } | null>(null);

  const alertStats = useMemo(() => {
    const active = products.filter((p) => p.active);
    const outOfStock = active.filter((p) => p.stock <= 0);
    const belowMin = active.filter(
      (p) => p.stock > 0 && p.minStock > 0 && p.stock <= p.minStock
    );
    const allAlerts = active.filter(
      (p) => p.stock <= 0 || (p.minStock > 0 && p.stock <= p.minStock)
    );
    return {
      outOfStock,
      belowMin,
      allAlerts,
      outOfStockCount: outOfStock.length,
      belowMinCount: belowMin.length,
      totalAlertsCount: allAlerts.length,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const status = getStockStatus(p);
      if (filterMode === 'alertas' && !(p.active && status !== 'normal')) return false;
      if (filterMode === 'esgotados' && !(p.active && status === 'esgotado')) return false;
      if (filterMode === 'inativos' && p.active) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.variant.toLowerCase().includes(q)
      );
    });

    if (!sortByUrgency) return list;

    return [...list].sort((a, b) => {
      const rank = (p: Product) => {
        if (!p.active) return 3;
        const s = getStockStatus(p);
        if (s === 'esgotado') return 0;
        if (s === 'abaixo') return 1;
        return 2;
      };
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return a.stock - b.stock;
    });
  }, [products, search, filterMode, sortByUrgency]);

  const openCreateModal = () => {
    setEditingId(null);
    const next = emptyForm();
    setForm(next);
    setPriceStr('');
    setCostStr('');
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingId(product.id);
    setForm({
      sku: product.sku,
      name: product.name,
      category: product.category,
      variant: product.variant,
      unit: product.unit,
      price: product.price,
      cost: product.cost,
      stock: product.stock,
      minStock: product.minStock,
      active: product.active,
    });
    setPriceStr(product.price.toFixed(2));
    setCostStr(product.cost.toFixed(2));
    setModalOpen(true);
  };

  const generateRandomSku = () => {
    const code = generateValidEan13('789');
    setForm((prev) => ({ ...prev, sku: code }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const price = Math.max(0, parseFloat(priceStr.replace(',', '.')) || 0);
    const cost = Math.max(0, parseFloat(costStr.replace(',', '.')) || 0);

    const sizeTrim = (form.size ?? '').trim();
    const colorTrim = (form.color ?? '').trim();
    const autoVariant =
      form.variant.trim() || [sizeTrim, colorTrim].filter(Boolean).join(' · ');

    const savedProduct: Product = {
      id: editingId ?? createId('prd'),
      sku: form.sku.trim(),
      name: form.name.trim(),
      category: form.category.trim() || 'Geral',
      variant: autoVariant,
      unit: form.unit,
      price: Number(price.toFixed(2)),
      cost: Number(cost.toFixed(2)),
      stock: form.itemType === 'servico' ? 0 : Number(form.stock) || 0,
      minStock: form.itemType === 'servico' ? 0 : Math.max(0, Number(form.minStock) || 0),
      active: form.active,
      updatedAt: new Date().toISOString(),
      itemType: form.itemType ?? 'produto',
      size: sizeTrim || undefined,
      color: colorTrim || undefined,
      brand: (form.brand ?? '').trim() || undefined,
      expiresAt: (form.expiresAt ?? '').trim() || undefined,
    };

    onSaveProduct(savedProduct);
    setModalOpen(false);

    if (
      savedProduct.active &&
      (savedProduct.stock <= 0 ||
        (savedProduct.minStock > 0 && savedProduct.stock <= savedProduct.minStock))
    ) {
      const msg =
        savedProduct.stock <= 0
          ? `Atenção: "${savedProduct.name}" foi salvo com estoque esgotado (${savedProduct.stock} ${savedProduct.unit}).`
          : `Notificação: "${savedProduct.name}" atingiu ou está abaixo do nível mínimo (${savedProduct.stock}/${savedProduct.minStock} ${savedProduct.unit}).`;
      setSaveNotice({ type: 'warn', text: msg });
      window.setTimeout(() => {
        setSaveNotice((curr) => (curr?.text === msg ? null : curr));
      }, 4500);
    } else {
      const msg = `Produto "${savedProduct.name}" salvo no catálogo.`;
      setSaveNotice({ type: 'ok', text: msg });
      window.setTimeout(() => {
        setSaveNotice((curr) => (curr?.text === msg ? null : curr));
      }, 2800);
    }
  };

  const handleReplenishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replenishProduct) return;
    const addQty = Math.max(0, parseFloat(replenishQtyStr.replace(',', '.')) || 0);
    if (addQty <= 0) return;

    onSaveProduct({
      ...replenishProduct,
      stock: Number((replenishProduct.stock + addQty).toFixed(3)),
      updatedAt: new Date().toISOString(),
    });
    setReplenishProduct(null);
  };

  const handleExportCsv = () => {
    const header = ['SKU', 'Nome', 'Categoria', 'Variacao', 'Unidade', 'Preco', 'Custo', 'Estoque', 'EstoqueMin', 'Ativo'];
    const rows = products.map((p) =>
      [
        p.sku,
        p.name,
        p.category,
        p.variant,
        p.unit,
        p.price.toFixed(2),
        p.cost.toFixed(2),
        p.stock,
        p.minStock,
        p.active ? 'Sim' : 'Nao',
      ]
        .map(escapeCsvCell)
        .join(';')
    );
    const csv = '\uFEFF' + [header.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catalogo-produtos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Catálogo de Produtos
          </h1>
          <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {products.length} cadastrado(s) · {alertStats.totalAlertsCount} em alerta de estoque
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={products.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Produto
          </button>
        </div>
      </div>

      {/* Save Feedback Notification */}
      {saveNotice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            saveNotice.type === 'warn'
              ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {saveNotice.type === 'warn' ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{saveNotice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            className="rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Fechar notificação"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Visual Stock Alert Banner */}
      {alertStats.totalAlertsCount > 0 && (
        <div
          role="alert"
          className={`rounded-xl border p-4 ${
            alertStats.outOfStockCount > 0
              ? 'border-red-200 bg-red-50/80 dark:border-red-900/60 dark:bg-red-950/25'
              : 'border-amber-200 bg-amber-50/80 dark:border-amber-900/60 dark:bg-amber-950/25'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              {alertStats.outOfStockCount > 0 ? (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Notificação de Estoque: {alertStats.totalAlertsCount} produto(s) no nível mínimo ou abaixo
                </h2>
                <p className="mt-0.5 text-xs text-slate-700 tabular-nums dark:text-slate-300">
                  {alertStats.outOfStockCount > 0 && (
                    <span className="font-semibold text-red-700 dark:text-red-300">
                      {alertStats.outOfStockCount} esgotado(s)
                    </span>
                  )}
                  {alertStats.outOfStockCount > 0 && alertStats.belowMinCount > 0 && ' · '}
                  {alertStats.belowMinCount > 0 && (
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      {alertStats.belowMinCount} no mínimo / abaixo
                    </span>
                  )}
                  <span className="text-slate-500 dark:text-slate-400">
                    {' '}
                    —{' '}
                    {alertStats.allAlerts
                      .slice(0, 4)
                      .map((item) => `${item.name} (${item.stock}/${item.minStock})`)
                      .join(', ')}
                    {alertStats.allAlerts.length > 4
                      ? ` e mais ${alertStats.allAlerts.length - 4}`
                      : ''}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setFilterMode(filterMode === 'alertas' ? 'todos' : 'alertas')
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                {filterMode === 'alertas' ? 'Mostrar Todos' : 'Filtrar Alertas'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters & Preset Switcher */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1 flex-wrap">
          <div className="relative min-w-[220px] max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, SKU ou categoria..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'alertas', label: `Alertas (${alertStats.totalAlertsCount})` },
                { id: 'esgotados', label: `Esgotados (${alertStats.outOfStockCount})` },
                { id: 'inativos', label: 'Inativos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterMode === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSortByUrgency((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sortByUrgency
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Priorizar Críticos
          </button>
        </div>

        {/* Neutral Store Segment Presets */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Modelos rápidos:</span>
          {(
            [
              { id: 'roupas', label: 'Loja de Roupas' },
              { id: 'conveniencia', label: 'Conveniência' },
              { id: 'neutro', label: 'Neutro' },
              { id: 'vazio', label: 'Zerar Catálogo' },
            ] as const
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setPendingPreset(preset.id)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Product Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <Package className="h-8 w-8 text-slate-400" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Nenhum produto para exibir
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {filterMode === 'alertas' || filterMode === 'esgotados'
                ? 'Todos os itens ativos estão acima do nível mínimo configurado.'
                : 'Adicione um novo item ou ajuste o filtro de busca.'}
            </p>
            {filterMode === 'todos' && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Cadastrar Primeiro Produto
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-4 py-3">SKU / Código</th>
                  <th className="px-4 py-3">Produto</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3 text-right">Custo</th>
                  <th className="px-4 py-3 text-right">Preço</th>
                  <th className="px-4 py-3">Estoque vs Mínimo</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((product) => {
                  const status = getStockStatus(product);
                  const isAlert = product.active && status !== 'normal';
                  const ratio =
                    product.minStock > 0
                      ? Math.max(0, Math.min(100, Math.round((product.stock / product.minStock) * 100)))
                      : product.stock > 0
                      ? 100
                      : 0;

                  const rowHighlight = !product.active
                    ? 'opacity-55 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    : status === 'esgotado'
                    ? 'bg-red-50/70 hover:bg-red-50 dark:bg-red-950/20 dark:hover:bg-red-950/35'
                    : status === 'abaixo'
                    ? 'bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/20 dark:hover:bg-amber-950/35'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40';

                  return (
                    <tr key={product.id} className={`transition-colors ${rowHighlight}`}>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {product.sku || '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {product.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {product.variant ? `${product.variant} · ` : ''}
                          {product.unit}
                          {!product.active ? ' · Inativo' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {product.category}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatCurrency(product.cost)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(product.price)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-baseline gap-1.5 font-mono text-xs tabular-nums">
                          <span
                            className={
                              status === 'esgotado'
                                ? 'font-bold text-red-700 dark:text-red-400'
                                : status === 'abaixo'
                                ? 'font-bold text-amber-700 dark:text-amber-400'
                                : 'font-semibold text-slate-800 dark:text-slate-200'
                            }
                          >
                            {product.stock} {product.unit}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            / mín. {product.minStock}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-sm bg-slate-200 dark:bg-slate-800">
                          <div
                            className={`h-full transition-all ${
                              status === 'esgotado'
                                ? 'bg-red-600'
                                : status === 'abaixo'
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                            }`}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        {!product.active ? (
                          <span className="text-slate-400">Inativo</span>
                        ) : status === 'esgotado' ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-red-700 dark:text-red-400">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            Esgotado
                          </span>
                        ) : status === 'abaixo' ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {product.stock === product.minStock
                              ? 'No nível mínimo'
                              : 'Abaixo do mínimo'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Normal
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isAlert && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplenishProduct(product);
                                setReplenishQtyStr(
                                  String(Math.max(1, product.minStock * 2 - product.stock))
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                              title="Repor estoque rapidamente"
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              Repor
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onPrintLabel(product)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            title={`Imprimir etiqueta de ${product.name}`}
                          >
                            <Printer className="h-3.5 w-3.5 shrink-0" />
                            Imprimir Etiqueta
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            aria-label={`Editar ${product.name}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          {confirmDeleteId === product.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProduct(product.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                            >
                              Excluir
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(product.id)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                              aria-label={`Excluir ${product.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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

      {/* Quick Replenish Modal */}
      {replenishProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReplenishSubmit}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Repor Estoque
              </h3>
              <button
                type="button"
                onClick={() => setReplenishProduct(null)}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {replenishProduct.name} · Atual:{' '}
              <strong className="font-mono tabular-nums">
                {replenishProduct.stock} {replenishProduct.unit}
              </strong>{' '}
              (mín. {replenishProduct.minStock})
            </p>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Quantidade a adicionar ({replenishProduct.unit})
              </label>
              <input
                type="number"
                step="1"
                min="1"
                required
                autoFocus
                value={replenishQtyStr}
                onChange={(e) => setReplenishQtyStr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-base font-semibold tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplenishProduct(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Confirmar Entrada
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingId ? 'Editar Produto' : 'Novo Produto'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nome do produto *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex: Camiseta Básica / Água Mineral 500ml"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Código de barras / SKU
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="EAN / Código"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={generateRandomSku}
                    className="rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Gerar
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Categoria
                </label>
                <input
                  type="text"
                  placeholder="Ex: Vestuário, Bebidas, Geral"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Variação / Atributo (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: M · Preto ou 350ml"
                  value={form.variant}
                  onChange={(e) => setForm({ ...form, variant: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {businessNiche === 'roupas' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Tamanho
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: P, M, G, GG, 40"
                      value={form.size ?? ''}
                      onChange={(e) => setForm({ ...form, size: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Cor
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Preto, Off-White"
                      value={form.color ?? ''}
                      onChange={(e) => setForm({ ...form, color: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Marca / Coleção (opcional)
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Básico Verão"
                      value={form.brand ?? ''}
                      onChange={(e) => setForm({ ...form, brand: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              {businessNiche === 'conveniencia' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Data de validade (opcional)
                  </label>
                  <input
                    type="date"
                    value={form.expiresAt ?? ''}
                    onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              )}

              {businessNiche === 'servicos' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Tipo do item
                  </label>
                  <select
                    value={form.itemType ?? 'produto'}
                    onChange={(e) =>
                      setForm({ ...form, itemType: e.target.value as ProductItemType })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="produto">Produto físico (controla estoque)</option>
                    <option value="servico">Serviço (sem estoque)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Unidade
                </label>
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value as ProductUnit })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Preço de venda (R$) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Preço de custo (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={costStr}
                  onChange={(e) => setCostStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Estoque atual
                </label>
                <input
                  type="number"
                  step="1"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="product-min-stock"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Nível Mínimo de Estoque
                </label>
                <input
                  id="product-min-stock"
                  type="number"
                  step="1"
                  min="0"
                  value={form.minStock}
                  onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                  Destaca o item ao atingir ou ficar abaixo deste limite.
                </p>
              </div>

              <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                <input
                  id="product-active"
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <label htmlFor="product-active" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Produto ativo (visível no PDV)
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Salvar Produto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Preset Replacement Modal */}
      {pendingPreset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Aplicar modelo de catálogo?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Esta ação substituirá a lista atual de produtos pelo modelo selecionado ({pendingPreset}). As vendas já registradas no histórico não serão apagadas.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingPreset(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onReplaceAllProducts(getPresetProducts(pendingPreset), pendingPreset);
                  setPendingPreset(null);
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
