import { useState, useRef, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useBusinessSettings, useUpdateBusinessSetting } from "@/hooks/use-settings";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Upload, X, Building2, Phone, Mail, MapPin, Clock, Type, Layout, MessageSquare, Globe, FileText, Star, Megaphone, Image, ExternalLink, Info, Palette, Save, RefreshCw } from "lucide-react";
import { RichTextEditor } from "@/components/settings/RichTextEditor";
import { useAdminBasePath } from "@/hooks/use-base-path";

import { ColorSchemeSelector, ColorScheme } from "./ColorSchemeSelector";

interface Feature {
  title: string;
  description: string;
  icon: string;
}

export function WebsiteSettingsTab() {
  const { t } = useTranslation();
  const { data: settings = [], isLoading } = useBusinessSettings();
  const updateSetting = useUpdateBusinessSetting();
  const [uploading, setUploading] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingAboutImage, setUploadingAboutImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);
  const aboutImageInputRef = useRef<HTMLInputElement>(null);

  const getSetting = (key: string) => settings.find((s) => s.key === key)?.value || "";

  const handleUpdateSetting = async (key: string, value: string) => {
    try {
      await updateSetting.mutateAsync({ key, value, is_public: true });
      toast.success(t("common.saved"));
    } catch (error) {
      toast.error(t("common.error"));
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error(t("settings.invalidFileType"));
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error(t("settings.fileTooLarge"));
      return;
    }

    setUploading(true);
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `logo-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("website-assets")
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from("website-assets")
        .getPublicUrl(fileName);

      await updateSetting.mutateAsync({ key: "website_logo_url", value: publicUrl, is_public: true });
      toast.success(t("settings.logoUploaded"));
    } catch (error) {
      console.error("Upload error:", error);
      toast.error(t("settings.uploadError"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveLogo = async () => {
    try {
      await updateSetting.mutateAsync({ key: "website_logo_url", value: "" });
      toast.success(t("settings.logoRemoved"));
    } catch (error) {
      toast.error(t("common.error"));
    }
  };

  const handleHeroImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error(t("settings.invalidFileType"));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("settings.fileTooLarge"));
      return;
    }

    setUploadingHero(true);
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `hero-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("website-assets")
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from("website-assets")
        .getPublicUrl(fileName);

      await updateSetting.mutateAsync({ key: "hero_background_image", value: publicUrl, is_public: true });
      toast.success(t("common.saved"));
    } catch (error) {
      console.error("Upload error:", error);
      toast.error(t("settings.uploadError"));
    } finally {
      setUploadingHero(false);
      if (heroInputRef.current) {
        heroInputRef.current.value = "";
      }
    }
  };

  // AI Content handlers
  const handleDescriptionChange = async (value: string) => {
    await handleUpdateSetting("business_description", value);
  };

  const handleContentGenerated = async (tagline: string, features: Feature[]) => {
    try {
      await updateSetting.mutateAsync({ key: "ai_generated_tagline", value: tagline, is_public: true });
      await updateSetting.mutateAsync({ key: "ai_generated_features", value: JSON.stringify(features), is_public: true });
    } catch (error) {
      console.error("Failed to save generated content:", error);
    }
  };

  // Color scheme handlers
  const handleSchemeSelect = async (scheme: string, colors: ColorScheme) => {
    try {
      await updateSetting.mutateAsync({ key: "selected_color_scheme", value: scheme, is_public: true });
      await updateSetting.mutateAsync({ key: "custom_colors", value: JSON.stringify(colors), is_public: true });
    } catch (error) {
      console.error("Failed to save color scheme:", error);
    }
  };

  const handleDarkModeChange = async (isDark: boolean) => {
    try {
      await updateSetting.mutateAsync({ key: "website_dark_mode", value: isDark ? "true" : "false", is_public: true });
      toast.success(t("common.saved"));
    } catch (error) {
      console.error("Failed to save dark mode setting:", error);
    }
  };

  if (isLoading) {
    return <div className="animate-pulse h-96 bg-muted rounded-lg" />;
  }

  const logoUrl = getSetting("website_logo_url");
  const heroImageUrl = getSetting("hero_background_image");
  const businessDescription = getSetting("business_description");
  const currentTagline = getSetting("ai_generated_tagline");
  const currentFeaturesRaw = getSetting("ai_generated_features");
  const currentFeatures: Feature[] = currentFeaturesRaw ? JSON.parse(currentFeaturesRaw) : [];
  const selectedScheme = getSetting("selected_color_scheme") || "classic_red";
  const customColorsRaw = getSetting("custom_colors");
  const customColors: ColorScheme | null = customColorsRaw ? JSON.parse(customColorsRaw) : null;
  const isDarkMode = getSetting("website_dark_mode") === "true";
  const websiteMode = getSetting("website_mode") || "built-in";
  const externalWebsiteUrl = getSetting("external_website_url");
  const basePath = useAdminBasePath();

  return (
    <div className="space-y-6">
      {/* Website Mode Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            {t("settings.websiteMode")}
          </CardTitle>
          <CardDescription>{t("settings.websiteModeDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <RadioGroup
            value={websiteMode}
            onValueChange={(value) => handleUpdateSetting("website_mode", value)}
            className="grid gap-4 sm:grid-cols-2"
          >
            <Label
              htmlFor="mode-builtin"
              className={`flex flex-col gap-1 rounded-lg border-2 p-4 cursor-pointer transition-colors ${
                websiteMode === "built-in" ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"
              }`}
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="built-in" id="mode-builtin" />
                <span className="font-medium">{t("settings.builtInWebsite")}</span>
              </div>
              <p className="text-sm text-muted-foreground pl-6">{t("settings.builtInWebsiteDescription")}</p>
            </Label>
            <Label
              htmlFor="mode-external"
              className={`flex flex-col gap-1 rounded-lg border-2 p-4 cursor-pointer transition-colors ${
                websiteMode === "external" ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"
              }`}
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="external" id="mode-external" />
                <span className="font-medium">{t("settings.externalWebsite")}</span>
              </div>
              <p className="text-sm text-muted-foreground pl-6">{t("settings.externalWebsiteDescription")}</p>
            </Label>
          </RadioGroup>

          {websiteMode === "external" && (
            <>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label htmlFor="external_website_url">{t("settings.externalWebsiteUrl")}</Label>
                <Input
                  id="external_website_url"
                  type="url"
                  defaultValue={externalWebsiteUrl}
                  onBlur={(e) => handleUpdateSetting("external_website_url", e.target.value)}
                  placeholder={t("settings.externalWebsiteUrlPlaceholder")}
                />
              </div>
              <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-800 dark:bg-blue-950/30">
                <Info className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <p className="text-sm text-blue-800 dark:text-blue-300">{t("settings.externalWebsiteApiInfo")}</p>
                  <a
                    href={`${basePath.replace(/\/admin.*/, '')}/api-docs`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    {t("settings.viewApiDocs")}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>

              {/* Widget Appearance Card */}
              <Card className="mt-4">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Palette className="h-5 w-5" />
                    {t("settings.widgetAppearance")}
                  </CardTitle>
                  <CardDescription>{t("settings.widgetAppearanceDescription")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Colors */}
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label>{t("settings.widgetPrimaryColor")}</Label>
                      <div className="flex gap-2">
                        <input
                          type="color"
                          value={getSetting("widget_primary_color") || "#3B82F6"}
                          onChange={(e) => handleUpdateSetting("widget_primary_color", e.target.value)}
                          className="h-10 w-12 rounded border border-input cursor-pointer"
                        />
                        <Input
                          defaultValue={getSetting("widget_primary_color") || "#3B82F6"}
                          onBlur={(e) => {
                            if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) {
                              handleUpdateSetting("widget_primary_color", e.target.value);
                            }
                          }}
                          placeholder="#3B82F6"
                          className="font-mono text-sm"
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">{t("settings.widgetPrimaryColorHint")}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>{t("settings.widgetSecondaryColor")}</Label>
                      <div className="flex gap-2">
                        <input
                          type="color"
                          value={getSetting("widget_secondary_color") || "#f8fafc"}
                          onChange={(e) => handleUpdateSetting("widget_secondary_color", e.target.value)}
                          className="h-10 w-12 rounded border border-input cursor-pointer"
                        />
                        <Input
                          defaultValue={getSetting("widget_secondary_color") || "#f8fafc"}
                          onBlur={(e) => {
                            if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) {
                              handleUpdateSetting("widget_secondary_color", e.target.value);
                            }
                          }}
                          placeholder="#f8fafc"
                          className="font-mono text-sm"
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">{t("settings.widgetSecondaryColorHint")}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>{t("settings.widgetTextColor")}</Label>
                      <div className="flex gap-2">
                        <input
                          type="color"
                          value={getSetting("widget_text_color") || "#1e293b"}
                          onChange={(e) => handleUpdateSetting("widget_text_color", e.target.value)}
                          className="h-10 w-12 rounded border border-input cursor-pointer"
                        />
                        <Input
                          defaultValue={getSetting("widget_text_color") || "#1e293b"}
                          onBlur={(e) => {
                            if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) {
                              handleUpdateSetting("widget_text_color", e.target.value);
                            }
                          }}
                          placeholder="#1e293b"
                          className="font-mono text-sm"
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">{t("settings.widgetTextColorHint")}</p>
                    </div>
                  </div>

                  {/* Border Radius */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>{t("settings.widgetBorderRadius")}</Label>
                      <span className="text-sm text-muted-foreground font-mono">{getSetting("widget_border_radius") || "12"}px</span>
                    </div>
                    <Slider
                      value={[parseInt(getSetting("widget_border_radius") || "12")]}
                      min={0}
                      max={24}
                      step={1}
                      onValueCommit={(value) => handleUpdateSetting("widget_border_radius", String(value[0]))}
                    />
                    <p className="text-xs text-muted-foreground">{t("settings.widgetBorderRadiusHint")}</p>
                  </div>

                  {/* Font Family */}
                  <div className="space-y-2">
                    <Label>{t("settings.widgetFontFamily")}</Label>
                    <Select
                      value={getSetting("widget_font_family") || "system"}
                      onValueChange={(value) => handleUpdateSetting("widget_font_family", value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="system">{t("settings.systemDefault")}</SelectItem>
                        <SelectItem value="Inter">Inter</SelectItem>
                        <SelectItem value="Roboto">Roboto</SelectItem>
                        <SelectItem value="Open Sans">Open Sans</SelectItem>
                        <SelectItem value="Poppins">Poppins</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Show Logo */}
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>{t("settings.widgetShowLogo")}</Label>
                      <p className="text-xs text-muted-foreground">{t("settings.widgetShowLogoHint")}</p>
                    </div>
                    <Switch
                      checked={(getSetting("widget_show_logo") || "true") === "true"}
                      onCheckedChange={(checked) => handleUpdateSetting("widget_show_logo", checked ? "true" : "false")}
                    />
                  </div>

                  {/* Button Style */}
                  <div className="space-y-2">
                    <Label>{t("settings.widgetButtonStyle")}</Label>
                    <RadioGroup
                      value={getSetting("widget_button_style") || "rounded"}
                      onValueChange={(value) => handleUpdateSetting("widget_button_style", value)}
                      className="flex gap-4"
                    >
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="rounded" id="btn-rounded" />
                        <Label htmlFor="btn-rounded" className="cursor-pointer">{t("settings.widgetButtonRounded")}</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="square" id="btn-square" />
                        <Label htmlFor="btn-square" className="cursor-pointer">{t("settings.widgetButtonSquare")}</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="pill" id="btn-pill" />
                        <Label htmlFor="btn-pill" className="cursor-pointer">{t("settings.widgetButtonPill")}</Label>
                      </div>
                    </RadioGroup>
                  </div>

                  {/* Live Preview */}
                  <div className="space-y-2">
                    <Label>{t("settings.widgetPreview")}</Label>
                    <WidgetPreview
                      primaryColor={getSetting("widget_primary_color") || "#3B82F6"}
                      secondaryColor={getSetting("widget_secondary_color") || "#f8fafc"}
                      textColor={getSetting("widget_text_color") || "#1e293b"}
                      borderRadius={parseInt(getSetting("widget_border_radius") || "12")}
                      fontFamily={getSetting("widget_font_family") || "system"}
                      buttonStyle={getSetting("widget_button_style") || "rounded"}
                      t={t}
                    />
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </CardContent>
      </Card>

      {websiteMode !== "external" && (<>
      {/* Logo Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Website Logo
          </CardTitle>
          <CardDescription>Upload your company logo to display on the website header and footer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            {logoUrl ? (
              <div className="relative">
                <img
                  src={logoUrl}
                  alt="Website Logo"
                  className="h-20 w-auto max-w-[200px] object-contain border rounded-lg p-2 bg-background"
                />
                <Button
                  variant="destructive"
                  size="icon"
                  className="absolute -top-2 -right-2 h-6 w-6"
                  onClick={handleRemoveLogo}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <div className="h-20 w-40 border-2 border-dashed rounded-lg flex items-center justify-center text-muted-foreground">
                No logo
              </div>
            )}
            <div>
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? "Uploading..." : "Upload Logo"}
              </Button>
              <p className="text-xs text-muted-foreground mt-1">
                PNG, JPG or SVG. Max 2MB.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Color Scheme Section */}
      <ColorSchemeSelector
        logoUrl={logoUrl || null}
        selectedScheme={selectedScheme}
        customColors={customColors}
        isDarkMode={isDarkMode}
        onSchemeSelect={handleSchemeSelect}
        onDarkModeChange={handleDarkModeChange}
      />

      {/* Hero Section Content */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layout className="h-5 w-5" />
            Hero Section
          </CardTitle>
          <CardDescription>Customize the main banner area visitors see first on your homepage.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="hero_eyebrow">Eyebrow Text</Label>
            <Input
              id="hero_eyebrow"
              defaultValue={getSetting("hero_eyebrow")}
              onBlur={(e) => handleUpdateSetting("hero_eyebrow", e.target.value)}
              placeholder="Premium Car Rental Experience"
            />
            <p className="text-xs text-muted-foreground">Small text shown above the main headline.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="hero_title">Hero Title</Label>
              <Input
                id="hero_title"
                defaultValue={getSetting("hero_title")}
                onBlur={(e) => handleUpdateSetting("hero_title", e.target.value)}
                placeholder="Find Your Perfect"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hero_title_highlight">Title Highlight</Label>
              <Input
                id="hero_title_highlight"
                defaultValue={getSetting("hero_title_highlight")}
                onBlur={(e) => handleUpdateSetting("hero_title_highlight", e.target.value)}
                placeholder="Ride"
              />
              <p className="text-xs text-muted-foreground">The accented word in the headline.</p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="hero_subtitle">Hero Subtitle</Label>
            <Textarea
              id="hero_subtitle"
              defaultValue={getSetting("hero_subtitle")}
              onBlur={(e) => handleUpdateSetting("hero_subtitle", e.target.value)}
              placeholder="Discover our premium selection of vehicles for every journey. Easy booking, competitive rates, and exceptional service."
              className="min-h-[80px]"
            />
          </div>
          {/* Hero Background Image */}
          <div className="space-y-2">
            <Label>Hero Background Image (optional)</Label>
            <div className="flex items-center gap-4">
              {heroImageUrl ? (
                <div className="relative">
                  <img
                    src={heroImageUrl}
                    alt="Hero background"
                    className="h-20 w-32 object-cover border rounded-lg"
                  />
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute -top-2 -right-2 h-6 w-6"
                    onClick={() => handleUpdateSetting("hero_background_image", "")}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ) : (
                <div className="h-20 w-32 border-2 border-dashed rounded-lg flex items-center justify-center text-muted-foreground">
                  <Image className="h-6 w-6" />
                </div>
              )}
              <div>
                <input
                  type="file"
                  ref={heroInputRef}
                  accept="image/*"
                  onChange={handleHeroImageUpload}
                  className="hidden"
                />
                <Button
                  variant="outline"
                  onClick={() => heroInputRef.current?.click()}
                  disabled={uploadingHero}
                >
                  {uploadingHero ? "Uploading..." : "Upload Image"}
                </Button>
                <p className="text-xs text-muted-foreground mt-1">Max 5MB. Recommended 1920×1080.</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Fleet Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Star className="h-5 w-5" />
            Fleet Section
          </CardTitle>
          <CardDescription>Customize the fleet showcase section on the homepage.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fleet_badge_text">Section Badge</Label>
            <Input
              id="fleet_badge_text"
              defaultValue={getSetting("fleet_badge_text")}
              onBlur={(e) => handleUpdateSetting("fleet_badge_text", e.target.value)}
              placeholder="Our Fleet"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="fleet_title">Section Title</Label>
            <Input
              id="fleet_title"
              defaultValue={getSetting("fleet_title")}
              onBlur={(e) => handleUpdateSetting("fleet_title", e.target.value)}
              placeholder="Choose Your Perfect Vehicle"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="fleet_view_all_text">View All Button Text</Label>
            <Input
              id="fleet_view_all_text"
              defaultValue={getSetting("fleet_view_all_text")}
              onBlur={(e) => handleUpdateSetting("fleet_view_all_text", e.target.value)}
              placeholder="View All Vehicles"
            />
          </div>
        </CardContent>
      </Card>

      {/* How It Works Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            How It Works Section
          </CardTitle>
          <CardDescription>Describe the booking process steps for your customers.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="how_it_works_badge">Section Badge</Label>
            <Input
              id="how_it_works_badge"
              defaultValue={getSetting("how_it_works_badge")}
              onBlur={(e) => handleUpdateSetting("how_it_works_badge", e.target.value)}
              placeholder="Simple Process"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="how_it_works_title">Section Title</Label>
            <Input
              id="how_it_works_title"
              defaultValue={getSetting("how_it_works_title")}
              onBlur={(e) => handleUpdateSetting("how_it_works_title", e.target.value)}
              placeholder="How It Works"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="how_it_works_description">Section Description</Label>
            <Textarea
              id="how_it_works_description"
              defaultValue={getSetting("how_it_works_description")}
              onBlur={(e) => handleUpdateSetting("how_it_works_description", e.target.value)}
              placeholder="Renting a car has never been easier. Follow these simple steps."
              className="min-h-[60px]"
            />
          </div>
          <div className="border-t pt-4 space-y-4">
            <p className="text-sm font-medium text-muted-foreground">Step 1</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="step1_title">Title</Label>
                <Input
                  id="step1_title"
                  defaultValue={getSetting("step1_title")}
                  onBlur={(e) => handleUpdateSetting("step1_title", e.target.value)}
                  placeholder="Choose Location & Date"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="step1_description">Description</Label>
                <Input
                  id="step1_description"
                  defaultValue={getSetting("step1_description")}
                  onBlur={(e) => handleUpdateSetting("step1_description", e.target.value)}
                  placeholder="Select your pickup location and rental dates."
                />
              </div>
            </div>
          </div>
          <div className="border-t pt-4 space-y-4">
            <p className="text-sm font-medium text-muted-foreground">Step 2</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="step2_title">Title</Label>
                <Input
                  id="step2_title"
                  defaultValue={getSetting("step2_title")}
                  onBlur={(e) => handleUpdateSetting("step2_title", e.target.value)}
                  placeholder="Select Your Vehicle"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="step2_description">Description</Label>
                <Input
                  id="step2_description"
                  defaultValue={getSetting("step2_description")}
                  onBlur={(e) => handleUpdateSetting("step2_description", e.target.value)}
                  placeholder="Browse our fleet and pick your ideal car."
                />
              </div>
            </div>
          </div>
          <div className="border-t pt-4 space-y-4">
            <p className="text-sm font-medium text-muted-foreground">Step 3</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="step3_title">Title</Label>
                <Input
                  id="step3_title"
                  defaultValue={getSetting("step3_title")}
                  onBlur={(e) => handleUpdateSetting("step3_title", e.target.value)}
                  placeholder="Enjoy Your Ride"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="step3_description">Description</Label>
                <Input
                  id="step3_description"
                  defaultValue={getSetting("step3_description")}
                  onBlur={(e) => handleUpdateSetting("step3_description", e.target.value)}
                  placeholder="Pick up your car and hit the road!"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Why Choose Us Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Megaphone className="h-5 w-5" />
            Why Choose Us Section
          </CardTitle>
          <CardDescription>Customize the section that highlights your unique selling points.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="why_us_badge">Section Badge</Label>
            <Input
              id="why_us_badge"
              defaultValue={getSetting("why_us_badge")}
              onBlur={(e) => handleUpdateSetting("why_us_badge", e.target.value)}
              placeholder="Why Us"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="why_us_title">Section Title</Label>
            <Input
              id="why_us_title"
              defaultValue={getSetting("why_us_title")}
              onBlur={(e) => handleUpdateSetting("why_us_title", e.target.value)}
              placeholder="Why Choose Suave Carrental?"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="why_us_description">Section Description</Label>
            <Textarea
              id="why_us_description"
              defaultValue={getSetting("why_us_description")}
              onBlur={(e) => handleUpdateSetting("why_us_description", e.target.value)}
              placeholder="We go above and beyond to ensure your rental experience is seamless and memorable."
              className="min-h-[60px]"
            />
          </div>
        </CardContent>
      </Card>

      {/* About Us Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            About Us Section
          </CardTitle>
          <CardDescription>Add an optional section to tell customers about your company.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Enable About Us Section</Label>
              <p className="text-xs text-muted-foreground">Show an about section on your homepage</p>
            </div>
            <Switch
              checked={getSetting("about_us_enabled") === "true"}
              onCheckedChange={(checked) => handleUpdateSetting("about_us_enabled", checked ? "true" : "false")}
            />
          </div>
          {getSetting("about_us_enabled") === "true" && (
            <>
              <div className="space-y-2">
                <Label htmlFor="about_us_title">Section Title</Label>
                <Input
                  id="about_us_title"
                  defaultValue={getSetting("about_us_title")}
                  onBlur={(e) => handleUpdateSetting("about_us_title", e.target.value)}
                  placeholder="About Us"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="about_us_text">About Text</Label>
                <Textarea
                  id="about_us_text"
                  defaultValue={getSetting("about_us_text")}
                  onBlur={(e) => handleUpdateSetting("about_us_text", e.target.value)}
                  placeholder="Tell your customers about your company, your mission, and what makes you stand out..."
                  className="min-h-[120px]"
                />
              </div>
              <div className="space-y-2">
                <Label>About Image (optional)</Label>
                <div className="flex items-center gap-4">
                  {getSetting("about_us_image") ? (
                    <div className="relative">
                      <img
                        src={getSetting("about_us_image")}
                        alt="About us"
                        className="h-24 w-36 object-cover border rounded-lg"
                      />
                      <Button
                        variant="destructive"
                        size="icon"
                        className="absolute -top-2 -right-2 h-6 w-6"
                        onClick={() => handleUpdateSetting("about_us_image", "")}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ) : (
                    <div className="h-24 w-36 border-2 border-dashed rounded-lg flex items-center justify-center text-muted-foreground">
                      <Image className="h-6 w-6" />
                    </div>
                  )}
                  <div>
                    <input
                      type="file"
                      ref={aboutImageInputRef}
                      accept="image/*"
                      onChange={async (event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        if (!file.type.startsWith("image/")) { toast.error(t("settings.invalidFileType")); return; }
                        if (file.size > 5 * 1024 * 1024) { toast.error(t("settings.fileTooLarge")); return; }
                        setUploadingAboutImage(true);
                        try {
                          const fileExt = file.name.split(".").pop();
                          const fileName = `about-${Date.now()}.${fileExt}`;
                          const { error: uploadError } = await supabase.storage.from("website-assets").upload(fileName, file, { upsert: true });
                          if (uploadError) throw uploadError;
                          const { data: { publicUrl } } = supabase.storage.from("website-assets").getPublicUrl(fileName);
                          await updateSetting.mutateAsync({ key: "about_us_image", value: publicUrl, is_public: true });
                          toast.success(t("common.saved"));
                        } catch (error) {
                          console.error("Upload error:", error);
                          toast.error(t("settings.uploadError"));
                        } finally {
                          setUploadingAboutImage(false);
                          if (aboutImageInputRef.current) aboutImageInputRef.current.value = "";
                        }
                      }}
                      className="hidden"
                    />
                    <Button
                      variant="outline"
                      onClick={() => aboutImageInputRef.current?.click()}
                      disabled={uploadingAboutImage}
                    >
                      {uploadingAboutImage ? "Uploading..." : "Upload Image"}
                    </Button>
                    <p className="text-xs text-muted-foreground mt-1">Max 5MB. Recommended landscape format.</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* CTA Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            Call to Action Section
          </CardTitle>
          <CardDescription>The bottom banner that encourages visitors to take action.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="cta_title">CTA Title</Label>
            <Input
              id="cta_title"
              defaultValue={getSetting("cta_title")}
              onBlur={(e) => handleUpdateSetting("cta_title", e.target.value)}
              placeholder="Ready for Your Next Adventure?"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cta_description">CTA Description</Label>
            <Textarea
              id="cta_description"
              defaultValue={getSetting("cta_description")}
              onBlur={(e) => handleUpdateSetting("cta_description", e.target.value)}
              placeholder="Book your perfect vehicle today and enjoy competitive rates with exceptional service."
              className="min-h-[60px]"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cta_button_text">Button Text</Label>
            <Input
              id="cta_button_text"
              defaultValue={getSetting("cta_button_text")}
              onBlur={(e) => handleUpdateSetting("cta_button_text", e.target.value)}
              placeholder="Browse Vehicles"
            />
          </div>
        </CardContent>
      </Card>

      {/* Footer Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Footer Content
          </CardTitle>
          <CardDescription>Customize the text displayed in the website footer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="footer_tagline">Footer Tagline</Label>
            <Textarea
              id="footer_tagline"
              defaultValue={getSetting("footer_tagline")}
              onBlur={(e) => handleUpdateSetting("footer_tagline", e.target.value)}
              placeholder="Premium car rental services with a curated selection of vehicles for every journey."
              className="min-h-[60px]"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="footer_copyright">Copyright Text</Label>
            <Input
              id="footer_copyright"
              defaultValue={getSetting("footer_copyright")}
              onBlur={(e) => handleUpdateSetting("footer_copyright", e.target.value)}
              placeholder="© 2025 Suave Carrental. All rights reserved."
            />
            <p className="text-xs text-muted-foreground">Leave empty to use the default format with current year.</p>
          </div>
        </CardContent>
      </Card>

      {/* Website Terms & Conditions */}
      <WebsiteTermsCard getSetting={getSetting} handleUpdateSetting={handleUpdateSetting} settings={settings} updateSetting={updateSetting} />

      {/* SEO & Meta */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Type className="h-5 w-5" />
            SEO & Meta
          </CardTitle>
          <CardDescription>Optimize your website for search engines.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="seo_title">Page Title</Label>
            <Input
              id="seo_title"
              defaultValue={getSetting("seo_title")}
              onBlur={(e) => handleUpdateSetting("seo_title", e.target.value)}
              placeholder="Suave Carrental - Premium Car Rental"
            />
            <p className="text-xs text-muted-foreground">Shown in browser tabs and search results. Max 60 characters.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="seo_description">Meta Description</Label>
            <Textarea
              id="seo_description"
              defaultValue={getSetting("seo_description")}
              onBlur={(e) => handleUpdateSetting("seo_description", e.target.value)}
              placeholder="Rent premium vehicles at competitive rates. Easy online booking, comprehensive insurance, and 24/7 support."
              className="min-h-[80px]"
            />
            <p className="text-xs text-muted-foreground">Shown in search results. Max 160 characters.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="seo_keywords">Keywords</Label>
            <Input
              id="seo_keywords"
              defaultValue={getSetting("seo_keywords")}
              onBlur={(e) => handleUpdateSetting("seo_keywords", e.target.value)}
              placeholder="car rental, vehicle hire, rent a car, premium cars"
            />
            <p className="text-xs text-muted-foreground">Comma-separated keywords for search engines.</p>
          </div>
        </CardContent>
      </Card>

      {/* Social Media Links */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Social Media
          </CardTitle>
          <CardDescription>Add links to your social media profiles to display in the footer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="social_facebook">Facebook URL</Label>
              <Input
                id="social_facebook"
                type="url"
                defaultValue={getSetting("social_facebook")}
                onBlur={(e) => handleUpdateSetting("social_facebook", e.target.value)}
                placeholder="https://facebook.com/yourpage"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="social_instagram">Instagram URL</Label>
              <Input
                id="social_instagram"
                type="url"
                defaultValue={getSetting("social_instagram")}
                onBlur={(e) => handleUpdateSetting("social_instagram", e.target.value)}
                placeholder="https://instagram.com/yourpage"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="social_tiktok">TikTok URL</Label>
              <Input
                id="social_tiktok"
                type="url"
                defaultValue={getSetting("social_tiktok")}
                onBlur={(e) => handleUpdateSetting("social_tiktok", e.target.value)}
                placeholder="https://tiktok.com/@yourpage"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="social_google_maps">Google Maps URL</Label>
              <Input
                id="social_google_maps"
                type="url"
                defaultValue={getSetting("social_google_maps")}
                onBlur={(e) => handleUpdateSetting("social_google_maps", e.target.value)}
                placeholder="https://maps.google.com/?q=..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="social_linkedin">LinkedIn URL</Label>
              <Input
                id="social_linkedin"
                type="url"
                defaultValue={getSetting("social_linkedin")}
                onBlur={(e) => handleUpdateSetting("social_linkedin", e.target.value)}
                placeholder="https://linkedin.com/company/yourcompany"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Business Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Business Information
          </CardTitle>
          <CardDescription>Your company details shown on the website and in documents.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="business_name">Business Name</Label>
              <Input
                id="business_name"
                defaultValue={getSetting("business_name")}
                onBlur={(e) => handleUpdateSetting("business_name", e.target.value)}
                placeholder="Suave Carrental"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="business_slogan">Slogan / Tagline</Label>
              <Input
                id="business_slogan"
                defaultValue={getSetting("business_slogan")}
                onBlur={(e) => handleUpdateSetting("business_slogan", e.target.value)}
                placeholder="Your journey, our passion"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Contact Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="h-5 w-5" />
            Contact Information
          </CardTitle>
          <CardDescription>Contact details displayed throughout the website. Phone number is managed in General Settings → WhatsApp Number.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="business_email" className="flex items-center gap-2">
                <Mail className="h-4 w-4" />
                Email
              </Label>
              <Input
                id="business_email"
                type="email"
                defaultValue={getSetting("business_email")}
                onBlur={(e) => handleUpdateSetting("business_email", e.target.value)}
                placeholder="info@example.com"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="business_address" className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              Address
            </Label>
            <Input
              id="business_address"
              defaultValue={getSetting("business_address")}
              onBlur={(e) => handleUpdateSetting("business_address", e.target.value)}
              placeholder="123 Main Street, Amsterdam, Netherlands"
            />
          </div>
        </CardContent>
      </Card>

      {/* WhatsApp Button Toggle */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            WhatsApp Chat Button
          </CardTitle>
          <CardDescription>Show a floating WhatsApp button on your public website so customers can easily chat with you. The phone number is set in General Settings.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between max-w-sm">
            <div className="space-y-0.5">
              <Label>Show WhatsApp Button</Label>
              <p className="text-xs text-muted-foreground">Displays a floating chat button in the bottom-right corner.</p>
            </div>
            <Switch
              checked={getSetting("whatsapp_button_enabled") === "true"}
              onCheckedChange={(checked) => handleUpdateSetting("whatsapp_button_enabled", checked ? "true" : "false")}
            />
          </div>
        </CardContent>
      </Card>

      {/* Opening Hours */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Opening Hours
          </CardTitle>
          <CardDescription>Your business hours displayed on the website.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="opening_hours_weekdays">Mon - Fri</Label>
              <Input
                id="opening_hours_weekdays"
                defaultValue={getSetting("opening_hours_weekdays")}
                onBlur={(e) => handleUpdateSetting("opening_hours_weekdays", e.target.value)}
                placeholder="9:00 - 18:00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="opening_hours_saturday">Saturday</Label>
              <Input
                id="opening_hours_saturday"
                defaultValue={getSetting("opening_hours_saturday")}
                onBlur={(e) => handleUpdateSetting("opening_hours_saturday", e.target.value)}
                placeholder="10:00 - 16:00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="opening_hours_sunday">Sunday</Label>
              <Input
                id="opening_hours_sunday"
                defaultValue={getSetting("opening_hours_sunday")}
                onBlur={(e) => handleUpdateSetting("opening_hours_sunday", e.target.value)}
                placeholder="Closed"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Terms & Conditions Page */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Terms & Conditions Page
          </CardTitle>
          <CardDescription>Customize the content of your terms and conditions page.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="terms_page_title">Page Title</Label>
            <Input
              id="terms_page_title"
              defaultValue={getSetting("terms_page_title")}
              onBlur={(e) => handleUpdateSetting("terms_page_title", e.target.value)}
              placeholder="Terms & Conditions"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="terms_page_content">Content</Label>
            <Textarea
              id="terms_page_content"
              defaultValue={getSetting("terms_page_content")}
              onBlur={(e) => handleUpdateSetting("terms_page_content", e.target.value)}
              placeholder="Enter your terms and conditions here..."
              className="min-h-[200px]"
            />
            <p className="text-xs text-muted-foreground">You can use plain text. Each paragraph will be displayed separately.</p>
          </div>
        </CardContent>
      </Card>

      </>)}
    </div>
  );
}

// Live preview mock for widget styling
function WidgetPreview({ primaryColor, secondaryColor, textColor, borderRadius, fontFamily, buttonStyle, t }: {
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  borderRadius: number;
  fontFamily: string;
  buttonStyle: string;
  t: (key: string) => string;
}) {
  const fontStack = fontFamily === "system"
    ? "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    : `'${fontFamily}', sans-serif`;

  const btnRadius = buttonStyle === "pill" ? "9999px" : buttonStyle === "square" ? "4px" : `${borderRadius}px`;

  return (
    <div
      className="border rounded-lg p-6 space-y-4"
      style={{ backgroundColor: secondaryColor, fontFamily: fontStack, color: textColor }}
    >
      {/* Mock vehicle card */}
      <div
        className="bg-white overflow-hidden shadow-sm"
        style={{ borderRadius: `${borderRadius}px` }}
      >
        <div className="h-24 bg-gradient-to-r from-slate-200 to-slate-300" />
        <div className="p-3 space-y-2">
          <div className="font-bold text-sm" style={{ color: textColor }}>Toyota Corolla</div>
          <div className="flex gap-2">
            <span className="text-xs px-2 py-0.5 rounded" style={{ backgroundColor: secondaryColor, color: textColor }}>👤 5 seats</span>
            <span className="text-xs px-2 py-0.5 rounded" style={{ backgroundColor: secondaryColor, color: textColor }}>⚙️ Automatic</span>
          </div>
          <div className="text-lg font-extrabold" style={{ color: primaryColor }}>€75.00 <span className="text-xs font-normal" style={{ color: textColor, opacity: 0.6 }}>/ day</span></div>
          <button
            className="w-full py-2 text-white text-sm font-semibold transition-opacity hover:opacity-90"
            style={{ backgroundColor: primaryColor, borderRadius: btnRadius, border: "none" }}
          >
            {t("settings.widgetPreviewBookNow")}
          </button>
        </div>
      </div>

      {/* Mock search bar */}
      <div
        className="bg-white p-3 flex items-center gap-2 flex-wrap shadow-sm"
        style={{ borderRadius: `${borderRadius}px` }}
      >
        <div className="flex-1 min-w-[100px] h-8 rounded" style={{ backgroundColor: secondaryColor, border: `1.5px solid ${primaryColor}30` }} />
        <div className="flex-1 min-w-[100px] h-8 rounded" style={{ backgroundColor: secondaryColor, border: `1.5px solid ${primaryColor}30` }} />
        <button
          className="px-4 py-1.5 text-white text-sm font-semibold"
          style={{ backgroundColor: primaryColor, borderRadius: btnRadius, border: "none" }}
        >
          🔍 {t("settings.widgetPreviewSearchCars")}
        </button>
      </div>
    </div>
  );
}

function WebsiteTermsCard({ 
  getSetting, 
  handleUpdateSetting, 
  settings,
  updateSetting 
}: { 
  getSetting: (key: string) => string; 
  handleUpdateSetting: (key: string, value: string) => Promise<void>;
  settings: { key: string; value: string }[];
  updateSetting: { mutateAsync: (args: { key: string; value: string; is_public?: boolean }) => Promise<unknown>; isPending: boolean };
}) {
  const { t } = useTranslation();
  const source = getSetting("website_terms_source") || "contract";
  const contractTemplate = getSetting("contract_template");
  const [termsContent, setTermsContent] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [savedContent, setSavedContent] = useState("");

  useEffect(() => {
    const websiteTerms = getSetting("website_terms");
    const content = websiteTerms || contractTemplate || "";
    setTermsContent(content);
    setSavedContent(content);
  }, [settings]);

  const handleSourceChange = async (newSource: string) => {
    await handleUpdateSetting("website_terms_source", newSource);
    if (newSource === "contract" && contractTemplate) {
      // Sync from contract template
      try {
        await updateSetting.mutateAsync({ key: "website_terms", value: contractTemplate, is_public: true });
        setTermsContent(contractTemplate);
        setSavedContent(contractTemplate);
        setHasUnsavedChanges(false);
        toast.success("Terms synced from contract template");
      } catch {
        toast.error("Failed to sync terms");
      }
    }
  };

  const handleSyncNow = async () => {
    if (contractTemplate) {
      try {
        await updateSetting.mutateAsync({ key: "website_terms", value: contractTemplate, is_public: true });
        setTermsContent(contractTemplate);
        setSavedContent(contractTemplate);
        setHasUnsavedChanges(false);
        toast.success("Terms synced from contract template");
      } catch {
        toast.error("Failed to sync terms");
      }
    }
  };

  const handleTermsChange = (value: string) => {
    setTermsContent(value);
    setHasUnsavedChanges(value !== savedContent);
  };

  const handleSave = async () => {
    try {
      await updateSetting.mutateAsync({ key: "website_terms", value: termsContent, is_public: true });
      setSavedContent(termsContent);
      setHasUnsavedChanges(false);
      toast.success(t("common.saved"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Website Terms & Conditions
            </CardTitle>
            <CardDescription>
              These terms are displayed on the public Terms & Conditions page of your website.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            {source === "contract" && (
              <Button variant="outline" size="sm" onClick={handleSyncNow}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Sync from Contract
              </Button>
            )}
            {source === "custom" && (
              <Button 
                variant={hasUnsavedChanges ? "default" : "outline"} 
                size="sm" 
                onClick={handleSave}
                disabled={!hasUnsavedChanges || updateSetting.isPending}
              >
                <Save className="mr-2 h-4 w-4" />
                {updateSetting.isPending ? "Saving..." : hasUnsavedChanges ? "Save Changes" : "Saved"}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <RadioGroup
          value={source}
          onValueChange={handleSourceChange}
          className="grid gap-3 sm:grid-cols-2"
        >
          <Label
            htmlFor="terms-contract"
            className={`flex flex-col gap-1 rounded-lg border-2 p-4 cursor-pointer transition-colors ${
              source === "contract" ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"
            }`}
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem value="contract" id="terms-contract" />
              <span className="font-medium">Same as Contract</span>
            </div>
            <p className="text-sm text-muted-foreground pl-6">
              Use the same terms from Settings → Contract Template. Click "Sync from Contract" to pull the latest changes.
            </p>
          </Label>
          <Label
            htmlFor="terms-custom"
            className={`flex flex-col gap-1 rounded-lg border-2 p-4 cursor-pointer transition-colors ${
              source === "custom" ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"
            }`}
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem value="custom" id="terms-custom" />
              <span className="font-medium">Custom Website Terms</span>
            </div>
            <p className="text-sm text-muted-foreground pl-6">
              Write separate terms specifically for your public website, independent of the contract.
            </p>
          </Label>
        </RadioGroup>

        {source === "contract" && (
          <div className="rounded-lg border bg-muted/50 p-4">
            <p className="text-sm text-muted-foreground mb-2">
              Currently showing terms from your Contract Template. Edit them in Settings → Contract Template, then click "Sync from Contract" to update the website.
            </p>
            {termsContent && (
              <div 
                className="prose prose-sm max-w-none text-muted-foreground [&_h1]:text-foreground [&_h2]:text-foreground [&_h3]:text-foreground [&_strong]:text-foreground max-h-[200px] overflow-y-auto"
                dangerouslySetInnerHTML={{ __html: termsContent }}
              />
            )}
          </div>
        )}

        {source === "custom" && (
          <RichTextEditor
            content={termsContent}
            onChange={handleTermsChange}
          />
        )}
      </CardContent>
    </Card>
  );
}
