import { useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Sparkles, RefreshCw, Check, Loader2 } from "lucide-react";
import * as LucideIcons from "lucide-react";

interface Feature {
  title: string;
  description: string;
  icon: string;
}

interface AIContentGeneratorProps {
  businessDescription: string;
  onDescriptionChange: (value: string) => void;
  onContentGenerated: (tagline: string, features: Feature[]) => void;
  currentTagline: string;
  currentFeatures: Feature[];
}

export function AIContentGenerator({
  businessDescription,
  onDescriptionChange,
  onContentGenerated,
  currentTagline,
  currentFeatures,
}: AIContentGeneratorProps) {
  const { t } = useTranslation();
  const [isGenerating, setIsGenerating] = useState(false);
  const [localDescription, setLocalDescription] = useState(businessDescription);

  const handleGenerate = async () => {
    if (!localDescription || localDescription.trim().length < 10) {
      toast.error(t("settings.aiDescriptionTooShort"));
      return;
    }

    setIsGenerating(true);
    try {
      // Get current language for AI content generation
      const currentLanguage = i18n.language || "en";
      
      const { data, error } = await supabase.functions.invoke("generate-website-content", {
        body: { businessDescription: localDescription, language: currentLanguage },
      });

      if (error) throw error;

      if (data.tagline && data.features) {
        onContentGenerated(data.tagline, data.features);
        toast.success(t("settings.aiContentGenerated"));
      } else {
        throw new Error("Invalid response from AI");
      }
    } catch (error) {
      console.error("AI generation error:", error);
      toast.error(t("settings.aiGenerationError"));
    } finally {
      setIsGenerating(false);
    }
  };

  const getIcon = (iconName: string) => {
    const IconComponent = (LucideIcons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[iconName];
    return IconComponent ? <IconComponent className="h-5 w-5" /> : <LucideIcons.Star className="h-5 w-5" />;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-accent" />
          {t("settings.aiContentGenerator")}
        </CardTitle>
        <CardDescription>{t("settings.aiContentDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Business Description Input */}
        <div className="space-y-2">
          <Label htmlFor="business_description">{t("settings.businessDescription")}</Label>
          <Textarea
            id="business_description"
            value={localDescription}
            onChange={(e) => setLocalDescription(e.target.value)}
            onBlur={() => {
              if (localDescription !== businessDescription) {
                onDescriptionChange(localDescription);
              }
            }}
            placeholder={t("settings.businessDescriptionPlaceholder")}
            className="min-h-[120px]"
          />
          <p className="text-xs text-muted-foreground">
            {t("settings.businessDescriptionHint")}
          </p>
        </div>

        {/* Generate Button */}
        <Button
          onClick={handleGenerate}
          disabled={isGenerating || localDescription.trim().length < 10}
          className="w-full sm:w-auto"
        >
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("settings.generating")}
            </>
          ) : (
            <>
              <Sparkles className="mr-2 h-4 w-4" />
              {t("settings.generateContent")}
            </>
          )}
        </Button>

        {/* Preview Generated Content */}
        {(currentTagline || currentFeatures.length > 0) && (
          <div className="space-y-4 pt-4 border-t">
            <div className="flex items-center justify-between">
              <h4 className="font-medium">{t("settings.generatedPreview")}</h4>
              <Button
                variant="outline"
                size="sm"
                onClick={handleGenerate}
                disabled={isGenerating}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${isGenerating ? "animate-spin" : ""}`} />
                {t("settings.regenerate")}
              </Button>
            </div>

            {currentTagline && (
              <div className="p-3 rounded-lg bg-muted">
                <p className="text-sm font-medium text-muted-foreground mb-1">
                  {t("settings.tagline")}
                </p>
                <p className="text-lg font-semibold">{currentTagline}</p>
              </div>
            )}

            {currentFeatures.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">
                  {t("settings.features")}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {currentFeatures.map((feature, index) => (
                    <div
                      key={index}
                      className="flex items-start gap-3 p-3 rounded-lg border bg-card"
                    >
                      <div className="flex-shrink-0 h-10 w-10 rounded-full bg-accent/10 text-accent flex items-center justify-center">
                        {getIcon(feature.icon)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm">{feature.title}</p>
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {feature.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-500">
              <Check className="h-4 w-4" />
              {t("settings.contentSaved")}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
