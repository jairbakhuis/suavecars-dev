import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Coupon } from "./use-coupons";

export interface CouponPerformance {
  coupon_code: string;
  coupon_id: string | null;
  timesUsed: number;
  totalDiscount: number;
  avgDiscount: number;
  is_active: boolean;
}

export interface CouponStats {
  totalDiscountGiven: number;
  reservationsWithCoupons: number;
  performance: CouponPerformance[];
}

export function useCouponStats(coupons: Coupon[] | undefined) {
  const { tenantId } = useTenant();

  return useQuery({
    queryKey: ["coupon-stats", tenantId],
    queryFn: async (): Promise<CouponStats> => {
      // Query reservations that used a coupon and are not cancelled
      const { data: reservations, error } = await supabase
        .from("reservations")
        .select("coupon_id, coupon_code, coupon_discount_amount")
        .eq("tenant_id", tenantId!)
        .not("coupon_code", "is", null)
        .neq("status", "cancelled");

      if (error) throw error;

      const rows = (reservations || []) as Array<{
        coupon_id: string | null;
        coupon_code: string | null;
        coupon_discount_amount: number | null;
      }>;

      // Build a map of coupon_code => is_active from the coupons list
      const couponActiveMap = new Map<string, boolean>();
      const couponIdMap = new Map<string, string>();
      (coupons || []).forEach((c) => {
        couponActiveMap.set(c.code, c.is_active);
        couponIdMap.set(c.code, c.id);
      });

      // Aggregate by coupon_code
      const codeMap = new Map<string, { timesUsed: number; totalDiscount: number; coupon_id: string | null }>();
      let totalDiscountGiven = 0;

      rows.forEach((r) => {
        if (!r.coupon_code) return;
        const discount = r.coupon_discount_amount || 0;
        totalDiscountGiven += discount;

        const existing = codeMap.get(r.coupon_code);
        if (existing) {
          existing.timesUsed += 1;
          existing.totalDiscount += discount;
        } else {
          codeMap.set(r.coupon_code, {
            timesUsed: 1,
            totalDiscount: discount,
            coupon_id: r.coupon_id || couponIdMap.get(r.coupon_code) || null,
          });
        }
      });

      const performance: CouponPerformance[] = Array.from(codeMap.entries())
        .map(([code, data]) => ({
          coupon_code: code,
          coupon_id: data.coupon_id,
          timesUsed: data.timesUsed,
          totalDiscount: data.totalDiscount,
          avgDiscount: data.timesUsed > 0 ? data.totalDiscount / data.timesUsed : 0,
          is_active: couponActiveMap.get(code) ?? false,
        }))
        .sort((a, b) => b.totalDiscount - a.totalDiscount);

      return {
        totalDiscountGiven,
        reservationsWithCoupons: rows.length,
        performance,
      };
    },
    enabled: !!tenantId,
  });
}
