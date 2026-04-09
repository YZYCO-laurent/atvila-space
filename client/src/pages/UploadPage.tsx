// Design: Operational Command Center — CSV Upload & Analysis Tool
// Uses browser memory only — no backend required
import { useState, useCallback, useRef } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { fmtEur, fmtPct } from "@/lib/transactionData";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, Cell, PieChart, Pie,
} from "recharts";
import { Upload, FileText, CheckCircle, AlertTriangle, X, TrendingDown } from "lucide-react";

// ─── CSV PARSER ───────────────────────────────────────────────────────────────
interface ParsedRow {
  date: string;
  type: string;
  orderId: string;
  sku: string;
  description: string;
  charges: number;
  fees: number;
  other: number;
  total: number;
}

interface MarketAnalysis {
  fileName: string;
  market: string;
  rows: ParsedRow[];
  totalCharges: number;
  totalFees: number;
  totalSvcFees: number;
  totalNet: number;
  orderCount: number;
  feeRate: number;
  allInFeeRate: number;
  byType: { type: string; amount: number; count: number }[];
  byProduct: { sku: string; desc: string; charges: number; fees: number; orders: number; feeRate: number }[];
  byMonth: { month: string; charges: number; fees: number; svcFees: number; net: number }[];
}

function parseAmount(s: string): number {
  if (!s || s.trim() === '' || s.trim() === '-') return 0;
  const cleaned = s.replace(/[€£$,\s]/g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') { cell += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      row.push(cell.trim()); cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(r => r.some(c => c.length > 0));
}

function analyzeCSV(text: string, fileName: string): MarketAnalysis {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('CSV appears empty or malformed');

  const header = rows[0].map(h => h.toLowerCase().replace(/[^a-z0-9]/g, '_'));

  // Try to find column indices
  const findCol = (...names: string[]) => {
    for (const name of names) {
      const idx = header.findIndex(h => h.includes(name));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const dateCol = findCol('date', 'posted_date');
  const typeCol = findCol('type', 'transaction_type');
  const orderCol = findCol('order_id', 'order', 'orderid');
  const skuCol = findCol('sku', 'asin');
  const descCol = findCol('description', 'product', 'title');
  const chargesCol = findCol('product_charges', 'charges', 'product_sales', 'sales');
  const feesCol = findCol('selling_fees', 'fees', 'amazon_fees', 'fee');
  const otherCol = findCol('other', 'other_transaction');
  const totalCol = findCol('total', 'net', 'payout', 'amount');

  const parsed: ParsedRow[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 3) continue;

    const get = (col: number) => col >= 0 && col < r.length ? r[col] : '';

    const type = get(typeCol) || 'Unknown';
    const charges = parseAmount(get(chargesCol));
    const fees = parseAmount(get(feesCol));
    const other = parseAmount(get(otherCol));
    const total = parseAmount(get(totalCol));

    parsed.push({
      date: get(dateCol),
      type,
      orderId: get(orderCol),
      sku: get(skuCol),
      description: get(descCol),
      charges,
      fees,
      other,
      total: total || (charges + fees + other),
    });
  }

  // Classify service fees vs order fees
  const SERVICE_FEE_TYPES = ['service fee', 'subscription', 'storage', 'long-term', 'fba inventory', 'removal', 'disposal', 'account', 'other transaction'];

  const orderRows = parsed.filter(r => {
    const t = r.type.toLowerCase();
    return !SERVICE_FEE_TYPES.some(s => t.includes(s));
  });

  const svcRows = parsed.filter(r => {
    const t = r.type.toLowerCase();
    return SERVICE_FEE_TYPES.some(s => t.includes(s));
  });

  const totalCharges = orderRows.reduce((s, r) => s + r.charges, 0);
  const totalFees = orderRows.reduce((s, r) => s + r.fees, 0);
  const totalSvcFees = svcRows.reduce((s, r) => s + r.total, 0);
  const totalNet = parsed.reduce((s, r) => s + r.total, 0);
  const orderCount = orderRows.filter(r => r.type.toLowerCase().includes('order')).length;
  const feeRate = totalCharges > 0 ? (Math.abs(totalFees) / totalCharges) * 100 : 0;
  const allInFeeRate = totalCharges > 0 ? ((Math.abs(totalFees) + Math.abs(totalSvcFees)) / totalCharges) * 100 : 0;

  // By transaction type
  const typeMap = new Map<string, { amount: number; count: number }>();
  for (const r of parsed) {
    const key = r.type || 'Unknown';
    const existing = typeMap.get(key) || { amount: 0, count: 0 };
    typeMap.set(key, { amount: existing.amount + r.total, count: existing.count + 1 });
  }
  const byType = Array.from(typeMap.entries())
    .map(([type, v]) => ({ type, ...v }))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  // By product/SKU
  const skuMap = new Map<string, { desc: string; charges: number; fees: number; orders: number }>();
  for (const r of orderRows) {
    if (!r.sku && !r.description) continue;
    const key = r.sku || r.description.slice(0, 40);
    const existing = skuMap.get(key) || { desc: r.description, charges: 0, fees: 0, orders: 0 };
    skuMap.set(key, {
      desc: existing.desc || r.description,
      charges: existing.charges + r.charges,
      fees: existing.fees + r.fees,
      orders: existing.orders + (r.type.toLowerCase().includes('order') ? 1 : 0),
    });
  }
  const byProduct = Array.from(skuMap.entries())
    .map(([sku, v]) => ({
      sku,
      desc: v.desc,
      charges: v.charges,
      fees: v.fees,
      orders: v.orders,
      feeRate: v.charges > 0 ? (Math.abs(v.fees) / v.charges) * 100 : 0,
    }))
    .filter(p => p.charges > 0)
    .sort((a, b) => b.charges - a.charges)
    .slice(0, 15);

  // By month
  const monthMap = new Map<string, { charges: number; fees: number; svcFees: number; net: number }>();
  for (const r of parsed) {
    const month = r.date ? r.date.slice(0, 7) : 'Unknown';
    const existing = monthMap.get(month) || { charges: 0, fees: 0, svcFees: 0, net: 0 };
    const isSvc = SERVICE_FEE_TYPES.some(s => r.type.toLowerCase().includes(s));
    monthMap.set(month, {
      charges: existing.charges + r.charges,
      fees: existing.fees + (isSvc ? 0 : r.fees),
      svcFees: existing.svcFees + (isSvc ? r.total : 0),
      net: existing.net + r.total,
    });
  }
  const byMonth = Array.from(monthMap.entries())
    .filter(([m]) => m !== 'Unknown')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v }));

  // Detect market from filename
  const fn = fileName.toLowerCase();
  const market = fn.includes('germany') || fn.includes('de.') ? 'DE'
    : fn.includes('france') || fn.includes('fr.') ? 'FR'
    : fn.includes('italy') || fn.includes('it.') ? 'IT'
    : fn.includes('spain') || fn.includes('es.') ? 'ES'
    : fn.includes('uk') || fn.includes('gb') ? 'UK'
    : 'Unknown';

  return {
    fileName,
    market,
    rows: parsed,
    totalCharges,
    totalFees,
    totalSvcFees,
    totalNet,
    orderCount,
    feeRate,
    allInFeeRate,
    byType,
    byProduct,
    byMonth,
  };
}

