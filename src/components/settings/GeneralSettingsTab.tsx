import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useBusinessSettings, useUpdateBusinessSetting } from "@/hooks/use-settings";
import { languages } from "@/i18n/config";
import { toast } from "sonner";
import { Loader2, Percent, Banknote, Globe, Coins, MessageCircle, Upload, X, ImageIcon, Clock, Fuel, CalendarIcon, MapPin, Star, FileText } from "lucide-react";
import { PhoneInput } from "@/components/ui/phone-input";
import { SUPPORTED_CURRENCIES, formatCurrencySimple } from "@/hooks/use-currency";
import { EmailSettingsCard } from "./EmailSettingsCard";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export function GeneralSettingsTab() {
  const { t, i18n } = useTranslation();
  const { data: settings, isLoading } = useBusinessSettings();
  const { tenantId } = useTenant();
  const updateSetting = useUpdateBusinessSetting();
  const [taxRate, setTaxRate] = useState("");
  const [ratesIncludeTax, setRatesIncludeTax] = useState(false);
  const [depositEnabled, setDepositEnabled] = useState(true);
  const [depositAmount, setDepositAmount] = useState("300");
  const [currency, setCurrency] = useState("EUR");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [logoUploading, setLogoUploading] = useState(false);
  const [modificationCutoff, setModificationCutoff] = useState("24");
  const [downpaymentEnabled, setDownpaymentEnabled] = useState(false);
  const [downpaymentBankAccount, setDownpaymentBankAccount] = useState("");
  const [downpaymentBankName, setDownpaymentBankName] = useState("");
  const [downpaymentBicSwift, setDownpaymentBicSwift] = useState("");
  const [downpaymentBankHolder, setDownpaymentBankHolder] = useState("");
  const [downpaymentAmount, setDownpaymentAmount] = useState("");
  const [fuelPricePerEighth, setFuelPricePerEighth] = useState("");
  const [exchangeRates, setExchangeRates] = useState<Record<string, string>>({});
  const [dualCurrencyEnabled, setDualCurrencyEnabled] = useState(false);
  const [dualCurrencyCode, setDualCurrencyCode] = useState("");
  const [gracePeriodHours, setGracePeriodHours] = useState("0");
  const [operationalBufferHours, setOperationalBufferHours] = useState("0");
  const [minReservationDays, setMinReservationDays] = useState("1");
  const [openingHoursWeekdays, setOpeningHoursWeekdays] = useState("8:00 - 17:00");
  const [openingHoursSaturday, setOpeningHoursSaturday] = useState("8:00 - 17:00");
  const [openingHoursSunday, setOpeningHoursSunday] = useState("Closed");
  const [businessAddress, setBusinessAddress] = useState("");
  const [googleReviewLink, setGoogleReviewLink] = useState("");
  const [documentModeMerged, setDocumentModeMerged] = useState(false);
  const [kvkNumber, setKvkNumber] = useState("");
  const [cribNumber, setCribNumber] = useState("");
  const [minimumAge, setMinimumAge] = useState("");
  const [licenseRequired, setLicenseRequired] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Track initial values to avoid saving on first render
  const initializedRef = useRef(false);

  useEffect(() => {
    const taxSetting = settings?.find((s) => s.key === "tax_rate");
    if (taxSetting) setTaxRate(taxSetting.value);
    const ratesInclSetting = settings?.find((s) => s.key === "rates_include_tax");
    if (ratesInclSetting) setRatesIncludeTax(ratesInclSetting.value === "true");
    
    const depositEnabledSetting = settings?.find((s) => s.key === "deposit_enabled");
    if (depositEnabledSetting) setDepositEnabled(depositEnabledSetting.value === "true");
    
    const depositAmountSetting = settings?.find((s) => s.key === "deposit_amount");
    if (depositAmountSetting) setDepositAmount(depositAmountSetting.value);

    const currencySetting = settings?.find((s) => s.key === "currency");
    if (currencySetting) setCurrency(currencySetting.value);

    const whatsappSetting = settings?.find((s) => s.key === "whatsapp_number");
    if (whatsappSetting) setWhatsappNumber(whatsappSetting.value);

    const logoSetting = settings?.find((s) => s.key === "website_logo_url");
    if (logoSetting) setLogoUrl(logoSetting.value);

    const cutoffSetting = settings?.find((s) => s.key === "modification_cutoff_hours");
    if (cutoffSetting) setModificationCutoff(cutoffSetting.value);

    const dpEnabledSetting = settings?.find((s) => s.key === "downpayment_enabled");
    if (dpEnabledSetting) setDownpaymentEnabled(dpEnabledSetting.value === "true");
    const dpBankSetting = settings?.find((s) => s.key === "downpayment_bank_account");
    if (dpBankSetting) setDownpaymentBankAccount(dpBankSetting.value);
    const dpBankNameSetting = settings?.find((s) => s.key === "downpayment_bank_name");
    if (dpBankNameSetting) setDownpaymentBankName(dpBankNameSetting.value);
    const dpBicSetting = settings?.find((s) => s.key === "downpayment_bic_swift");
    if (dpBicSetting) setDownpaymentBicSwift(dpBicSetting.value);
    const dpHolderSetting = settings?.find((s) => s.key === "downpayment_bank_holder");
    if (dpHolderSetting) setDownpaymentBankHolder(dpHolderSetting.value);
    const dpAmountSetting = settings?.find((s) => s.key === "downpayment_amount");
    if (dpAmountSetting) setDownpaymentAmount(dpAmountSetting.value);

    const fuelPriceSetting = settings?.find((s) => s.key === "fuel_price_per_eighth");
    if (fuelPriceSetting) setFuelPricePerEighth(fuelPriceSetting.value);

    const rates: Record<string, string> = {};
    SUPPORTED_CURRENCIES.forEach((c) => {
      const rateSetting = settings?.find((s) => s.key === `exchange_rate_${c.code}`);
      if (rateSetting) rates[c.code] = rateSetting.value;
    });
    setExchangeRates(rates);

    const dcEnabled = settings?.find((s) => s.key === "dual_currency_enabled");
    if (dcEnabled) setDualCurrencyEnabled(dcEnabled.value === "true");
    const dcCode = settings?.find((s) => s.key === "dual_currency_code");
    if (dcCode) setDualCurrencyCode(dcCode.value);

    const gracePeriodSetting = settings?.find((s) => s.key === "grace_period_hours");
    if (gracePeriodSetting) setGracePeriodHours(gracePeriodSetting.value);

    const bufferSetting = settings?.find((s) => s.key === "operational_buffer_hours");
    if (bufferSetting) setOperationalBufferHours(bufferSetting.value);

    const minResDaysSetting = settings?.find((s) => s.key === "min_reservation_days");
    if (minResDaysSetting) setMinReservationDays(minResDaysSetting.value);

    const ohWeekdays = settings?.find((s) => s.key === "opening_hours_weekdays");
    if (ohWeekdays) setOpeningHoursWeekdays(ohWeekdays.value);
    const ohSaturday = settings?.find((s) => s.key === "opening_hours_saturday");
    if (ohSaturday) setOpeningHoursSaturday(ohSaturday.value);
    const ohSunday = settings?.find((s) => s.key === "opening_hours_sunday");
    if (ohSunday) setOpeningHoursSunday(ohSunday.value);

    const addressSetting = settings?.find((s) => s.key === "business_address");
    if (addressSetting) setBusinessAddress(addressSetting.value);

    const googleReviewSetting = settings?.find((s) => s.key === "google_review_link");
    if (googleReviewSetting) setGoogleReviewLink(googleReviewSetting.value);

    const docModeSetting = settings?.find((s) => s.key === "document_mode");
    if (docModeSetting) setDocumentModeMerged(docModeSetting.value === "merged");

    const kvkSetting = settings?.find((s) => s.key === "company_kvk");
    if (kvkSetting) setKvkNumber(kvkSetting.value);
    const cribSetting = settings?.find((s) => s.key === "company_crib");
    if (cribSetting) setCribNumber(cribSetting.value);

    const minAgeSetting = settings?.find((s) => s.key === "minimum_age");
    if (minAgeSetting) setMinimumAge(minAgeSetting.value);

    const licenseReqSetting = settings?.find((s) => s.key === "license_required");
    if (licenseReqSetting) setLicenseRequired(licenseReqSetting.value === "true");

    const langSetting = settings?.find((s) => s.key === "website_language");
    if (langSetting?.value && langSetting.value !== i18n.language) {
      i18n.changeLanguage(langSetting.value);
    }

    initializedRef.current = true;
  }, [settings]);

  const autoSave = useCallback(async (key: string, value: string, options?: { is_public?: boolean }) => {
    try {
      await updateSetting.mutateAsync({ key, value, ...options });
      toast.success(t("settings.saved"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
    }
  }, [updateSetting, t]);

  const handleLanguageChange = (langCode: string) => {
    i18n.changeLanguage(langCode);
    autoSave("website_language", langCode, { is_public: true });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error(t("settings.invalidFileType"));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("settings.fileTooLarge"));
      return;
    }

    setLogoUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const fileName = `logo-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("website-assets")
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from("website-assets")
        .getPublicUrl(fileName);

      const publicUrl = urlData.publicUrl;
      await updateSetting.mutateAsync({ key: "website_logo_url", value: publicUrl });
      // Best-effort sync to tenants table for legacy consumers (may fail for non-owner staff due to RLS)
      if (tenantId) {
        try {
          await supabase.from("tenants").update({ logo_url: publicUrl }).eq("id", tenantId);
        } catch {
          // Non-critical — edge functions now prefer website_logo_url from business_settings
        }
      }
      setLogoUrl(publicUrl);
      toast.success(t("settings.logoUploaded"));
    } catch (error) {
      console.error("Logo upload error:", error);
      toast.error(t("settings.uploadError"));
    } finally {
      setLogoUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveLogo = async () => {
    try {
      await updateSetting.mutateAsync({ key: "website_logo_url", value: "" });
      if (tenantId) {
        await supabase.from("tenants").update({ logo_url: null }).eq("id", tenantId);
      }
      setLogoUrl("");
      toast.success(t("settings.logoRemoved"));
    } catch (error) {
      toast.error(t("settings.uploadError"));
    }
  };


  const handleToggleDeposit = async (enabled: boolean) => {
    setDepositEnabled(enabled);
    try {
      await updateSetting.mutateAsync({ key: "deposit_enabled", value: enabled.toString() });
      toast.success(enabled ? t("settings.depositEnabled") : t("settings.depositDisabled"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
      setDepositEnabled(!enabled);
    }
  };

  const handleCurrencyChange = async (newCurrency: string) => {
    const previousCurrency = currency;
    setCurrency(newCurrency);
    try {
      await updateSetting.mutateAsync({ key: "currency", value: newCurrency, is_public: true });
      toast.success(t("settings.saved"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
      setCurrency(previousCurrency);
    }
  };

  // Auto-save handlers for blur events
  const handleTaxRateBlur = () => {
    const rate = parseFloat(taxRate);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      toast.error(t("settings.taxRateInvalid"));
      return;
    }
    autoSave("tax_rate", taxRate);
  };

  const handleDepositAmountBlur = () => {
    const amount = parseFloat(depositAmount);
    if (isNaN(amount) || amount < 0) {
      toast.error(t("settings.depositAmountInvalid"));
      return;
    }
    autoSave("deposit_amount", depositAmount);
  };

  const handleExchangeRateBlur = (currCode: string) => {
    const val = exchangeRates[currCode];
    if (!val || isNaN(parseFloat(val)) || parseFloat(val) <= 0) return;
    autoSave(`exchange_rate_${currCode}`, val, { is_public: true });
  };

  const handleWhatsappBlur = () => {
    if (whatsappNumber) autoSave("whatsapp_number", whatsappNumber, { is_public: true });
  };

  const handleDownpaymentFieldBlur = (key: string, value: string) => {
    if (key === "downpayment_amount") {
      const amount = parseFloat(value);
      if (isNaN(amount) || amount < 0) {
        toast.error(t("settings.downpaymentAmountInvalid"));
        return;
      }
    }
    if (value) autoSave(key, value);
  };

  const handleFuelPriceBlur = () => {
    const price = parseFloat(fuelPricePerEighth);
    if (isNaN(price) || price < 0) {
      toast.error(t("settings.fuelPriceInvalid", "Please enter a valid fuel price"));
      return;
    }
    autoSave("fuel_price_per_eighth", fuelPricePerEighth);
  };

  const handleModificationCutoffBlur = () => {
    const hours = parseInt(modificationCutoff);
    if (isNaN(hours) || hours < 0) {
      toast.error(t("settings.cutoffInvalid"));
      return;
    }
    autoSave("modification_cutoff_hours", modificationCutoff);
  };

  const handleGracePeriodBlur = () => {
    const hours = parseFloat(gracePeriodHours);
    if (isNaN(hours) || hours < 0) {
      toast.error(t("settings.gracePeriodInvalid", "Please enter a valid grace period"));
      return;
    }
    autoSave("grace_period_hours", gracePeriodHours);
  };

  const handleOperationalBufferBlur = () => {
    const hours = parseFloat(operationalBufferHours);
    if (isNaN(hours) || hours < 0 || hours > 48) {
      toast.error(t("settings.operationalBufferInvalid", "Please enter a valid buffer time (0-48 hours)"));
      return;
    }
    autoSave("operational_buffer_hours", operationalBufferHours);
  };

  const handleMinReservationDaysBlur = () => {
    const days = parseInt(minReservationDays);
    if (isNaN(days) || days < 0) {
      toast.error(t("settings.minReservationDaysInvalid", "Please enter 0 or more days"));
      return;
    }
    autoSave("min_reservation_days", minReservationDays, { is_public: true });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Logo Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5" />
            {t("settings.companyLogo")}
          </CardTitle>
          <CardDescription>
            {t("settings.companyLogoDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4 max-w-sm">
            {logoUrl ? (
              <div className="space-y-3">
                <div className="relative inline-block border rounded-xl p-4" style={{
                  backgroundImage: "repeating-conic-gradient(hsl(var(--muted)) 0% 25%, transparent 0% 50%)",
                  backgroundSize: "16px 16px",
                }}>
                  <img
                    src={logoUrl}
                    alt="Company logo"
                    className="h-16 w-auto max-w-[240px] object-contain"
                  />
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute -top-2 -right-2 h-7 w-7 rounded-full"
                    onClick={handleRemoveLogo}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">{t("settings.removeLogoHint")}</p>
              </div>
            ) : (
              <div
                className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/30 transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm font-medium">{t("settings.clickToUploadLogo")}</p>
                <p className="text-xs text-muted-foreground mt-1">PNG with transparent background recommended</p>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/svg+xml,image/webp"
              className="hidden"
              onChange={handleLogoUpload}
            />
            {logoUrl && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={logoUploading}
              >
                {logoUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Upload className="h-4 w-4 mr-2" />
                )}
                {t("settings.replaceLogo")}
              </Button>
            )}
            <p className="text-xs text-muted-foreground">PNG with transparent background recommended for best results on documents and website.</p>
          </div>
        </CardContent>
      </Card>

      {/* Business Address */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5" />
            {t("settings.businessAddress", "Business Address")}
          </CardTitle>
          <CardDescription>
            {t("settings.businessAddressDescription", "Your business address will be shown in the footer of the client-facing website.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="business-address">{t("settings.addressAndNumber", "Address + Number")}</Label>
              <Input
                id="business-address"
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                onBlur={() => {
                  if (businessAddress !== undefined) autoSave("business_address", businessAddress, { is_public: true });
                }}
                placeholder="123 Main Street"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KVK & CRIB Number */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {t("settings.registrationNumbers", "Registration Numbers")}
          </CardTitle>
          <CardDescription>
            {t("settings.registrationNumbersDescription", "These numbers will appear in the header of all invoice PDFs.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="kvk-number">KVK</Label>
              <Input
                id="kvk-number"
                value={kvkNumber}
                onChange={(e) => setKvkNumber(e.target.value)}
                onBlur={() => autoSave("company_kvk", kvkNumber)}
                placeholder={t("settings.kvkPlaceholder", "e.g. 12345678")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crib-number">{t("settings.cribNumber", "CRIB Number")}</Label>
              <Input
                id="crib-number"
                value={cribNumber}
                onChange={(e) => setCribNumber(e.target.value)}
                onBlur={() => autoSave("company_crib", cribNumber)}
                placeholder={t("settings.cribPlaceholder", "e.g. 987654")}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Rental Requirements */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            {t("settings.rentalRequirements", "Rental Requirements")}
          </CardTitle>
          <CardDescription>
            {t("settings.rentalRequirementsDescription", "Set age and other requirements for rentals.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="minimum-age">{t("settings.minimumDriverAge", "Minimum driver age")}</Label>
              <Input
                id="minimum-age"
                type="number"
                min="0"
                max="99"
                value={minimumAge}
                onChange={(e) => setMinimumAge(e.target.value)}
                onBlur={() => {
                  const val = minimumAge.trim();
                  if (val && (isNaN(parseInt(val)) || parseInt(val) < 0)) {
                    toast.error(t("settings.minimumAgeInvalid", "Please enter a valid age"));
                    return;
                  }
                  autoSave("minimum_age", val, { is_public: true });
                }}
                placeholder={t("settings.minimumAgePlaceholder", "e.g. 21")}
              />
              <p className="text-xs text-muted-foreground">
                {t("settings.minimumAgeHelper", "Leave empty to disable age verification. Customers will need to provide their date of birth during booking.")}
              </p>
            </div>
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="license-required">{t("settings.licenseRequired", "Require driver's license")}</Label>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.licenseRequiredHelper", "When enabled, license number and expiry date are mandatory for all bookings.")}
                  </p>
                </div>
                <Switch
                  id="license-required"
                  checked={licenseRequired}
                  onCheckedChange={async (checked) => {
                    setLicenseRequired(checked);
                    try {
                      await updateSetting.mutateAsync({ key: "license_required", value: checked.toString() });
                      toast.success(t("settings.saved"));
                    } catch {
                      toast.error(t("settings.saveFailed"));
                      setLicenseRequired(!checked);
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Language Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            {t("settings.language")}
          </CardTitle>
          <CardDescription>
            {t("settings.languageDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="max-w-sm">
            <Select value={i18n.language} onValueChange={handleLanguageChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {languages.map((lang) => (
                  <SelectItem key={lang.code} value={lang.code}>
                    <span className="flex items-center gap-2">
                      <span>{lang.flag}</span>
                      <span>{lang.name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Currency Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="h-5 w-5" />
            {t("settings.currency")}
          </CardTitle>
          <CardDescription>
            {t("settings.currencyDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="max-w-sm">
            <Label>{t("settings.baseCurrency", "Base Currency")}</Label>
            <Select value={currency} onValueChange={handleCurrencyChange}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_CURRENCIES.map((curr) => (
                  <SelectItem key={curr.code} value={curr.code}>
                    <span className="flex items-center gap-2">
                      <span className="font-mono">{curr.symbol}</span>
                      <span>{curr.code} - {curr.name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground mt-2">
              {t("settings.currencyPreview")}: {formatCurrencySimple(100, currency)}
            </p>
          </div>

          {/* Exchange Rates */}
          <div className="space-y-3">
            <Label className="text-base font-medium">{t("settings.exchangeRates", "Exchange Rates")}</Label>
            <p className="text-sm text-muted-foreground">
              {t("settings.exchangeRatesDescription", "Set conversion rates from your base currency to other currencies. Customers can switch currencies on your website.")}
            </p>
            <div className="grid gap-3 max-w-sm">
              {SUPPORTED_CURRENCIES.filter((c) => c.code !== currency).map((targetCurr) => (
                <div key={targetCurr.code} className="space-y-1">
                  <Label htmlFor={`rate-${targetCurr.code}`} className="text-sm">
                    1 {currency} = ? {targetCurr.code} ({targetCurr.symbol})
                  </Label>
                  <Input
                    id={`rate-${targetCurr.code}`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={exchangeRates[targetCurr.code] || ""}
                    onChange={(e) =>
                      setExchangeRates((prev) => ({ ...prev, [targetCurr.code]: e.target.value }))
                    }
                    onBlur={() => handleExchangeRateBlur(targetCurr.code)}
                    placeholder="0.00"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Dual Currency Display */}
          <div className="space-y-3 border-t pt-4">
            <div className="flex items-center justify-between max-w-sm">
              <div>
                <Label className="text-base font-medium">{t("settings.dualCurrency", "Dual Currency Display")}</Label>
                <p className="text-sm text-muted-foreground">
                  {t("settings.dualCurrencyDescription", "Show a secondary currency alongside your base currency in the dashboard, invoices, and emails.")}
                </p>
              </div>
              <Switch
                checked={dualCurrencyEnabled}
                onCheckedChange={async (enabled) => {
                  setDualCurrencyEnabled(enabled);
                  try {
                    await updateSetting.mutateAsync({ key: "dual_currency_enabled", value: enabled.toString() });
                    toast.success(t("settings.saved"));
                  } catch {
                    toast.error(t("settings.saveFailed"));
                    setDualCurrencyEnabled(!enabled);
                  }
                }}
              />
            </div>
            {dualCurrencyEnabled && (
              <div className="max-w-sm">
                <Label>{t("settings.secondaryCurrency", "Secondary Currency")}</Label>
                <Select
                  value={dualCurrencyCode}
                  onValueChange={async (code) => {
                    setDualCurrencyCode(code);
                    try {
                      await updateSetting.mutateAsync({ key: "dual_currency_code", value: code });
                      toast.success(t("settings.saved"));
                    } catch {
                      toast.error(t("settings.saveFailed"));
                    }
                  }}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder={t("settings.selectCurrency", "Select currency")} />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.filter((c) => c.code !== currency).map((curr) => (
                      <SelectItem key={curr.code} value={curr.code}>
                        <span className="flex items-center gap-2">
                          <span className="font-mono">{curr.symbol}</span>
                          <span>{curr.code} - {curr.name}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Tax Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Percent className="h-5 w-5" />
            {t("settings.taxRate")}
          </CardTitle>
          <CardDescription>
            {t("settings.taxRateDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="tax-rate">{t("settings.taxRate")} (%)</Label>
              <Input
                id="tax-rate"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                onBlur={handleTaxRateBlur}
                placeholder="0"
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="rates-include-tax">{t("settings.ratesIncludeTax", "Rates include tax")}</Label>
                <p className="text-sm text-muted-foreground">
                  {t("settings.ratesIncludeTaxDescription", "When enabled, your rates already include tax. Tax will be reverse-calculated from the total.")}
                </p>
              </div>
              <Switch
                id="rates-include-tax"
                checked={ratesIncludeTax}
                onCheckedChange={async (checked) => {
                  setRatesIncludeTax(checked);
                  try {
                    await updateSetting.mutateAsync({ key: "rates_include_tax", value: checked.toString() });
                    toast.success(t("settings.saved"));
                  } catch (error) {
                    toast.error(t("settings.saveFailed"));
                    setRatesIncludeTax(!checked);
                  }
                }}
              />
            </div>
          </div>

          {parseFloat(taxRate) > 0 && (
            <div className="p-4 bg-muted/50 rounded-lg">
              <p className="text-sm font-medium mb-2">{t("settings.preview")}:</p>
              {ratesIncludeTax ? (
                <div className="text-sm space-y-1">
                  <div className="flex justify-between max-w-xs">
                    <span className="text-muted-foreground">{t("common.total")} ({t("settings.ratesIncludeTax", "Rates include tax")}):</span>
                    <span>{formatCurrencySimple(100, currency)}</span>
                  </div>
                  <div className="flex justify-between max-w-xs">
                    <span className="text-muted-foreground">{t("common.tax")} ({taxRate}%):</span>
                    <span>{formatCurrencySimple(100 * parseFloat(taxRate) / (100 + parseFloat(taxRate)), currency)}</span>
                  </div>
                  <div className="flex justify-between max-w-xs font-medium pt-1 border-t">
                    <span>{t("common.subtotal")}:</span>
                    <span>{formatCurrencySimple(100 - (100 * parseFloat(taxRate) / (100 + parseFloat(taxRate))), currency)}</span>
                  </div>
                </div>
              ) : (
                <div className="text-sm space-y-1">
                  <div className="flex justify-between max-w-xs">
                    <span className="text-muted-foreground">{t("common.subtotal")}:</span>
                    <span>{formatCurrencySimple(100, currency)}</span>
                  </div>
                  <div className="flex justify-between max-w-xs">
                    <span className="text-muted-foreground">{t("common.tax")} ({taxRate}%):</span>
                    <span>{formatCurrencySimple(100 * parseFloat(taxRate) / 100, currency)}</span>
                  </div>
                  <div className="flex justify-between max-w-xs font-medium pt-1 border-t">
                    <span>{t("common.total")}:</span>
                    <span>{formatCurrencySimple(100 * (1 + parseFloat(taxRate) / 100), currency)}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Email Settings */}
      <EmailSettingsCard settings={settings} />

      {/* WhatsApp Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5" />
            {t("settings.whatsappNumber")}
          </CardTitle>
          <CardDescription>
            {t("settings.whatsappDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label>{t("settings.phoneNumber")}</Label>
              <PhoneInput
                value={whatsappNumber}
                onChange={(val) => {
                  setWhatsappNumber(val);
                }}
                placeholder="612345678"
              />
              <div className="pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleWhatsappBlur}
                  disabled={!whatsappNumber}
                >
                  {t("common.save", "Save")}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Deposit Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Banknote className="h-5 w-5" />
            {t("settings.securityDeposit")}
          </CardTitle>
          <CardDescription>
            {t("settings.securityDepositDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between max-w-sm">
            <Label htmlFor="deposit-toggle">{t("settings.requireDeposit")}</Label>
            <Switch
              id="deposit-toggle"
              checked={depositEnabled}
              onCheckedChange={handleToggleDeposit}
            />
          </div>
          {depositEnabled && (
            <div className="grid gap-4 max-w-sm">
              <div className="space-y-2">
                <Label htmlFor="deposit-amount">{t("settings.depositAmountLabel")} ({formatCurrencySimple(0, currency).charAt(0)})</Label>
                <Input
                  id="deposit-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  onBlur={handleDepositAmountBlur}
                  placeholder="300"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bank Details */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Banknote className="h-5 w-5" />
            {t("settings.bankDetails")}
          </CardTitle>
          <CardDescription>
            {t("settings.bankDetailsDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="bank-name">{t("settings.bankName")}</Label>
              <Input
                id="bank-name"
                value={downpaymentBankName}
                onChange={(e) => setDownpaymentBankName(e.target.value)}
                onBlur={() => handleDownpaymentFieldBlur("downpayment_bank_name", downpaymentBankName)}
                placeholder="e.g. ING Bank"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bank-account">{t("settings.bankAccount")}</Label>
              <Input
                id="bank-account"
                value={downpaymentBankAccount}
                onChange={(e) => setDownpaymentBankAccount(e.target.value)}
                onBlur={() => handleDownpaymentFieldBlur("downpayment_bank_account", downpaymentBankAccount)}
                placeholder="NL00 BANK 0000 0000 00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bank-holder">{t("settings.accountHolder")}</Label>
              <Input
                id="bank-holder"
                value={downpaymentBankHolder}
                onChange={(e) => setDownpaymentBankHolder(e.target.value)}
                onBlur={() => handleDownpaymentFieldBlur("downpayment_bank_holder", downpaymentBankHolder)}
                placeholder="e.g. Company Name B.V."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bank-bic">{t("settings.bicSwift")}</Label>
              <Input
                id="bank-bic"
                value={downpaymentBicSwift}
                onChange={(e) => setDownpaymentBicSwift(e.target.value)}
                onBlur={() => handleDownpaymentFieldBlur("downpayment_bic_swift", downpaymentBicSwift)}
                placeholder="BANKXX2X"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Downpayment Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Banknote className="h-5 w-5" />
            {t("settings.downpayment")}
          </CardTitle>
          <CardDescription>
            {t("settings.downpaymentDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between max-w-sm">
            <Label htmlFor="downpayment-toggle">{t("settings.requireDownpayment")}</Label>
            <Switch
              id="downpayment-toggle"
              checked={downpaymentEnabled}
              onCheckedChange={async (enabled) => {
                setDownpaymentEnabled(enabled);
                try {
                  await updateSetting.mutateAsync({ key: "downpayment_enabled", value: enabled.toString() });
                  toast.success(enabled ? t("settings.downpaymentEnabled") : t("settings.downpaymentDisabled"));
                } catch (error) {
                  toast.error(t("settings.saveFailed"));
                  setDownpaymentEnabled(!enabled);
                }
              }}
            />
          </div>
          {downpaymentEnabled && (
            <div className="grid gap-4 max-w-sm">
              <div className="space-y-2">
                <Label htmlFor="downpayment-amount">{t("settings.downpaymentAmount")} ({formatCurrencySimple(0, currency).charAt(0)})</Label>
                <Input
                  id="downpayment-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={downpaymentAmount}
                  onChange={(e) => setDownpaymentAmount(e.target.value)}
                  onBlur={() => handleDownpaymentFieldBlur("downpayment_amount", downpaymentAmount)}
                  placeholder="100"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Fuel Charge Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Fuel className="h-5 w-5" />
            {t("settings.fuelCharge", "Fuel Charge")}
          </CardTitle>
          <CardDescription>
            {t("settings.fuelChargeDescription", "Set the price per 1/8 tank for fuel difference charges at vehicle return")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="fuel-price">{t("settings.fuelPricePerEighth", "Price per 1/8 tank")} ({formatCurrencySimple(0, currency).charAt(0)})</Label>
              <Input
                id="fuel-price"
                type="number"
                min="0"
                step="0.01"
                value={fuelPricePerEighth}
                onChange={(e) => setFuelPricePerEighth(e.target.value)}
                onBlur={handleFuelPriceBlur}
                placeholder="25"
              />
              <p className="text-sm text-muted-foreground">
                {t("settings.fuelChargeHint", "When a vehicle is returned with less fuel than at pickup, this amount is charged for each 1/8 tank difference.")}
              </p>
              {parseFloat(fuelPricePerEighth) > 0 && (
                <div className="p-3 bg-muted/50 rounded-lg text-sm">
                  <p className="font-medium mb-1">{t("settings.preview")}:</p>
                  <p className="text-muted-foreground">
                    {t("settings.fuelChargeExample", "Full → Half (4/8 difference) = {{amount}}", {
                      amount: formatCurrencySimple(4 * parseFloat(fuelPricePerEighth), currency),
                    })}
                  </p>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Modification Cutoff */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            {t("settings.modificationPolicy")}
          </CardTitle>
          <CardDescription>
            {t("settings.modificationPolicyDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="modification-cutoff">{t("settings.cutoffHours")}</Label>
              <Input
                id="modification-cutoff"
                type="number"
                min="0"
                step="1"
                value={modificationCutoff}
                onChange={(e) => setModificationCutoff(e.target.value)}
                onBlur={handleModificationCutoffBlur}
                placeholder="24"
              />
              <p className="text-sm text-muted-foreground">
                {t("settings.cutoffZeroHint")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Grace Period */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            {t("settings.gracePeriod", "Rental Grace Period")}
          </CardTitle>
          <CardDescription>
            {t("settings.gracePeriodDescription", "Rental periods are calculated per 24 hours. Any started 24-hour period is charged as a full rental day. Set a grace period to allow a buffer before charging an extra day.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="grace-period">{t("settings.gracePeriodHours", "Grace period (hours)")}</Label>
              <Input
                id="grace-period"
                type="number"
                min="0"
                max="24"
                step="0.5"
                value={gracePeriodHours}
                onChange={(e) => setGracePeriodHours(e.target.value)}
                onBlur={handleGracePeriodBlur}
                placeholder="0"
              />
              <p className="text-sm text-muted-foreground">
                {t("settings.gracePeriodHint", "Set to 0 for no grace period. Example: with a 2-hour grace period, a return up to 2 hours past the 24-hour mark won't be charged as an extra day.")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Operational Buffer Time */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            {t("settings.operationalBuffer", "Operational Buffer Time")}
          </CardTitle>
          <CardDescription>
            {t("settings.operationalBufferDescription", "Set the minimum hours between a vehicle's return and its next availability. This ensures time for cleaning and inspection between rentals.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="operational-buffer">{t("settings.operationalBufferLabel", "Buffer time (hours)")}</Label>
              <Input
                id="operational-buffer"
                type="number"
                min="0"
                max="48"
                step="0.5"
                value={operationalBufferHours}
                onChange={(e) => setOperationalBufferHours(e.target.value)}
                onBlur={handleOperationalBufferBlur}
                placeholder="0"
              />
              <p className="text-sm text-muted-foreground">
                {t("settings.operationalBufferHint", "Set to 0 for no buffer. Example: with a 4-hour buffer, if a car is returned at 9:00, it won't be available until 13:00. If the buffer extends past closing time, the vehicle becomes available at the next opening time.")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Minimum Reservation Days */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            {t("settings.minReservationDays", "Minimum Reservation Days")}
          </CardTitle>
          <CardDescription>
            {t("settings.minReservationDaysDescription", "Set the minimum number of rental days for online bookings. This does not apply to reservations created by admins.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="min-reservation-days">{t("settings.minDays", "Minimum days")}</Label>
              <Input
                id="min-reservation-days"
                type="number"
                min="0"
                step="1"
                value={minReservationDays}
                onChange={(e) => setMinReservationDays(e.target.value)}
                onBlur={handleMinReservationDaysBlur}
                placeholder="0"
              />
              <p className="text-sm text-muted-foreground">
                {t("settings.minReservationDaysHint", "Customers on your website won't be able to book for fewer days. Admins can still create shorter reservations.")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Google Review Link */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Star className="h-5 w-5" />
            {t("settings.googleReviewLink", "Google Review Link")}
          </CardTitle>
          <CardDescription>
            {t("settings.googleReviewLinkDescription", "Add your Google Review link. Customers will receive this link in their return email and it will be displayed on your website.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="google-review-link">{t("settings.googleReviewUrl", "Google Review URL")}</Label>
              <Input
                id="google-review-link"
                type="url"
                value={googleReviewLink}
                onChange={(e) => setGoogleReviewLink(e.target.value)}
                onBlur={() => autoSave("google_review_link", googleReviewLink, { is_public: true })}
                placeholder="https://g.page/r/your-business/review"
              />
              <p className="text-sm text-muted-foreground">
                {t("settings.googleReviewLinkHint", "You can find this link in your Google Business Profile under 'Ask for reviews'.")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Opening Hours */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            {t("settings.openingHours", "Opening Hours")}
          </CardTitle>
          <CardDescription>
            {t("settings.openingHoursDescription", "Set your business opening hours. These are displayed on your website and used for pickup/return time selection. Use format like '8:00 - 17:00' or 'Closed'.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 max-w-sm">
            <div className="space-y-2">
              <Label htmlFor="oh-weekdays">{t("settings.openingHoursWeekdays", "Monday – Friday")}</Label>
              <Input
                id="oh-weekdays"
                value={openingHoursWeekdays}
                onChange={(e) => setOpeningHoursWeekdays(e.target.value)}
                onBlur={() => autoSave("opening_hours_weekdays", openingHoursWeekdays, { is_public: true })}
                placeholder="8:00 - 17:00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="oh-saturday">{t("settings.openingHoursSaturday", "Saturday")}</Label>
              <Input
                id="oh-saturday"
                value={openingHoursSaturday}
                onChange={(e) => setOpeningHoursSaturday(e.target.value)}
                onBlur={() => autoSave("opening_hours_saturday", openingHoursSaturday, { is_public: true })}
                placeholder="8:00 - 12:00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="oh-sunday">{t("settings.openingHoursSunday", "Sunday")}</Label>
              <Input
                id="oh-sunday"
                value={openingHoursSunday}
                onChange={(e) => setOpeningHoursSunday(e.target.value)}
                onBlur={() => autoSave("opening_hours_sunday", openingHoursSunday, { is_public: true })}
                placeholder="Closed"
              />
            </div>
            <p className="text-sm text-muted-foreground">
              {t("settings.openingHoursHint", "Use format '8:00 - 17:00' or type 'Closed' for days you are not open.")}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Document Mode */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {t("settings.documentMode", "Document Mode")}
          </CardTitle>
          <CardDescription>
            {t("settings.documentModeDescription", "Choose whether the invoice and contract are sent as one combined document or as separate attachments. This applies to both customer emails and admin document views.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between max-w-sm">
            <div className="space-y-0.5">
              <Label htmlFor="document-mode">
                {t("settings.mergeDocuments", "Merge invoice & contract")}
              </Label>
              <p className="text-sm text-muted-foreground">
                {documentModeMerged
                  ? t("settings.documentModeMergedHint", "Invoice and contract will be combined into a single PDF document.")
                  : t("settings.documentModeSeparateHint", "Invoice and contract will be sent as separate PDF documents.")}
              </p>
            </div>
            <Switch
              id="document-mode"
              checked={documentModeMerged}
              onCheckedChange={async (checked) => {
                setDocumentModeMerged(checked);
                try {
                  await updateSetting.mutateAsync({
                    key: "document_mode",
                    value: checked ? "merged" : "separate",
                  });
                  toast.success(t("settings.saved"));
                } catch (error) {
                  toast.error(t("settings.saveFailed"));
                  setDocumentModeMerged(!checked);
                }
              }}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
