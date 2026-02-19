import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { generateTosPdf } from "@/lib/tos-pdf-generator";

export interface TenantAgreement {
  id: string;
  tenant_id: string;
  signed_at: string;
  signed_by_name: string;
  business_name: string;
  signature_url: string | null;
  ip_address: string | null;
  terms_version: string;
  created_at: string;
}

/** Fetch agreement for a specific tenant (super admin use) */
export function useTenantAgreement(tenantId: string | null | undefined) {
  return useQuery({
    queryKey: ["tenant-agreement", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenant_agreements" as any)
        .select("*")
        .eq("tenant_id", tenantId!)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown) as TenantAgreement | null;
    },
  });
}

/** Fetch my own agreement (tenant user) */
export function useMyAgreement(tenantId: string | null | undefined) {
  return useQuery({
    queryKey: ["my-agreement", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenant_agreements" as any)
        .select("*")
        .eq("tenant_id", tenantId!)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown) as TenantAgreement | null;
    },
  });
}

interface SignAgreementParams {
  tenantId: string;
  businessName: string;
  signedByName: string;
  signatureDataUrl: string;
}

/** Sign the agreement: generate PDF, upload, insert row */
export function useSignAgreement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ tenantId, businessName, signedByName, signatureDataUrl }: SignAgreementParams) => {
      // Capture IP address (best-effort)
      let ipAddress = "unknown";
      try {
        const ipRes = await fetch("https://api.ipify.org?format=json");
        const ipData = await ipRes.json();
        ipAddress = ipData.ip || "unknown";
      } catch {
        // ignore
      }

      const signedAt = new Date();
      const termsVersion = "v1.0-2026";

      // Generate PDF
      const pdfBlob = await generateTosPdf({
        businessName,
        signedByName,
        signatureDataUrl,
        ipAddress,
        signedAt,
        termsVersion,
      });

      // Upload PDF to storage
      const storagePath = `${tenantId}/signed-agreement.pdf`;
      const { error: uploadError } = await supabase.storage
        .from("tenant-agreements")
        .upload(storagePath, pdfBlob, {
          contentType: "application/pdf",
          upsert: true,
        });

      if (uploadError) throw uploadError;

      // Insert record
      const { data, error } = await supabase
        .from("tenant_agreements" as any)
        .insert({
          tenant_id: tenantId,
          signed_by_name: signedByName,
          business_name: businessName,
          signature_url: storagePath,
          ip_address: ipAddress,
          terms_version: termsVersion,
          signed_at: signedAt.toISOString(),
        })
        .select()
        .single();

      if (error) throw error;

      // Send signed PDF via email (best-effort, don't block on failure)
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          await supabase.functions.invoke("send-agreement-email", {
            body: {
              tenantId,
              businessName,
              signedByName,
              signedAt: signedAt.toISOString(),
              ipAddress,
              storagePath,
            },
          });
        }
      } catch (emailErr) {
        console.warn("Agreement email notification failed (non-blocking):", emailErr);
      }

      return (data as unknown) as TenantAgreement;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["tenant-agreement", data.tenant_id] });
      queryClient.invalidateQueries({ queryKey: ["my-agreement", data.tenant_id] });
      queryClient.invalidateQueries({ queryKey: ["tenant-agreements-all"] });
    },
  });
}

/** Fetch all agreements (super admin) */
export function useAllTenantAgreements(tenantIds: string[]) {
  return useQuery({
    queryKey: ["tenant-agreements-all", tenantIds],
    enabled: tenantIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenant_agreements" as any)
        .select("*")
        .in("tenant_id", tenantIds);
      if (error) throw error;
      return ((data || []) as unknown) as TenantAgreement[];
    },
  });
}

/** Get a signed download URL for the PDF */
export async function getAgreementSignedUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("tenant-agreements")
    .createSignedUrl(storagePath, 60 * 60); // 1 hour
  if (error) throw error;
  return data.signedUrl;
}
