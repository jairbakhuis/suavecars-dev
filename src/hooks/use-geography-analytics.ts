import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { DateRange } from "@/contexts/AnalyticsContext";

const STALE_TIME = 5 * 60 * 1000;

export interface CountryRow {
  country: string;
  customers: number;
  reservations: number;
  revenue: number;
  avgBookingValue: number;
}

export interface GeographyAnalyticsData {
  totalCountries: number;
  totalCustomersWithCountry: number;
  totalCustomersUnknown: number;
  topCountry: string | null;
  topCountryShare: number;
  rows: CountryRow[];
}

interface ReservationGeoRow {
  id: string;
  total_amount: number | null;
  status: string;
  start_date: string;
  client_id: string;
  clients: { country: string | null } | null;
}

/**
 * Normalize country names so common variants merge:
 * - trim, collapse spaces
 * - title-case
 * - strip diacritics (Curaçao == Curacao)
 */
function normalizeCountry(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  const folded = trimmed.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const lower = folded.toLowerCase();
  // Title-case each word
  return lower.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function useGeographyAnalytics(dateRange: DateRange) {
  const { tenantId } = useTenant();

  return useQuery<GeographyAnalyticsData | null>({
    queryKey: ["geography-analytics", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString()],
    enabled: !!tenantId,
    staleTime: STALE_TIME,
    queryFn: async () => {
      if (!tenantId) return null;

      // Reservations in range, with client country
      const { data: reservations, error: resErr } = await supabase
        .from("reservations")
        .select(`
          id, total_amount, status, start_date, client_id,
          clients ( country )
        `)
        .eq("tenant_id", tenantId)
        .neq("status", "cancelled")
        .gte("start_date", dateRange.from.toISOString())
        .lte("start_date", dateRange.to.toISOString());

      if (resErr) throw resErr;

      // All clients (for total customer counts per country)
      const { data: clients, error: cliErr } = await supabase
        .from("clients")
        .select("id, country")
        .eq("tenant_id", tenantId);

      if (cliErr) throw cliErr;

      const resRows = (reservations ?? []) as unknown as ReservationGeoRow[];

      type Bucket = {
        country: string;
        customerIds: Set<string>;
        reservations: number;
        revenue: number;
      };
      const map = new Map<string, Bucket>();
      let unknown = 0;

      // Customers per country (from clients table — gives total tenant base)
      for (const c of clients ?? []) {
        const norm = normalizeCountry(c.country);
        if (!norm) { unknown += 1; continue; }
        const b = map.get(norm) ?? { country: norm, customerIds: new Set(), reservations: 0, revenue: 0 };
        b.customerIds.add(c.id);
        map.set(norm, b);
      }

      // Reservation activity per country
      for (const r of resRows) {
        const norm = normalizeCountry(r.clients?.country);
        if (!norm) continue;
        const b = map.get(norm) ?? { country: norm, customerIds: new Set(), reservations: 0, revenue: 0 };
        b.reservations += 1;
        b.revenue += Number(r.total_amount ?? 0);
        map.set(norm, b);
      }

      const rows: CountryRow[] = Array.from(map.values())
        .map((b) => ({
          country: b.country,
          customers: b.customerIds.size,
          reservations: b.reservations,
          revenue: b.revenue,
          avgBookingValue: b.reservations ? b.revenue / b.reservations : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue || b.reservations - a.reservations);

      const totalCustomersWithCountry = rows.reduce((s, r) => s + r.customers, 0);
      const topCountry = rows[0] ?? null;
      const topCountryShare = topCountry && totalCustomersWithCountry
        ? (topCountry.customers / totalCustomersWithCountry) * 100
        : 0;

      return {
        totalCountries: rows.length,
        totalCustomersWithCountry,
        totalCustomersUnknown: unknown,
        topCountry: topCountry?.country ?? null,
        topCountryShare,
        rows,
      };
    },
  });
}
