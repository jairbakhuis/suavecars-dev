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

// Tenant admin pages
import Dashboard from "./pages/Dashboard";
import Fleet from "./pages/Fleet";
import Reservations from "./pages/Reservations";
import Clients from "./pages/Clients";
import Contracts from "./pages/Contracts";
import Invoices from "./pages/Invoices";
import DamageReports from "./pages/DamageReports";
import Settings from "./pages/Settings";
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

// Layout & Auth
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { ScrollToTop } from "./components/ScrollToTop";
import TenantRouteWrapper from "./components/tenant/TenantRouteWrapper";
import { CustomDomainDetector, useCustomDomain } from "./components/routing/CustomDomainDetector";

const queryClient = new QueryClient();

function AppRoutes() {
  const { isCustomDomain, tenantSlug, isLoading } = useCustomDomain();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Custom domain: serve tenant public site directly at root paths
  if (isCustomDomain && tenantSlug) {
    return (
      <Routes>
        {/* All root paths redirect into the tenant slug context */}
        <Route path="/" element={<Navigate to={`/${tenantSlug}`} replace />} />
        <Route path="/vehicles" element={<Navigate to={`/${tenantSlug}/vehicles`} replace />} />
        <Route path="/vehicles/:id" element={<NavigateWithParams to={`/${tenantSlug}/vehicles`} />} />
        <Route path="/checkout" element={<Navigate to={`/${tenantSlug}/checkout`} replace />} />
        <Route path="/confirmation/:id" element={<NavigateWithParams to={`/${tenantSlug}/confirmation`} />} />
        <Route path="/manage-reservation" element={<Navigate to={`/${tenantSlug}/manage-reservation`} replace />} />
        <Route path="/terms" element={<Navigate to={`/${tenantSlug}/terms`} replace />} />

        {/* Admin routes on custom domain */}
        <Route path="/admin/auth" element={<Auth />} />
        <Route path="/admin/reset-password" element={<ResetPassword />} />
        <Route path="/admin/set-password" element={<SetPassword />} />
        <Route path="/admin" element={<Navigate to={`/${tenantSlug}/admin`} replace />} />

        {/* Tenant-scoped routes (still needed for rendering) */}
        <Route path="/:slug" element={<TenantRouteWrapper />}>
          <Route index element={<Home />} />
          <Route path="vehicles" element={<Vehicles />} />
          <Route path="vehicles/:id" element={<VehicleDetails />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="confirmation/:id" element={<Confirmation />} />
          <Route path="manage-reservation" element={<ManageReservation />} />
          <Route path="terms" element={<Terms />} />

          <Route path="admin" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="admin/fleet" element={<ProtectedRoute><Fleet /></ProtectedRoute>} />
          <Route path="admin/reservations" element={<ProtectedRoute><Reservations /></ProtectedRoute>} />
          <Route path="admin/clients" element={<ProtectedRoute><Clients /></ProtectedRoute>} />
          <Route path="admin/contracts" element={<ProtectedRoute><Contracts /></ProtectedRoute>} />
          <Route path="admin/invoices" element={<ProtectedRoute><Invoices /></ProtectedRoute>} />
          <Route path="admin/damage-reports" element={<ProtectedRoute><DamageReports /></ProtectedRoute>} />
          <Route path="admin/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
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

      <Route path="/:slug" element={<TenantRouteWrapper />}>
        <Route index element={<Home />} />
        <Route path="vehicles" element={<Vehicles />} />
        <Route path="vehicles/:id" element={<VehicleDetails />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="confirmation/:id" element={<Confirmation />} />
        <Route path="manage-reservation" element={<ManageReservation />} />
        <Route path="terms" element={<Terms />} />

        <Route path="admin" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="admin/fleet" element={<ProtectedRoute><Fleet /></ProtectedRoute>} />
        <Route path="admin/reservations" element={<ProtectedRoute><Reservations /></ProtectedRoute>} />
        <Route path="admin/clients" element={<ProtectedRoute><Clients /></ProtectedRoute>} />
        <Route path="admin/contracts" element={<ProtectedRoute><Contracts /></ProtectedRoute>} />
        <Route path="admin/invoices" element={<ProtectedRoute><Invoices /></ProtectedRoute>} />
        <Route path="admin/damage-reports" element={<ProtectedRoute><DamageReports /></ProtectedRoute>} />
        <Route path="admin/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

/** Helper to navigate with path params preserved */
function NavigateWithParams({ to }: { to: string }) {
  const path = window.location.pathname;
  const lastSegment = path.split("/").pop();
  return <Navigate to={`${to}/${lastSegment}`} replace />;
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
