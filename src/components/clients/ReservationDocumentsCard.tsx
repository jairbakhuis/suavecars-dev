import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTenant } from "@/contexts/TenantContext";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Reservation } from "@/hooks/use-reservations";
import { Contract } from "@/hooks/use-contracts";
import { VehicleInspection } from "@/hooks/use-vehicle-inspections";
import { DamageReport } from "@/hooks/use-damage-reports";
import { Invoice } from "@/hooks/use-invoices";
import { InvoiceDetailsDialog } from "@/components/invoices/InvoiceDetailsDialog";
import { ContractData } from "@/lib/contract-template";
import { useCurrency, formatCurrency as formatCurrencyUtil } from "@/hooks/use-currency";
import {
  DocumentPackageData,
  InvoiceData,
  DamageMarkerData,
} from "@/lib/document-package-generator";
import {
  downloadReturnDocument,
  generateReturnDocumentHtml,
  ReturnDocumentData,
  ReturnDamageMarker,
} from "@/lib/return-document-generator";
import {
  downloadPickupDocument,
  PickupDocumentData,
  ExistingDamageData,
} from "@/lib/pickup-document-generator";
import {
  downloadInvoicePdf,
  viewInvoicePdf,
  InvoicePDFData,
  MergedPackageData,
  viewMergedPackagePdf,
  downloadMergedPackagePdf,
  viewContractOnlyPdf,
  downloadContractOnlyPdf,
  ContractOnlyPdfData,
} from "@/lib/invoice-pdf-generator";

