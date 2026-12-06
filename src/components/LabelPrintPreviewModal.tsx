import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  LayoutGrid,
  Printer,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BarcodeStandardPreference } from '../lib/barcode';
import { formatCurrency } from '../lib/format';
import { LabelQueueItem, StoreSettings } from '../types/pos';
import { BarcodeSvg } from './BarcodeSvg';

export type LabelPreviewViewMode = 'sheet' | 'single';

interface LabelPrintPreviewModalProps {
  open: boolean;
  initialViewMode?: LabelPreviewViewMode;
  initialItemIndex?: number;
  onClose: () => void;
  queue: LabelQueueItem[];
  expandedLabels: Array<LabelQueueItem & { instanceKey: string }>;
  settings: StoreSettings;
  layoutMode: 'a4-grid' | 'thermal-roll';
  a4Columns: 2 | 3 | 4;
  thermalSize: '40x25' | '50x30' | '60x40' | '80x40';
  barcodePref: BarcodeStandardPreference;
  showStoreName: boolean;
  showProductName: boolean;
  showVariant: boolean;
  showPrice: boolean;
  showCutBorder: boolean;
}

const ZOOM_LEVELS = [0.85, 1, 1.25] as const;

export const LabelPrintPreviewModal: React.FC<LabelPrintPreviewModalProps> = ({
  open,
  initialViewMode = 'sheet',
  initialItemIndex = 0,
  onClose,
  queue,
  expandedLabels,
  settings,
  layoutMode,
  a4Columns,
  thermalSize,
  barcodePref,
  showStoreName,
  showProductName,
  showVariant,
  showPrice,
  showCutBorder,
}) => {
  const [viewMode, setViewMode] = useState<LabelPreviewViewMode>(initialViewMode);
  const [selectedQueueIdx, setSelectedQueueIdx] = useState(initialItemIndex);
  const [zoom, setZoom] = useState<(typeof ZOOM_LEVELS)[number]>(1);

  useEffect(() => {
    if (!open) return;
    setViewMode(initialViewMode);
    setSelectedQueueIdx(Math.min(Math.max(0, initialItemIndex), Math.max(0, queue.length - 1)));
    setZoom(1);
  }, [open, initialViewMode, initialItemIndex, queue.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const thermalDimensions = useMemo(() => {
    switch (thermalSize) {
      case '40x25':
        return {
          labelText: '40 × 25 mm',
          widthClass: 'w-[152px]',
          singleWidthClass: 'w-[228px]',
          barcodeHeight: 28,
          barcodeWidth: 1.15,
        };
      case '50x30':
        return {
          labelText: '50 × 30 mm',
          widthClass: 'w-[190px]',
          singleWidthClass: 'w-[260px]',
          barcodeHeight: 34,
          barcodeWidth: 1.35,
        };
      case '60x40':
        return {
          labelText: '60 × 40 mm',
          widthClass: 'w-[228px]',
          singleWidthClass: 'w-[290px]',
          barcodeHeight: 42,
          barcodeWidth: 1.5,
        };
      case '80x40':
        return {
          labelText: '80 × 40 mm',
          widthClass: 'w-[300px]',
          singleWidthClass: 'w-[340px]',
          barcodeHeight: 46,
          barcodeWidth: 1.75,
        };
    }
  }, [thermalSize]);

  const formatSummary = useMemo(() => {
    if (layoutMode === 'thermal-roll') {
      return `Bobina Térmica · ${thermalDimensions.labelText}`;
    }
    const approxSize =
      a4Columns === 2 ? '~95 mm larg.' : a4Columns === 3 ? '~63 mm larg.' : '~47 mm larg.';
    return `Folha A4 (210 × 297 mm) · ${a4Columns} colunas (${approxSize})`;
  }, [layoutMode, thermalDimensions.labelText, a4Columns]);

  const barcodeStandardLabel =
    barcodePref === 'auto'
      ? 'Automático (EAN-13 / Code 128)'
      : barcodePref === 'EAN13'
      ? 'EAN-13'
      : 'Code 128';

  if (!open) return null;

  const safeIdx = Math.min(Math.max(0, selectedQueueIdx), Math.max(0, queue.length - 1));
  const selectedItem = queue[safeIdx];

  const renderLabelCard = (
    item: LabelQueueItem,
    key: string,
    options?: { enlarged?: boolean }
  ) => {
    const enlarged = options?.enlarged ?? false;
    return (
      <div
        key={key}
        className={`label-print-card flex flex-col justify-between bg-white text-center text-slate-950 ${
          showCutBorder ? 'border border-dashed border-slate-300' : 'border border-slate-200/70 print:border-0'
        } ${
          enlarged
            ? layoutMode === 'thermal-roll'
              ? `${thermalDimensions.singleWidthClass} p-4 shadow-sm`
              : `${a4Columns === 2 ? 'w-[300px]' : a4Columns === 3 ? 'w-[248px]' : 'w-[210px]'} p-4 shadow-sm`
            : `${layoutMode === 'thermal-roll' ? thermalDimensions.widthClass : 'w-full'} p-2.5`
        }`}
      >
        <div className="space-y-0.5">
          {showStoreName && (
            <div
              className={`truncate font-bold uppercase tracking-wider text-slate-600 ${
                enlarged ? 'text-[10px]' : 'text-[9px]'
              }`}
            >
              {settings.storeName}
            </div>
          )}
          {showProductName && (
            <div
              className={`line-clamp-2 font-semibold leading-tight text-slate-950 ${
                enlarged ? 'text-xs' : 'text-[11px]'
              }`}
            >
              {item.name}
            </div>
          )}
          {showVariant && item.variant && (
            <div className={`truncate text-slate-600 ${enlarged ? 'text-[11px]' : 'text-[10px]'}`}>
              {item.variant}
            </div>
          )}
        </div>

        <div className={enlarged ? 'my-2' : 'my-1'}>
          <BarcodeSvg
            value={item.sku}
            preference={barcodePref}
            height={
              enlarged
                ? layoutMode === 'thermal-roll'
                  ? thermalDimensions.barcodeHeight + 10
                  : 46
                : layoutMode === 'thermal-roll'
                ? thermalDimensions.barcodeHeight
                : a4Columns === 4
                ? 30
                : 38
            }
            width={
              enlarged
                ? 1.7
                : layoutMode === 'thermal-roll'
                ? thermalDimensions.barcodeWidth
                : a4Columns === 4
                ? 1.2
                : 1.45
            }
            fontSize={enlarged ? 11 : 10}
          />
        </div>

        {showPrice && (
          <div
            className={`font-mono font-bold tabular-nums text-slate-950 ${
              enlarged ? 'text-base' : 'text-sm'
            }`}
          >
            {formatCurrency(item.price)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 print:static print:block print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="label-preview-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none dark:border-slate-800 dark:bg-slate-900">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 print:hidden dark:border-slate-800">
          <div className="min-w-0">
            <h2
              id="label-preview-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Pré-visualização de Impressão
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              <span>{formatSummary}</span>
              <span aria-hidden="true">·</span>
              <span>{expandedLabels.length} etiqueta(s) no lote</span>
              <span aria-hidden="true">·</span>
              <span>Código {barcodeStandardLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar pré-visualização"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preview Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-2.5 print:hidden dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('sheet')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'sheet'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Folha / Bobina Completa
            </button>
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'single'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Etiqueta Individual
            </button>
          </div>

          <div className="flex items-center gap-2">
            {viewMode === 'single' && queue.length > 1 && (
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setSelectedQueueIdx((i) => Math.max(0, i - 1))}
                  disabled={safeIdx === 0}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                  aria-label="Etiqueta anterior"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
                  {safeIdx + 1} / {queue.length}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedQueueIdx((i) => Math.min(queue.length - 1, i + 1))}
                  disabled={safeIdx >= queue.length - 1}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                  aria-label="Próxima etiqueta"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 text-xs dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => {
                  const idx = ZOOM_LEVELS.indexOf(zoom);
                  if (idx > 0) setZoom(ZOOM_LEVELS[idx - 1]);
                }}
                disabled={zoom === ZOOM_LEVELS[0]}
                className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Reduzir zoom"
                title="Reduzir zoom"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-11 text-center font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => {
                  const idx = ZOOM_LEVELS.indexOf(zoom);
                  if (idx < ZOOM_LEVELS.length - 1) setZoom(ZOOM_LEVELS[idx + 1]);
                }}
                disabled={zoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
                className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Aumentar zoom"
                title="Aumentar zoom"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Paper Preview Area */}
        <div className="flex-1 overflow-auto bg-slate-200/75 p-6 print:overflow-visible print:bg-white print:p-0 dark:bg-slate-950">
          {/* Individual Label Focused Inspection (Screen Only) */}
          {viewMode === 'single' && selectedItem && (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 print:hidden">
              <div
                style={{
                  transform: zoom !== 1 ? `scale(${zoom})` : undefined,
                  transformOrigin: 'center center',
                }}
                className="transition-transform duration-150"
              >
                {renderLabelCard(selectedItem, `single-${selectedItem.id}`, { enlarged: true })}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                <span className="font-mono">{selectedItem.sku}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedItem.quantity} cópia(s) na fila</span>
                <span aria-hidden="true">·</span>
                <span>
                  {layoutMode === 'thermal-roll'
                    ? `Etiqueta térmica ${thermalDimensions.labelText}`
                    : `Grade A4 (${a4Columns} colunas)`}
                </span>
              </div>
            </div>
          )}

          {/* Full Printable Sheet / Thermal Roll */}
          <div
            style={{
              transform: zoom !== 1 ? `scale(${zoom})` : undefined,
              transformOrigin: 'top center',
            }}
            className="transition-transform duration-150 print:!transform-none"
          >
            <div
              id="printable-labels"
              className={
                layoutMode === 'a4-grid'
                  ? `${
                      viewMode === 'single' ? 'hidden print:grid' : 'grid'
                    } mx-auto w-full max-w-[794px] gap-2.5 border border-slate-300 bg-white p-6 shadow-md print:max-w-none print:border-0 print:p-0 print:shadow-none ${
                      a4Columns === 2
                        ? 'grid-cols-2'
                        : a4Columns === 3
                        ? 'grid-cols-2 sm:grid-cols-3'
                        : 'grid-cols-2 sm:grid-cols-4'
                    }`
                  : `${
                      viewMode === 'single' ? 'hidden print:flex' : 'flex'
                    } mx-auto w-fit min-w-[240px] flex-col items-center gap-3 border border-slate-300 bg-white p-5 shadow-md print:w-full print:border-0 print:p-0 print:shadow-none`
              }
            >
              {expandedLabels.map((lbl) => renderLabelCard(lbl, lbl.instanceKey))}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 print:hidden dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Confira o alinhamento, preço e legibilidade do código antes de confirmar na impressora.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Voltar para Ajustes
            </button>
            <button
              type="button"
              disabled={expandedLabels.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <Printer className="h-4 w-4" />
              Enviar para Impressora ({expandedLabels.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
