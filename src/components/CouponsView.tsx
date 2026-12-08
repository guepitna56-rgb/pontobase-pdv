import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  Search,
  TicketPercent,
  Trash2,
  X,
} from 'lucide-react';
import { createId, formatCurrency } from '../lib/format';
import { DiscountCoupon, DiscountType } from '../types/pos';

interface CouponsViewProps {
  coupons: DiscountCoupon[];
  onSaveCoupon: (coupon: DiscountCoupon) => void;
  onDeleteCoupon: (id: string) => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isCouponExpired(coupon: DiscountCoupon): boolean {
  if (!coupon.expiresAt) return false;
  return coupon.expiresAt < getTodayDateString();
}

export function isCouponExhausted(coupon: DiscountCoupon): boolean {
  return coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses;
}

export const CouponsView: React.FC<CouponsViewProps> = ({
  coupons,
  onSaveCoupon,
  onDeleteCoupon,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativos' | 'inativos'>('todos');
  const [editing, setEditing] = useState<DiscountCoupon | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('percentual');
  const [discountValueStr, setDiscountValueStr] = useState('10');
  const [minOrderStr, setMinOrderStr] = useState('0');
  const [maxUsesStr, setMaxUsesStr] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const openNewForm = () => {
    setEditing(null);
    setCode('');
    setDescription('');
    setDiscountType('percentual');
    setDiscountValueStr('10');
    setMinOrderStr('0');
    setMaxUsesStr('0');
    setExpiresAt('');
    setActive(true);
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (coupon: DiscountCoupon) => {
    setEditing(coupon);
    setCode(coupon.code);
    setDescription(coupon.description);
    setDiscountType(coupon.discountType);
    setDiscountValueStr(String(coupon.discountValue));
    setMinOrderStr(String(coupon.minOrderValue));
    setMaxUsesStr(String(coupon.maxUses));
    setExpiresAt(coupon.expiresAt ?? '');
    setActive(coupon.active);
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const normalizedCode = code.trim().toUpperCase().replace(/\s+/g, '');
    if (normalizedCode.length < 2) {
      setFormError('Informe um código de cupom com pelo menos 2 caracteres.');
      return;
    }

    const duplicate = coupons.some(
      (c) => c.code.toUpperCase() === normalizedCode && c.id !== editing?.id
    );
    if (duplicate) {
      setFormError(`Já existe um cupom com o código "${normalizedCode}".`);
      return;
    }

    const discountValue = parseFloat(discountValueStr.replace(',', '.'));
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      setFormError('O valor do desconto deve ser maior que zero.');
      return;
    }
    if (discountType === 'percentual' && discountValue > 100) {
      setFormError('O desconto percentual não pode ultrapassar 100%.');
      return;
    }

    const minOrderValue = Math.max(0, parseFloat(minOrderStr.replace(',', '.')) || 0);
    const maxUses = Math.max(0, Math.floor(parseFloat(maxUsesStr) || 0));
    const now = new Date().toISOString();

    const record: DiscountCoupon = {
      id: editing?.id ?? createId('cup'),
      code: normalizedCode,
      description: description.trim(),
      discountType,
      discountValue: Number(discountValue.toFixed(2)),
      minOrderValue: Number(minOrderValue.toFixed(2)),
      maxUses,
      usedCount: editing?.usedCount ?? 0,
      expiresAt: expiresAt.trim() || undefined,
      active,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    };

    onSaveCoupon(record);
    setShowForm(false);
  };

  const filteredCoupons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((c) => {
      const usable = c.active && !isCouponExpired(c) && !isCouponExhausted(c);
      if (statusFilter === 'ativos' && !usable) return false;
      if (statusFilter === 'inativos' && usable) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [coupons, search, statusFilter]);

  const activeCount = useMemo(
    () => coupons.filter((c) => c.active && !isCouponExpired(c) && !isCouponExhausted(c)).length,
    [coupons]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Cupons de Desconto
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Crie códigos promocionais para aplicar diretamente no Frente de Caixa · {activeCount} ativo(s)
          </p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo Cupom
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código ou descrição..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-800">
          {(['todos', 'ativos', 'inativos'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-md px-3 py-1 font-medium capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Coupon List */}
      {filteredCoupons.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <TicketPercent className="h-9 w-9 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
            Nenhum cupom encontrado
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Crie cupons como PROMO10 ou PRIMEIRACOMPRA para oferecer descontos no caixa.
          </p>
          <button
            type="button"
            onClick={openNewForm}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
          >
            <Plus className="h-3.5 w-3.5" />
            Criar primeiro cupom
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredCoupons.map((coupon) => {
            const expired = isCouponExpired(coupon);
            const exhausted = isCouponExhausted(coupon);
            const usable = coupon.active && !expired && !exhausted;

            return (
              <div
                key={coupon.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        {coupon.code}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          usable
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {!coupon.active
                          ? 'Pausado'
                          : expired
                            ? 'Expirado'
                            : exhausted
                              ? 'Esgotado'
                              : 'Ativo'}
                      </span>
                    </div>

                    <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {coupon.discountType === 'percentual'
                        ? `${coupon.discountValue}% OFF`
                        : `${formatCurrency(coupon.discountValue)} OFF`}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    {coupon.description || 'Cupom promocional do estabelecimento'}
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] dark:bg-slate-950">
                    <div>
                      <span className="block text-slate-400">Pedido mín.</span>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {coupon.minOrderValue > 0 ? formatCurrency(coupon.minOrderValue) : 'Livre'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400">Usos</span>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {coupon.usedCount} / {coupon.maxUses > 0 ? coupon.maxUses : '∞'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400">Validade</span>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {coupon.expiresAt
                          ? coupon.expiresAt.split('-').reverse().join('/')
                          : 'Sem prazo'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveCoupon({
                        ...coupon,
                        active: !coupon.active,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    {coupon.active ? 'Pausar cupom' : 'Ativar cupom'}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(coupon)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                      aria-label={`Editar ${coupon.code}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCoupon(coupon.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                      aria-label={`Excluir ${coupon.code}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Form */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="coupon-modal-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2
                id="coupon-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {editing ? `Editar Cupom ${editing.code}` : 'Novo Cupom de Desconto'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Código do Cupom
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                  placeholder="Ex: PROMO10"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Descrição (opcional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: 10% de desconto na loja"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Tipo de Desconto
                </label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="percentual">Percentual (%)</option>
                  <option value="valor">Valor fixo (R$)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  {discountType === 'percentual' ? 'Desconto (%)' : 'Valor (R$)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={discountValueStr}
                  onChange={(e) => setDiscountValueStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Pedido mínimo (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={minOrderStr}
                  onChange={(e) => setMinOrderStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Limite de usos (0 = ilimitado)
                </label>
                <input
                  type="number"
                  min="0"
                  value={maxUsesStr}
                  onChange={(e) => setMaxUsesStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Data de validade (opcional)
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              Cupom ativo para uso imediato no caixa
            </label>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                <Check className="h-3.5 w-3.5" />
                Salvar Cupom
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
