import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * Zoho Test Connection Edge Function
 *
 * Makes a lightweight API call to verify the token is valid and org ID is correct.
 * POST body: { tenantId }
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { tenantId } = body;

    if (!tenantId) {
      return new Response(
        JSON.stringify({ error: "tenantId is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get valid token via token-refresh
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const tokenResp = await fetch(`${supabaseUrl}/functions/v1/zoho-token-refresh`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ tenantId }),
    });
    const tokenData = await tokenResp.json();

    if (!tokenResp.ok || tokenData.error) {
      return new Response(
        JSON.stringify({
          success: false,
          error: tokenData.error || "Failed to get valid token",
          expired: tokenData.expired || false,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { access_token, organization_id, books_base_url } = tokenData;

    // Lightweight call: fetch organization details
    const orgResp = await fetch(
      `${books_base_url}/api/v3/organizations?organization_id=${organization_id}`,
      {
        headers: { Authorization: `Zoho-oauthtoken ${access_token}` },
      }
    );
    const orgData = await orgResp.json();

    if (!orgResp.ok || orgData.code !== 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: orgData.message || `API returned status ${orgResp.status}`,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const org = orgData.organizations?.[0];

    return new Response(
      JSON.stringify({
        success: true,
        organization_name: org?.name || "Unknown",
        organization_id: org?.organization_id || organization_id,
        plan_type: org?.plan_type || "Unknown",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("zoho-test-connection error:", err);
    return new Response(
      JSON.stringify({ success: false, error: err.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
