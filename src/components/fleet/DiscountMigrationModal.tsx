import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
import { useAdminBasePath } from "@/hooks/use-base-path";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

export function DiscountMigrationModal() {
  const { tenantId } = useTenant();
  const navigate = useNavigate();
  const adminBasePath = useAdminBasePath();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tenantId || dismissed) return;
    checkMigrationStatus();
  }, [tenantId, dismissed]);

  const checkMigrationStatus = async () => {
    try {
      const { data } = await supabase
        .from("tenants")
        .select("vehicle_discount_migration_acknowledged")
        .eq("id", tenantId!)
        .single();
      
      if (data && !data.vehicle_discount_migration_acknowledged) {
        setOpen(true);
      }
    } catch {
      // Ignore errors
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateNow = async () => {
    try {
      await supabase
        .from("tenants")
        .update({ vehicle_discount_migration_acknowledged: true } as any)
        .eq("id", tenantId!);
    } catch {
      // Continue anyway
    }
    setOpen(false);
    navigate(`${adminBasePath}/fleet`);
  };

  const handleRemindLater = () => {
    setOpen(false);
    setDismissed(true); // Won't show again this session
  };

  if (loading || !open) return null;

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-lg" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            Action Required: Update Your Vehicle Rates
          </DialogTitle>
          <DialogDescription className="space-y-3 pt-2">
            <p>We have updated how rental discounts work.</p>
            <p>
              Weekly and monthly fixed rates have been replaced with discount
              percentages that automatically apply based on rental duration.
            </p>
            <p>
              Please review your vehicles and add your weekly and monthly
              discount percentages where applicable. You can also leave them
              empty for no discount.
            </p>
            <p className="text-xs text-muted-foreground">
              You can update these anytime under Fleet → select a vehicle model → Edit.
            </p>
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-3 pt-4">
          <Button variant="outline" onClick={handleRemindLater}>
            Remind Me Later
          </Button>
          <Button onClick={handleUpdateNow}>
            Update My Vehicles Now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
