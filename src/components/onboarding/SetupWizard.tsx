import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Building2, Car, MapPin, Package, MessageSquare, CheckCircle2, ArrowRight, ArrowLeft, Sparkles, SkipForward } from "lucide-react";
import { useSetupWizard, defaultWizardData, getCountryDefaults, COMMON_EXTRAS, type WizardData } from "@/hooks/use-setup-wizard";
import { countries } from "@/lib/countries";
import suavecarLogo from "@/assets/suavecars-logo.png";

interface SetupWizardProps {
  tenantId: string;
  tenantName: string;
  onComplete: () => void;
}

const STEP_ICONS = [Building2, Car, MapPin, Package, MessageSquare, CheckCircle2];
const STEP_LABELS = ["Business", "Pricing", "Locations", "Extras", "Communication", "Review"];

export function SetupWizard({ tenantId, tenantName, onComplete }: SetupWizardProps) {
  const { t } = useTranslation();
  const wizard = useSetupWizard();
  const { step, data, updateData, nextStep, prevStep, totalSteps, isSubmitting, error } = wizard;

  const progress = ((step + 1) / totalSteps) * 100;

  const handleComplete = async () => {
    const success = await wizard.completeWizard(tenantId);
    if (success) onComplete();
  };

  const handleSkip = async () => {
    const success = await wizard.skipWizard(tenantId);
    if (success) onComplete();
  };

  const handleCountryChange = (country: string) => {
    const defaults = getCountryDefaults(country);
    updateData({
      country,
      currency: defaults.currency,
      taxRate: defaults.tax,
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted/30 to-background flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="text-center mb-6">
          <img src={suavecarLogo} alt="SuaveCars" className="h-10 w-auto mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-foreground">
            Welcome to {tenantName}! <Sparkles className="inline h-5 w-5 text-primary" />
          </h1>
          <p className="text-muted-foreground mt-1">Let's get your rental business set up in a few quick steps.</p>
        </div>

        {/* Progress */}
        <div className="mb-4">
          <div className="flex justify-between mb-2">
            {STEP_LABELS.map((label, i) => {
              const Icon = STEP_ICONS[i];
              return (
                <div key={label} className={`flex flex-col items-center gap-1 text-xs ${i <= step ? "text-primary" : "text-muted-foreground"}`}>
                  <Icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{label}</span>
                </div>
              );
            })}
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        {/* Card */}
        <Card className="shadow-lg border-border/50">
          <CardContent className="p-6">
            {step === 0 && <StepBusinessBasics data={data} updateData={updateData} onCountryChange={handleCountryChange} />}
            {step === 1 && <StepPricing data={data} updateData={updateData} />}
            {step === 2 && <StepLocations data={data} updateData={updateData} />}
            {step === 3 && <StepExtras data={data} updateData={updateData} />}
            {step === 4 && <StepCommunication data={data} updateData={updateData} />}
            {step === 5 && <StepReview data={data} />}

            {error && <p className="text-destructive text-sm mt-3">{error}</p>}

            {/* Navigation */}
            <div className="flex items-center justify-between mt-6 pt-4 border-t">
              <div>
                {step > 0 ? (
                  <Button variant="ghost" onClick={prevStep} disabled={isSubmitting}>
                    <ArrowLeft className="h-4 w-4 mr-1" /> Back
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={handleSkip} disabled={isSubmitting} className="text-muted-foreground">
                    <SkipForward className="h-4 w-4 mr-1" /> Skip setup
                  </Button>
                )}
              </div>
              <div>
                {step < totalSteps - 1 ? (
                  <Button onClick={nextStep}>
                    Continue <ArrowRight className="h-4 w-4 ml-1" />
                  </Button>
                ) : (
                  <Button onClick={handleComplete} disabled={isSubmitting}>
                    {isSubmitting ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Setting up...</>
                    ) : (
                      <><CheckCircle2 className="h-4 w-4 mr-1" /> Complete Setup</>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ─── Step Components ─── */

function StepBusinessBasics({ data, updateData, onCountryChange }: { data: WizardData; updateData: (d: Partial<WizardData>) => void; onCountryChange: (c: string) => void }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2"><Building2 className="h-5 w-5 text-primary" /> Business Basics</h2>
        <p className="text-sm text-muted-foreground">We'll use this to pre-fill your currency and tax settings.</p>
      </div>

      <div className="space-y-2">
        <Label>Where is your business located?</Label>
        <Select value={data.country} onValueChange={onCountryChange}>
          <SelectTrigger><SelectValue placeholder="Select your country" /></SelectTrigger>
          <SelectContent className="max-h-60">
            {countries.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {data.country && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Currency</Label>
              <Input value={data.currency} onChange={(e) => updateData({ currency: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Tax rate (%)</Label>
              <Input type="number" value={data.taxRate} onChange={(e) => updateData({ taxRate: e.target.value })} />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <Label>Do your rates include tax?</Label>
              <p className="text-xs text-muted-foreground">If yes, tax is extracted from the displayed price</p>
            </div>
            <Switch checked={data.ratesIncludeTax} onCheckedChange={(v) => updateData({ ratesIncludeTax: v })} />
          </div>
        </>
      )}
    </div>
  );
}

function StepPricing({ data, updateData }: { data: WizardData; updateData: (d: Partial<WizardData>) => void }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2"><Car className="h-5 w-5 text-primary" /> Fleet & Pricing</h2>
        <p className="text-sm text-muted-foreground">Configure your pricing structure.</p>
      </div>

      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <Label>Weekly discount?</Label>
          <p className="text-xs text-muted-foreground">Offer a percentage off for 7+ day rentals</p>
        </div>
        <Switch checked={data.weeklyDiscount} onCheckedChange={(v) => updateData({ weeklyDiscount: v })} />
      </div>
      {data.weeklyDiscount && (
        <div className="space-y-2 pl-4">
          <Label>Weekly discount (%)</Label>
          <Input type="number" value={data.weeklyDiscountPct} onChange={(e) => updateData({ weeklyDiscountPct: e.target.value })} className="max-w-32" />
        </div>
      )}

      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <Label>Monthly discount?</Label>
          <p className="text-xs text-muted-foreground">Offer a percentage off for 30+ day rentals</p>
        </div>
        <Switch checked={data.monthlyDiscount} onCheckedChange={(v) => updateData({ monthlyDiscount: v })} />
      </div>
      {data.monthlyDiscount && (
        <div className="space-y-2 pl-4">
          <Label>Monthly discount (%)</Label>
          <Input type="number" value={data.monthlyDiscountPct} onChange={(e) => updateData({ monthlyDiscountPct: e.target.value })} className="max-w-32" />
        </div>
      )}

      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <Label>Charge a security deposit?</Label>
          <p className="text-xs text-muted-foreground">Collect a deposit at pickup</p>
        </div>
        <Switch checked={data.chargeDeposit} onCheckedChange={(v) => updateData({ chargeDeposit: v })} />
      </div>
      {data.chargeDeposit && (
        <div className="space-y-2 pl-4">
          <Label>Default deposit amount ({data.currency})</Label>
          <Input type="number" value={data.depositAmount} onChange={(e) => updateData({ depositAmount: e.target.value })} className="max-w-32" />
        </div>
      )}

      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <Label>Minimum rental period?</Label>
          <p className="text-xs text-muted-foreground">Require a minimum number of days</p>
        </div>
        <Switch checked={data.minRentalDays} onCheckedChange={(v) => updateData({ minRentalDays: v })} />
      </div>
      {data.minRentalDays && (
        <div className="space-y-2 pl-4">
          <Label>Minimum days</Label>
          <Input type="number" value={data.minDays} onChange={(e) => updateData({ minDays: e.target.value })} className="max-w-32" />
        </div>
      )}
    </div>
  );
}

function StepLocations({ data, updateData }: { data: WizardData; updateData: (d: Partial<WizardData>) => void }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> Pickup Location</h2>
        <p className="text-sm text-muted-foreground">Add your main pickup location. You can add more later in Settings.</p>
      </div>

      <div className="space-y-2">
        <Label>Location name</Label>
        <Input placeholder="e.g. Main Office, Airport Desk" value={data.locationName} onChange={(e) => updateData({ locationName: e.target.value })} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Address</Label>
          <Input placeholder="Street address" value={data.locationAddress} onChange={(e) => updateData({ locationAddress: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>City</Label>
          <Input placeholder="City" value={data.locationCity} onChange={(e) => updateData({ locationCity: e.target.value })} />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <Label>Offer delivery to customer address?</Label>
          <p className="text-xs text-muted-foreground">Customers can enter their address during booking</p>
        </div>
        <Switch checked={data.offerDelivery} onCheckedChange={(v) => updateData({ offerDelivery: v })} />
      </div>
    </div>
  );
}

function StepExtras({ data, updateData }: { data: WizardData; updateData: (d: Partial<WizardData>) => void }) {
  const toggleExtra = (key: string) => {
    const current = data.selectedExtras;
    const updated = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    updateData({ selectedExtras: updated });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2"><Package className="h-5 w-5 text-primary" /> Rental Extras</h2>
        <p className="text-sm text-muted-foreground">Optional add-ons customers can book alongside their vehicle.</p>
      </div>

      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <Label>Do you offer rental extras?</Label>
          <p className="text-xs text-muted-foreground">GPS, child seats, WiFi, etc.</p>
        </div>
        <Switch checked={data.offerExtras} onCheckedChange={(v) => updateData({ offerExtras: v, selectedExtras: v ? data.selectedExtras : [] })} />
      </div>

      {data.offerExtras && (
        <div className="space-y-2">
          <Label className="text-sm">Select the extras you offer (you can customize prices later)</Label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {COMMON_EXTRAS.map((extra) => (
              <div
                key={extra.key}
                className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                  data.selectedExtras.includes(extra.key) ? "border-primary bg-primary/5" : "hover:bg-muted/50"
                }`}
                onClick={() => toggleExtra(extra.key)}
              >
                <Checkbox checked={data.selectedExtras.includes(extra.key)} onCheckedChange={() => toggleExtra(extra.key)} />
                <div className="flex-1">
                  <p className="text-sm font-medium">{extra.name}</p>
                  <p className="text-xs text-muted-foreground">${extra.dailyRate}/day</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StepCommunication({ data, updateData }: { data: WizardData; updateData: (d: Partial<WizardData>) => void }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2"><MessageSquare className="h-5 w-5 text-primary" /> Communication</h2>
        <p className="text-sm text-muted-foreground">How do you want to stay in touch with customers?</p>
      </div>

      <div className="space-y-2">
        <Label>Preferred communication method</Label>
        <Select value={data.communicationPref} onValueChange={(v: "email" | "whatsapp" | "both") => updateData({ communicationPref: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="email">Email</SelectItem>
            <SelectItem value="whatsapp">WhatsApp</SelectItem>
            <SelectItem value="both">Both Email & WhatsApp</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <Label>Automated pickup reminders?</Label>
          <p className="text-xs text-muted-foreground">Send an email reminder 24 hours before pickup</p>
        </div>
        <Switch checked={data.autoReminders} onCheckedChange={(v) => updateData({ autoReminders: v })} />
      </div>
    </div>
  );
}

function StepReview({ data }: { data: WizardData }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" /> Review & Finish</h2>
        <p className="text-sm text-muted-foreground">Here's what we'll configure for you. You can always change these in Settings later.</p>
      </div>

      <div className="space-y-3">
        <ReviewSection title="Business">
          {data.country && <ReviewItem label="Country" value={data.country} />}
          <ReviewItem label="Currency" value={data.currency} />
          <ReviewItem label="Tax" value={`${data.taxRate}% (${data.ratesIncludeTax ? "inclusive" : "exclusive"})`} />
        </ReviewSection>

        <ReviewSection title="Pricing">
          <ReviewItem label="Security deposit" value={data.chargeDeposit ? `${data.currency} ${data.depositAmount}` : "No"} />
          {data.weeklyDiscount && <ReviewItem label="Weekly discount" value={`${data.weeklyDiscountPct}%`} />}
          {data.monthlyDiscount && <ReviewItem label="Monthly discount" value={`${data.monthlyDiscountPct}%`} />}
          {data.minRentalDays && <ReviewItem label="Min rental" value={`${data.minDays} days`} />}
        </ReviewSection>

        {data.locationName && (
          <ReviewSection title="Location">
            <ReviewItem label="Name" value={data.locationName} />
            {data.locationCity && <ReviewItem label="City" value={data.locationCity} />}
            <ReviewItem label="Delivery" value={data.offerDelivery ? "Yes" : "No"} />
          </ReviewSection>
        )}

        {data.offerExtras && data.selectedExtras.length > 0 && (
          <ReviewSection title="Extras">
            <div className="flex flex-wrap gap-1.5">
              {COMMON_EXTRAS.filter((e) => data.selectedExtras.includes(e.key)).map((e) => (
                <Badge key={e.key} variant="secondary">{e.name}</Badge>
              ))}
            </div>
          </ReviewSection>
        )}

        <ReviewSection title="Communication">
          <ReviewItem label="Method" value={data.communicationPref} />
          <ReviewItem label="Auto reminders" value={data.autoReminders ? "Yes" : "No"} />
        </ReviewSection>
      </div>
    </div>
  );
}

function ReviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">{title}</p>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
