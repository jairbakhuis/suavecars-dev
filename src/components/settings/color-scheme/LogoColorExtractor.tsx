import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Wand2, Loader2 } from "lucide-react";
import { SchemeCard } from "./SchemeCard";
import type { ColorVariant } from "./types";

interface LogoColorExtractorProps {
  logoUrl: string;
  selectedScheme: string;
  onSchemeSelect: (scheme: string, colors: ColorVariant["colors"]) => void;
}

export function LogoColorExtractor({ logoUrl, selectedScheme, onSchemeSelect }: LogoColorExtractorProps) {
  const { t } = useTranslation();
  const [isExtracting, setIsExtracting] = useState(false);
  const [logoVariants, setLogoVariants] = useState<ColorVariant[]>([]);

  const handleExtractColors = async () => {
    setIsExtracting(true);
    try {
      const { data, error } = await supabase.functions.invoke("extract-logo-colors", {
        body: { logoUrl },
      });
      if (error) throw error;

      if (data.variants && Array.isArray(data.variants)) {
        const variants: ColorVariant[] = data.variants.map((v: any) => ({
          name: v.name,
          colors: { primary: v.primary, accent: v.accent, secondary: v.secondary },
        }));
        setLogoVariants(variants);
        if (variants.length > 0) {
          onSchemeSelect("logo_variant_0", variants[0].colors);
        }
        toast.success(t("settings.colorsExtracted"));
      } else {
        throw new Error("Invalid color response");
      }
    } catch (error) {
      console.error("Color extraction error:", error);
      toast.error(t("settings.colorExtractionError"));
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <>
      <div className="space-y-2">
        <Button onClick={handleExtractColors} disabled={isExtracting} variant="outline" className="w-full sm:w-auto">
          {isExtracting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("settings.extractingColors")}
            </>
          ) : (
            <>
              <Wand2 className="mr-2 h-4 w-4" />
              {t("settings.extractFromLogo")}
            </>
          )}
        </Button>
        <p className="text-xs text-muted-foreground">{t("settings.extractFromLogoHint")}</p>
      </div>

      {logoVariants.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-medium">{t("settings.logoColorVariants")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {logoVariants.map((variant, index) => (
              <SchemeCard
                key={index}
                name={variant.name}
                colors={variant.colors}
                isSelected={selectedScheme === `logo_variant_${index}`}
                onClick={() => onSchemeSelect(`logo_variant_${index}`, variant.colors)}
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
