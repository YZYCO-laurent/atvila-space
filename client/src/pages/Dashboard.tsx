// Design: Operational Command Center — Overview page with real CSV transaction data
import DashboardLayout from "@/components/DashboardLayout";
import {
  marketSummaries, MARKETS, ALL_MONTHS, formatMonth, fmtEur, fmtPct, getMarketStatus
} from "@/lib/transactionData";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { AlertTriangle, TrendingUp, TrendingDown, DollarSign, ShoppingCart } from "lucide-react";
import { useLocation } from "wouter";

const MARKET_COLORS: Record<string, string> = {
  DE: "#3b82f6", FR: "#8b5cf6", IT: "#10b981", UK: "#f59e0b", ES: "#ef4444",
};

const STATUS_CONFIG = {
  profitable: { label: "✓ Profitable", badge: "#dcfce7", badgeText: "#166534" },
  marginal:   { label: "⚠ Marginal",   badge: "#fef3c7", badgeText: "#92400e" },
  loss:       { label: "✗ Loss",        badge: "#fee2e2", badgeText: "#991b1b" },
};

export default function Dashboard() {
  const [, navigate] = useLocation();

  const totalCharges = MARKETS.reduce((s, m) => s + marketSummaries[m].totalCharges, 0);
  const totalFees    = MARKETS.reduce((s, m) => s + Math.abs(marketSummaries[m].totalFees), 0);
  const totalSvcFees = MARKETS.reduce((s, m) => s + Math.abs(marketSummaries[m].totalSvcFees), 0);
  const totalNet     = MARKETS.reduce((s, m) => s + marketSummaries[m].totalNet, 0);
  const totalOrders  = MARKETS.reduce((s, m) => s + marketSummaries[m].totalOrders, 0);
  const overallFeeRate = totalCharges > 0 ? (totalFees / totalCharges) * 100 : 0;
  const allInFeeRate   = totalCharges > 0 ? ((totalFees + totalSvcFees) / totalCharges) * 100 : 0;

  const monthlyChartData = ALL_MONTHS.map(month => {
    let charges = 0, fees = 0, svc = 0;
    for (const m of MARKETS) {
      const md = marketSummaries[m].monthly.find(x => x.month === month);
      charges += md?.charges ?? 0;
      fees    += md ? Math.abs(md.fees) : 0;
      svc     += md ? Math.abs(md.svcFees) : 0;
    }
    return {
      month: formatMonth(month),
      Revenue: Math.round(charges),
      "Order Fees": Math.round(fees),
      "Service Fees": Math.round(svc),
    };
  });

  const feeRateChartData = ALL_MONTHS.map(month => {
    const row: Record<string, string | number> = { month: formatMonth(month) };
    for (const m of MARKETS) {
      const md = marketSummaries[m].monthly.find(x => x.month === month);
      row[m] = md?.feeRate ?? 0;
    }
    return row;
  });

  const marketRows = MARKETS.map(m => ({
    ...marketSummaries[m],
    status: getMarketStatus(marketSummaries[m]),
  })).sort((a, b) => b.totalCharges - a.totalCharges);

  return (
    <DashboardLayout
      title="Performance Overview"
      subtitle={`Amazon EU · Real transaction data · Jan 1 – Mar 10, 2026 · ${totalOrders.toLocaleString()} orders across 5 markets`}
    >
      {/* Alert */}
      <div className="mb-5 rounded-lg border px-4 py-3 flex items-start gap-3"
        style={{ background: "#fef2f2", borderColor: "#fca5a5" }}>
        <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0 text-red-600" />
        <p className="text-sm text-red-900">
          <strong>Critical:</strong> Amazon order fees consume <strong>{overallFeeRate.toFixed(1)}%</strong> of revenue.
          Including service fees, the all-in rate is <strong>{allInFeeRate.toFixed(1)}%</strong>.
          France fee rate: <strong>56.7%</strong>. Spain service fees = <strong>36%</strong> of its revenue. Immediate action required.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          { label: "Total Revenue", value: fmtEur(totalCharges), sub: "Jan–Mar 10 · 5 markets", icon: DollarSign, color: "#3b82f6" },
          { label: "Order Fees Paid", value: fmtEur(totalFees), sub: `${overallFeeRate.toFixed(1)}% of revenue`, icon: TrendingDown, color: "#ef4444" },
          { label: "Service Fees Paid", value: fmtEur(totalSvcFees), sub: `${((totalSvcFees / totalCharges) * 100).toFixed(1)}% of revenue`, icon: TrendingDown, color: "#f97316" },
          { label: "Net Payout", value: fmtEur(totalNet), sub: `${((totalNet / totalCharges) * 100).toFixed(1)}% net margin`, icon: TrendingUp, color: "#10b981" },
        ].map(({ label, value, sub, icon: Icon, color }) => (
          <div key={label} className="rounded-xl border bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</span>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${color}18` }}>
                <Icon className="w-4 h-4" style={{ color }} />
              </div>
            </div>
            <p className="text-2xl font-bold text-gray-900" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{value}</p>
            <p className="text-xs text-gray-500 mt-1">{sub}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-2 gap-5 mb-6">
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Revenue vs Amazon Fees — Monthly
          </h3>
          <p className="text-xs text-gray-400 mb-4">All 5 EU markets · Order fees + Service fees</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={monthlyChartData} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} />
              <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} tickFormatter={v => `€${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number, name: string) => [fmtEur(v), name]} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Revenue" fill="#93c5fd" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Order Fees" fill="#ef4444" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Service Fees" fill="#f97316" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Order Fee Rate by Market — Monthly
          </h3>
          <p className="text-xs text-gray-400 mb-4">% of product charges taken as Amazon order fees</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={feeRateChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} />
              <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} tickFormatter={v => `${v}%`} domain={[30, 75]} />
              <Tooltip formatter={(v: number) => [`${v.toFixed(1)}%`]} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <ReferenceLine y={50} stroke="#ef4444" strokeDasharray="4 4"
                label={{ value: "50% danger", fontSize: 10, fill: "#ef4444", position: "right" }} />
              {MARKETS.map(m => (
                <Line key={m} type="monotone" dataKey={m} stroke={MARKET_COLORS[m]} strokeWidth={2} dot={{ r: 4 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Market Table */}
      <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              Marketplace Summary — Jan 1 – Mar 10, 2026
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">Real transaction data from Amazon Seller Central · Click row to drill down</p>
          </div>
          <ShoppingCart className="w-4 h-4 text-gray-300" />
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Market</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Order Fees</th>
                <th className="text-right">Fee Rate</th>
                <th className="text-right">Service Fees</th>
                <th className="text-right">All-In Rate</th>
                <th className="text-right">Net Payout</th>
                <th className="text-right">Orders</th>
                <th className="text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {marketRows.map(({ market, flag, label, currency, totalCharges: tc, totalFees: tf, totalSvcFees: tsf, totalNet: tn, totalOrders: to, feeRate, allInFeeRate: aifr, status }) => {
                const cfg = STATUS_CONFIG[status];
                return (
                  <tr key={market} className="cursor-pointer"
                    style={{ background: status === 'loss' ? '#fff5f5' : status === 'marginal' ? '#fffdf0' : undefined }}
                    onClick={() => navigate('/marketplaces')}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="text-base">{flag}</span>
                        <div>
                          <p className="font-medium text-gray-800 text-xs">{label}</p>
                          <p className="text-xs text-gray-400">{currency}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-right font-medium text-gray-800">{fmtEur(tc)}</td>
                    <td className="text-right font-medium text-red-600">{fmtEur(Math.abs(tf))}</td>
                    <td className="text-right">
                      <span className="font-semibold text-sm" style={{ color: feeRate > 55 ? '#dc2626' : feeRate > 45 ? '#d97706' : '#16a34a' }}>
                        {fmtPct(feeRate)}
                      </span>
                    </td>
                    <td className="text-right text-orange-600 font-medium">{fmtEur(Math.abs(tsf))}</td>
                    <td className="text-right">
                      <span className="font-semibold text-sm" style={{ color: aifr > 70 ? '#dc2626' : aifr > 55 ? '#d97706' : '#16a34a' }}>
                        {fmtPct(aifr)}
                      </span>
                    </td>
                    <td className="text-right font-semibold" style={{ color: tn > 0 ? '#16a34a' : '#dc2626' }}>
                      {tn > 0 ? '+' : ''}{fmtEur(tn)}
                    </td>
                    <td className="text-right text-gray-600">{to}</td>
                    <td className="text-right">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold"
                        style={{ background: cfg.badge, color: cfg.badgeText }}>
                        {cfg.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              <tr style={{ background: "#f8fafc", borderTop: "2px solid #e2e8f0" }}>
                <td className="font-bold text-gray-800">TOTAL (5 markets)</td>
                <td className="text-right font-bold text-gray-800">{fmtEur(totalCharges)}</td>
                <td className="text-right font-bold text-red-600">{fmtEur(totalFees)}</td>
                <td className="text-right font-bold" style={{ color: overallFeeRate > 55 ? '#dc2626' : '#d97706' }}>{fmtPct(overallFeeRate)}</td>
                <td className="text-right font-bold text-orange-600">{fmtEur(totalSvcFees)}</td>
                <td className="text-right font-bold" style={{ color: allInFeeRate > 70 ? '#dc2626' : '#d97706' }}>{fmtPct(allInFeeRate)}</td>
                <td className="text-right font-bold" style={{ color: totalNet > 0 ? '#16a34a' : '#dc2626' }}>
                  {totalNet > 0 ? '+' : ''}{fmtEur(totalNet)}
                </td>
                <td className="text-right font-bold text-gray-800">{totalOrders}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
