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

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Missing Supabase configuration");
    }

    if (!resendApiKey) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    // ===== AUTHENTICATION & AUTHORIZATION =====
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

    // Verify caller is admin or super_admin
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    const isAdmin = roles?.some(
      (r: { role: string }) => r.role === "admin" || r.role === "super_admin"
    );

    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Forbidden: admin role required" }), {
        status: 403,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    // ===== END AUTH CHECK =====

    const { email, role, businessName, inviterName, tenantSlug } = await req.json();

    console.log("Processing invite for:", email, "role:", role, "by admin:", user.email);

    if (!email) {
      return new Response(JSON.stringify({ error: "Email is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Always use the production domain for invite links.
    // supabase.functions.invoke() does not send an 'origin' header,
    // so we cannot rely on req.headers.get("origin") here.
    const PLATFORM_URL = "https://saas.suavecars.com";
    const loginUrl = `${PLATFORM_URL}/admin/auth`;

    // Generate invite link using Supabase Admin API
    const inviteResponse = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${supabaseServiceKey}`,
        "apikey": supabaseServiceKey,
      },
      body: JSON.stringify({
        type: "invite",
        email: email,
        data: {},
        redirect_to: `${PLATFORM_URL}/admin/set-password`,
      }),
    });

    const inviteText = await inviteResponse.text();
    console.log("Supabase response status:", inviteResponse.status);

    if (!inviteResponse.ok) {
      console.error("Supabase invite error:", inviteText);
      throw new Error("Failed to generate invite link: " + inviteText);
    }

    let inviteData;
    try {
      inviteData = JSON.parse(inviteText);
    } catch {
      throw new Error("Failed to parse invite response");
    }
    
    const inviteLink = inviteData.action_link || inviteData.properties?.action_link;

    if (!inviteLink) {
      throw new Error("Failed to generate invitation link");
    }

    console.log("Generated invite link for:", email);

    // Send email via Resend API
    const businessText = businessName || "SuaveCars Platform";

    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: `SuaveCars <noreply@suavecars.com>`,
        to: [email],
        subject: `You're invited to manage ${businessText}`,
        html: `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f4f4f5; padding: 40px; margin: 0;">
  <div style="max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; padding: 40px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <h1 style="color: #18181b; margin-top: 0;">Welcome to ${businessText}!</h1>
    <p style="color: #3f3f46; line-height: 1.6;">
      You've been invited to manage <strong>${businessText}</strong> as a rental platform administrator.
    </p>
    
    <p style="color: #3f3f46; line-height: 1.6;">You can get started in two ways:</p>
    
    <div style="margin: 24px 0;">
      <p style="color: #3f3f46; margin-bottom: 8px;"><strong>Option 1: Sign in with Google</strong></p>
      <p style="color: #52525b; font-size: 14px; margin-top: 0;">
        If your invited email is a Google account, simply go to the login page and click "Sign in with Google" — no password needed.
      </p>
      <a href="${loginUrl}" style="display: inline-block; background: #4285F4; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 500;">Go to Login Page</a>
    </div>
    
    <div style="border-top: 1px solid #e4e4e7; padding-top: 20px; margin-top: 20px;">
      <p style="color: #3f3f46; margin-bottom: 8px;"><strong>Option 2: Set up a password</strong></p>
      <p style="color: #52525b; font-size: 14px; margin-top: 0;">
        Prefer email & password? Click below to create your account password.
      </p>
      <a href="${inviteLink}" style="display: inline-block; background: #18181b; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 500;">Set Up Password</a>
    </div>
    
    <p style="color: #a1a1aa; font-size: 13px; margin-top: 32px;">
      The password setup link expires in 24 hours. Google sign-in has no expiry.
    </p>
  </div>
</body>
</html>`,
      }),
    });

    if (!emailResponse.ok) {
      const errorData = await emailResponse.text();
      console.error("Resend error:", errorData);
      throw new Error("Failed to send email: " + errorData);
    }

    const emailResult = await emailResponse.json();
    console.log("Email sent:", emailResult);

    return new Response(JSON.stringify({ success: true, userId: inviteData.user?.id }), {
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
