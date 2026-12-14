import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { formatCurrency, formatReceiptNumber } from '../lib/format';
import { ReturnItemEntry, ReturnRefundMethod, Sale, SaleReturn } from '../types/pos';

interface ReturnModalProps {
  sale: Sale | null;
  existingReturns: SaleReturn[];
  onClose: () => void;
  onConfirm: (payload: {
    saleId: string;
    items: ReturnItemEntry[];
    totalRefund: number;
    refundMethod: ReturnRefundMethod;
    reason: string;
  }) => void;
}

const REASONS = [
  'Troca de tamanho / cor',
  'Produto com defeito / avaria',
  'Arrependimento / desistência',
  'Item incorreto',
  'Outro motivo',
];

export const ReturnModal: React.FC<ReturnModalProps> = ({
  sale,
  existingReturns,
  onClose,
  onConfirm,
}) => {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [restockFlags, setRestockFlags] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState(REASONS[0]);
  const [refundMethod, setRefundMethod] = useState<ReturnRefundMethod>('dinheiro');

  const alreadyReturnedByProduct = useMemo(() => {
    const map = new Map<string, number>();
    if (!sale) return map;
    existingReturns
      .filter((r) => r.saleId === sale.id)
      .forEach((ret) => {
        ret.items.forEach((item) => {
          map.set(item.productId, Number(((map.get(item.productId) ?? 0) + item.quantity).toFixed(3)));
        });
      });
    return map;
  }, [sale, existingReturns]);

  useEffect(() => {
    if (!sale) return;
    const initQty: Record<string, number> = {};
    const initRestock: Record<string, boolean> = {};
    sale.items.forEach((item) => {
      initQty[item.productId] = 0;
      initRestock[item.productId] = true;
    });
    setQuantities(initQty);
    setRestockFlags(initRestock);
    setReason(REASONS[0]);
    setRefundMethod(sale.customerId ? 'credito_loja' : 'dinheiro');
  }, [sale]);

  if (!sale) return null;

  const returnItems: ReturnItemEntry[] = sale.items
    .map((item) => {
      const prevReturned = alreadyReturnedByProduct.get(item.productId) ?? 0;
      const maxReturnable = Math.max(0, Number((item.quantity - prevReturned).toFixed(3)));
      const qty = Math.min(maxReturnable, Math.max(0, quantities[item.productId] ?? 0));
      if (qty <= 0) return null;
      const effectiveUnit =
        item.quantity > 0
          ? Number(((item.unitPrice * item.quantity - item.discount) / item.quantity).toFixed(2))
          : item.unitPrice;
      return {
        productId: item.productId,
        sku: item.sku,
        name: item.name,
        variant: item.variant,
        quantity: qty,
        unitPrice: effectiveUnit,
        totalRefund: Number((effectiveUnit * qty).toFixed(2)),
        restock: restockFlags[item.productId] ?? true,
      };
    })
    .filter((x): x is ReturnItemEntry => x !== null);

  const totalRefund = Number(
    returnItems.reduce((sum, item) => sum + item.totalRefund, 0).toFixed(2)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (returnItems.length === 0) return;
    onConfirm({
      saleId: sale.id,
      items: returnItems,
      totalRefund,
      refundMethod,
      reason,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            <h2
              id="return-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Devolução de Itens · {formatReceiptNumber(sale.receiptNumber)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Selecione os itens e quantidades para devolver
            </div>

            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {sale.items.map((item) => {
                const prevReturned = alreadyReturnedByProduct.get(item.productId) ?? 0;
                const maxReturnable = Math.max(0, Number((item.quantity - prevReturned).toFixed(3)));
                const qty = quantities[item.productId] ?? 0;

                return (
                  <div
                    key={item.productId}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs"
                  >
                    <div className="min-w-[180px] flex-1">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {item.name}
                        {item.variant ? ` (${item.variant})` : ''}
                      </div>
                      <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                        Vendido: {item.quantity} {item.unit} × {formatCurrency(item.unitPrice)}
                        {prevReturned > 0 && (
                          <span className="ml-2 text-amber-600 dark:text-amber-400">
                            · Já devolvido: {prevReturned}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={restockFlags[item.productId] ?? true}
                          onChange={(e) =>
                            setRestockFlags((prev) => ({
                              ...prev,
                              [item.productId]: e.target.checked,
                            }))
                          }
                          disabled={maxReturnable <= 0}
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                        />
                        Voltar ao estoque
                      </label>

                      <input
                        type="number"
                        min={0}
                        max={maxReturnable}
                        step={item.unit === 'KG' || item.unit === 'L' ? '0.1' : '1'}
                        disabled={maxReturnable <= 0}
                        value={qty}
                        onChange={(e) => {
                          const parsed = Math.max(
                            0,
                            Math.min(maxReturnable, parseFloat(e.target.value) || 0)
                          );
                          setQuantities((prev) => ({ ...prev, [item.productId]: parsed }));
                        }}
                        aria-label={`Quantidade a devolver de ${item.name}`}
                        className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Motivo da devolução
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Forma de reembolso / crédito
              </label>
              <select
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value as ReturnRefundMethod)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="dinheiro">Dinheiro (registra sangria no caixa)</option>
                <option value="pix">PIX / Transferência</option>
                <option value="cartao">Estorno no Cartão</option>
                {sale.customerId && (
                  <option value="credito_loja">
                    Crédito / Abatimento na Conta ({sale.customerName})
                  </option>
                )}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="text-xs">
            <span className="text-slate-500 dark:text-slate-400">Total a reembolsar: </span>
            <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-100">
              {formatCurrency(totalRefund)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={returnItems.length === 0}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
            >
              Confirmar Devolução
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
