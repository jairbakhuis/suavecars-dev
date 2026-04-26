// One-off backfill: rebuild invoice_items for every rental invoice across all tenants
// so PDFs and detail screens reflect the latest reservation state.
//
// Mirrors the logic in src/components/reservations/details/ReservationDetailsTab.tsx
// `rebuildRentalInvoiceLineItems`.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function calculateRentalDays(startDate: Date, endDate: Date, gracePeriodHours = 0): number {
  const diffMs = endDate.getTime() - startDate.getTime();
  if (diffMs <= 0) return 1;
  const totalHours = diffMs / (1000 * 60 * 60);
  const fullDays = Math.floor(totalHours / 24);
  const remainingHours = totalHours - fullDays * 24;
  if (remainingHours > gracePeriodHours) return Math.max(1, fullDays + 1);
  return Math.max(1, fullDays);
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const url = new URL(req.url);
    const dryRun = url.searchParams.get("dry_run") === "true";
    const tenantFilter = url.searchParams.get("tenant_id");

    // Load all rental invoices (with reservation reference)
    let q = supabase
      .from("invoices")
      .select("id, tenant_id, reservation_id, invoice_number")
      .eq("invoice_type", "rental")
      .not("reservation_id", "is", null);
    if (tenantFilter) q = q.eq("tenant_id", tenantFilter);

    const { data: invoices, error: invErr } = await q;
    if (invErr) throw invErr;

    // Cache grace period per tenant
    const graceCache = new Map<string, number>();
    async function getGrace(tenantId: string): Promise<number> {
      if (graceCache.has(tenantId)) return graceCache.get(tenantId)!;
      const { data } = await supabase
        .from("business_settings")
        .select("value")
        .eq("tenant_id", tenantId)
        .eq("key", "grace_period_hours")
        .maybeSingle();
      const v = data?.value ? parseInt(data.value, 10) : 0;
      const grace = isNaN(v) ? 0 : v;
      graceCache.set(tenantId, grace);
      return grace;
    }

    let processed = 0;
    let rebuilt = 0;
    let skipped = 0;
    const errors: { invoice_id: string; error: string }[] = [];

    for (const inv of invoices || []) {
      processed++;
      try {
        // Load reservation with locations
        const { data: res, error: resErr } = await supabase
          .from("reservations")
          .select(
            "id, tenant_id, start_date, end_date, daily_rate, pickup_location_id, return_location_id"
          )
          .eq("id", inv.reservation_id!)
          .maybeSingle();
        if (resErr) throw resErr;
        if (!res) {
          skipped++;
          continue;
        }

        // Locations (separate queries — no FK relationship configured)
        let pickupFee = 0;
        let pickupName: string | null = null;
        let dropoffFee = 0;
        let dropoffName: string | null = null;
        if (res.pickup_location_id) {
          const { data: loc } = await supabase
            .from("pickup_locations")
            .select("name, pickup_fee")
            .eq("id", res.pickup_location_id)
            .maybeSingle();
          if (loc) {
            pickupFee = Number(loc.pickup_fee) || 0;
            pickupName = loc.name;
          }
        }
        if (res.return_location_id) {
          const { data: loc } = await supabase
            .from("pickup_locations")
            .select("name, dropoff_fee")
            .eq("id", res.return_location_id)
            .maybeSingle();
          if (loc) {
            dropoffFee = Number(loc.dropoff_fee) || 0;
            dropoffName = loc.name;
          }
        }

        // Reservation extras
        const { data: extras } = await supabase
          .from("reservation_extras")
          .select("quantity, unit_price, total_price, rental_extras(name)")
          .eq("reservation_id", res.id);

        const grace = await getGrace(res.tenant_id!);
        const days = calculateRentalDays(
          new Date(res.start_date),
          new Date(res.end_date),
          grace
        );
        const rate = Number(res.daily_rate) || 0;
        const rentalAmt = days * rate;

        const items: any[] = [];
        items.push({
          invoice_id: inv.id,
          tenant_id: inv.tenant_id,
          description: `Vehicle Rental (${days} day${days !== 1 ? "s" : ""})`,
          quantity: days,
          unit_amount: rate,
          total_amount: round2(rentalAmt),
          line_type: "rental",
          is_taxable: true,
        });

        for (const ex of (extras || []) as any[]) {
          items.push({
            invoice_id: inv.id,
            tenant_id: inv.tenant_id,
            description: ex.rental_extras?.name || "Extra",
            quantity: ex.quantity,
            unit_amount: Number(ex.unit_price) || 0,
            total_amount: round2(Number(ex.total_price) || 0),
            line_type: "extra",
            is_taxable: true,
          });
        }
        if (pickupFee > 0) {
          items.push({
            invoice_id: inv.id,
            tenant_id: inv.tenant_id,
            description: `Pickup Fee${pickupName ? ` (${pickupName})` : ""}`,
            quantity: 1,
            unit_amount: pickupFee,
            total_amount: pickupFee,
            line_type: "fee",
            is_taxable: false,
          });
        }
        if (dropoffFee > 0) {
          items.push({
            invoice_id: inv.id,
            tenant_id: inv.tenant_id,
            description: `Drop-off Fee${dropoffName ? ` (${dropoffName})` : ""}`,
            quantity: 1,
            unit_amount: dropoffFee,
            total_amount: dropoffFee,
            line_type: "fee",
            is_taxable: false,
          });
        }

        if (dryRun) {
          rebuilt++;
          continue;
        }

        const { error: delErr } = await supabase
          .from("invoice_items")
          .delete()
          .eq("invoice_id", inv.id);
        if (delErr) throw delErr;

        const { error: insErr } = await supabase.from("invoice_items").insert(items);
        if (insErr) throw insErr;

        rebuilt++;
      } catch (e) {
        errors.push({
          invoice_id: inv.id,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        dry_run: dryRun,
        processed,
        rebuilt,
        skipped,
        errors_count: errors.length,
        errors: errors.slice(0, 25),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("backfill-rental-invoice-items error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
