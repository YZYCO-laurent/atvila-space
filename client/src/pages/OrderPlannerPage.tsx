// Design: Operational Command Center — Order Quantity Planner
// Sellerboard CSV upload → demand forecast → order recommendations (pessimistic/base/optimistic)
// All computation in browser memory — no backend required

import { useState, useCallback, useRef } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, LineChart, Line, ReferenceLine,
} from "recharts";
import {
  Upload, FileText, Package, TrendingUp, TrendingDown,
  AlertTriangle, CheckCircle, Info, ChevronDown, Plus, Trash2,
} from "lucide-react";

// ─── TYPES ────────────────────────────────────────────────────────────────────
interface MarketSales {
  market: string;
  units: number;
  sales: number;
  margin: number;
  refunds: number;
}

interface ProductData {
  sku: string;
  asin: string;
  name: string;
  periodDays: number;
  periodLabel: string;
  markets: MarketSales[];
  totalUnits: number;
  totalSales: number;
  avgMargin: number;
}

interface StockEntry {
  sku: string;
  currentStock: number;
}

// ─── CSV PARSER ───────────────────────────────────────────────────────────────
function parseSellerboardCSV(text: string, fileName: string): ProductData[] {
  // Detect delimiter
  const firstLine = text.split('\n')[0];
  const delimiter = firstLine.includes(';') ? ';' : ',';

  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());

  function parseLine(line: string): string[] {
    const fields: string[] = [];
    let current = '';
    let inQ = false;
    for (const ch of line) {
      if (ch === '"') { inQ = !inQ; }
      else if (ch === delimiter && !inQ) { fields.push(current.trim()); current = ''; }
      else { current += ch; }
    }
    fields.push(current.trim());
    return fields;
  }

  function parseNum(s: string): number {
    if (!s) return 0;
    const cleaned = s.replace(/\s/g, '').replace(',', '.');
    const n = parseFloat(cleaned);
    return isNaN(n) ? 0 : n;
  }

  const header = parseLine(lines[0]).map(h => h.replace(/['"]/g, '').toLowerCase().trim());
  const colIdx = (name: string) => header.findIndex(h => h.includes(name));

  const nameCol = 0;
  const asinCol = colIdx('asin');
  const skuCol = colIdx('sku');
  const unitsCol = colIdx('units');
  const salesCol = colIdx('sales');
  const marginCol = colIdx('margin');
  const refundsCol = colIdx('% refunds');

  // Extract date range from filename (format: DD_MM_YYYY-DD_MM_YYYY)
  let periodDays = 77; // default
  let periodLabel = 'Unknown period';
  const dateMatch = fileName.match(/(\d{2}_\d{2}_\d{4})[_\-](\d{2}_\d{2}_\d{4})/);
  if (dateMatch) {
    const parseDate = (s: string) => {
      const [d, m, y] = s.split('_');
      return new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
    };
    const start = parseDate(dateMatch[1]);
    const end = parseDate(dateMatch[2]);
    periodDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));
    periodLabel = `${dateMatch[1].replace(/_/g, '.')} – ${dateMatch[2].replace(/_/g, '.')}`;
  }

  // Parse rows: marketplace rows (no ASIN) followed by product rows (with ASIN)
  const productMap = new Map<string, ProductData>();
  let currentMarket = 'Unknown';

  for (let i = 1; i < lines.length; i++) {
    const r = parseLine(lines[i]);
    if (r.length < 4) continue;

    const name = r[nameCol]?.replace(/"/g, '') || '';
    const asin = asinCol >= 0 ? r[asinCol]?.replace(/"/g, '') || '' : '';
    const sku = skuCol >= 0 ? r[skuCol]?.replace(/"/g, '') || '' : '';

    if (name.startsWith('Amazon.') && !asin) {
      // Marketplace summary row
      currentMarket = name;
    } else if (asin) {
      // Product row
      const units = parseNum(r[unitsCol] || '0');
      const sales = parseNum(r[salesCol] || '0');
      const margin = parseNum(r[marginCol] || '0');
      const refunds = parseNum(r[refundsCol] || '0');

      const key = sku || asin;
      if (!productMap.has(key)) {
        // Clean product name: remove COG/Price suffix and marketplace-specific text
        let cleanName = name
          .replace(/COG:.*$/i, '')
          .replace(/\(COG.*?\)/i, '')
          .replace(/\s+/g, ' ')
          .trim();
        // Take first 80 chars
        if (cleanName.length > 80) cleanName = cleanName.slice(0, 78) + '…';

        productMap.set(key, {
          sku: sku || key,
          asin,
          name: cleanName,
          periodDays,
          periodLabel,
          markets: [],
          totalUnits: 0,
          totalSales: 0,
          avgMargin: 0,
        });
      }

      const prod = productMap.get(key)!;
      prod.markets.push({ market: currentMarket, units, sales, margin, refunds });
      prod.totalUnits += units;
      prod.totalSales += sales;
    }
  }

  // Compute avg margin
  const allProds = Array.from(productMap.values());
  for (const prod of allProds) {
    const validMargins = prod.markets.filter((m: MarketSales) => m.units > 0 && m.margin !== 0);
    prod.avgMargin = validMargins.length > 0
      ? validMargins.reduce((s: number, m: MarketSales) => s + m.margin, 0) / validMargins.length
      : 0;
  }

  return allProds.filter(p => p.totalUnits > 0);
}

// ─── FORECAST ENGINE ─────────────────────────────────────────────────────────
interface ForecastResult {
  sku: string;
  name: string;
  asin: string;
  periodDays: number;
  periodLabel: string;
  dailyRate: number;
  monthlyRate: number;
  currentStock: number;
  supplyMonths: number;
  // Scenarios
  base: { demandForecast: number; orderQty: number; stockoutDays: number; coverageDays: number };
  optimistic: { demandForecast: number; orderQty: number; stockoutDays: number; coverageDays: number };
  pessimistic: { demandForecast: number; orderQty: number; stockoutDays: number; coverageDays: number };
  // By market
  markets: (MarketSales & { dailyRate: number; monthlyRate: number; forecastUnits: number })[];
  // Monthly projection
  monthlyProjection: { month: string; base: number; optimistic: number; pessimistic: number; cumulativeBase: number }[];
  // Insights
  insights: { type: 'warning' | 'info' | 'success' | 'danger'; text: string }[];
  totalUnits: number;
  totalSales: number;
  avgMargin: number;
}

const SCENARIO_MULTIPLIERS = {
  pessimistic: 0.75,
  base: 1.0,
  optimistic: 1.35,
};

const SAFETY_STOCK_WEEKS = 2; // 2 weeks safety buffer

function computeForecast(
  product: ProductData,
  currentStock: number,
  supplyMonths: number,
): ForecastResult {
  const { periodDays, sku, name, asin, markets, totalUnits, totalSales, avgMargin, periodLabel } = product;

  const dailyRate = totalUnits / periodDays;
  const monthlyRate = dailyRate * 30;

  const supplyDays = supplyMonths * 30;
  const safetyStock = Math.ceil(dailyRate * SAFETY_STOCK_WEEKS * 7);

  const computeScenario = (multiplier: number) => {
    const demandForecast = Math.round(dailyRate * multiplier * supplyDays);
    const orderQty = Math.max(0, demandForecast + safetyStock - currentStock);
    const stockoutDays = dailyRate * multiplier > 0 ? Math.floor(currentStock / (dailyRate * multiplier)) : 999;
    const coverageDays = currentStock > 0 ? Math.floor(currentStock / (dailyRate * multiplier || 1)) : 0;
    return { demandForecast, orderQty, stockoutDays, coverageDays };
  };

  const base = computeScenario(SCENARIO_MULTIPLIERS.base);
  const optimistic = computeScenario(SCENARIO_MULTIPLIERS.optimistic);
  const pessimistic = computeScenario(SCENARIO_MULTIPLIERS.pessimistic);

  // By-market breakdown
  const marketBreakdown = markets.map(m => {
    const mDailyRate = m.units / periodDays;
    const mMonthlyRate = mDailyRate * 30;
    const forecastUnits = Math.round(mDailyRate * supplyDays);
    return { ...m, dailyRate: mDailyRate, monthlyRate: mMonthlyRate, forecastUnits };
  }).sort((a, b) => b.units - a.units);

  // Monthly projection for next 6 months
  const monthlyProjection = [];
  let cumBase = 0;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  for (let i = 0; i < 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const baseM = Math.round(monthlyRate);
    cumBase += baseM;
    monthlyProjection.push({
      month: monthNames[d.getMonth()],
      base: baseM,
      optimistic: Math.round(monthlyRate * SCENARIO_MULTIPLIERS.optimistic),
      pessimistic: Math.round(monthlyRate * SCENARIO_MULTIPLIERS.pessimistic),
      cumulativeBase: cumBase,
    });
  }

  // Insights
  const insights: ForecastResult['insights'] = [];

  if (base.stockoutDays < 30) {
    insights.push({ type: 'danger', text: `⚠️ Stock will run out in ~${base.stockoutDays} days at current sales rate. Order urgently.` });
  } else if (base.stockoutDays < 60) {
    insights.push({ type: 'warning', text: `Stock covers ~${base.stockoutDays} days. With ${supplyMonths}-month supply lead time, order within the next 2 weeks.` });
  } else {
    insights.push({ type: 'success', text: `Current stock covers ~${base.stockoutDays} days — sufficient buffer for ordering.` });
  }

  if (optimistic.orderQty > base.orderQty * 1.5) {
    insights.push({ type: 'info', text: `Optimistic scenario requires ${optimistic.orderQty - base.orderQty} more units than base. Consider ordering the base quantity first and placing a follow-up order if sales accelerate.` });
  }

  const topMarket = marketBreakdown[0];
  if (topMarket) {
    const topShare = (topMarket.units / totalUnits * 100).toFixed(0);
    insights.push({ type: 'info', text: `${topMarket.market} drives ${topShare}% of total demand (${topMarket.units} units). Prioritize stock allocation there.` });
  }

  if (avgMargin < 0) {
    insights.push({ type: 'warning', text: `Average margin is negative (${avgMargin.toFixed(1)}%). Review pricing before placing a large order — ordering more may increase losses.` });
  }

  const safetyPct = safetyStock / base.orderQty * 100;
  if (safetyPct > 0) {
    insights.push({ type: 'info', text: `Safety stock buffer of ${safetyStock} units (${SAFETY_STOCK_WEEKS} weeks) included in all order quantities.` });
  }

  return {
    sku, name, asin, periodDays, periodLabel,
    dailyRate, monthlyRate,
    currentStock, supplyMonths,
    base, optimistic, pessimistic,
    markets: marketBreakdown,
    monthlyProjection,
    insights,
    totalUnits,
    totalSales,
    avgMargin,
  };
}

// ─── COMPONENT ────────────────────────────────────────────────────────────────
const MARKET_FLAGS: Record<string, string> = {
  'Amazon.de': '🇩🇪', 'Amazon.fr': '🇫🇷', 'Amazon.it': '🇮🇹',
  'Amazon.co.uk': '🇬🇧', 'Amazon.es': '🇪🇸', 'Amazon.com.be': '🇧🇪',
  'Amazon.nl': '🇳🇱', 'Amazon.pl': '🇵🇱', 'Amazon.se': '🇸🇪',
};

const SUPPLY_OPTIONS = [3, 4, 5, 6, 7, 8];

export default function OrderPlannerPage() {
  const [products, setProducts] = useState<ProductData[]>([]);
  const [stockEntries, setStockEntries] = useState<StockEntry[]>([]);
  const [supplyMonths, setSupplyMonths] = useState(5);
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');
  const [activeProduct, setActiveProduct] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (file: File) => {
    setParseError('');
    try {
      const text = await file.text();
      const parsed = parseSellerboardCSV(text, file.name);
      if (parsed.length === 0) throw new Error('No product data found. Make sure this is a Sellerboard Products CSV.');
      setProducts(parsed);
      setFileName(file.name);
      // Initialize stock entries
      setStockEntries(parsed.map(p => ({ sku: p.sku, currentStock: 1000 })));
      setActiveProduct(parsed[0].sku);
    } catch (e: any) {
      setParseError(e.message);
    }
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const getStock = (sku: string) => stockEntries.find(s => s.sku === sku)?.currentStock ?? 1000;
  const setStock = (sku: string, val: number) => {
    setStockEntries(prev => prev.map(s => s.sku === sku ? { ...s, currentStock: val } : s));
  };

  const forecasts = products.map(p => computeForecast(p, getStock(p.sku), supplyMonths));
  const activeForecast = forecasts.find(f => f.sku === activeProduct) ?? forecasts[0];

  const fmtN = (n: number) => Math.round(n).toLocaleString();

  return (
    <DashboardLayout
      title="Order Quantity Planner"
      subtitle="Upload Sellerboard CSV → set supply term & stock → get demand forecasts with pessimistic / base / optimistic scenarios"
    >
      {/* ── Step 1: Upload ── */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-6 h-6 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs font-bold">1</div>
          <h2 className="text-sm font-semibold text-gray-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Upload Sellerboard Products CSV</h2>
          {fileName && <span className="ml-auto text-xs text-green-600 flex items-center gap-1"><CheckCircle className="w-3 h-3" /> {fileName}</span>}
        </div>

        <div
          className="rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-all duration-150"
          style={{ borderColor: isDragging ? '#3b82f6' : products.length > 0 ? '#86efac' : '#e2e8f0', background: isDragging ? '#eff6ff' : products.length > 0 ? '#f0fdf4' : '#fafafa' }}
          onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
        >
          <input ref={inputRef} type="file" accept=".csv,.txt" className="hidden" onChange={e => e.target.files?.[0] && processFile(e.target.files[0])} />
          {products.length > 0 ? (
            <div className="flex items-center justify-center gap-3">
              <CheckCircle className="w-6 h-6 text-green-500" />
              <div className="text-left">
                <p className="text-sm font-semibold text-green-700">{products.length} product{products.length > 1 ? 's' : ''} loaded · {forecasts.reduce((s, f) => s + f.totalUnits, 0).toLocaleString()} total units</p>
                <p className="text-xs text-green-600">Period: {products[0]?.periodLabel} ({products[0]?.periodDays} days) · Click to replace</p>
              </div>
            </div>
          ) : (
            <>
              <Upload className="w-8 h-8 mx-auto mb-2 text-gray-300" />
              <p className="text-sm font-semibold text-gray-500 mb-1">Drop Sellerboard Products CSV here</p>
              <p className="text-xs text-gray-400">Export from Sellerboard → Dashboard → Group by: Marketplace → Download CSV</p>
            </>
          )}
        </div>
        {parseError && <p className="mt-2 text-xs text-red-600 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {parseError}</p>}
      </div>

      {products.length > 0 && (
        <>
          {/* ── Step 2: Configure ── */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-6 h-6 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs font-bold">2</div>
              <h2 className="text-sm font-semibold text-gray-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Configure Supply Parameters</h2>
            </div>

            <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(products.length + 1, 4)}, 1fr)` }}>
              {/* Supply term */}
              <div className="rounded-xl border bg-white p-4 shadow-sm">
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-2">Supply Lead Time</label>
                <div className="relative">
                  <select
                    value={supplyMonths}
                    onChange={e => setSupplyMonths(parseInt(e.target.value))}
                    className="w-full appearance-none rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-800 pr-8 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {SUPPLY_OPTIONS.map(m => (
                      <option key={m} value={m}>{m} months {m === 5 ? '(recommended)' : ''}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2 top-2.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
                <p className="text-xs text-gray-400 mt-1.5">Total order coverage period</p>
              </div>

              {/* Stock per product */}
              {products.map(p => (
                <div key={p.sku} className="rounded-xl border bg-white p-4 shadow-sm">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Current Stock</label>
                  <p className="text-xs text-gray-400 mb-2 truncate" title={p.name}>{p.sku}</p>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={getStock(p.sku)}
                    onChange={e => setStock(p.sku, parseInt(e.target.value) || 0)}
                    className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-xs text-gray-400 mt-1.5">Units currently in FBA</p>
                </div>
              ))}
            </div>
          </div>

          {/* ── Step 3: Results ── */}
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-6 h-6 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs font-bold">3</div>
              <h2 className="text-sm font-semibold text-gray-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Order Quantity Recommendations</h2>
            </div>

            {/* Product tabs (if multiple) */}
            {products.length > 1 && (
              <div className="flex gap-2 mb-4 flex-wrap">
                {forecasts.map(f => (
                  <button key={f.sku} onClick={() => setActiveProduct(f.sku)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                    style={{ background: activeProduct === f.sku ? '#1e293b' : '#f1f5f9', color: activeProduct === f.sku ? '#fff' : '#64748b' }}>
                    {f.sku}
                  </button>
                ))}
              </div>
            )}

            {activeForecast && (
              <>
                {/* Product header */}
                <div className="rounded-xl border bg-white p-4 shadow-sm mb-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-gray-400 mb-0.5">SKU: {activeForecast.sku} · ASIN: {activeForecast.asin}</p>
                      <h3 className="text-base font-semibold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{activeForecast.name}</h3>
                      <p className="text-xs text-gray-500 mt-1">
                        Historical data: {activeForecast.periodLabel} ({activeForecast.periodDays} days) ·
                        <strong> {fmtN(activeForecast.totalUnits)} units sold</strong> ·
                        Avg margin: <span style={{ color: activeForecast.avgMargin >= 0 ? '#16a34a' : '#dc2626' }}>{activeForecast.avgMargin.toFixed(1)}%</span>
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs text-gray-400">Daily run rate</p>
                      <p className="text-2xl font-bold text-slate-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{activeForecast.dailyRate.toFixed(1)}</p>
                      <p className="text-xs text-gray-400">units/day</p>
                    </div>
                  </div>
                </div>

                {/* 3 Scenario Cards */}
                <div className="grid grid-cols-3 gap-4 mb-5">
                  {([
                    { key: 'pessimistic', label: 'Pessimistic', sub: '−25% demand', color: '#f97316', bg: '#fff7ed', border: '#fed7aa', icon: TrendingDown },
                    { key: 'base', label: 'Base Case', sub: 'Current trend', color: '#3b82f6', bg: '#eff6ff', border: '#bfdbfe', icon: Package },
                    { key: 'optimistic', label: 'Optimistic', sub: '+35% demand', color: '#10b981', bg: '#f0fdf4', border: '#86efac', icon: TrendingUp },
                  ] as const).map(({ key, label, sub, color, bg, border, icon: Icon }) => {
                    const s = activeForecast[key];
                    const daysUntilStockout = s.stockoutDays;
                    return (
                      <div key={key} className="rounded-xl border-2 p-5 shadow-sm" style={{ background: bg, borderColor: border }}>
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color }}>{label}</p>
                            <p className="text-xs text-gray-500">{sub}</p>
                          </div>
                          <Icon className="w-5 h-5" style={{ color }} />
                        </div>

                        <div className="mb-3">
                          <p className="text-xs text-gray-500 mb-0.5">Forecast demand ({supplyMonths}mo)</p>
                          <p className="text-3xl font-bold" style={{ color, fontFamily: "'Space Grotesk', sans-serif" }}>{fmtN(s.demandForecast)}</p>
                          <p className="text-xs text-gray-500">units</p>
                        </div>

                        <div className="rounded-lg p-3 mb-3" style={{ background: color + '15' }}>
                          <p className="text-xs text-gray-600 mb-0.5">Recommended order qty</p>
                          <p className="text-2xl font-bold" style={{ color, fontFamily: "'Space Grotesk', sans-serif" }}>
                            {s.orderQty <= 0 ? <span className="text-green-600">No order needed</span> : fmtN(s.orderQty)}
                          </p>
                          {s.orderQty > 0 && <p className="text-xs text-gray-500">units to order</p>}
                        </div>

                        <div className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-gray-500">Current stock covers:</span>
                            <span className="font-medium" style={{ color: daysUntilStockout < 30 ? '#dc2626' : daysUntilStockout < 60 ? '#d97706' : '#16a34a' }}>
                              {daysUntilStockout >= 999 ? '∞' : `~${daysUntilStockout} days`}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">Monthly run rate:</span>
                            <span className="font-medium text-gray-700">{fmtN(Math.round(activeForecast.monthlyRate * (key === 'pessimistic' ? 0.75 : key === 'optimistic' ? 1.35 : 1)))} units</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">After order, covers:</span>
                            <span className="font-medium text-gray-700">{supplyMonths} months</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Insights */}
                {activeForecast.insights.length > 0 && (
                  <div className="rounded-xl border bg-white p-4 shadow-sm mb-5">
                    <h3 className="text-sm font-semibold text-gray-800 mb-3" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                      Key Insights
                    </h3>
                    <div className="space-y-2">
                      {activeForecast.insights.map((ins, i) => {
                        const cfg = {
                          danger: { bg: '#fef2f2', text: '#991b1b', icon: AlertTriangle, iconColor: '#dc2626' },
                          warning: { bg: '#fffbeb', text: '#92400e', icon: AlertTriangle, iconColor: '#d97706' },
                          info: { bg: '#eff6ff', text: '#1e40af', icon: Info, iconColor: '#3b82f6' },
                          success: { bg: '#f0fdf4', text: '#166534', icon: CheckCircle, iconColor: '#16a34a' },
                        }[ins.type];
                        const IIcon = cfg.icon;
                        return (
                          <div key={i} className="flex items-start gap-2 p-2.5 rounded-lg" style={{ background: cfg.bg }}>
                            <IIcon className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: cfg.iconColor }} />
                            <p className="text-xs leading-relaxed" style={{ color: cfg.text }}>{ins.text}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Charts */}
                <div className="grid grid-cols-2 gap-5 mb-5">
                  {/* Monthly demand projection */}
                  <div className="rounded-xl border bg-white p-4 shadow-sm">
                    <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                      6-Month Demand Projection
                    </h3>
                    <p className="text-xs text-gray-400 mb-4">Units/month across all scenarios</p>
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={activeForecast.monthlyProjection} barGap={3}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="pessimistic" name="Pessimistic" fill="#fed7aa" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="base" name="Base" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="optimistic" name="Optimistic" fill="#86efac" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Cumulative demand vs stock */}
                  <div className="rounded-xl border bg-white p-4 shadow-sm">
                    <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                      Cumulative Demand vs Current Stock
                    </h3>
                    <p className="text-xs text-gray-400 mb-4">When stock runs out under base scenario</p>
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={activeForecast.monthlyProjection}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <ReferenceLine y={activeForecast.currentStock} stroke="#dc2626" strokeDasharray="4 4" label={{ value: `Stock: ${fmtN(activeForecast.currentStock)}`, position: 'insideTopRight', fontSize: 10, fill: '#dc2626' }} />
                        <Line type="monotone" dataKey="cumulativeBase" name="Cumulative demand (base)" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Market breakdown table */}
                <div className="rounded-xl border bg-white shadow-sm overflow-hidden mb-5">
                  <div className="px-5 py-3.5 border-b border-gray-100">
                    <h3 className="text-sm font-semibold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                      Demand by Marketplace — Historical & Forecast
                    </h3>
                    <p className="text-xs text-gray-400 mt-0.5">Based on {activeForecast.periodDays}-day period · Forecast for {supplyMonths} months</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Marketplace</th>
                          <th className="text-right">Units (historical)</th>
                          <th className="text-right">Daily rate</th>
                          <th className="text-right">Monthly rate</th>
                          <th className="text-right">Forecast ({supplyMonths}mo)</th>
                          <th className="text-right">Margin</th>
                          <th className="text-right">% of total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeForecast.markets.map((m, i) => (
                          <tr key={i}>
                            <td>
                              <span className="font-medium text-gray-700">
                                {MARKET_FLAGS[m.market] || '🌐'} {m.market}
                              </span>
                            </td>
                            <td className="text-right font-medium text-gray-800">{fmtN(m.units)}</td>
                            <td className="text-right text-gray-600">{m.dailyRate.toFixed(2)}</td>
                            <td className="text-right text-gray-600">{fmtN(Math.round(m.monthlyRate))}</td>
                            <td className="text-right font-semibold text-blue-700">{fmtN(m.forecastUnits)}</td>
                            <td className="text-right">
                              <span style={{ color: m.margin >= 0 ? '#16a34a' : '#dc2626' }} className="font-medium">
                                {m.margin.toFixed(1)}%
                              </span>
                            </td>
                            <td className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                  <div className="h-full bg-blue-400 rounded-full" style={{ width: `${(m.units / activeForecast.totalUnits * 100).toFixed(0)}%` }} />
                                </div>
                                <span className="text-xs text-gray-500">{(m.units / activeForecast.totalUnits * 100).toFixed(0)}%</span>
                              </div>
                            </td>
                          </tr>
                        ))}
                        <tr className="font-semibold bg-gray-50">
                          <td>Total</td>
                          <td className="text-right">{fmtN(activeForecast.totalUnits)}</td>
                          <td className="text-right">{activeForecast.dailyRate.toFixed(2)}</td>
                          <td className="text-right">{fmtN(Math.round(activeForecast.monthlyRate))}</td>
                          <td className="text-right text-blue-700">{fmtN(activeForecast.base.demandForecast)}</td>
                          <td className="text-right" style={{ color: activeForecast.avgMargin >= 0 ? '#16a34a' : '#dc2626' }}>
                            {activeForecast.avgMargin.toFixed(1)}%
                          </td>
                          <td className="text-right text-gray-400">100%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Summary recommendation box */}
                <div className="rounded-xl border-2 p-5 shadow-sm" style={{ borderColor: '#3b82f6', background: '#eff6ff' }}>
                  <h3 className="text-sm font-semibold text-blue-800 mb-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                    📦 Order Summary — {activeForecast.sku}
                  </h3>
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div>
                      <p className="text-xs text-orange-600 font-semibold uppercase tracking-wide mb-1">Pessimistic Order</p>
                      <p className="text-2xl font-bold text-orange-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{fmtN(activeForecast.pessimistic.orderQty)}</p>
                      <p className="text-xs text-orange-500">units · if demand −25%</p>
                    </div>
                    <div className="border-x border-blue-200">
                      <p className="text-xs text-blue-600 font-semibold uppercase tracking-wide mb-1">Base Order (Recommended)</p>
                      <p className="text-3xl font-bold text-blue-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{fmtN(activeForecast.base.orderQty)}</p>
                      <p className="text-xs text-blue-500">units · current trend</p>
                    </div>
                    <div>
                      <p className="text-xs text-green-600 font-semibold uppercase tracking-wide mb-1">Optimistic Order</p>
                      <p className="text-2xl font-bold text-green-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{fmtN(activeForecast.optimistic.orderQty)}</p>
                      <p className="text-xs text-green-500">units · if demand +35%</p>
                    </div>
                  </div>
                  <p className="text-xs text-blue-600 text-center mt-3">
                    Includes {SAFETY_STOCK_WEEKS}-week safety buffer · Supply term: {supplyMonths} months · Current stock: {fmtN(activeForecast.currentStock)} units
                  </p>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {products.length === 0 && (
        <div className="rounded-xl border bg-white p-10 text-center shadow-sm">
          <Package className="w-14 h-14 mx-auto mb-4 text-gray-200" />
          <p className="text-sm font-semibold text-gray-500 mb-2">Upload a Sellerboard CSV to get started</p>
          <p className="text-xs text-gray-400 max-w-md mx-auto">
            In Sellerboard: go to <strong>Dashboard</strong> → set your date range → set <strong>Group by: Marketplace</strong> →
            click the download icon → <strong>Export CSV</strong>. Upload that file above.
          </p>
        </div>
      )}
    </DashboardLayout>
  );
}
