import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";

// Platform pages
import LoginRedirect from "./pages/platform/LoginRedirect";
import PlatformDashboard from "./pages/platform/PlatformDashboard";
import TenantManagement from "./pages/platform/TenantManagement";
import PlatformInvoices from "./pages/platform/PlatformInvoices";
import PlatformSettings from "./pages/platform/PlatformSettings";
import PlatformMailing from "./pages/platform/PlatformMailing";
import PayInvoice from "./pages/platform/PayInvoice";

// Tenant admin pages
import Dashboard from "./pages/Dashboard";
import Fleet from "./pages/Fleet";
import Reservations from "./pages/Reservations";
import Clients from "./pages/Clients";
import Contracts from "./pages/Contracts";
import Invoices from "./pages/Invoices";
import DamageReports from "./pages/DamageReports";
import Coupons from "./pages/Coupons";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import Notifications from "./pages/Notifications";
import NotFound from "./pages/NotFound";
import Auth from "./pages/admin/Auth";
import ResetPassword from "./pages/admin/ResetPassword";
import SetPassword from "./pages/admin/SetPassword";

// Public tenant pages
import Home from "./pages/public/Home";
import Vehicles from "./pages/public/Vehicles";
import VehicleDetails from "./pages/public/VehicleDetails";
import Checkout from "./pages/public/Checkout";
import Confirmation from "./pages/public/Confirmation";
import ManageReservation from "./pages/public/ManageReservation";
import Terms from "./pages/public/Terms";
import ApiDocs from "./pages/public/ApiDocs";
import QuoteAccept from "./pages/public/QuoteAccept";

// Layout & Auth
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { ScrollToTop } from "./components/ScrollToTop";
import TenantRouteWrapper, { CustomDomainTenantWrapper } from "./components/tenant/TenantRouteWrapper";
import { CustomDomainDetector, useCustomDomain } from "./components/routing/CustomDomainDetector";
import DemoRouteWrapper from "./components/demo/DemoRouteWrapper";

const queryClient = new QueryClient();

