import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ShoppingCart } from 'lucide-react';
import { formatCurrency, PAYMENT_METHOD_LABELS } from '../lib/format';
import { CustomerAccount, PaymentMethod, Product, Sale } from '../types/pos';

interface DashboardViewProps {
  sales: Sale[];
  products: Product[];
  customers: CustomerAccount[];
  isDark: boolean;
  onNavigatePos: () => void;
}

type PeriodDays = 7 | 14 | 30;
type ProfitMetric = 'profit_vs_revenue' | 'margin_pct';

interface ProductAnalyticsRow {
  name: string;
  shortName: string;
  sku: string;
  qty: number;
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number;
  hasCost: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  sales,
  products,
  customers,
  isDark,
  onNavigatePos,
}) => {
  const [days, setDays] = useState<PeriodDays>(14);
  const [topMetric, setTopMetric] = useState<'qty' | 'revenue'>('qty');
  const [profitMetric, setProfitMetric] = useState<ProfitMetric>('profit_vs_revenue');

  const validSales = useMemo(
    () => sales.filter((s) => s.status === 'concluida'),
    [sales]
  );

  const productLookups = useMemo(() => {
    const byId = new Map<string, Product>();
    const bySku = new Map<string, Product>();
    products.forEach((p) => {
      byId.set(p.id, p);
      if (p.sku.trim()) {
        bySku.set(p.sku.trim().toLowerCase(), p);
      }
    });
    return { byId, bySku };
  }, [products]);

  const periodData = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startDate = new Date(todayStart);
    startDate.setDate(startDate.getDate() - (days - 1));
    const startMs = startDate.getTime();

    const filtered = validSales.filter((s) => new Date(s.createdAt).getTime() >= startMs);

    // Build continuous daily buckets
    const dayMap = new Map<
      string,
      { key: string; label: string; total: number; count: number }
    >();

    for (let i = 0; i < days; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      dayMap.set(key, {
        key,
        label: `${day}/${m}`,
        total: 0,
        count: 0,
      });
    }

    const productAgg = new Map<
      string,
      { name: string; sku: string; qty: number; revenue: number; cost: number; hasCost: boolean }
    >();

    const paymentAgg: Record<PaymentMethod, number> = {
      dinheiro: 0,
      pix: 0,
      debito: 0,
      credito: 0,
      conta: 0,
      outro: 0,
    };

    let totalRevenue = 0;
    let totalCost = 0;
    let totalItems = 0;
    let hasMissingCostItems = false;

    filtered.forEach((sale) => {
      totalRevenue += sale.total;
      const d = new Date(sale.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const bucket = dayMap.get(key);
      if (bucket) {
        bucket.total = Number((bucket.total + sale.total).toFixed(2));
        bucket.count += 1;
      }

      sale.payments.forEach((p) => {
        paymentAgg[p.method] = Number((paymentAgg[p.method] + p.amount).toFixed(2));
      });

      const saleScale = sale.subtotal > 0 ? Math.max(0, sale.total / sale.subtotal) : 1;

      sale.items.forEach((item) => {
        totalItems += item.quantity;
        const itemGross = item.unitPrice * item.quantity - item.discount;
        const itemRevenue = Number((itemGross * saleScale).toFixed(2));
        const matched =
          productLookups.byId.get(item.productId) ??
          (item.sku.trim() ? productLookups.bySku.get(item.sku.trim().toLowerCase()) : undefined);
        const unitCost = matched ? Math.max(0, matched.cost) : 0;
        const itemCost = Number((unitCost * item.quantity).toFixed(2));
        const itemHasCost = matched !== undefined && matched.cost > 0;

        if (!itemHasCost) {
          hasMissingCostItems = true;
        }
        totalCost += itemCost;

        const aggKey = `${item.productId}::${item.name}`;
        const existing = productAgg.get(aggKey) ?? {
          name: item.variant ? `${item.name} (${item.variant})` : item.name,
          sku: item.sku,
          qty: 0,
          revenue: 0,
          cost: 0,
          hasCost: itemHasCost,
        };
        existing.qty = Number((existing.qty + item.quantity).toFixed(3));
        existing.revenue = Number((existing.revenue + itemRevenue).toFixed(2));
        existing.cost = Number((existing.cost + itemCost).toFixed(2));
        existing.hasCost = existing.hasCost || itemHasCost;
        productAgg.set(aggKey, existing);
      });
    });

    const dailySeries = Array.from(dayMap.values());

    const enrichedProducts: ProductAnalyticsRow[] = Array.from(productAgg.values()).map((item) => {
      const profit = Number((item.revenue - item.cost).toFixed(2));
      const marginPct =
        item.revenue > 0 ? Number(((profit / item.revenue) * 100).toFixed(1)) : 0;
      return {
        ...item,
        profit,
        marginPct,
        shortName: item.name.length > 22 ? `${item.name.slice(0, 20)}...` : item.name,
      };
    });

    const topProducts = [...enrichedProducts]
      .sort((a, b) => (topMetric === 'qty' ? b.qty - a.qty : b.revenue - a.revenue))
      .slice(0, 8);

    const profitProducts = [...enrichedProducts]
      .sort((a, b) =>
        profitMetric === 'profit_vs_revenue' ? b.profit - a.profit : b.marginPct - a.marginPct
      )
      .slice(0, 8);

    const topProfitContributors = [...enrichedProducts]
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 5);

    const totalCostRounded = Number(totalCost.toFixed(2));
    const totalProfit = Number((totalRevenue - totalCostRounded).toFixed(2));
    const avgMarginPct =
      totalRevenue > 0 ? Number(((totalProfit / totalRevenue) * 100).toFixed(1)) : 0;

    const ticketAvg = filtered.length > 0 ? totalRevenue / filtered.length : 0;

    return {
      salesCount: filtered.length,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      totalCost: totalCostRounded,
      totalProfit,
      avgMarginPct,
      hasMissingCostItems,
      totalItems,
      ticketAvg,
      dailySeries,
      topProducts,
      profitProducts,
      topProfitContributors,
      paymentAgg,
    };
  }, [validSales, days, topMetric, profitMetric, productLookups]);

  const totalOpenAccounts = useMemo(
    () => customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0),
    [customers]
  );

  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisStroke = isDark ? '#94A3B8' : '#64748B';
  const areaStroke = isDark ? '#10B981' : '#0F172A';
  const barFill = isDark ? '#10B981' : '#0F172A';
  const revenueCompareFill = isDark ? '#475569' : '#CBD5E1';
  const tooltipBg = isDark ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = isDark ? '#334155' : '#E2E8F0';
  const tooltipText = isDark ? '#F8FAFC' : '#0F172A';

  return (
    <div className="space-y-4">
      {/* Header & Period Switcher */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Dashboard de Vendas
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Desempenho diário, produtos mais vendidos, margem de lucro e recebimentos da loja
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto dark:bg-slate-800">
          {([7, 14, 30] as PeriodDays[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                days === d
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Últimos {d} dias
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Total Vendido ({days}d)
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(periodData.totalRevenue)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
            Ticket médio: {formatCurrency(periodData.ticketAvg)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Lucro Bruto Estimado ({days}d)
          </div>
          <div
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              periodData.totalProfit < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatCurrency(periodData.totalProfit)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
            Margem média: {periodData.avgMarginPct}% · {periodData.salesCount} venda(s)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Recebido via PIX / Cartões ({days}d)
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(
              periodData.paymentAgg.pix +
                periodData.paymentAgg.debito +
                periodData.paymentAgg.credito
            )}
          </div>
          <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
            Dinheiro: {formatCurrency(periodData.paymentAgg.dinheiro)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Contas na Loja em Aberto
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatCurrency(totalOpenAccounts)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
            {customers.filter((c) => c.balance > 0).length} cliente(s) com saldo
          </div>
        </div>
      </div>

      {validSales.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
          <BarChart3 className="h-9 w-9 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Ainda não há vendas para exibir nos gráficos
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Assim que as primeiras vendas forem finalizadas no PDV, os gráficos de faturamento diário, produtos mais vendidos e margem de lucro serão atualizados automaticamente.
          </p>
          <button
            type="button"
            onClick={onNavigatePos}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Ir para Frente de Caixa
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Chart 1: Total de Vendas por Dia */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Total de Vendas por Dia
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Evolução diária do faturamento nos últimos {days} dias
                </p>
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                {formatCurrency(periodData.totalRevenue)}
              </span>
            </div>

            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={periodData.dailySeries}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={areaStroke} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={areaStroke} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke={axisStroke}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke={axisStroke}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `R$ ${(v / 1000).toFixed(1)}k` : `R$ ${v}`
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: tooltipText,
                    }}
                    formatter={(value: unknown) => [formatCurrency(Number(value) || 0), 'Vendas']}
                    labelFormatter={(label: unknown, payload) => {
                      const count = payload?.[0]?.payload?.count ?? 0;
                      return `${String(label)} · ${count} venda(s)`;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke={areaStroke}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#salesAreaGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Chart 2: Produtos Mais Vendidos */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Produtos Mais Vendidos
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ranking dos itens no período
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setTopMetric('qty')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    topMetric === 'qty'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Qtd
                </button>
                <button
                  type="button"
                  onClick={() => setTopMetric('revenue')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    topMetric === 'revenue'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Valor
                </button>
              </div>
            </div>

            {periodData.topProducts.length === 0 ? (
              <div className="flex h-[300px] items-center justify-center text-xs text-slate-400">
                Nenhuma venda registrada nos últimos {days} dias.
              </div>
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={periodData.topProducts}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                    <XAxis
                      type="number"
                      stroke={axisStroke}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v: number) =>
                        topMetric === 'revenue' ? `R$${v}` : String(v)
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      stroke={axisStroke}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={130}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: tooltipText,
                      }}
                      formatter={(value: unknown) => [
                        topMetric === 'revenue'
                          ? formatCurrency(Number(value) || 0)
                          : `${Number(value) || 0} un.`,
                        topMetric === 'revenue' ? 'Faturamento' : 'Quantidade',
                      ]}
                      labelFormatter={(_label, payload) =>
                        String(payload?.[0]?.payload?.name ?? '')
                      }
                    />
                    <Bar dataKey={topMetric === 'qty' ? 'qty' : 'revenue'} radius={[0, 4, 4, 0]}>
                      {periodData.topProducts.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={idx === 0 ? '#10B981' : barFill}
                          fillOpacity={idx === 0 ? 1 : Math.max(0.45, 0.9 - idx * 0.07)}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Chart 3: Margem de Lucro por Produto */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Margem de Lucro por Produto
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Comparação entre faturamento e lucro gerado por item nos últimos {days} dias
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setProfitMetric('profit_vs_revenue')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    profitMetric === 'profit_vs_revenue'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Lucro vs. Faturamento
                </button>
                <button
                  type="button"
                  onClick={() => setProfitMetric('margin_pct')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    profitMetric === 'margin_pct'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Margem (%)
                </button>
              </div>
            </div>

            {periodData.profitProducts.length === 0 ? (
              <div className="flex h-[320px] items-center justify-center text-xs text-slate-400">
                Nenhuma venda registrada nos últimos {days} dias.
              </div>
            ) : (
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={periodData.profitProducts}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                    <XAxis
                      type="number"
                      stroke={axisStroke}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      domain={profitMetric === 'margin_pct' ? [0, 100] : ['auto', 'auto']}
                      tickFormatter={(v: number) =>
                        profitMetric === 'margin_pct' ? `${v}%` : `R$${v}`
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      stroke={axisStroke}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={138}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0].payload as ProductAnalyticsRow | undefined;
                        if (!row) return null;
                        return (
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.name}
                            </div>
                            <div className="mt-1.5 space-y-1 font-mono tabular-nums">
                              <div className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300">
                                <span>Faturamento ({row.qty} un.):</span>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {formatCurrency(row.revenue)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300">
                                <span>Custo total:</span>
                                <span>{formatCurrency(row.cost)}</span>
                              </div>
                              <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1 dark:border-slate-800">
                                <span className="text-slate-600 dark:text-slate-300">Lucro bruto:</span>
                                <span
                                  className={`font-bold ${
                                    row.profit < 0
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {formatCurrency(row.profit)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-slate-600 dark:text-slate-300">Margem:</span>
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                  {row.marginPct}%
                                </span>
                              </div>
                            </div>
                            {!row.hasCost && (
                              <div className="mt-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                                Custo não cadastrado neste item
                              </div>
                            )}
                          </div>
                        );
                      }}
                    />
                    {profitMetric === 'profit_vs_revenue' ? (
                      <>
                        <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                        <Bar
                          dataKey="revenue"
                          name="Faturamento"
                          fill={revenueCompareFill}
                          radius={[0, 4, 4, 0]}
                        />
                        <Bar dataKey="profit" name="Lucro Bruto" radius={[0, 4, 4, 0]}>
                          {periodData.profitProducts.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={entry.profit < 0 ? '#DC2626' : '#10B981'}
                            />
                          ))}
                        </Bar>
                      </>
                    ) : (
                      <Bar dataKey="marginPct" name="Margem (%)" radius={[0, 4, 4, 0]}>
                        {periodData.profitProducts.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={
                              entry.marginPct >= 35
                                ? '#10B981'
                                : entry.marginPct >= 15
                                ? '#D97706'
                                : '#DC2626'
                            }
                          />
                        ))}
                      </Bar>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {periodData.hasMissingCostItems && (
              <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
                * Produtos sem preço de custo informado no cadastro consideram custo R$ 0,00.
              </p>
            )}
          </section>

          {/* Financial Contribution Summary */}
          <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 xl:col-span-4 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Contribuição no Resultado
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Itens que mais geram lucro líquido no período
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-y border-slate-100 py-3 text-xs dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Faturamento</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(periodData.totalRevenue)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Custo Total</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {formatCurrency(periodData.totalCost)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Margem Média</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {periodData.avgMarginPct}%
                </div>
              </div>
            </div>

            {periodData.topProfitContributors.length === 0 ? (
              <div className="flex flex-1 items-center justify-center py-8 text-xs text-slate-400">
                Sem movimentação de itens no período.
              </div>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {periodData.topProfitContributors.map((item) => {
                  const sharePct =
                    periodData.totalProfit > 0
                      ? Math.max(0, Math.min(100, (item.profit / periodData.totalProfit) * 100))
                      : 0;
                  return (
                    <div key={item.name} className="py-2.5 first:pt-1 last:pb-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}
                        </span>
                        <span
                          className={`shrink-0 font-mono text-xs font-bold tabular-nums ${
                            item.profit < 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {formatCurrency(item.profit)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        <span>
                          {item.qty} un. · Margem {item.marginPct}%
                        </span>
                        <span className="font-mono">{sharePct.toFixed(1)}% do lucro</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full ${item.profit < 0 ? 'bg-red-600' : 'bg-emerald-600'}`}
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Payment Distribution Table */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-12 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Distribuição por Forma de Pagamento ({days} dias)
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => {
                const val = periodData.paymentAgg[method];
                const share =
                  periodData.totalRevenue > 0
                    ? ((val / periodData.totalRevenue) * 100).toFixed(1)
                    : '0.0';
                return (
                  <div
                    key={method}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {PAYMENT_METHOD_LABELS[method]}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(val)}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                      {share}% do total
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
