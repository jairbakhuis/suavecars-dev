import { useEffect, useState } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "react-i18next";
import { useTenant } from "@/contexts/TenantContext";

export default function Terms() {
  const { t } = useTranslation();
  const { tenantId } = useTenant();
  const [termsContent, setTermsContent] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!tenantId) return;

    const fetchTerms = async () => {
      try {
        // Try website_terms first, fall back to contract_template
        const { data, error } = await supabase
          .from("business_settings")
          .select("key, value")
          .eq("tenant_id", tenantId)
          .in("key", ["website_terms", "contract_template"]);

        if (error) throw error;

        const websiteTerms = data?.find(s => s.key === "website_terms")?.value;
        const contractTemplate = data?.find(s => s.key === "contract_template")?.value;
        const rawContent = websiteTerms || contractTemplate;

        if (rawContent) {
          let content = rawContent
            .replace(/\{customer_name\}/g, "the Renter")
            .replace(/\{company_name\}/g, "the Rental Company")
            .replace(/\{pickup_date\}/g, "the agreed pickup date")
            .replace(/\{dropoff_date\}/g, "the agreed return date")
            .replace(/\{total\}/g, "the agreed total amount")
            .replace(/\{deposit_amount\}/g, "the agreed deposit amount")
            .replace(/\{vehicle_brand\}/g, "[Vehicle Brand]")
            .replace(/\{vehicle_model\}/g, "[Vehicle Model]")
            .replace(/\{vehicle_plate\}/g, "[License Plate]")
            .replace(/\{contract_number\}/g, "[Contract Number]")
            .replace(/\{daily_rate\}/g, "the daily rate")
            .replace(/\{current_date\}/g, new Date().toLocaleDateString());

          setTermsContent(content);
        } else {
          setTermsContent(t("public.terms.unavailable"));
        }
      } catch (error) {
        console.error("Error fetching terms:", error);
        setTermsContent(t("public.terms.unavailable"));
      } finally {
        setIsLoading(false);
      }
    };

    fetchTerms();
  }, [t, tenantId]);

  const isHtml = (content: string) => /<[a-z][\s\S]*>/i.test(content);

  const formatContent = (content: string) => {
    if (isHtml(content)) {
      return (
        <div
          className="prose prose-sm max-w-none text-muted-foreground [&_h1]:text-foreground [&_h2]:text-foreground [&_h3]:text-foreground [&_h4]:text-foreground [&_strong]:text-foreground"
          dangerouslySetInnerHTML={{ __html: content }}
        />
      );
    }

    const sections = content.split("\n\n");
    return sections.map((section, index) => {
      const lines = section.split("\n");
      const isHeading = lines[0] && lines[0].length < 50 && !lines[0].includes(".");
      
      if (isHeading && lines.length === 1) {
        return (
          <h2 key={index} className="text-xl font-semibold mt-8 mb-4 text-foreground">{section}</h2>
        );
      }
      
      return (
        <p key={index} className="mb-4 text-muted-foreground leading-relaxed">{section}</p>
      );
    });
  };

  return (
    <PublicLayout>
      <div className="container py-12 max-w-4xl">
        <Card>
          <CardHeader>
            <h1 className="text-3xl font-semibold tracking-tight">{t("public.terms.title")}</h1>
            <p className="text-muted-foreground mt-2">{t("public.terms.subtitle")}</p>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-8 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-8 w-1/2 mt-6" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </div>
            ) : (
              <div className="prose prose-sm max-w-none">{formatContent(termsContent)}</div>
            )}
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
