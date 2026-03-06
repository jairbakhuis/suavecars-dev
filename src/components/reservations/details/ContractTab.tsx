import { useState } from "react";
import { useTenant } from "@/contexts/TenantContext";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Contract } from "@/hooks/use-contracts";
import { Reservation } from "@/hooks/use-reservations";
import { useReservationExtras } from "@/hooks/use-rental-extras";
import { useBusinessSettings, useSettings } from "@/hooks/use-settings";
import { useInvoices, Invoice } from "@/hooks/use-invoices";
import { useDualCurrency } from "@/hooks/use-dual-currency";
import { useDamageReports } from "@/hooks/use-damage-reports";
import { useReservationInspections } from "@/hooks/use-vehicle-inspections";
import { supabase } from "@/integrations/supabase/client";
import { SignedDocumentUpload } from "@/components/contracts/SignedDocumentUpload";
import { ContractData } from "@/lib/contract-template";
import {
  downloadReturnDocument,
  generateReturnDocumentHtml,
  ReturnDocumentData,
  ReturnDamageMarker,
} from "@/lib/return-document-generator";
import {
  ContractOnlyPdfData,
  downloadContractOnlyPdf,
  downloadMergedPackagePdf,
  InvoiceLineItem,
  InvoicePDFData,
  MergedPackageData,
  viewContractOnlyPdf,
  viewMergedPackagePdf,
} from "@/lib/invoice-pdf-generator";
import {
  Download,
  Eye,
  FileText,
  Loader2,
  Send,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

interface ContractTabProps {
  contract: Contract | undefined;
  reservation: Reservation;
}

export function ContractTab({ contract, reservation }: ContractTabProps) {
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const { tenantLogoUrl, tenantName } = useTenant();
  const { showDual, dualCurrencyCode } = useDualCurrency();
  const { getSetting } = useSettings();

  const { data: reservationExtras = [] } = useReservationExtras(reservation.id);
  const { data: settings = [] } = useBusinessSettings();
  const { data: invoices = [] } = useInvoices();
  const { data: allDamageReports = [] } = useDamageReports();
  const { data: inspections = [] } = useReservationInspections(reservation.id);

  // Get damage reports for this reservation
  const reservationDamageReports = allDamageReports.filter(
    (d) => d.reservation_id === reservation.id
  );

  // Get pickup inspection for this reservation
  const pickupInspection = inspections.find(
    (i) => i.inspection_type === "pickup" || i.inspection_type === "check_out"
  );

  // Get return inspection for this reservation
  const returnInspection = inspections.find(
    (i) => i.inspection_type === "return" || i.inspection_type === "check_in"
  );

  // Get custom template and company info from settings
  const customTemplate = settings.find((s) => s.key === "contract_template")?.value;
  const companyName = settings.find((s) => s.key === "business_name")?.value || tenantName || "Rental Company";
  const companyAddress = settings.find((s) => s.key === "business_address")?.value;
  const companyPhone = settings.find((s) => s.key === "business_phone")?.value || settings.find((s) => s.key === "whatsapp_number")?.value;
  const companyEmail = settings.find((s) => s.key === "business_email")?.value;
  const companyKvk = settings.find((s) => s.key === "company_kvk")?.value || settings.find((s) => s.key === "kvk")?.value;
  const companyCrib = settings.find((s) => s.key === "company_crib")?.value || settings.find((s) => s.key === "crib_number")?.value;
  const taxRateSetting = settings.find((s) => s.key === "tax_rate")?.value;
  const taxRate = taxRateSetting ? parseFloat(taxRateSetting) : 0;
  const currencyCode = settings.find((s) => s.key === "currency")?.value || "EUR";
  const companySignatureUrl = settings.find((s) => s.key === "company_signature_url")?.value || undefined;
  const documentMode = getSetting("document_mode", "separate");
  const isMergedMode = documentMode === "merged";

  const dualRate = (() => {
    if (!showDual || !dualCurrencyCode) return undefined;
    const rateSetting = getSetting(`exchange_rate_${dualCurrencyCode}`, "");
    const parsed = parseFloat(rateSetting);
    if (!isNaN(parsed) && parsed > 0) return parsed;
    const DEFAULT_RATES: Record<string, number> = { USD: 1, EUR: 0.92, XCG: 1.79 };
    const fromToUsd = DEFAULT_RATES[currencyCode] || 1;
    const toToUsd = DEFAULT_RATES[dualCurrencyCode] || 1;
    return toToUsd / fromToUsd;
  })();

  const rentalInvoice = invoices.find((inv) => inv.reservation_id === reservation.id && inv.invoice_type === "rental");

  const client = reservation.clients;
  const vehicle = reservation.vehicles;
  const carModel = vehicle?.car_models;

  const startDate = new Date(reservation.start_date);
  const endDate = new Date(reservation.end_date);
  const rentalDays = Math.ceil(
    (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  const buildContractData = (): ContractData | null => {
    if (!client || !vehicle || !carModel) return null;

    const extras = reservationExtras.map((re) => ({
      name: re.rental_extras?.name || "Unknown",
      quantity: re.quantity,
      totalPrice: re.total_price,
    }));

    const pickupFee = reservation.pickup_location?.pickup_fee || 0;
    const dropoffFee = reservation.return_location?.dropoff_fee || 0;
    const rentalSubtotal = reservation.daily_rate * rentalDays;
    const extrasTotal = extras.reduce((sum, item) => sum + item.totalPrice, 0);
    const preTaxSubtotal = rentalSubtotal + extrasTotal + pickupFee + dropoffFee;
    const taxAmount = preTaxSubtotal * (taxRate / 100);

    return {
      contractNumber: contract?.contract_number || reservation.reservation_number,
      date: new Date(contract?.created_at || reservation.created_at),
      companyName,
      companyAddress,
      companyPhone,
      companyEmail,
      clientName: `${client.first_name || ""} ${client.last_name || ""}`.trim(),
      clientPhone: client.phone || "",
      clientEmail: client.email || "",
      clientAddress: [client.address, client.city, client.country].filter(Boolean).join(", ") || undefined,
      clientIdType: client.id_type || undefined,
      clientIdNumber: client.id_number || undefined,
      clientLicenseNumber: client.driver_license_number || undefined,
      clientLicenseExpiry: client.driver_license_expiry || undefined,
      clientDob: client.date_of_birth || undefined,
      vehicleBrand: carModel.brand || "",
      vehicleModel: carModel.model || "",
      vehicleYear: carModel.year || undefined,
      vehicleLicensePlate: vehicle.license_plate || "",
      vehicleColor: vehicle.color || undefined,
      vehicleVin: vehicle.vin || undefined,
      startDate,
      endDate,
      pickupLocation: reservation.pickup_location?.name
        ? [
            reservation.pickup_location.name,
            reservation.pickup_location_details ? `/ ${reservation.pickup_location_details}` : '',
            reservation.pickup_location.is_self_pickup ? '(Self Pickup)' : '',
          ].filter(Boolean).join(' ')
        : undefined,
      returnLocation: reservation.return_location?.name
        ? [
            reservation.return_location.name,
            (reservation as any).return_location_details ? `/ ${(reservation as any).return_location_details}` : '',
            reservation.return_location.is_self_pickup ? '(Self Pickup)' : '',
          ].filter(Boolean).join(' ')
        : undefined,
      dailyRate: reservation.daily_rate,
      rentalDays,
      rentalSubtotal,
      extras,
      pickupFee,
      dropoffFee,
      subtotal: preTaxSubtotal,
      totalAmount: preTaxSubtotal + taxAmount,
      depositAmount: reservation.deposit_amount || undefined,
      taxRate,
      taxAmount,
      companySignatureUrl,
    };
  };

  const buildRentalInvoicePdfData = (): InvoicePDFData | null => {
    if (!rentalInvoice || !client) return null;

    const enrichedInvoice: Invoice = {
      ...rentalInvoice,
      reservations: reservation,
      clients: client,
    };

    const extrasLineItems: InvoiceLineItem[] = reservationExtras.map((re) => ({
      description: re.rental_extras?.name || "Extra",
      quantity: re.quantity || 1,
      unitPrice: re.unit_price || 0,
      total: re.total_price || 0,
    }));

    const downpaymentEnabled = getSetting("downpayment_enabled", "false") === "true";
    const downpaymentAmount = parseFloat(getSetting("downpayment_amount", "0"));
    const downpaymentBankName = getSetting("downpayment_bank_name", "") || undefined;
    const downpaymentBankAccount = getSetting("downpayment_bank_account", "") || undefined;
    const downpaymentBankHolder = getSetting("downpayment_bank_holder", "") || undefined;
    const downpaymentBicSwift = getSetting("downpayment_bic_swift", "") || undefined;

    return {
      invoice: enrichedInvoice,
      companyInfo: {
        name: companyName,
        address: companyAddress,
        phone: companyPhone,
        email: companyEmail,
        kvk: companyKvk,
        cribNumber: companyCrib,
      },
      taxRate,
      currencyCode,
      logoUrl: tenantLogoUrl || undefined,
      dualCurrencyCode: showDual ? dualCurrencyCode : undefined,
      dualCurrencyRate: dualRate,
      extras: extrasLineItems,
      pickupFee: reservation.pickup_location?.pickup_fee || 0,
      dropoffFee: reservation.return_location?.dropoff_fee || 0,
      pickupLocationName: reservation.pickup_location?.name || undefined,
      dropoffLocationName: reservation.return_location?.name || undefined,
      downpaymentEnabled,
      downpaymentAmount,
      downpaymentBankName,
      downpaymentBankAccount,
      downpaymentBankHolder,
      downpaymentBicSwift,
    };
  };

  const buildContractOnlyPdfData = (): ContractOnlyPdfData | null => {
    const contractData = buildContractData();
    if (!contractData) return null;

    return {
      contractData,
      customTemplate,
      contractNumber: contract?.contract_number || reservation.reservation_number,
      reservationNumber: reservation.reservation_number,
      companyInfo: {
        name: companyName,
        address: companyAddress,
        phone: companyPhone,
        email: companyEmail,
      },
      logoUrl: tenantLogoUrl || undefined,
      currencyCode,
    };
  };

  const buildMergedPackageData = (): MergedPackageData | null => {
    const invoiceData = buildRentalInvoicePdfData();
    const contractData = buildContractData();
    if (!invoiceData || !contractData) return null;

    return {
      invoiceData,
      contractData,
      customTemplate,
      contractNumber: contract?.contract_number || reservation.reservation_number,
    };
  };

  const handleViewContract = async () => {
    setGeneratingPdf(true);
    try {
      if (isMergedMode) {
        const mergedData = buildMergedPackageData();
        if (!mergedData) {
          toast.error("Merged document is not available");
          return;
        }
        await viewMergedPackagePdf(mergedData);
      } else {
        const contractData = buildContractOnlyPdfData();
        if (!contractData) {
          toast.error("Contract document is not available");
          return;
        }
        await viewContractOnlyPdf(contractData);
      }
    } catch (error) {
      console.error("Error viewing document:", error);
      toast.error("Failed to view document");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadContract = async () => {
    setGeneratingPdf(true);
    try {
      if (isMergedMode) {
        const mergedData = buildMergedPackageData();
        if (!mergedData) {
          toast.error("Merged document is not available");
          return;
        }
        await downloadMergedPackagePdf(
          mergedData,
          `Rental-Package-${reservation.reservation_number}.pdf`
        );
      } else {
        const contractData = buildContractOnlyPdfData();
        if (!contractData) {
          toast.error("Contract document is not available");
          return;
        }
        await downloadContractOnlyPdf(
          contractData,
          `Contract-${contract?.contract_number || reservation.reservation_number}.pdf`
        );
      }
      toast.success("Document downloaded");
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast.error("Failed to generate PDF");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleResendContract = async () => {
    if (!client?.email) {
      toast.error("Client has no email address");
      return;
    }

    setGeneratingPdf(true);
    try {
      const { error } = await supabase.functions.invoke("send-reservation-email", {
        body: { reservationId: reservation.id },
      });

      if (error) throw error;
      toast.success("Contract email sent to client");
    } catch (error) {
      console.error("Error sending contract:", error);
      toast.error("Failed to send contract email");
    } finally {
      setGeneratingPdf(false);
    }
  };

  // Build return document data
  const buildReturnDocumentData = (): ReturnDocumentData | null => {
    if (!returnInspection || !pickupInspection || !client || !vehicle || !carModel) {
      return null;
    }

    const vehicleName = `${carModel.brand} ${carModel.model}`.trim();
    
    // Get damage reports created during return (after pickup inspection)
    const returnDamageReports = reservationDamageReports.filter((d) => {
      const reportDate = new Date(d.reported_at);
      const pickupDate = new Date(pickupInspection.inspected_at);
      return reportDate > pickupDate;
    });

    const damageMarkers: ReturnDamageMarker[] = returnDamageReports.map((d, index) => ({
      id: index + 1,
      x: d.marker_x || 0,
      y: d.marker_y || 0,
      damage_type: d.damage_type,
      severity: d.severity,
      description: d.description,
      location: (d.location_on_vehicle === "interior" ? "interior" : "exterior") as "exterior" | "interior",
    }));

    return {
      reservationNumber: reservation.reservation_number,
      vehicleName,
      licensePlate: vehicle.license_plate,
      clientName: `${client.first_name} ${client.last_name}`,
      clientPhone: client.phone,
      clientEmail: client.email || undefined,
      pickupDate: new Date(pickupInspection.inspected_at),
      returnDate: new Date(returnInspection.inspected_at),
      pickupMileage: pickupInspection.mileage,
      returnMileage: returnInspection.mileage,
      pickupFuelLevel: pickupInspection.fuel_level,
      returnFuelLevel: returnInspection.fuel_level,
      damageMarkers,
      signatureUrl: returnInspection.signature_url || undefined,
      signedAt: returnInspection.signed_at ? new Date(returnInspection.signed_at) : undefined,
      companyName,
      companyAddress: companyAddress || undefined,
      companyPhone: companyPhone || undefined,
      inspectedBy: returnInspection.inspected_by || undefined,
      logoUrl: tenantLogoUrl || undefined,
      inspectionPhotos: returnInspection.photos || undefined,
      companySignatureUrl,
    };
  };

  const handleViewReturnDocument = () => {
    const returnData = buildReturnDocumentData();
    if (!returnData) {
      toast.error("Return document not available");
      return;
    }

    const html = generateReturnDocumentHtml(returnData);
    const newWindow = window.open("", "_blank");
    if (newWindow) {
      newWindow.document.write(html);
      newWindow.document.close();
    }
  };

  const handleDownloadReturnDocument = async () => {
    const returnData = buildReturnDocumentData();
    if (!returnData) {
      toast.error("Return document not available");
      return;
    }

    setGeneratingPdf(true);
    try {
      await downloadReturnDocument(returnData);
      toast.success("Return report downloaded");
    } catch (error) {
      console.error("Error generating return PDF:", error);
      toast.error("Failed to generate return PDF");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleSendReturnDocument = async () => {
    if (!client?.email) {
      toast.error("Client has no email address");
      return;
    }

    const returnData = buildReturnDocumentData();
    if (!returnData) {
      toast.error("Return document not available");
      return;
    }

    setGeneratingPdf(true);
    try {
      const { error } = await supabase.functions.invoke("send-reservation-email", {
        body: { reservationId: reservation.id, documentType: "return" },
      });

      if (error) throw error;
      toast.success("Return report sent to client");
    } catch (error) {
      console.error("Error sending return document:", error);
      toast.error("Failed to send return report email");
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <FileText className="h-4 w-4" />
          Contract Details
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {contract ? (
          <>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label className="text-muted-foreground">Contract Number</Label>
                <p className="font-medium">{contract.contract_number}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Status</Label>
                <p className="font-medium">
                  {contract.signed_at ? (
                    <span className="text-green-600">
                      Signed on {format(new Date(contract.signed_at), "PPP")}
                    </span>
                  ) : (
                    <span className="text-amber-600">Pending Signature</span>
                  )}
                </p>
              </div>
            </div>

            <Separator />

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label className="text-muted-foreground">Start Mileage</Label>
                <p className="font-medium">
                  {contract.start_mileage?.toLocaleString() || "Not recorded"} km
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground">End Mileage</Label>
                <p className="font-medium">
                  {contract.end_mileage?.toLocaleString() || "Not recorded"} km
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label className="text-muted-foreground">Fuel Level (Start)</Label>
                <p className="font-medium capitalize">
                  {contract.fuel_level_start || "Not recorded"}
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground">Fuel Level (End)</Label>
                <p className="font-medium capitalize">
                  {contract.fuel_level_end || "Not recorded"}
                </p>
              </div>
            </div>

            {contract.insurance_type && (
              <div>
                <Label className="text-muted-foreground">Insurance Type</Label>
                <p className="font-medium capitalize">{contract.insurance_type}</p>
              </div>
            )}

            {contract.additional_drivers && contract.additional_drivers.length > 0 && (
              <div>
                <Label className="text-muted-foreground">Additional Drivers</Label>
                <p className="font-medium">{contract.additional_drivers.join(", ")}</p>
              </div>
            )}

            {contract.notes && (
              <div>
                <Label className="text-muted-foreground">Notes</Label>
                <p className="text-sm mt-1">{contract.notes}</p>
              </div>
            )}

            <Separator />

            {/* Signed Document Upload */}
            <SignedDocumentUpload contract={contract} />

            <Separator />
          </>
        ) : (
          <div className="text-center py-4 mb-4">
            <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
            <p className="text-muted-foreground">
              No contract record found. You can still view and download the contract document.
            </p>
          </div>
        )}

        {/* Contract Actions */}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleViewContract}>
            <Eye className="mr-2 h-4 w-4" />
            View Contract
          </Button>
          <Button variant="outline" onClick={handleDownloadContract} disabled={generatingPdf}>
            {generatingPdf ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            Download PDF
          </Button>
          <Button
            variant="outline"
            onClick={handleResendContract}
            disabled={generatingPdf || !client?.email}
          >
            {generatingPdf ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Email Contract to Client
          </Button>
        </div>

        {!client?.email && (
          <p className="text-sm text-muted-foreground">
            Add an email address to the client profile to send contracts via email.
          </p>
        )}

        {/* Return Document Section - Only shown if return inspection exists */}
        {returnInspection && (
          <>
            <Separator className="my-6" />
            
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-muted-foreground" />
                <h4 className="font-medium">Return Report</h4>
                <span className="text-xs text-muted-foreground">
                  Returned on {format(new Date(returnInspection.inspected_at), "PPP")}
                </span>
              </div>
              
              {returnInspection.signature_url && (
                <div className="flex items-center gap-2 text-sm text-green-600">
                  <FileText className="h-4 w-4" />
                  <span>Customer signed on {returnInspection.signed_at ? format(new Date(returnInspection.signed_at), "PPP 'at' p") : "return"}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={handleViewReturnDocument}>
                  <Eye className="mr-2 h-4 w-4" />
                  View Return Report
                </Button>
                <Button variant="outline" onClick={handleDownloadReturnDocument} disabled={generatingPdf}>
                  {generatingPdf ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="mr-2 h-4 w-4" />
                  )}
                  Download Return PDF
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSendReturnDocument}
                  disabled={generatingPdf || !client?.email}
                >
                  {generatingPdf ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="mr-2 h-4 w-4" />
                  )}
                  Email Return Report
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
