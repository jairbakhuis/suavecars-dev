import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  VehicleInsurance,
  useCreateVehicleInsurance,
  useUpdateVehicleInsurance,
  uploadInsuranceDocument,
} from "@/hooks/use-vehicle-insurance";
import { Upload, File, X } from "lucide-react";
import {
  useCurrency,
  SUPPORTED_CURRENCIES,
  formatCurrency,
  convertToBaseCurrency,
} from "@/hooks/use-currency";
import { useBusinessSettings } from "@/hooks/use-settings";

interface VehicleInsuranceDialogProps {
  vehicleId: string;
  insurance?: VehicleInsurance | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const COVERAGE_TYPES = [
  { value: "basic", label: "Basic" },
  { value: "comprehensive", label: "Comprehensive" },
  { value: "third_party", label: "Third Party" },
  { value: "full_coverage", label: "Full Coverage" },
];

export function VehicleInsuranceDialog({
  vehicleId,
  insurance,
  open,
  onOpenChange,
}: VehicleInsuranceDialogProps) {
  const { t } = useTranslation();
  const createMutation = useCreateVehicleInsurance();
  const updateMutation = useUpdateVehicleInsurance();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { baseCurrencyCode } = useCurrency();
  const { data: settings } = useBusinessSettings();

  const getInitialFormData = () => ({
    policy_number: insurance?.policy_number || "",
    provider: insurance?.provider || "",
    coverage_type: insurance?.coverage_type || "",
    premium_amount: insurance?.premium_amount?.toString() || "",
    start_date: insurance?.start_date || "",
    end_date: insurance?.end_date || "",
    document_url: insurance?.document_url || "",
    notes: insurance?.notes || "",
  });

  const [formData, setFormData] = useState(getInitialFormData);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [inputCurrency, setInputCurrency] = useState(baseCurrencyCode);

  useEffect(() => {
    if (open) {
      setFormData(getInitialFormData());
      setSelectedFile(null);
      setInputCurrency(baseCurrencyCode);
    }
  }, [open, insurance]);

  const enteredAmount = parseFloat(formData.premium_amount) || 0;
  const convertedAmount = convertToBaseCurrency(enteredAmount, inputCurrency, baseCurrencyCode, settings);
  const showConversion = inputCurrency !== baseCurrencyCode && enteredAmount > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUploading(true);

    try {
      let documentUrl = formData.document_url;

      if (selectedFile) {
        documentUrl = await uploadInsuranceDocument(selectedFile, vehicleId);
      }

      const finalAmount = convertToBaseCurrency(
        parseFloat(formData.premium_amount) || 0,
        inputCurrency,
        baseCurrencyCode,
        settings
      );

      let notes = formData.notes || "";
      if (inputCurrency !== baseCurrencyCode && enteredAmount > 0) {
        const currConfig = SUPPORTED_CURRENCIES.find((c) => c.code === inputCurrency);
        const origInfo = `Paid: ${currConfig?.symbol || ""}${parseFloat(formData.premium_amount).toFixed(2)} ${inputCurrency}`;
        notes = notes ? `${notes}\n${origInfo}` : origInfo;
      }

      const insuranceData = {
        vehicle_id: vehicleId,
        policy_number: formData.policy_number,
        provider: formData.provider,
        coverage_type: formData.coverage_type || null,
        premium_amount: finalAmount,
        start_date: formData.start_date,
        end_date: formData.end_date,
        document_url: documentUrl || null,
        notes: notes || null,
      };

      if (insurance) {
        await updateMutation.mutateAsync({ id: insurance.id, ...insuranceData });
        toast.success(t("messages.updateSuccess"));
      } else {
        await createMutation.mutateAsync(insuranceData);
        toast.success(t("messages.saveSuccess"));
      }

      onOpenChange(false);
    } catch (error) {
      toast.error(t("messages.saveFailed"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const isEditing = !!insurance;
  const isPending = createMutation.isPending || updateMutation.isPending || isUploading;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Insurance Policy" : "Add Insurance Policy"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="provider">Provider *</Label>
              <Input
                id="provider"
                value={formData.provider}
                onChange={(e) =>
                  setFormData({ ...formData, provider: e.target.value })
                }
                placeholder="e.g., Allianz, AXA"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="policy_number">Policy Number *</Label>
              <Input
                id="policy_number"
                value={formData.policy_number}
                onChange={(e) =>
                  setFormData({ ...formData, policy_number: e.target.value })
                }
                placeholder="e.g., POL-123456"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="coverage_type">Coverage Type</Label>
              <Select
                value={formData.coverage_type}
                onValueChange={(value) =>
                  setFormData({ ...formData, coverage_type: value })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select coverage" />
                </SelectTrigger>
                <SelectContent>
                  {COVERAGE_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="premium_amount">Premium Amount *</Label>
              <div className="flex gap-2">
                <Input
                  id="premium_amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.premium_amount}
                  onChange={(e) =>
                    setFormData({ ...formData, premium_amount: e.target.value })
                  }
                  placeholder="0.00"
                  required
                  className="flex-1"
                />
                <Select value={inputCurrency} onValueChange={setInputCurrency}>
                  <SelectTrigger className="w-[90px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {showConversion && (
                <p className="text-xs text-muted-foreground">
                  = {formatCurrency(convertedAmount, baseCurrencyCode)} (base)
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start_date">Start Date *</Label>
              <Input
                id="start_date"
                type="date"
                value={formData.start_date}
                onChange={(e) =>
                  setFormData({ ...formData, start_date: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end_date">End Date *</Label>
              <Input
                id="end_date"
                type="date"
                value={formData.end_date}
                onChange={(e) =>
                  setFormData({ ...formData, end_date: e.target.value })
                }
                required
              />
            </div>
          </div>

          {/* Document Upload */}
          <div className="space-y-2">
            <Label>Insurance Document</Label>
            <div className="border-2 border-dashed rounded-lg p-4">
              {selectedFile ? (
                <div className="flex items-center justify-between bg-muted/50 rounded-lg p-2">
                  <div className="flex items-center gap-2">
                    <File className="h-5 w-5 text-muted-foreground" />
                    <span className="text-sm font-medium">{selectedFile.name}</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={removeFile}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : formData.document_url ? (
                <div className="flex items-center justify-between">
                  <a
                    href={formData.document_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    <File className="h-5 w-5" />
                    <span className="text-sm">View current document</span>
                  </a>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setFormData({ ...formData, document_url: "" })}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div
                  className="flex flex-col items-center justify-center cursor-pointer py-4"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">
                    Click to upload document
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    PDF, JPG, PNG up to 10MB
                  </p>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={handleFileSelect}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t("common.notes")}</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) =>
                setFormData({ ...formData, notes: e.target.value })
              }
              placeholder="Additional notes..."
              rows={2}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? t("common.loading") : t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
