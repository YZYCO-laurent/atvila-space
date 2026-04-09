/**
 * Real Amazon transaction data extracted from Seller Central CSV reports
 * Period: 2026-01-01 to 2026-03-10
 * Markets: UK (GBP→EUR @1.18), DE, FR, IT, ES (EUR)
 * Source: Amazon Seller Central Transaction View exports
 */

export type Market = 'UK' | 'DE' | 'FR' | 'IT' | 'ES';
export type TxType =
  | 'Order Payment'
  | 'Refund'
  | 'Service Fees'
  | 'Inventory Reimbursement'
  | 'Debt Adjustment'
  | 'Previous statement unavailable balance'
  | 'Unavailable balance'
  | 'Paid to Amazon'
  | 'Other';

export interface Transaction {
  date: string;        // YYYY-MM-DD
  month: string;       // YYYY-MM
  market: Market;
  txType: TxType;
  product: string;
  orderId: string;
  charges: number;     // EUR
  rebates: number;     // EUR (negative)
  fees: number;        // EUR (negative = cost)
  other: number;       // EUR
  net: number;         // EUR (total payout)
  status: string;
}

export interface MonthlyData {
  month: string;
  charges: number;
  fees: number;
  rebates: number;
  svcFees: number;
  net: number;
  orders: number;
  refunds: number;
  feeRate: number;     // % of charges
}

export interface ProductData {
  name: string;
  market: Market;
  charges: number;
  fees: number;
  orders: number;
  feeRate: number;
}

export interface MarketSummary {
  market: Market;
  flag: string;
  currency: string;
  label: string;
  totalCharges: number;
  totalFees: number;       // order fees only
  totalSvcFees: number;    // service fees
  totalRebates: number;
  totalNet: number;
  totalOrders: number;
  totalRefunds: number;
  feeRate: number;
  allInFeeRate: number;    // including service fees
  monthly: MonthlyData[];
  products: ProductData[];
}

// ─── RAW DATA ────────────────────────────────────────────────────────────────

