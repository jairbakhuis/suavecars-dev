import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface Coupon {
  id: string;
  tenant_id: string;
  code: string;
  description: string | null;
  discount_type: "percentage" | "fixed" | "conditional" | "free_day";
  discount_value: number;
  max_discount_cap: number | null;
  condition_threshold: number | null;
  condition_discount_type: "percentage" | "fixed" | null;
  condition_discount_value: number | null;
  usage_limit_type: "single" | "limited" | "unlimited";
  usage_limit: number | null;
  usage_count: number;
  valid_from: string | null;
  valid_until: string | null;
  min_rental_days: number | null;
  min_order_value: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  free_day_mode: "one_time" | "recurring" | null;
  free_day_minimum_days: number | null;
  rental_period_start: string | null;
  rental_period_end: string | null;
}

export type CouponInsert = Omit<Coupon, "id" | "created_at" | "updated_at" | "usage_count" | "tenant_id"> & { rental_period_start?: string | null; rental_period_end?: string | null };

export function useCoupons() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["coupons", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("coupons")
        .select("*")
        .eq("tenant_id", tenantId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as Coupon[];
    },
    enabled: !!tenantId,
  });
}

export function useCreateCoupon() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async (coupon: CouponInsert) => {
      const { data, error } = await supabase
        .from("coupons")
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .insert({ ...coupon, tenant_id: tenantId, usage_count: 0 } as any)
        .select()
        .single();
      if (error) throw error;
      return data as unknown as Coupon;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
  });
}

export function useUpdateCoupon() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Coupon> & { id: string }) => {
      const { data, error } = await supabase
        .from("coupons")
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .update(updates as any)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data as unknown as Coupon;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
  });
}

export function useDeleteCoupon() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("coupons")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
  });
}
