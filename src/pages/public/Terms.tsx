import { useEffect, useState } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

export default function Terms() {
  const [termsContent, setTermsContent] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchTerms = async () => {
      try {
        const { data, error } = await supabase
          .from("business_settings")
          .select("value")
          .eq("key", "contract_template")
          .single();

        if (error) throw error;

        if (data?.value) {
          // Replace dynamic placeholders with generic terms
          let content = data.value
            .replace(/\{customer_name\}/g, "the Renter")
            .replace(/\{company_name\}/g, "the Rental Company")
            .replace(/\{pickup_date\}/g, "the agreed pickup date")
            .replace(/\{dropoff_date\}/g, "the agreed return date")
            .replace(/\{total\}/g, "the agreed total amount")
            .replace(/\{deposit_amount\}/g, "the agreed deposit amount")
            .replace(/\{vehicle_brand\}/g, "[Vehicle Brand]")
            .replace(/\{vehicle_model\}/g, "[Vehicle Model]")
            .replace(/\{vehicle_plate\}/g, "[License Plate]")
            .replace(/\{contract_number\}/g, "[Contract Number]");

          setTermsContent(content);
        }
      } catch (error) {
        console.error("Error fetching terms:", error);
        setTermsContent("Terms and conditions are currently unavailable. Please contact us for more information.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchTerms();
  }, []);

  // Convert newlines to paragraphs for better formatting
  const formatContent = (content: string) => {
    const sections = content.split("\n\n");
    return sections.map((section, index) => {
      const lines = section.split("\n");
      const isHeading = lines[0] && lines[0].length < 50 && !lines[0].includes(".");
      
      if (isHeading && lines.length === 1) {
        return (
          <h2 key={index} className="text-xl font-semibold mt-8 mb-4 text-foreground">
            {section}
          </h2>
        );
      }
      
      return (
        <p key={index} className="mb-4 text-muted-foreground leading-relaxed">
          {section}
        </p>
      );
    });
  };

  return (
    <PublicLayout>
      <div className="container py-12 max-w-4xl">
        <Card>
          <CardHeader>
            <CardTitle className="text-3xl">Rental Terms and Conditions</CardTitle>
            <p className="text-muted-foreground mt-2">
              Please read these terms carefully before making a reservation.
            </p>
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
              <div className="prose prose-sm max-w-none">
                {formatContent(termsContent)}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
