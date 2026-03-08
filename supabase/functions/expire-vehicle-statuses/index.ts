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

    // Find all vehicles with expired maintenance/reserved statuses
    const { data: expiredVehicles, error: fetchError } = await supabase
      .from("vehicles")
      .select("id, license_plate, status, status_end_date, tenant_id")
      .in("status", ["maintenance", "reserved"])
      .not("status_end_date", "is", null)
      .lt("status_end_date", today);

    if (fetchError) throw fetchError;

    let updated = 0;
    for (const vehicle of expiredVehicles || []) {
      const { error: updateError } = await supabase
        .from("vehicles")
        .update({
          status: "available",
          status_start_date: null,
          status_end_date: null,
          status_notes: null,
        })
        .eq("id", vehicle.id);

      if (updateError) {
        console.error(`Failed to expire vehicle ${vehicle.id}:`, updateError);
      } else {
        updated++;
        console.log(`Expired vehicle ${vehicle.license_plate} (${vehicle.status}) for tenant ${vehicle.tenant_id}`);
      }
    }

    return new Response(
      JSON.stringify({ success: true, expired: updated, total_checked: expiredVehicles?.length || 0 }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error expiring vehicle statuses:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
