import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface WizardData {
  // Step 1: Business Basics
  country: string;
  ratesIncludeTax: boolean;
  taxRate: string;
  currency: string;

  // Step 2: Fleet & Pricing
  weeklyDiscount: boolean;
  weeklyDiscountPct: string;
  monthlyDiscount: boolean;
  monthlyDiscountPct: string;
  chargeDeposit: boolean;
  depositAmount: string;
  minRentalDays: boolean;
  minDays: string;

  // Step 3: Locations
  locationName: string;
  locationAddress: string;
  locationCity: string;
  offerDelivery: boolean;

  // Step 4: Extras
  offerExtras: boolean;
  selectedExtras: string[];

  // Step 5: Communication
  communicationPref: "email" | "whatsapp" | "both";
  autoReminders: boolean;
}

export const defaultWizardData: WizardData = {
  country: "",
  ratesIncludeTax: true,
  taxRate: "6",
  currency: "USD",
  weeklyDiscount: false,
  weeklyDiscountPct: "10",
  monthlyDiscount: false,
  monthlyDiscountPct: "20",
  chargeDeposit: true,
  depositAmount: "250",
  minRentalDays: false,
  minDays: "1",
  locationName: "",
  locationAddress: "",
  locationCity: "",
  offerDelivery: false,
  offerExtras: false,
  selectedExtras: [],
  communicationPref: "email",
  autoReminders: true,
};

// Country → currency & tax defaults
const COUNTRY_DEFAULTS: Record<string, { currency: string; tax: string }> = {
  "Curaçao": { currency: "ANG", tax: "6" },
  "Aruba": { currency: "AWG", tax: "7" },
  "Suriname": { currency: "SRD", tax: "10" },
  "Netherlands": { currency: "EUR", tax: "21" },
  "United States": { currency: "USD", tax: "0" },
  "United Kingdom": { currency: "GBP", tax: "20" },
  "Canada": { currency: "CAD", tax: "5" },
  "Australia": { currency: "AUD", tax: "10" },
  "Germany": { currency: "EUR", tax: "19" },
  "France": { currency: "EUR", tax: "20" },
  "Spain": { currency: "EUR", tax: "21" },
  "Italy": { currency: "EUR", tax: "22" },
  "Portugal": { currency: "EUR", tax: "23" },
  "Belgium": { currency: "EUR", tax: "21" },
  "Jamaica": { currency: "JMD", tax: "15" },
  "Trinidad and Tobago": { currency: "TTD", tax: "12.5" },
  "Barbados": { currency: "BBD", tax: "17.5" },
  "Dominican Republic": { currency: "DOP", tax: "18" },
  "Costa Rica": { currency: "CRC", tax: "13" },
  "Mexico": { currency: "MXN", tax: "16" },
  "South Africa": { currency: "ZAR", tax: "15" },
};

export function getCountryDefaults(country: string) {
  return COUNTRY_DEFAULTS[country] || { currency: "USD", tax: "0" };
}

type ExtraTypeKey = "additional_driver" | "child_seat" | "other";

const COMMON_EXTRAS: { key: string; name: string; dailyRate: number; icon: string; extra_type: ExtraTypeKey }[] = [
  { key: "gps", name: "GPS Navigation", dailyRate: 5, icon: "MapPin", extra_type: "other" },
  { key: "child_seat", name: "Child Seat", dailyRate: 8, icon: "Baby", extra_type: "child_seat" },
  { key: "wifi", name: "WiFi Hotspot", dailyRate: 7, icon: "Wifi", extra_type: "other" },
  { key: "additional_driver", name: "Additional Driver", dailyRate: 10, icon: "Users", extra_type: "additional_driver" },
  { key: "cooler", name: "Cooler Box", dailyRate: 5, icon: "Snowflake", extra_type: "other" },
  { key: "phone_holder", name: "Phone Holder", dailyRate: 2, icon: "Smartphone", extra_type: "other" },
];

export { COMMON_EXTRAS };

