import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Dashboard from "./pages/Dashboard";
import MarketplacePage from "./pages/MarketplacePage";
import ProductsPage from "./pages/ProductsPage";
import FeeAuditPage from "./pages/FeeAuditPage";
import UploadPage from "./pages/UploadPage";
import OrderPlannerPage from "./pages/OrderPlannerPage";
import FbmOrdersPage from "./pages/FbmOrdersPage";
import XmlFeedPage from "./pages/XmlFeedPage";
import ShippingPage from "./pages/ShippingPage";

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Dashboard} />
      <Route path={"/marketplaces"} component={MarketplacePage} />
      <Route path={"/products"} component={ProductsPage} />
      <Route path={"/fee-audit"} component={FeeAuditPage} />
      <Route path={"/upload"} component={UploadPage} />
      <Route path={"/order-planner"} component={OrderPlannerPage} />
      <Route path={"/fbm-orders"} component={FbmOrdersPage} />
      <Route path={"/xml-feed"} component={XmlFeedPage} />
      <Route path={"/shipping"} component={ShippingPage} />
      <Route component={Dashboard} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
