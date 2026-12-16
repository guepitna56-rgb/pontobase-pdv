import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  formatCurrency,
  formatDateTime,
  formatReceiptNumber,
  PAYMENT_METHOD_LABELS,
} from '../lib/format';
import { Sale, StoreSettings } from '../types/pos';

interface ReceiptModalProps {
  sale: Sale | null;
  settings: StoreSettings;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ sale, settings, onClose }) => {
  if (!sale) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 id="receipt-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Comprovante {formatReceiptNumber(sale.receiptNumber)}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto bg-slate-100 p-5 dark:bg-slate-950">
          <div
            id="printable-receipt"
            className="mx-auto w-full max-w-[300px] border border-slate-300 bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-900 shadow-sm"
          >
            <div className="border-b border-dashed border-slate-400 pb-2 text-center">
              <div className="text-sm font-bold uppercase tracking-tight">{settings.storeName || 'Minha Loja'}</div>
              {settings.documentId && <div>Doc: {settings.documentId}</div>}
              {settings.address && <div>{settings.address}</div>}
              {settings.phone && <div>Tel: {settings.phone}</div>}
            </div>

            <div className="border-b border-dashed border-slate-400 py-2">
              <div className="flex justify-between">
                <span>CUPOM NÃO FISCAL</span>
                <span className="font-bold">{formatReceiptNumber(sale.receiptNumber)}</span>
              </div>
              <div>Data: {formatDateTime(sale.createdAt)}</div>
              <div>Operador: {sale.operatorName}</div>
              {(sale.customerName || sale.customerDoc) && (
                <div>
                  Cliente: {sale.customerName || 'Não informado'}
                  {sale.customerDoc ? ` (${sale.customerDoc})` : ''}
                </div>
              )}
              {sale.status === 'cancelada' && (
                <div className="mt-1 font-bold uppercase text-red-700">*** VENDA CANCELADA ***</div>
              )}
            </div>

            <div className="border-b border-dashed border-slate-400 py-2">
              <div className="mb-1 flex justify-between font-bold">
                <span>ITEM</span>
                <span>TOTAL</span>
              </div>
              <div className="space-y-1.5">
                {sale.items.map((item, idx) => {
                  const lineTotal = item.unitPrice * item.quantity - item.discount;
                  return (
                    <div key={`${item.productId}-${idx}`}>
                      <div className="font-medium">
                        {item.name}
                        {item.variant ? ` (${item.variant})` : ''}
                      </div>
                      <div className="flex justify-between tabular-nums text-slate-700">
                        <span>
                          {item.quantity} {item.unit} x {formatCurrency(item.unitPrice)}
                        </span>
                        <span className="font-semibold text-slate-900">{formatCurrency(lineTotal)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-b border-dashed border-slate-400 py-2 space-y-0.5 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatCurrency(sale.subtotal)}</span>
              </div>
              {sale.discountTotal > 0 && (
                <div className="flex justify-between">
                  <span>
                    {sale.couponCode ? `Desconto (${sale.couponCode})` : 'Desconto'}
                  </span>
                  <span>-{formatCurrency(sale.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-xs font-bold">
                <span>TOTAL</span>
                <span>{formatCurrency(sale.total)}</span>
              </div>
            </div>

            <div className="border-b border-dashed border-slate-400 py-2 space-y-0.5 tabular-nums">
              {sale.payments.map((p, idx) => (
                <div key={`${p.method}-${idx}`} className="flex justify-between">
                  <span>{PAYMENT_METHOD_LABELS[p.method]}</span>
                  <span>{formatCurrency(p.amount)}</span>
                </div>
              ))}
              {sale.changeGiven > 0 && (
                <div className="flex justify-between font-semibold">
                  <span>Troco</span>
                  <span>{formatCurrency(sale.changeGiven)}</span>
                </div>
              )}
              {sale.accountDueDate && (
                <div className="flex justify-between pt-1 text-[10px] font-semibold">
                  <span>Previsão de pagamento</span>
                  <span>{sale.accountDueDate.split('-').reverse().join('/')}</span>
                </div>
              )}
            </div>

            <div className="pt-2 text-center text-[10px] text-slate-700">
              {settings.receiptFooter || 'Obrigado pela preferência!'}
            </div>
            {sale.nfse?.status === 'issued' && (
              <div className="mt-2 border-t border-dashed border-slate-400 pt-2 text-center text-[10px]">
                <div className="font-bold">NFS-e Nº {sale.nfse.nfseNumber}</div>
                {sale.nfse.accessKey && (
                  <div className="break-all text-[9px] text-slate-600">
                    Chave: {sale.nfse.accessKey}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <Printer className="h-4 w-4" />
            Imprimir Cupom
          </button>
        </div>
      </div>
    </div>
  );
};
