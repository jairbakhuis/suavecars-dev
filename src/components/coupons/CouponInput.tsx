import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { validateCoupon, CouponRecord, CouponValidationResult } from "@/lib/coupon-utils";
import { Loader2, Check, X, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAdminBasePath } from "@/hooks/use-base-path";

interface CouponInputProps {
  subtotal: number;
  rentalDays: number;
  dailyRate?: number;
  rentalStartDate?: string;
  rentalEndDate?: string;
  onApply: (result: CouponValidationResult) => void;
  onRemove: () => void;
  appliedCoupon: CouponValidationResult | null;
  /** If true, uses edge function for validation (public site) */
  useEdgeFunction?: boolean;
  /** Show "Browse active coupons" link (admin wizard) */
  showBrowseLink?: boolean;
  /** Compact collapsible style for public site */
  collapsible?: boolean;
}

export function CouponInput({
  subtotal,
  rentalDays,
  dailyRate = 0,
  rentalStartDate,
  rentalEndDate,
  onApply,
  onRemove,
  appliedCoupon,
  useEdgeFunction = false,
  showBrowseLink = false,
  collapsible = false,
}: CouponInputProps) {
  const { tenantId } = useTenant();
  const basePath = useAdminBasePath();
  const [code, setCode] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);

  const handleApply = async () => {
    if (!code.trim()) return;
    setIsValidating(true);
    setError("");

    try {
      if (useEdgeFunction) {
        // Public site: validate via edge function
        const { data, error: fnError } = await supabase.functions.invoke("validate-coupon", {
          body: {
            code: code.trim().toUpperCase(),
            tenant_id: tenantId,
            subtotal,
            rental_days: rentalDays,
            daily_rate: dailyRate,
            rental_start_date: rentalStartDate,
            rental_end_date: rentalEndDate,
          },
        });
        if (fnError) throw fnError;
        const result = data as CouponValidationResult;
        if (result.valid) {
          onApply(result);
          setCode("");
        } else {
          setError(result.message);
        }
      } else {
        // Admin: validate directly via DB query
        const { data: couponData, error: dbError } = await supabase
          .from("coupons" as any)
          .select("*")
          .eq("tenant_id", tenantId!)
          .eq("code", code.trim().toUpperCase())
          .maybeSingle();

        if (dbError) throw dbError;

        const result = validateCoupon(
          couponData as unknown as CouponRecord | null,
          { subtotal, rental_days: rentalDays, daily_rate: dailyRate, rental_start_date: rentalStartDate, rental_end_date: rentalEndDate }
        );

        if (result.valid) {
          onApply(result);
          setCode("");
        } else {
          setError(result.message);
        }
      }
    } catch (err: any) {
      setError(err.message || "Failed to validate coupon");
    } finally {
      setIsValidating(false);
    }
  };

  // If applied, show success state
  if (appliedCoupon?.valid) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20 p-3">
          <Check className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
          <span className="font-mono font-semibold text-sm text-green-700 dark:text-green-300">
            {appliedCoupon.coupon_code}
          </span>
          <span className="text-sm text-green-600 dark:text-green-400">
            {appliedCoupon.discount_label} applied
          </span>
          <button
            onClick={onRemove}
            className="ml-auto text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            {collapsible ? <X className="h-4 w-4" /> : "Remove"}
          </button>
        </div>
      </div>
    );
  }

  // Collapsible: show toggle link
  if (collapsible && !expanded) {
    return (
      <button
        onClick={() => setExpanded(true)}
        className="text-sm text-primary hover:underline"
      >
        Add a discount code ▾
      </button>
    );
  }

  return (
    <div className="space-y-2">
      {!collapsible && (
        <Label className="text-sm">
          {showBrowseLink ? "Apply Coupon Code (optional)" : "Discount Code"}
        </Label>
      )}
      <div className="flex gap-2">
        <Input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError("");
          }}
          placeholder="Enter coupon code"
          className="font-mono uppercase"
          disabled={isValidating}
          onKeyDown={(e) => e.key === "Enter" && handleApply()}
        />
        <Button
          onClick={handleApply}
          disabled={isValidating || !code.trim()}
          variant="outline"
          className="shrink-0"
        >
          {isValidating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {showBrowseLink && (
        <a
          href={`${basePath}/coupons`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Browse active coupons
          <ExternalLink className="h-3 w-3" />
        </a>
      )}
      {!showBrowseLink && !collapsible && (
        <p className="text-xs text-muted-foreground">Apply a discount code to this booking</p>
      )}
    </div>
  );
}