// ─── COMPONENT ────────────────────────────────────────────────────────────────
const COLORS = ["#3b82f6", "#8b5cf6", "#10b981", "#f59e0b", "#ef4444", "#06b6d4", "#84cc16", "#f43f5e"];

export default function UploadPage() {
  const [analyses, setAnalyses] = useState<MarketAnalysis[]>([]);
  const [selected, setSelected] = useState<number>(0);
  const [isDragging, setIsDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const processFiles = useCallback(async (files: FileList | File[]) => {
    const newErrors: string[] = [];
    const newAnalyses: MarketAnalysis[] = [];

    for (const file of Array.from(files)) {
      if (!file.name.endsWith('.csv') && !file.name.endsWith('.txt')) {
        newErrors.push(`${file.name}: Not a CSV file`);
        continue;
      }
      try {
        const text = await file.text();
        const analysis = analyzeCSV(text, file.name);
        newAnalyses.push(analysis);
      } catch (e: any) {
        newErrors.push(`${file.name}: ${e.message}`);
      }
    }

    setErrors(newErrors);
    setAnalyses(prev => {
      const merged = [...prev];
      for (const a of newAnalyses) {
        const existingIdx = merged.findIndex(m => m.fileName === a.fileName);
        if (existingIdx >= 0) merged[existingIdx] = a;
        else merged.push(a);
      }
      return merged;
    });
    if (newAnalyses.length > 0) setSelected(0);
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    processFiles(e.dataTransfer.files);
  }, [processFiles]);

  const current = analyses[selected];

  return (
    <DashboardLayout
      title="Upload & Analyze CSV"
      subtitle="Upload Amazon Seller Central transaction CSVs — analyzed in browser, no data leaves your device"
    >
      {/* Upload Zone */}
      <div
        className="rounded-xl border-2 border-dashed p-8 text-center mb-6 transition-all duration-150 cursor-pointer"
        style={{
          borderColor: isDragging ? '#3b82f6' : '#e2e8f0',
          background: isDragging ? '#eff6ff' : '#fafafa',
        }}
        onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.txt"
          multiple
          className="hidden"
          onChange={e => e.target.files && processFiles(e.target.files)}
        />
        <Upload className="w-10 h-10 mx-auto mb-3 text-gray-300" />
        <p className="text-sm font-semibold text-gray-600 mb-1">
          Drop Amazon transaction CSV files here, or click to browse
        </p>
        <p className="text-xs text-gray-400 mb-3">
          Supports multiple files · Analyzed entirely in your browser · No data uploaded to any server
        </p>
        <div className="flex items-center justify-center gap-4 text-xs text-gray-400">
          <span>✓ DE, FR, IT, UK, ES transaction reports</span>
          <span>✓ All date ranges</span>
          <span>✓ Auto-detects market from filename</span>
        </div>
      </div>

      {/* Errors */}
      {errors.length > 0 && (
        <div className="mb-4 rounded-lg border p-3" style={{ background: "#fef2f2", borderColor: "#fca5a5" }}>
          {errors.map((e, i) => (
            <p key={i} className="text-xs text-red-700 flex items-center gap-1.5">
              <AlertTriangle className="w-3 h-3" /> {e}
            </p>
          ))}
        </div>
      )}

      {/* Uploaded Files Tabs */}
      {analyses.length > 0 && (
        <>
          <div className="flex items-center gap-2 mb-5 flex-wrap">
            {analyses.map((a, i) => (
              <button
                key={i}
                onClick={() => setSelected(i)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={{
                  background: selected === i ? '#1e293b' : '#f1f5f9',
                  color: selected === i ? '#fff' : '#64748b',
                }}
              >
                <FileText className="w-3 h-3" />
                {a.market !== 'Unknown' ? `🏳️ ${a.market}` : ''} {a.fileName}
                <button
                  onClick={e => {
                    e.stopPropagation();
                    setAnalyses(prev => prev.filter((_, idx) => idx !== i));
                    if (selected >= i && selected > 0) setSelected(selected - 1);
                  }}
                  className="ml-1 hover:text-red-400"
                >
                  <X className="w-3 h-3" />
                </button>
              </button>
            ))}
          </div>

          {current && (
            <>
              {/* KPI Cards */}
              <div className="grid grid-cols-4 gap-4 mb-5">
                {[
                  { label: "Total Revenue", value: fmtEur(current.totalCharges), sub: `${current.orderCount} orders`, color: "#3b82f6" },
                  { label: "Order Fees", value: fmtEur(Math.abs(current.totalFees)), sub: `${fmtPct(current.feeRate)} of revenue`, color: "#ef4444" },
                  { label: "Service Fees", value: fmtEur(Math.abs(current.totalSvcFees)), sub: `${fmtPct(current.totalCharges > 0 ? (Math.abs(current.totalSvcFees) / current.totalCharges) * 100 : 0)} of revenue`, color: "#f97316" },
                  { label: "Net Payout", value: fmtEur(current.totalNet), sub: `All-in fee rate: ${fmtPct(current.allInFeeRate)}`, color: current.totalNet > 0 ? "#10b981" : "#ef4444" },
                ].map(({ label, value, sub, color }) => (
                  <div key={label} className="rounded-xl border bg-white p-4 shadow-sm">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">{label}</p>
                    <p className="text-2xl font-bold" style={{ color, fontFamily: "'Space Grotesk', sans-serif" }}>{value}</p>
                    <p className="text-xs text-gray-500 mt-1">{sub}</p>
                  </div>
                ))}
              </div>

              {/* Charts */}
              <div className="grid grid-cols-2 gap-5 mb-5">
                {/* Monthly breakdown */}
                {current.byMonth.length > 0 && (
                  <div className="rounded-xl border bg-white p-4 shadow-sm">
                    <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                      Monthly Breakdown
                    </h3>
                    <p className="text-xs text-gray-400 mb-4">Revenue vs fees by month</p>
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={current.byMonth.map(m => ({
                        month: m.month.slice(0, 7),
                        Revenue: Math.round(m.charges),
                        "Order Fees": Math.round(Math.abs(m.fees)),
                        "Svc Fees": Math.round(Math.abs(m.svcFees)),
                        Net: Math.round(m.net),
                      }))} barGap={2}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#9ca3af" }} />
                        <YAxis tick={{ fontSize: 10, fill: "#9ca3af" }} tickFormatter={v => `€${v}`} />
                        <Tooltip formatter={(v: number, name: string) => [fmtEur(v), name]} />
                        <Legend wrapperStyle={{ fontSize: 10 }} />
                        <Bar dataKey="Revenue" fill="#93c5fd" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="Order Fees" fill="#ef4444" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="Svc Fees" fill="#f97316" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Transaction type breakdown */}
                <div className="rounded-xl border bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                    Transaction Types
                  </h3>
                  <p className="text-xs text-gray-400 mb-4">Net amount by transaction type</p>
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={current.byType.slice(0, 8).map(t => ({ name: t.type, value: Math.abs(t.amount) }))}
                        dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75}
                        label={({ name, percent }) => percent > 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                        labelLine={false} fontSize={10}
                      >
                        {current.byType.slice(0, 8).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v: number, name: string) => [fmtEur(v), name]} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Insights */}
              <div className="rounded-xl border bg-white p-4 shadow-sm mb-5">
                <h3 className="text-sm font-semibold text-gray-800 mb-3" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                  Auto-Generated Insights
                </h3>
                <div className="space-y-2">
                  {current.feeRate > 55 && (
                    <div className="flex items-start gap-2 p-2 rounded-lg" style={{ background: "#fef2f2" }}>
                      <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-red-700">
                        <strong>High order fee rate ({fmtPct(current.feeRate)}):</strong> Amazon is taking more than 55% of your product charges as order fees. Review product size/weight classifications and consider price increases.
                      </p>
                    </div>
                  )}
                  {current.totalCharges > 0 && Math.abs(current.totalSvcFees) / current.totalCharges > 0.15 && (
                    <div className="flex items-start gap-2 p-2 rounded-lg" style={{ background: "#fff7ed" }}>
                      <AlertTriangle className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-orange-700">
                        <strong>Elevated service fees ({fmtPct((Math.abs(current.totalSvcFees) / current.totalCharges) * 100)} of revenue):</strong> Service fees above 15% of revenue indicate storage cost issues. Review FBA inventory levels and remove slow-moving stock.
                      </p>
                    </div>
                  )}
                  {current.byProduct.some(p => p.feeRate > 65) && (
                    <div className="flex items-start gap-2 p-2 rounded-lg" style={{ background: "#fef2f2" }}>
                      <TrendingDown className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-red-700">
                        <strong>Products with 65%+ fee rates detected:</strong> {current.byProduct.filter(p => p.feeRate > 65).map(p => p.sku || p.desc.slice(0, 30)).join(', ')}. These products are likely losing money after COGS.
                      </p>
                    </div>
                  )}
                  {current.totalNet > 0 && current.allInFeeRate < 50 && (
                    <div className="flex items-start gap-2 p-2 rounded-lg" style={{ background: "#f0fdf4" }}>
                      <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-green-700">
                        <strong>Healthy all-in fee rate ({fmtPct(current.allInFeeRate)}):</strong> This market is operating within acceptable fee thresholds. Focus on growing volume.
                      </p>
                    </div>
                  )}
                  {current.byType.some(t => t.type.toLowerCase().includes('refund') && Math.abs(t.amount) / current.totalCharges > 0.05) && (
                    <div className="flex items-start gap-2 p-2 rounded-lg" style={{ background: "#fffbeb" }}>
                      <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-amber-700">
                        <strong>High refund rate detected:</strong> Refunds exceed 5% of revenue. Review product quality, listing accuracy, and customer feedback.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Product Table */}
              {current.byProduct.length > 0 && (
                <div className="rounded-xl border bg-white shadow-sm overflow-hidden mb-5">
                  <div className="px-5 py-3.5 border-b border-gray-100">
                    <h3 className="text-sm font-semibold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                      Product-Level Fee Breakdown (Top 15 by Revenue)
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>SKU / ASIN</th>
                          <th>Description</th>
                          <th className="text-right">Orders</th>
                          <th className="text-right">Revenue</th>
                          <th className="text-right">Order Fees</th>
                          <th className="text-right">Fee Rate</th>
                          <th className="text-right">Net</th>
                        </tr>
                      </thead>
                      <tbody>
                        {current.byProduct.map((p, i) => (
                          <tr key={i} style={{ background: p.feeRate > 65 ? '#fff5f5' : p.feeRate > 55 ? '#fffdf0' : undefined }}>
                            <td><code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">{p.sku || '—'}</code></td>
                            <td><p className="text-xs text-gray-700 max-w-xs" title={p.desc}>{p.desc.slice(0, 50)}{p.desc.length > 50 ? '…' : ''}</p></td>
                            <td className="text-right text-gray-600">{p.orders}</td>
                            <td className="text-right font-medium text-gray-800">{fmtEur(p.charges)}</td>
                            <td className="text-right text-red-600">{fmtEur(Math.abs(p.fees))}</td>
                            <td className="text-right">
                              <span className="font-bold text-sm" style={{ color: p.feeRate > 65 ? '#dc2626' : p.feeRate > 50 ? '#d97706' : '#16a34a' }}>
                                {fmtPct(p.feeRate)}
                              </span>
                            </td>
                            <td className="text-right font-medium" style={{ color: (p.charges + p.fees) > 0 ? '#374151' : '#dc2626' }}>
                              {fmtEur(p.charges + p.fees)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Transaction Type Table */}
              <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-gray-100">
                  <h3 className="text-sm font-semibold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                    All Transaction Types
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Transaction Type</th>
                        <th className="text-right">Count</th>
                        <th className="text-right">Net Amount</th>
                        <th className="text-right">% of Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {current.byType.map((t, i) => (
                        <tr key={i}>
                          <td className="font-medium text-gray-700">{t.type}</td>
                          <td className="text-right text-gray-500">{t.count}</td>
                          <td className="text-right font-medium" style={{ color: t.amount >= 0 ? '#16a34a' : '#dc2626' }}>
                            {t.amount >= 0 ? '+' : ''}{fmtEur(t.amount)}
                          </td>
                          <td className="text-right text-gray-500">
                            {current.totalCharges > 0 ? fmtPct((Math.abs(t.amount) / current.totalCharges) * 100) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {analyses.length === 0 && (
        <div className="rounded-xl border bg-white p-8 text-center shadow-sm">
          <FileText className="w-12 h-12 mx-auto mb-3 text-gray-200" />
          <p className="text-sm font-semibold text-gray-500 mb-1">No files uploaded yet</p>
          <p className="text-xs text-gray-400">
            Download transaction reports from Amazon Seller Central → Reports → Payments → Transaction View.
            Export as CSV and upload above.
          </p>
        </div>
      )}
    </DashboardLayout>
  );
}
