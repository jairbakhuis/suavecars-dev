import { Outlet } from "react-router-dom";
import { TenantProvider } from "@/contexts/TenantContext";
import { useTenant } from "@/contexts/TenantContext";
import { DisplayCurrencyProvider } from "@/contexts/DisplayCurrencyContext";
import { Loader2, AlertCircle } from "lucide-react";

function TenantGuard() {
  const { isLoading, error, tenantName } = useTenant();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (error || !tenantName) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full text-center space-y-4">
          <AlertCircle className="h-12 w-12 text-destructive mx-auto" />
          <h1 className="text-2xl font-bold">Tenant Not Found</h1>
          <p className="text-muted-foreground">
            The rental company you're looking for doesn't exist or has been deactivated.
          </p>
        </div>
      </div>
    );
  }

  return <Outlet />;
}

/**
 * Wraps tenant-scoped routes with TenantProvider + DisplayCurrencyProvider + guard.
 */
export default function TenantRouteWrapper() {
  return (
    <TenantProvider>
      <DisplayCurrencyProvider>
        <TenantGuard />
      </DisplayCurrencyProvider>
    </TenantProvider>
  );
}

/**
 * Wraps custom-domain tenant routes.
 */
export function CustomDomainTenantWrapper() {
  return (
    <TenantProvider>
      <DisplayCurrencyProvider>
        <TenantGuard />
      </DisplayCurrencyProvider>
    </TenantProvider>
  );
}
