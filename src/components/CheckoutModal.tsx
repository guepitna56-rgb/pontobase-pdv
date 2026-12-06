import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  BookOpen,
  Check,
  CreditCard,
  Plus,
  QrCode,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { formatCurrency, PAYMENT_METHOD_LABELS } from '../lib/format';
import { CustomerAccount, PaymentEntry, PaymentMethod } from '../types/pos';

interface CheckoutModalProps {
  isOpen: boolean;
  total: number;
  customers: CustomerAccount[];
  initialCustomerName?: string;
  initialCustomerDoc?: string;
  onQuickCreateCustomer?: (name: string, phone: string) => CustomerAccount;
  onClose: () => void;
  onConfirm: (payload: {
    payments: PaymentEntry[];
    amountTendered: number;
    changeGiven: number;
    customerId?: string;
    customerName: string;
    customerDoc: string;
    notes: string;
  }) => void;
}

const METHODS: { id: PaymentMethod; label: string; icon: React.ReactNode }[] = [
  { id: 'dinheiro', label: 'Dinheiro', icon: <Banknote className="h-4 w-4" /> },
  { id: 'pix', label: 'PIX', icon: <QrCode className="h-4 w-4" /> },
  { id: 'debito', label: 'Débito', icon: <CreditCard className="h-4 w-4" /> },
  { id: 'credito', label: 'Crédito', icon: <CreditCard className="h-4 w-4" /> },
  { id: 'conta', label: 'Conta Loja', icon: <BookOpen className="h-4 w-4" /> },
  { id: 'outro', label: 'Outro', icon: <Wallet className="h-4 w-4" /> },
];

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  total,
  customers,
  initialCustomerName = '',
  initialCustomerDoc = '',
  onQuickCreateCustomer,
  onClose,
  onConfirm,
}) => {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('dinheiro');
  const [splitPayments, setSplitPayments] = useState<PaymentEntry[]>([]);
  const [entryAmountStr, setEntryAmountStr] = useState<string>('');
  const [cashTenderedStr, setCashTenderedStr] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const [customerDoc, setCustomerDoc] = useState(initialCustomerDoc);
  const [notes, setNotes] = useState('');

  // Inline quick customer creator
  const [showQuickClient, setShowQuickClient] = useState(false);
  const [quickClientName, setQuickClientName] = useState('');
  const [quickClientPhone, setQuickClientPhone] = useState('');

  const activeCustomers = useMemo(
    () =>
      customers
        .filter((c) => c.active)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [customers]
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedMethod('dinheiro');
      setSplitPayments([]);
      setEntryAmountStr(total.toFixed(2));
      setCashTenderedStr(total.toFixed(2));
      setSelectedCustomerId('');
      setCustomerName(initialCustomerName);
      setCustomerDoc(initialCustomerDoc);
      setNotes('');
      setShowQuickClient(false);
      setQuickClientName('');
      setQuickClientPhone('');
    }
  }, [isOpen, total, initialCustomerName, initialCustomerDoc]);

  if (!isOpen) return null;

  const selectedCustomer = activeCustomers.find((c) => c.id === selectedCustomerId) ?? null;

  const alreadyPaid = splitPayments.reduce((acc, p) => acc + p.amount, 0);
  const remaining = Math.max(0, Number((total - alreadyPaid).toFixed(2)));
  const cashTendered = Math.max(0, parseFloat(cashTenderedStr.replace(',', '.')) || 0);
  const entryAmount = Math.max(0, parseFloat(entryAmountStr.replace(',', '.')) || 0);

  const isSingleMode = splitPayments.length === 0;
  const usesConta = isSingleMode
    ? selectedMethod === 'conta'
    : splitPayments.some((p) => p.method === 'conta');

  const contaAmount = isSingleMode
    ? selectedMethod === 'conta'
      ? total
      : 0
    : splitPayments
        .filter((p) => p.method === 'conta')
        .reduce((sum, p) => sum + p.amount, 0);

  const overCreditLimit =
    usesConta &&
    selectedCustomer !== null &&
    selectedCustomer.creditLimit > 0 &&
    selectedCustomer.balance + contaAmount > selectedCustomer.creditLimit + 0.009;

  const contaNeedsCustomer = usesConta && !selectedCustomer;

  const singleCashChange =
    isSingleMode && selectedMethod === 'dinheiro'
      ? Math.max(0, Number((cashTendered - total).toFixed(2)))
      : 0;

  const canConfirmSingle =
    isSingleMode && (selectedMethod !== 'dinheiro' || cashTendered >= total - 0.009);
  const canConfirmSplit = !isSingleMode && remaining <= 0.009;
  const canConfirm =
    (canConfirmSingle || canConfirmSplit) && !contaNeedsCustomer && !overCreditLimit;

  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    const found = activeCustomers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name);
      setCustomerDoc(found.documentId);
    }
  };

  const handleCreateQuickClient = () => {
    if (!onQuickCreateCustomer || !quickClientName.trim()) return;
    const created = onQuickCreateCustomer(quickClientName.trim(), quickClientPhone.trim());
    setSelectedCustomerId(created.id);
    setCustomerName(created.name);
    setCustomerDoc(created.documentId);
    setQuickClientName('');
    setQuickClientPhone('');
    setShowQuickClient(false);
  };

  const handleAddSplit = () => {
    const amountToApply = Math.min(remaining, entryAmount > 0 ? entryAmount : remaining);
    if (amountToApply <= 0) return;
    const nextSplits = [
      ...splitPayments,
      { method: selectedMethod, amount: Number(amountToApply.toFixed(2)) },
    ];
    setSplitPayments(nextSplits);
    const nextRemaining = Math.max(
      0,
      Number((total - nextSplits.reduce((a, b) => a + b.amount, 0)).toFixed(2))
    );
    setEntryAmountStr(nextRemaining.toFixed(2));
  };

  const handleRemoveSplit = (index: number) => {
    const next = splitPayments.filter((_, idx) => idx !== index);
    setSplitPayments(next);
    const nextRemaining = Math.max(
      0,
      Number((total - next.reduce((a, b) => a + b.amount, 0)).toFixed(2))
    );
    setEntryAmountStr(nextRemaining.toFixed(2));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;

    if (isSingleMode) {
      const payments: PaymentEntry[] = [
        { method: selectedMethod, amount: Number(total.toFixed(2)) },
      ];
      onConfirm({
        payments,
        amountTendered: selectedMethod === 'dinheiro' ? cashTendered : total,
        changeGiven: singleCashChange,
        customerId: selectedCustomer?.id,
        customerName: (selectedCustomer?.name ?? customerName).trim(),
        customerDoc: (selectedCustomer?.documentId ?? customerDoc).trim(),
        notes: notes.trim(),
      });
    } else {
      onConfirm({
        payments: splitPayments,
        amountTendered: total,
        changeGiven: 0,
        customerId: selectedCustomer?.id,
        customerName: (selectedCustomer?.name ?? customerName).trim(),
        customerDoc: (selectedCustomer?.documentId ?? customerDoc).trim(),
        notes: notes.trim(),
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-title"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 id="checkout-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Finalizar Pagamento
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Selecione a forma de pagamento, conta na loja ou divida em parcelas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Total Summary */}
          <div className="flex items-baseline justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
              {splitPayments.length > 0 ? 'Restante a pagar' : 'Total da venda'}
            </span>
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(splitPayments.length > 0 ? remaining : total)}
            </span>
          </div>

          {/* Payment Method Selector */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Forma de pagamento
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {METHODS.map((m) => {
                const active = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMethod(m.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {m.icon}
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cash change calculator */}
          {isSingleMode && selectedMethod === 'dinheiro' && (
            <div className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label htmlFor="cash-tendered" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Valor recebido em dinheiro
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[total, 20, 50, 100, 200].map((val, idx) => (
                    <button
                      key={`${val}-${idx}`}
                      type="button"
                      onClick={() => setCashTenderedStr(val.toFixed(2))}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs tabular-nums text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {idx === 0 ? 'Exato' : formatCurrency(val)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  id="cash-tendered"
                  type="number"
                  step="0.01"
                  min="0"
                  value={cashTenderedStr}
                  onChange={(e) => setCashTenderedStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-base font-semibold tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <div className="flex items-center justify-between rounded-lg bg-slate-100 px-3 py-2 dark:bg-slate-800">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Troco</span>
                  <span
                    className={`font-mono text-base font-bold tabular-nums ${
                      cashTendered < total ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {cashTendered < total ? `Falta ${formatCurrency(total - cashTendered)}` : formatCurrency(singleCashChange)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Customer Account Selector (required if Conta Loja is chosen, optional otherwise) */}
          <div
            className={`space-y-3 rounded-lg border p-4 ${
              usesConta
                ? 'border-amber-300 bg-amber-50/50 dark:border-amber-800/70 dark:bg-amber-950/20'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="customer-account-select" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {usesConta
                  ? 'Selecionar Cliente com Conta na Loja *'
                  : 'Vincular cliente cadastrado (opcional)'}
              </label>
              {onQuickCreateCustomer && (
                <button
                  type="button"
                  onClick={() => setShowQuickClient((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 underline hover:text-slate-900 dark:text-slate-300"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {showQuickClient ? 'Cancelar cadastro' : 'Novo cliente'}
                </button>
              )}
            </div>

            {showQuickClient && (
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-3 dark:border-slate-700 dark:bg-slate-900">
                <input
                  type="text"
                  placeholder="Nome completo *"
                  value={quickClientName}
                  onChange={(e) => setQuickClientName(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Telefone (opcional)"
                  value={quickClientPhone}
                  onChange={(e) => setQuickClientPhone(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleCreateQuickClient}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                >
                  Criar e Selecionar
                </button>
              </div>
            )}

            <select
              id="customer-account-select"
              value={selectedCustomerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">
                {activeCustomers.length === 0
                  ? 'Nenhum cliente cadastrado ainda'
                  : '— Selecione um cliente —'}
              </option>
              {activeCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · Saldo: {formatCurrency(c.balance)}
                  {c.creditLimit > 0 ? ` / Limite: ${formatCurrency(c.creditLimit)}` : ''}
                </option>
              ))}
            </select>

            {selectedCustomer && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Saldo atual:{' '}
                  <strong className="font-mono tabular-nums">
                    {formatCurrency(selectedCustomer.balance)}
                  </strong>
                  {usesConta && (
                    <>
                      {' '}
                      &rarr; Novo saldo:{' '}
                      <strong className="font-mono tabular-nums text-amber-700 dark:text-amber-300">
                        {formatCurrency(selectedCustomer.balance + contaAmount)}
                      </strong>
                    </>
                  )}
                </span>
                {selectedCustomer.creditLimit > 0 && (
                  <span className="font-mono tabular-nums text-slate-500">
                    Limite: {formatCurrency(selectedCustomer.creditLimit)}
                  </span>
                )}
              </div>
            )}

            {overCreditLimit && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                O valor excede o limite de crédito configurado para este cliente.
              </p>
            )}
          </div>

          {/* Split Payment Builder */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Pagamento misto (opcional)
              </span>
              {remaining > 0 && (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={remaining}
                    value={entryAmountStr}
                    onChange={(e) => setEntryAmountStr(e.target.value)}
                    aria-label="Valor parcial"
                    className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddSplit}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar parcela
                  </button>
                </div>
              )}
            </div>

            {splitPayments.length > 0 && (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {splitPayments.map((p, idx) => (
                  <div key={`${p.method}-${idx}`} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {PAYMENT_METHOD_LABELS[p.method]}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(p.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSplit(idx)}
                        className="text-slate-400 hover:text-red-600"
                        aria-label="Remover parcela"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Customer Text & Notes (when no customer account picked) */}
          {!selectedCustomer && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="checkout-customer" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nome no cupom (opcional)
                </label>
                <input
                  id="checkout-customer"
                  type="text"
                  placeholder="Nome do cliente"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="checkout-doc" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  CPF / CNPJ na nota (opcional)
                </label>
                <input
                  id="checkout-doc"
                  type="text"
                  placeholder="000.000.000-00"
                  value={customerDoc}
                  onChange={(e) => setCustomerDoc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canConfirm}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            Confirmar Pagamento
          </button>
        </div>
      </form>
    </div>
  );
};
