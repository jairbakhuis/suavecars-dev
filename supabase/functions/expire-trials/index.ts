import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  try {
    // Find all trial tenants whose trial has ended
    const { data: expiredTenants, error: fetchError } = await supabase
      .from("tenants")
      .select("id, name, slug, trial_ends_at")
      .eq("subscription_status", "trial")
      .lt("trial_ends_at", new Date().toISOString());

    if (fetchError) {
      console.error("Error fetching expired trials:", fetchError);
      return new Response(JSON.stringify({ error: fetchError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    if (!expiredTenants || expiredTenants.length === 0) {
      console.log("No expired trials found.");
      return new Response(JSON.stringify({ expired: 0 }), {
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Update all expired tenants
    const ids = expiredTenants.map((t: any) => t.id);
    const { error: updateError } = await supabase
      .from("tenants")
      .update({ subscription_status: "suspended" })
      .in("id", ids);

    if (updateError) {
      console.error("Error updating trial statuses:", updateError);
      return new Response(JSON.stringify({ error: updateError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Send notification email
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (resendApiKey) {
      const tenantList = expiredTenants
        .map((t: any) => `• ${t.name} (${t.slug}) — trial ended: ${t.trial_ends_at}`)
        .join("\n");

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "SuaveCars Platform <noreply@suavecars.com>",
          to: ["jair.bakhuis@gmail.com"],
          subject: `[SuaveCars] ${expiredTenants.length} trial(s) expired`,
          text: `The following tenant trial(s) have expired and been set to limited access:\n\n${tenantList}\n\nThey can still manage existing reservations but cannot create new ones until they activate their account.`,
        }),
      });
    }

    console.log(`Expired ${expiredTenants.length} trial(s):`, ids);
    return new Response(
      JSON.stringify({ expired: expiredTenants.length, tenants: expiredTenants.map((t: any) => t.name) }),
      { headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (err: any) {
    console.error("expire-trials error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
});
