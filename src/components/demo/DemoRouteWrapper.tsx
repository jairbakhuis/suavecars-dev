import { Outlet } from "react-router-dom";
import { TenantProvider } from "@/contexts/TenantContext";
import { DisplayCurrencyProvider } from "@/contexts/DisplayCurrencyContext";
import { DemoProvider } from "@/contexts/DemoContext";
import { Loader2 } from "lucide-react";
import { useTenant } from "@/contexts/TenantContext";

function DemoTenantGuard() {
  const { isLoading, error, tenantName } = useTenant();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !tenantName) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <p className="text-muted-foreground">Demo environment unavailable.</p>
      </div>
    );
  }

  return <Outlet />;
}

/**
 * Wraps all /demo routes with demo tenant context (slug="demo") and demo mode flag.
 */
export default function DemoRouteWrapper() {
  return (
    <TenantProvider slugOverride="demo">
      <DisplayCurrencyProvider>
        <DemoProvider>
          <DemoTenantGuard />
        </DemoProvider>
      </DisplayCurrencyProvider>
    </TenantProvider>
  );
}
