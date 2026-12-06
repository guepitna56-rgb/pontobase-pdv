import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Camera,
  CheckCircle2,
  Eye,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BarcodeStandardPreference, generateValidEan13 } from '../lib/barcode';
import { createId, formatCurrency, playTone } from '../lib/format';
import { LabelQueueItem, Product, ProductUnit, StoreSettings } from '../types/pos';
import { BarcodeSvg } from './BarcodeSvg';
import { LabelPreviewViewMode, LabelPrintPreviewModal } from './LabelPrintPreviewModal';

interface LabelsViewProps {
  products: Product[];
  settings: StoreSettings;
  queue: LabelQueueItem[];
  onChangeQueue: React.Dispatch<React.SetStateAction<LabelQueueItem[]>>;
  initialNotice?: string | null;
  onClearInitialNotice?: () => void;
  onSaveProduct: (product: Product) => void;
}

type PrintLayoutMode = 'a4-grid' | 'thermal-roll';
type ThermalSize = '40x25' | '50x30' | '60x40' | '80x40';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
}

export const LabelsView: React.FC<LabelsViewProps> = ({
  products,
  settings,
  queue,
  onChangeQueue,
  initialNotice,
  onClearInitialNotice,
  onSaveProduct,
}) => {
  const [scanInput, setScanInput] = useState('');
  const [continuousScan, setContinuousScan] = useState(true);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'info' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!initialNotice) return;
    notify('ok', initialNotice);
    onClearInitialNotice?.();
  }, [initialNotice, onClearInitialNotice]);

  // Unregistered scanned code quick-create state
  const [unregisteredSku, setUnregisteredSku] = useState<string | null>(null);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('Geral');
  const [newProdVariant, setNewProdVariant] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdQty, setNewProdQty] = useState('1');

  // Custom / ad-hoc label modal
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customSku, setCustomSku] = useState('');
  const [customName, setCustomName] = useState('');
  const [customVariant, setCustomVariant] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [alsoSaveToCatalog, setAlsoSaveToCatalog] = useState(true);

  // Camera scanner state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Label design & print layout options
  const [layoutMode, setLayoutMode] = useState<PrintLayoutMode>('a4-grid');
  const [a4Columns, setA4Columns] = useState<2 | 3 | 4>(3);
  const [thermalSize, setThermalSize] = useState<ThermalSize>('50x30');
  const [barcodePref, setBarcodePref] = useState<BarcodeStandardPreference>('auto');
  const [showStoreName, setShowStoreName] = useState(true);
  const [showProductName, setShowProductName] = useState(true);
  const [showVariant, setShowVariant] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showCutBorder, setShowCutBorder] = useState(true);

  // Print preview modal state
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewViewMode, setPreviewViewMode] = useState<LabelPreviewViewMode>('sheet');
  const [previewItemIndex, setPreviewItemIndex] = useState(0);

  const openPrintPreview = (mode: LabelPreviewViewMode, itemIndex = 0) => {
    setPreviewViewMode(mode);
    setPreviewItemIndex(itemIndex);
    setPreviewModalOpen(true);
  };

  const scanInputRef = useRef<HTMLInputElement>(null);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return activeProducts.slice(0, 24);
    return activeProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.variant.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [activeProducts, catalogSearch]);

  const totalLabelsCount = useMemo(
    () => queue.reduce((sum, item) => sum + item.quantity, 0),
    [queue]
  );

  const notify = (type: 'ok' | 'info' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  };

  const addProductToQueue = (product: Product, qtyToAdd = 1) => {
    const effectiveSku = product.sku.trim() || generateValidEan13('789');
    if (!product.sku.trim()) {
      onSaveProduct({
        ...product,
        sku: effectiveSku,
        updatedAt: new Date().toISOString(),
      });
    }

    onChangeQueue((prev) => {
      const existing = prev.find(
        (item) => item.productId === product.id || item.sku.toLowerCase() === effectiveSku.toLowerCase()
      );
      if (existing) {
        return prev.map((item) =>
          item.id === existing.id
            ? { ...item, quantity: item.quantity + qtyToAdd }
            : item
        );
      }
      return [
        ...prev,
        {
          id: createId('lbl'),
          productId: product.id,
          sku: effectiveSku,
          name: product.name,
          variant: product.variant,
          price: product.price,
          quantity: qtyToAdd,
        },
      ];
    });
  };

  const handleScannedCode = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;

    const match = products.find((p) => p.sku.trim().toLowerCase() === code.toLowerCase());
    if (match) {
      playTone('scan', settings.soundEnabled);
      addProductToQueue(match, 1);
      setUnregisteredSku(null);
      notify('ok', `Leitura confirmada: "${match.name}" (${match.sku}) adicionado à fila.`);
    } else {
      playTone('error', settings.soundEnabled);
      setUnregisteredSku(code);
      setNewProdName('');
      setNewProdCategory('Geral');
      setNewProdVariant('');
      setNewProdPrice('');
      setNewProdQty('1');
      notify('info', `Código "${code}" não encontrado no catálogo. Preencha abaixo para cadastrar e imprimir.`);
    }
    setScanInput('');
    if (continuousScan) {
      window.setTimeout(() => scanInputRef.current?.focus(), 30);
    }
  };

  const handleScanFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleScannedCode(scanInput);
  };

  const handleRegisterScannedProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unregisteredSku || !newProdName.trim()) return;
    const price = Math.max(0, parseFloat(newProdPrice.replace(',', '.')) || 0);
    const qty = Math.max(1, parseInt(newProdQty, 10) || 1);

    const newProduct: Product = {
      id: createId('prd'),
      sku: unregisteredSku,
      name: newProdName.trim(),
      category: newProdCategory.trim() || 'Geral',
      variant: newProdVariant.trim(),
      unit: 'UN' as ProductUnit,
      price: Number(price.toFixed(2)),
      cost: 0,
      stock: qty,
      minStock: 3,
      active: true,
      updatedAt: new Date().toISOString(),
    };

    onSaveProduct(newProduct);
    addProductToQueue(newProduct, qty);
    playTone('success', settings.soundEnabled);
    notify('ok', `"${newProduct.name}" salvo no catálogo e adicionado (${qty} etiqueta(s)).`);
    setUnregisteredSku(null);
    if (continuousScan) {
      window.setTimeout(() => scanInputRef.current?.focus(), 30);
    }
  };

  const handleCreateCustomLabel = (e: React.FormEvent) => {
    e.preventDefault();
    const sku = customSku.trim() || generateValidEan13('789');
    const name = customName.trim();
    if (!name) return;
    const price = Math.max(0, parseFloat(customPrice.replace(',', '.')) || 0);
    const qty = Math.max(1, parseInt(customQty, 10) || 1);

    let productId: string | undefined;
    if (alsoSaveToCatalog) {
      const existing = products.find((p) => p.sku.toLowerCase() === sku.toLowerCase());
      if (existing) {
        productId = existing.id;
      } else {
        const created: Product = {
          id: createId('prd'),
          sku,
          name,
          category: 'Geral',
          variant: customVariant.trim(),
          unit: 'UN',
          price: Number(price.toFixed(2)),
          cost: 0,
          stock: qty,
          minStock: 3,
          active: true,
          updatedAt: new Date().toISOString(),
        };
        onSaveProduct(created);
        productId = created.id;
      }
    }

    onChangeQueue((prev) => [
      ...prev,
      {
        id: createId('lbl'),
        productId,
        sku,
        name,
        variant: customVariant.trim(),
        price: Number(price.toFixed(2)),
        quantity: qty,
      },
    ]);

    playTone('success', settings.soundEnabled);
    setCustomModalOpen(false);
    setCustomSku('');
    setCustomName('');
    setCustomVariant('');
    setCustomPrice('');
    setCustomQty('1');
  };

  const updateQueueQty = (id: string, nextQty: number) => {
    if (nextQty <= 0) {
      onChangeQueue((prev) => prev.filter((item) => item.id !== id));
      return;
    }
    onChangeQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, quantity: nextQty } : item))
    );
  };

  const handleRegenerateSkuForQueueItem = (item: LabelQueueItem) => {
    const newCode = generateValidEan13('789');
    onChangeQueue((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, sku: newCode } : q))
    );
    if (item.productId) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod) {
        onSaveProduct({
          ...prod,
          sku: newCode,
          updatedAt: new Date().toISOString(),
        });
      }
    }
    notify('ok', `Novo código EAN-13 (${newCode}) gerado e vinculado.`);
  };

  const handleLoadFromStock = () => {
    const withStock = activeProducts.filter((p) => p.stock > 0);
    if (withStock.length === 0) {
      notify('err', 'Nenhum produto ativo com estoque maior que zero.');
      return;
    }
    const items: LabelQueueItem[] = withStock.map((p) => ({
      id: createId('lbl'),
      productId: p.id,
      sku: p.sku.trim() || generateValidEan13('789'),
      name: p.name,
      variant: p.variant,
      price: p.price,
      quantity: Math.max(1, Math.min(200, Math.round(p.stock))),
    }));
    onChangeQueue(items);
    notify('ok', `${withStock.length} produto(s) carregados conforme saldo de estoque.`);
  };

  // Optional Camera BarcodeDetector lifecycle
  useEffect(() => {
    if (!cameraOpen) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let rafId = 0;

    const startCamera = async () => {
      setCameraError(null);
      const win = window as unknown as {
        BarcodeDetector?: new (opts?: { formats: string[] }) => BarcodeDetectorLike;
      };

      if (!win.BarcodeDetector) {
        setCameraError(
          'Seu navegador não suporta leitura via câmera (BarcodeDetector). Use o leitor USB/Bluetooth normalmente no campo acima.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new win.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'code_128', 'upc_a', 'upc_e', 'code_39'],
        });

        let lastScanned = '';
        let lastScanTime = 0;

        const scanLoop = async () => {
          if (cancelled || !videoRef.current) return;
          if (videoRef.current.readyState >= 2) {
            try {
              const detected = await detector.detect(videoRef.current);
              if (detected.length > 0 && detected[0].rawValue) {
                const code = detected[0].rawValue;
                const now = Date.now();
                if (code !== lastScanned || now - lastScanTime > 1800) {
                  lastScanned = code;
                  lastScanTime = now;
                  handleScannedCode(code);
                }
              }
            } catch {
              // Ignore single frame detection error
            }
          }
          rafId = requestAnimationFrame(scanLoop);
        };
        rafId = requestAnimationFrame(scanLoop);
      } catch {
        setCameraError('Não foi possível acessar a câmera do dispositivo.');
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraOpen]);

  // Flatten queue into individual printable labels
  const expandedLabels = useMemo(() => {
    const list: Array<LabelQueueItem & { instanceKey: string }> = [];
    queue.forEach((item) => {
      const count = Math.max(1, Math.min(300, item.quantity));
      for (let i = 0; i < count; i++) {
        list.push({ ...item, instanceKey: `${item.id}-${i}` });
      }
    });
    return list;
  }, [queue]);

  const thermalDimensions = useMemo(() => {
    switch (thermalSize) {
      case '40x25':
        return { widthClass: 'w-[152px]', barcodeHeight: 28, barcodeWidth: 1.15 };
      case '50x30':
        return { widthClass: 'w-[190px]', barcodeHeight: 34, barcodeWidth: 1.35 };
      case '60x40':
        return { widthClass: 'w-[228px]', barcodeHeight: 42, barcodeWidth: 1.5 };
      case '80x40':
        return { widthClass: 'w-[300px]', barcodeHeight: 46, barcodeWidth: 1.75 };
    }
  }, [thermalSize]);

  return (
    <div className="space-y-4">
      {/* Header & Scanner Connection Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Criador de Etiquetas &amp; Leitor de Código de Barras
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bipe com o leitor USB/Bluetooth para adicionar itens à fila, cadastrar códigos novos e imprimir etiquetas compatíveis com o PDV
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={continuousScan}
                onChange={(e) => setContinuousScan(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
              />
              Leitor contínuo
            </label>

            <button
              type="button"
              onClick={() => setCameraOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                cameraOpen
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              {cameraOpen ? 'Fechar Câmera' : 'Ler com Câmera'}
            </button>

            <button
              type="button"
              onClick={() => {
                setCustomSku(generateValidEan13('789'));
                setCustomModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap dark:bg-slate-100 dark:text-slate-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova Etiqueta
            </button>
          </div>
        </div>

        {/* Scanner Input */}
        <form onSubmit={handleScanFormSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Barcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={scanInputRef}
              type="text"
              autoFocus
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Clique aqui e bipe o código de barras com o leitor (ou digite e pressione Enter)..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            Ler / Buscar Código
          </button>
        </form>

        {/* Camera Scanner Panel */}
        {cameraOpen && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            {cameraError ? (
              <p className="text-xs text-amber-700 dark:text-amber-300">{cameraError}</p>
            ) : (
              <div className="flex flex-col items-center gap-2 sm:flex-row">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="h-36 w-full max-w-xs rounded-lg border border-slate-300 bg-black object-cover dark:border-slate-700"
                />
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Aponte o código de barras para a câmera. Quando reconhecido, o item será adicionado automaticamente à fila de etiquetas.
                </div>
              </div>
            )}
          </div>
        )}

        {/* Inline Feedback */}
        {feedback && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              feedback.type === 'err'
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
                : feedback.type === 'info'
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Quick Register Unknown Scanned Barcode */}
        {unregisteredSku && (
          <form
            onSubmit={handleRegisterScannedProduct}
            className="mt-3 rounded-lg border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Cadastrar código bipado <span className="font-mono">{unregisteredSku}</span> no catálogo e imprimir etiqueta
              </div>
              <button
                type="button"
                onClick={() => setUnregisteredSku(null)}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label="Fechar cadastro rápido"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              <input
                type="text"
                required
                autoFocus
                placeholder="Nome do produto *"
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                className="lg:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                placeholder="Categoria"
                value={newProdCategory}
                onChange={(e) => setNewProdCategory(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                placeholder="Variação (M, 350ml...)"
                value={newProdVariant}
                onChange={(e) => setNewProdVariant(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                required
                placeholder="Preço (R$)"
                value={newProdPrice}
                onChange={(e) => setNewProdPrice(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="1"
                  required
                  title="Quantidade de etiquetas"
                  value={newProdQty}
                  onChange={(e) => setNewProdQty(e.target.value)}
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap dark:bg-slate-100 dark:text-slate-900"
                >
                  Salvar &amp; Add
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Main Split: Left Catalog & Queue, Right Preview & Print Settings */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Catalog Picker + Queue */}
        <div className="space-y-4 xl:col-span-5">
          {/* Print Queue */}
          <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Fila de Impressão
                </h2>
                <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {queue.length} modelo(s) · {totalLabelsCount} etiqueta(s) no total
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadFromStock}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Carregar por Estoque
                </button>
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChangeQueue([])}
                    className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>

            {queue.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Bipe um código acima ou selecione produtos do catálogo abaixo para montar sua folha de etiquetas.
              </div>
            ) : (
              <div className="max-h-[300px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {queue.map((item, idx) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                        {item.variant ? ` · ${item.variant}` : ''}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{item.sku}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatCurrency(item.price)}</span>
                        <button
                          type="button"
                          onClick={() => handleRegenerateSkuForQueueItem(item)}
                          title="Gerar novo EAN-13 válido"
                          className="inline-flex items-center gap-1 text-[10px] text-slate-500 underline hover:text-slate-900 dark:hover:text-slate-100"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          Novo EAN
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openPrintPreview('single', idx)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        title={`Pré-visualizar etiqueta de ${item.name}`}
                        aria-label={`Pré-visualizar etiqueta de ${item.name}`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => updateQueueQty(item.id, item.quantity - 1)}
                          className="px-2 py-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          aria-label="Diminuir etiquetas"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={300}
                          value={item.quantity}
                          onChange={(e) =>
                            updateQueueQty(item.id, Math.max(1, parseInt(e.target.value, 10) || 1))
                          }
                          aria-label="Quantidade de etiquetas"
                          className="w-11 bg-transparent text-center font-mono text-xs font-semibold tabular-nums text-slate-900 focus:outline-none dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => updateQueueQty(item.id, item.quantity + 1)}
                          className="px-2 py-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          aria-label="Aumentar etiquetas"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateQueueQty(item.id, 0)}
                        className="rounded p-1 text-slate-400 hover:text-red-600"
                        aria-label="Remover da fila"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Catalog Picker */}
          <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Selecionar do Catálogo
              </h2>
              <div className="relative mt-2.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Filtrar produtos cadastrados..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="max-h-[320px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {filteredCatalog.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  Nenhum produto encontrado no catálogo.
                </p>
              ) : (
                filteredCatalog.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {prod.name}
                        {prod.variant ? ` · ${prod.variant}` : ''}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {prod.sku || 'Sem código (gera EAN-13)'} · {formatCurrency(prod.price)} · Est. {prod.stock}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addProductToQueue(prod, 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Plus className="h-3 w-3" />
                      Etiqueta
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right: Layout Settings + Live Printable Preview */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white xl:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          {/* Toolbar & Layout Controls */}
          <div className="space-y-3 border-b border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Pré-visualização &amp; Formato de Impressão
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Barras vetoriais de alto contraste para leitura imediata pelo leitor do PDV
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={expandedLabels.length === 0}
                  onClick={() => openPrintPreview('single', 0)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Pré-visualizar
                </button>
                <button
                  type="button"
                  disabled={expandedLabels.length === 0}
                  onClick={() => openPrintPreview('sheet', 0)}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir Etiquetas ({expandedLabels.length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {/* Format selector */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setLayoutMode('a4-grid')}
                  className={`rounded-md px-3 py-1 font-medium ${
                    layoutMode === 'a4-grid'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Folha A4 (Grade)
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutMode('thermal-roll')}
                  className={`rounded-md px-3 py-1 font-medium ${
                    layoutMode === 'thermal-roll'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Bobina Térmica
                </button>
              </div>

              {layoutMode === 'a4-grid' ? (
                <select
                  value={a4Columns}
                  onChange={(e) => setA4Columns(Number(e.target.value) as 2 | 3 | 4)}
                  aria-label="Colunas por folha A4"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value={2}>2 colunas (grande)</option>
                  <option value={3}>3 colunas (padrão)</option>
                  <option value={4}>4 colunas (compacta)</option>
                </select>
              ) : (
                <select
                  value={thermalSize}
                  onChange={(e) => setThermalSize(e.target.value as ThermalSize)}
                  aria-label="Tamanho da etiqueta térmica"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="40x25">40 × 25 mm</option>
                  <option value="50x30">50 × 30 mm</option>
                  <option value="60x40">60 × 40 mm</option>
                  <option value="80x40">80 × 40 mm</option>
                </select>
              )}

              <select
                value={barcodePref}
                onChange={(e) => setBarcodePref(e.target.value as BarcodeStandardPreference)}
                aria-label="Padrão de código de barras"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="auto">Padrão: Automático (EAN-13 / Code 128)</option>
                <option value="EAN13">Forçar EAN-13 (numérico)</option>
                <option value="CODE128">Forçar Code 128 (alfanumérico)</option>
              </select>
            </div>

            {/* Content Toggles */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showStoreName}
                  onChange={(e) => setShowStoreName(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-slate-900"
                />
                Nome da loja
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showProductName}
                  onChange={(e) => setShowProductName(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-slate-900"
                />
                Nome do produto
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showVariant}
                  onChange={(e) => setShowVariant(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-slate-900"
                />
                Variação
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showPrice}
                  onChange={(e) => setShowPrice(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-slate-900"
                />
                Preço
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showCutBorder}
                  onChange={(e) => setShowCutBorder(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-slate-900"
                />
                Borda de corte
              </label>
            </div>
          </div>

          {/* Printable Preview Sheet */}
          <div className="flex-1 overflow-y-auto bg-slate-100 p-5 dark:bg-slate-950">
            {expandedLabels.length === 0 ? (
              <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/50">
                <Barcode className="h-9 w-9 text-slate-400" />
                <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Nenhuma etiqueta na pré-visualização
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Bipe um produto com seu leitor ou adicione itens pela lista ao lado para visualizar e imprimir as etiquetas.
                </p>
              </div>
            ) : (
              <div
                id={previewModalOpen ? undefined : 'printable-labels'}
                className={
                  layoutMode === 'a4-grid'
                    ? `mx-auto grid gap-2.5 bg-white p-4 shadow-sm ${
                        a4Columns === 2
                          ? 'grid-cols-2'
                          : a4Columns === 3
                          ? 'grid-cols-2 sm:grid-cols-3'
                          : 'grid-cols-2 sm:grid-cols-4'
                      }`
                    : 'mx-auto flex flex-col items-center gap-3 bg-white p-4 shadow-sm max-w-md'
                }
              >
                {expandedLabels.map((lbl) => (
                  <div
                    key={lbl.instanceKey}
                    className={`label-print-card flex flex-col justify-between bg-white p-2.5 text-center text-slate-950 ${
                      showCutBorder ? 'border border-dashed border-slate-300' : ''
                    } ${layoutMode === 'thermal-roll' ? thermalDimensions.widthClass : 'w-full'}`}
                  >
                    <div className="space-y-0.5">
                      {showStoreName && (
                        <div className="truncate text-[9px] font-bold uppercase tracking-wider text-slate-600">
                          {settings.storeName}
                        </div>
                      )}
                      {showProductName && (
                        <div className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-950">
                          {lbl.name}
                        </div>
                      )}
                      {showVariant && lbl.variant && (
                        <div className="truncate text-[10px] text-slate-600">
                          {lbl.variant}
                        </div>
                      )}
                    </div>

                    <div className="my-1">
                      <BarcodeSvg
                        value={lbl.sku}
                        preference={barcodePref}
                        height={layoutMode === 'thermal-roll' ? thermalDimensions.barcodeHeight : a4Columns === 4 ? 30 : 38}
                        width={layoutMode === 'thermal-roll' ? thermalDimensions.barcodeWidth : a4Columns === 4 ? 1.2 : 1.45}
                        fontSize={10}
                      />
                    </div>

                    {showPrice && (
                      <div className="font-mono text-sm font-bold tabular-nums text-slate-950">
                        {formatCurrency(lbl.price)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Custom Label Modal */}
      {customModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateCustomLabel}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Criar Etiqueta Personalizada
              </h2>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Código de barras / SKU
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    value={customSku}
                    onChange={(e) => setCustomSku(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setCustomSku(generateValidEan13('789'))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Gerar EAN-13
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nome do item *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex: Calça Sarja Slim"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Variação
                  </label>
                  <input
                    type="text"
                    placeholder="M · Azul"
                    value={customVariant}
                    onChange={(e) => setCustomVariant(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Preço (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Qtd etiquetas
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="300"
                    required
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={alsoSaveToCatalog}
                  onChange={(e) => setAlsoSaveToCatalog(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                Salvar também no catálogo de produtos do PDV
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Adicionar à Fila
              </button>
            </div>
          </form>
        </div>
      )}

      <LabelPrintPreviewModal
        open={previewModalOpen}
        initialViewMode={previewViewMode}
        initialItemIndex={previewItemIndex}
        onClose={() => setPreviewModalOpen(false)}
        queue={queue}
        expandedLabels={expandedLabels}
        settings={settings}
        layoutMode={layoutMode}
        a4Columns={a4Columns}
        thermalSize={thermalSize}
        barcodePref={barcodePref}
        showStoreName={showStoreName}
        showProductName={showProductName}
        showVariant={showVariant}
        showPrice={showPrice}
        showCutBorder={showCutBorder}
      />
    </div>
  );
};
