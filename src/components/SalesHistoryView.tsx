import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, FileText, Printer, Receipt, RotateCcw, Search } from 'lucide-react';
import {
  escapeCsvCell,
  formatCurrency,
  formatDateTime,
  formatReceiptNumber,
  PAYMENT_METHOD_LABELS,
} from '../lib/format';
import { ReturnItemEntry, ReturnRefundMethod, Sale, SaleReturn } from '../types/pos';
import { ReturnModal } from './ReturnModal';

interface SalesHistoryViewProps {
  sales: Sale[];
  returns: SaleReturn[];
  nfseEnabled?: boolean;
  onShowReceipt: (sale: Sale) => void;
  onCancelSale: (saleId: string) => void;
  onCreateReturn: (payload: {
    saleId: string;
    items: ReturnItemEntry[];
    totalRefund: number;
    refundMethod: ReturnRefundMethod;
    reason: string;
  }) => void;
  onEmitNfse?: (saleId: string) => Promise<void>;
  onCancelNfse?: (saleId: string) => Promise<void>;
}

export const SalesHistoryView: React.FC<SalesHistoryViewProps> = ({
  sales,
  returns,
  nfseEnabled = false,
  onShowReceipt,
  onCancelSale,
  onCreateReturn,
  onEmitNfse,
  onCancelNfse,
}) => {
  const [period, setPeriod] = useState<'hoje' | '7dias' | 'todas'>('todas');
  const [search, setSearch] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [returnTargetSale, setReturnTargetSale] = useState<Sale | null>(null);
  const [nfseBusyId, setNfseBusyId] = useState<string | null>(null);
  const [nfseNotice, setNfseNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const returnedBySaleId = useMemo(() => {
    const map = new Map<string, number>();
    returns.forEach((ret) => {
      map.set(ret.saleId, Number(((map.get(ret.saleId) ?? 0) + ret.totalRefund).toFixed(2)));
    });
    return map;
  }, [returns]);

  const filteredSales = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const q = search.trim().toLowerCase();

    return sales.filter((sale) => {
      const ts = new Date(sale.createdAt).getTime();
      if (period === 'hoje' && ts < startOfToday) return false;
      if (period === '7dias' && ts < sevenDaysAgo) return false;
      if (!q) return true;
      const receiptStr = formatReceiptNumber(sale.receiptNumber).toLowerCase();
      return (
        receiptStr.includes(q) ||
        sale.customerName.toLowerCase().includes(q) ||
        sale.customerDoc.toLowerCase().includes(q) ||
        sale.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [sales, period, search]);

  const metrics = useMemo(() => {
    const valid = filteredSales.filter((s) => s.status === 'concluida');
    const canceled = filteredSales.filter((s) => s.status === 'cancelada');
    const revenue = valid.reduce((acc, s) => acc + s.total, 0);
    const ticket = valid.length > 0 ? revenue / valid.length : 0;
    return {
      validCount: valid.length,
      canceledCount: canceled.length,
      revenue,
      ticket,
    };
  }, [filteredSales]);

  const handleExportCsv = () => {
    const header = ['Cupom', 'DataHora', 'Status', 'Operador', 'Cliente', 'Pagamentos', 'Subtotal', 'Desconto', 'Total'];
    const rows = filteredSales.map((s) =>
      [
        formatReceiptNumber(s.receiptNumber),
        formatDateTime(s.createdAt),
        s.status,
        s.operatorName,
        s.customerName,
        s.payments.map((p) => `${PAYMENT_METHOD_LABELS[p.method]} (${p.amount.toFixed(2)})`).join(' + '),
        s.subtotal.toFixed(2),
        s.discountTotal.toFixed(2),
        s.total.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(';')
    );
    const csv = '\uFEFF' + [header.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vendas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Histórico de Vendas
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Reimpressão de cupons, estorno de estoque e exportação financeira
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredSales.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar CSV
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Faturamento Líquido</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(metrics.revenue)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Vendas Concluídas</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.validCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Ticket Médio</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(metrics.ticket)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Cancelamentos</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.canceledCount}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por #cupom, cliente ou item..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              { id: 'hoje', label: 'Hoje' },
              { id: '7dias', label: 'Últimos 7 dias' },
              { id: 'todas', label: 'Todas' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                period === p.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sales Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filteredSales.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <Receipt className="h-8 w-8 text-slate-400" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Nenhuma venda registrada
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              As vendas finalizadas no PDV aparecerão aqui imediatamente.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-4 py-3">Cupom</th>
                  <th className="px-4 py-3">Data / Hora</th>
                  <th className="px-4 py-3">Itens & Cliente</th>
                  <th className="px-4 py-3">Pagamento</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSales.map((sale) => {
                  const isCanceled = sale.status === 'cancelada';
                  return (
                    <tr
                      key={sale.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                        isCanceled ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {formatReceiptNumber(sale.receiptNumber)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                        {formatDateTime(sale.createdAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {sale.items.reduce((a, b) => a + b.quantity, 0)} item(ns)
                          {sale.customerName ? ` · ${sale.customerName}` : ''}
                        </div>
                        <div className="max-w-xs truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {sale.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {sale.payments.map((p) => PAYMENT_METHOD_LABELS[p.method]).join(' + ')}
                        {isCanceled && (
                          <span className="ml-2 font-medium text-red-600 dark:text-red-400">
                            · Cancelada
                          </span>
                        )}
                        {!isCanceled && (returnedBySaleId.get(sale.id) ?? 0) > 0 && (
                          <span className="ml-2 font-medium text-amber-600 dark:text-amber-400">
                            · Devolvido {formatCurrency(returnedBySaleId.get(sale.id) ?? 0)}
                          </span>
                        )}
                        {sale.nfse && (
                          <div className="mt-0.5 text-[11px]">
                            {sale.nfse.status === 'issued' && (
                              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                NFS-e Nº {sale.nfse.nfseNumber || 'Emitida'}
                              </span>
                            )}
                            {(sale.nfse.status === 'pending' || sale.nfse.status === 'unknown') && (
                              <span className="font-medium text-amber-600 dark:text-amber-400">
                                NFS-e pendente
                              </span>
                            )}
                            {sale.nfse.status === 'rejected' && (
                              <span
                                className="font-medium text-red-600 dark:text-red-400"
                                title={sale.nfse.errors?.join(' | ')}
                              >
                                NFS-e rejeitada
                              </span>
                            )}
                            {sale.nfse.status === 'canceled' && (
                              <span className="font-medium text-slate-500">NFS-e cancelada</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(sale.total)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onShowReceipt(sale)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Cupom
                          </button>
                          {nfseEnabled && !isCanceled && onEmitNfse && (
                            <>
                              {sale.nfse?.status === 'issued' ? (
                                <>
                                  {sale.nfse.pdfUrl && (
                                    <a
                                      href={sale.nfse.pdfUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                      PDF NFS-e
                                    </a>
                                  )}
                                  {onCancelNfse && (
                                    <button
                                      type="button"
                                      disabled={nfseBusyId === sale.id}
                                      onClick={async () => {
                                        setNfseBusyId(sale.id);
                                        setNfseNotice(null);
                                        try {
                                          await onCancelNfse(sale.id);
                                          setNfseNotice({
                                            ok: true,
                                            text: `NFS-e do cupom ${formatReceiptNumber(sale.receiptNumber)} cancelada.`,
                                          });
                                        } catch (err) {
                                          setNfseNotice({
                                            ok: false,
                                            text: err instanceof Error ? err.message : 'Erro ao cancelar NFS-e.',
                                          });
                                        } finally {
                                          setNfseBusyId(null);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
                                    >
                                      Cancelar NFS-e
                                    </button>
                                  )}
                                </>
                              ) : sale.nfse?.status !== 'canceled' ? (
                                <button
                                  type="button"
                                  disabled={nfseBusyId === sale.id}
                                  onClick={async () => {
                                    setNfseBusyId(sale.id);
                                    setNfseNotice(null);
                                    try {
                                      await onEmitNfse(sale.id);
                                      setNfseNotice({
                                        ok: true,
                                        text: `NFS-e processada para o cupom ${formatReceiptNumber(sale.receiptNumber)}.`,
                                      });
                                    } catch (err) {
                                      setNfseNotice({
                                        ok: false,
                                        text: err instanceof Error ? err.message : 'Erro ao emitir NFS-e.',
                                      });
                                    } finally {
                                      setNfseBusyId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  {nfseBusyId === sale.id
                                    ? 'Emitindo...'
                                    : sale.nfse?.status === 'rejected'
                                      ? 'Reenviar NFS-e'
                                      : 'Emitir NFS-e'}
                                </button>
                              ) : null}
                            </>
                          )}
                          {!isCanceled && (
                            <button
                              type="button"
                              onClick={() => setReturnTargetSale(sale)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              title="Devolver ou trocar itens desta venda"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Devolver
                            </button>
                          )}
                          {!isCanceled &&
                            (confirmCancelId === sale.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onCancelSale(sale.id);
                                  setConfirmCancelId(null);
                                }}
                                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                              >
                                Confirmar Estorno
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(sale.id)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                                title="Cancelar venda e devolver estoque"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            ))}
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

      {nfseNotice && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            nfseNotice.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
          }`}
        >
          {nfseNotice.text}
        </div>
      )}

      <ReturnModal
        sale={returnTargetSale}
        existingReturns={returns}
        onClose={() => setReturnTargetSale(null)}
        onConfirm={(payload) => {
          onCreateReturn(payload);
          setReturnTargetSale(null);
        }}
      />
    </div>
  );
};
