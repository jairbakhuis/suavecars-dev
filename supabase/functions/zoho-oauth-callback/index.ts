import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);

    // Support both GET (redirect callback) and POST (initiate flow)
    if (req.method === "POST") {
      // Initiate OAuth flow — returns the authorization URL
      const body = await req.json();
      const { tenantId, region = "com", redirectUri } = body;

      if (!tenantId) {
        return new Response(JSON.stringify({ error: "tenantId is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify the user is a tenant staff member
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

      const clientId = Deno.env.get("ZOHO_CLIENT_ID");
      if (!clientId) {
        return new Response(
          JSON.stringify({ error: "ZOHO_CLIENT_ID not configured" }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      const scopes = [
        "ZohoBooks.invoices.CREATE",
        "ZohoBooks.invoices.UPDATE",
        "ZohoBooks.invoices.READ",
        "ZohoBooks.contacts.CREATE",
        "ZohoBooks.contacts.UPDATE",
        "ZohoBooks.contacts.READ",
        "ZohoBooks.customerpayments.CREATE",
        "ZohoBooks.settings.READ",
      ].join(",");

      // The callback URL is this same edge function but via GET
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const callbackUrl = `${supabaseUrl}/functions/v1/zoho-oauth-callback`;

      // State encodes tenantId and region for the callback
      const state = btoa(
        JSON.stringify({ tenantId, region, redirectUri: redirectUri || "" })
      );

      const zohoAccountsDomain =
        region === "eu"
          ? "accounts.zoho.eu"
          : region === "in"
            ? "accounts.zoho.in"
            : "accounts.zoho.com";

      const authUrl =
        `https://${zohoAccountsDomain}/oauth/v2/auth?` +
        `scope=${encodeURIComponent(scopes)}` +
        `&client_id=${encodeURIComponent(clientId)}` +
        `&response_type=code` +
        `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
        `&access_type=offline` +
        `&prompt=consent` +
        `&state=${encodeURIComponent(state)}`;

      return new Response(JSON.stringify({ url: authUrl }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET — Zoho redirects here after authorization
    if (req.method === "GET") {
      const code = url.searchParams.get("code");
      const stateParam = url.searchParams.get("state");
      const error = url.searchParams.get("error");

      if (error) {
        console.error("Zoho OAuth error:", error);
        return new Response(
          `<html><body><h2>Authorization Failed</h2><p>${error}</p><script>window.close();</script></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      if (!code || !stateParam) {
        return new Response(
          `<html><body><h2>Invalid callback</h2><p>Missing code or state</p></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      let tenantId: string;
      let region: string;
      let redirectUri: string;
      try {
        const parsed = JSON.parse(atob(stateParam));
        tenantId = parsed.tenantId;
        region = parsed.region || "com";
        redirectUri = parsed.redirectUri || "";
      } catch {
        return new Response(
          `<html><body><h2>Invalid state</h2></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      const clientId = Deno.env.get("ZOHO_CLIENT_ID")!;
      const clientSecret = Deno.env.get("ZOHO_CLIENT_SECRET")!;
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const callbackUrl = `${supabaseUrl}/functions/v1/zoho-oauth-callback`;

      const zohoAccountsDomain =
        region === "eu"
          ? "accounts.zoho.eu"
          : region === "in"
            ? "accounts.zoho.in"
            : "accounts.zoho.com";

      // Exchange code for tokens
      const tokenUrl = `https://${zohoAccountsDomain}/oauth/v2/token`;
      const tokenBody = new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl,
        grant_type: "authorization_code",
      });

      const tokenResp = await fetch(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenBody.toString(),
      });

      const tokenData = await tokenResp.json();
      console.log("Zoho token response status:", tokenResp.status);

      if (!tokenResp.ok || tokenData.error) {
        console.error("Zoho token exchange failed:", tokenData);
        return new Response(
          `<html><body><h2>Token Exchange Failed</h2><p>${tokenData.error || "Unknown error"}</p><script>setTimeout(()=>window.close(),3000);</script></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      const accessToken = tokenData.access_token;
      const refreshToken = tokenData.refresh_token;
      const expiresIn = tokenData.expires_in || 3600;
      const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

      // Fetch Zoho organization ID
      const zohoBooksBase =
        region === "eu"
          ? "https://www.zohoapis.eu/books"
          : region === "in"
            ? "https://www.zohoapis.in/books"
            : "https://www.zohoapis.com/books";

      const orgResp = await fetch(`${zohoBooksBase}/v3/organizations`, {
        headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
      });
      const orgData = await orgResp.json();
      console.log("Zoho orgs response:", orgResp.status);

      let organizationId = "";
      if (orgData.organizations && orgData.organizations.length > 0) {
        organizationId = orgData.organizations[0].organization_id;
      }

      // Store tokens in tenant row using service role
      const adminClient = createClient(
        supabaseUrl,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
      );

      const { error: updateErr } = await adminClient
        .from("tenants")
        .update({
          zoho_access_token: accessToken,
          zoho_refresh_token: refreshToken,
          zoho_token_expires_at: expiresAt,
          zoho_organization_id: organizationId,
          zoho_connected: true,
          zoho_connected_at: new Date().toISOString(),
          zoho_region: region,
        })
        .eq("id", tenantId);

      if (updateErr) {
        console.error("Failed to update tenant with Zoho tokens:", updateErr);
        return new Response(
          `<html><body><h2>Failed to save connection</h2><p>${updateErr.message}</p><script>setTimeout(()=>window.close(),3000);</script></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      // Redirect back to settings with success
      const finalRedirect = redirectUri
        ? `${redirectUri}?zoho=connected`
        : `<script>window.opener?.postMessage({type:'zoho-connected'},'*');window.close();</script>`;

      if (redirectUri) {
        return new Response(null, {
          status: 302,
          headers: { Location: `${redirectUri}?zoho=connected` },
        });
      }

      return new Response(
        `<html><body><h2>Zoho Books Connected!</h2><p>You can close this window.</p>${finalRedirect}</body></html>`,
        { headers: { "Content-Type": "text/html" } }
      );
    }

    return new Response("Method not allowed", { status: 405 });
  } catch (err) {
    console.error("zoho-oauth-callback error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
