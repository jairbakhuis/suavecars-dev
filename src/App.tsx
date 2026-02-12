import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";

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

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          {/* Root: login page with post-login redirect */}
          <Route path="/" element={<LoginRedirect />} />

          {/* Auth routes */}
          <Route path="/admin/auth" element={<Auth />} />
          <Route path="/admin/reset-password" element={<ResetPassword />} />
          <Route path="/admin/set-password" element={<SetPassword />} />

          {/* Super Admin platform routes */}
          <Route path="/admin" element={<ProtectedRoute requireSuperAdmin><PlatformDashboard /></ProtectedRoute>} />
          <Route path="/admin/tenants" element={<ProtectedRoute requireSuperAdmin><TenantManagement /></ProtectedRoute>} />
          <Route path="/admin/platform-invoices" element={<ProtectedRoute requireSuperAdmin><PlatformInvoices /></ProtectedRoute>} />

          {/* Tenant-scoped routes */}
          <Route path="/t/:slug" element={<TenantRouteWrapper />}>
            {/* Tenant public routes */}
            <Route index element={<Home />} />
            <Route path="vehicles" element={<Vehicles />} />
            <Route path="vehicles/:id" element={<VehicleDetails />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="confirmation/:id" element={<Confirmation />} />
            <Route path="manage-reservation" element={<ManageReservation />} />
            <Route path="terms" element={<Terms />} />

            {/* Tenant admin routes */}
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
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
