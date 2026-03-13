import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * Zoho Token Refresh Edge Function
 *
 * Called internally by other edge functions to ensure a valid access token.
 * POST body: { tenantId: string }
 * Returns: { access_token, organization_id, region, books_base_url }
 *
 * Also supports: POST { tenantId, action: "disconnect" } to disconnect Zoho
 * And: POST { tenantId, action: "status" } to check connection status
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

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: claimsErr } =
      await supabase.auth.getClaims(token);
    if (claimsErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { tenantId, action } = body;

    if (!tenantId) {
      return new Response(
        JSON.stringify({ error: "tenantId is required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch tenant Zoho data
    const { data: tenant, error: tenantErr } = await adminClient
      .from("tenants")
      .select(
        "zoho_access_token, zoho_refresh_token, zoho_token_expires_at, zoho_organization_id, zoho_connected, zoho_connected_at, zoho_region, zoho_last_sync_at"
      )
      .eq("id", tenantId)
      .single();

    if (tenantErr) {
      return new Response(
        JSON.stringify({ error: "Tenant not found" }),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Handle status check
    if (action === "status") {
      return new Response(
        JSON.stringify({
          connected: tenant.zoho_connected || false,
          organization_id: tenant.zoho_organization_id || null,
          connected_at: tenant.zoho_connected_at || null,
          last_sync_at: tenant.zoho_last_sync_at || null,
          region: tenant.zoho_region || "com",
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Handle disconnect
    if (action === "disconnect") {
      const { error: disconnectErr } = await adminClient
        .from("tenants")
        .update({
          zoho_access_token: null,
          zoho_refresh_token: null,
          zoho_token_expires_at: null,
          zoho_organization_id: null,
          zoho_connected: false,
          zoho_connected_at: null,
          zoho_last_sync_at: null,
          zoho_region: "com",
        })
        .eq("id", tenantId);

      if (disconnectErr) {
        return new Response(
          JSON.stringify({ error: disconnectErr.message }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      return new Response(
        JSON.stringify({ success: true, disconnected: true }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Default action: get valid access token (refresh if needed)
    if (!tenant.zoho_connected || !tenant.zoho_refresh_token) {
      return new Response(
        JSON.stringify({
          error: "Zoho Books is not connected",
          not_connected: true,
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const region = tenant.zoho_region || "com";
    const booksBase =
      region === "eu"
        ? "https://www.zohoapis.eu/books"
        : region === "in"
          ? "https://www.zohoapis.in/books"
          : "https://www.zohoapis.com/books";

    let accessToken = tenant.zoho_access_token;

    // Check if token expires within 5 minutes
    const expiresAt = tenant.zoho_token_expires_at
      ? new Date(tenant.zoho_token_expires_at).getTime()
      : 0;
    const fiveMinutesFromNow = Date.now() + 5 * 60 * 1000;

    if (expiresAt < fiveMinutesFromNow) {
      console.log("Zoho token expired or expiring soon, refreshing...");

      const zohoAccountsDomain =
        region === "eu"
          ? "accounts.zoho.eu"
          : region === "in"
            ? "accounts.zoho.in"
            : "accounts.zoho.com";

      const clientId = Deno.env.get("ZOHO_CLIENT_ID")!;
      const clientSecret = Deno.env.get("ZOHO_CLIENT_SECRET")!;

      const refreshBody = new URLSearchParams({
        refresh_token: tenant.zoho_refresh_token,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
      });

      const refreshResp = await fetch(
        `https://${zohoAccountsDomain}/oauth/v2/token`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: refreshBody.toString(),
        }
      );

      const refreshData = await refreshResp.json();

      if (!refreshResp.ok || refreshData.error) {
        console.error("Zoho token refresh failed:", refreshData);

        // Mark as disconnected
        await adminClient
          .from("tenants")
          .update({
            zoho_connected: false,
          })
          .eq("id", tenantId);

        return new Response(
          JSON.stringify({
            error:
              "Zoho connection expired. Please reconnect in Settings.",
            expired: true,
          }),
          {
            status: 401,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
            },
          }
        );
      }

      accessToken = refreshData.access_token;
      const newExpiresAt = new Date(
        Date.now() + (refreshData.expires_in || 3600) * 1000
      ).toISOString();

      await adminClient
        .from("tenants")
        .update({
          zoho_access_token: accessToken,
          zoho_token_expires_at: newExpiresAt,
        })
        .eq("id", tenantId);
    }

    return new Response(
      JSON.stringify({
        access_token: accessToken,
        organization_id: tenant.zoho_organization_id,
        region,
        books_base_url: booksBase,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("zoho-token-refresh error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
