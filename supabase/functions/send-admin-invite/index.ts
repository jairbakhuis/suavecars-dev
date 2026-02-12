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

    const { email, role, businessName, inviterName } = await req.json();

    console.log("Processing invite for:", email, "role:", role, "by admin:", user.email);

    if (!email) {
      return new Response(JSON.stringify({ error: "Email is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // Generate invite link using Supabase Admin API directly
    const origin = req.headers.get("origin") || "https://gdcarrental.lovable.app";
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
        redirect_to: `${origin}/admin/set-password`,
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
    const inviterText = inviterName ? `${inviterName} has` : "You have been";
    const businessText = businessName ? `<strong>${businessName}</strong>` : "the admin panel";

    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: `${businessName || "GD Carrental"} <noreply@gdcarrental.com>`,
        to: [email],
        subject: `You're invited to join ${businessName || "the admin panel"}`,
        html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family: Arial, sans-serif; background: #f4f4f5; padding: 40px;"><div style="max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; padding: 40px;"><h1 style="color: #18181b;">You're Invited!</h1><p>${inviterText} invited you to join ${businessText} as a <strong>${role}</strong>.</p><p>Click the button below to set up your password:</p><a href="${inviteLink}" style="display: inline-block; background: #18181b; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; margin: 20px 0;">Set Up Your Account</a><p style="color: #71717a; font-size: 14px;">This link expires in 24 hours.</p></div></body></html>`,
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
