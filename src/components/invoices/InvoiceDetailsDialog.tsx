import { useState, useEffect, useMemo, useCallback } from "react";
import { calculateTax, extractTaxFromInclusive, calculateRentalDays, calculateTieredPricing, calculateReservationPricing, roundCurrency, buildInvoicePricingBreakdown } from "@/lib/pricing-utils";
import { generateExportHash, getExportStatus } from "@/lib/export/export-hash";
import { useTenant } from "@/contexts/TenantContext";
import { useQuery } from "@tanstack/react-query";
import { useZohoStatus, useSyncInvoiceToZoho, useSyncPaymentRecordToZoho } from "@/hooks/use-zoho-sync";
import { usePaymentRecords, useCreatePaymentRecord } from "@/hooks/use-payment-records";
import { useReservationInspections } from "@/hooks/use-vehicle-inspections";
import { useInvoiceItems } from "@/hooks/use-invoice-items";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/ui/status-badge";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Invoice,
  PaymentStatus,
  useUpdateInvoice,
  getInvoiceBalance,
} from "@/hooks/use-invoices";
import { useUpdateReservation } from "@/hooks/use-reservations";
import { useSettings, useActiveSeasons } from "@/hooks/use-settings";
import { useCurrency } from "@/hooks/use-currency";
import { downloadInvoicePdf, viewInvoicePdf, downloadBalanceStatementPdf, viewBalanceStatementPdf, InvoicePDFData, BalanceStatementData } from "@/lib/invoice-pdf-generator";
import { useDualCurrency } from "@/hooks/use-dual-currency";
import { supabase } from "@/integrations/supabase/client";
import { openWhatsAppWithDocument } from "@/lib/whatsapp-utils";
import { usePermissions } from "@/hooks/use-permissions";
import { exportZohoCSV } from "@/lib/export/zoho-export";
import { cn } from "@/lib/utils";
import {
  Receipt,
  DollarSign,
  User,
  Car,
  CreditCard,
  AlertTriangle,
  Check,
  Edit2,
  X,
  Wallet,
  FileText,
  Download,
  Mail,
  Loader2,
  Eye,
  MessageCircle,
  Info,
  CalendarIcon,
  RefreshCw,
} from "lucide-react";
import { format } from "date-fns";
import { formatReservationDateTime } from "@/lib/date-time-utils";
import { toast } from "sonner";

interface InvoiceDetailsDialogProps {
  invoiceId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readOnly?: boolean;
}

