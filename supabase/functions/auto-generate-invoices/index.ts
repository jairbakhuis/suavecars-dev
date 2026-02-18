import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function getUnitPrice(currency: string): number {
  return currency === "XCG" ? 10 : 5.60;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Calculate previous month's billing period
    const now = new Date();
    const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const periodStart = prevMonth.toISOString().split("T")[0];
    const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);
    const periodEnd = lastDay.toISOString().split("T")[0];

    // Get all active/trial tenants
    const { data: tenants, error: tenantsError } = await supabase
      .from("tenants")
      .select("id, name, billing_currency, subscription_status")
      .in("subscription_status", ["active", "trial"]);

    if (tenantsError) throw tenantsError;

    let generated = 0;
    let skipped = 0;

    for (const tenant of tenants || []) {
      // Check if invoice already exists for this period
      const { data: existing } = await supabase
        .from("platform_invoices")
        .select("id")
        .eq("tenant_id", tenant.id)
        .eq("billing_period_start", periodStart)
        .eq("billing_period_end", periodEnd)
        .maybeSingle();

      if (existing) {
        skipped++;
        continue;
      }

      const currency = (tenant as any).billing_currency || "USD";

      // Get peak vehicle count from snapshots for the period
      const { data: snapshots } = await supabase
        .from("tenant_vehicle_snapshots" as any)
        .select("vehicle_count")
        .eq("tenant_id", tenant.id)
        .gte("snapshot_date", periodStart)
        .lte("snapshot_date", periodEnd);

      let vehicleCount = 0;
      if (snapshots && snapshots.length > 0) {
        vehicleCount = Math.max(...(snapshots as any[]).map((s: any) => s.vehicle_count));
      } else {
        // Fallback to live count
        const { count } = await supabase
          .from("vehicles")
          .select("*", { count: "exact", head: true })
          .eq("tenant_id", tenant.id);
        vehicleCount = count || 0;
      }

      const unitPrice = getUnitPrice(currency);
      const subtotal = vehicleCount * unitPrice;
      const invoiceNumber = `PLT-${Date.now().toString(36).toUpperCase()}-${generated}`;

      const { error: insertError } = await supabase
        .from("platform_invoices")
        .insert({
          tenant_id: tenant.id,
          invoice_number: invoiceNumber,
          vehicle_count: vehicleCount,
          unit_price: unitPrice,
          subtotal,
          tax_amount: 0,
          total_amount: subtotal,
          billing_period_start: periodStart,
          billing_period_end: periodEnd,
          currency,
        } as any);

      if (insertError) {
        console.error(`Error generating invoice for tenant ${tenant.id}:`, insertError);
      } else {
        generated++;
      }
    }

    console.log(`Auto-generated ${generated} invoices for ${periodStart} – ${periodEnd}, skipped ${skipped}`);

    return new Response(
      JSON.stringify({ success: true, period: { start: periodStart, end: periodEnd }, generated, skipped }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Auto-invoice error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
