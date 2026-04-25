import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface VehicleRow {
  id: string;
  tenant_id: string | null;
  license_plate: string;
  mileage: number | null;
  purchase_price: number | null;
  purchase_date: string | null;
  sell_threshold_mileage: number | null;
  sell_threshold_maintenance_pct: number | null;
  planned_sell_date: string | null;
  sell_recommended: boolean;
  sell_recommended_reasons: any;
  status: string;
  car_models?: { brand: string; model: string } | null;
}

type ReasonType = "mileage" | "maintenance" | "sell_date";

interface Reason {
  type: ReasonType;
  message: string;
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

    const today = new Date();
    const todayISO = today.toISOString().split("T")[0];

    // Pull all non-sold vehicles that have at least one threshold configured
    const { data: vehicles, error: fetchErr } = await supabase
      .from("vehicles")
      .select(
        "id, tenant_id, license_plate, mileage, purchase_price, purchase_date, sell_threshold_mileage, sell_threshold_maintenance_pct, planned_sell_date, sell_recommended, sell_recommended_reasons, status, car_models(brand, model)"
      )
      .neq("status", "sold");

    if (fetchErr) throw fetchErr;

    let evaluated = 0;
    let triggered = 0;
    let cleared = 0;

    for (const v of (vehicles || []) as VehicleRow[]) {
      if (!v.tenant_id) continue;

      const reasons: Reason[] = [];
      const vehicleLabel = `${v.car_models?.brand ?? ""} ${v.car_models?.model ?? ""}`.trim() || "Vehicle";

      // 1. Mileage threshold
      if (v.sell_threshold_mileage && v.mileage && v.mileage >= v.sell_threshold_mileage) {
        reasons.push({
          type: "mileage",
          message: `${vehicleLabel} (${v.license_plate}) has reached its target mileage of ${v.sell_threshold_mileage.toLocaleString()} km. Consider listing it for sale.`,
        });
      }

      // 2. Maintenance threshold (cost as % of purchase price)
      if (v.sell_threshold_maintenance_pct && v.purchase_price && v.purchase_price > 0) {
        const { data: maint } = await supabase
          .from("vehicle_maintenance")
          .select("cost")
          .eq("vehicle_id", v.id);

        const totalCost = (maint || []).reduce((sum: number, m: any) => sum + Number(m.cost || 0), 0);
        const pct = (totalCost / Number(v.purchase_price)) * 100;
        if (pct >= Number(v.sell_threshold_maintenance_pct)) {
          reasons.push({
            type: "maintenance",
            message: `${vehicleLabel} (${v.license_plate}) maintenance costs have reached ${pct.toFixed(0)}% of its purchase price (${totalCost.toFixed(2)} of ${Number(v.purchase_price).toFixed(2)}). Consider listing it for sale.`,
          });
        }
      }

      // 3. Planned sell date (within 30 days)
      if (v.planned_sell_date) {
        const sellDate = new Date(v.planned_sell_date);
        const diffDays = Math.ceil((sellDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 30) {
          reasons.push({
            type: "sell_date",
            message: `${vehicleLabel} (${v.license_plate}) is approaching its planned sell date of ${v.planned_sell_date} (in ${diffDays} day${diffDays === 1 ? "" : "s"}). Consider listing it for sale.`,
          });
        }
      }

      const shouldRecommend = reasons.length > 0;
      const previousReasons: Reason[] = Array.isArray(v.sell_recommended_reasons) ? v.sell_recommended_reasons : [];
      const previousReasonTypes = new Set(previousReasons.map((r) => r.type));
      const newReasons = reasons.filter((r) => !previousReasonTypes.has(r.type));

      // Update vehicle if state changed
      if (shouldRecommend !== v.sell_recommended || JSON.stringify(reasons) !== JSON.stringify(previousReasons)) {
        const { error: updateErr } = await supabase
          .from("vehicles")
          .update({
            sell_recommended: shouldRecommend,
            sell_recommended_at: shouldRecommend ? new Date().toISOString() : null,
            sell_recommended_reasons: reasons,
          })
          .eq("id", v.id);

        if (updateErr) {
          console.error(`Failed to update vehicle ${v.id}:`, updateErr);
          continue;
        }

        if (shouldRecommend) triggered++;
        else cleared++;
      }

      // Emit a notification only for newly-triggered reasons
      for (const r of newReasons) {
        const { error: notifErr } = await supabase.from("notifications").insert({
          tenant_id: v.tenant_id,
          type: "vehicle_sell_recommended",
          title: "Vehicle Sell Recommended",
          message: r.message,
          entity_id: v.id,
          entity_type: "vehicle",
        });
        if (notifErr) console.error(`Failed to insert notification for vehicle ${v.id}:`, notifErr);
      }

      evaluated++;
    }

    return new Response(
      JSON.stringify({ success: true, evaluated, triggered, cleared }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error evaluating sell signals:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