function AppRoutes() {
  const { isCustomDomain, isLoading } = useCustomDomain();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Custom domain: serve tenant public site directly at root paths
  if (isCustomDomain) {
    return (
      <Routes>
        {/* Tenant public routes served at root — no slug in URL */}
        <Route path="/" element={<CustomDomainTenantWrapper />}>
          <Route index element={<Home />} />
          <Route path="vehicles" element={<Vehicles />} />
          <Route path="vehicles/:id" element={<VehicleDetails />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="confirmation/:id" element={<Confirmation />} />
          <Route path="manage-reservation" element={<ManageReservation />} />
          <Route path="terms" element={<Terms />} />
          <Route path="quote/accept" element={<QuoteAccept />} />

          {/* Admin routes on custom domain */}
          <Route path="admin" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="admin/auth" element={<Auth />} />
          <Route path="admin/reset-password" element={<ResetPassword />} />
          <Route path="admin/set-password" element={<SetPassword />} />
          <Route path="admin/fleet" element={<ProtectedRoute><Fleet /></ProtectedRoute>} />
          <Route path="admin/reservations" element={<ProtectedRoute><Reservations /></ProtectedRoute>} />
          <Route path="admin/clients" element={<ProtectedRoute><Clients /></ProtectedRoute>} />
          <Route path="admin/contracts" element={<ProtectedRoute><Contracts /></ProtectedRoute>} />
          <Route path="admin/invoices" element={<ProtectedRoute><Invoices /></ProtectedRoute>} />
          <Route path="admin/damage-reports" element={<ProtectedRoute><DamageReports /></ProtectedRoute>} />
          <Route path="admin/coupons" element={<ProtectedRoute><Coupons /></ProtectedRoute>} />
          <Route path="admin/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
          <Route path="admin/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        </Route>

        {/* Demo routes on custom domain */}
        <Route path="/demo" element={<DemoRouteWrapper />}>
          <Route index element={<Navigate to="/demo/admin" replace />} />
          <Route path="home" element={<Home />} />
          <Route path="vehicles" element={<Vehicles />} />
          <Route path="vehicles/:id" element={<VehicleDetails />} />
          <Route path="admin" element={<Dashboard />} />
          <Route path="admin/fleet" element={<Fleet />} />
          <Route path="admin/reservations" element={<Reservations />} />
          <Route path="admin/clients" element={<Clients />} />
          <Route path="admin/invoices" element={<Invoices />} />
          <Route path="admin/coupons" element={<Coupons />} />
          <Route path="admin/damage-reports" element={<DamageReports />} />
          <Route path="admin/analytics" element={<Analytics />} />
          <Route path="admin/notifications" element={<Notifications />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    );
  }

  // Standard routing (slug-based or platform)
  return (
    <Routes>
      <Route path="/" element={<LoginRedirect />} />

      <Route path="/admin/auth" element={<Auth />} />
      <Route path="/admin/reset-password" element={<ResetPassword />} />
      <Route path="/admin/set-password" element={<SetPassword />} />

      <Route path="/admin" element={<ProtectedRoute requireSuperAdmin><PlatformDashboard /></ProtectedRoute>} />
      <Route path="/admin/tenants" element={<ProtectedRoute requireSuperAdmin><TenantManagement /></ProtectedRoute>} />
      <Route path="/admin/platform-invoices" element={<ProtectedRoute requireSuperAdmin><PlatformInvoices /></ProtectedRoute>} />
      <Route path="/admin/mailing" element={<ProtectedRoute requireSuperAdmin><PlatformMailing /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute requireSuperAdmin><PlatformSettings /></ProtectedRoute>} />

      {/* Public routes — must be before /:slug to avoid slug collision */}
      <Route path="/pay-invoice/:invoiceId" element={<PayInvoice />} />
      <Route path="/api-docs" element={<ApiDocs />} />

      {/* Demo routes — no auth required, read-only */}
      <Route path="/demo" element={<DemoRouteWrapper />}>
        <Route index element={<Navigate to="/demo/admin" replace />} />
        <Route path="home" element={<Home />} />
        <Route path="vehicles/:id" element={<VehicleDetails />} />
        <Route path="admin" element={<Dashboard />} />
        <Route path="admin/fleet" element={<Fleet />} />
        <Route path="admin/reservations" element={<Reservations />} />
        <Route path="admin/clients" element={<Clients />} />
        <Route path="admin/invoices" element={<Invoices />} />
        <Route path="admin/coupons" element={<Coupons />} />
        <Route path="admin/damage-reports" element={<DamageReports />} />
        <Route path="admin/analytics" element={<Analytics />} />
        <Route path="admin/analytics" element={<Analytics />} />
          <Route path="admin/notifications" element={<Notifications />} />
        </Route>

      <Route path="/:slug" element={<TenantRouteWrapper />}>
        <Route index element={<Home />} />
        <Route path="vehicles" element={<Vehicles />} />
        <Route path="vehicles/:id" element={<VehicleDetails />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="confirmation/:id" element={<Confirmation />} />
        <Route path="manage-reservation" element={<ManageReservation />} />
        <Route path="terms" element={<Terms />} />
        <Route path="quote/accept" element={<QuoteAccept />} />

        <Route path="admin" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="admin/fleet" element={<ProtectedRoute><Fleet /></ProtectedRoute>} />
        <Route path="admin/reservations" element={<ProtectedRoute><Reservations /></ProtectedRoute>} />
        <Route path="admin/clients" element={<ProtectedRoute><Clients /></ProtectedRoute>} />
        <Route path="admin/contracts" element={<ProtectedRoute><Contracts /></ProtectedRoute>} />
        <Route path="admin/invoices" element={<ProtectedRoute><Invoices /></ProtectedRoute>} />
        <Route path="admin/damage-reports" element={<ProtectedRoute><DamageReports /></ProtectedRoute>} />
        <Route path="admin/coupons" element={<ProtectedRoute><Coupons /></ProtectedRoute>} />
        <Route path="admin/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
        <Route path="admin/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
        <Route path="admin/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
        <CustomDomainDetector>
          <AppRoutes />
        </CustomDomainDetector>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
