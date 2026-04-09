// Design: Operational Command Center — FBM Shipping Label Generator
// Parses Amazon unshipped orders TXT file, calculates weight/dimensions,
// and exports an Alsendo-compatible XLSX import file.
//
// Weight logic: 1 item = 0.45 kg, each extra item adds 0.45 kg (rounded to 2dp)
// Dimension logic: base 20×18×16 cm, each extra item adds +2 cm per dimension
// Sender: always UAB ATVILA (hardcoded, editable via Settings panel)

import { useState, useCallback, useRef } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Upload,
  Download,
  Settings2,
  Package,
  Truck,
  AlertCircle,
  CheckCircle2,
  Info,
  Trash2,
  FileText,
  Weight,
  MapPin,
  Phone,
  User,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

// ─── Types ───────────────────────────────────────────────────────────────────
interface ParsedOrder {
  orderId: string;
  orderItemId: string;
  purchaseDate: string;
  promiseDate: string;
  sku: string;
  productName: string;
  quantity: number;
  // Recipient
  recipientName: string;
  companyName: string;
  address1: string;
  address2: string;
  address3: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  // Calculated
  weight: number;
  dimX: number;
  dimY: number;
  dimZ: number;
  // Flags
  isBusiness: boolean;
  warnings: string[];
}

interface SenderSettings {
  company: string;
  name: string;
  street: string;
  city: string;
  postalCode: string;
  countryCode: string;
  phone: string;
  email: string;
}

interface PackageSettings {
  baseWeight: number;       // kg per item
  baseX: number;            // cm base length
  baseY: number;            // cm base width
  baseZ: number;            // cm base height
  dimIncrement: number;     // cm added per extra item
  description: string;      // goods description
  unitPrice: number;        // single unit price
  serviceName: string;      // e.g. S164
  receiverEmail: string;    // always same
}

// ─── Defaults ────────────────────────────────────────────────────────────────
const DEFAULT_SENDER: SenderSettings = {
  company: "UAB ATVILA",
  name: "UAB ATVILA",
  street: "Granito g. 3",
  city: "Vilnius",
  postalCode: "02241",
  countryCode: "LT",
  phone: "+370 655 50880",
  email: "info@atvila.lt",
};

