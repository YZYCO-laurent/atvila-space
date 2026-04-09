// Design: Operational Command Center — XML Feed Generator module
// Allows viewing the pre-scraped atvila.lt product XML feed, filtering/searching,
// and downloading it. Also shows scrape stats and product table.

import { useState, useMemo, useCallback, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Download,
  Upload,
  Search,
  RefreshCw,
  Package,
  Tag,
  Euro,
  Image,
  Filter,
  FileCode,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  Info,
} from "lucide-react";
import { toast } from "sonner";

// ─── Types ───────────────────────────────────────────────────────────────────
interface Product {
  sku: string;
  name: string;
  price: string;
  currency: string;
  main_category: string;
  sub_category: string;
  sub_sub_category: string;
  category_path: string;
  url: string;
  image_url: string;
  additional_images: string[];
  description: string;
  sizes: string[];
  in_stock: boolean;
  scraped_at: string;
}

// CDN URL for the full scraped product catalog (954 products)
const PRODUCTS_CDN_URL = "https://d2xsxph8kpxj0f.cloudfront.net/310519663395614762/TKfcKKtyg6gxsMg8EWP46a/atvila_products_c9738d43.json";

const SAMPLE_PRODUCTS: Product[] = [];

// ─── XML Generator ───────────────────────────────────────────────────────────
function generateXML(products: Product[]): string {
  const now = new Date().toUTCString();
  const items = products.map(p => `
  <item>
    <title><![CDATA[${p.name}]]></title>
    <link>${p.url}</link>
    <description><![CDATA[${p.description}]]></description>
    <g:id>${p.sku}</g:id>
    <g:title><![CDATA[${p.name}]]></g:title>
    <g:description><![CDATA[${p.description}]]></g:description>
    <g:link>${p.url}</g:link>
    <g:image_link>${p.image_url}</g:image_link>
    <g:availability>${p.in_stock ? "in stock" : "out of stock"}</g:availability>
    <g:price>${p.price || "0"} EUR</g:price>
    <g:brand>Atvila</g:brand>
    <g:mpn>${p.sku}</g:mpn>
    <g:condition>new</g:condition>
    <g:product_type><![CDATA[${p.category_path}]]></g:product_type>
    <g:custom_label_0>${p.main_category}</g:custom_label_0>
    <g:custom_label_1>${p.sub_category}</g:custom_label_1>
    <g:custom_label_2>${p.sub_sub_category}</g:custom_label_2>${p.sizes.length ? `\n    <g:size>${p.sizes.join(", ")}</g:size>` : ""}
    <g:custom_label_3>${p.scraped_at}</g:custom_label_3>
  </item>`).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Atvila.lt Product Feed</title>
    <link>https://www.atvila.lt</link>
    <description>Darbo saugos prekės — UAB Atvila</description>
    <lastBuildDate>${now}</lastBuildDate>
    <generator>Atvila Dashboard v1.0</generator>
${items}
  </channel>
</rss>`;
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function XmlFeedPage() {
  const [products, setProducts] = useState<Product[]>(SAMPLE_PRODUCTS);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [feedLoaded, setFeedLoaded] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  // Auto-load the full product catalog from CDN on mount
  const loadFromCDN = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(PRODUCTS_CDN_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: Product[] = await res.json();
      setProducts(data);
      setFeedLoaded(true);
      setLastUpdated(new Date().toLocaleString());
      toast.success(`Loaded ${data.length} products from atvila.lt`);
    } catch (err) {
      toast.error("Failed to load product catalog — upload JSON manually");
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load on mount
  useEffect(() => {
    loadFromCDN();
  }, [loadFromCDN]);

  // ── Derived data ──
  const categories = useMemo(() => {
    const cats = new Set(products.map(p => p.main_category).filter(Boolean));
    return ["all", ...Array.from(cats).sort()];
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter(p => {
      const matchSearch = !search ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase()) ||
        p.category_path.toLowerCase().includes(search.toLowerCase());
      const matchCat = categoryFilter === "all" || p.main_category === categoryFilter;
      const matchStock = stockFilter === "all" ||
        (stockFilter === "in_stock" && p.in_stock) ||
        (stockFilter === "out_of_stock" && !p.in_stock);
      return matchSearch && matchCat && matchStock;
    });
  }, [products, search, categoryFilter, stockFilter]);

  const stats = useMemo(() => ({
    total: products.length,
    withPrice: products.filter(p => p.price && p.price !== "0").length,
    withImage: products.filter(p => p.image_url).length,
    withSizes: products.filter(p => p.sizes.length > 0).length,
    inStock: products.filter(p => p.in_stock).length,
    categories: new Set(products.map(p => p.main_category).filter(Boolean)).size,
  }), [products]);

  // ── Load JSON file ──
  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    const reader = new FileReader();

    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        let parsed: Product[] = [];

        if (file.name.endsWith(".json")) {
          parsed = JSON.parse(text);
        } else {
          toast.error("Please upload a JSON file (atvila_products.json)");
          setIsLoading(false);
          return;
        }

        if (!Array.isArray(parsed) || parsed.length === 0) {
          toast.error("Invalid format — expected an array of products");
          setIsLoading(false);
          return;
        }

        setProducts(parsed);
        setFeedLoaded(true);
        setLastUpdated(new Date().toLocaleString());
        toast.success(`Loaded ${parsed.length} products from ${file.name}`);
      } catch (err) {
        toast.error("Failed to parse file — check format");
      } finally {
        setIsLoading(false);
      }
    };

    reader.readAsText(file, "utf-8");
    e.target.value = "";
  }, []);

  // ── Download XML ──
  const downloadXML = useCallback(() => {
    const xml = generateXML(filtered);
    const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `atvila_products_feed_${new Date().toISOString().slice(0, 10)}.xml`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded XML feed with ${filtered.length} products`);
  }, [filtered]);

  // ── Download JSON ──
  const downloadJSON = useCallback(() => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `atvila_products_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded JSON with ${filtered.length} products`);
  }, [filtered]);

  // ── Copy XML to clipboard ──
  const copyXML = useCallback(() => {
    const xml = generateXML(filtered.slice(0, 50));
    navigator.clipboard.writeText(xml).then(() => {
      toast.success("First 50 products copied as XML to clipboard");
    });
  }, [filtered]);

  return (
    <DashboardLayout title="Product XML Feed">
      {/* Header info banner */}
      <div className="mb-6 p-4 rounded-lg border flex items-start gap-3"
        style={{ background: "oklch(0.96 0.02 264 / 0.4)", borderColor: "oklch(0.7 0.15 264 / 0.3)" }}>
        <Info className="w-5 h-5 mt-0.5 flex-shrink-0" style={{ color: "oklch(0.49 0.22 264)" }} />
        <div className="text-sm" style={{ color: "oklch(0.35 0.015 240)" }}>
          <p className="font-semibold mb-1">How this works</p>
          <p>This module generates a <strong>Google Merchant Center compatible XML product feed</strong> from atvila.lt product data. 
          The catalog (<strong>954 products</strong> across 4 categories) is automatically loaded from the latest scrape of atvila.lt. 
          You can filter by category, search by SKU or name, and download a filtered XML feed for any marketplace or integration.</p>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        {[
          { label: "Total Products", value: stats.total, icon: Package, color: "oklch(0.49 0.22 264)" },
          { label: "With Price", value: stats.withPrice, icon: Euro, color: "oklch(0.55 0.18 145)" },
          { label: "With Image", value: stats.withImage, icon: Image, color: "oklch(0.55 0.18 200)" },
          { label: "With Sizes", value: stats.withSizes, icon: Tag, color: "oklch(0.55 0.18 30)" },
          { label: "In Stock", value: stats.inStock, icon: CheckCircle, color: "oklch(0.55 0.18 145)" },
          { label: "Categories", value: stats.categories, icon: Filter, color: "oklch(0.55 0.18 300)" },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label} className="border-0 shadow-sm">
            <CardContent className="p-3">
              <div className="flex items-center gap-2 mb-1">
                <Icon className="w-3.5 h-3.5" style={{ color }} />
                <span className="text-xs" style={{ color: "oklch(0.55 0.01 240)" }}>{label}</span>
              </div>
              <p className="text-xl font-bold" style={{ fontFamily: "'Space Grotesk', sans-serif", color: "oklch(0.2 0.015 240)" }}>
                {value.toLocaleString()}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Actions row */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        {/* Refresh from CDN */}
        <Button variant="outline" className="gap-2" disabled={isLoading} onClick={loadFromCDN}>
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          {isLoading ? "Loading catalog..." : "Refresh from atvila.lt"}
        </Button>

        {/* Upload custom JSON */}
        <label className="cursor-pointer">
          <input type="file" accept=".json" className="hidden" onChange={handleFileUpload} />
          <Button variant="outline" className="gap-2" disabled={isLoading} asChild>
            <span>
              <Upload className="w-4 h-4" />
              Upload custom JSON
            </span>
          </Button>
        </label>

        {feedLoaded && lastUpdated && (
          <span className="text-xs" style={{ color: "oklch(0.55 0.01 240)" }}>
            Updated: {lastUpdated}
          </span>
        )}

        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={copyXML} className="gap-1.5">
            <FileCode className="w-3.5 h-3.5" />
            Copy XML (50)
          </Button>
          <Button variant="outline" size="sm" onClick={downloadJSON} className="gap-1.5">
            <Download className="w-3.5 h-3.5" />
            Download JSON
          </Button>
          <Button size="sm" onClick={downloadXML} className="gap-1.5"
            style={{ background: "oklch(0.49 0.22 264)", color: "white" }}>
            <Download className="w-3.5 h-3.5" />
            Download XML Feed ({filtered.length})
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="border-0 shadow-sm mb-4">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "oklch(0.55 0.01 240)" }} />
              <Input
                placeholder="Search by name, SKU, category..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9 h-9"
              />
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-52 h-9">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                {categories.map(c => (
                  <SelectItem key={c} value={c}>
                    {c === "all" ? "All categories" : c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={stockFilter} onValueChange={setStockFilter}>
              <SelectTrigger className="w-36 h-9">
                <SelectValue placeholder="Stock status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All stock</SelectItem>
                <SelectItem value="in_stock">In stock</SelectItem>
                <SelectItem value="out_of_stock">Out of stock</SelectItem>
              </SelectContent>
            </Select>

            {(search || categoryFilter !== "all" || stockFilter !== "all") && (
              <Button variant="ghost" size="sm" onClick={() => {
                setSearch(""); setCategoryFilter("all"); setStockFilter("all");
              }}>
                Clear filters
              </Button>
            )}

            <span className="text-sm ml-auto" style={{ color: "oklch(0.55 0.01 240)" }}>
              Showing {filtered.length} of {products.length} products
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Product table */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Product Catalog
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow style={{ borderColor: "oklch(0.92 0.004 286)" }}>
                  <TableHead className="w-20 text-xs">Image</TableHead>
                  <TableHead className="text-xs">SKU</TableHead>
                  <TableHead className="text-xs">Name</TableHead>
                  <TableHead className="text-xs">Category</TableHead>
                  <TableHead className="text-xs text-right">Price</TableHead>
                  <TableHead className="text-xs">Sizes</TableHead>
                  <TableHead className="text-xs">Stock</TableHead>
                  <TableHead className="text-xs">Link</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.slice(0, 200).map((p, i) => (
                  <TableRow key={`${p.sku}-${i}`} className="hover:bg-slate-50/50"
                    style={{ borderColor: "oklch(0.95 0.002 286)" }}>
                    <TableCell className="py-2">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.name}
                          className="w-10 h-10 object-contain rounded border bg-white"
                          style={{ borderColor: "oklch(0.92 0.004 286)" }}
                          onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                        />
                      ) : (
                        <div className="w-10 h-10 rounded border flex items-center justify-center"
                          style={{ borderColor: "oklch(0.92 0.004 286)", background: "oklch(0.97 0.001 286)" }}>
                          <Package className="w-4 h-4" style={{ color: "oklch(0.7 0.01 240)" }} />
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="py-2">
                      <code className="text-xs px-1.5 py-0.5 rounded font-mono"
                        style={{ background: "oklch(0.96 0.01 264 / 0.4)", color: "oklch(0.35 0.15 264)" }}>
                        {p.sku}
                      </code>
                    </TableCell>
                    <TableCell className="py-2 max-w-xs">
                      <p className="text-xs font-medium leading-snug line-clamp-2"
                        style={{ color: "oklch(0.25 0.015 240)" }}>
                        {p.name}
                      </p>
                    </TableCell>
                    <TableCell className="py-2">
                      <div className="text-xs" style={{ color: "oklch(0.5 0.01 240)" }}>
                        <p className="font-medium">{p.main_category}</p>
                        {p.sub_sub_category && (
                          <p className="text-xs opacity-70 truncate max-w-32">{p.sub_sub_category}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-2 text-right">
                      <span className="text-sm font-semibold" style={{ color: "oklch(0.35 0.18 145)" }}>
                        {p.price ? `€${p.price}` : "—"}
                      </span>
                    </TableCell>
                    <TableCell className="py-2">
                      {p.sizes.length > 0 ? (
                        <div className="flex flex-wrap gap-0.5 max-w-24">
                          {p.sizes.slice(0, 4).map(s => (
                            <span key={s} className="text-xs px-1 py-0.5 rounded"
                              style={{ background: "oklch(0.95 0.005 240)", color: "oklch(0.45 0.01 240)" }}>
                              {s}
                            </span>
                          ))}
                          {p.sizes.length > 4 && (
                            <span className="text-xs" style={{ color: "oklch(0.6 0.01 240)" }}>
                              +{p.sizes.length - 4}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs" style={{ color: "oklch(0.7 0.01 240)" }}>—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-2">
                      <Badge variant="outline" className="text-xs"
                        style={{
                          borderColor: p.in_stock ? "oklch(0.7 0.15 145)" : "oklch(0.7 0.15 25)",
                          color: p.in_stock ? "oklch(0.45 0.18 145)" : "oklch(0.5 0.18 25)",
                          background: p.in_stock ? "oklch(0.96 0.05 145 / 0.4)" : "oklch(0.96 0.05 25 / 0.4)",
                        }}>
                        {p.in_stock ? (
                          <><CheckCircle className="w-2.5 h-2.5 mr-1" />In Stock</>
                        ) : (
                          <><AlertCircle className="w-2.5 h-2.5 mr-1" />Out</>
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2">
                      <a href={p.url} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs hover:underline"
                        style={{ color: "oklch(0.49 0.22 264)" }}>
                        <ExternalLink className="w-3 h-3" />
                        View
                      </a>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12">
                      <Package className="w-8 h-8 mx-auto mb-2" style={{ color: "oklch(0.7 0.01 240)" }} />
                      <p className="text-sm" style={{ color: "oklch(0.55 0.01 240)" }}>
                        No products match your filters
                      </p>
                    </TableCell>
                  </TableRow>
                )}
                {filtered.length > 200 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-4">
                      <p className="text-xs" style={{ color: "oklch(0.55 0.01 240)" }}>
                        Showing first 200 of {filtered.length} results. Download XML/JSON to get all products.
                      </p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* XML Preview */}
      <Card className="border-0 shadow-sm mt-4">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              XML Feed Preview (first 3 products)
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={copyXML} className="gap-1.5 text-xs">
              <FileCode className="w-3.5 h-3.5" />
              Copy
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <pre className="text-xs overflow-x-auto p-4 rounded-lg leading-relaxed"
            style={{
              background: "oklch(0.12 0.015 240)",
              color: "oklch(0.75 0.05 264)",
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              maxHeight: "320px",
            }}>
            {generateXML(filtered.slice(0, 3))}
          </pre>
        </CardContent>
      </Card>

      {/* Instructions */}
      <Card className="border-0 shadow-sm mt-4">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            How to Refresh the Feed
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3 text-sm" style={{ color: "oklch(0.4 0.015 240)" }}>
            <li className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ background: "oklch(0.49 0.22 264)" }}>1</span>
              <div>
                <p className="font-medium">Run the scraper</p>
                <code className="text-xs block mt-1 px-2 py-1 rounded"
                  style={{ background: "oklch(0.96 0.005 240)", color: "oklch(0.35 0.1 264)" }}>
                  python3 /home/ubuntu/atvila_scraper/scrape_atvila.py
                </code>
                <p className="text-xs mt-1 opacity-70">Takes ~20 minutes for ~500 products. Outputs <code>atvila_products.json</code></p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ background: "oklch(0.49 0.22 264)" }}>2</span>
              <div>
                <p className="font-medium">Upload the JSON file</p>
                <p className="text-xs mt-1 opacity-70">Click "Load atvila_products.json" above and select the output file</p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ background: "oklch(0.49 0.22 264)" }}>3</span>
              <div>
                <p className="font-medium">Filter and download</p>
                <p className="text-xs mt-1 opacity-70">Filter by category or stock status, then click "Download XML Feed" to get the Google Merchant Center compatible file</p>
              </div>
            </li>
          </ol>
        </CardContent>
      </Card>
    </DashboardLayout>
  );
}
