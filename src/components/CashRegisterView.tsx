import React, { useMemo, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Lock, Unlock, X } from 'lucide-react';
import { formatCurrency, formatDateTime, PAYMENT_METHOD_LABELS } from '../lib/format';
import { CashMovementType, CashShift, PaymentMethod, Sale } from '../types/pos';

interface CashRegisterViewProps {
  shifts: CashShift[];
  activeShift: CashShift | null;
  sales: Sale[];
  operatorName: string;
  onOpenShift: (openingBalance: number) => void;
  onAddMovement: (type: CashMovementType, amount: number, reason: string) => void;
  onCloseShift: (countedCash: number, notes: string) => void;
}

export const CashRegisterView: React.FC<CashRegisterViewProps> = ({
  shifts,
  activeShift,
  sales,
  operatorName,
  onOpenShift,
  onAddMovement,
  onCloseShift,
}) => {
  const [openAmountStr, setOpenAmountStr] = useState('100.00');
  const [movementModal, setMovementModal] = useState<CashMovementType | null>(null);
  const [movementAmountStr, setMovementAmountStr] = useState('');
  const [movementReason, setMovementReason] = useState('');
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [countedCashStr, setCountedCashStr] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  const shiftStats = useMemo(() => {
    if (!activeShift) return null;
    const shiftSales = sales.filter(
      (s) => s.shiftId === activeShift.id && s.status === 'concluida'
    );

    const byMethod: Record<PaymentMethod, number> = {
      dinheiro: 0,
      pix: 0,
      debito: 0,
      credito: 0,
      conta: 0,
      outro: 0,
    };

    shiftSales.forEach((sale) => {
      sale.payments.forEach((p) => {
        byMethod[p.method] = Number((byMethod[p.method] + p.amount).toFixed(2));
      });
    });

    const suprimentos = activeShift.movements
      .filter((m) => m.type === 'suprimento')
      .reduce((acc, m) => acc + m.amount, 0);
    const sangrias = activeShift.movements
      .filter((m) => m.type === 'sangria')
      .reduce((acc, m) => acc + m.amount, 0);

    const expectedCash = Number(
      (activeShift.openingBalance + byMethod.dinheiro + suprimentos - sangrias).toFixed(2)
    );
    const totalSold = shiftSales.reduce((acc, s) => acc + s.total, 0);

    return {
      salesCount: shiftSales.length,
      totalSold,
      byMethod,
      suprimentos,
      sangrias,
      expectedCash,
    };
  }, [activeShift, sales]);

  const handleOpenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, parseFloat(openAmountStr.replace(',', '.')) || 0);
    onOpenShift(Number(val.toFixed(2)));
  };

  const handleMovementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementModal) return;
    const val = parseFloat(movementAmountStr.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return;
    onAddMovement(movementModal, Number(val.toFixed(2)), movementReason.trim() || (movementModal === 'suprimento' ? 'Reforço de caixa' : 'Retirada de caixa'));
    setMovementAmountStr('');
    setMovementReason('');
    setMovementModal(null);
  };

  const handleCloseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const counted = Math.max(0, parseFloat(countedCashStr.replace(',', '.')) || 0);
    onCloseShift(Number(counted.toFixed(2)), closeNotes.trim());
    setCloseModalOpen(false);
    setCountedCashStr('');
    setCloseNotes('');
  };

  const closedShifts = useMemo(
    () => shifts.filter((s) => s.status === 'fechado'),
    [shifts]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Movimento de Caixa
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Controle de abertura, suprimentos, sangrias e fechamento por turno
          </p>
        </div>

        {activeShift && shiftStats && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMovementModal('suprimento')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-600" />
              Suprimento
            </button>
            <button
              type="button"
              onClick={() => setMovementModal('sangria')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowDownCircle className="h-3.5 w-3.5 text-amber-600" />
              Sangria
            </button>
            <button
              type="button"
              onClick={() => {
                setCountedCashStr(shiftStats.expectedCash.toFixed(2));
                setCloseModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              <Lock className="h-3.5 w-3.5" />
              Fechar Caixa
            </button>
          </div>
        )}
      </div>

      {/* Active Shift or Open Shift Card */}
      {!activeShift ? (
        <form
          onSubmit={handleOpenSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="max-w-md space-y-4">
            <div className="flex items-center gap-2.5">
              <Unlock className="h-5 w-5 text-slate-700 dark:text-slate-300" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Abrir Novo Turno de Caixa
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Informe o valor inicial em dinheiro na gaveta (fundo de troco) para iniciar o controle deste turno como <strong className="text-slate-700 dark:text-slate-200">{operatorName}</strong>.
            </p>
            <div>
              <label htmlFor="opening-balance" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Fundo de troco inicial (R$)
              </label>
              <input
                id="opening-balance"
                type="number"
                step="0.01"
                min="0"
                required
                value={openAmountStr}
                onChange={(e) => setOpenAmountStr(e.target.value)}
                className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-base font-semibold tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Abrir Caixa Agora
            </button>
          </div>
        </form>
      ) : (
        shiftStats && (
          <div className="space-y-4">
            {/* Shift KPIs */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500 dark:text-slate-400">Fundo Inicial</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(activeShift.openingBalance)}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Aberto em {formatDateTime(activeShift.openedAt)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500 dark:text-slate-400">Vendas no Turno</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(shiftStats.totalSold)}
                </div>
                <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                  {shiftStats.salesCount} venda(s) concluída(s)
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500 dark:text-slate-400">Suprimentos / Sangrias</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  +{formatCurrency(shiftStats.suprimentos)}
                </div>
                <div className="font-mono text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  -{formatCurrency(shiftStats.sangrias)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500 dark:text-slate-400">Saldo Esperado em Dinheiro</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(shiftStats.expectedCash)}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Operador: {activeShift.operatorName}
                </div>
              </div>
            </div>

            {/* Payment Breakdown & Movements */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recebimentos por Meio de Pagamento
                </h2>
                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => (
                    <div key={method} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="text-slate-600 dark:text-slate-300">
                        {PAYMENT_METHOD_LABELS[method]}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(shiftStats.byMethod[method])}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Movimentações Manuais do Turno
                </h2>
                {activeShift.movements.length === 0 ? (
                  <p className="mt-6 text-center text-xs text-slate-400">
                    Nenhum suprimento ou sangria registrado neste turno.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                    {activeShift.movements.map((mov) => (
                      <div key={mov.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {mov.type === 'suprimento' ? 'Suprimento' : 'Sangria'} · {mov.reason}
                          </div>
                          <div className="text-slate-400">{formatDateTime(mov.createdAt)}</div>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            mov.type === 'suprimento'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {mov.type === 'suprimento' ? '+' : '-'}
                          {formatCurrency(mov.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      )}

      {/* Closed Shifts History */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Histórico de Turnos Fechados
          </h2>
        </div>
        {closedShifts.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-400">
            Nenhum turno fechado registrado ainda.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-4 py-2.5">Abertura</th>
                  <th className="px-4 py-2.5">Fechamento</th>
                  <th className="px-4 py-2.5">Operador</th>
                  <th className="px-4 py-2.5 text-right">Esperado</th>
                  <th className="px-4 py-2.5 text-right">Contado</th>
                  <th className="px-4 py-2.5 text-right">Diferença</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {closedShifts.map((s) => {
                  const diff = s.difference ?? 0;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDateTime(s.openedAt)}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {s.closedAt ? formatDateTime(s.closedAt) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">
                        {s.operatorName}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatCurrency(s.expectedCash ?? 0)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(s.countedCash ?? 0)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                          Math.abs(diff) < 0.01
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : diff > 0
                            ? 'text-slate-700 dark:text-slate-200'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {diff > 0 ? `+${formatCurrency(diff)}` : formatCurrency(diff)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Suprimento / Sangria Modal */}
      {movementModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleMovementSubmit}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {movementModal === 'suprimento' ? 'Registrar Suprimento' : 'Registrar Sangria'}
              </h3>
              <button
                type="button"
                onClick={() => setMovementModal(null)}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={movementAmountStr}
                  onChange={(e) => setMovementAmountStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Motivo / Observação
                </label>
                <input
                  type="text"
                  placeholder={movementModal === 'suprimento' ? 'Ex: Troco adicional' : 'Ex: Pagamento motoboy'}
                  value={movementReason}
                  onChange={(e) => setMovementReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovementModal(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Confirmar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Close Shift Modal */}
      {closeModalOpen && shiftStats && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCloseSubmit}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Fechamento de Caixa
              </h3>
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                <span className="text-slate-600 dark:text-slate-400">Dinheiro esperado na gaveta</span>
                <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(shiftStats.expectedCash)}
                </span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Dinheiro contado fisicamente (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  autoFocus
                  value={countedCashStr}
                  onChange={(e) => setCountedCashStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-base font-semibold tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Observações de fechamento (opcional)
                </label>
                <textarea
                  rows={2}
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Encerrar Turno
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
