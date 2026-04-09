// Design: Operational Command Center — Products fee analysis with real CSV data
import { useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import {
  marketSummaries, MARKETS, Market, getAllProducts, fmtEur, fmtPct
} from "@/lib/transactionData";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, Cell, PieChart, Pie,
} from "recharts";

const MARKET_COLORS: Record<string, string> = {
  DE: "#3b82f6", FR: "#8b5cf6", IT: "#10b981", UK: "#f59e0b", ES: "#ef4444",
};

const MARKET_FLAGS: Record<string, string> = {
  DE: "🇩🇪", FR: "🇫🇷", IT: "🇮🇹", UK: "🇬🇧", ES: "🇪🇸",
};

export default function ProductsPage() {
  const [filterMarket, setFilterMarket] = useState<Market | "ALL">("ALL");

  const allProducts = getAllProducts();
  const filtered = filterMarket === "ALL"
    ? allProducts
    : allProducts.filter(p => p.market === filterMarket);

  const sorted = [...filtered].sort((a, b) => b.charges - a.charges);

  // Fee rate bar chart data (top 12 products)
  const feeRateData = sorted.slice(0, 12).map(p => ({
    name: p.name.length > 30 ? p.name.slice(0, 28) + '…' : p.name,
    feeRate: p.feeRate,
    market: p.market,
  }));

  // Pie chart: revenue distribution by market
  const pieData = MARKETS.map(m => ({
    name: `${MARKET_FLAGS[m]} ${m}`,
    value: Math.round(marketSummaries[m].totalCharges),
    color: MARKET_COLORS[m],
  }));

  // Fee composition pie
  const feeCompData = MARKETS.map(m => ({
    name: `${MARKET_FLAGS[m]} ${m}`,
    value: Math.round(Math.abs(marketSummaries[m].totalFees) + Math.abs(marketSummaries[m].totalSvcFees)),
    color: MARKET_COLORS[m],
  }));

  return (
    <DashboardLayout
      title="Product Fee Analysis"
      subtitle="Fee rates and profitability by product and marketplace · Real transaction data"
    >
      {/* Market Filter */}
      <div className="flex items-center gap-2 mb-6">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide mr-1">Filter:</span>
        {(['ALL', ...MARKETS] as (Market | 'ALL')[]).map(m => (
          <button
            key={m}
            onClick={() => setFilterMarket(m)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150"
            style={{
              background: filterMarket === m
                ? (m === 'ALL' ? '#1e293b' : MARKET_COLORS[m])
                : '#f1f5f9',
              color: filterMarket === m ? '#fff' : '#64748b',
            }}
          >
            {m === 'ALL' ? 'All Markets' : `${MARKET_FLAGS[m]} ${m}`}
          </button>
        ))}
        <span className="ml-auto text-xs text-gray-400">{sorted.length} products shown</span>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-3 gap-5 mb-6">
        {/* Fee Rate by Product */}
        <div className="col-span-2 rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Order Fee Rate by Product (Top 12)
          </h3>
          <p className="text-xs text-gray-400 mb-4">% of product charges taken as Amazon order fees · Red = above 60%</p>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={feeRateData} layout="vertical" margin={{ left: 8, right: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 10, fill: "#9ca3af" }} tickFormatter={v => `${v}%`} domain={[0, 90]} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#374151" }} width={200} />
              <Tooltip formatter={(v: number) => [`${v.toFixed(1)}%`, "Fee Rate"]} />
              <Bar dataKey="feeRate" radius={[0, 4, 4, 0]}>
                {feeRateData.map((entry, i) => (
                  <Cell key={i} fill={entry.feeRate > 60 ? '#ef4444' : entry.feeRate > 50 ? '#f97316' : entry.feeRate > 40 ? '#f59e0b' : '#10b981'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Revenue & Fee Pie */}
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Revenue by Market
          </h3>
          <p className="text-xs text-gray-400 mb-2">Share of total revenue</p>
          <ResponsiveContainer width="100%" height={140}>
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={60}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={9}>
                {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip formatter={(v: number) => [fmtEur(v), "Revenue"]} />
            </PieChart>
          </ResponsiveContainer>
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5 mt-3" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Total Fees by Market
          </h3>
          <p className="text-xs text-gray-400 mb-2">Order + service fees paid</p>
          <ResponsiveContainer width="100%" height={140}>
            <PieChart>
              <Pie data={feeCompData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={60}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={9}>
                {feeCompData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip formatter={(v: number) => [fmtEur(v), "Fees"]} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Product Table */}
      <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100">
          <h3 className="text-sm font-semibold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Product-Level Fee Breakdown — Jan 1 – Mar 10, 2026
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">Sorted by revenue · Red rows = fee rate above 60%</p>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Market</th>
                <th>Product</th>
                <th className="text-right">Orders</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Order Fees</th>
                <th className="text-right">Fee Rate</th>
                <th className="text-right">Net Revenue</th>
                <th className="text-right">Avg Rev/Order</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p, i) => {
                const net = p.charges + p.fees;
                const avgOrder = p.orders > 0 ? p.charges / p.orders : 0;
                return (
                  <tr key={i} style={{ background: p.feeRate > 60 ? '#fff5f5' : p.feeRate > 50 ? '#fffdf0' : undefined }}>
                    <td>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold"
                        style={{ background: MARKET_COLORS[p.market] + '20', color: MARKET_COLORS[p.market] }}>
                        {MARKET_FLAGS[p.market]} {p.market}
                      </span>
                    </td>
                    <td>
                      <p className="text-xs text-gray-700 max-w-xs" title={p.name}>{p.name}</p>
                    </td>
                    <td className="text-right text-gray-600">{p.orders}</td>
                    <td className="text-right font-medium text-gray-800">{fmtEur(p.charges)}</td>
                    <td className="text-right text-red-600 font-medium">{fmtEur(Math.abs(p.fees))}</td>
                    <td className="text-right">
                      <span className="font-bold text-sm" style={{ color: p.feeRate > 60 ? '#dc2626' : p.feeRate > 50 ? '#d97706' : '#16a34a' }}>
                        {fmtPct(p.feeRate)}
                      </span>
                    </td>
                    <td className="text-right font-medium" style={{ color: net > 0 ? '#374151' : '#dc2626' }}>
                      {fmtEur(net)}
                    </td>
                    <td className="text-right text-gray-500">{fmtEur(avgOrder, 2)}</td>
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
