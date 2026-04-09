// Design: Operational Command Center — dark sidebar, Space Grotesk headings, Inter body
// Module: FBM Orders Analysis — parse Amazon FBM order CSV, match to internal SKUs,
//         group by SKU, show marketplace breakdown, download PDF report.
// All data stored in browser memory (localStorage for SKU map, sessionStorage for parsed orders).

import { useState, useCallback, useRef, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  Upload,
  FileText,
  Settings,
  Download,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Package,
  ShoppingBag,
  Euro,
  TrendingUp,
  AlertCircle,
  Globe,
} from "lucide-react";
import { toast } from "sonner";

// ─── DEFAULT SKU MAPPING ─────────────────────────────────────────────────────
const DEFAULT_SKU_MAP: Record<string, string> = {
  "5002-8EU-10NEW": "5002-8EU-10",
  "ZM-D5Q5-R6J8": "GRIPPAZ-246OR-L",
  "D2-M9CV-XNT3": "GRIPPAZ-246BL-XL",
  "NS-8TT0-EDC6": "GRIPPAZ-246BL-L",
  "A7-HSY4-ZZXD": "GRIPPAZ-246BL-S",
  "I6-62BL-2FSH": "GRIPPAZ-246BL-M",
  "GZ-2A72-YEW3": "GRIPPAZ-246BL-S",
  "GUIDE_761_9D.": "GUIDE_761_9D.",
  "GUIDE_761_10D.": "GUIDE_761_10D.",
  "GUIDE_761_11D.": "GUIDE_761_11D.",
  "YZ-NB67-7LO7": "GRIPPAZ-246BL-XXL",
  "4W-8QAH-GBG1": "GRIPPAZ-246OR-S",
  "3M 1271": "3M 1271",
  "5002-10EU-10-FBM": "5002-10EU-10",
  "5002-11EU-10-FBM": "5002-11EU-10",
  "5002-9EU-10-FBM": "5002-9EU-10",
  "5002-7EU-10-FBM": "5002-7EU-10",
  "GRIPPAZ-308DB-L": "GRIPPAZ-308DB-L",
  "PK-8ZJO-OJWY": "PK-8ZJO-OJWY",
  "OH-0Y93-PFEC": "OH-0Y93-PFEC",
};

const SKU_MAP_STORAGE_KEY = "atvila_sku_map_v1";

function loadSkuMap(): Record<string, string> {
  try {
    const stored = localStorage.getItem(SKU_MAP_STORAGE_KEY);
    if (stored) return { ...DEFAULT_SKU_MAP, ...JSON.parse(stored) };
  } catch {}
  return { ...DEFAULT_SKU_MAP };
}

