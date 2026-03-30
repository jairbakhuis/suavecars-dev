import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  if (!RESEND_API_KEY) {
    console.error('RESEND_API_KEY not configured');
    return new Response(JSON.stringify({ error: 'RESEND_API_KEY not configured' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    // Check domain status via Resend API
    const domainsRes = await fetch('https://api.resend.com/domains', {
      headers: { 'Authorization': `Bearer ${RESEND_API_KEY}` },
    });

    if (!domainsRes.ok) {
      const errText = await domainsRes.text();
      console.error('Resend domains check failed:', errText);
      await sendAlert(RESEND_API_KEY, `Resend API key error (HTTP ${domainsRes.status}): ${errText}`);
      return new Response(JSON.stringify({ status: 'error', details: errText }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const domainsData = await domainsRes.json();
    const domains = domainsData.data || [];
    
    // Check if suavecars.com is verified
    const suaveDomain = domains.find((d: any) => d.name === 'suavecars.com');
    
    if (!suaveDomain) {
      const msg = 'suavecars.com domain not found in Resend account';
      console.error(msg);
      await sendAlert(RESEND_API_KEY, msg);
      return new Response(JSON.stringify({ status: 'error', details: msg }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (suaveDomain.status !== 'verified') {
      const msg = `suavecars.com domain status: ${suaveDomain.status} (not verified)`;
      console.error(msg);
      await sendAlert(RESEND_API_KEY, msg);
      return new Response(JSON.stringify({ status: 'error', details: msg }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Resend health check passed: suavecars.com is verified');
    return new Response(JSON.stringify({ status: 'ok', domain: 'suavecars.com', domainStatus: 'verified' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Health check error:', error);
    return new Response(JSON.stringify({ status: 'error', details: error.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function sendAlert(apiKey: string, issue: string) {
  try {
    // Try sending via Resend — if API key works but domain is unverified, this will also fail
    // In that case, log the error for edge function logs visibility
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: 'noreply@suavecars.com',
        to: ['jair.bakhuis@gmail.com'],
        subject: `⚠️ [SuaveCars] Resend Health Check Failed`,
        text: `Resend health check detected an issue:\n\n${issue}\n\nTimestamp: ${new Date().toISOString()}\n\nPlease check your Resend dashboard: https://resend.com/domains`,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      // If we can't even send the alert, log it prominently
      console.error(`CRITICAL: Cannot send Resend alert email. Issue: ${issue}. Send error: ${err}`);
    } else {
      console.log('Alert email sent to jair.bakhuis@gmail.com');
    }
  } catch (e) {
    console.error(`CRITICAL: Failed to send alert. Issue: ${issue}. Error: ${e.message}`);
  }
}