import { Client } from "@/hooks/use-clients";
import { useDualCurrency } from "@/hooks/use-dual-currency";
import { useSettings } from "@/hooks/use-settings";
import {
  Download,
  Eye,
  FileText,
  ClipboardCheck,
  ArrowRight,
  ArrowLeft,
  Car,
  Fuel,
  Gauge,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";

interface ReservationDocumentsCardProps {
  reservation: Reservation;
  contract: Contract | undefined;
  client: Client;
  pickupInspection: VehicleInspection | undefined;
  returnInspection: VehicleInspection | undefined;
  damageReports: DamageReport[];
  invoices: Invoice[];
  settings: {
    companyName: string;
    companyAddress?: string;
    companyPhone?: string;
    companyEmail?: string;
    customTemplate?: string;
    taxRate: number;
    currencyCode?: string;
  };
}

export function ReservationDocumentsCard({
  reservation,
  contract,
  client,
  pickupInspection,
  returnInspection,
  damageReports,
  invoices,
  settings,
}: ReservationDocumentsCardProps) {
  const vehicle = reservation.vehicles;
  const carModel = vehicle?.car_models;
  const vehicleName = `${carModel?.brand || ""} ${carModel?.model || ""}`.trim();
  const currencyCode = settings.currencyCode || "EUR";
  const { tenantLogoUrl } = useTenant();
  const { showDual, dualCurrencyCode, formatDual } = useDualCurrency();
  const { getSetting: getSettingFn } = useSettings();
  const documentMode = getSettingFn("document_mode", "separate");
  const isMergedMode = documentMode === "merged";
  const dualRate = (() => {
    if (!showDual || !dualCurrencyCode) return undefined;
    const rateSetting = getSettingFn(`exchange_rate_${dualCurrencyCode}`, "");
    const parsed = parseFloat(rateSetting);
    if (!isNaN(parsed) && parsed > 0) return parsed;
    // Fallback: use default rates (same logic as useDualCurrency hook)
    const DEFAULT_RATES: Record<string, number> = { USD: 1, EUR: 0.92, XCG: 1.79 };
    const baseCurrency = currencyCode || "EUR";
    const fromToUsd = DEFAULT_RATES[baseCurrency] || 1;
    const toToUsd = DEFAULT_RATES[dualCurrencyCode] || 1;
    return toToUsd / fromToUsd;
  })();
  const formatCurrency = (amount: number) => formatCurrencyUtil(amount, currencyCode);

  // Fetch reservation extras for this reservation
  const { data: reservationExtras } = useQuery({
    queryKey: ["reservation-extras", reservation.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reservation_extras")
        .select("*, rental_extras(name)")
        .eq("reservation_id", reservation.id);
      if (error) throw error;
      return data || [];
    },
  });

  // Convert reservation extras to InvoiceLineItem format
  const extrasLineItems = (reservationExtras || []).map((ext: any) => ({
    description: ext.rental_extras?.name || "Extra",
    quantity: ext.quantity || 1,
    unitPrice: ext.unit_price || 0,
    total: ext.total_price || 0,
  }));

  // Downpayment settings for invoice PDF
  const dpEnabled = getSettingFn("downpayment_enabled", "false") === "true";
  const dpAmount = parseFloat(getSettingFn("downpayment_amount", "0"));
  const dpBankName = getSettingFn("downpayment_bank_name", "") || undefined;
  const dpBankAccount = getSettingFn("downpayment_bank_account", "") || undefined;
  const dpBicSwift = getSettingFn("downpayment_bic_swift", "") || undefined;

  // Pickup/dropoff fees
  const resPickupFee = reservation.pickup_location?.pickup_fee || 0;
  const resDropoffFee = reservation.return_location?.dropoff_fee || 0;
  const resPickupLocName = reservation.pickup_location?.name || undefined;
  const resDropoffLocName = reservation.return_location?.name || undefined;

  // Common invoice PDF fields
  const commonInvoicePdfFields = {
    pickupFee: resPickupFee,
    dropoffFee: resDropoffFee,
    pickupLocationName: resPickupLocName,
    dropoffLocationName: resDropoffLocName,
    downpaymentEnabled: dpEnabled,
    downpaymentAmount: dpAmount,
    downpaymentBankName: dpBankName,
    downpaymentBankAccount: dpBankAccount,
    downpaymentBicSwift: dpBicSwift,
  };

  // Separate rental, damage, and settlement invoices
  const rentalInvoice = invoices.find((inv) => inv.invoice_type === "rental");
  const damageInvoice = invoices.find((inv) => inv.invoice_type === "damage");
  const settlementInvoice = invoices.find((inv) => inv.invoice_type === "settlement");

  // Use the same invoice dialog everywhere (Invoices page + here)
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [invoiceDialogId, setInvoiceDialogId] = useState<string | null>(null);

  // Build document package data for contract
  const buildDocumentPackageData = (): DocumentPackageData | null => {
    if (!contract || !vehicle || !carModel) return null;

    const startDate = new Date(reservation.start_date);
    const endDate = new Date(reservation.end_date);
    const rentalDays = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    const lineItems: InvoiceData["lineItems"] = [
      {
        description: `Vehicle Rental - ${rentalDays} day${rentalDays !== 1 ? "s" : ""}`,
        quantity: rentalDays,
        unitPrice: reservation.daily_rate,
        total: reservation.daily_rate * rentalDays,
      },
    ];

    const pickupFee = reservation.pickup_location?.pickup_fee || 0;
    const dropoffFee = reservation.return_location?.dropoff_fee || 0;
    if (pickupFee > 0) {
      lineItems.push({
        description: "Pickup Fee",
        quantity: 1,
        unitPrice: pickupFee,
        total: pickupFee,
      });
    }
    if (dropoffFee > 0) {
      lineItems.push({
        description: "Drop-off Fee",
        quantity: 1,
        unitPrice: dropoffFee,
        total: dropoffFee,
      });
    }

    const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
    const taxAmount = subtotal * (settings.taxRate / 100);
    const total = subtotal + taxAmount;

    // Get pickup damages for the condition report
    const pickupDamages = damageReports.filter((d) => {
      if (!pickupInspection) return false;
      const reportDate = new Date(d.reported_at);
      const pickupDate = new Date(pickupInspection.inspected_at);
      // Damages reported around pickup time (within 5 minutes)
      return Math.abs(reportDate.getTime() - pickupDate.getTime()) < 5 * 60 * 1000;
    });

    const damageMarkers: DamageMarkerData[] = pickupDamages.map((d, index) => ({
      id: index + 1,
      x: d.marker_x || 0,
      y: d.marker_y || 0,
      damage_type: d.damage_type,
      severity: d.severity,
      description: d.description,
      location: (d.location_on_vehicle === "interior" ? "interior" : "exterior") as "exterior" | "interior",
    }));

    const contractData: ContractData = {
      contractNumber: contract.contract_number,
      date: new Date(contract.created_at),
      companyName: settings.companyName,
      companyAddress: settings.companyAddress,
      companyPhone: settings.companyPhone,
      companyEmail: settings.companyEmail,
      clientName: `${client.first_name} ${client.last_name}`.trim(),
      clientPhone: client.phone,
      clientEmail: client.email || "",
      clientAddress: [client.address, client.city, client.country]
        .filter(Boolean)
        .join(", ") || undefined,
      clientIdType: client.id_type || undefined,
      clientIdNumber: client.id_number || undefined,
      clientLicenseNumber: client.driver_license_number || undefined,
      clientLicenseExpiry: client.driver_license_expiry || undefined,
      clientDob: client.date_of_birth || undefined,
      vehicleBrand: carModel.brand,
      vehicleModel: carModel.model,
      vehicleYear: carModel.year || undefined,
      vehicleLicensePlate: vehicle.license_plate,
      vehicleColor: vehicle.color || undefined,
      vehicleVin: vehicle.vin || undefined,
      startDate,
      endDate,
      pickupLocation: reservation.pickup_location?.name,
      returnLocation: reservation.return_location?.name,
      dailyRate: reservation.daily_rate,
      rentalDays,
      rentalSubtotal: reservation.daily_rate * rentalDays,
      extras: [],
      pickupFee,
      dropoffFee,
      subtotal: total,
      totalAmount: total,
      depositAmount: reservation.deposit_amount || undefined,
      taxRate: settings.taxRate,
      taxAmount,
    };

    const invoiceData: InvoiceData = {
      invoiceNumber: rentalInvoice?.invoice_number || `INV-${reservation.reservation_number}`,
      invoiceDate: rentalInvoice ? new Date(rentalInvoice.created_at) : new Date(),
      dueDate: rentalInvoice?.due_date ? new Date(rentalInvoice.due_date) : undefined,
      clientName: contractData.clientName,
      clientAddress: contractData.clientAddress,
      clientPhone: contractData.clientPhone,
      clientEmail: contractData.clientEmail,
      reservationNumber: reservation.reservation_number,
      contractNumber: contract.contract_number,
      vehicle: vehicleName,
      licensePlate: vehicle.license_plate,
      rentalPeriod: { start: startDate, end: endDate },
      lineItems,
      subtotal,
      taxRate: settings.taxRate,
      taxAmount,
      total,
      depositAmount: reservation.deposit_amount || undefined,
      companyInfo: {
        name: settings.companyName,
        address: settings.companyAddress,
        phone: settings.companyPhone,
        email: settings.companyEmail,
      },
    };

    return {
      invoice: invoiceData,
      contract: contractData,
      customTemplate: settings.customTemplate,
      damageMarkers,
      vehicleName,
      licensePlate: vehicle.license_plate,
      inspectionDate: pickupInspection ? new Date(pickupInspection.inspected_at) : undefined,
      signatureUrl: contract.signature_url || undefined,
      signedAt: contract.signed_at ? new Date(contract.signed_at) : undefined,
      currencyCode: settings.currencyCode || "EUR",
      logoUrl: tenantLogoUrl || undefined,
    };
  };

  // Build return document data
  const buildReturnDocumentData = (): ReturnDocumentData | null => {
    if (!returnInspection || !pickupInspection || !vehicle || !carModel) {
      return null;
    }

    // Get damage reports recorded during return inspection only (within 5 minutes of return)
    const returnDamageReports = damageReports.filter((d) => {
      const reportDate = new Date(d.reported_at);
      const returnDate = new Date(returnInspection.inspected_at);
      // Damages reported around return time (within 5 minutes)
      return Math.abs(reportDate.getTime() - returnDate.getTime()) < 5 * 60 * 1000;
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
      companyName: settings.companyName,
      companyAddress: settings.companyAddress,
      companyPhone: settings.companyPhone,
      inspectedBy: returnInspection.inspected_by || undefined,
      logoUrl: tenantLogoUrl || undefined,
      inspectionPhotos: returnInspection.photos || undefined,
    };
  };

  // Build contract-only PDF data
  const buildContractOnlyPdfData = (): ContractOnlyPdfData | null => {
    const data = buildDocumentPackageData();
    if (!data || !contract) return null;
    return {
      contractData: data.contract,
      customTemplate: data.customTemplate,
      contractNumber: contract.contract_number,
      reservationNumber: reservation.reservation_number,
      companyInfo: {
        name: settings.companyName,
        address: settings.companyAddress,
        phone: settings.companyPhone,
        email: settings.companyEmail,
      },
      logoUrl: data.logoUrl,
      currencyCode: data.currencyCode,
    };
  };

  // Handlers
  const handleViewContract = async () => {
    const data = buildContractOnlyPdfData();
    if (!data) {
      toast.error("Contract document not available");
      return;
    }
    try {
      await viewContractOnlyPdf(data);
    } catch (error) {
      console.error("Failed to view contract:", error);
      toast.error("Failed to view contract");
    }
  };

  const handleDownloadContract = async () => {
    const data = buildContractOnlyPdfData();
    if (!data) {
      toast.error("Contract document not available");
      return;
    }
    try {
      await downloadContractOnlyPdf(data, `Contract-${contract?.contract_number}.pdf`);
      toast.success("Contract downloaded");
    } catch (error) {
      toast.error("Failed to download contract");
    }
  };

  const handleViewReturnDocument = () => {
    const data = buildReturnDocumentData();
    if (!data) {
      toast.error("Return document not available");
      return;
    }
    const html = generateReturnDocumentHtml(data);
    const newWindow = window.open("", "_blank");
    if (newWindow) {
      newWindow.document.write(html);
      newWindow.document.close();
    }
  };

  const handleDownloadReturnDocument = async () => {
    const data = buildReturnDocumentData();
    if (!data) {
      toast.error("Return document not available");
      return;
    }
    try {
      await downloadReturnDocument(data);
      toast.success("Return report downloaded");
    } catch (error) {
      toast.error("Failed to download return report");
    }
  };

  // Build pickup document data
  const buildPickupDocumentData = (): PickupDocumentData | null => {
    if (!pickupInspection || !vehicle || !carModel || !contract) return null;

    const existingDamages: ExistingDamageData[] = damageReports
      .filter((d) => {
        const reportDate = new Date(d.reported_at);
        const pickupDate = new Date(pickupInspection.inspected_at);
        return Math.abs(reportDate.getTime() - pickupDate.getTime()) < 5 * 60 * 1000;
      })
      .map((d) => ({
        id: d.id,
        damage_type: d.damage_type,
        severity: d.severity,
        description: d.description,
        location_on_vehicle: d.location_on_vehicle,
        marker_x: d.marker_x,
        marker_y: d.marker_y,
        reported_at: d.reported_at,
      }));

    return {
      reservationNumber: reservation.reservation_number,
      contractNumber: contract.contract_number,
      vehicleName,
      licensePlate: vehicle.license_plate,
      clientName: `${client.first_name} ${client.last_name}`,
      clientPhone: client.phone,
      clientEmail: client.email || undefined,
      pickupDate: new Date(pickupInspection.inspected_at),
      returnDate: new Date(reservation.end_date),
      pickupMileage: pickupInspection.mileage,
      fuelLevel: pickupInspection.fuel_level,
      existingDamages,
      signatureUrl: pickupInspection.signature_url || undefined,
      signedAt: pickupInspection.signed_at ? new Date(pickupInspection.signed_at) : undefined,
      companyName: settings.companyName,
      companyAddress: settings.companyAddress,
      companyPhone: settings.companyPhone,
      inspectedBy: pickupInspection.inspected_by || undefined,
      totalAmount: reservation.total_amount,
      depositAmount: reservation.deposit_amount || undefined,
      paymentStatus: rentalInvoice?.payment_status === "paid" ? "paid" : rentalInvoice?.payment_status === "partial" ? "partial" : "pending",
      amountPaid: rentalInvoice?.amount_paid || undefined,
      amountRemaining: rentalInvoice ? rentalInvoice.total_amount - (rentalInvoice.amount_paid || 0) : undefined,
      currencyCode: settings.currencyCode || "EUR",
      logoUrl: tenantLogoUrl || undefined,
      inspectionPhotos: pickupInspection.photos || undefined,
    };
  };

  const handleViewPickupDocument = async () => {
    const data = buildPickupDocumentData();
    if (!data) {
      toast.error("Pickup document not available");
      return;
    }
    // Open window synchronously to avoid popup blockers
    const newWindow = window.open("", "_blank");
    try {
      const { generatePickupDocumentPdf } = await import("@/lib/pickup-document-generator");
      const blob = await generatePickupDocumentPdf(data);
      const url = URL.createObjectURL(blob);
      if (newWindow) {
        newWindow.location.href = url;
      }
    } catch (error) {
      console.error("Failed to view pickup document:", error);
      if (newWindow) newWindow.close();
      toast.error("Failed to view pickup document");
    }
  };

  const handleDownloadPickupDocument = async () => {
    const data = buildPickupDocumentData();
    if (!data) {
      toast.error("Pickup document not available");
      return;
    }
    try {
      await downloadPickupDocument(data, `Pickup-${reservation.reservation_number}.pdf`);
      toast.success("Pickup inspection downloaded");
    } catch (error) {
      toast.error("Failed to download pickup document");
    }
  };

  const formatFuelLevel = (level: string) => {
    return level.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase());
  };

  // Build damage invoice PDF data
  const buildDamageInvoicePdfData = (): InvoicePDFData | null => {
    if (!damageInvoice) return null;
    const enrichedInvoice: Invoice = {
      ...damageInvoice,
      reservations: reservation,
      clients: client,
    };
    return {
      invoice: enrichedInvoice,
      companyInfo: {
        name: settings.companyName,
        address: settings.companyAddress,
        phone: settings.companyPhone,
        email: settings.companyEmail,
      },
      taxRate: settings.taxRate,
      currencyCode: settings.currencyCode || "EUR",
      logoUrl: tenantLogoUrl || undefined,
      dualCurrencyCode: showDual ? dualCurrencyCode : undefined,
      dualCurrencyRate: dualRate,
      ...commonInvoicePdfFields,
    };
  };

  // Build settlement invoice PDF data
  const buildSettlementInvoicePdfData = (): InvoicePDFData | null => {
    if (!settlementInvoice) return null;
    const enrichedInvoice: Invoice = {
      ...settlementInvoice,
      reservations: reservation,
      clients: client,
    };
    return {
      invoice: enrichedInvoice,
      companyInfo: {
        name: settings.companyName,
        address: settings.companyAddress,
        phone: settings.companyPhone,
        email: settings.companyEmail,
      },
      taxRate: settings.taxRate,
      currencyCode: settings.currencyCode || "EUR",
      logoUrl: tenantLogoUrl || undefined,
      dualCurrencyCode: showDual ? dualCurrencyCode : undefined,
      dualCurrencyRate: dualRate,
      ...commonInvoicePdfFields,
    };
  };

  // Build rental invoice PDF data
  const buildRentalInvoicePdfData = (): InvoicePDFData | null => {
    if (!rentalInvoice) return null;
    const enrichedInvoice: Invoice = {
      ...rentalInvoice,
      reservations: reservation,
      clients: client,
    };
    return {
      invoice: enrichedInvoice,
      companyInfo: {
        name: settings.companyName,
        address: settings.companyAddress,
        phone: settings.companyPhone,
        email: settings.companyEmail,
      },
      taxRate: settings.taxRate,
      currencyCode: settings.currencyCode || "EUR",
      logoUrl: tenantLogoUrl || undefined,
      dualCurrencyCode: showDual ? dualCurrencyCode : undefined,
      dualCurrencyRate: dualRate,
      extras: extrasLineItems,
      ...commonInvoicePdfFields,
    };
  };

  const handleViewRentalInvoice = async () => {
    const data = buildRentalInvoicePdfData();
    if (!data) { toast.error("Rental invoice not available"); return; }
    try { await viewInvoicePdf(data); } catch (error) { console.error("Failed to view rental invoice:", error); toast.error("Failed to view rental invoice"); }
  };

  const handleDownloadRentalInvoice = async () => {
    const data = buildRentalInvoicePdfData();
    if (!data) { toast.error("Rental invoice not available"); return; }
    try { await downloadInvoicePdf(data, `invoice-${rentalInvoice?.invoice_number}.pdf`); toast.success("Rental invoice downloaded"); } catch (error) { console.error("Failed to download rental invoice:", error); toast.error("Failed to download rental invoice"); }
  };

  // Build merged package data (same format as customer receives)
  const buildMergedPackageData = (): MergedPackageData | null => {
    const invoiceData = buildRentalInvoicePdfData();
    const contractResult = buildContractOnlyPdfData();
    if (!invoiceData || !contractResult) return null;
    return {
      invoiceData,
      contractData: contractResult.contractData,
      customTemplate: contractResult.customTemplate,
      contractNumber: contract?.contract_number || "",
    };
  };

  // Merged document handlers — use the same generateMergedPackagePdf as customer emails
  const handleViewMergedDocument = async () => {
    const data = buildMergedPackageData();
    if (!data) { toast.error("No documents available"); return; }
    try {
      await viewMergedPackagePdf(data);
    } catch (error) {
      console.error("Failed to view merged document:", error);
      toast.error("Failed to view document");
    }
  };

  const handleDownloadMergedDocument = async () => {
    const data = buildMergedPackageData();
    if (!data) { toast.error("No documents available"); return; }
    try {
      await downloadMergedPackagePdf(data, `Rental-Package-${reservation.reservation_number}.pdf`);
      toast.success("Rental package downloaded");
    } catch (error) {
      console.error("Failed to download merged document:", error);
      toast.error("Failed to download document");
    }
  };

  const handleViewDamageInvoice = async () => {
    const data = buildDamageInvoicePdfData();
    if (!data) {
      toast.error("Damage invoice not available");
      return;
    }
    try {
      await viewInvoicePdf(data);
    } catch (error) {
      console.error("Failed to view damage invoice:", error);
      toast.error("Failed to view damage invoice");
    }
  };

  const handleDownloadDamageInvoice = async () => {
    const data = buildDamageInvoicePdfData();
    if (!data) {
      toast.error("Damage invoice not available");
      return;
    }
    try {
      await downloadInvoicePdf(data, `damage-invoice-${damageInvoice?.invoice_number}.pdf`);
      toast.success("Damage invoice downloaded");
    } catch (error) {
      console.error("Failed to download damage invoice:", error);
      toast.error("Failed to download damage invoice");
    }
  };

  const handleViewSettlementInvoice = async () => {
    const data = buildSettlementInvoicePdfData();
    if (!data) {
      toast.error("Settlement invoice not available");
      return;
    }
    try {
      await viewInvoicePdf(data);
    } catch (error) {
      console.error("Failed to view settlement invoice:", error);
      toast.error("Failed to view settlement invoice");
    }
  };

  const handleDownloadSettlementInvoice = async () => {
    const data = buildSettlementInvoicePdfData();
    if (!data) {
      toast.error("Settlement invoice not available");
      return;
    }
    try {
      await downloadInvoicePdf(data, `Settlement-${settlementInvoice?.invoice_number}.pdf`);
      toast.success("Settlement invoice downloaded");
    } catch (error) {
      console.error("Failed to download settlement invoice:", error);
      toast.error("Failed to download settlement invoice");
    }
  };

  return (
    <div className="space-y-4">
      {/* Reservation Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">Reservation #</span>
          <p className="font-mono font-medium">{reservation.reservation_number}</p>
        </div>
        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">Vehicle</span>
          <p className="font-medium">{vehicleName}</p>
        </div>
        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">Total Amount</span>
          <p className="font-medium">{formatCurrency(reservation.total_amount)}</p>
        </div>
        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">Period</span>
          <p className="text-xs">
            {format(new Date(reservation.start_date), "MMM d")} - {format(new Date(reservation.end_date), "MMM d, yyyy")}
          </p>
        </div>
      </div>

      <Separator />

      {/* Documents Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Merged: Single Rental Package card */}
        {isMergedMode ? (
          <Card className={(contract || rentalInvoice) ? "border-green-200 bg-green-50/30 sm:col-span-2" : "border-dashed sm:col-span-2"}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Rental Package
                {contract?.signed_at && (
                  <Badge variant="outline" className="text-green-600 text-xs ml-auto">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Complete
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(contract || rentalInvoice) ? (
                <>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    {contract && <p>Contract #: <span className="font-mono text-foreground">{contract.contract_number}</span></p>}
                    {rentalInvoice && <p>Invoice #: <span className="font-mono text-foreground">{rentalInvoice.invoice_number}</span></p>}
                    {rentalInvoice && <p>Total: <span className="font-medium text-foreground">{formatCurrency(rentalInvoice.total_amount)}</span></p>}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleViewMergedDocument}>
                      <Eye className="h-3 w-3 mr-1" />
                      View
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleDownloadMergedDocument}>
                      <Download className="h-3 w-3 mr-1" />
                      PDF
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground text-center py-2">No documents generated</p>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Contract Document */}
            <Card className={contract ? "border-green-200 bg-green-50/30" : "border-dashed"}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Rental Contract
                  {contract?.signed_at && (
                    <Badge variant="outline" className="text-green-600 text-xs ml-auto">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Signed
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {contract ? (
                  <>
                    <div className="text-xs space-y-1 text-muted-foreground">
                      <p>Contract #: <span className="font-mono text-foreground">{contract.contract_number}</span></p>
                      {contract.signed_at && (
                        <p>Signed: {format(new Date(contract.signed_at), "MMM d, yyyy HH:mm")}</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleViewContract}>
                        <Eye className="h-3 w-3 mr-1" />
                        View
                      </Button>
                      <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleDownloadContract}>
                        <Download className="h-3 w-3 mr-1" />
                        PDF
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground text-center py-2">No contract generated</p>
                )}
              </CardContent>
            </Card>

            {/* Rental Invoice */}
            <Card className={rentalInvoice ? "border-purple-200 bg-purple-50/30" : "border-dashed"}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4" />
                  Rental Invoice
                  {rentalInvoice && (
                    <Badge 
                      variant="outline" 
                      className={`text-xs ml-auto ${
                        rentalInvoice.payment_status === "paid" 
                          ? "text-green-600" 
                          : rentalInvoice.payment_status === "partial"
                          ? "text-amber-600"
                          : "text-muted-foreground"
                      }`}
                    >
                      {rentalInvoice.payment_status === "paid" && <CheckCircle2 className="h-3 w-3 mr-1" />}
                      {rentalInvoice.payment_status}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {rentalInvoice ? (
                  <>
                    <div className="text-xs space-y-1 text-muted-foreground">
                      <p>Invoice #: <span className="font-mono text-foreground">{rentalInvoice.invoice_number}</span></p>
                      <p>Total: <span className="font-medium text-foreground">{formatCurrency(rentalInvoice.total_amount)}</span></p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleViewRentalInvoice}>
                        <Eye className="h-3 w-3 mr-1" />
                        View
                      </Button>
                      <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleDownloadRentalInvoice}>
                        <Download className="h-3 w-3 mr-1" />
                        PDF
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground text-center py-2">No invoice generated</p>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {/* Pickup Document */}
        <Card className={pickupInspection ? "border-blue-200 bg-blue-50/30" : "border-dashed"}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <ArrowRight className="h-4 w-4 text-green-600" />
              Pickup Inspection
              {pickupInspection && (
                <Badge variant="outline" className="text-blue-600 text-xs ml-auto">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Completed
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pickupInspection ? (
              <>
                <div className="text-xs space-y-1.5">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    {format(new Date(pickupInspection.inspected_at), "MMM d, yyyy HH:mm")}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Gauge className="h-3 w-3" />
                    <span className="text-foreground font-medium">{pickupInspection.mileage.toLocaleString()} km</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Fuel className="h-3 w-3" />
                    <span className="text-foreground font-medium">{formatFuelLevel(pickupInspection.fuel_level)}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleViewPickupDocument}>
                    <Eye className="h-3 w-3 mr-1" />
                    View
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleDownloadPickupDocument}>
                    <Download className="h-3 w-3 mr-1" />
                    PDF
                  </Button>
                </div>
              </>
            ) : (
              <div className="text-center py-2">
                <Clock className="h-6 w-6 mx-auto text-muted-foreground/50 mb-1" />
                <p className="text-xs text-muted-foreground">Pending pickup</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Return Document */}
        <Card className={returnInspection ? "border-orange-200 bg-orange-50/30" : "border-dashed"}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <ArrowLeft className="h-4 w-4 text-orange-600" />
              Return Inspection
              {returnInspection && (
                <Badge variant="outline" className="text-orange-600 text-xs ml-auto">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Completed
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {returnInspection ? (
              <>
                <div className="text-xs space-y-1.5">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    {format(new Date(returnInspection.inspected_at), "MMM d, yyyy HH:mm")}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Gauge className="h-3 w-3" />
                    <span className="text-foreground font-medium">{returnInspection.mileage.toLocaleString()} km</span>
                    {pickupInspection && (
                      <span className="text-muted-foreground">
                        (+{(returnInspection.mileage - pickupInspection.mileage).toLocaleString()})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Fuel className="h-3 w-3" />
                    <span className="text-foreground font-medium">{formatFuelLevel(returnInspection.fuel_level)}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleViewReturnDocument}>
                    <Eye className="h-3 w-3 mr-1" />
                    View
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleDownloadReturnDocument}>
                    <Download className="h-3 w-3 mr-1" />
                    PDF
                  </Button>
                </div>
              </>
            ) : (
              <div className="text-center py-2">
                <Clock className="h-6 w-6 mx-auto text-muted-foreground/50 mb-1" />
                <p className="text-xs text-muted-foreground">
                  {reservation.status === "completed" ? "No return recorded" : "Pending return"}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Damage Invoice Card */}
        {damageInvoice && (
          <Card className="border-red-200 bg-red-50/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-destructive" />
                Damage Invoice
                <Badge 
                  variant="outline" 
                  className={`text-xs ml-auto ${
                    damageInvoice.payment_status === "paid" 
                      ? "text-green-600" 
                      : damageInvoice.payment_status === "partial"
                      ? "text-amber-600"
                      : "text-red-600"
                  }`}
                >
                  {damageInvoice.payment_status === "paid" && <CheckCircle2 className="h-3 w-3 mr-1" />}
                  {damageInvoice.payment_status === "partial" ? "Partial" : damageInvoice.payment_status}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-xs space-y-1 text-muted-foreground">
                <p>Invoice #: <span className="font-mono text-foreground">{damageInvoice.invoice_number}</span></p>
                <p>Total: <span className="font-medium text-foreground">{formatCurrency(damageInvoice.total_amount)}</span></p>
                {damageInvoice.deposit_applied && damageInvoice.deposit_applied > 0 && (
                  <p>Deposit Applied: <span className="text-green-600">-{formatCurrency(damageInvoice.deposit_applied)}</span></p>
                )}
                {damageInvoice.payment_status !== "paid" && (
                  <p>Balance Due: <span className="font-medium text-destructive">
                    {formatCurrency(damageInvoice.total_amount - (damageInvoice.amount_paid || 0))}
                  </span></p>
                )}
                <p>Created: {format(new Date(damageInvoice.created_at), "MMM d, yyyy")}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleViewDamageInvoice}>
                  <Eye className="h-3 w-3 mr-1" />
                  View
                </Button>
                <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleDownloadDamageInvoice}>
                  <Download className="h-3 w-3 mr-1" />
                  PDF
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Final Settlement Card */}
        {settlementInvoice && (
          <Card className="border-blue-200 bg-blue-50/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-blue-600" />
                Final Settlement
                <Badge 
                  variant="outline" 
                  className={`text-xs ml-auto ${
                    settlementInvoice.payment_status === "paid" 
                      ? "text-green-600" 
                      : settlementInvoice.payment_status === "partial"
                      ? "text-amber-600"
                      : "text-muted-foreground"
                  }`}
                >
                  {settlementInvoice.payment_status === "paid" && <CheckCircle2 className="h-3 w-3 mr-1" />}
                  {settlementInvoice.payment_status}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-xs space-y-1 text-muted-foreground">
                <p>Invoice #: <span className="font-mono text-foreground">{settlementInvoice.invoice_number}</span></p>
                {settlementInvoice.deposit_received && settlementInvoice.deposit_received > 0 && (
                  <p>Deposit held: <span className="font-medium text-foreground">{formatCurrency(settlementInvoice.deposit_received)}</span></p>
                )}
                {settlementInvoice.subtotal > 0 && (
                  <p>Total charges: <span className="font-medium text-foreground">{formatCurrency(settlementInvoice.subtotal)}</span></p>
                )}
                {settlementInvoice.deposit_applied && settlementInvoice.deposit_applied > 0 && (
                  <p>Deposit applied: <span className="text-green-600">-{formatCurrency(settlementInvoice.deposit_applied)}</span></p>
                )}
                {settlementInvoice.total_amount > 0 ? (
                  <p>Amount due: <span className="font-medium text-destructive">{formatCurrency(settlementInvoice.total_amount)}</span></p>
                ) : (
                  <p className="text-green-600 font-medium">Fully settled via deposit</p>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleViewSettlementInvoice}>
                  <Eye className="h-3 w-3 mr-1" />
                  View
                </Button>
                <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={handleDownloadSettlementInvoice}>
                  <Download className="h-3 w-3 mr-1" />
                  PDF
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Damage Summary */}
      {damageReports.length > 0 && (
        <>
          <Separator />
          <div className="space-y-2">
            <h4 className="text-sm font-medium flex items-center gap-2">
              <Car className="h-4 w-4" />
              Damage Reports ({damageReports.length})
            </h4>
            <div className="flex flex-wrap gap-2">
              {damageReports.map((damage) => (
                <Badge
                  key={damage.id}
                  variant="outline"
                  className={
                    damage.severity === "severe"
                      ? "border-red-300 bg-red-50 text-red-700"
                      : damage.severity === "moderate"
                      ? "border-orange-300 bg-orange-50 text-orange-700"
                      : "border-yellow-300 bg-yellow-50 text-yellow-700"
                  }
                >
                  {damage.damage_type.replace("_", " ")} ({damage.severity})
                </Badge>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Reuse the same invoice viewer logic as the Invoices page */}
      <InvoiceDetailsDialog
        invoiceId={invoiceDialogId}
        open={invoiceDialogOpen}
        onOpenChange={(open) => {
          setInvoiceDialogOpen(open);
          if (!open) setInvoiceDialogId(null);
        }}
      />
    </div>
  );
}
