// Design: Operational Command Center — Fee Audit action plan with real CSV data
import DashboardLayout from "@/components/DashboardLayout";
import {
  marketSummaries, MARKETS, ALL_MONTHS, formatMonth, fmtEur, fmtPct, getMarketStatus
} from "@/lib/transactionData";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, Cell,
} from "recharts";
import { AlertTriangle, CheckCircle, XCircle, Clock } from "lucide-react";

const MARKET_FLAGS: Record<string, string> = {
  DE: "🇩🇪", FR: "🇫🇷", IT: "🇮🇹", UK: "🇬🇧", ES: "🇪🇸",
};

const URGENCY_CONFIG = {
  critical: { label: "Critical", bg: "#fee2e2", text: "#991b1b", icon: XCircle, iconColor: "#dc2626" },
  high:     { label: "High",     bg: "#fef3c7", text: "#92400e", icon: AlertTriangle, iconColor: "#d97706" },
  medium:   { label: "Medium",   bg: "#dbeafe", text: "#1e40af", icon: Clock, iconColor: "#3b82f6" },
  low:      { label: "Low",      bg: "#dcfce7", text: "#166534", icon: CheckCircle, iconColor: "#16a34a" },
};

const ACTION_PLAN = [
  {
    urgency: "critical" as const,
    market: "ES",
    title: "Pause or Exit Amazon.es",
    detail: "Spain's service fees (€634) represent 36% of its €1,769 revenue. All-in fee rate is 83.7%. The market is structurally unprofitable at current volume. Minimum viable monthly revenue to break even at current service fee level: ~€3,500.",
    impact: "Save ~€634/quarter in service fees immediately",
    effort: "1 day",
  },
  {
    urgency: "critical" as const,
    market: "FR",
    title: "Audit Amazon.fr Order Fee Structure",
    detail: "France has a 56.7% order fee rate — the highest of all markets. The shoe covers product (Aspro 100 couvre-chaussures) has an 81% fee rate. These products should be reviewed for price increases or removal from FR catalog.",
    impact: "Reducing FR fee rate to 45% saves ~€1,200/quarter",
    effort: "1 week",
  },
  {
    urgency: "high" as const,
    market: "DE",
    title: "Investigate Germany March Service Fee Spike",
    detail: "Germany's service fees jumped from €2 (Feb) to €720 (Mar) — a 35,900% increase. This is almost certainly a one-time charge (storage, long-term storage fee, or account adjustment). Identify and dispute if incorrect.",
    impact: "Potential €720 recovery if erroneous",
    effort: "1 day",
  },
  {
    urgency: "high" as const,
    market: "IT",
    title: "Investigate Italy Service Fee Spike in Feb",
    detail: "Italy's service fees jumped from €91 (Jan) to €353 (Feb) before dropping to €156 (Mar). This pattern suggests a storage fee spike or account-level charge. Review the Feb statement line-by-line for FBA storage surcharges.",
    impact: "Potential €200+/month recovery if storage optimized",
    effort: "2 days",
  },
  {
    urgency: "medium" as const,
    market: "UK",
    title: "Resolve UK January Service Fee Root Cause",
    detail: "UK paid £189.57 (~€224) in service fees in January against only £759 revenue — a 25% service fee rate. This improved dramatically in Feb/Mar. Ensure January's cause (likely long-term storage) is resolved permanently.",
    impact: "Prevent recurrence of £190/month service fee burden",
    effort: "3 days",
  },
  {
    urgency: "medium" as const,
    market: "FR",
    title: "Review France February Service Fee Spike",
    detail: "France service fees hit €494 in February (18% of revenue) before dropping to €103 in March. Identify the root cause — likely FBA storage or a subscription fee — and prevent recurrence.",
    impact: "Prevent €390 excess service fees per quarter",
    effort: "2 days",
  },
  {
    urgency: "low" as const,
    market: "DE",
    title: "Scale Germany — Best Performing Market",
    detail: "Germany has the lowest order fee rate (43.3%) and highest revenue (€6,930). Increasing DE ad spend or expanding product catalog here will yield the best ROI since fees are lowest and volume is highest.",
    impact: "Each €1,000 additional DE revenue yields ~€567 net",
    effort: "Ongoing",
  },
  {
    urgency: "low" as const,
    market: "UK",
    title: "Monitor UK Improvement Trend",
    detail: "UK fee rate improved from 61.4% (Jan) to 50.7% (Mar). This positive trend should be monitored. If March's rate holds, UK becomes a viable growth market. Continue optimizing product mix.",
    impact: "Potential to grow UK to €2,000+/month net",
    effort: "Ongoing",
  },
];