function saveSkuMap(map: Record<string, string>) {
  try {
    localStorage.setItem(SKU_MAP_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

// ─── TYPES ───────────────────────────────────────────────────────────────────
interface FbmOrder {
  orderId: string;
  orderItemId: string;
  purchaseDate: string;
  sku: string;
  internalSku: string;
  productName: string;
  qty: number;
  currency: string;
  itemPrice: number;
  itemTax: number;
  shippingPrice: number;
  shippingTax: number;
  salesChannel: string;
  isBusinessOrder: boolean;
}

interface SkuGroup {
  amazonSku: string;
  internalSku: string;
  productName: string;
  orders: number;
  qty: number;
  grossRevenue: number;
  taxAmount: number;
  netRevenue: number;
  shippingRevenue: number;
  avgUnitPrice: number;
  markets: Record<string, { orders: number; qty: number; gross: number }>;
  isMapped: boolean;
}

// ─── CSV PARSER ──────────────────────────────────────────────────────────────
function parseFbmCsv(text: string, skuMap: Record<string, string>): FbmOrder[] {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes("\t") ? "\t" : ",";

  function parseLine(line: string): string[] {
    const fields: string[] = [];
    let current = "";
    let inQ = false;
    for (const ch of line) {
      if (ch === '"') { inQ = !inQ; }
      else if (ch === delimiter && !inQ) { fields.push(current.trim()); current = ""; }
      else { current += ch; }
    }
    fields.push(current.trim());
    return fields;
  }

  const header = parseLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, "-"));
  const col = (name: string) => header.findIndex((h) => h.includes(name));

  const orderIdCol = col("order-id");
  const orderItemIdCol = col("order-item-id");
  const dateCol = col("purchase-date");
  const skuCol = col("sku");
  const nameCol = col("product-name");
  const qtyCol = col("quantity-purchased");
  const currencyCol = col("currency");
  const priceCol = col("item-price");
  const taxCol = col("item-tax");
  const shipPriceCol = col("shipping-price");
  const shipTaxCol = col("shipping-tax");
  const channelCol = col("sales-channel");
  const businessCol = col("is-business-order");

  const orders: FbmOrder[] = [];
  for (let i = 1; i < lines.length; i++) {
    const r = parseLine(lines[i]);
    if (r.length < 8) continue;
    const sku = (r[skuCol] || "").replace(/"/g, "").trim();
    if (!sku) continue;
    const internalSku = skuMap[sku] || sku;
    orders.push({
      orderId: r[orderIdCol] || "",
      orderItemId: r[orderItemIdCol] || "",
      purchaseDate: (r[dateCol] || "").slice(0, 10),
      sku,
      internalSku,
      productName: (r[nameCol] || "").replace(/"/g, "").slice(0, 80),
      qty: parseInt(r[qtyCol] || "1") || 1,
      currency: r[currencyCol] || "EUR",
      itemPrice: parseFloat(r[priceCol] || "0") || 0,
      itemTax: parseFloat(r[taxCol] || "0") || 0,
      shippingPrice: parseFloat(r[shipPriceCol] || "0") || 0,
      shippingTax: parseFloat(r[shipTaxCol] || "0") || 0,
      salesChannel: r[channelCol] || "Unknown",
      isBusinessOrder: (r[businessCol] || "").toLowerCase() === "true",
    });
  }
  return orders;
}

function groupBySku(orders: FbmOrder[]): SkuGroup[] {
  const map = new Map<string, SkuGroup>();
  for (const o of orders) {
    const key = o.sku;
    if (!map.has(key)) {
      map.set(key, {
        amazonSku: o.sku,
        internalSku: o.internalSku,
        productName: o.productName,
        orders: 0,
        qty: 0,
        grossRevenue: 0,
        taxAmount: 0,
        netRevenue: 0,
        shippingRevenue: 0,
        avgUnitPrice: 0,
        markets: {},
        isMapped: o.sku !== o.internalSku,
      });
    }
    const g = map.get(key)!;
    g.orders += 1;
    g.qty += o.qty;
    g.grossRevenue += o.itemPrice;
    g.taxAmount += o.itemTax;
    g.netRevenue += o.itemPrice - o.itemTax;
    g.shippingRevenue += o.shippingPrice;
    const mkt = o.salesChannel.replace("Amazon.", "").toUpperCase();
    if (!g.markets[mkt]) g.markets[mkt] = { orders: 0, qty: 0, gross: 0 };
    g.markets[mkt].orders += 1;
    g.markets[mkt].qty += o.qty;
    g.markets[mkt].gross += o.itemPrice;
  }
  const groups = Array.from(map.values());
  for (const g of groups) {
    g.avgUnitPrice = g.qty > 0 ? g.grossRevenue / g.qty : 0;
  }
  return groups.sort((a, b) => b.grossRevenue - a.grossRevenue);
}

// ─── FORMATTERS ──────────────────────────────────────────────────────────────
const fmt = (n: number, decimals = 2) =>
  n.toLocaleString("en-EU", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

const CHART_COLORS = [
  "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
  "#06b6d4", "#f97316", "#84cc16", "#ec4899", "#6366f1",
];

const MARKET_FLAGS: Record<string, string> = {
  DE: "🇩🇪", FR: "🇫🇷", IT: "🇮🇹", ES: "🇪🇸", UK: "🇬🇧",
  NL: "🇳🇱", BE: "🇧🇪", PL: "🇵🇱", SE: "🇸🇪", AE: "🇦🇪", SA: "🇸🇦",
};

// ─── PDF GENERATOR ───────────────────────────────────────────────────────────
function generatePdfReport(orders: FbmOrder[], groups: SkuGroup[], fileName: string) {
  const dateRange = orders.length > 0
    ? `${orders.reduce((a, b) => a < b.purchaseDate ? a : b.purchaseDate, orders[0].purchaseDate)} – ${orders.reduce((a, b) => a > b.purchaseDate ? a : b.purchaseDate, orders[0].purchaseDate)}`
    : "N/A";

  const totalGross = groups.reduce((s, g) => s + g.grossRevenue, 0);
  const totalNet = groups.reduce((s, g) => s + g.netRevenue, 0);
  const totalTax = groups.reduce((s, g) => s + g.taxAmount, 0);
  const totalShipping = groups.reduce((s, g) => s + g.shippingRevenue, 0);
  const totalQty = groups.reduce((s, g) => s + g.qty, 0);
  const totalOrders = orders.length;

  const marketTotals: Record<string, { orders: number; qty: number; gross: number }> = {};
  for (const o of orders) {
    const mkt = o.salesChannel.replace("Amazon.", "").toUpperCase();
    if (!marketTotals[mkt]) marketTotals[mkt] = { orders: 0, qty: 0, gross: 0 };
    marketTotals[mkt].orders += 1;
    marketTotals[mkt].qty += o.qty;
    marketTotals[mkt].gross += o.itemPrice;
  }

  const now = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });

  const skuRows = groups.map((g, i) => `
    <tr style="background:${i % 2 === 0 ? "#f8fafc" : "#ffffff"}">
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-size:11px">${g.amazonSku}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-size:11px;color:#2563eb">${g.internalSku}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-size:11px;max-width:200px;overflow:hidden">${g.productName.slice(0, 55)}${g.productName.length > 55 ? "…" : ""}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font-size:11px">${g.orders}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font-size:11px">${g.qty}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:11px">€${fmt(g.grossRevenue)}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:11px;color:#64748b">€${fmt(g.taxAmount)}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:11px;font-weight:600;color:#0f172a">€${fmt(g.netRevenue)}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:11px">€${fmt(g.avgUnitPrice)}</td>
    </tr>`).join("");

  const mktRows = Object.entries(marketTotals)
    .sort((a, b) => b[1].gross - a[1].gross)
    .map(([mkt, d], i) => `
    <tr style="background:${i % 2 === 0 ? "#f8fafc" : "#ffffff"}">
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0">${MARKET_FLAGS[mkt] || "🌍"} Amazon.${mkt.toLowerCase()}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center">${d.orders}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center">${d.qty}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600">€${fmt(d.gross)}</td>
      <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${((d.gross / totalGross) * 100).toFixed(1)}%</td>
    </tr>`).join("");

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Atvila FBM Orders Report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin: 0; padding: 0; color: #0f172a; }
  @page { margin: 20mm 15mm; }
  .page { padding: 32px 40px; }
  h1 { font-size: 22px; font-weight: 700; margin: 0 0 4px; color: #0f172a; }
  h2 { font-size: 15px; font-weight: 600; margin: 28px 0 12px; color: #1e293b; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; }
  .meta { font-size: 12px; color: #64748b; margin-bottom: 24px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 28px; }
  .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; }
  .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 4px; }
  .kpi-value { font-size: 18px; font-weight: 700; color: #0f172a; }
  .kpi-sub { font-size: 10px; color: #94a3b8; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { background: #1e293b; color: white; padding: 8px 10px; text-align: left; font-size: 11px; font-weight: 600; }
  th.right { text-align: right; }
  th.center { text-align: center; }
  .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #94a3b8; text-align: center; }
  .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600; }
  .badge-mapped { background: #dcfce7; color: #166534; }
  .badge-unmapped { background: #fef3c7; color: #92400e; }
</style>
</head>
<body>
<div class="page">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">
    <div>
      <h1>FBM Orders Report</h1>
      <div class="meta">Atvila EU · Source: ${fileName} · Period: ${dateRange} · Generated: ${now}</div>
    </div>
    <div style="text-align:right;font-size:11px;color:#64748b">
      <div style="font-weight:700;font-size:14px;color:#2563eb">ATVILA</div>
      <div>Amazon FBM Analysis</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Total Orders</div>
      <div class="kpi-value">${totalOrders}</div>
      <div class="kpi-sub">${dateRange}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Units Sold</div>
      <div class="kpi-value">${totalQty}</div>
      <div class="kpi-sub">across ${groups.length} SKUs</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Gross Revenue</div>
      <div class="kpi-value">€${fmt(totalGross)}</div>
      <div class="kpi-sub">incl. VAT</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Net Revenue</div>
      <div class="kpi-value">€${fmt(totalNet)}</div>
      <div class="kpi-sub">excl. VAT (€${fmt(totalTax)} tax)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Shipping Charged</div>
      <div class="kpi-value">€${fmt(totalShipping)}</div>
      <div class="kpi-sub">avg €${fmt(totalShipping / totalOrders)} / order</div>
    </div>
  </div>

  <h2>Sales by SKU</h2>
  <table>
    <thead>
      <tr>
        <th>Amazon SKU</th>
        <th>Internal SKU</th>
        <th>Product</th>
        <th class="center">Orders</th>
        <th class="center">Units</th>
        <th class="right">Gross</th>
        <th class="right">VAT</th>
        <th class="right">Net Revenue</th>
        <th class="right">Avg/Unit</th>
      </tr>
    </thead>
    <tbody>
      ${skuRows}
      <tr style="background:#1e293b;color:white;font-weight:700">
        <td colspan="3" style="padding:8px 10px;font-size:12px">TOTAL</td>
        <td style="padding:8px 10px;text-align:center;font-size:12px">${totalOrders}</td>
        <td style="padding:8px 10px;text-align:center;font-size:12px">${totalQty}</td>
        <td style="padding:8px 10px;text-align:right;font-size:12px">€${fmt(totalGross)}</td>
        <td style="padding:8px 10px;text-align:right;font-size:12px">€${fmt(totalTax)}</td>
        <td style="padding:8px 10px;text-align:right;font-size:12px">€${fmt(totalNet)}</td>
        <td style="padding:8px 10px;text-align:right;font-size:12px">—</td>
      </tr>
    </tbody>
  </table>

  <h2>Sales by Marketplace</h2>
  <table>
    <thead>
      <tr>
        <th>Marketplace</th>
        <th class="center">Orders</th>
        <th class="center">Units</th>
        <th class="right">Gross Revenue</th>
        <th class="right">Share</th>
      </tr>
    </thead>
    <tbody>
      ${mktRows}
    </tbody>
  </table>

  <div class="footer">
    Atvila Amazon FBM Orders Report · Confidential · Generated ${now} · rivenv.space
  </div>
</div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Atvila_FBM_Report_${new Date().toISOString().slice(0, 10)}.html`;
  a.click();
  URL.revokeObjectURL(url);
  toast.success("Report downloaded — open in browser and use Ctrl+P → Save as PDF");
}

// ─── COMPONENT ───────────────────────────────────────────────────────────────
export default function FbmOrdersPage() {
  const [orders, setOrders] = useState<FbmOrder[]>([]);
  const [groups, setGroups] = useState<SkuGroup[]>([]);
  const [fileName, setFileName] = useState("");
  const [skuMap, setSkuMap] = useState<Record<string, string>>(loadSkuMap);
  const [isDragging, setIsDragging] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [editingSkuKey, setEditingSkuKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [newAmazonSku, setNewAmazonSku] = useState("");
  const [newInternalSku, setNewInternalSku] = useState("");
  const [marketFilter, setMarketFilter] = useState("ALL");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Recompute groups when orders or skuMap changes
  useEffect(() => {
    if (orders.length === 0) return;
    const remapped = orders.map((o) => ({ ...o, internalSku: skuMap[o.sku] || o.sku }));
    setGroups(groupBySku(remapped));
  }, [orders, skuMap]);

  const processFile = useCallback((file: File) => {
    if (!file.name.endsWith(".csv") && !file.name.endsWith(".txt")) {
      toast.error("Please upload a CSV file");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = (e.target?.result as string || "").replace(/^\uFEFF/, "");
      const parsed = parseFbmCsv(text, skuMap);
      if (parsed.length === 0) {
        toast.error("No valid orders found in file. Check the CSV format.");
        return;
      }
      setOrders(parsed);
      setGroups(groupBySku(parsed));
      setFileName(file.name);
      setActiveTab("overview");
      toast.success(`Loaded ${parsed.length} orders from ${file.name}`);
    };
    reader.readAsText(file, "utf-8");
  }, [skuMap]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  // SKU map editing
  const saveSkuEdit = (key: string) => {
    if (!editValue.trim()) return;
    const updated = { ...skuMap, [key]: editValue.trim() };
    setSkuMap(updated);
    saveSkuMap(updated);
    setEditingSkuKey(null);
    toast.success("SKU mapping updated");
  };

  const deleteSkuMapping = (key: string) => {
    const updated = { ...skuMap };
    delete updated[key];
    setSkuMap(updated);
    saveSkuMap(updated);
    toast.success("Mapping removed");
  };

  const addSkuMapping = () => {
    if (!newAmazonSku.trim() || !newInternalSku.trim()) {
      toast.error("Both Amazon SKU and Internal SKU are required");
      return;
    }
    const updated = { ...skuMap, [newAmazonSku.trim()]: newInternalSku.trim() };
    setSkuMap(updated);
    saveSkuMap(updated);
    setNewAmazonSku("");
    setNewInternalSku("");
    toast.success("New SKU mapping added");
  };

  const resetToDefaults = () => {
    setSkuMap({ ...DEFAULT_SKU_MAP });
    saveSkuMap({ ...DEFAULT_SKU_MAP });
    toast.success("SKU mappings reset to defaults");
  };

  // Derived stats
  const totalGross = groups.reduce((s, g) => s + g.grossRevenue, 0);
  const totalNet = groups.reduce((s, g) => s + g.netRevenue, 0);
  const totalTax = groups.reduce((s, g) => s + g.taxAmount, 0);
  const totalShipping = groups.reduce((s, g) => s + g.shippingRevenue, 0);
  const totalQty = groups.reduce((s, g) => s + g.qty, 0);
  const unmappedCount = groups.filter((g) => !g.isMapped && g.amazonSku !== g.internalSku).length;

  // Marketplace totals
  const marketTotals: Record<string, { orders: number; qty: number; gross: number }> = {};
  for (const o of orders) {
    const mkt = o.salesChannel.replace("Amazon.", "").toUpperCase();
    if (!marketTotals[mkt]) marketTotals[mkt] = { orders: 0, qty: 0, gross: 0 };
    marketTotals[mkt].orders += 1;
    marketTotals[mkt].qty += o.qty;
    marketTotals[mkt].gross += o.itemPrice;
  }
  const allMarkets = ["ALL", ...Object.keys(marketTotals).sort((a, b) => marketTotals[b].gross - marketTotals[a].gross)];

  // Filtered groups by market
  const filteredGroups = marketFilter === "ALL"
    ? groups
    : groups.filter((g) => g.markets[marketFilter]);

  // Chart data
  const skuChartData = groups.slice(0, 10).map((g) => ({
    name: g.internalSku.length > 18 ? g.internalSku.slice(0, 18) + "…" : g.internalSku,
    gross: parseFloat(g.grossRevenue.toFixed(2)),
    net: parseFloat(g.netRevenue.toFixed(2)),
    qty: g.qty,
  }));

  const mktPieData = Object.entries(marketTotals)
    .sort((a, b) => b[1].gross - a[1].gross)
    .map(([mkt, d]) => ({
      name: `${MARKET_FLAGS[mkt] || "🌍"} ${mkt}`,
      value: parseFloat(d.gross.toFixed(2)),
    }));

  const dateRange = orders.length > 0
    ? `${orders.reduce((a, b) => a < b.purchaseDate ? a : b.purchaseDate, orders[0].purchaseDate)} – ${orders.reduce((a, b) => a > b.purchaseDate ? a : b.purchaseDate, orders[0].purchaseDate)}`
    : "";

  return (
    <DashboardLayout
      title="FBM Orders Analysis"
      subtitle={orders.length > 0 ? `${orders.length} orders · ${fileName} · ${dateRange}` : "Upload Amazon FBM orders CSV to begin analysis"}
    >
      {/* Action buttons in header area */}
      {orders.length > 0 && (
        <div className="flex items-center gap-2 mb-6">
          <Button
            variant="outline"
            size="sm"
            onClick={() => { setOrders([]); setGroups([]); setFileName(""); }}
            className="text-slate-600"
          >
            <X className="w-3.5 h-3.5 mr-1.5" /> Clear
          </Button>
          <Button
            size="sm"
            onClick={() => generatePdfReport(orders, groups, fileName)}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" /> Download Report
          </Button>
        </div>
      )}

      {/* Upload zone (always visible when no data) */}
      {orders.length === 0 && (
        <Card
          className={`mb-6 border-2 border-dashed transition-colors cursor-pointer ${isDragging ? "border-blue-400 bg-blue-50" : "border-slate-200 hover:border-blue-300"}`}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <CardContent className="flex flex-col items-center justify-center py-14">
            <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-4">
              <Upload className="w-6 h-6 text-blue-500" />
            </div>
            <p className="text-base font-semibold text-slate-700 mb-1">Drop Amazon FBM Orders CSV here</p>
            <p className="text-sm text-slate-400 mb-4">or click to browse</p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 text-xs text-slate-500 text-center max-w-sm">
              Export from Amazon Seller Central → Orders → Order Reports → Request Report (FBM orders)
            </div>
            <input ref={fileInputRef} type="file" accept=".csv,.txt" className="hidden" onChange={handleFileChange} />
          </CardContent>
        </Card>
      )}

      {/* Main tabs (only when data loaded) */}
      {orders.length > 0 && (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <div className="flex items-center justify-between mb-4">
            <TabsList className="bg-slate-100">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="by-sku">By SKU</TabsTrigger>
              <TabsTrigger value="by-market">By Marketplace</TabsTrigger>
              <TabsTrigger value="orders">All Orders</TabsTrigger>
            </TabsList>
            {/* Re-upload button */}
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="text-xs">
              <Upload className="w-3 h-3 mr-1.5" /> Upload New CSV
            </Button>
            <input ref={fileInputRef} type="file" accept=".csv,.txt" className="hidden" onChange={handleFileChange} />
          </div>

          {/* ── OVERVIEW ── */}
          <TabsContent value="overview" className="space-y-5">
            {/* KPI cards */}
            <div className="grid grid-cols-5 gap-4">
              {[
                { label: "Total Orders", value: orders.length.toString(), sub: dateRange, icon: ShoppingBag, color: "text-blue-500" },
                { label: "Units Sold", value: totalQty.toString(), sub: `${groups.length} unique SKUs`, icon: Package, color: "text-emerald-500" },
                { label: "Gross Revenue", value: `€${fmt(totalGross)}`, sub: "incl. VAT", icon: Euro, color: "text-amber-500" },
                { label: "Net Revenue", value: `€${fmt(totalNet)}`, sub: `€${fmt(totalTax)} VAT`, icon: TrendingUp, color: "text-violet-500" },
                { label: "Shipping Charged", value: `€${fmt(totalShipping)}`, sub: `avg €${fmt(totalShipping / orders.length)}/order`, icon: Globe, color: "text-sky-500" },
              ].map(({ label, value, sub, icon: Icon, color }) => (
                <Card key={label} className="border border-slate-100 shadow-sm">
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{label}</p>
                        <p className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{value}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{sub}</p>
                      </div>
                      <div className={`w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center ${color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {unmappedCount > 0 && (
              <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span><strong>{unmappedCount} SKU(s)</strong> have no internal mapping. Go to the <button className="underline font-medium" onClick={() => setActiveTab("by-sku")}>By SKU</button> tab to review, or update mappings in the SKU Manager below.</span>
              </div>
            )}

            {/* Charts */}
            <div className="grid grid-cols-2 gap-5">
              <Card className="border border-slate-100 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-slate-700">Revenue by SKU (Top 10)</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={skuChartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                      <XAxis type="number" tickFormatter={(v) => `€${v}`} tick={{ fontSize: 10 }} />
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={110} />
                      <Tooltip formatter={(v: number) => [`€${fmt(v)}`, ""]} />
                      <Bar dataKey="gross" name="Gross" fill="#3b82f6" radius={[0, 3, 3, 0]} />
                      <Bar dataKey="net" name="Net" fill="#10b981" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="border border-slate-100 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-slate-700">Revenue Share by Marketplace</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie data={mktPieData} cx="50%" cy="50%" outerRadius={90} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={11}>
                        {mktPieData.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: number) => [`€${fmt(v)}`, "Gross"]} />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ── BY SKU ── */}
          <TabsContent value="by-sku">
            {/* Market filter */}
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              {allMarkets.map((mkt) => (
                <button
                  key={mkt}
                  onClick={() => setMarketFilter(mkt)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${marketFilter === mkt ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"}`}
                >
                  {mkt === "ALL" ? "All Markets" : `${MARKET_FLAGS[mkt] || "🌍"} ${mkt}`}
                </button>
              ))}
            </div>

            <Card className="border border-slate-100 shadow-sm">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead className="text-xs font-semibold">Amazon SKU</TableHead>
                      <TableHead className="text-xs font-semibold">Internal SKU</TableHead>
                      <TableHead className="text-xs font-semibold">Product</TableHead>
                      <TableHead className="text-xs font-semibold text-center">Orders</TableHead>
                      <TableHead className="text-xs font-semibold text-center">Units</TableHead>
                      <TableHead className="text-xs font-semibold text-right">Gross</TableHead>
                      <TableHead className="text-xs font-semibold text-right">VAT</TableHead>
                      <TableHead className="text-xs font-semibold text-right">Net Revenue</TableHead>
                      <TableHead className="text-xs font-semibold text-right">Avg/Unit</TableHead>
                      <TableHead className="text-xs font-semibold">Markets</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredGroups.map((g) => (
                      <TableRow key={g.amazonSku} className="hover:bg-slate-50">
                        <TableCell className="font-mono text-xs text-slate-600">{g.amazonSku}</TableCell>
                        <TableCell>
                          <span className="font-mono text-xs font-semibold text-blue-700">{g.internalSku}</span>
                          {!g.isMapped && g.amazonSku !== g.internalSku && (
                            <Badge variant="outline" className="ml-1.5 text-xs text-amber-600 border-amber-300 bg-amber-50">unmapped</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 max-w-[200px] truncate" title={g.productName}>{g.productName}</TableCell>
                        <TableCell className="text-center text-sm font-medium">{g.orders}</TableCell>
                        <TableCell className="text-center text-sm font-medium">{g.qty}</TableCell>
                        <TableCell className="text-right text-sm">€{fmt(g.grossRevenue)}</TableCell>
                        <TableCell className="text-right text-xs text-slate-400">€{fmt(g.taxAmount)}</TableCell>
                        <TableCell className="text-right text-sm font-semibold text-slate-900">€{fmt(g.netRevenue)}</TableCell>
                        <TableCell className="text-right text-xs text-slate-500">€{fmt(g.avgUnitPrice)}</TableCell>
                        <TableCell>
                          <div className="flex gap-1 flex-wrap">
                            {Object.entries(g.markets).map(([mkt, d]) => (
                              <span key={mkt} className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded" title={`${d.qty} units, €${fmt(d.gross)}`}>
                                {MARKET_FLAGS[mkt] || "🌍"}{mkt}
                              </span>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {/* Totals row */}
                    <TableRow className="bg-slate-900 text-white font-semibold">
                      <TableCell colSpan={3} className="text-sm text-white">TOTAL</TableCell>
                      <TableCell className="text-center text-sm text-white">{filteredGroups.reduce((s, g) => s + g.orders, 0)}</TableCell>
                      <TableCell className="text-center text-sm text-white">{filteredGroups.reduce((s, g) => s + g.qty, 0)}</TableCell>
                      <TableCell className="text-right text-sm text-white">€{fmt(filteredGroups.reduce((s, g) => s + g.grossRevenue, 0))}</TableCell>
                      <TableCell className="text-right text-xs text-slate-300">€{fmt(filteredGroups.reduce((s, g) => s + g.taxAmount, 0))}</TableCell>
                      <TableCell className="text-right text-sm text-white">€{fmt(filteredGroups.reduce((s, g) => s + g.netRevenue, 0))}</TableCell>
                      <TableCell colSpan={2} />
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── BY MARKETPLACE ── */}
          <TabsContent value="by-market" className="space-y-5">
            <div className="grid grid-cols-3 gap-4">
              {Object.entries(marketTotals)
                .sort((a, b) => b[1].gross - a[1].gross)
                .map(([mkt, d], i) => (
                  <Card key={mkt} className="border border-slate-100 shadow-sm">
                    <CardContent className="pt-4 pb-4">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-2xl">{MARKET_FLAGS[mkt] || "🌍"}</span>
                        <div>
                          <p className="font-semibold text-slate-800 text-sm">Amazon.{mkt.toLowerCase()}</p>
                          <p className="text-xs text-slate-400">{((d.gross / totalGross) * 100).toFixed(1)}% of revenue</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-slate-50 rounded-lg p-2">
                          <p className="text-xs text-slate-400">Orders</p>
                          <p className="text-base font-bold text-slate-800">{d.orders}</p>
                        </div>
                        <div className="bg-slate-50 rounded-lg p-2">
                          <p className="text-xs text-slate-400">Units</p>
                          <p className="text-base font-bold text-slate-800">{d.qty}</p>
                        </div>
                        <div className="bg-blue-50 rounded-lg p-2">
                          <p className="text-xs text-blue-400">Gross</p>
                          <p className="text-base font-bold text-blue-700">€{fmt(d.gross, 0)}</p>
                        </div>
                      </div>
                      {/* Top SKUs for this market */}
                      <div className="mt-3 space-y-1">
                        {groups
                          .filter((g) => g.markets[mkt])
                          .sort((a, b) => (b.markets[mkt]?.gross || 0) - (a.markets[mkt]?.gross || 0))
                          .slice(0, 3)
                          .map((g) => (
                            <div key={g.amazonSku} className="flex justify-between items-center text-xs">
                              <span className="font-mono text-slate-500 truncate max-w-[140px]">{g.internalSku}</span>
                              <span className="font-medium text-slate-700">€{fmt(g.markets[mkt]?.gross || 0)}</span>
                            </div>
                          ))}
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>

            {/* Marketplace bar chart */}
            <Card className="border border-slate-100 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-slate-700">Revenue by Marketplace</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={Object.entries(marketTotals).sort((a, b) => b[1].gross - a[1].gross).map(([mkt, d]) => ({ name: `${MARKET_FLAGS[mkt] || "🌍"} ${mkt}`, gross: parseFloat(d.gross.toFixed(2)), orders: d.orders }))}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={(v) => `€${v}`} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v: number) => [`€${fmt(v)}`, "Gross Revenue"]} />
                    <Bar dataKey="gross" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                      {Object.keys(marketTotals).map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── ALL ORDERS ── */}
          <TabsContent value="orders">
            <Card className="border border-slate-100 shadow-sm">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-semibold text-slate-700">All Orders ({orders.length})</CardTitle>
                <span className="text-xs text-slate-400">Showing all {orders.length} rows</span>
              </CardHeader>
              <CardContent className="p-0 max-h-[520px] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-white z-10">
                    <TableRow className="bg-slate-50">
                      <TableHead className="text-xs">Order ID</TableHead>
                      <TableHead className="text-xs">Date</TableHead>
                      <TableHead className="text-xs">Amazon SKU</TableHead>
                      <TableHead className="text-xs">Internal SKU</TableHead>
                      <TableHead className="text-xs">Product</TableHead>
                      <TableHead className="text-xs text-center">Qty</TableHead>
                      <TableHead className="text-xs text-right">Price</TableHead>
                      <TableHead className="text-xs text-right">VAT</TableHead>
                      <TableHead className="text-xs text-right">Net</TableHead>
                      <TableHead className="text-xs">Market</TableHead>
                      <TableHead className="text-xs">B2B</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((o, i) => (
                      <TableRow key={o.orderItemId || i} className="hover:bg-slate-50">
                        <TableCell className="font-mono text-xs text-slate-400">{o.orderId.slice(-12)}</TableCell>
                        <TableCell className="text-xs text-slate-500">{o.purchaseDate}</TableCell>
                        <TableCell className="font-mono text-xs text-slate-600">{o.sku}</TableCell>
                        <TableCell className="font-mono text-xs font-semibold text-blue-700">{o.internalSku}</TableCell>
                        <TableCell className="text-xs text-slate-500 max-w-[160px] truncate" title={o.productName}>{o.productName}</TableCell>
                        <TableCell className="text-center text-sm">{o.qty}</TableCell>
                        <TableCell className="text-right text-sm">€{fmt(o.itemPrice)}</TableCell>
                        <TableCell className="text-right text-xs text-slate-400">€{fmt(o.itemTax)}</TableCell>
                        <TableCell className="text-right text-sm font-medium">€{fmt(o.itemPrice - o.itemTax)}</TableCell>
                        <TableCell className="text-xs">
                          <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-xs">
                            {MARKET_FLAGS[o.salesChannel.replace("Amazon.", "").toUpperCase()] || "🌍"} {o.salesChannel.replace("Amazon.", "")}
                          </span>
                        </TableCell>
                        <TableCell>
                          {o.isBusinessOrder && <Badge variant="outline" className="text-xs text-blue-600 border-blue-200 bg-blue-50">B2B</Badge>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* ── SKU MANAGER (always visible) ── */}
      <div className="mt-8">
        <div className="flex items-center gap-2 mb-4">
          <Settings className="w-4 h-4 text-slate-500" />
          <h2 className="text-base font-semibold text-slate-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            SKU Mapping Manager
          </h2>
          <Badge variant="outline" className="text-xs text-slate-500">{Object.keys(skuMap).length} mappings</Badge>
          <span className="text-xs text-slate-400 ml-1">Saved in browser memory · persists across sessions</span>
        </div>

        <Card className="border border-slate-100 shadow-sm">
          <CardContent className="p-0">
            {/* Add new row */}
            <div className="flex items-center gap-3 p-4 bg-slate-50 border-b border-slate-100">
              <Plus className="w-4 h-4 text-slate-400 flex-shrink-0" />
              <input
                type="text"
                placeholder="Amazon SKU"
                value={newAmazonSku}
                onChange={(e) => setNewAmazonSku(e.target.value)}
                className="flex-1 text-sm border border-slate-200 rounded-md px-3 py-1.5 font-mono focus:outline-none focus:ring-2 focus:ring-blue-300"
              />
              <span className="text-slate-400 text-sm">→</span>
              <input
                type="text"
                placeholder="Internal SKU"
                value={newInternalSku}
                onChange={(e) => setNewInternalSku(e.target.value)}
                className="flex-1 text-sm border border-slate-200 rounded-md px-3 py-1.5 font-mono focus:outline-none focus:ring-2 focus:ring-blue-300"
                onKeyDown={(e) => e.key === "Enter" && addSkuMapping()}
              />
              <Button size="sm" onClick={addSkuMapping} className="bg-blue-600 hover:bg-blue-700 text-white">
                Add
              </Button>
              <Button size="sm" variant="outline" onClick={resetToDefaults} className="text-xs text-slate-500">
                Reset Defaults
              </Button>
            </div>

            {/* Mapping table */}
            <div className="max-h-72 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-white">
                    <TableHead className="text-xs font-semibold text-slate-500">Amazon SKU</TableHead>
                    <TableHead className="text-xs font-semibold text-slate-500">Internal SKU</TableHead>
                    <TableHead className="text-xs font-semibold text-slate-500 w-20">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(skuMap).sort((a, b) => a[0].localeCompare(b[0])).map(([amzSku, intSku]) => (
                    <TableRow key={amzSku} className="hover:bg-slate-50">
                      <TableCell className="font-mono text-xs text-slate-600 py-2">{amzSku}</TableCell>
                      <TableCell className="py-2">
                        {editingSkuKey === amzSku ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              autoFocus
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => { if (e.key === "Enter") saveSkuEdit(amzSku); if (e.key === "Escape") setEditingSkuKey(null); }}
                              className="text-xs border border-blue-300 rounded px-2 py-1 font-mono w-40 focus:outline-none focus:ring-1 focus:ring-blue-400"
                            />
                            <button onClick={() => saveSkuEdit(amzSku)} className="text-emerald-600 hover:text-emerald-700"><Check className="w-3.5 h-3.5" /></button>
                            <button onClick={() => setEditingSkuKey(null)} className="text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <span className="font-mono text-xs font-semibold text-blue-700">{intSku}</span>
                        )}
                      </TableCell>
                      <TableCell className="py-2">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => { setEditingSkuKey(amzSku); setEditValue(intSku); }}
                            className="text-slate-400 hover:text-blue-500 transition-colors"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteSkuMapping(amzSku)}
                            className="text-slate-400 hover:text-red-500 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