const DEFAULT_PACKAGE: PackageSettings = {
  baseWeight: 0.45,
  baseX: 20,
  baseY: 18,
  baseZ: 16,
  dimIncrement: 2,
  description: "Work gloves",
  unitPrice: 9.95,
  serviceName: "S164",
  receiverEmail: "info@atvila.lt",
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function calcWeight(qty: number, base: number): number {
  // 1 item = base (0.45), each additional = +0.45, rounded to 2dp
  return Math.round(qty * base * 100) / 100;
}

function calcDims(qty: number, pkg: PackageSettings): [number, number, number] {
  const extra = Math.max(0, qty - 1) * pkg.dimIncrement;
  return [pkg.baseX + extra, pkg.baseY + extra, pkg.baseZ + extra];
}

function cleanPhone(phone: string): string {
  // Remove spaces, dashes, parentheses — keep + and digits only
  return phone.replace(/[\s\-().]/g, "").replace(/[^+\d]/g, "").slice(0, 15);
}

function cleanPostalCode(code: string): string {
  // Remove hyphens and spaces for non-UK/IE
  return code.replace(/[\s\-]/g, "");
}

function parseTxt(text: string, pkg: PackageSettings): ParsedOrder[] {
  const lines = text.split("\n").filter(l => l.trim());
  if (lines.length < 2) throw new Error("File appears empty or invalid");

  const headers = lines[0].split("\t").map(h => h.trim());
  const idx = (name: string) => headers.indexOf(name);

  // Required column indices
  const cols = {
    orderId: idx("order-id"),
    orderItemId: idx("order-item-id"),
    purchaseDate: idx("purchase-date"),
    promiseDate: idx("promise-date"),
    sku: idx("sku"),
    productName: idx("product-name"),
    qty: idx("quantity-purchased"),
    buyerName: idx("buyer-name"),
    buyerPhone: idx("buyer-phone-number"),
    recipientName: idx("recipient-name"),
    addr1: idx("ship-address-1"),
    addr2: idx("ship-address-2"),
    addr3: idx("ship-address-3"),
    city: idx("ship-city"),
    state: idx("ship-state"),
    postal: idx("ship-postal-code"),
    country: idx("ship-country"),
    isBusiness: idx("is-business-order"),
  };

  const orders: ParsedOrder[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split("\t");
    if (cells.length < 10) continue;

    const get = (c: number) => (c >= 0 && c < cells.length ? cells[c].trim() : "");

    const qty = parseInt(get(cols.qty)) || 1;
    const weight = calcWeight(qty, pkg.baseWeight);
    const [dimX, dimY, dimZ] = calcDims(qty, pkg);

    const warnings: string[] = [];
    const phone = cleanPhone(get(cols.buyerPhone));
    const postal = cleanPostalCode(get(cols.postal));

    if (!phone) warnings.push("Missing phone number");
    if (!postal) warnings.push("Missing postal code");
    if (phone.length > 15) warnings.push("Phone too long (>15 chars)");

    // Determine company vs person name
    const recipientName = get(cols.recipientName) || get(cols.buyerName);
    const buyerName = get(cols.buyerName);
    const isBusiness = get(cols.isBusiness) === "true";

    // If business order, recipient-name might be company, buyer-name is contact
    let companyName = "";
    let personName = recipientName;

    if (isBusiness && recipientName !== buyerName) {
      companyName = recipientName;
      personName = buyerName;
    }

    orders.push({
      orderId: get(cols.orderId),
      orderItemId: get(cols.orderItemId),
      purchaseDate: get(cols.purchaseDate).slice(0, 10),
      promiseDate: get(cols.promiseDate).slice(0, 10),
      sku: get(cols.sku),
      productName: get(cols.productName).slice(0, 60),
      quantity: qty,
      recipientName: personName,
      companyName,
      address1: get(cols.addr1),
      address2: get(cols.addr2),
      address3: get(cols.addr3),
      city: get(cols.city),
      state: get(cols.state),
      postalCode: postal,
      country: get(cols.country),
      phone,
      weight,
      dimX,
      dimY,
      dimZ,
      isBusiness,
      warnings,
    });
  }

  return orders;
}

function buildAlsendoXlsx(orders: ParsedOrder[], sender: SenderSettings, pkg: PackageSettings): Blob {
  const wb = XLSX.utils.book_new();

  // Row 1: notes (merged, informational)
  // Row 2: headers
  // Row 3+: data

  const headers = [
    "Sender company", "Sender name", "Sender street", "Sender city",
    "Sender postal code", "Sender country code", "Sender state code", "Sender phone", "Sender Email",
    "Receiver company name", "Receiver name", "Receiver street", "Receiver city",
    "Receiver postal code", "Receiver country code", "Receiver state", "Receiver phone", "Receiver Email",
    "Receiver EORI",
    "Type", "Parcels amount", "X", "Y", "Z", "Weight",
    "Units", "Description", "Unit price", "Service name", "Order reference",
    "Export reason", "Export country code", "HS Code",
  ];

  // Alsendo requires:
  //   Row 1 = notes/instructions (informational, ignored by importer)
  //   Row 2 = column headers
  //   Row 3+ = data rows
  const notesRow: (string | number)[] = [
    "!!! All text in english language !!! No lengthening/softening marks, no special characters !!! Green columns obligate to enter details !!! Maximum length for company name: 50 symbols, maximum length for address: 70 symbols",
    "", "", "",
    "Postal codes should not contain any symbols like (-) and etc. It should only contain numbers. If it is UK, or Ireland there can be an exception.",
    "2 letter abbreviation (LV, LT...)",
    "", "", "", "", "", "", "", "", "", "", "", "", "",
    "", "", "", "", "", "",
    "", "", "", "", "",
    "", "", "",
  ];

  const rows: (string | number)[][] = [notesRow, headers];

  for (const order of orders) {
    // Build full street address (combine addr1, addr2, addr3)
    const streetParts = [order.address1, order.address2, order.address3].filter(Boolean);
    const street = streetParts.join(", ").slice(0, 70);

    rows.push([
      // Sender (cols 1-9)
      sender.company,
      sender.name,
      sender.street,
      sender.city,
      sender.postalCode,
      sender.countryCode,
      "", // state code — empty for LT
      sender.phone,
      sender.email,
      // Receiver (cols 10-19)
      order.companyName,
      order.recipientName,
      street,
      order.city,
      order.postalCode,
      order.country,
      order.state,
      order.phone,
      pkg.receiverEmail,
      "", // EORI
      // Package (cols 20-25)
      "Package",
      1,
      order.dimX,
      order.dimY,
      order.dimZ,
      order.weight,
      // Goods (cols 26-30)
      order.quantity,
      pkg.description,
      pkg.unitPrice,
      pkg.serviceName,
      order.orderId,
      // Export (cols 31-33)
      "", "", "",
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Column widths
  ws["!cols"] = [
    { wch: 18 }, { wch: 18 }, { wch: 25 }, { wch: 15 }, { wch: 14 },
    { wch: 8 }, { wch: 8 }, { wch: 18 }, { wch: 22 },
    { wch: 25 }, { wch: 22 }, { wch: 35 }, { wch: 18 }, { wch: 14 },
    { wch: 8 }, { wch: 12 }, { wch: 18 }, { wch: 22 },
    { wch: 12 },
    { wch: 10 }, { wch: 8 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 8 },
    { wch: 8 }, { wch: 18 }, { wch: 10 }, { wch: 10 }, { wch: 28 },
    { wch: 14 }, { wch: 10 }, { wch: 12 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Import file");

  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// ─── Settings Dialog ──────────────────────────────────────────────────────────
function SettingsDialog({
  sender, setSender, pkg, setPkg,
}: {
  sender: SenderSettings;
  setSender: (s: SenderSettings) => void;
  pkg: PackageSettings;
  setPkg: (p: PackageSettings) => void;
}) {
  const [localSender, setLocalSender] = useState(sender);
  const [localPkg, setLocalPkg] = useState(pkg);

  const save = () => {
    setSender(localSender);
    setPkg(localPkg);
    toast.success("Settings saved");
  };

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Shipment Settings</DialogTitle>
      </DialogHeader>

      <div className="space-y-6 py-2">
        {/* Sender */}
        <div>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            <MapPin className="w-4 h-4" style={{ color: "oklch(0.49 0.22 264)" }} />
            Sender Details (always the same)
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {(["company", "name", "street", "city", "postalCode", "countryCode", "phone", "email"] as const).map(field => (
              <div key={field}>
                <Label className="text-xs capitalize mb-1 block">{field.replace(/([A-Z])/g, " $1")}</Label>
                <Input
                  value={localSender[field]}
                  onChange={e => setLocalSender({ ...localSender, [field]: e.target.value })}
                  className="h-8 text-sm"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Package defaults */}
        <div>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            <Package className="w-4 h-4" style={{ color: "oklch(0.55 0.18 145)" }} />
            Package Defaults
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs mb-1 block">Base weight per item (kg)</Label>
              <Input type="number" step="0.01" value={localPkg.baseWeight}
                onChange={e => setLocalPkg({ ...localPkg, baseWeight: parseFloat(e.target.value) || 0.45 })}
                className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Dim increment per extra item (cm)</Label>
              <Input type="number" step="1" value={localPkg.dimIncrement}
                onChange={e => setLocalPkg({ ...localPkg, dimIncrement: parseInt(e.target.value) || 2 })}
                className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Base Length X (cm)</Label>
              <Input type="number" value={localPkg.baseX}
                onChange={e => setLocalPkg({ ...localPkg, baseX: parseInt(e.target.value) || 20 })}
                className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Base Width Y (cm)</Label>
              <Input type="number" value={localPkg.baseY}
                onChange={e => setLocalPkg({ ...localPkg, baseY: parseInt(e.target.value) || 18 })}
                className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Base Height Z (cm)</Label>
              <Input type="number" value={localPkg.baseZ}
                onChange={e => setLocalPkg({ ...localPkg, baseZ: parseInt(e.target.value) || 16 })}
                className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Service name</Label>
              <Input value={localPkg.serviceName}
                onChange={e => setLocalPkg({ ...localPkg, serviceName: e.target.value })}
                className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Goods description</Label>
              <Input value={localPkg.description}
                onChange={e => setLocalPkg({ ...localPkg, description: e.target.value })}
                className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Unit price (€)</Label>
              <Input type="number" step="0.01" value={localPkg.unitPrice}
                onChange={e => setLocalPkg({ ...localPkg, unitPrice: parseFloat(e.target.value) || 9.95 })}
                className="h-8 text-sm" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs mb-1 block">Receiver email (default)</Label>
              <Input value={localPkg.receiverEmail}
                onChange={e => setLocalPkg({ ...localPkg, receiverEmail: e.target.value })}
                className="h-8 text-sm" />
            </div>
          </div>
        </div>

        <Button onClick={save} className="w-full" style={{ background: "oklch(0.49 0.22 264)", color: "white" }}>
          Save Settings
        </Button>
      </div>
    </DialogContent>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function ShippingPage() {
  const [orders, setOrders] = useState<ParsedOrder[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [sender, setSender] = useState<SenderSettings>(DEFAULT_SENDER);
  const [pkg, setPkg] = useState<PackageSettings>(DEFAULT_PACKAGE);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    if (!file.name.endsWith(".txt")) {
      toast.error("Please upload a .txt file (Amazon unshipped orders export)");
      return;
    }
    setIsLoading(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = parseTxt(text, pkg);
        setOrders(parsed);
        setFileName(file.name);
        const warnings = parsed.filter(o => o.warnings.length > 0).length;
        toast.success(`Parsed ${parsed.length} orders${warnings > 0 ? ` (${warnings} with warnings)` : ""}`);
      } catch (err: unknown) {
        toast.error(`Parse error: ${err instanceof Error ? err.message : "Unknown error"}`);
      } finally {
        setIsLoading(false);
      }
    };
    reader.readAsText(file, "utf-8");
  }, [pkg]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = "";
  }, [handleFile]);

  const downloadXlsx = useCallback(() => {
    if (orders.length === 0) return;
    const blob = buildAlsendoXlsx(orders, sender, pkg);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const date = new Date().toISOString().slice(0, 10);
    a.download = `alsendo_import_${date}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded Alsendo import file with ${orders.length} shipments`);
  }, [orders, sender, pkg]);

  const clearOrders = useCallback(() => {
    setOrders([]);
    setFileName(null);
  }, []);

  const totalQty = orders.reduce((s, o) => s + o.quantity, 0);
  const totalWeight = orders.reduce((s, o) => s + o.weight, 0);
  const warningCount = orders.filter(o => o.warnings.length > 0).length;
  const countries = Array.from(new Set(orders.map(o => o.country))).sort();

  return (
    <DashboardLayout title="FBM Shipping Generator">
      {/* Info banner */}
      <div className="mb-6 p-4 rounded-lg border flex items-start gap-3"
        style={{ background: "oklch(0.96 0.02 264 / 0.4)", borderColor: "oklch(0.7 0.15 264 / 0.3)" }}>
        <Info className="w-5 h-5 mt-0.5 flex-shrink-0" style={{ color: "oklch(0.49 0.22 264)" }} />
        <div className="text-sm" style={{ color: "oklch(0.35 0.015 240)" }}>
          <p className="font-semibold mb-1">How to use</p>
          <p>
            Upload the <strong>unshipped orders .txt</strong> file from Amazon Seller Central (Reports → Fulfillment → Unshipped Orders).
            The tool parses all orders, calculates parcel weight and dimensions automatically, and generates an
            <strong> Alsendo-compatible XLSX</strong> ready to import directly into the logistics system.
            Sender details and package defaults are pre-configured — adjust them in <strong>Settings</strong> if needed.
          </p>
        </div>
      </div>

      {/* Action bar */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        {/* Upload */}
        <div
          className="flex-1 min-w-[280px] border-2 border-dashed rounded-lg p-4 flex items-center gap-3 cursor-pointer transition-colors hover:border-blue-400"
          style={{ borderColor: "oklch(0.7 0.15 264 / 0.5)", background: "oklch(0.98 0.01 264 / 0.3)" }}
          onDrop={handleDrop}
          onDragOver={e => e.preventDefault()}
          onClick={() => fileInputRef.current?.click()}
        >
          <input ref={fileInputRef} type="file" accept=".txt" className="hidden" onChange={handleInputChange} />
          <Upload className="w-5 h-5 flex-shrink-0" style={{ color: "oklch(0.49 0.22 264)" }} />
          <div>
            <p className="text-sm font-medium" style={{ color: "oklch(0.3 0.015 240)" }}>
              {fileName ? fileName : "Drop unshipped-orders.txt here or click to browse"}
            </p>
            <p className="text-xs" style={{ color: "oklch(0.55 0.01 240)" }}>
              Amazon Seller Central → Reports → Fulfillment → Unshipped Orders
            </p>
          </div>
          {isLoading && <RefreshCw className="w-4 h-4 animate-spin ml-auto" style={{ color: "oklch(0.49 0.22 264)" }} />}
        </div>

        {/* Settings */}
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" className="gap-2">
              <Settings2 className="w-4 h-4" />
              Settings
            </Button>
          </DialogTrigger>
          <SettingsDialog sender={sender} setSender={setSender} pkg={pkg} setPkg={setPkg} />
        </Dialog>

        {orders.length > 0 && (
          <>
            <Button variant="outline" className="gap-2 text-red-600 border-red-200 hover:bg-red-50" onClick={clearOrders}>
              <Trash2 className="w-4 h-4" />
              Clear
            </Button>
            <Button onClick={downloadXlsx} className="gap-2"
              style={{ background: "oklch(0.49 0.22 264)", color: "white" }}>
              <Download className="w-4 h-4" />
              Download Alsendo XLSX ({orders.length})
            </Button>
          </>
        )}
      </div>

      {/* Stats row */}
      {orders.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          {[
            { label: "Total Orders", value: orders.length, icon: FileText, color: "oklch(0.49 0.22 264)" },
            { label: "Total Items", value: totalQty, icon: Package, color: "oklch(0.55 0.18 145)" },
            { label: "Total Weight", value: `${totalWeight.toFixed(2)} kg`, icon: Weight, color: "oklch(0.55 0.18 30)" },
            { label: "Countries", value: countries.join(", "), icon: Truck, color: "oklch(0.55 0.18 200)" },
            { label: "Warnings", value: warningCount, icon: AlertCircle, color: warningCount > 0 ? "oklch(0.65 0.2 30)" : "oklch(0.55 0.18 145)" },
          ].map(({ label, value, icon: Icon, color }) => (
            <Card key={label} className="border-0 shadow-sm">
              <CardContent className="p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Icon className="w-3.5 h-3.5" style={{ color }} />
                  <span className="text-xs" style={{ color: "oklch(0.55 0.01 240)" }}>{label}</span>
                </div>
                <p className="text-lg font-bold truncate" style={{ fontFamily: "'Space Grotesk', sans-serif", color: "oklch(0.2 0.015 240)" }}>
                  {value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Sender summary card */}
      {orders.length > 0 && (
        <Card className="border-0 shadow-sm mb-6">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold flex items-center gap-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              <MapPin className="w-4 h-4" style={{ color: "oklch(0.49 0.22 264)" }} />
              Sender (all shipments)
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="flex flex-wrap gap-4 text-sm" style={{ color: "oklch(0.35 0.015 240)" }}>
              <span className="flex items-center gap-1.5"><User className="w-3.5 h-3.5 opacity-60" />{sender.company}</span>
              <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 opacity-60" />{sender.street}, {sender.city} {sender.postalCode}, {sender.countryCode}</span>
              <span className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 opacity-60" />{sender.phone}</span>
              <span className="flex items-center gap-1.5 opacity-60">Service: <strong>{pkg.serviceName}</strong></span>
              <span className="flex items-center gap-1.5 opacity-60">Base: {pkg.baseX}×{pkg.baseY}×{pkg.baseZ}cm / {pkg.baseWeight}kg per item</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Orders preview table */}
      {orders.length > 0 ? (
        <Card className="border-0 shadow-sm">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold flex items-center gap-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              <Truck className="w-4 h-4" style={{ color: "oklch(0.49 0.22 264)" }} />
              Shipment Preview — {orders.length} orders ready for export
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b" style={{ background: "oklch(0.97 0.005 240)" }}>
                    <TableHead className="text-xs font-semibold px-4 py-2">Order ID</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2">Recipient</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2">Address</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2">Country</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2">Phone</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2 text-center">Qty</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2 text-right">Weight</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2 text-right">Dims (cm)</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2">SKU</TableHead>
                    <TableHead className="text-xs font-semibold px-3 py-2">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order, i) => (
                    <TableRow key={order.orderId + i}
                      className="border-b hover:bg-slate-50/50 transition-colors"
                      style={{ borderColor: "oklch(0.93 0.004 286)" }}>
                      <TableCell className="px-4 py-2.5">
                        <div className="text-xs font-mono" style={{ color: "oklch(0.4 0.015 240)" }}>
                          {order.orderId}
                        </div>
                        <div className="text-xs opacity-50">{order.purchaseDate}</div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <div className="text-xs font-medium" style={{ color: "oklch(0.25 0.015 240)" }}>
                          {order.recipientName}
                        </div>
                        {order.companyName && (
                          <div className="text-xs opacity-60">{order.companyName}</div>
                        )}
                        {order.isBusiness && (
                          <Badge variant="outline" className="text-xs px-1 py-0 h-4 mt-0.5"
                            style={{ borderColor: "oklch(0.7 0.15 264 / 0.5)", color: "oklch(0.49 0.22 264)" }}>
                            B2B
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 max-w-[180px]">
                        <div className="text-xs truncate" style={{ color: "oklch(0.4 0.015 240)" }}>
                          {[order.address1, order.address2, order.address3].filter(Boolean).join(", ")}
                        </div>
                        <div className="text-xs opacity-60">{order.city} {order.postalCode}</div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge className="text-xs font-mono"
                          style={{ background: "oklch(0.94 0.02 264 / 0.5)", color: "oklch(0.35 0.15 264)", border: "none" }}>
                          {order.country}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <div className="text-xs font-mono" style={{ color: "oklch(0.4 0.015 240)" }}>
                          {order.phone || <span className="text-red-500">—</span>}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-center">
                        <span className="text-sm font-bold" style={{ fontFamily: "'Space Grotesk', sans-serif", color: "oklch(0.35 0.015 240)" }}>
                          {order.quantity}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right">
                        <span className="text-xs font-mono font-semibold" style={{ color: "oklch(0.35 0.18 145)" }}>
                          {order.weight} kg
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right">
                        <span className="text-xs font-mono" style={{ color: "oklch(0.45 0.015 240)" }}>
                          {order.dimX}×{order.dimY}×{order.dimZ}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <span className="text-xs font-mono" style={{ color: "oklch(0.45 0.015 240)" }}>
                          {order.sku}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        {order.warnings.length > 0 ? (
                          <Tooltip>
                            <TooltipTrigger>
                              <div className="flex items-center gap-1">
                                <AlertCircle className="w-4 h-4" style={{ color: "oklch(0.65 0.2 30)" }} />
                                <span className="text-xs" style={{ color: "oklch(0.65 0.2 30)" }}>
                                  {order.warnings.length} warning{order.warnings.length > 1 ? "s" : ""}
                                </span>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent>
                              <ul className="text-xs space-y-0.5">
                                {order.warnings.map((w, wi) => <li key={wi}>• {w}</li>)}
                              </ul>
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <div className="flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" style={{ color: "oklch(0.55 0.18 145)" }} />
                            <span className="text-xs" style={{ color: "oklch(0.55 0.18 145)" }}>OK</span>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : (
        /* Empty state */
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
            style={{ background: "oklch(0.94 0.02 264 / 0.4)" }}>
            <Truck className="w-8 h-8" style={{ color: "oklch(0.49 0.22 264)" }} />
          </div>
          <h3 className="text-lg font-semibold mb-2" style={{ fontFamily: "'Space Grotesk', sans-serif", color: "oklch(0.25 0.015 240)" }}>
            No orders loaded
          </h3>
          <p className="text-sm max-w-md" style={{ color: "oklch(0.55 0.01 240)" }}>
            Upload your Amazon unshipped orders .txt file above to parse orders and generate the Alsendo shipping import file.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-4 text-left max-w-lg">
            {[
              { step: "1", title: "Download from Amazon", desc: "Reports → Fulfillment → Unshipped Orders → Request .txt" },
              { step: "2", title: "Upload & Preview", desc: "Drop the file here — orders are parsed instantly in your browser" },
              { step: "3", title: "Export to Alsendo", desc: "Click Download to get the XLSX import file, ready to upload" },
            ].map(({ step, title, desc }) => (
              <div key={step} className="p-3 rounded-lg border" style={{ borderColor: "oklch(0.92 0.004 286)" }}>
                <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold mb-2"
                  style={{ background: "oklch(0.49 0.22 264)", color: "white", fontFamily: "'Space Grotesk', sans-serif" }}>
                  {step}
                </div>
                <p className="text-xs font-semibold mb-1" style={{ color: "oklch(0.25 0.015 240)" }}>{title}</p>
                <p className="text-xs" style={{ color: "oklch(0.55 0.01 240)" }}>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