export default function FeeAuditPage() {
  const totalCharges = MARKETS.reduce((s, m) => s + marketSummaries[m].totalCharges, 0);
  const totalFees    = MARKETS.reduce((s, m) => s + Math.abs(marketSummaries[m].totalFees), 0);
  const totalSvcFees = MARKETS.reduce((s, m) => s + Math.abs(marketSummaries[m].totalSvcFees), 0);
  const totalNet     = MARKETS.reduce((s, m) => s + marketSummaries[m].totalNet, 0);

  const criticalCount = ACTION_PLAN.filter(a => a.urgency === 'critical').length;
  const highCount = ACTION_PLAN.filter(a => a.urgency === 'high').length;

  // Market fee rate comparison bar chart
  const feeRateBarData = MARKETS.map(m => {
    const s = marketSummaries[m];
    return {
      market: `${MARKET_FLAGS[m]} ${m}`,
      "Order Fee %": s.feeRate,
      "Service Fee %": s.totalCharges > 0 ? Math.round((Math.abs(s.totalSvcFees) / s.totalCharges) * 1000) / 10 : 0,
    };
  }).sort((a, b) => (b["Order Fee %"] + b["Service Fee %"]) - (a["Order Fee %"] + a["Service Fee %"]));

  // Monthly net payout by market
  const monthlyNetData = ALL_MONTHS.map(month => {
    const row: Record<string, string | number> = { month: formatMonth(month) };
    for (const m of MARKETS) {
      const md = marketSummaries[m].monthly.find(x => x.month === month);
      row[m] = md?.net ?? 0;
    }
    return row;
  });

  const MARKET_COLORS: Record<string, string> = {
    DE: "#3b82f6", FR: "#8b5cf6", IT: "#10b981", UK: "#f59e0b", ES: "#ef4444",
  };

  return (
    <DashboardLayout
      title="Fee Audit & Action Plan"
      subtitle="Root cause analysis and prioritized actions based on real transaction data · Jan 1 – Mar 10, 2026"
    >
      {/* Summary Cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="rounded-xl border p-4 shadow-sm" style={{ background: "#fef2f2", borderColor: "#fca5a5" }}>
          <p className="text-xs font-semibold uppercase tracking-wide text-red-500 mb-1">Total Fees Paid</p>
          <p className="text-2xl font-bold text-red-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{fmtEur(totalFees + totalSvcFees)}</p>
          <p className="text-xs text-red-500 mt-1">Order + Service fees combined</p>
        </div>
        <div className="rounded-xl border p-4 shadow-sm" style={{ background: "#fff7ed", borderColor: "#fed7aa" }}>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-500 mb-1">Service Fees</p>
          <p className="text-2xl font-bold text-orange-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{fmtEur(totalSvcFees)}</p>
          <p className="text-xs text-orange-500 mt-1">{fmtPct((totalSvcFees / totalCharges) * 100)} of revenue — partially avoidable</p>
        </div>
        <div className="rounded-xl border p-4 shadow-sm" style={{ background: "#fffbeb", borderColor: "#fcd34d" }}>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-600 mb-1">Priority Actions</p>
          <p className="text-2xl font-bold text-amber-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{criticalCount} Critical · {highCount} High</p>
          <p className="text-xs text-amber-600 mt-1">Require immediate attention</p>
        </div>
        <div className="rounded-xl border p-4 shadow-sm" style={{ background: "#f0fdf4", borderColor: "#86efac" }}>
          <p className="text-xs font-semibold uppercase tracking-wide text-green-600 mb-1">Net Payout</p>
          <p className="text-2xl font-bold text-green-700" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{fmtEur(totalNet)}</p>
          <p className="text-xs text-green-600 mt-1">{fmtPct((totalNet / totalCharges) * 100)} net margin after all fees</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-2 gap-5 mb-6">
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            All-In Fee Rate by Market (Order + Service)
          </h3>
          <p className="text-xs text-gray-400 mb-4">Stacked: order fees + service fees as % of revenue</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={feeRateBarData} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="market" tick={{ fontSize: 11, fill: "#9ca3af" }} />
              <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} tickFormatter={v => `${v}%`} domain={[0, 100]} />
              <Tooltip formatter={(v: number, name: string) => [`${v.toFixed(1)}%`, name]} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Order Fee %" stackId="a" fill="#ef4444" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Service Fee %" stackId="a" fill="#f97316" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-0.5" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Monthly Net Payout by Market
          </h3>
          <p className="text-xs text-gray-400 mb-4">After all Amazon fees · Shows which markets are actually paying out</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={monthlyNetData} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} />
              <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} tickFormatter={v => `€${v}`} />
              <Tooltip formatter={(v: number, name: string) => [fmtEur(v), name]} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {MARKETS.map(m => (
                <Bar key={m} dataKey={m} fill={MARKET_COLORS[m]} radius={[3, 3, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Action Plan */}
      <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100">
          <h3 className="text-sm font-semibold text-gray-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Prioritized Action Plan — 8 Items
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">Based on real transaction data analysis · Ordered by urgency</p>
        </div>
        <div className="divide-y divide-gray-100">
          {ACTION_PLAN.map((action, i) => {
            const cfg = URGENCY_CONFIG[action.urgency];
            const Icon = cfg.icon;
            return (
              <div key={i} className="px-5 py-4 flex items-start gap-4">
                <div className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                  style={{ background: cfg.iconColor }}>
                  {i + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold"
                      style={{ background: cfg.bg, color: cfg.text }}>
                      <Icon className="w-3 h-3" />
                      {cfg.label}
                    </span>
                    <span className="text-base">{MARKET_FLAGS[action.market]}</span>
                    <span className="text-sm font-semibold text-gray-800">{action.title}</span>
                  </div>
                  <p className="text-xs text-gray-600 mb-2 leading-relaxed">{action.detail}</p>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="text-green-700 font-medium">💰 {action.impact}</span>
                    <span className="text-gray-400">⏱ Effort: {action.effort}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Root Cause Analysis */}
      <div className="mt-5 rounded-xl border bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-800 mb-3" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
          Root Cause Analysis — Why Are Fees So High?
        </h3>
        <div className="grid grid-cols-3 gap-4">
          {[
            { title: "1. Service Fee Spikes", desc: "Irregular service fees (storage, long-term storage, account fees) are the biggest variable cost. DE spiked €720 in March, IT spiked €353 in Feb, UK spiked £190 in Jan. These are partially controllable.", color: "#ef4444" },
            { title: "2. High-Fee Products in FR", desc: "France's shoe covers product has an 81% fee rate, dragging the entire market to 56.7%. A single product category is making the whole market appear unprofitable.", color: "#f97316" },
            { title: "3. ES Volume Too Low", desc: "Spain's fixed service fees (€634) are too large relative to its revenue (€1,769). This is a scale problem — either grow ES to €3,500+/month or exit entirely.", color: "#8b5cf6" },
          ].map(item => (
            <div key={item.title} className="rounded-lg p-3 border-l-4" style={{ borderLeftColor: item.color, background: item.color + "08" }}>
              <p className="text-xs font-semibold text-gray-800 mb-1" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{item.title}</p>
              <p className="text-xs text-gray-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