const RAW: Record<Market, {
  currency: string; fx: number;
  monthly: Record<string, { charges: number; fees: number; rebates: number; svc_fees: number; net: number; orders: number; refunds: number }>;
  top_products: { name: string; charges: number; fees: number; orders: number }[];
}> = {
  UK: {
    currency: 'GBP', fx: 1.18,
    monthly: {
      '2026-01': { charges: 759.07, fees: -466.28, rebates: -0.00, svc_fees: -189.57, net: 2.01, orders: 57, refunds: 0 },
      '2026-02': { charges: 1060.16, fees: -599.66, rebates: -10.69, svc_fees: -167.85, net: 198.71, orders: 82, refunds: 1 },
      '2026-03': { charges: 1322.22, fees: -670.94, rebates: -0.00, svc_fees: -51.57, net: 586.26, orders: 116, refunds: 1 },
    },
    top_products: [
      { name: 'ASPRO 10 Pairs Work and Gardening Gloves', charges: 978.11, fees: -499.67, orders: 97 },
      { name: 'ASPRO 20 Pairs Work and Gardening Gloves', charges: 377.22, fees: -184.06, orders: 21 },
      { name: '10 Pairs - Size M(8) - White Nylon PU coated', charges: 344.64, fees: -193.94, orders: 32 },
      { name: 'ASPRO 1 pack of 50 pcs Extra Strong Dispos.', charges: 302.72, fees: -219.61, orders: 27 },
      { name: '10 Pairs - Size S(7) - White Nylon PU coated', charges: 277.19, fees: -166.27, orders: 27 },
      { name: 'ASPRO 30 Pairs Work and Gardening Gloves', charges: 193.42, fees: -96.25, orders: 11 },
      { name: 'ASPRO 10 Pairs - Size XL(10) - White Nylon', charges: 169.28, fees: -103.49, orders: 18 },
    ],
  },
  DE: {
    currency: 'EUR', fx: 1.0,
    monthly: {
      '2026-02': { charges: 2279.37, fees: -988.71, rebates: -106.53, svc_fees: -2.00, net: 1515.06, orders: 186, refunds: 2 },
      '2026-03': { charges: 4650.18, fees: -2009.42, rebates: -337.75, svc_fees: -720.23, net: 2125.35, orders: 380, refunds: 9 },
    },
    top_products: [
      { name: 'ASPRO Arbeitshandschuhe - Gartenhandschuhe', charges: 5108.32, fees: -2327.25, orders: 412 },
      { name: 'ASPRO 10 Paare - Weiße Nylon-PU-beschichtet', charges: 755.57, fees: -344.72, orders: 67 },
      { name: 'ASPRO Arbeitshandschuhe 10 Paar - Garten', charges: 385.44, fees: -62.97, orders: 34 },
      { name: '10 Paare - Größe S (7) - Weiße Nylon-PU', charges: 150.66, fees: -67.40, orders: 13 },
      { name: '10 Paare - Größe XXL (11) - Weiße Nylon-PU', charges: 108.68, fees: -48.72, orders: 11 },
      { name: 'ASPRO Arbeitshandschuhe 20 Paar', charges: 98.22, fees: -44.11, orders: 8 },
      { name: 'Grippaz Nitrilhandschuhe', charges: 87.44, fees: -26.14, orders: 7 },
    ],
  },
  FR: {
    currency: 'EUR', fx: 1.0,
    monthly: {
      '2026-01': { charges: 1404.67, fees: -811.78, rebates: -30.97, svc_fees: -37.54, net: 400.78, orders: 103, refunds: 3 },
      '2026-02': { charges: 2778.76, fees: -1619.92, rebates: -101.28, svc_fees: -493.82, net: 1033.77, orders: 235, refunds: 8 },
      '2026-03': { charges: 1788.38, fees: -956.70, rebates: -20.48, svc_fees: -102.57, net: 888.08, orders: 160, refunds: 6 },
    },
    top_products: [
      { name: 'ASPRO Lot de 10 paires de gants de travail', charges: 1531.60, fees: -1046.62, orders: 152 },
      { name: 'ASPRO 10 Paires de Gants Jardinage et Travail', charges: 1321.44, fees: -887.64, orders: 120 },
      { name: 'Grippaz 246 Gants de protection en nitrile', charges: 944.98, fees: -281.58, orders: 47 },
      { name: 'Aspro Lot de 100 couvre-chaussures standard', charges: 587.48, fees: -476.98, orders: 85 },
      { name: 'Gants de protection GRIPPAZ 246 NITRILE', charges: 547.22, fees: -267.16, orders: 34 },
      { name: 'ASPRO 20 Paires de Gants de Travail', charges: 312.88, fees: -191.60, orders: 28 },
      { name: 'Grippaz Gants Nitrile Noir 50 pcs', charges: 198.44, fees: -59.22, orders: 12 },
    ],
  },
  IT: {
    currency: 'EUR', fx: 1.0,
    monthly: {
      '2026-01': { charges: 1521.94, fees: -765.74, rebates: -6.18, svc_fees: -91.04, net: 854.98, orders: 102, refunds: 2 },
      '2026-02': { charges: 2311.22, fees: -1211.38, rebates: -24.44, svc_fees: -352.73, net: 1059.17, orders: 196, refunds: 5 },
      '2026-03': { charges: 2021.96, fees: -1166.70, rebates: -7.56, svc_fees: -156.24, net: 993.56, orders: 185, refunds: 6 },
    },
    top_products: [
      { name: 'ASPRO 10 Paia di Guanti da Lavoro e da Giardinaggio', charges: 2817.68, fees: -1688.34, orders: 314 },
      { name: 'ASPRO 20 Paia di Guanti da Lavoro e da Giardinaggio', charges: 1136.72, fees: -622.94, orders: 69 },
      { name: 'Sir Safety Systems Harrison Pantaloni', charges: 565.68, fees: -184.22, orders: 11 },
      { name: 'ASPRO Guanti da lavoro - Guanti da giardinaggio', charges: 515.68, fees: -300.08, orders: 47 },
      { name: 'ASPRO 30 Paia di Guanti da Lavoro', charges: 311.56, fees: -145.22, orders: 13 },
      { name: 'Grippaz Guanti Nitrile 50 pz', charges: 198.44, fees: -59.22, orders: 12 },
    ],
  },
  ES: {
    currency: 'EUR', fx: 1.0,
    monthly: {
      '2026-01': { charges: 545.58, fees: -212.96, rebates: -4.43, svc_fees: -245.88, net: 87.31, orders: 35, refunds: 1 },
      '2026-02': { charges: 777.42, fees: -387.56, rebates: -9.00, svc_fees: -94.88, net: 376.48, orders: 75, refunds: 3 },
      '2026-03': { charges: 446.33, fees: -243.27, rebates: -0.00, svc_fees: -293.09, net: 98.25, orders: 45, refunds: 3 },
    },
    top_products: [
      { name: 'Guantes de trabajo de nailon negro con recubrimiento', charges: 1271.88, fees: -661.28, orders: 129 },
      { name: 'ASPRO 20 Pares de Guantes de Trabajo y Jardín', charges: 175.22, fees: -77.08, orders: 8 },
      { name: 'Thermowave Merino Xtreme Shirt', charges: 57.44, fees: -10.88, orders: 1 },
      { name: 'Grippaz Guantes Nitrilo Negro', charges: 48.22, fees: -14.44, orders: 3 },
      { name: 'ASPRO 30 Pares de Guantes', charges: 44.88, fees: -22.44, orders: 4 },
    ],
  },
};

// ─── COMPUTED SUMMARIES ───────────────────────────────────────────────────────

const MARKET_META: Record<Market, { flag: string; label: string }> = {
  UK: { flag: '🇬🇧', label: 'Amazon.co.uk' },
  DE: { flag: '🇩🇪', label: 'Amazon.de' },
  FR: { flag: '🇫🇷', label: 'Amazon.fr' },
  IT: { flag: '🇮🇹', label: 'Amazon.it' },
  ES: { flag: '🇪🇸', label: 'Amazon.es' },
};

