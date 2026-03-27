import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const MAX_RETRIES = 3;

function isZohoRateLimitError(status: number, data: any): boolean {
  return status === 429 || data?.code === 45 || String(data?.message || "").toLowerCase().includes("maximum call rate limit");
}

/**
 * Retries a fetch call up to maxRetries times on failure.
 */
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries: number = MAX_RETRIES
): Promise<Response> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const resp = await fetch(url, options);
      if (resp.ok || (resp.status >= 400 && resp.status < 500 && resp.status !== 429)) {
        return resp;
      }
      if (attempt < maxRetries - 1) {
        const delay = Math.min(1000 * Math.pow(2, attempt), 5000);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      return resp;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries - 1) {
        const delay = Math.min(1000 * Math.pow(2, attempt), 5000);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError || new Error("Max retries exceeded");
}

/**
 * Zoho Sync Contact Edge Function
 *
 * Syncs a single client to Zoho Books as a contact.
 * - If zoho_contact_id exists, updates the contact details
 * - If not, searches by email first, then creates new
 *
 * POST body: { tenantId, clientId }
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
    const { tenantId, clientId } = body;

    if (!tenantId || !clientId) {
      return new Response(
        JSON.stringify({ error: "tenantId and clientId are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get valid Zoho token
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
      return new Response(JSON.stringify(tokenData), {
        status: tokenResp.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { access_token, organization_id, books_base_url } = tokenData;

    const adminClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: client, error: clientErr } = await adminClient
      .from("clients")
      .select("*")
      .eq("id", clientId)
      .single();

    if (clientErr || !client) {
      return new Response(
        JSON.stringify({ error: "Client not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const zohoHeaders = {
      Authorization: `Zoho-oauthtoken ${access_token}`,
      "Content-Type": "application/json",
    };
    const orgParam = `organization_id=${organization_id}`;

    const contactPayload = {
      contact_name: `${client.first_name} ${client.last_name}`,
      contact_type: "customer",
      email: client.email || undefined,
      phone: client.phone || undefined,
      billing_address: client.address
        ? { address: client.address, city: client.city || "", country: client.country || "" }
        : undefined,
    };

    let zohoContactId = client.zoho_contact_id;

    if (zohoContactId) {
      // Update existing contact
      const updateResp = await fetchWithRetry(
        `${books_base_url}/v3/contacts/${zohoContactId}?${orgParam}`,
        {
          method: "PUT",
          headers: zohoHeaders,
          body: JSON.stringify(contactPayload),
        }
      );
      const updateData = await updateResp.json();

      if (!updateResp.ok || updateData.code !== 0) {
        console.error("Zoho contact update failed:", updateData);
        return new Response(
          JSON.stringify({ error: "Failed to update contact in Zoho", details: updateData.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else {
      // Search by email first for deduplication
      if (client.email) {
        const searchResp = await fetchWithRetry(
          `${books_base_url}/v3/contacts?${orgParam}&email=${encodeURIComponent(client.email)}`,
          { headers: zohoHeaders }
        );
        const searchData = await searchResp.json();
        if (searchData.contacts?.length > 0) {
          zohoContactId = searchData.contacts[0].contact_id;
          // Update the found contact
          await fetchWithRetry(
            `${books_base_url}/v3/contacts/${zohoContactId}?${orgParam}`,
            {
              method: "PUT",
              headers: zohoHeaders,
              body: JSON.stringify(contactPayload),
            }
          );
        }
      }

      if (!zohoContactId) {
        // Create new contact
        const createResp = await fetchWithRetry(
          `${books_base_url}/v3/contacts?${orgParam}`,
          {
            method: "POST",
            headers: zohoHeaders,
            body: JSON.stringify(contactPayload),
          }
        );
        const createData = await createResp.json();

        if (!createResp.ok || createData.code !== 0) {
          console.error("Zoho contact creation failed:", createData);
          if (isZohoRateLimitError(createResp.status, createData)) {
            return new Response(
              JSON.stringify({ error: "Zoho rate limit reached", details: createData.message, retryable: true }),
              { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
          return new Response(
            JSON.stringify({ error: "Failed to create contact in Zoho", details: createData.message }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        zohoContactId = createData.contact.contact_id;
      }
    }

    // Save zoho_contact_id
    await adminClient
      .from("clients")
      .update({ zoho_contact_id: zohoContactId })
      .eq("id", clientId);

    // Update tenant last_sync_at
    await adminClient
      .from("tenants")
      .update({ zoho_last_sync_at: new Date().toISOString() })
      .eq("id", tenantId);

    return new Response(
      JSON.stringify({ success: true, zoho_contact_id: zohoContactId }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("zoho-sync-contact error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
