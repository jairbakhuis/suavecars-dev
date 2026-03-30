import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RichTextEditor } from "@/components/settings/RichTextEditor";
import { useBusinessSettings, useUpdateBusinessSetting } from "@/hooks/use-settings";
import { toast } from "sonner";
import { RotateCcw, Eye, Save, Upload, X, FileText, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

const AVAILABLE_PLACEHOLDERS = [
  { key: "{customer_name}", description: "Full name of the customer" },
  { key: "{customer_phone}", description: "Customer's phone number" },
  { key: "{customer_email}", description: "Customer's email address" },
  { key: "{customer_address}", description: "Customer's address" },
  { key: "{customer_license}", description: "Driver's license number" },
  { key: "{customer_dob}", description: "Customer's date of birth" },
  { key: "{company_name}", description: "Your company name" },
  { key: "{company_address}", description: "Your company address" },
  { key: "{company_phone}", description: "Your company phone" },
  { key: "{company_email}", description: "Your company email" },
  { key: "{vehicle_brand}", description: "Vehicle brand (e.g., Toyota)" },
  { key: "{vehicle_model}", description: "Vehicle model (e.g., Corolla)" },
  { key: "{vehicle_plate}", description: "Vehicle license plate" },
  { key: "{vehicle_color}", description: "Vehicle color" },
  { key: "{pickup_date}", description: "Rental start date" },
  { key: "{dropoff_date}", description: "Rental end date" },
  { key: "{pickup_location}", description: "Pickup location name" },
  { key: "{dropoff_location}", description: "Drop-off location name" },
  { key: "{rental_days}", description: "Number of rental days" },
  { key: "{daily_rate}", description: "Daily rental rate" },
  { key: "{subtotal}", description: "Rental subtotal before tax" },
  { key: "{tax_amount}", description: "Tax amount" },
  { key: "{total}", description: "Total amount including tax" },
  { key: "{deposit_amount}", description: "Security deposit amount" },
  { key: "{extras_list}", description: "List of selected extras" },
  { key: "{contract_number}", description: "Contract reference number" },
  { key: "{reservation_number}", description: "Reservation reference number" },
  { key: "{current_date}", description: "Today's date" },
  { key: "{company_signature}", description: "Company/owner signature image" },
  { key: "{fuel_out}", description: "Fuel level at pickup" },
  { key: "{fuel_in}", description: "Fuel level at return" },
  { key: "{odometer_out}", description: "Odometer reading at pickup" },
  { key: "{odometer_in}", description: "Odometer reading at return" },
];

const DEFAULT_TEMPLATE = `<h1>Contract/Agreement</h1>
<p>This agreement is between <strong>{customer_name}</strong> and <strong>{company_name}</strong>.</p>
<h2>Rental Period</h2>
<p>The rental period shall commence on {pickup_date} and end on {dropoff_date}. The Vehicle must be returned by {dropoff_date} on the agreed-upon date.</p>
<h2>Rental Fees</h2>
<p>The Renter agrees to pay a total of <strong>{total}</strong> for the rental period. A security deposit of <strong>{deposit_amount}</strong> is required and will be refunded upon the return of the Vehicle, provided no damage has occurred.</p>
<h2>Condition of the Vehicle</h2>
<p>The Vehicle ({vehicle_brand} {vehicle_model}, License Plate: {vehicle_plate}) is provided in good working condition. The Renter agrees to return the Vehicle in the same condition, subject to normal wear and tear. Any damages will be the responsibility of the Renter.</p>
<h2>Use of the Vehicle</h2>
<p>The Vehicle may only be used for lawful purposes and by the Renter or authorized drivers. The Renter must not use the Vehicle for towing, racing, or illegal activities.</p>
<h2>Insurance and Liability</h2>
<p>The Renter agrees to maintain valid insurance during the rental period. The Renter is responsible for any damage, theft, or loss not covered by insurance.</p>
<h2>Fuel Policy</h2>
<p>The Vehicle must be returned with the same fuel level as at the start of the rental. A refueling fee will apply if the Vehicle is not returned with the appropriate fuel level.</p>
<h2>Return of the Vehicle</h2>
<p>The Renter agrees to return the Vehicle on the agreed date and time. Late returns may result in additional charges.</p>
<h2>Signatures</h2>
<p>Customer: ____________________&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Date: {current_date}</p>
<p>For {company_name}: {company_signature}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Date: {current_date}</p>
<p>Contract Number: {contract_number}</p>`;

export function ContractTemplateTab() {
  const { t } = useTranslation();
  const { data: settings = [], isLoading } = useBusinessSettings();
  const updateSetting = useUpdateBusinessSetting();
  
  const [template, setTemplate] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [savedTemplate, setSavedTemplate] = useState("");
  const [signatureUrl, setSignatureUrl] = useState("");
  const [signatureUploading, setSignatureUploading] = useState(false);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const contractSetting = settings.find((s) => s.key === "contract_template");
    if (contractSetting) {
      setTemplate(contractSetting.value);
      setSavedTemplate(contractSetting.value);
    } else if (settings.length > 0) {
      setTemplate(DEFAULT_TEMPLATE);
      setSavedTemplate(DEFAULT_TEMPLATE);
    }

    const sigSetting = settings.find((s) => s.key === "company_signature_url");
    if (sigSetting) setSignatureUrl(sigSetting.value);
  }, [settings]);

  const saveTemplate = useCallback(async (value: string) => {
    try {
      await updateSetting.mutateAsync({
        key: "contract_template",
        value,
      });
      setSavedTemplate(value);
      setHasUnsavedChanges(false);
      toast.success(t("settings.contractTemplateSaved"));
    } catch (error) {
      toast.error(t("settings.contractTemplateFailed"));
    }
  }, [updateSetting, t]);

  const handleTemplateChange = (value: string) => {
    setTemplate(value);
    setHasUnsavedChanges(value !== savedTemplate);
  };

  const handleSave = () => {
    saveTemplate(template);
  };

  const handleReset = () => {
    setTemplate(DEFAULT_TEMPLATE);
    saveTemplate(DEFAULT_TEMPLATE);
  };

  const insertPlaceholder = (placeholder: string) => {
    const newTemplate = template + placeholder;
    setTemplate(newTemplate);
    setHasUnsavedChanges(newTemplate !== savedTemplate);
  };

  const handleSignatureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setSignatureUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const fileName = `signature-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("website-assets")
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from("website-assets")
        .getPublicUrl(fileName);

      const publicUrl = urlData.publicUrl;
      await updateSetting.mutateAsync({ key: "company_signature_url", value: publicUrl });
      setSignatureUrl(publicUrl);
      toast.success(t("settings.signatureUploaded", "Signature uploaded successfully"));
    } catch (error) {
      console.error("Signature upload error:", error);
      toast.error(t("settings.uploadError"));
    } finally {
      setSignatureUploading(false);
      if (signatureInputRef.current) signatureInputRef.current.value = "";
    }
  };

  const handleRemoveSignature = async () => {
    try {
      await updateSetting.mutateAsync({ key: "company_signature_url", value: "" });
      setSignatureUrl("");
      toast.success(t("settings.signatureRemoved", "Signature removed"));
    } catch (error) {
      toast.error(t("settings.uploadError"));
    }
  };

  const getPreviewText = () => {
    const sampleData: Record<string, string> = {
      "{customer_name}": "John Doe",
      "{customer_phone}": "+1 555-0123",
      "{customer_email}": "john.doe@email.com",
      "{customer_address}": "123 Main Street, City",
      "{customer_license}": "DL123456789",
      "{customer_dob}": "January 1, 1990",
      "{company_name}": "Suave Carrental",
      "{company_address}": "456 Business Ave, Downtown",
      "{company_phone}": "+1 555-9876",
      "{company_email}": "info@gdcarrental.com",
      "{vehicle_brand}": "Toyota",
      "{vehicle_model}": "Corolla",
      "{vehicle_plate}": "ABC-1234",
      "{vehicle_color}": "Silver",
      "{pickup_date}": "January 15, 2026",
      "{dropoff_date}": "January 20, 2026",
      "{pickup_location}": "Airport Terminal",
      "{dropoff_location}": "Downtown Office",
      "{rental_days}": "5",
      "{daily_rate}": "$50.00",
      "{subtotal}": "$250.00",
      "{tax_amount}": "$25.00",
      "{total}": "$275.00",
      "{deposit_amount}": "$300.00",
      "{extras_list}": "GPS Navigation, Child Seat",
      "{contract_number}": "CTR-2026-001234",
      "{reservation_number}": "RES-2026-005678",
      "{current_date}": new Date().toLocaleDateString(),
      "{company_signature}": "[Company Signature]",
      "{fuel_out}": "6/8",
      "{fuel_in}": "5/8",
      "{odometer_out}": "45,230",
      "{odometer_in}": "45,890",
    };

    let preview = template;
    Object.entries(sampleData).forEach(([key, value]) => {
      preview = preview.replace(new RegExp(key.replace(/[{}]/g, "\\$&"), "g"), value);
    });
    return preview;
  };

  if (isLoading) {
    return <div className="text-center py-8">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Company Signature Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {t("settings.companySignature", "Company Signature")}
          </CardTitle>
          <CardDescription>
            {t("settings.companySignatureDescription", "Upload your company/owner signature to include in contracts. Use a transparent PNG for best results.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4 max-w-sm">
            {signatureUrl ? (
              <div className="space-y-3">
                <div className="relative inline-block border rounded-xl p-4 bg-muted/30">
                  <img
                    src={signatureUrl}
                    alt="Company signature"
                    className="h-12 w-auto max-w-[240px] object-contain"
                  />
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute -top-2 -right-2 h-7 w-7 rounded-full"
                    onClick={handleRemoveSignature}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("settings.signatureHint", "Use the {company_signature} placeholder in your contract template to position this signature.")}
                </p>
              </div>
            ) : (
              <div
                className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/30 transition-colors"
                onClick={() => signatureInputRef.current?.click()}
              >
                <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm font-medium">{t("settings.clickToUploadSignature", "Click to upload signature")}</p>
                <p className="text-xs text-muted-foreground mt-1">{t("settings.signatureFileHint", "PNG with transparent background recommended. Minimum 600×300px for best quality.")}</p>
              </div>
            )}
            <input
              ref={signatureInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleSignatureUpload}
            />
            {signatureUrl && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => signatureInputRef.current?.click()}
                disabled={signatureUploading}
              >
                {signatureUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Upload className="h-4 w-4 mr-2" />
                )}
                {t("settings.replaceSignature", "Replace Signature")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Contract Template Editor */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{t("settings.contractTemplate")}</CardTitle>
              <CardDescription>
                {t("settings.contractTemplateDescription")}
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Eye className="mr-2 h-4 w-4" />
                    {t("settings.preview")}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>{t("settings.contractPreview")}</DialogTitle>
                  </DialogHeader>
                  <div 
                    className="prose prose-sm max-w-none dark:prose-invert bg-muted p-4 rounded-lg"
                    dangerouslySetInnerHTML={{ __html: getPreviewText() }}
                  />
                </DialogContent>
              </Dialog>
              <Button 
                variant={hasUnsavedChanges ? "default" : "outline"} 
                size="sm" 
                onClick={handleSave}
                disabled={!hasUnsavedChanges || updateSetting.isPending}
              >
                <Save className="mr-2 h-4 w-4" />
                {updateSetting.isPending ? "Saving..." : hasUnsavedChanges ? "Save Changes" : "Saved"}
              </Button>
              <Button variant="outline" size="sm" onClick={handleReset}>
                <RotateCcw className="mr-2 h-4 w-4" />
                {t("settings.resetToDefault")}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <RichTextEditor
            content={template}
            onChange={handleTemplateChange}
          />
        </CardContent>
      </Card>

      {/* Available Placeholders */}
      <Card>
        <CardHeader>
        <CardTitle className="text-base">{t("settings.availablePlaceholders")}</CardTitle>
          <CardDescription>
            {t("settings.placeholderHint")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {AVAILABLE_PLACEHOLDERS.map((placeholder) => (
              <button
                key={placeholder.key}
                onClick={() => insertPlaceholder(placeholder.key)}
                className="flex items-start gap-2 p-2 rounded-lg border hover:bg-muted text-left transition-colors"
              >
                <Badge variant="secondary" className="font-mono text-xs shrink-0">
                  {placeholder.key}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {placeholder.description}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
