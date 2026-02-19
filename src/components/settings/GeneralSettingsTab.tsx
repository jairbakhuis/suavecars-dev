import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBusinessSettings, useUpdateBusinessSetting } from "@/hooks/use-settings";
import { languages } from "@/i18n/config";
import { toast } from "sonner";
import { Loader2, Save, Percent, Banknote, Globe, Coins, MessageCircle, Upload, X, ImageIcon, Clock, Fuel } from "lucide-react";
import { SUPPORTED_CURRENCIES, formatCurrencySimple } from "@/hooks/use-currency";
import { EmailSettingsCard } from "./EmailSettingsCard";
import { supabase } from "@/integrations/supabase/client";

export function GeneralSettingsTab() {
  const { t, i18n } = useTranslation();
  const { data: settings, isLoading } = useBusinessSettings();
  const updateSetting = useUpdateBusinessSetting();
  const [taxRate, setTaxRate] = useState("");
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
  const [downpaymentAmount, setDownpaymentAmount] = useState("");
  const [fuelPricePerEighth, setFuelPricePerEighth] = useState("");
  const [exchangeRates, setExchangeRates] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const taxSetting = settings?.find((s) => s.key === "tax_rate");
    if (taxSetting) {
      setTaxRate(taxSetting.value);
    }
    
    const depositEnabledSetting = settings?.find((s) => s.key === "deposit_enabled");
    if (depositEnabledSetting) {
      setDepositEnabled(depositEnabledSetting.value === "true");
    }
    
    const depositAmountSetting = settings?.find((s) => s.key === "deposit_amount");
    if (depositAmountSetting) {
      setDepositAmount(depositAmountSetting.value);
    }

    const currencySetting = settings?.find((s) => s.key === "currency");
    if (currencySetting) {
      setCurrency(currencySetting.value);
    }

    const whatsappSetting = settings?.find((s) => s.key === "whatsapp_number");
    if (whatsappSetting) {
      setWhatsappNumber(whatsappSetting.value);
    }

    const logoSetting = settings?.find((s) => s.key === "website_logo_url");
    if (logoSetting) {
      setLogoUrl(logoSetting.value);
    }

    const cutoffSetting = settings?.find((s) => s.key === "modification_cutoff_hours");
    if (cutoffSetting) {
      setModificationCutoff(cutoffSetting.value);
    }

    const dpEnabledSetting = settings?.find((s) => s.key === "downpayment_enabled");
    if (dpEnabledSetting) {
      setDownpaymentEnabled(dpEnabledSetting.value === "true");
    }
    const dpBankSetting = settings?.find((s) => s.key === "downpayment_bank_account");
    if (dpBankSetting) {
      setDownpaymentBankAccount(dpBankSetting.value);
    }
    const dpBankNameSetting = settings?.find((s) => s.key === "downpayment_bank_name");
    if (dpBankNameSetting) {
      setDownpaymentBankName(dpBankNameSetting.value);
    }
    const dpBicSetting = settings?.find((s) => s.key === "downpayment_bic_swift");
    if (dpBicSetting) {
      setDownpaymentBicSwift(dpBicSetting.value);
    }
    const dpAmountSetting = settings?.find((s) => s.key === "downpayment_amount");
    if (dpAmountSetting) {
      setDownpaymentAmount(dpAmountSetting.value);
    }

    const fuelPriceSetting = settings?.find((s) => s.key === "fuel_price_per_eighth");
    if (fuelPriceSetting) {
      setFuelPricePerEighth(fuelPriceSetting.value);
    }

    // Load exchange rates
    const rates: Record<string, string> = {};
    SUPPORTED_CURRENCIES.forEach((c) => {
      const rateSetting = settings?.find((s) => s.key === `exchange_rate_${c.code}`);
      if (rateSetting) rates[c.code] = rateSetting.value;
    });
    setExchangeRates(rates);

    // Apply saved language from database
    const langSetting = settings?.find((s) => s.key === "website_language");
    if (langSetting?.value && langSetting.value !== i18n.language) {
      i18n.changeLanguage(langSetting.value);
    }
  }, [settings]);

  const handleLanguageChange = (langCode: string) => {
    i18n.changeLanguage(langCode);
    // Persist language to database so public website picks it up
    updateSetting.mutate(
      { key: "website_language", value: langCode, is_public: true },
      { onSuccess: () => toast.success(t("settings.saved")) }
    );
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
      setLogoUrl("");
      toast.success(t("settings.logoRemoved"));
    } catch (error) {
      toast.error(t("settings.uploadError"));
    }
  };

  const handleSaveTaxRate = async () => {
    const rate = parseFloat(taxRate);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      toast.error(t("settings.taxRateInvalid"));
      return;
    }

    try {
      await updateSetting.mutateAsync({ key: "tax_rate", value: taxRate });
      toast.success(t("settings.saved"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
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

  const handleSaveDepositAmount = async () => {
    const amount = parseFloat(depositAmount);
    if (isNaN(amount) || amount < 0) {
      toast.error(t("settings.depositAmountInvalid"));
      return;
    }

    try {
      await updateSetting.mutateAsync({ key: "deposit_amount", value: depositAmount });
      toast.success(t("settings.saved"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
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
                <div className="relative inline-block border rounded-xl p-4 bg-muted/30">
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
                <p className="text-xs text-muted-foreground mt-1">{t("settings.logoFileHint")}</p>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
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
                  <div className="flex gap-2">
                    <Input
                      id={`rate-${targetCurr.code}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={exchangeRates[targetCurr.code] || ""}
                      onChange={(e) =>
                        setExchangeRates((prev) => ({ ...prev, [targetCurr.code]: e.target.value }))
                      }
                      placeholder="0.00"
                    />
                    <Button
                      onClick={async () => {
                        const val = exchangeRates[targetCurr.code];
                        if (!val || isNaN(parseFloat(val)) || parseFloat(val) <= 0) {
                          toast.error(t("settings.invalidRate", "Please enter a valid rate"));
                          return;
                        }
                        try {
                          await updateSetting.mutateAsync({
                            key: `exchange_rate_${targetCurr.code}`,
                            value: val,
                            is_public: true,
                          });
                          toast.success(t("settings.saved"));
                        } catch {
                          toast.error(t("settings.saveFailed"));
                        }
                      }}
                      disabled={updateSetting.isPending}
                      size="icon"
                    >
                      {updateSetting.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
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
              <div className="flex gap-2">
                <Input
                  id="tax-rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  placeholder="0"
                />
                <Button onClick={handleSaveTaxRate} disabled={updateSetting.isPending}>
                  {updateSetting.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>

          {parseFloat(taxRate) > 0 && (
            <div className="p-4 bg-muted/50 rounded-lg">
              <p className="text-sm font-medium mb-2">{t("settings.preview")}:</p>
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
              <Label htmlFor="whatsapp-number">{t("settings.phoneNumber")}</Label>
              <div className="flex gap-2">
                <Input
                  id="whatsapp-number"
                  type="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+31612345678"
                />
                <Button
                  onClick={async () => {
                    try {
                      await updateSetting.mutateAsync({ key: "whatsapp_number", value: whatsappNumber });
                      toast.success(t("settings.saved"));
                    } catch (error) {
                      toast.error(t("settings.saveFailed"));
                    }
                  }}
                  disabled={updateSetting.isPending}
                >
                  {updateSetting.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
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
                <div className="flex gap-2">
                  <Input
                    id="deposit-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder="300"
                  />
                  <Button onClick={handleSaveDepositAmount} disabled={updateSetting.isPending}>
                    {updateSetting.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )}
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
                <Label htmlFor="downpayment-bank-name">{t("settings.bankName")}</Label>
                <div className="flex gap-2">
                  <Input
                    id="downpayment-bank-name"
                    value={downpaymentBankName}
                    onChange={(e) => setDownpaymentBankName(e.target.value)}
                    placeholder="e.g. ING Bank"
                  />
                  <Button
                    onClick={async () => {
                      try {
                        await updateSetting.mutateAsync({ key: "downpayment_bank_name", value: downpaymentBankName });
                        toast.success(t("settings.saved"));
                      } catch (error) {
                        toast.error(t("settings.saveFailed"));
                      }
                    }}
                    disabled={updateSetting.isPending}
                  >
                    {updateSetting.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="downpayment-bank">{t("settings.bankAccount")}</Label>
                <div className="flex gap-2">
                  <Input
                    id="downpayment-bank"
                    value={downpaymentBankAccount}
                    onChange={(e) => setDownpaymentBankAccount(e.target.value)}
                    placeholder="NL00 BANK 0000 0000 00"
                  />
                  <Button
                    onClick={async () => {
                      try {
                        await updateSetting.mutateAsync({ key: "downpayment_bank_account", value: downpaymentBankAccount });
                        toast.success(t("settings.saved"));
                      } catch (error) {
                        toast.error(t("settings.saveFailed"));
                      }
                    }}
                    disabled={updateSetting.isPending}
                  >
                    {updateSetting.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="downpayment-bic">{t("settings.bicSwift")}</Label>
                <div className="flex gap-2">
                  <Input
                    id="downpayment-bic"
                    value={downpaymentBicSwift}
                    onChange={(e) => setDownpaymentBicSwift(e.target.value)}
                    placeholder="BANKXX2X"
                  />
                  <Button
                    onClick={async () => {
                      try {
                        await updateSetting.mutateAsync({ key: "downpayment_bic_swift", value: downpaymentBicSwift });
                        toast.success(t("settings.saved"));
                      } catch (error) {
                        toast.error(t("settings.saveFailed"));
                      }
                    }}
                    disabled={updateSetting.isPending}
                  >
                    {updateSetting.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="downpayment-amount">{t("settings.downpaymentAmount")} ({formatCurrencySimple(0, currency).charAt(0)})</Label>
                <div className="flex gap-2">
                  <Input
                    id="downpayment-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={downpaymentAmount}
                    onChange={(e) => setDownpaymentAmount(e.target.value)}
                    placeholder="100"
                  />
                  <Button
                    onClick={async () => {
                      const amount = parseFloat(downpaymentAmount);
                      if (isNaN(amount) || amount < 0) {
                        toast.error(t("settings.downpaymentAmountInvalid"));
                        return;
                      }
                      try {
                        await updateSetting.mutateAsync({ key: "downpayment_amount", value: downpaymentAmount });
                        toast.success(t("settings.saved"));
                      } catch (error) {
                        toast.error(t("settings.saveFailed"));
                      }
                    }}
                    disabled={updateSetting.isPending}
                  >
                    {updateSetting.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  </Button>
                </div>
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
              <div className="flex gap-2">
                <Input
                  id="fuel-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={fuelPricePerEighth}
                  onChange={(e) => setFuelPricePerEighth(e.target.value)}
                  placeholder="25"
                />
                <Button
                  onClick={async () => {
                    const price = parseFloat(fuelPricePerEighth);
                    if (isNaN(price) || price < 0) {
                      toast.error(t("settings.fuelPriceInvalid", "Please enter a valid fuel price"));
                      return;
                    }
                    try {
                      await updateSetting.mutateAsync({ key: "fuel_price_per_eighth", value: fuelPricePerEighth });
                      toast.success(t("settings.saved"));
                    } catch (error) {
                      toast.error(t("settings.saveFailed"));
                    }
                  }}
                  disabled={updateSetting.isPending}
                >
                  {updateSetting.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                </Button>
              </div>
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
              <div className="flex gap-2">
                <Input
                  id="modification-cutoff"
                  type="number"
                  min="0"
                  step="1"
                  value={modificationCutoff}
                  onChange={(e) => setModificationCutoff(e.target.value)}
                  placeholder="24"
                />
                <Button
                  onClick={async () => {
                    const hours = parseInt(modificationCutoff);
                    if (isNaN(hours) || hours < 0) {
                      toast.error(t("settings.cutoffInvalid"));
                      return;
                    }
                    try {
                      await updateSetting.mutateAsync({ key: "modification_cutoff_hours", value: modificationCutoff });
                      toast.success(t("settings.saved"));
                    } catch (error) {
                      toast.error(t("settings.saveFailed"));
                    }
                  }}
                  disabled={updateSetting.isPending}
                >
                  {updateSetting.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                {t("settings.cutoffZeroHint")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
