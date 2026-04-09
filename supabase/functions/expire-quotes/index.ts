import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Find all sent quotes that have expired
    const today = new Date().toISOString().split("T")[0];
    const { data: expiredQuotes, error } = await supabase
      .from("quotes")
      .select("id")
      .in("status", ["sent", "draft"])
      .lt("valid_until", today);

    if (error) throw error;

    if (expiredQuotes && expiredQuotes.length > 0) {
      const ids = expiredQuotes.map((q: any) => q.id);
      const { error: updateError } = await supabase
        .from("quotes")
        .update({ status: "expired" })
        .in("id", ids);

      if (updateError) throw updateError;
      console.log(`Expired ${ids.length} quotes`);
    } else {
      console.log("No quotes to expire");
    }

    return new Response(
      JSON.stringify({ success: true, expired: expiredQuotes?.length || 0 }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("Error in expire-quotes:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
