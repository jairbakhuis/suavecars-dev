import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    if (!supabaseUrl || !supabaseServiceKey) throw new Error("Missing Supabase configuration");
    if (!resendApiKey) throw new Error("RESEND_API_KEY is not configured");

    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace("Bearer ", "")
    );
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const { tenantId, businessName, signedByName, signedAt, ipAddress, storagePath } = await req.json();

    if (!tenantId || !storagePath) {
      return new Response(JSON.stringify({ error: "tenantId and storagePath are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Fetch tenant billing email
    const { data: tenant, error: tenantError } = await supabase
      .from("tenants")
      .select("billing_email, name")
      .eq("id", tenantId)
      .single();

    if (tenantError || !tenant) {
      return new Response(JSON.stringify({ error: "Tenant not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const recipientEmail = tenant.billing_email || user.email;
    if (!recipientEmail) {
      return new Response(JSON.stringify({ error: "No billing email or user email available" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Download the signed PDF from storage
    const { data: pdfData, error: downloadError } = await supabase.storage
      .from("tenant-agreements")
      .download(storagePath);

    if (downloadError || !pdfData) {
      return new Response(JSON.stringify({ error: "Failed to download signed PDF: " + downloadError?.message }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Convert PDF blob to base64 (chunked to avoid call stack overflow)
    const pdfBuffer = await pdfData.arrayBuffer();
    const uint8Array = new Uint8Array(pdfBuffer);
    let binary = "";
    const chunkSize = 8192;
    for (let i = 0; i < uint8Array.length; i += chunkSize) {
      binary += String.fromCharCode(...uint8Array.subarray(i, i + chunkSize));
    }
    const pdfBase64 = btoa(binary);

    const formattedDate = new Date(signedAt).toLocaleString("en-US", {
      year: "numeric", month: "long", day: "numeric",
      hour: "2-digit", minute: "2-digit", timeZoneName: "short",
    });

    // Send email via Resend with PDF attachment
    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: "SuaveCars <noreply@suavecars.com>",
        to: [recipientEmail],
        subject: `Signed Service Agreement — ${businessName}`,
        html: `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f4f4f5; padding: 40px; margin: 0;">
  <div style="max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; padding: 40px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <h1 style="color: #18181b; margin-top: 0; font-size: 22px;">Service Agreement Signed ✓</h1>
    <p style="color: #3f3f46; line-height: 1.6;">
      Thank you for signing the SuaveCars Terms of Service Agreement. Your signed document is attached to this email for your records.
    </p>
    <div style="background: #f4f4f5; border-radius: 8px; padding: 20px; margin: 24px 0;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="color: #71717a; font-size: 13px; padding: 4px 0; width: 40%;">Business</td>
          <td style="color: #18181b; font-size: 13px; font-weight: 500; padding: 4px 0;">${businessName}</td>
        </tr>
        <tr>
          <td style="color: #71717a; font-size: 13px; padding: 4px 0;">Signed by</td>
          <td style="color: #18181b; font-size: 13px; font-weight: 500; padding: 4px 0;">${signedByName}</td>
        </tr>
        <tr>
          <td style="color: #71717a; font-size: 13px; padding: 4px 0;">Date & Time</td>
          <td style="color: #18181b; font-size: 13px; font-weight: 500; padding: 4px 0;">${formattedDate}</td>
        </tr>
        <tr>
          <td style="color: #71717a; font-size: 13px; padding: 4px 0;">IP Address</td>
          <td style="color: #18181b; font-size: 13px; font-weight: 500; padding: 4px 0;">${ipAddress || "unknown"}</td>
        </tr>
        <tr>
          <td style="color: #71717a; font-size: 13px; padding: 4px 0;">Agreement version</td>
          <td style="color: #18181b; font-size: 13px; font-weight: 500; padding: 4px 0;">v1.0-2026</td>
        </tr>
      </table>
    </div>
    <p style="color: #3f3f46; line-height: 1.6; font-size: 14px;">
      Please keep this email and the attached PDF for your records. If you have any questions about your agreement or billing, contact us at <a href="mailto:info@suavecars.com" style="color: #18181b;">info@suavecars.com</a>.
    </p>
    <p style="color: #a1a1aa; font-size: 12px; margin-top: 32px; border-top: 1px solid #e4e4e7; padding-top: 16px;">
      Bakhuis Management & Consultancy · SuaveCars Platform
    </p>
  </div>
</body>
</html>`,
        attachments: [
          {
            filename: `service-agreement-${businessName.replace(/[^a-z0-9]/gi, "-").toLowerCase()}.pdf`,
            content: pdfBase64,
          },
        ],
      }),
    });

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text();
      console.error("Resend error:", errorText);
      throw new Error("Failed to send email: " + errorText);
    }

    const result = await emailResponse.json();
    console.log("Agreement email sent:", result.id, "to:", recipientEmail);

    return new Response(JSON.stringify({ success: true, emailId: result.id, sentTo: recipientEmail }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
});