export function useSetupWizard() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<WizardData>(defaultWizardData);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalSteps = 6; // 0-5

  const updateData = (partial: Partial<WizardData>) => {
    setData((prev) => ({ ...prev, ...partial }));
  };

  const nextStep = () => setStep((s) => Math.min(s + 1, totalSteps - 1));
  const prevStep = () => setStep((s) => Math.max(s - 1, 0));

  const completeWizard = async (tenantId: string) => {
    setIsSubmitting(true);
    setError(null);

    try {
      // 1. Upsert business settings
      const settingsToUpsert = [
        { key: "currency", value: data.currency, is_public: true },
        { key: "tax_rate", value: data.taxRate, is_public: false },
        { key: "rates_include_tax", value: data.ratesIncludeTax ? "true" : "false", is_public: true },
        { key: "deposit_enabled", value: data.chargeDeposit ? "true" : "false", is_public: false },
        { key: "default_deposit_amount", value: data.chargeDeposit ? data.depositAmount : "0", is_public: false },
        { key: "min_rental_days", value: data.minRentalDays ? data.minDays : "1", is_public: true },
        { key: "communication_preference", value: data.communicationPref, is_public: false },
        { key: "country", value: data.country, is_public: true },
      ];

      for (const setting of settingsToUpsert) {
        const { data: existing } = await supabase
          .from("business_settings")
          .select("id")
          .eq("tenant_id", tenantId)
          .eq("key", setting.key)
          .maybeSingle();

        if (existing) {
          await supabase
            .from("business_settings")
            .update({ value: setting.value, is_public: setting.is_public, updated_at: new Date().toISOString() })
            .eq("id", existing.id);
        } else {
          await supabase
            .from("business_settings")
            .insert({ tenant_id: tenantId, key: setting.key, value: setting.value, is_public: setting.is_public } as any);
        }
      }

      // 2. Create pickup location if provided
      if (data.locationName.trim()) {
        await supabase
          .from("pickup_locations")
          .insert({
            tenant_id: tenantId,
            name: data.locationName.trim(),
            address: data.locationAddress.trim() || null,
            city: data.locationCity.trim() || null,
            is_active: true,
            requires_customer_address: data.offerDelivery,
          });
      }

      // 3. Create selected extras
      if (data.offerExtras && data.selectedExtras.length > 0) {
        const extrasToInsert = COMMON_EXTRAS
          .filter((e) => data.selectedExtras.includes(e.key))
          .map((e) => ({
            tenant_id: tenantId,
            name: e.name,
            daily_rate: e.dailyRate,
            icon: e.icon,
            extra_type: e.extra_type,
            is_active: true,
          }));

        if (extrasToInsert.length > 0) {
          await supabase.from("rental_extras").insert(extrasToInsert as any);
        }
      }

      // 4. Create auto reminder if enabled
      if (data.autoReminders) {
        await supabase
          .from("communication_reminders")
          .insert({
            tenant_id: tenantId,
            name: "Pickup Reminder",
            reminder_type: "before_pickup",
            time_value: 24,
            time_unit: "hours",
            email_subject: "Reminder: Your rental pickup is tomorrow",
            email_body: "Dear {customer_name},\n\nThis is a friendly reminder that your rental is scheduled for pickup on {pickup_date} at {pickup_location}.\n\nPlease don't forget to bring your driver's license and a valid form of payment.\n\nSee you soon!\n{business_name}",
            is_active: true,
          });
      }

      // 5. Mark wizard as completed
      await supabase
        .from("tenants")
        .update({ setup_wizard_completed: true } as any)
        .eq("id", tenantId);

      return true;
    } catch (err: any) {
      console.error("Setup wizard error:", err);
      setError(err.message || "Something went wrong. Please try again.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const skipWizard = async (tenantId: string) => {
    setIsSubmitting(true);
    try {
      await supabase
        .from("tenants")
        .update({ setup_wizard_completed: true } as any)
        .eq("id", tenantId);
      return true;
    } catch {
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    step,
    setStep,
    data,
    updateData,
    nextStep,
    prevStep,
    totalSteps,
    isSubmitting,
    error,
    completeWizard,
    skipWizard,
  };
}
