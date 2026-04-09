// Design: Operational Command Center — dark sidebar, Space Grotesk branding
import { Link, useLocation } from "wouter";
import {
  LayoutDashboard,
  Globe,
  Package,
  Receipt,
  TrendingDown,
  ChevronRight,
  Upload,
  ShoppingCart,
  ClipboardList,
  FileCode,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";

const analyticsItems = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/marketplaces", label: "Marketplaces", icon: Globe },
  { href: "/products", label: "Products", icon: Package },
  { href: "/fee-audit", label: "Fee Audit", icon: Receipt },
  { href: "/upload", label: "Upload CSV", icon: Upload },
];

const toolsItems = [
  { href: "/order-planner", label: "Order Planner", icon: ShoppingCart },
  { href: "/fbm-orders", label: "FBM Orders", icon: ClipboardList },
  { href: "/xml-feed", label: "XML Feed", icon: FileCode },
  { href: "/shipping", label: "Shipping Labels", icon: Truck },
];

export default function Sidebar() {
  const [location] = useLocation();

  return (
    <aside className="fixed left-0 top-0 h-full w-56 flex flex-col z-40"
      style={{ background: "oklch(0.12 0.015 240)" }}>
      {/* Logo */}
      <div className="px-4 py-5 border-b" style={{ borderColor: "oklch(0.25 0.015 240)" }}>
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md flex items-center justify-center"
            style={{ background: "oklch(0.49 0.22 264)" }}>
            <TrendingDown className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-white font-semibold text-sm leading-none" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              Atvila
            </p>
            <p className="text-xs mt-0.5" style={{ color: "oklch(0.52 0.015 240)" }}>
              Fee Audit
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-4 space-y-0.5">
        <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-widest"
          style={{ color: "oklch(0.42 0.015 240)" }}>
          Analytics
        </p>
        {analyticsItems.map(({ href, label, icon: Icon }) => {
          const isActive = location === href;
          return (
            <Link key={href} href={href}>
              <div className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all duration-150 group",
                isActive
                  ? "text-white"
                  : "hover:text-white"
              )}
                style={{
                  background: isActive ? "oklch(0.49 0.22 264 / 0.25)" : undefined,
                  color: isActive ? "oklch(0.85 0.12 264)" : "oklch(0.6 0.01 240)",
                }}>
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{label}</span>
                {isActive && <ChevronRight className="w-3 h-3 ml-auto opacity-60" />}
              </div>
            </Link>
          );
        })}

        <p className="px-3 pt-4 pb-2 text-xs font-semibold uppercase tracking-widest"
          style={{ color: "oklch(0.42 0.015 240)" }}>
          Tools
        </p>
        {toolsItems.map(({ href, label, icon: Icon }) => {
          const isActive = location === href;
          return (
            <Link key={href} href={href}>
              <div className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all duration-150 group",
                isActive ? "text-white" : "hover:text-white"
              )}
                style={{
                  background: isActive ? "oklch(0.49 0.22 264 / 0.25)" : undefined,
                  color: isActive ? "oklch(0.85 0.12 264)" : "oklch(0.6 0.01 240)",
                }}>
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{label}</span>
                {isActive && <ChevronRight className="w-3 h-3 ml-auto opacity-60" />}
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="px-4 py-4 border-t" style={{ borderColor: "oklch(0.25 0.015 240)" }}>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
            style={{ background: "oklch(0.49 0.22 264)" }}>
            A
          </div>
          <div>
            <p className="text-xs font-medium" style={{ color: "oklch(0.75 0.005 240)" }}>
              amazon@atvila.lt
            </p>
            <p className="text-xs" style={{ color: "oklch(0.45 0.01 240)" }}>
              EU Seller Account
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
