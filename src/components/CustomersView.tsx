import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  FileText,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createId,
  formatCurrency,
  formatDateTime,
  formatReceiptNumber,
  PAYMENT_METHOD_LABELS,
} from '../lib/format';
import {
  CustomerAccount,
  CustomerTransaction,
  PaymentMethod,
} from '../types/pos';

interface CustomersViewProps {
  customers: CustomerAccount[];
  transactions: CustomerTransaction[];
  onSaveCustomer: (customer: CustomerAccount) => void;
  onDeleteCustomer: (id: string) => void;
  onRegisterAccountPayment: (payload: {
    customerId: string;
    amount: number;
    paymentMethod: Exclude<PaymentMethod, 'conta'>;
    description: string;
  }) => void;
  onRegisterAccountAdjustment: (payload: {
    customerId: string;
    amount: number;
    description: string;
  }) => void;
}

const PAYMENT_OPTIONS: Exclude<PaymentMethod, 'conta'>[] = [
  'dinheiro',
  'pix',
  'debito',
  'credito',
  'outro',
];

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  transactions,
  onSaveCustomer,
  onDeleteCustomer,
  onRegisterAccountPayment,
  onRegisterAccountAdjustment,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'todos' | 'devedores' | 'quitados'>('todos');
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerAccount | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [creditLimitStr, setCreditLimitStr] = useState('0');
  const [initialBalanceStr, setInitialBalanceStr] = useState('0');
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);

  // Payment / Adjustment in ledger modal
  const [ledgerAction, setLedgerAction] = useState<'pagamento' | 'ajuste'>('pagamento');
  const [actionAmountStr, setActionAmountStr] = useState('');
  const [actionMethod, setActionMethod] = useState<Exclude<PaymentMethod, 'conta'>>('pix');
  const [actionDesc, setActionDesc] = useState('');

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const selectedTransactions = useMemo(() => {
    if (!selectedCustomerId) return [];
    return transactions
      .filter((t) => t.customerId === selectedCustomerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [transactions, selectedCustomerId]);

  const metrics = useMemo(() => {
    const totalReceivable = customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0);
    const debtorsCount = customers.filter((c) => c.balance > 0.009).length;
    const totalPayments = transactions
      .filter((t) => t.type === 'pagamento')
      .reduce((sum, t) => sum + t.amount, 0);
    return {
      totalReceivable,
      debtorsCount,
      totalPayments,
      totalCustomers: customers.length,
    };
  }, [customers, transactions]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filterMode === 'devedores' && c.balance <= 0.009) return false;
      if (filterMode === 'quitados' && c.balance > 0.009) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.documentId.toLowerCase().includes(q)
      );
    });
  }, [customers, filterMode, search]);

  const openCreate = () => {
    setEditingCustomer(null);
    setName('');
    setPhone('');
    setDocumentId('');
    setCreditLimitStr('0');
    setInitialBalanceStr('0');
    setNotes('');
    setActive(true);
    setFormModalOpen(true);
  };

  const openEdit = (c: CustomerAccount) => {
    setEditingCustomer(c);
    setName(c.name);
    setPhone(c.phone);
    setDocumentId(c.documentId);
    setCreditLimitStr(c.creditLimit.toFixed(2));
    setInitialBalanceStr(c.balance.toFixed(2));
    setNotes(c.notes);
    setActive(c.active);
    setFormModalOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const creditLimit = Math.max(0, parseFloat(creditLimitStr.replace(',', '.')) || 0);
    const initialBalance = Math.max(0, parseFloat(initialBalanceStr.replace(',', '.')) || 0);

    const payload: CustomerAccount = editingCustomer
      ? {
          ...editingCustomer,
          name: name.trim(),
          phone: phone.trim(),
          documentId: documentId.trim(),
          creditLimit: Number(creditLimit.toFixed(2)),
          notes: notes.trim(),
          active,
          updatedAt: now,
        }
      : {
          id: createId('cli'),
          name: name.trim(),
          phone: phone.trim(),
          documentId: documentId.trim(),
          creditLimit: Number(creditLimit.toFixed(2)),
          balance: Number(initialBalance.toFixed(2)),
          notes: notes.trim(),
          active,
          createdAt: now,
          updatedAt: now,
        };

    onSaveCustomer(payload);
    setFormModalOpen(false);
  };

  const openLedger = (c: CustomerAccount) => {
    setSelectedCustomerId(c.id);
    setLedgerAction('pagamento');
    setActionAmountStr(c.balance > 0 ? c.balance.toFixed(2) : '');
    setActionMethod('pix');
    setActionDesc('');
  };

  const handleLedgerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amount = parseFloat(actionAmountStr.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) return;

    if (ledgerAction === 'pagamento') {
      onRegisterAccountPayment({
        customerId: selectedCustomer.id,
        amount: Number(amount.toFixed(2)),
        paymentMethod: actionMethod,
        description: actionDesc.trim() || `Pagamento de conta (${PAYMENT_METHOD_LABELS[actionMethod]})`,
      });
    } else {
      onRegisterAccountAdjustment({
        customerId: selectedCustomer.id,
        amount: Number(amount.toFixed(2)),
        description: actionDesc.trim() || 'Lançamento avulso na conta',
      });
    }
    setActionAmountStr('');
    setActionDesc('');
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Contas de Clientes (Fiado / Crediário)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gerencie clientes com conta aberta na loja, limites de crédito, lançamentos do PDV e recebimentos
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo Cliente
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total a Receber</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatCurrency(metrics.totalReceivable)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Clientes com Saldo</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.debtorsCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Recebido</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatCurrency(metrics.totalPayments)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Clientes Cadastrados</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.totalCustomers}
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, telefone ou CPF/CNPJ..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'devedores', label: `Em Aberto (${metrics.debtorsCount})` },
              { id: 'quitados', label: 'Quitados' },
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
      </div>

      {/* Customers Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filteredCustomers.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <Users className="h-8 w-8 text-slate-400" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {customers.length === 0
                ? 'Nenhum cliente cadastrado ainda'
                : 'Nenhum cliente encontrado para este filtro'}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              Cadastre clientes fixos para vender na opção &ldquo;Conta na Loja&rdquo; direto no caixa e acompanhar o saldo devedor.
            </p>
            {customers.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Cadastrar Primeiro Cliente
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Telefone / Documento</th>
                  <th className="px-4 py-3 text-right">Limite</th>
                  <th className="px-4 py-3 text-right">Saldo em Aberto</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCustomers.map((c) => {
                  const overLimit = c.creditLimit > 0 && c.balance >= c.creditLimit;
                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                        !c.active ? 'opacity-55' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {c.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {c.notes || (c.active ? 'Conta ativa' : 'Conta inativa')}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {c.phone || '—'}
                        {c.documentId ? ` · ${c.documentId}` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {c.creditLimit > 0 ? formatCurrency(c.creditLimit) : 'Sem limite'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                        <span
                          className={
                            overLimit
                              ? 'text-red-600 dark:text-red-400'
                              : c.balance > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {formatCurrency(c.balance)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openLedger(c)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Extrato / Receber
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                            aria-label={`Editar ${c.name}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          {confirmDeleteId === c.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteCustomer(c.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                            >
                              Excluir
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(c.id)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                              aria-label={`Excluir ${c.name}`}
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

      {/* Create / Edit Customer Modal */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveForm}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingCustomer ? 'Editar Cliente' : 'Novo Cliente com Conta'}
              </h2>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Maria Silva"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    CPF / CNPJ (opcional)
                  </label>
                  <input
                    type="text"
                    value={documentId}
                    onChange={(e) => setDocumentId(e.target.value)}
                    placeholder="000.000.000-00"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Limite de crédito (R$, 0 = livre)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={creditLimitStr}
                    onChange={(e) => setCreditLimitStr(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                {!editingCustomer && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Saldo anterior inicial (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialBalanceStr}
                      onChange={(e) => setInitialBalanceStr(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Observações
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Paga todo dia 10"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                Conta ativa para compras no PDV
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Salvar Cliente
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Account Statement & Payment Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Conta de {selectedCustomer.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedCustomer.phone || 'Sem telefone'}
                  {selectedCustomer.documentId ? ` · ${selectedCustomer.documentId}` : ''}
                  {selectedCustomer.creditLimit > 0
                    ? ` · Limite: ${formatCurrency(selectedCustomer.creditLimit)}`
                    : ' · Sem limite definido'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Current Balance Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Saldo Devedor Atual</div>
                  <div
                    className={`font-mono text-2xl font-bold tabular-nums ${
                      selectedCustomer.balance > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatCurrency(selectedCustomer.balance)}
                  </div>
                </div>
                {selectedCustomer.balance > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerAction('pagamento');
                      setActionAmountStr(selectedCustomer.balance.toFixed(2));
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Preencher Saldo Total
                  </button>
                )}
              </div>

              {/* Payment or Adjustment Form */}
              <form
                onSubmit={handleLedgerSubmit}
                className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setLedgerAction('pagamento')}
                      className={`rounded-md px-3 py-1 text-xs font-medium ${
                        ledgerAction === 'pagamento'
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Receber Pagamento
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerAction('ajuste')}
                      className={`rounded-md px-3 py-1 text-xs font-medium ${
                        ledgerAction === 'ajuste'
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Lançar Débito Avulso
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Valor (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={actionAmountStr}
                      onChange={(e) => setActionAmountStr(e.target.value)}
                      placeholder="0,00"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  {ledgerAction === 'pagamento' && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Forma de recebimento
                      </label>
                      <select
                        value={actionMethod}
                        onChange={(e) =>
                          setActionMethod(e.target.value as Exclude<PaymentMethod, 'conta'>)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {PAYMENT_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {PAYMENT_METHOD_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className={ledgerAction === 'ajuste' ? 'sm:col-span-2' : ''}>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Observação (opcional)
                    </label>
                    <input
                      type="text"
                      value={actionDesc}
                      onChange={(e) => setActionDesc(e.target.value)}
                      placeholder={
                        ledgerAction === 'pagamento' ? 'Ex: Abate parcial' : 'Ex: Saldo anterior'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                      ledgerAction === 'pagamento'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {ledgerAction === 'pagamento' ? 'Confirmar Recebimento' : 'Adicionar Débito'}
                  </button>
                </div>
              </form>

              {/* Transaction Ledger */}
              <div>
                <h3 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Histórico de Movimentações
                </h3>
                {selectedTransactions.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400 dark:border-slate-800">
                    Nenhuma movimentação registrada para este cliente.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {selectedTransactions.map((tx) => {
                      const isCredit = tx.type === 'pagamento';
                      return (
                        <div key={tx.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                          <div>
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {tx.description}
                              {tx.receiptNumber ? ` · Cupom ${formatReceiptNumber(tx.receiptNumber)}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {formatDateTime(tx.createdAt)} · {tx.operatorName}
                              {tx.dueDate && (
                                <span className="ml-2 font-medium text-amber-600 dark:text-amber-400">
                                  · Previsão de pagamento: {tx.dueDate.split('-').reverse().join('/')}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              isCredit
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {isCredit ? '-' : '+'}
                            {formatCurrency(tx.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
