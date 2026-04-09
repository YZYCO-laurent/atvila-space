// Design: Operational Command Center — Marketplace deep-dive with real transaction data
import { useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import {
  marketSummaries, MARKETS, Market, ALL_MONTHS, formatMonth, fmtEur, fmtPct, getMarketStatus
} from "@/lib/transactionData";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine, Cell,
} from "recharts";

const MARKET_COLORS: Record<string, string> = {
  DE: "#3b82f6", FR: "#8b5cf6", IT: "#10b981", UK: "#f59e0b", ES: "#ef4444",
};

const STATUS_CONFIG = {
  profitable: { label: "✓ Profitable", bg: "#f0fdf4", border: "#86efac", text: "#15803d", badge: "#dcfce7", badgeText: "#166534" },
  marginal:   { label: "⚠ Marginal",   bg: "#fffbeb", border: "#fcd34d", text: "#92400e", badge: "#fef3c7", badgeText: "#92400e" },
  loss:       { label: "✗ Loss",        bg: "#fef2f2", border: "#fca5a5", text: "#991b1b", badge: "#fee2e2", badgeText: "#991b1b" },
};

const ACTION_MAP = {
  profitable: "Keep & Grow",
  marginal: "Monitor",
  loss: "Pause / Exit",
};

export default function MarketplacePage() {
  const [selected, setSelected] = useState<Market | null>(null);

  const markets = MARKETS.map(m => ({
    ...marketSummaries[m],
    status: getMarketStatus(marketSummaries[m]),
  })).sort((a, b) => b.totalCharges - a.totalCharges);

  // Monthly fee rate chart — all markets
  const feeRateData = ALL_MONTHS.map(month => {
    const row: Record<string, string | number> = { month: formatMonth(month) };
    for (const m of MARKETS) {
      const md = marketSummaries[m].monthly.find(x => x.month === month);
      row[m] = md?.feeRate ?? 0;
    }
    return row;
  });

  // Monthly net payout by market
  const netData = ALL_MONTHS.map(month => {
    const row: Record<string, string | number> = { month: formatMonth(month) };
    for (const m of MARKETS) {
      const md = marketSummaries[m].monthly.find(x => x.month === month);
      row[m] = md?.net ?? 0;
    }
    return row;
  });

  // Filtered monthly detail for selected market
  const selectedSummary = selected ? marketSummaries[selected] : null;

  const selectedMonthlyData = selectedSummary
    ? selectedSummary.monthly.map(m => ({
        month: formatMonth(m.month),
        Revenue: Math.round(m.charges),
        "Order Fees": Math.round(Math.abs(m.fees)),
        "Service Fees": Math.round(Math.abs(m.svcFees)),
        Net: Math.round(m.net),
        feeRate: m.feeRate,
      }))
    : [];

  return (
    <DashboardLayout
      title="Marketplace Analysis"
      subtitle="Fee rates, profitability trends, and market-by-market comparison · Real transaction data"
    >
      {/* Market Cards */}
      <div className="grid grid-cols-5 gap-3 mb-6">
        {markets.map(({ market, flag, label, totalCharges, totalFees, totalSvcFees, totalNet, feeRate, allInFeeRate, status }) => {
          const cfg = STATUS_CONFIG[status];
          const isSelected = selected === market;
          return (
            <button
              key={market}
              onClick={() => setSelected(isSelected ? null : market)}
              className="rounded-xl border p-3 text-left transition-all duration-150 hover:shadow-md"
              style={{
                background: isSelected ? MARKET_COLORS[market] + "15" : cfg.bg,
                borderColor: isSelected ? MARKET_COLORS[market] : cfg.border,
                outline: isSelected ? `2px solid ${MARKET_COLORS[market]}` : undefined,
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xl">{flag}</span>
                <span className="text-xs font-semibold px-1.5 py-0.5 rounded"
                  style={{ background: cfg.badge, color: cfg.badgeText }}>
                  {cfg.label}
                </span>
              </div>
              <p className="text-xs font-bold text-gray-700 mb-1">{label.replace('Amazon.', '')}</p>
              <p className="text-lg font-bold" style={{ color: MARKET_COLORS[market], fontFamily: "'Space Grotesk', sans-serif" }}>
                {fmtEur(totalCharges)}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">revenue</p>
              <div className="mt-2 pt-2 border-t border-gray-200 grid grid-cols-2 gap-1">
                <div>
                  <p className="text-xs text-gray-400">Order fees</p>
                  <p className="text-xs font-semibold" style={{ color: feeRate > 55 ? '#dc2626' : '#d97706' }}>{fmtPct(feeRate)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">All-in</p>
                  <p className="text-xs font-semibold" style={{ color: allInFeeRate > 70 ? '#dc2626' : '#d97706' }}>{fmtPct(allInFeeRate)}</p>
                </div>
              </div>
              <p className="text-xs font-semibold mt-1.5" style={{ color: totalNet > 0 ? '#16a34a' : '#dc2626' }}>
                Net: {totalNet > 0 ? '+' : ''}{fmtEur(totalNet)}
              </p>
            </button>
          );
        })}
      </div>

      {/* Selected market detail */}
      {selectedSummary && (
        <div className="rounded-xl border bg-white shadow-sm p-5 mb-6">
          <div className="flex items-center gap-3 mb-4">
            <span className="text-2xl">{selectedSummary.flag}</span>
            <div>
              <h3 className="font-bold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                {selectedSummary.label} — Monthly Breakdown
              </h3>
              <p className="text-xs text-gray-400">Jan–Mar 10, 2026 · {selectedSummary.currency} → EUR</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-5">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={selectedMonthlyData} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} />
                <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} tickFormatter={v => `€${v}`} />
                <Tooltip formatter={(v: number, name: string) => [fmtEur(v), name]} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Revenue" fill="#93c5fd" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Order Fees" fill="#ef4444" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Service Fees" fill="#f97316" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Net" fill="#10b981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <div className="space-y-2">
              {selectedSummary.monthly.map(m => (
                <div key={m.month} className="rounded-lg border p-3 bg-gray-50">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-700">{formatMonth(m.month)}</span>
                    <span className="text-xs font-bold px-1.5 py-0.5 rounded"
                      style={{ background: m.feeRate > 55 ? '#fee2e2' : '#fef3c7', color: m.feeRate > 55 ? '#991b1b' : '#92400e' }}>
                      {fmtPct(m.feeRate)} order fee rate
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    <div><p className="text-gray-400">Revenue</p><p className="font-semibold text-gray-700">{fmtEur(m.charges)}</p></div>
                    <div><p className="text-gray-400">Order Fees</p><p className="font-semibold text-red-600">{fmtEur(Math.abs(m.fees))}</p></div>
                    <div><p className="text-gray-400">Svc Fees</p><p className="font-semibold text-orange-600">{fmtEur(Math.abs(m.svcFees))}</p></div>
                    <div><p className="text-gray-400">Net</p><p className="font-semibold" style={{ color: m.net > 0 ? '#16a34a' : '#dc2626' }}>{fmtEur(m.net)}</p></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-2 gap-5 mb-6">
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Order Fee Rate by Market — Monthly
          </h3>
          <p className="text-xs text-gray-400 mb-4">% of product charges taken as Amazon order fees</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={feeRateData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} />
              <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} tickFormatter={v => `${v}%`} domain={[30, 75]} />
              <Tooltip formatter={(v: number) => [`${v.toFixed(1)}%`]} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <ReferenceLine y={50} stroke="#ef4444" strokeDasharray="4 4"
                label={{ value: "50% danger", fontSize: 10, fill: "#ef4444", position: "right" }} />
              {MARKETS.map(m => (
                <Line key={m} type="monotone" dataKey={m} stroke={MARKET_COLORS[m]} strokeWidth={2.5} dot={{ r: 4 }}
                  strokeOpacity={selected && selected !== m ? 0.2 : 1} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Net Payout by Market — Monthly
          </h3>
          <p className="text-xs text-gray-400 mb-4">After all Amazon fees and rebates</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={netData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} />
              <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} tickFormatter={v => `€${v}`} />
              <Tooltip formatter={(v: number, name: string) => [fmtEur(v), name]} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <ReferenceLine y={0} stroke="#dc2626" strokeDasharray="4 4" />
              {MARKETS.map(m => (
                <Line key={m} type="monotone" dataKey={m} stroke={MARKET_COLORS[m]} strokeWidth={2.5} dot={{ r: 4 }}
                  strokeOpacity={selected && selected !== m ? 0.2 : 1} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Full Breakdown Table */}
      <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100">
          <h3 className="text-sm font-semibold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Full Fee Breakdown — Jan 1 – Mar 10, 2026
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">All-in rate = (order fees + service fees) / revenue</p>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Market</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Rebates</th>
                <th className="text-right">Order Fees</th>
                <th className="text-right">Order Fee %</th>
                <th className="text-right">Service Fees</th>
                <th className="text-right">Svc Fee %</th>
                <th className="text-right">All-In Rate</th>
                <th className="text-right">Net Payout</th>
                <th className="text-right">Orders</th>
                <th className="text-right">Refunds</th>
                <th className="text-right">Recommendation</th>
              </tr>
            </thead>
            <tbody>
              {markets.map(({ market, flag, label, totalCharges: tc, totalFees: tf, totalSvcFees: tsf, totalRebates: tr, totalNet: tn, totalOrders: to, totalRefunds: tref, feeRate, allInFeeRate: aifr, status }) => {
                const cfg = STATUS_CONFIG[status];
                return (
                  <tr key={market}
                    style={{ background: status === 'loss' ? '#fff5f5' : status === 'marginal' ? '#fffdf0' : undefined }}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="text-base">{flag}</span>
                        <span className="font-medium text-gray-800 text-xs">{label}</span>
                      </div>
                    </td>
                    <td className="text-right font-medium text-gray-800">{fmtEur(tc)}</td>
                    <td className="text-right text-amber-600">{fmtEur(Math.abs(tr))}</td>
                    <td className="text-right text-red-600 font-medium">{fmtEur(Math.abs(tf))}</td>
                    <td className="text-right">
                      <span className="font-semibold text-sm" style={{ color: feeRate > 55 ? '#dc2626' : feeRate > 45 ? '#d97706' : '#16a34a' }}>
                        {fmtPct(feeRate)}
                      </span>
                    </td>
                    <td className="text-right text-orange-600 font-medium">{fmtEur(Math.abs(tsf))}</td>
                    <td className="text-right text-orange-600">
                      {fmtPct(tc > 0 ? (Math.abs(tsf) / tc) * 100 : 0)}
                    </td>
                    <td className="text-right">
                      <span className="font-bold text-sm" style={{ color: aifr > 70 ? '#dc2626' : aifr > 55 ? '#d97706' : '#16a34a' }}>
                        {fmtPct(aifr)}
                      </span>
                    </td>
                    <td className="text-right font-semibold" style={{ color: tn > 0 ? '#16a34a' : '#dc2626' }}>
                      {tn > 0 ? '+' : ''}{fmtEur(tn)}
                    </td>
                    <td className="text-right text-gray-600">{to}</td>
                    <td className="text-right text-gray-500">{tref}</td>
                    <td className="text-right">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold"
                        style={{ background: cfg.badge, color: cfg.badgeText }}>
                        {ACTION_MAP[status]}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