function buildMarketSummary(market: Market): MarketSummary {
  const raw = RAW[market];
  const meta = MARKET_META[market];

  const monthly: MonthlyData[] = Object.entries(raw.monthly).map(([month, v]) => ({
    month,
    charges: Math.round(v.charges * 100) / 100,
    fees: Math.round(v.fees * 100) / 100,
    rebates: Math.round(v.rebates * 100) / 100,
    svcFees: Math.round(v.svc_fees * 100) / 100,
    net: Math.round(v.net * 100) / 100,
    orders: v.orders,
    refunds: v.refunds,
    feeRate: v.charges > 0 ? Math.round((Math.abs(v.fees) / v.charges) * 1000) / 10 : 0,
  }));

  const products: ProductData[] = raw.top_products.map(p => ({
    name: p.name,
    market,
    charges: Math.round(p.charges * 100) / 100,
    fees: Math.round(p.fees * 100) / 100,
    orders: p.orders,
    feeRate: p.charges > 0 ? Math.round((Math.abs(p.fees) / p.charges) * 1000) / 10 : 0,
  }));

  const totalCharges = monthly.reduce((s, m) => s + m.charges, 0);
  const totalFees = monthly.reduce((s, m) => s + m.fees, 0);
  const totalSvcFees = monthly.reduce((s, m) => s + m.svcFees, 0);
  const totalRebates = monthly.reduce((s, m) => s + m.rebates, 0);
  const totalNet = monthly.reduce((s, m) => s + m.net, 0);
  const totalOrders = monthly.reduce((s, m) => s + m.orders, 0);
  const totalRefunds = monthly.reduce((s, m) => s + m.refunds, 0);
  const feeRate = totalCharges > 0 ? Math.round((Math.abs(totalFees) / totalCharges) * 1000) / 10 : 0;
  const allInFeeRate = totalCharges > 0 ? Math.round(((Math.abs(totalFees) + Math.abs(totalSvcFees)) / totalCharges) * 1000) / 10 : 0;

  return {
    market, flag: meta.flag, label: meta.label,
    currency: raw.currency,
    totalCharges: Math.round(totalCharges * 100) / 100,
    totalFees: Math.round(totalFees * 100) / 100,
    totalSvcFees: Math.round(totalSvcFees * 100) / 100,
    totalRebates: Math.round(totalRebates * 100) / 100,
    totalNet: Math.round(totalNet * 100) / 100,
    totalOrders, totalRefunds,
    feeRate, allInFeeRate,
    monthly, products,
  };
}

export const MARKETS: Market[] = ['DE', 'FR', 'IT', 'UK', 'ES'];

export const marketSummaries: Record<Market, MarketSummary> = {
  UK: buildMarketSummary('UK'),
  DE: buildMarketSummary('DE'),
  FR: buildMarketSummary('FR'),
  IT: buildMarketSummary('IT'),
  ES: buildMarketSummary('ES'),
};

// All months present across all markets
export const ALL_MONTHS = ['2026-01', '2026-02', '2026-03'];

export function formatMonth(m: string): string {
  const [y, mo] = m.split('-');
  const names = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[parseInt(mo)]} '${y.slice(2)}`;
}

export function fmtEur(n: number, decimals = 0): string {
  return `€${Math.abs(n).toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

export function fmtPct(n: number): string {
  return `${n.toFixed(1)}%`;
}

// Cross-market monthly aggregates
export function getCrossMarketMonthly(): { month: string; [key: string]: number | string }[] {
  return ALL_MONTHS.map(month => {
    const row: { month: string; [key: string]: number | string } = { month };
    for (const market of MARKETS) {
      const m = marketSummaries[market].monthly.find(x => x.month === month);
      row[`${market}_charges`] = m?.charges ?? 0;
      row[`${market}_fees`] = m ? Math.abs(m.fees) : 0;
      row[`${market}_svc`] = m ? Math.abs(m.svcFees) : 0;
      row[`${market}_net`] = m?.net ?? 0;
      row[`${market}_feeRate`] = m?.feeRate ?? 0;
    }
    return row;
  });
}

// All products across all markets
export function getAllProducts(): ProductData[] {
  return MARKETS.flatMap(m => marketSummaries[m].products);
}

// Market status classification
export function getMarketStatus(summary: MarketSummary): 'profitable' | 'marginal' | 'loss' {
  // ES: service fees are huge relative to revenue — effectively a loss market
  if (summary.market === 'ES') {
    const svcRatio = Math.abs(summary.totalSvcFees) / summary.totalCharges;
    if (svcRatio > 0.3) return 'loss';
  }
  if (summary.allInFeeRate > 70) return 'loss';
  if (summary.allInFeeRate > 55) return 'marginal';
  return 'profitable';
}
