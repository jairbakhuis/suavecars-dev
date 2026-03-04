import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const today = new Date().toISOString().split("T")[0];

    // Get all tenants
    const { data: tenants, error: tenantsError } = await supabase
      .from("tenants")
      .select("id")
      .neq("subscription_status", "demo");

    if (tenantsError) throw tenantsError;

    let snapshotted = 0;
    for (const tenant of tenants || []) {
      // Count active vehicles (not in maintenance)
      const { count } = await supabase
        .from("vehicles")
        .select("*", { count: "exact", head: true })
        .eq("tenant_id", tenant.id)
        .neq("status", "maintenance");

      const vehicleCount = count || 0;

      // Upsert snapshot for today (insert or update if already exists)
      const { error: upsertError } = await supabase
        .from("tenant_vehicle_snapshots" as any)
        .upsert(
          {
            tenant_id: tenant.id,
            snapshot_date: today,
            vehicle_count: vehicleCount,
          },
          { onConflict: "tenant_id,snapshot_date" }
        );

      if (upsertError) {
        console.error(`Error snapshotting tenant ${tenant.id}:`, upsertError);
      } else {
        snapshotted++;
      }
    }

    console.log(`Snapshotted ${snapshotted} tenants for ${today}`);

    return new Response(
      JSON.stringify({ success: true, date: today, tenants_snapshotted: snapshotted }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Snapshot error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
