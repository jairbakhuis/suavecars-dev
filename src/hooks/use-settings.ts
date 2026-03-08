import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

// Business Settings
export interface BusinessSetting {
  id: string;
  key: string;
  value: string;
  label: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export function useBusinessSettings() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["business-settings", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("business_settings")
        .select("*")
        .eq("tenant_id", tenantId!)
        .order("key");
      if (error) throw error;
      return data as BusinessSetting[];
    },
    enabled: !!tenantId,
  });
}

export function useBusinessSetting(key: string) {
  const { data: settings } = useBusinessSettings();
  return settings?.find((s) => s.key === key);
}

export function useUpdateBusinessSetting() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async ({ key, value, is_public }: { key: string; value: string; is_public?: boolean }) => {
      // Build query to find existing setting, scoped to tenant
      let selectQuery = supabase
        .from("business_settings")
        .select("id")
        .eq("key", key);
      if (tenantId) {
        selectQuery = selectQuery.eq("tenant_id", tenantId);
      }
      const { data: existing, error: selectError } = await selectQuery.maybeSingle();

      if (selectError) throw selectError;

      if (existing) {
        const updatePayload: Record<string, string | boolean> = { value, updated_at: new Date().toISOString() };
        if (is_public !== undefined) updatePayload.is_public = is_public;
        const { data, error } = await supabase
          .from("business_settings")
          .update(updatePayload)
          .eq("id", existing.id)
          .select()
          .single();
        if (error) throw error;
        return data;
      } else {
        const insertPayload: Record<string, string | boolean> = { key, value, is_public: is_public ?? false, updated_at: new Date().toISOString() };
        if (tenantId) insertPayload.tenant_id = tenantId;
        const { data, error } = await supabase
          .from("business_settings")
          .insert(insertPayload as Parameters<typeof supabase.from<"business_settings">>[0])
          .select()
          .single();
        if (error) throw error;
        return data;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["business-settings"] });
    },
  });
}

// Car Categories
export interface CarCategory {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function useCarCategories() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["car-categories", tenantId],
    queryFn: async () => {
      let query = supabase.from("car_categories").select("*").order("sort_order");
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as CarCategory[];
    },
  });
}

export function useActiveCarCategories() {
  return useQuery({
    queryKey: ["car-categories", "active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("car_categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order");
      
      if (error) throw error;
      return data as CarCategory[];
    },
  });
}

export function useCreateCarCategory() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (category: { name: string; description?: string | null; icon?: string | null; sort_order?: number }) => {
      const { data, error } = await supabase
        .from("car_categories")
        .insert({ ...category, ...(tenantId ? { tenant_id: tenantId } : {}) })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["car-categories"] });
    },
  });
}

export function useUpdateCarCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<CarCategory> & { id: string }) => {
      const { data: result, error } = await supabase
        .from("car_categories")
        .update(data)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["car-categories"] });
    },
  });
}

export function useDeleteCarCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("car_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["car-categories"] });
    },
  });
}

// Extra Categories
export interface ExtraCategory {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function useExtraCategories() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["extra-categories", tenantId],
    queryFn: async () => {
      let query = supabase.from("extra_categories").select("*").order("sort_order");
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as ExtraCategory[];
    },
  });
}

export function useActiveExtraCategories() {
  return useQuery({
    queryKey: ["extra-categories", "active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("extra_categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order");
      
      if (error) throw error;
      return data as ExtraCategory[];
    },
  });
}

export function useCreateExtraCategory() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (category: { name: string; description?: string | null; icon?: string | null; sort_order?: number }) => {
      const { data, error } = await supabase
        .from("extra_categories")
        .insert({ ...category, ...(tenantId ? { tenant_id: tenantId } : {}) })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["extra-categories"] });
    },
  });
}

export function useUpdateExtraCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<ExtraCategory> & { id: string }) => {
      const { data: result, error } = await supabase
        .from("extra_categories")
        .update(data)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["extra-categories"] });
    },
  });
}

export function useDeleteExtraCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("extra_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["extra-categories"] });
    },
  });
}

// Config Options
export interface ConfigOption {
  id: string;
  category: string;
  value: string;
  label: string;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function useConfigOptions(category?: string) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["config-options", category, tenantId],
    queryFn: async () => {
      let query = supabase.from("config_options").select("*").order("sort_order");
      if (category) {
        query = query.eq("category", category);
      }
      if (tenantId) {
        query = query.eq("tenant_id", tenantId);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data as ConfigOption[];
    },
  });
}

export function useActiveConfigOptions(category: string) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["config-options", category, "active", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("config_options")
        .select("*")
        .eq("category", category)
        .eq("is_active", true)
        .order("sort_order");
      if (tenantId) {
        query = query.eq("tenant_id", tenantId);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data as ConfigOption[];
    },
  });
}

export function useCreateConfigOption() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (option: { category: string; value: string; label: string; icon?: string | null; sort_order?: number }) => {
      const { data, error } = await supabase
        .from("config_options")
        .insert({ ...option, ...(tenantId ? { tenant_id: tenantId } : {}) })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["config-options"] });
    },
  });
}

export function useUpdateConfigOption() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<ConfigOption> & { id: string }) => {
      const { data: result, error } = await supabase
        .from("config_options")
        .update(data)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["config-options"] });
    },
  });
}

export function useDeleteConfigOption() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("config_options").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["config-options"] });
    },
  });
}

// Seasons
export interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  rate_multiplier: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function useSeasons() {
  return useQuery({
    queryKey: ["seasons"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("seasons")
        .select("*")
        .order("start_date");
      
      if (error) throw error;
      return data as Season[];
    },
  });
}

export function useActiveSeasons() {
  return useQuery({
    queryKey: ["seasons", "active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("seasons")
        .select("*")
        .eq("is_active", true)
        .order("start_date");
      
      if (error) throw error;
      return data as Season[];
    },
  });
}

export function useCreateSeason() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (season: { name: string; start_date: string; end_date: string; rate_multiplier?: number }) => {
      const { data, error } = await supabase
        .from("seasons")
        .insert({ ...season, ...(tenantId ? { tenant_id: tenantId } : {}) })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seasons"] });
    },
  });
}

export function useUpdateSeason() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<Season> & { id: string }) => {
      const { data: result, error } = await supabase
        .from("seasons")
        .update(data)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seasons"] });
    },
  });
}

export function useDeleteSeason() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("seasons").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seasons"] });
    },
  });
}

// Helper to get season multiplier for a date
export function getSeasonMultiplier(seasons: Season[], date: Date): number {
  const dateStr = date.toISOString().split("T")[0];
  const activeSeason = seasons.find(
    (s) => s.is_active && dateStr >= s.start_date && dateStr <= s.end_date
  );
  return activeSeason?.rate_multiplier ?? 1.0;
}

// Helper hook to get settings easily
export function useSettings() {
  const { data: settings = [] } = useBusinessSettings();
  
  const getSetting = (key: string, defaultValue: string = ""): string => {
    return settings.find((s) => s.key === key)?.value || defaultValue;
  };
  
  return { settings, getSetting };
}