export function InvoiceDetailsDialog({
  invoiceId,
  open,
  onOpenChange,
  readOnly = false,
}: InvoiceDetailsDialogProps) {
  // Zoho sync
  const { data: zohoStatus } = useZohoStatus();
  const syncToZoho = useSyncInvoiceToZoho();
  const syncPaymentRecord = useSyncPaymentRecordToZoho();

  // Payment records
  const { data: paymentRecords = [] } = usePaymentRecords(invoiceId);
  const createPaymentRecord = useCreatePaymentRecord();

  // Invoice items & inspections for settlement PDFs
  const { data: invoiceItems = [] } = useInvoiceItems(invoiceId);

  // Fetch fresh invoice data
  const { data: invoice, isLoading: isLoadingInvoice } = useQuery({
    queryKey: ["invoices", invoiceId],
    queryFn: async () => {
      if (!invoiceId) return null;
      const { data, error } = await supabase
        .from("invoices")
        .select(`
          *,
          reservations(*,
            vehicles(*, car_models(*)),
            pickup_location:pickup_locations!reservations_pickup_location_id_fkey(*),
            return_location:pickup_locations!reservations_return_location_id_fkey(*)
          ),
          clients(*)
        `)
        .eq("id", invoiceId)
        .single();
      if (error) throw error;
      return data as unknown as Invoice;
    },
    enabled: !!invoiceId && open,
  });

  // Fetch billing organisation if set
  const billingOrgId = (invoice?.reservations as any)?.billing_organisation_id;
  const { data: billingOrg } = useQuery({
    queryKey: ["billing-org", billingOrgId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organisations")
        .select("name, email, address, tax_id")
        .eq("id", billingOrgId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!billingOrgId,
  });

  // Fetch reservation extras for the charges table
  const reservationId = invoice?.reservations?.id;
  const isSettlement = invoice?.invoice_type === "settlement";
  const { data: settlementInspections = [] } = useReservationInspections(reservationId || "");

  // Fetch rental invoice for settlement reference line
  const { data: rentalInvoiceForRef } = useQuery({
    queryKey: ["rental-invoice-for-settlement", reservationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("invoice_number, total_amount, paid_date, paid_at, payment_status")
        .eq("reservation_id", reservationId!)
        .eq("invoice_type", "rental")
        .neq("payment_status", "refunded")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!reservationId && isSettlement,
  });

  const { data: reservationExtras = [] } = useQuery({
    queryKey: ["reservation-extras-for-invoice", reservationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reservation_extras")
        .select("*, rental_extras:rental_extras(*)")
        .eq("reservation_id", reservationId!);
      if (error) throw error;
      return data || [];
    },
    enabled: !!reservationId,
  });
  const updateInvoice = useUpdateInvoice();
  const updateReservation = useUpdateReservation();
  const { getSetting } = useSettings();
  const { data: seasons = [] } = useActiveSeasons();
  const { format: formatCurrency, currencyCode, formatSimple } = useCurrency();
  const { tenantLogoUrl, tenantName } = useTenant();
  const { showDual, dualCurrencyCode, formatDual } = useDualCurrency();
  const dualRate = (() => {
    if (!showDual || !dualCurrencyCode) return undefined;
    const rateSetting = getSetting(`exchange_rate_${dualCurrencyCode}`, "");
    const parsed = parseFloat(rateSetting);
    if (!isNaN(parsed) && parsed > 0) return parsed;
    const testResult = formatDual(1);
    if (!testResult) return undefined;
    const DEFAULT_RATES: Record<string, number> = { USD: 1, EUR: 0.92, XCG: 1.79 };
    const baseCurrency = currencyCode || "EUR";
    const fromToUsd = DEFAULT_RATES[baseCurrency] || 1;
    const toToUsd = DEFAULT_RATES[dualCurrencyCode] || 1;
    return toToUsd / fromToUsd;
  })();
  const [isEditing, setIsEditing] = useState(false);
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("pending");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [paidDatePickerOpen, setPaidDatePickerOpen] = useState(false);
  const [editingPaidDate, setEditingPaidDate] = useState<Date | undefined>(undefined);
  const [partialPaymentDate, setPartialPaymentDate] = useState<Date | undefined>(undefined);
  const [showPartialDatePicker, setShowPartialDatePicker] = useState(false);
  const { hasPermission } = usePermissions();
  const taxRate = parseFloat(getSetting("tax_rate") || "0");
  const ratesIncludeTax = getSetting("rates_include_tax") === "true";

  // Reset state when invoice changes
  useEffect(() => {
    if (invoice) {
      setPaymentStatus(invoice.payment_status);
      setPaymentMethod(invoice.payment_method || "");
      setPaymentAmount(0);
      setIsRecordingPayment(false);
      setEditingPaidDate(invoice.paid_date ? new Date(invoice.paid_date + "T00:00:00") : undefined);
      setPartialPaymentDate(undefined);
      setShowPartialDatePicker(false);
    }
  }, [invoice]);

  // For rental invoices, compute breakdown from the single source of truth (before early returns)
  const rentalPricing = useMemo(() => {
    if (!invoice || invoice.invoice_type !== "rental" || !invoice.reservations) return null;
    const res = invoice.reservations;
    return calculateReservationPricing({
      startDate: new Date(res.start_date),
      endDate: new Date(res.end_date),
      gracePeriodHours: parseFloat(getSetting("grace_period_hours") || "0"),
      dailyRate: res.daily_rate,
      weeklyDiscountPct: (res as any).vehicles?.car_models?.weekly_discount_percentage,
      monthlyDiscountPct: (res as any).vehicles?.car_models?.monthly_discount_percentage,
      pickupFee: (res as any).pickup_location?.pickup_fee || 0,
      dropoffFee: (res as any).return_location?.dropoff_fee || 0,
      extrasTotal: reservationExtras.reduce((sum, item: any) => sum + (item.total_price || 0), 0),
      discountAmount: invoice.discount_amount || 0,
      taxRate,
      ratesIncludeTax,
      seasons,
    });
  }, [invoice, reservationExtras, taxRate, ratesIncludeTax, seasons, getSetting]);

  // Never mutate invoice totals just by opening the details dialog.
  // Invoice totals are created/synced in the reservation flows and can include
  // tenant-specific tax behavior that should not be overwritten on view.


  // Derive paid amount from actual payment records to stay consistent with payment history
  const paymentRecordsTotal = paymentRecords.reduce((sum, pr) => sum + pr.amount, 0);
  const amountPaid = paymentRecordsTotal > 0 ? paymentRecordsTotal : (invoice?.amount_paid || 0);

  if (!invoiceId) return null;

  if (isLoadingInvoice) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!invoice) return null;

  const reservation = invoice.reservations;
  const depositAmount = reservation?.deposit_amount || 0;
  const depositReceived = reservation?.deposit_received || false;

  // Determine if invoice editing is allowed based on booking status + permissions
  // Staff can always record payments, update status, toggle deposits — even on completed bookings.
  // The ONLY restriction: Staff cannot edit invoice details (line items, amounts, void) on completed bookings.
  const isCompletedBooking = reservation?.status === "completed";
  const canEditInvoiceDetails = isCompletedBooking
    ? hasPermission("invoices.edit_completed")
    : hasPermission("invoices.edit_active");
  // Payment/status controls are always available to anyone with edit_active permission
  const canRecordPayments = hasPermission("invoices.edit_active");

  const companyInfo = {
    name: getSetting("business_name") || tenantName || "Car Rental Company",
    address: getSetting("business_address") || undefined,
    phone: getSetting("whatsapp_number") || undefined,
    email: getSetting("business_email") || undefined,
    kvk: getSetting("company_kvk") || undefined,
    cribNumber: getSetting("company_crib") || undefined,
  };

  // Build extras line items for the PDF
  // unit_price is the per-day rate, quantity is the count of extras (e.g. 1 driver),
  // total_price = unit_price × quantity × rental_days. Derive effective QTY for the invoice.
  const extrasLineItems = reservationExtras.map((re: any) => {
    const unitPrice = re.unit_price || 0;
    const totalPrice = re.total_price || 0;
    const effectiveQty = unitPrice > 0 ? Math.round(totalPrice / unitPrice) : (re.quantity || 1);
    return {
      description: re.rental_extras?.name || "Extra",
      quantity: effectiveQty,
      unitPrice,
      total: totalPrice,
    };
  });

  // Downpayment settings
  const dpEnabled = getSetting("downpayment_enabled") === "true";
  const dpAmount = parseFloat(getSetting("downpayment_amount") || "0");
  const dpBankName = getSetting("downpayment_bank_name") || undefined;
  const dpBankAccount = getSetting("downpayment_bank_account") || undefined;
  const dpBankHolder = getSetting("downpayment_bank_holder") || undefined;
  const dpBicSwift = getSetting("downpayment_bic_swift") || undefined;

  // Pickup/dropoff fees
  const invoicePickupFee = reservation?.pickup_location?.pickup_fee || 0;
  const invoiceDropoffFee = reservation?.return_location?.dropoff_fee || 0;
  const invoicePickupLocName = reservation?.pickup_location?.name || undefined;
  const invoiceDropoffLocName = reservation?.return_location?.name || undefined;

  // rentalPricing already computed via useMemo above

  const hasStoredAmountBreakdown = invoice.subtotal !== null && invoice.total_amount !== null;
  const amountBreakdown = invoice.invoice_type === "settlement"
    ? null
    : hasStoredAmountBreakdown
      ? buildInvoicePricingBreakdown({
          subtotalBeforeDiscount: invoice.subtotal,
          discountAmount: invoice.discount_amount,
          taxAmount: invoice.tax_amount,
          totalAmount: invoice.total_amount,
          taxRate,
          ratesIncludeTax,
        })
      : rentalPricing
        ? {
            subtotalBeforeDiscount: rentalPricing.subtotalBeforeDiscount,
            discountAmount: roundCurrency(invoice.discount_amount || 0),
            subtotalAfterDiscount: rentalPricing.subtotalAfterDiscount,
            taxAmount: rentalPricing.taxAmount,
            total: rentalPricing.total,
          }
        : buildInvoicePricingBreakdown({
            subtotalBeforeDiscount: reservation?.subtotal_before_discount ?? invoice.subtotal,
            discountAmount: invoice.discount_amount,
            taxAmount: invoice.tax_amount,
            totalAmount: invoice.total_amount,
            taxRate,
            ratesIncludeTax,
          });

  // For settlements, derive total from line items to avoid stored header mismatch
  const settlementLineItemTotal = invoice.invoice_type === "settlement" && invoiceItems.length > 0
    ? roundCurrency(invoiceItems.filter(i => i.line_type !== "tax" && i.line_type !== "deposit").reduce((s, i) => s + Number(i.total_amount || 0), 0))
    : null;
  const effectiveInvoiceTotal = invoice.invoice_type === "settlement"
    ? (settlementLineItemTotal ?? roundCurrency(invoice.total_amount || 0))
    : amountBreakdown?.total ?? roundCurrency(invoice.total_amount || 0);
  // For settlements: the net amount due is total charges minus deposit applied
  const settlementNetTotal = invoice.invoice_type === "settlement"
    ? Math.max(0, effectiveInvoiceTotal - (invoice.deposit_applied || 0))
    : effectiveInvoiceTotal;
  const remainingBalance = Math.max(0, roundCurrency(settlementNetTotal - amountPaid));

  const buildPdfData = () => {
    // Build rental reference for settlement PDFs
    let rentalRef: InvoicePDFData["rentalInvoiceRef"] = null;
    if (isSettlement && rentalInvoiceForRef && invoice.reservations) {
      const res = invoice.reservations;
      const start = new Date(res.start_date);
      const end = new Date(res.end_date);
      const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
      rentalRef = {
        invoiceNumber: rentalInvoiceForRef.invoice_number,
        dailyRate: res.daily_rate || 0,
        days,
        total: rentalInvoiceForRef.total_amount || 0,
        paidAt: rentalInvoiceForRef.paid_date || rentalInvoiceForRef.paid_at || null,
      };
    }

    return {
      invoice,
      companyInfo,
      taxRate,
      ratesIncludeTax,
      currencyCode,
      logoUrl: tenantLogoUrl || undefined,
      extras: extrasLineItems,
      dualCurrencyCode: showDual ? dualCurrencyCode : undefined,
      dualCurrencyRate: dualRate,
      pickupFee: invoicePickupFee,
      dropoffFee: invoiceDropoffFee,
      pickupLocationName: invoicePickupLocName,
      dropoffLocationName: invoiceDropoffLocName,
      downpaymentEnabled: dpEnabled,
      downpaymentAmount: dpAmount,
      downpaymentBankName: dpBankName,
      downpaymentBankAccount: dpBankAccount,
      downpaymentBankHolder: dpBankHolder,
      downpaymentBicSwift: dpBicSwift,
      billingOrganisation: billingOrg || null,
      paymentRecords,
      inspections: settlementInspections,
      invoiceItems,
      rentalInvoiceRef: rentalRef,
    };
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setIsEditing(false);
    }
    onOpenChange(open);
  };

  const startEditing = () => {
    setPaymentStatus(invoice.payment_status);
    setPaymentMethod(invoice.payment_method || "");
    setIsEditing(true);
  };

  const startRecordingPayment = () => {
    setPaymentAmount(remainingBalance);
    setPaymentMethod("");
    setPartialPaymentDate(undefined);
    setShowPartialDatePicker(false);
    setIsRecordingPayment(true);
  };

  const handleSavePayment = async () => {
    if (paymentStatus === "paid" && !editingPaidDate && !paidDatePickerOpen) {
      setPaidDatePickerOpen(true);
      return;
    }

    if (paymentStatus === "partial" && amountPaid <= 0) {
      toast.error("Please record a payment first before marking as partially paid");
      return;
    }

    if (invoice.payment_status === "paid" && paymentStatus !== "paid" && invoice.paid_date) {
      if (!confirm("This will also clear the recorded paid date. Continue?")) return;
    }

    try {
      const effectiveTotal = effectiveInvoiceTotal;
      let newAmountPaid: number | undefined;
      if (paymentStatus === "paid") {
        newAmountPaid = effectiveTotal;
      } else if (paymentStatus === "pending") {
        newAmountPaid = 0;
      }

      const totalFix = Math.abs((invoice.total_amount || 0) - effectiveTotal) > 0.01
        ? { total_amount: effectiveTotal }
        : {};

      const updatePayload: any = {
        id: invoice.id,
        payment_status: paymentStatus,
        payment_method: paymentMethod || null,
        paid_at: paymentStatus === "paid" ? new Date().toISOString() : null,
        paid_date: paymentStatus === "paid"
          ? (editingPaidDate ? editingPaidDate.toISOString().split("T")[0] : new Date().toISOString().split("T")[0])
          : paymentStatus === "pending" ? null : undefined,
        ...totalFix,
      };

      if (newAmountPaid !== undefined) {
        updatePayload.amount_paid = newAmountPaid;
      }

      await updateInvoice.mutateAsync(updatePayload);

      // Insert payment record when marking as paid via edit form
      if (paymentStatus === "paid" && invoice.payment_status !== "paid") {
        const paidDateStr = editingPaidDate
          ? editingPaidDate.toISOString().split("T")[0]
          : new Date().toISOString().split("T")[0];
        const pr = await createPaymentRecord.mutateAsync({
          invoice_id: invoice.id,
          amount: effectiveTotal - amountPaid,
          payment_date: paidDateStr,
          payment_method: paymentMethod || null,
        });

        // Sync individual payment record to Zoho
        if (invoice.zoho_invoice_id && pr?.id) {
          toast.info("Syncing payment to Zoho...");
          syncPaymentRecord.mutateAsync({ invoiceId: invoice.id, paymentRecordId: pr.id }).catch(() => {});
        }
      }

      toast.success("Invoice updated successfully");
      setIsEditing(false);
      setPaidDatePickerOpen(false);
    } catch (error) {
      toast.error("Failed to update invoice");
    }
  };

  const handleRecordPayment = async (method: string) => {
    if (!paymentAmount || paymentAmount <= 0) {
      toast.error("Please enter a valid payment amount");
      return;
    }

    if (!partialPaymentDate) {
      toast.error("Please select a payment date");
      return;
    }

    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (partialPaymentDate > today) {
      toast.error("Payment date cannot be in the future");
      return;
    }

    const invoiceDateStr = (invoice as any).invoice_date || invoice.created_at;
    const invoiceDate = invoiceDateStr ? new Date(invoiceDateStr) : null;
    if (invoiceDate && partialPaymentDate < new Date(invoiceDate.toISOString().split("T")[0] + "T00:00:00")) {
      toast.warning("Warning: Payment date is before the invoice date");
    }

    const cappedAmount = Math.min(paymentAmount, remainingBalance);
    const paymentDateStr = partialPaymentDate.toISOString().split("T")[0];

    try {
      const effectiveTotal = effectiveInvoiceTotal;
      const newAmountPaid = amountPaid + cappedAmount;
      const newRemainingBalance = effectiveTotal - newAmountPaid;

      let newStatus: PaymentStatus;
      if (newRemainingBalance <= 0.01) {
        newStatus = "paid";
      } else if (newAmountPaid > 0) {
        newStatus = "partial";
      } else {
        newStatus = "pending";
      }

      await updateInvoice.mutateAsync({
        id: invoice.id,
        amount_paid: newAmountPaid,
        total_amount: Math.abs((invoice.total_amount || 0) - effectiveTotal) > 0.01 ? effectiveTotal : invoice.total_amount,
        payment_status: newStatus,
        payment_method: method,
        paid_at: newStatus === "paid" ? new Date().toISOString() : null,
        paid_date: newStatus === "paid" ? paymentDateStr : undefined,
      });

      // Insert payment record
      const pr = await createPaymentRecord.mutateAsync({
        invoice_id: invoice.id,
        amount: cappedAmount,
        payment_date: paymentDateStr,
        payment_method: method,
      });

      toast.success(`Payment of ${formatSimple(cappedAmount)} recorded`);
      setIsRecordingPayment(false);
      setPaymentAmount(0);
      setPartialPaymentDate(undefined);
      setShowPartialDatePicker(false);

      // Sync individual payment record to Zoho
      if (invoice.zoho_invoice_id && pr?.id) {
        toast.info("Syncing payment to Zoho...");
        syncPaymentRecord.mutateAsync({ invoiceId: invoice.id, paymentRecordId: pr.id }).catch(() => {});
      }
    } catch (error) {
      toast.error("Failed to record payment");
    }
  };

  const handleQuickPayFull = async (method: string) => {
    try {
      const todayStr = new Date().toISOString().split("T")[0];

      await updateInvoice.mutateAsync({
        id: invoice.id,
        amount_paid: effectiveInvoiceTotal,
        total_amount: Math.abs((invoice.total_amount || 0) - effectiveInvoiceTotal) > 0.01 ? effectiveInvoiceTotal : invoice.total_amount,
        payment_status: "paid",
        payment_method: method,
        paid_at: new Date().toISOString(),
        paid_date: todayStr,
      });

      // Insert payment record for full amount
      const pr = await createPaymentRecord.mutateAsync({
        invoice_id: invoice.id,
        amount: remainingBalance,
        payment_date: todayStr,
        payment_method: method,
      });

      toast.success("Full payment recorded");

      // Sync individual payment record to Zoho
      if (invoice.zoho_invoice_id && pr?.id) {
        toast.info("Syncing payment to Zoho...");
        syncPaymentRecord.mutateAsync({ invoiceId: invoice.id, paymentRecordId: pr.id }).catch(() => {});
      }
    } catch (error) {
      toast.error("Failed to record payment");
    }
  };

  const handleUpdatePaidDate = async (date: Date) => {
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (date > today) {
      toast.error("Paid date cannot be in the future");
      return;
    }
    const invoiceDateStr = (invoice as any).invoice_date || invoice.created_at;
    const invoiceDate = invoiceDateStr ? new Date(invoiceDateStr) : null;
    if (invoiceDate && date < new Date(invoiceDate.toISOString().split("T")[0] + "T00:00:00")) {
      toast.warning("Warning: Paid date is before the invoice date");
    }
    try {
      await updateInvoice.mutateAsync({
        id: invoice.id,
        paid_date: date.toISOString().split("T")[0],
      });
      setEditingPaidDate(date);
      toast.success("Paid date updated");
    } catch (error) {
      toast.error("Failed to update paid date");
    }
  };

  const handleReExportSingle = () => {
    if (!invoice) return;
    exportZohoCSV([invoice], currencyCode);
    toast.success("Single invoice exported as Zoho CSV");
  };

  const handleMarkAsManuallyUpdated = async () => {
    if (!invoice) return;
    if (!confirm("Confirm you have manually updated this invoice in Zoho Books.")) return;
    try {
      const hash = generateExportHash(invoice);
      await updateInvoice.mutateAsync({
        id: invoice.id,
        last_exported_at: new Date().toISOString(),
        export_hash: hash,
      } as any);
      toast.success("Invoice marked as manually updated");
    } catch (error) {
      toast.error("Failed to update export status");
    }
  };

  const handleRecalculateTax = async () => {
    if (!invoice) return;
    const subtotal = invoice.subtotal;
    if (subtotal <= 0 || taxRate <= 0) {
      toast.error("Cannot recalculate: subtotal or tax rate is zero");
      return;
    }
    try {
      const taxCalc = calculateTax(subtotal, taxRate, ratesIncludeTax);
      // If inclusive: subtotal already contains tax, so we need to split it
      // If exclusive: subtotal is pre-tax, tax is added on top
      const newSubtotal = taxCalc.subtotal;
      const newTaxAmount = taxCalc.taxAmount;
      const newTotal = invoice.invoice_type === "settlement"
        // For settlements, total_amount is the net amount due (after deposit), not gross
        // So we only update subtotal and tax_amount, recalculate total as: gross - deposit_applied
        ? Math.max(0, taxCalc.total - (invoice.deposit_applied || 0))
        : taxCalc.total - (invoice.discount_amount || 0);

      await updateInvoice.mutateAsync({
        id: invoice.id,
        subtotal: newSubtotal,
        tax_amount: newTaxAmount,
        total_amount: newTotal,
        // If settlement was auto-paid at 0, update amount_paid too
        ...(invoice.invoice_type === "settlement" && invoice.payment_status === "paid" && invoice.amount_paid === 0 && newTotal === 0
          ? { amount_paid: 0 }
          : {}),
      } as any);
      toast.success(`Tax recalculated: ${formatCurrency(newTaxAmount)} (${taxRate}%${ratesIncludeTax ? " inclusive" : ""})`);
    } catch (error) {
      toast.error("Failed to recalculate tax");
    }
  };

  const exportStatus = invoice ? getExportStatus(invoice) : "never";

  const handleDepositToggle = async (received: boolean) => {
    if (!reservation) return;
    try {
      await updateReservation.mutateAsync({
        id: reservation.id,
        deposit_received: received,
        deposit_received_at: received ? new Date().toISOString() : null,
      });
      toast.success(received ? "Deposit marked as received" : "Deposit marked as not received");
    } catch (error) {
      toast.error("Failed to update deposit status");
    }
  };

  const handleViewPdf = async () => {
    setIsGeneratingPdf(true);
    try {
      await viewInvoicePdf(buildPdfData());
    } catch (error) {
      toast.error("Failed to view PDF");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    try {
      await downloadInvoicePdf(buildPdfData());
      toast.success("Invoice downloaded");
    } catch (error) {
      toast.error("Failed to download invoice");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const buildBalanceStatementData = (): BalanceStatementData => ({
    invoice,
    companyInfo,
    paymentRecords,
    depositApplied: invoice.deposit_applied || 0,
    amountPaid,
    remainingBalance,
    effectiveTotal: effectiveInvoiceTotal,
    currencyCode,
    logoUrl: tenantLogoUrl || undefined,
  });

  const handleViewBalanceStatement = async () => {
    setIsGeneratingPdf(true);
    try {
      await viewBalanceStatementPdf(buildBalanceStatementData());
    } catch (error) {
      toast.error("Failed to view balance statement");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadBalanceStatement = async () => {
    setIsGeneratingPdf(true);
    try {
      await downloadBalanceStatementPdf(buildBalanceStatementData());
      toast.success("Balance statement downloaded");
    } catch (error) {
      toast.error("Failed to download balance statement");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleSendEmail = async () => {
    if (!reservation) {
      toast.error("No reservation linked to this invoice");
      return;
    }

    const client = invoice.clients;
    if (!client?.email) {
      toast.error("Client has no email address");
      return;
    }

    setIsSendingEmail(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-reservation-email", {
        body: {
          reservationId: reservation.id,
          recipientEmail: client.email,
        },
      });

      if (error) throw error;

      toast.success(`Invoice sent to ${client.email}`);
    } catch (error: any) {
      console.error("Failed to send email:", error);
      toast.error(error.message || "Failed to send email");
    } finally {
      setIsSendingEmail(false);
    }
  };

  const client = invoice.clients;
  const vehicle = reservation?.vehicles;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5" />
            Invoice {invoice.invoice_number}
            <Badge variant={invoice.invoice_type === "damage" ? "destructive" : invoice.invoice_type === "settlement" ? "default" : "secondary"}>
              {invoice.invoice_type === "damage" && <AlertTriangle className="h-3 w-3 mr-1" />}
              {invoice.invoice_type === "settlement" ? "Final Settlement" : invoice.invoice_type}
            </Badge>
          </DialogTitle>
        </DialogHeader>

        {/* Missing billing details warning for org-billed invoices */}
        {billingOrg && (!billingOrg.address || !billingOrg.tax_id) && (
          <div className="flex items-center gap-2 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-sm text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>This organisation is missing {!billingOrg.address ? "address" : ""}{!billingOrg.address && !billingOrg.tax_id ? " and " : ""}{!billingOrg.tax_id ? "tax ID" : ""}. Complete the organisation profile for proper invoicing.</span>
          </div>
        )}

        <div className="space-y-6">
            {/* Locked invoice banner for staff on completed bookings */}
            {isCompletedBooking && !canEditInvoiceDetails && (
              <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200">
                <Info className="h-4 w-4 shrink-0" />
                This invoice is locked. Completed invoices can only be edited by an Admin.
              </div>
            )}

            {/* Action Buttons — hidden in read-only mode */}
            {!readOnly && (
            <div className="flex flex-wrap items-center gap-2">
              {/* PDF actions for all invoice types including settlements */}
              <>
                <Button variant="outline" onClick={handleViewPdf} disabled={isGeneratingPdf}>
                  {isGeneratingPdf ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Eye className="h-4 w-4 mr-2" />
                  )}
                  View PDF
                </Button>
                <Button variant="outline" onClick={handleDownloadPdf} disabled={isGeneratingPdf}>
                  <Download className="h-4 w-4 mr-2" />
                  Download
                </Button>
                {remainingBalance > 0 && (
                  <>
                    <Button variant="outline" onClick={handleViewBalanceStatement} disabled={isGeneratingPdf}>
                      <FileText className="h-4 w-4 mr-2" />
                      Balance Statement
                    </Button>
                    <Button variant="outline" onClick={handleDownloadBalanceStatement} disabled={isGeneratingPdf}>
                      <Download className="h-4 w-4 mr-2" />
                      Download Statement
                    </Button>
                  </>
                )}
                {invoice.invoice_type !== "settlement" && (
                  <>
                    <Button onClick={handleSendEmail} disabled={isSendingEmail || !client?.email}>
                      {isSendingEmail ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Mail className="h-4 w-4 mr-2" />
                      )}
                      Email Invoice
                    </Button>
                    {client?.phone && (
                      <Button
                        variant="outline"
                        className="border-green-500 text-green-700 hover:bg-green-50"
                        onClick={() => {
                          openWhatsAppWithDocument(
                            client.phone,
                            `${client.first_name} ${client.last_name}`,
                            invoice.invoice_type === "damage" ? "damage_invoice" : "invoice",
                            reservation?.reservation_number
                          );
                          toast.success("WhatsApp opened — please attach the invoice PDF");
                        }}
                      >
                        <MessageCircle className="h-4 w-4 mr-2" />
                        WhatsApp Invoice
                      </Button>
                    )}
                  </>
                )}
              </>
              {zohoStatus?.connected && (
                <Button
                  variant="outline"
                  onClick={() => invoice && syncToZoho.mutate(invoice.id)}
                  disabled={syncToZoho.isPending}
                >
                  {syncToZoho.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4 mr-2" />
                  )}
                  {invoice?.zoho_invoice_id ? "Re-sync to Zoho" : "Sync to Zoho"}
                </Button>
              )}
            </div>
            )}

            {/* Zoho sync status */}
            {zohoStatus?.connected && invoice?.zoho_sync_status && invoice.zoho_sync_status !== "not_connected" && (
              <div className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-4 py-2 text-sm",
                invoice.zoho_sync_status === "synced" && "border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950/50 dark:text-green-200",
                invoice.zoho_sync_status === "failed" && "border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200",
                invoice.zoho_sync_status === "pending" && "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
              )}>
                <div className="flex items-center gap-2">
                  {invoice.zoho_sync_status === "synced" && <Check className="h-4 w-4" />}
                  {invoice.zoho_sync_status === "failed" && <AlertTriangle className="h-4 w-4" />}
                  <span>
                    Zoho: {invoice.zoho_sync_status === "synced" 
                      ? `Synced${invoice.zoho_synced_at ? ` on ${format(new Date(invoice.zoho_synced_at), "MMM d, yyyy HH:mm")}` : ""}`
                      : invoice.zoho_sync_status === "failed" 
                        ? `Sync failed${invoice.zoho_sync_error ? `: ${invoice.zoho_sync_error}` : ""}`
                        : "Pending sync"}
                  </span>
                  {invoice.zoho_sync_status === "synced" && (invoice as any).zoho_invoice_number && (
                    <Badge variant="outline" className="ml-2 font-mono text-xs">
                      Zoho #{(invoice as any).zoho_invoice_number}
                    </Badge>
                  )}
                </div>
                {invoice.zoho_sync_status === "failed" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => syncToZoho.mutate(invoice.id)}
                    disabled={syncToZoho.isPending}
                    className="shrink-0"
                  >
                    {syncToZoho.isPending ? (
                      <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    ) : (
                      <RefreshCw className="h-3 w-3 mr-1" />
                    )}
                    Retry Sync
                  </Button>
                )}
              </div>
            )}
            {!zohoStatus?.connected && invoice?.zoho_sync_status === "not_connected" && null}

            {/* Flagged Invoice Banner — modified since last export */}
            {exportStatus === "modified" && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>This invoice was excluded from the last export due to changes. Update it manually in Zoho Books.</span>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button variant="outline" size="sm" onClick={handleReExportSingle}>
                    <Download className="h-4 w-4 mr-1" />
                    Re-export
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleMarkAsManuallyUpdated}>
                    <Check className="h-4 w-4 mr-1" />
                    Mark as manually updated
                  </Button>
                </div>
              </div>
            )}

            {/* Export Reminder Banner — exported but paid_date changed */}
            {exportStatus === "exported" && invoice.payment_status === "paid" && invoice.last_exported_at && invoice.paid_date && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>This invoice has already been exported. If previously imported into Zoho Books, you will need to manually update the paid date there as re-importing is not supported.</span>
                </div>
                <Button variant="outline" size="sm" onClick={handleReExportSingle} className="shrink-0">
                  <Download className="h-4 w-4 mr-1" />
                  Re-export
                </Button>
              </div>
            )}

            {/* Status & Balance Section */}
            <Card className={remainingBalance > 0 ? "border-amber-500 bg-amber-50/50" : "border-green-500 bg-green-50/50"}>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <StatusBadge variant={invoice.payment_status} className="text-base px-4 py-2">
                        {invoice.payment_status === "partial" ? "Partially Paid" : invoice.payment_status}
                      </StatusBadge>
                      {invoice.paid_date && invoice.payment_status === "paid" && (
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-muted-foreground">
                            Date Paid: {format(new Date(invoice.paid_date + "T00:00:00"), "MMM d, yyyy")}
                          </span>
                          {canRecordPayments && !readOnly && (
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-6 w-6">
                                  <Edit2 className="h-3 w-3" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                  mode="single"
                                  selected={editingPaidDate}
                                  onSelect={(d) => {
                                    if (d) handleUpdatePaidDate(d);
                                  }}
                                  disabled={(date) => date > new Date()}
                                  initialFocus
                                  className={cn("p-3 pointer-events-auto")}
                                />
                              </PopoverContent>
                            </Popover>
                          )}
                        </div>
                      )}
                      {!invoice.paid_date && invoice.paid_at && (
                        <span className="text-sm text-muted-foreground">
                          Paid on {format(new Date(invoice.paid_at), "MMM d, yyyy")}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <span className="text-muted-foreground">
                        Paid: <span className="font-medium text-green-600">{formatCurrency(amountPaid)}</span>
                      </span>
                      {remainingBalance > 0 && (
                        <span className="text-muted-foreground">
                          Remaining: <span className="font-medium text-amber-600">{formatCurrency(remainingBalance)}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  {invoice.payment_status !== "paid" && !isEditing && !isRecordingPayment && canRecordPayments && !readOnly && (
                    <Button variant="outline" size="sm" onClick={startEditing}>
                      <Edit2 className="h-4 w-4 mr-2" />
                      Update Status
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Deposit Section */}
            {depositAmount > 0 && (
              <Card className={depositReceived ? "border-green-500 bg-green-50/50" : "border-amber-500 bg-amber-50/50"}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Wallet className="h-4 w-4" />
                    Security Deposit
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-2xl font-bold">{formatSimple(depositAmount)}</p>
                      <p className="text-sm text-muted-foreground">
                        {depositReceived ? (
                          <span className="text-green-600 flex items-center gap-1">
                            <Check className="h-3 w-3" />
                            Received on {reservation?.deposit_received_at ? format(new Date(reservation.deposit_received_at), "MMM d, yyyy") : ""}
                          </span>
                        ) : (
                          <span className="text-amber-600">Not yet received</span>
                        )}
                      </p>
                    </div>
                    {!readOnly && (
                    <div className="flex items-center gap-2">
                      <Switch
                        id="deposit-received"
                        checked={depositReceived}
                        onCheckedChange={handleDepositToggle}
                        disabled={updateReservation.isPending || !canRecordPayments}
                      />
                      <Label htmlFor="deposit-received" className="font-medium">
                        Received
                      </Label>
                    </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Record Payment Section */}
            {(invoice.payment_status === "pending" || invoice.payment_status === "partial") && !isEditing && canRecordPayments && !readOnly && (
              <Card className="border-primary/50 bg-primary/5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <CreditCard className="h-4 w-4" />
                    Record Payment
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!isRecordingPayment ? (
                    <>
                      {/* Quick Pay Full Buttons */}
                      <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">Pay Full Amount ({formatCurrency(remainingBalance)})</p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleQuickPayFull("cash")}
                            disabled={updateInvoice.isPending}
                          >
                            <DollarSign className="h-4 w-4 mr-1" />
                            Cash
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickPayFull("card")}
                            disabled={updateInvoice.isPending}
                          >
                            <CreditCard className="h-4 w-4 mr-1" />
                            Card
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickPayFull("bank_transfer")}
                            disabled={updateInvoice.isPending}
                          >
                            Bank Transfer
                          </Button>
                        </div>
                      </div>
                      <Separator />
                      {/* Partial Payment Button */}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={startRecordingPayment}
                        className="w-full"
                      >
                        <Wallet className="h-4 w-4 mr-2" />
                        Record Partial Payment
                      </Button>
                    </>
                  ) : (
                    /* Partial Payment Form */
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label>Payment Amount</Label>
                        <div className="relative">
                          <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={remainingBalance}
                            value={paymentAmount}
                            onChange={(e) => setPaymentAmount(parseFloat(e.target.value) || 0)}
                            className="pl-9"
                            placeholder="0.00"
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Max: {formatCurrency(remainingBalance)}
                        </p>
                      </div>

                      {/* Payment Date Selection */}
                      <div className="space-y-2 rounded-lg border p-3 bg-muted/50">
                        <Label className="text-sm font-medium">Payment Date</Label>
                        <div className="flex gap-2 items-center">
                          <Button
                            type="button"
                            size="sm"
                            variant={partialPaymentDate && partialPaymentDate.toISOString().split("T")[0] === new Date().toISOString().split("T")[0] ? "default" : "outline"}
                            onClick={() => {
                              setPartialPaymentDate(new Date());
                              setShowPartialDatePicker(false);
                            }}
                          >
                            <Check className="h-4 w-4 mr-1" />
                            Paid Today
                          </Button>
                          <Popover open={showPartialDatePicker} onOpenChange={setShowPartialDatePicker}>
                            <PopoverTrigger asChild>
                              <Button variant="outline" size="sm" type="button">
                                <CalendarIcon className="h-4 w-4 mr-1" />
                                {partialPaymentDate && partialPaymentDate.toISOString().split("T")[0] !== new Date().toISOString().split("T")[0]
                                  ? format(partialPaymentDate, "MMM d, yyyy")
                                  : "Pick a Date"}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar
                                mode="single"
                                selected={partialPaymentDate}
                                onSelect={(d) => {
                                  if (d) {
                                    const today = new Date();
                                    today.setHours(23, 59, 59, 999);
                                    if (d > today) {
                                      toast.error("Payment date cannot be in the future");
                                      return;
                                    }
                                    setPartialPaymentDate(d);
                                    setShowPartialDatePicker(false);
                                  }
                                }}
                                disabled={(date) => date > new Date()}
                                initialFocus
                                className={cn("p-3 pointer-events-auto")}
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                        {partialPaymentDate && (
                          <p className="text-xs text-muted-foreground">
                            Selected: {format(partialPaymentDate, "MMMM d, yyyy")}
                          </p>
                        )}
                        {!partialPaymentDate && (
                          <p className="text-xs text-destructive">Please select a payment date</p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleRecordPayment("cash")}
                          disabled={updateInvoice.isPending || paymentAmount <= 0 || !partialPaymentDate}
                        >
                          <DollarSign className="h-4 w-4 mr-1" />
                          Pay Cash
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRecordPayment("card")}
                          disabled={updateInvoice.isPending || paymentAmount <= 0 || !partialPaymentDate}
                        >
                          <CreditCard className="h-4 w-4 mr-1" />
                          Pay Card
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRecordPayment("bank_transfer")}
                          disabled={updateInvoice.isPending || paymentAmount <= 0 || !partialPaymentDate}
                        >
                          Bank
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setIsRecordingPayment(false);
                            setPartialPaymentDate(undefined);
                            setShowPartialDatePicker(false);
                          }}
                        >
                          <X className="h-4 w-4 mr-1" />
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Edit Payment Form */}
            {isEditing && (
              <Card className="border-accent">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Edit2 className="h-4 w-4" />
                    Update Payment Status
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Payment Status</Label>
                      <Select
                        value={paymentStatus}
                        onValueChange={(v) => {
                          setPaymentStatus(v as PaymentStatus);
                          if (v === "paid") {
                            setPaidDatePickerOpen(true);
                          } else {
                            setPaidDatePickerOpen(false);
                          }
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="partial">Partially Paid</SelectItem>
                          <SelectItem value="paid">Paid</SelectItem>
                          <SelectItem value="overdue">Overdue</SelectItem>
                          <SelectItem value="refunded">Refunded</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Payment Method</Label>
                      <Select
                        value={paymentMethod}
                        onValueChange={setPaymentMethod}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select method" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">Cash</SelectItem>
                          <SelectItem value="card">Card</SelectItem>
                          <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  
                  {/* Paid Date Selection — shown when "paid" is selected */}
                  {paymentStatus === "paid" && paidDatePickerOpen && (
                    <div className="space-y-3 rounded-lg border p-3 bg-muted/50">
                      <Label className="text-sm font-medium">When was this invoice paid?</Label>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            setEditingPaidDate(new Date());
                            setPaidDatePickerOpen(false);
                          }}
                        >
                          <Check className="h-4 w-4 mr-1" />
                          Paid Today
                        </Button>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" size="sm">
                              <CalendarIcon className="h-4 w-4 mr-1" />
                              {editingPaidDate ? format(editingPaidDate, "MMM d, yyyy") : "Enter Date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={editingPaidDate}
                              onSelect={(d) => {
                                if (d) {
                                  const today = new Date();
                                  today.setHours(23, 59, 59, 999);
                                  if (d > today) {
                                    toast.error("Paid date cannot be in the future");
                                    return;
                                  }
                                  setEditingPaidDate(d);
                                  setPaidDatePickerOpen(false);
                                }
                              }}
                              disabled={(date) => date > new Date()}
                              initialFocus
                              className={cn("p-3 pointer-events-auto")}
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      {editingPaidDate && (
                        <p className="text-xs text-muted-foreground">
                          Selected: {format(editingPaidDate, "MMMM d, yyyy")}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Smart status info banners */}
                  {paymentStatus === "paid" && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30 p-3">
                      <p className="text-sm text-emerald-700 dark:text-emerald-400">
                        <Check className="h-4 w-4 inline mr-1" />
                        Amount paid will be set to <strong>{formatCurrency(effectiveInvoiceTotal)}</strong> (full invoice total)
                      </p>
                    </div>
                  )}
                  {paymentStatus === "pending" && invoice.payment_status !== "pending" && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3">
                      <p className="text-sm text-amber-700 dark:text-amber-400">
                        Amount paid will be reset to {formatCurrency(0)}
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" size="sm" onClick={() => { setIsEditing(false); setPaidDatePickerOpen(false); }}>
                      <X className="h-4 w-4 mr-1" />
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSavePayment}
                      disabled={updateInvoice.isPending || (paymentStatus === "paid" && paidDatePickerOpen && !editingPaidDate)}
                    >
                      <Check className="h-4 w-4 mr-1" />
                      Save Changes
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Payment History */}
            {paymentRecords.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Receipt className="h-4 w-4" />
                    Payment History
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {paymentRecords.map((pr) => (
                      <div key={pr.id} className="flex items-center justify-between text-sm py-1.5 border-b last:border-0">
                        <div className="flex items-center gap-2">
                          <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{format(new Date(pr.payment_date + "T00:00:00"), "MMM d, yyyy")}</span>
                          {pr.payment_method && (
                            <Badge variant="outline" className="text-xs capitalize">
                              {pr.payment_method.replace("_", " ")}
                            </Badge>
                          )}
                          {/* Zoho sync status indicator */}
                          {zohoStatus?.connected ? (
                            pr.zoho_sync_status === "synced" ? (
                              <Check className="h-3.5 w-3.5 text-status-available" />
                            ) : pr.zoho_sync_status === "failed" ? (
                              <div className="flex items-center gap-1">
                                <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-5 px-1.5 text-xs text-destructive hover:text-destructive"
                                  disabled={syncPaymentRecord.isPending}
                                  onClick={() => syncPaymentRecord.mutate({ invoiceId: invoice.id, paymentRecordId: pr.id })}
                                >
                                  {syncPaymentRecord.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                                  Retry
                                </Button>
                              </div>
                            ) : (
                              <Loader2 className="h-3.5 w-3.5 text-warning animate-spin" />
                            )
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </div>
                        <span className="font-medium">{formatCurrency(pr.amount)}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between pt-2 text-sm font-semibold border-t">
                      <span>Total paid</span>
                      <span>{formatCurrency(paymentRecords.reduce((sum, pr) => sum + pr.amount, 0))} of {formatCurrency(effectiveInvoiceTotal)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Separator />

            {/* Invoice Details */}
            <div className="grid grid-cols-2 gap-6">
              {/* Client Info */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Client
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-sm">
                  {client ? (
                    <div className="space-y-1">
                      <p className="font-medium">{client.first_name} {client.last_name}</p>
                      {client.email && <p className="text-muted-foreground">{client.email}</p>}
                      {client.phone && <p className="text-muted-foreground">{client.phone}</p>}
                    </div>
                  ) : (
                    <p className="text-muted-foreground">No client data</p>
                  )}
                </CardContent>
              </Card>

              {/* Reservation/Vehicle Info */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Car className="h-4 w-4" />
                    Reservation
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-sm">
                  {reservation ? (
                    <div className="space-y-1">
                      <p className="font-medium">{reservation.reservation_number}</p>
                      {vehicle?.car_models && (
                        <p className="text-muted-foreground">
                          {vehicle.car_models.brand} {vehicle.car_models.model}
                        </p>
                      )}
                      <p className="text-muted-foreground">
                        {format(new Date(reservation.start_date), "MMM d")} -{" "}
                        {format(new Date(reservation.end_date), "MMM d, yyyy")}
                      </p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">No reservation data</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Amount Breakdown — Settlement gets a special breakdown view */}
            {invoice.invoice_type === "settlement" ? (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Settlement Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {(() => {
                    // Parse settlement details from notes
                    const notes = invoice.notes || "";
                    const lines = notes.split("\n");
                    
                    // Parse structured data from notes
                    const depositHeld = invoice.deposit_received || 0;
                    const depositApplied = invoice.deposit_applied || 0;
                    
                    // Derive charges from invoice_items when available (avoids stored header mismatch)
                    const settlementItems = invoiceItems.filter(i => i.line_type !== "tax" && i.line_type !== "deposit");
                    const chargeItems: { label: string; amount: number }[] = settlementItems.length > 0
                      ? settlementItems.map(i => ({ label: i.description, amount: Number(i.total_amount || 0) }))
                      : (() => {
                          // Fallback: parse from notes
                          const items: { label: string; amount: number }[] = [];
                          if (lines.length > 0 && lines[0].includes(";")) {
                            const parts = lines[0].split(";").map(p => p.trim());
                            for (const part of parts) {
                              const match = part.match(/^(.+?):\s*([\d.]+)$/);
                              if (match) items.push({ label: match[1].trim(), amount: parseFloat(match[2]) });
                            }
                          }
                          return items;
                        })();
                    
                    const totalCharges = chargeItems.length > 0
                      ? roundCurrency(chargeItems.reduce((s, i) => s + i.amount, 0))
                      : (invoice.subtotal || 0);
                    
                    // Extract deposit refund and amount collected from human-readable notes
                    let depositRefunded = 0;
                    let refundMethod = "";
                    let amountCollected = 0;
                    let amountStillDue = 0;
                    
                    for (const line of lines) {
                      const refundMatch = line.match(/Deposit refunded:\s*([\d.]+)\s*via\s*(.+)/);
                      if (refundMatch) {
                        depositRefunded = parseFloat(refundMatch[1]);
                        refundMethod = refundMatch[2].trim();
                      }
                      const collectedMatch = line.match(/Amount collected from customer:\s*([\d.]+)/);
                      if (collectedMatch) {
                        amountCollected = parseFloat(collectedMatch[1]);
                      }
                      const dueMatch = line.match(/Amount still due from customer:\s*([\d.]+)/);
                      if (dueMatch) {
                        amountStillDue = parseFloat(dueMatch[1]);
                      }
                    }
                    
                    // If no refund parsed from notes, calculate it
                    if (depositRefunded === 0 && depositHeld > depositApplied && totalCharges <= depositHeld) {
                      depositRefunded = depositHeld - depositApplied;
                    }
                    
                    return (
                      <div className="space-y-3 text-sm">
                        {/* Deposit held */}
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Deposit held:</span>
                          <span>{formatCurrency(depositHeld)}</span>
                        </div>
                        
                        <Separator />
                        
                        {/* Charges */}
                        <div>
                          <p className="font-semibold mb-1">Charges:</p>
                          {(() => {
                            const showInclBreakdown = ratesIncludeTax && taxRate > 0;
                            // Use line-item-derived total, not stored invoice.total_amount
                            const grossTotal = totalCharges;
                            const inclusiveInfo = showInclBreakdown ? extractTaxFromInclusive(grossTotal, taxRate) : null;

                            return (
                              <>
                                {chargeItems.length > 0 ? (
                                  chargeItems.map((item, idx) => (
                                    <div key={idx} className="flex justify-between pl-2 text-destructive">
                                      <span>{item.label}</span>
                                      <span>{formatCurrency(item.amount)}</span>
                                    </div>
                                  ))
                                ) : totalCharges > 0 ? (
                                  <div className="flex justify-between pl-2 text-destructive">
                                    <span>Total charges</span>
                                    <span>{formatCurrency(totalCharges)}</span>
                                  </div>
                                ) : (
                                  <div className="flex justify-between pl-2">
                                    <span className="text-muted-foreground">No charges</span>
                                    <span>{formatCurrency(0)}</span>
                                  </div>
                                )}
                                {showInclBreakdown && inclusiveInfo && grossTotal > 0 ? (
                                  <>
                                    <div className="flex justify-between font-semibold mt-1">
                                      <span>Subtotal (excl. tax):</span>
                                      <span>{formatCurrency(inclusiveInfo.exTax)}</span>
                                    </div>
                                    <div className="flex justify-between mt-1">
                                      <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                                      <span>{formatCurrency(inclusiveInfo.tax)}</span>
                                    </div>
                                    <div className="flex justify-between font-semibold mt-1">
                                      <span>Total charges (incl. tax):</span>
                                      <span>{formatCurrency(grossTotal)}</span>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="flex justify-between font-semibold mt-1">
                                      <span>Total charges:</span>
                                      <span>{formatCurrency(totalCharges)}</span>
                                    </div>
                                    {invoice.tax_amount != null && invoice.tax_amount > 0 && (
                                      <div className="flex justify-between mt-1">
                                        <span className="text-muted-foreground">
                                          Tax ({taxRate}%)
                                        </span>
                                        <span>+{formatCurrency(invoice.tax_amount)}</span>
                                      </div>
                                    )}
                                  </>
                                )}
                              </>
                            );
                          })()}
                          {/* Recalculate tax button */}
                          {taxRate > 0 && totalCharges > 0 && canRecordPayments && !readOnly && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="mt-2 w-full"
                              onClick={handleRecalculateTax}
                              disabled={updateInvoice.isPending}
                            >
                              <RefreshCw className="h-3 w-3 mr-1" />
                              Recalculate Tax ({taxRate}%)
                            </Button>
                          )}
                        </div>
                        
                        <Separator />
                        
                        {/* Settlement outcome */}
                        {depositApplied > 0 && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Deposit applied to charges:</span>
                            <span>{formatCurrency(depositApplied)}</span>
                          </div>
                        )}
                        
                        {depositRefunded > 0 && (
                          <div className="flex justify-between text-green-600 font-semibold">
                            <span>Deposit refunded{refundMethod ? ` (${refundMethod})` : ""}:</span>
                            <span>{formatCurrency(depositRefunded)}
                              {showDual && formatDual(depositRefunded) && (
                                <span className="ml-1 text-xs font-normal">({formatDual(depositRefunded)})</span>
                              )}
                            </span>
                          </div>
                        )}
                        
                        {effectiveInvoiceTotal > 0 && (
                          <>
                            <Separator />
                            <div className="flex justify-between font-semibold text-lg text-destructive">
                              <span>Amount due from customer:</span>
                              <span>{formatCurrency(effectiveInvoiceTotal)}
                                {showDual && formatDual(effectiveInvoiceTotal) && (
                                  <span className="ml-1 text-sm font-normal">({formatDual(effectiveInvoiceTotal)})</span>
                                )}
                              </span>
                            </div>
                            
                            {amountPaid > 0 && (
                              <div className="flex justify-between text-green-600">
                                <span>Amount collected:</span>
                                <span className="font-medium">{formatCurrency(amountPaid)}</span>
                              </div>
                            )}
                            {remainingBalance > 0 && (
                              <div className="flex justify-between text-amber-600 font-medium">
                                <span>Still to collect:</span>
                                <span>{formatCurrency(remainingBalance)}</span>
                              </div>
                            )}
                          </>
                        )}
                        
                        {effectiveInvoiceTotal === 0 && totalCharges > 0 && (
                          <div className="flex items-center gap-2 text-green-600 font-medium mt-1">
                            <Check className="h-4 w-4" />
                            Fully covered by deposit
                          </div>
                        )}
                        
                        {effectiveInvoiceTotal === 0 && totalCharges === 0 && depositRefunded > 0 && (
                          <div className="flex items-center gap-2 text-green-600 font-medium mt-1">
                            <Check className="h-4 w-4" />
                            No charges — full deposit refunded
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Amount Details
                  </CardTitle>
                </CardHeader>
                <CardContent>
                {(() => {
                    const showInclBreakdown = ratesIncludeTax && taxRate > 0;
                    const storedRentalItems = invoice.invoice_type === "rental"
                      ? invoiceItems.filter((item) => item.line_type !== "tax" && item.line_type !== "deposit")
                      : [];

                    if (storedRentalItems.length > 0) {
                      const grossSubtotal = roundCurrency(
                        storedRentalItems.reduce((sum, item) => sum + Number(item.total_amount || 0), 0)
                      );
                      const hasStoredDiscountLine = storedRentalItems.some(
                        (item) => item.line_type === "discount" || Number(item.total_amount || 0) < 0
                      );
                      const displayTotal = amountBreakdown?.total ?? roundCurrency(invoice.total_amount ?? 0);
                      const inclusiveTaxInfo = showInclBreakdown ? extractTaxFromInclusive(displayTotal, taxRate) : null;
                      const displayTax = showInclBreakdown
                        ? (inclusiveTaxInfo?.tax ?? 0)
                        : (amountBreakdown?.taxAmount ?? 0);

                      return (
                        <div className="space-y-2 text-sm">
                          {storedRentalItems.map((item) => {
                            const quantity = Number(item.quantity || 0);
                            const unitAmount = Number(item.unit_amount || 0);
                            const itemAmount = roundCurrency(Number(item.total_amount || 0));
                            const isNegative = itemAmount < 0;
                            const itemLabel = quantity > 1
                              ? `${item.description} (${quantity} × ${formatCurrency(unitAmount)})`
                              : item.description;

                            return (
                              <div key={item.id} className={cn("flex justify-between", isNegative && "text-green-600")}>
                                <span className={cn("text-muted-foreground", isNegative && "text-green-600")}>{itemLabel}</span>
                                <span>
                                  {isNegative ? "-" : ""}
                                  {formatCurrency(Math.abs(itemAmount))}
                                </span>
                              </div>
                            );
                          })}
                          <Separator />

                          {showInclBreakdown ? (
                            <>
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">Subtotal (excl. tax)</span>
                                <span>{formatCurrency(inclusiveTaxInfo?.exTax ?? 0)}</span>
                              </div>
                              {!hasStoredDiscountLine && (amountBreakdown?.discountAmount ?? 0) > 0 && (
                                <div className="flex justify-between text-green-600">
                                  <span>Discount</span>
                                  <span>-{formatCurrency(amountBreakdown?.discountAmount ?? 0)}</span>
                                </div>
                              )}
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                                <span>{formatCurrency(displayTax)}</span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">Subtotal</span>
                                <span>{formatCurrency(grossSubtotal)}</span>
                              </div>
                              {!hasStoredDiscountLine && (amountBreakdown?.discountAmount ?? 0) > 0 && (
                                <div className="flex justify-between text-green-600">
                                  <span>Discount</span>
                                  <span>-{formatCurrency(amountBreakdown?.discountAmount ?? 0)}</span>
                                </div>
                              )}
                              {displayTax > 0 && (
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                                  <span>{formatCurrency(displayTax)}</span>
                                </div>
                              )}
                            </>
                          )}

                          {taxRate > 0 && invoice.subtotal > 0 && !showInclBreakdown && canRecordPayments && !readOnly && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full"
                              onClick={handleRecalculateTax}
                              disabled={updateInvoice.isPending}
                            >
                              <RefreshCw className="h-3 w-3 mr-1" />
                              Recalculate Tax ({taxRate}%)
                            </Button>
                          )}
                          {invoice.invoice_type === "damage" && invoice.deposit_applied != null && invoice.deposit_applied > 0 && (
                            <div className="flex justify-between text-green-600">
                              <span>Deposit Applied</span>
                              <span>-{formatCurrency(invoice.deposit_applied)}</span>
                            </div>
                          )}
                          <Separator />
                          <div className="flex justify-between font-semibold text-lg">
                            <span>{showInclBreakdown ? "Total (incl. tax)" : "Total"}</span>
                            <span>{formatCurrency(displayTotal)}</span>
                          </div>

                          <Separator />

                          <div className="flex justify-between text-muted-foreground">
                            <span>Paid</span>
                            <span>{formatCurrency(amountPaid)}</span>
                          </div>
                          <div className="flex justify-between font-medium text-amber-600">
                            <span>Remaining balance</span>
                            <span>{formatCurrency(remainingBalance)}</span>
                          </div>
                        </div>
                      );
                    }

                    // Build line items at GROSS (tax-inclusive) amounts — never divide by tax rate
                    const lineItems: { label: string; amount: number }[] = [];

                    // Calculate extras total (gross amounts)
                    let extrasTotal = 0;
                    reservationExtras.forEach((re: any) => {
                      const name = re.rental_extras?.name || "Extra";
                      const itemTotal = re.total_price || 0;
                      extrasTotal += itemTotal;
                      lineItems.push({ label: name, amount: itemTotal });
                    });

                    // Pickup/dropoff fees (gross amounts)
                    let feesTotal = 0;
                    if (invoicePickupFee > 0) {
                      feesTotal += invoicePickupFee;
                      lineItems.push({ label: `Pickup fee${invoicePickupLocName ? ` (${invoicePickupLocName})` : ""}`, amount: invoicePickupFee });
                    }
                    if (invoiceDropoffFee > 0) {
                      feesTotal += invoiceDropoffFee;
                      lineItems.push({ label: `Drop-off fee${invoiceDropoffLocName ? ` (${invoiceDropoffLocName})` : ""}`, amount: invoiceDropoffFee });
                    }

                    // Vehicle rental computed from actual rates (gross amounts)
                    const gracePeriodHours = parseFloat(getSetting("grace_period_hours") || "0");
                    const invoiceRentalDays = reservation
                      ? calculateRentalDays(new Date(reservation.start_date), new Date(reservation.end_date), gracePeriodHours)
                      : 0;
                    const dailyRate = reservation?.daily_rate || 0;

                    // Compute rental amount directly from days × rate (with tiered pricing)
                    const carModel = reservation?.vehicles?.car_models;
                    const tieredBreakdown = calculateTieredPricing(invoiceRentalDays, {
                      dailyRate,
                      weeklyDiscountPct: carModel?.weekly_discount_percentage,
                      monthlyDiscountPct: carModel?.monthly_discount_percentage,
                    });
                    const fullRateRental = roundCurrency(tieredBreakdown.fullRateTotal);
                    const tieredDiscAmt = roundCurrency(tieredBreakdown.tieredDiscountAmount);
                    const rentalAmount = tieredDiscAmt > 0 ? fullRateRental : roundCurrency(tieredBreakdown.rentalTotal);

                    // All amounts are gross (tax-inclusive). Compute totals at gross level.
                    const grossSubtotal = roundCurrency(rentalAmount + extrasTotal + feesTotal);
                    const grossDiscount = roundCurrency((amountBreakdown?.discountAmount ?? 0) + tieredDiscAmt);
                    const grossAfterDiscount = roundCurrency(Math.max(0, grossSubtotal - grossDiscount));
                    const displayTotal = amountBreakdown?.total ?? roundCurrency(invoice.total_amount ?? 0);

                    // For tax-inclusive: extract tax from the final total, not per line item
                    const inclusiveTaxInfo = showInclBreakdown ? extractTaxFromInclusive(displayTotal, taxRate) : null;
                    const displayTax = showInclBreakdown
                      ? (inclusiveTaxInfo?.tax ?? 0)
                      : (amountBreakdown?.taxAmount ?? 0);

                    const rentalLabel = reservation
                      ? `Vehicle rental (${invoiceRentalDays} day${invoiceRentalDays !== 1 ? "s" : ""} × ${formatCurrency(dailyRate)}/day)`
                      : "Vehicle rental";

                    return (
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{rentalLabel}</span>
                          <span>{formatCurrency(rentalAmount)}</span>
                        </div>
                        {tieredDiscAmt > 0 && (
                          <div className="flex justify-between text-green-600">
                            <span>{tieredBreakdown.tierLabel}</span>
                            <span>-{formatCurrency(tieredDiscAmt)}</span>
                          </div>
                        )}
                        {lineItems.map((item, idx) => (
                          <div key={idx} className="flex justify-between">
                            <span className="text-muted-foreground">{item.label}</span>
                            <span>{formatCurrency(item.amount)}</span>
                          </div>
                        ))}
                        <Separator />

                        {showInclBreakdown ? (
                          <>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Subtotal (excl. tax)</span>
                              <span>{formatCurrency(inclusiveTaxInfo?.exTax ?? 0)}</span>
                            </div>
                            {grossDiscount > 0 && (
                              <div className="flex justify-between text-green-600">
                                <span>Discount</span>
                                <span>-{formatCurrency(amountBreakdown?.discountAmount ?? 0)}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                              <span>{formatCurrency(displayTax)}</span>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Subtotal</span>
                              <span>{formatCurrency(grossSubtotal)}</span>
                            </div>
                            {grossDiscount > 0 && (
                              <div className="flex justify-between text-green-600">
                                <span>Discount</span>
                                <span>-{formatCurrency(grossDiscount)}</span>
                              </div>
                            )}
                            {displayTax > 0 && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                                <span>{formatCurrency(displayTax)}</span>
                              </div>
                            )}
                          </>
                        )}

                        {taxRate > 0 && invoice.subtotal > 0 && !showInclBreakdown && canRecordPayments && !readOnly && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={handleRecalculateTax}
                            disabled={updateInvoice.isPending}
                          >
                            <RefreshCw className="h-3 w-3 mr-1" />
                            Recalculate Tax ({taxRate}%)
                          </Button>
                        )}
                        {invoice.invoice_type === "damage" && invoice.deposit_applied != null && invoice.deposit_applied > 0 && (
                          <div className="flex justify-between text-green-600">
                            <span>Deposit Applied</span>
                            <span>-{formatCurrency(invoice.deposit_applied)}</span>
                          </div>
                        )}
                        <Separator />
                        <div className="flex justify-between font-semibold text-lg">
                          <span>{showInclBreakdown ? "Total (incl. tax)" : "Total"}</span>
                          <span>{formatCurrency(displayTotal)}</span>
                        </div>
                        
                        <Separator />
                        <div className="flex justify-between text-green-600">
                          <span>Amount Paid</span>
                          <span className="font-medium">{formatCurrency(amountPaid)}</span>
                        </div>
                        {remainingBalance > 0 && (
                          <div className="flex justify-between text-amber-600 font-medium">
                            <span>Remaining Balance</span>
                            <span>{formatCurrency(remainingBalance)}</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            )}

            {/* Notes */}
            {invoice.notes && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{invoice.notes}</p>
                </CardContent>
              </Card>
            )}

            {/* Metadata */}
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {(invoice as any).invoice_date
                  ? `Invoice Date: ${format(new Date((invoice as any).invoice_date + "T00:00:00"), "MMM d, yyyy")}`
                  : `Created: ${format(new Date(invoice.created_at), "MMM d, yyyy 'at' HH:mm")}`}
                {!((invoice as any).invoice_date) && invoice.invoice_type === "rental" && (
                  <span className="ml-1 text-muted-foreground/60">(draft — date assigned at check-in)</span>
                )}
              </span>
              {invoice.due_date && (
                <span>Due: {formatReservationDateTime(invoice.due_date, "MMM d, yyyy")}</span>
              )}
            </div>
          </div>
      </DialogContent>
    </Dialog>
  );
}
