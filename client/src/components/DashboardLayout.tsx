// Design: Operational Command Center — main layout wrapper
import Sidebar from "./Sidebar";

interface DashboardLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export default function DashboardLayout({ children, title, subtitle }: DashboardLayoutProps) {
  return (
    <div className="min-h-screen flex" style={{ background: "oklch(0.97 0.002 240)" }}>
      <Sidebar />
      <div className="flex-1 ml-56 flex flex-col min-h-screen">
        {/* Top header */}
        <header className="sticky top-0 z-30 bg-white border-b border-border px-6 py-4 flex items-center justify-between"
          style={{ background: "oklch(1 0 0)" }}>
          <div>
            <h1 className="text-lg font-semibold text-foreground" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium"
              style={{ background: "oklch(0.95 0.06 27)", color: "oklch(0.45 0.18 27)" }}>
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
              Live: March 1–9, 2026
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
