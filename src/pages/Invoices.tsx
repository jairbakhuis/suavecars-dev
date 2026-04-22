import { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "react-i18next";
import { useCreatePaymentRecord } from "@/hooks/use-payment-records";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TableFilters, FilterConfig, FilterType } from "@/components/ui/table-filters";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useInvoices,
  useCreateInvoice,
  useUpdateInvoice,
  useDeleteInvoice,
  PaymentStatus,
  InvoiceType,
  Invoice,
  getInvoiceBalance,
  getInvoiceOverpayment,
  isInvoiceOverpaid,
} from "@/hooks/use-invoices";
import { useReservations, Reservation } from "@/hooks/use-reservations";
import { ReservationDetailsDialog } from "@/components/reservations/ReservationDetailsDialog";
import { useClients } from "@/hooks/use-clients";
import { useDamageReports, DamageReport } from "@/hooks/use-damage-reports";
import { InvoiceTypeSelector } from "@/components/invoices/InvoiceTypeSelector";
import { DamageInvoiceForm } from "@/components/invoices/DamageInvoiceForm";
import { InvoiceLineItems, InvoiceLineItem } from "@/components/invoices/InvoiceLineItems";
import { insertInvoiceItems, buildNotesFromItems } from "@/hooks/use-invoice-items";
import { InvoiceDetailsDialog } from "@/components/invoices/InvoiceDetailsDialog";
import { Plus, Trash2, Edit, Receipt, DollarSign, AlertTriangle, ChevronLeft, ChevronRight, Eye, FileText, Clock, Car, Flame, Fuel, CalendarClock, EyeOff, Download, CalendarIcon, RotateCcw, Percent, Check, Calculator, RefreshCw } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Switch } from "@/components/ui/switch";
import { format } from "date-fns";
import { toast } from "sonner";
import { useCurrency } from "@/hooks/use-currency";
import { ExportInvoicesDialog } from "@/components/invoices/ExportInvoicesDialog";
import { useSettings } from "@/hooks/use-settings";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useDualCurrency } from "@/hooks/use-dual-currency";
import { getExportStatus, ExportStatus } from "@/lib/export/export-hash";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { calculateTax, extractTaxFromInclusive, buildInvoicePricingBreakdown, calculateTieredPricing, calculateRentalDays, roundCurrency } from "@/lib/pricing-utils";
import { useTenant } from "@/contexts/TenantContext";

const Invoices = () => {
  const { t } = useTranslation();
  const { tenantId } = useTenant();
  const { data: invoices = [], isLoading } = useInvoices();
  const { data: reservations = [] } = useReservations();
  const { data: clients = [] } = useClients();
  const { data: allDamageReports = [] } = useDamageReports();
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const deleteInvoice = useDeleteInvoice();
  const createPaymentRecord = useCreatePaymentRecord();
  const { format: formatCurrency, formatSimple } = useCurrency();
  const { getSetting } = useSettings();
  const { data: businessSettings = [] } = useBusinessSettings();
  const currencyCode = getSetting("currency", "EUR");
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const { showDual, formatDual } = useDualCurrency();
  const [isRecalculatingTax, setIsRecalculatingTax] = useState(false);

  // Fetch actual payment records to derive real "Paid" amounts
  const { data: paymentRecords = [] } = useQuery({
    queryKey: ["payment-records-by-invoice", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("payment_records")
        .select("invoice_id, amount");
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as { invoice_id: string; amount: number }[];
    },
  });

  // Build a map of invoice_id -> total paid from payment_records
  const paymentsByInvoice = useMemo(() => {
    const map = new Map<string, number>();
    paymentRecords.forEach((pr) => {
      map.set(pr.invoice_id, (map.get(pr.invoice_id) || 0) + pr.amount);
    });
    return map;
  }, [paymentRecords]);

  // Helper: get real paid amount for an invoice (payment_records + deposit_applied)
  // Falls back to amount_paid for historical invoices without payment_records
  const getRealPaid = useCallback((invoice: Invoice) => {
    const fromPayments = paymentsByInvoice.get(invoice.id);
    const fromDeposit = invoice.deposit_applied || 0;
    // If no payment_records exist for this invoice, fall back to the static amount_paid field
    if (fromPayments === undefined) {
      return (invoice.amount_paid || 0) + fromDeposit;
    }
    return fromPayments + fromDeposit;
  }, [paymentsByInvoice]);
  // Build dynamic filter config with client options
  const invoiceFilters: FilterConfig[] = useMemo(() => {
    // Get unique clients from invoices
    const uniqueClients = new Map<string, string>();
    invoices.forEach((inv) => {
      if (inv.clients && inv.client_id) {
        uniqueClients.set(inv.client_id, `${inv.clients.first_name} ${inv.clients.last_name}`);
      }
    });
    const clientOptions = Array.from(uniqueClients.entries())
      .map(([value, label]) => ({ label, value }))
      .sort((a, b) => a.label.localeCompare(b.label));

    return [
      {
        id: "search",
        label: "Search",
        type: "search" as FilterType,
        placeholder: "Search invoices, clients...",
        searchFields: [
          "invoice_number",
          "clients.first_name",
          "clients.last_name",
          "reservations.reservation_number",
        ],
      },
      {
        id: "payment_status",
        label: "Status",
        type: "select" as FilterType,
        options: [
          { label: "Pending", value: "pending" },
          { label: "Paid", value: "paid" },
          { label: "Partial", value: "partial" },
          { label: "Overdue", value: "overdue" },
        ],
      },
      {
        id: "invoice_type",
        label: "Type",
        type: "select" as FilterType,
        options: [
          { label: "Rental", value: "rental" },
          { label: "Damage", value: "damage" },
          { label: "Fuel", value: "fuel" },
          { label: "Sale", value: "sale" },
        ],
      },
      {
        id: "client_id",
        label: "Client",
        type: "select" as FilterType,
        options: clientOptions,
      },
    ];
  }, [invoices]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [wizardStep, setWizardStep] = useState(1);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [viewReservation, setViewReservation] = useState<Reservation | null>(null);
  const [reservationDialogOpen, setReservationDialogOpen] = useState(false);
  const [filteredInvoices, setFilteredInvoices] = useState<Invoice[]>([]);
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([
    { id: crypto.randomUUID(), description: "", amount: 0 },
  ]);
  const [activeTab, setActiveTab] = useState("all");
  const [hidePaid, setHidePaid] = useState(false);
  const [showPaidDateColumn, setShowPaidDateColumn] = useState(false);
  const [showExportStatusColumn, setShowExportStatusColumn] = useState(false);
  const [showZohoColumn, setShowZohoColumn] = useState(false);
  const [zohoSyncFilter, setZohoSyncFilter] = useState<string>("all");
  const [exportStatusFilter, setExportStatusFilter] = useState<ExportStatus | "all">("all");

  // Callback for filtered invoices
  const handleFilteredInvoicesChange = useCallback((data: Invoice[]) => {
    setFilteredInvoices(data);
  }, []);

  // Pre-filter invoices by active tab, hide-paid toggle, and zoho sync filter
  const tabFilteredInvoices = useMemo(() => {
    let filtered = invoices;
    if (activeTab === "settlements") {
      filtered = filtered.filter((i) => i.invoice_type === "settlement");
    } else if (activeTab === "sales") {
      filtered = filtered.filter((i) => i.invoice_type === "sale");
    } else if (activeTab === "integrity") {
      // Data integrity tab: show only invoices with anomalies
      // - overpaid (amount_paid > total_amount)
      // - status mismatch (marked paid but underpaid by more than €0.01)
      filtered = filtered.filter((i) => {
        if (isInvoiceOverpaid(i)) return true;
        const totalPaid = (i.amount_paid || 0) + (i.deposit_applied || 0);
        if (i.payment_status === "paid" && totalPaid + 0.01 < i.total_amount) return true;
        return false;
      });
    } else {
      // Always exclude settlements and sales from main tabs
      filtered = filtered.filter((i) => i.invoice_type !== "settlement" && i.invoice_type !== "sale");
      if (activeTab !== "all") filtered = filtered.filter((i) => i.invoice_type === activeTab);
    }
    if (hidePaid && activeTab !== "integrity") filtered = filtered.filter((i) => i.payment_status !== "paid");
    if (exportStatusFilter !== "all") {
      filtered = filtered.filter((i) => getExportStatus(i) === exportStatusFilter);
    }
    if (zohoSyncFilter !== "all") {
      filtered = filtered.filter((i) => i.zoho_sync_status === zohoSyncFilter);
    }
    return filtered;
  }, [invoices, activeTab, hidePaid, exportStatusFilter, zohoSyncFilter]);

  const reservationAmountById = useMemo(() => {
    return new Map(
      reservations.map((reservation) => [
        reservation.id,
        buildInvoicePricingBreakdown({
          subtotalBeforeDiscount: reservation.subtotal_before_discount,
          discountAmount: reservation.coupon_discount_amount,
          totalAmount: reservation.total_amount,
        }).total,
      ])
    );
  }, [reservations]);

  const getEffectiveInvoiceTotal = useCallback((invoice: Invoice) => {
    if (invoice.invoice_type !== "rental") return invoice.total_amount;
    return buildInvoicePricingBreakdown({
      subtotalBeforeDiscount: invoice.reservations?.subtotal_before_discount ?? invoice.subtotal,
      discountAmount: invoice.discount_amount,
      taxAmount: invoice.tax_amount,
      totalAmount: invoice.total_amount,
    }).total || reservationAmountById.get(invoice.reservation_id) || invoice.total_amount;
  }, [reservationAmountById]);

  // Build reservation-level aggregate totals (excluding settlements)
  const reservationTotals = useMemo(() => {
    const map = new Map<string, { paid: number; balance: number }>();
    invoices
      .filter((i) => i.invoice_type !== "settlement")
      .forEach((inv) => {
        const effectiveTotal = getEffectiveInvoiceTotal(inv);
        const paid = getRealPaid(inv);
        const existing = map.get(inv.reservation_id) || { paid: 0, balance: 0 };
        existing.paid += paid;
        existing.balance += effectiveTotal - paid;
        map.set(inv.reservation_id, existing);
      });
    return map;
  }, [invoices, getEffectiveInvoiceTotal, getRealPaid]);

  const getEffectiveInvoiceBalance = useCallback((invoice: Invoice) => {
    // No special "refunded" handling — use actual payment data
    const totalPaid = getRealPaid(invoice);
    // For settlements: total_amount is net (after deposit), so balance = total_amount - paid
    // For other types: balance = effective total - total paid (including deposit)
    if (invoice.invoice_type === "settlement") {
      return Math.max(0, invoice.total_amount - totalPaid);
    }
    return Math.max(0, getEffectiveInvoiceTotal(invoice) - totalPaid);
  }, [getEffectiveInvoiceTotal, getRealPaid]);

  const [editPaidDate, setEditPaidDate] = useState<string | null>(null);
  const [showEditPaidDatePicker, setShowEditPaidDatePicker] = useState(false);
  const [editPartialPaidDate, setEditPartialPaidDate] = useState<string | null>(new Date().toISOString().split("T")[0]);
  const [showEditPartialPaidDatePicker, setShowEditPartialPaidDatePicker] = useState(false);
  const [newPartialPayment, setNewPartialPayment] = useState<number>(0);
  // Edit-dialog discount can be entered as a fixed amount or a percentage of the (pre-tax) subtotal.
  const [editDiscountType, setEditDiscountType] = useState<"fixed" | "percentage">("fixed");
  const [editDiscountPercent, setEditDiscountPercent] = useState<number>(0);

  const [form, setForm] = useState({
    reservation_id: "",
    client_id: "",
    subtotal: 0,
    tax_amount: 0,
    discount_amount: 0,
    amount_paid: 0,
    payment_status: "pending" as PaymentStatus,
    payment_method: "",
    notes: "",
    invoice_type: "rental" as InvoiceType,
    deposit_received: 0,
    deposit_applied: 0,
  });

  const [damageFormValues, setDamageFormValues] = useState<{
    damages: { id: string; repair_cost: number }[];
    depositReceived: boolean;
    depositAmount: number;
    totalDamages: number;
    depositApplied: number;
    amountDue: number;
    refundAmount: number;
  } | null>(null);

  // Get return damages for selected reservation
  const getReturnDamagesForReservation = (reservationId: string): DamageReport[] => {
    if (!reservationId) return [];
    const reservation = reservations.find(r => r.id === reservationId);
    if (!reservation || reservation.status !== "completed") return [];
    return allDamageReports.filter(d => d.reservation_id === reservationId);
  };

  const selectedReservation = reservations.find((r) => r.id === form.reservation_id);
  const returnDamages = getReturnDamagesForReservation(form.reservation_id);
  const hasDamages = returnDamages.length > 0;

  // Fetch reservation extras for the edit invoice breakdown
  const { data: editReservationExtras = [] } = useQuery({
    queryKey: ["reservation-extras-for-edit-invoice", form.reservation_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reservation_extras")
        .select("*, rental_extras:rental_extras(*)")
        .eq("reservation_id", form.reservation_id);
      if (error) throw error;
      return data || [];
    },
    enabled: !!form.reservation_id && !!editingId,
  });
  const estimatedDamageCost = returnDamages.reduce((sum, d) => sum + (d.repair_cost || 0), 0);
  const defaultDepositAmount = selectedReservation?.deposit_amount || 0;

  // Tax settings
  const taxRate = parseFloat(businessSettings.find((s) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = businessSettings.find((s) => s.key === "rates_include_tax")?.value === "true";

  // Auto-calculate tax from entered subtotal amount.
  // In inclusive mode, tax is extracted; in exclusive mode, tax is added.
  const autoCalcTax = useCallback((amount: number): number => {
    if (taxRate <= 0 || amount <= 0) return 0;
    return calculateTax(amount, taxRate, ratesIncludeTax).taxAmount;
  }, [taxRate, ratesIncludeTax]);

  const calculateTotal = () => {
    if (form.invoice_type === "damage" && damageFormValues) {
      return damageFormValues.amountDue;
    }

    // In edit mode with tax-inclusive pricing, the subtotal input is tax-included.
    // So total is subtotal minus discount (tax is informational and extracted).
    if (editingId && ratesIncludeTax) {
      return Math.max(0, form.subtotal - form.discount_amount);
    }

    // Default: subtotal is pre-tax, so total = subtotal + tax - discount
    const subtotal = editingId
      ? form.subtotal
      : lineItems.reduce((sum, item) => sum + (item.amount || 0), 0);
    return Math.max(0, subtotal + form.tax_amount - form.discount_amount);
  };

  // Keep the existing type-based filtering for downstream invoice flows,
  // but don't block the initial reservation picker from showing reservations.
  const availableReservations = reservations.filter((r) => {
    if (editingId) {
      const currentInvoice = invoices.find(i => i.id === editingId);
      if (currentInvoice?.reservation_id === r.id) return true;
    }
    if (wizardStep === 2 && form.invoice_type === "damage") {
      const hasDamageInvoice = invoices.some(
        (i) => i.reservation_id === r.id && i.invoice_type === "damage"
      );
      return !hasDamageInvoice;
    }
    if (form.invoice_type === "fuel") {
      const hasFuelInvoice = invoices.some(
        (i) => i.reservation_id === r.id && i.invoice_type === "fuel"
      );
      return !hasFuelInvoice;
    }
    const hasRentalInvoice = invoices.some(
      (i) => i.reservation_id === r.id && i.invoice_type === "rental"
    );
    return !hasRentalInvoice;
  });

  const reservationOptions = !editingId && wizardStep === 1
    ? reservations
    : availableReservations;

  const handleReservationSelect = (resId: string) => {
    const reservation = reservations.find((r) => r.id === resId);
    if (reservation) {
      // For inclusive mode: reservation.total_amount includes tax
      // Extract pre-tax subtotal and tax from it
      const rawAmount = form.invoice_type === "rental" ? reservation.total_amount : 0;
      let subtotal = rawAmount;
      let tax = 0;
      if (taxRate > 0 && rawAmount > 0) {
        if (ratesIncludeTax) {
          // Extract tax from inclusive amount
          tax = Math.round(rawAmount * taxRate / (100 + taxRate) * 100) / 100;
          subtotal = Math.round((rawAmount - tax) * 100) / 100;
        } else {
          // Add tax on top
          subtotal = rawAmount;
          tax = Math.round(rawAmount * taxRate / 100 * 100) / 100;
        }
      }
      setForm({
        ...form,
        reservation_id: resId,
        client_id: reservation.client_id,
        subtotal,
        tax_amount: tax,
      });
      // Pre-populate line items for rental
      if (form.invoice_type === "rental") {
        setLineItems([
          { id: crypto.randomUUID(), description: "Rental fee", amount: subtotal },
        ]);
      } else {
        setLineItems([{ id: crypto.randomUUID(), description: "", amount: 0 }]);
      }
    }
  };

  const handleSubmit = async () => {
    const isSaleInvoice = form.invoice_type === "sale";
    if (!isSaleInvoice && (!form.reservation_id || !form.client_id)) {
      toast.error("Please select a reservation");
      return;
    }

    try {
      if (editingId) {
        const total = calculateTotal();
        const existingInvoice = invoices?.find(i => i.id === editingId);
        const previousAmountPaid = existingInvoice?.amount_paid || 0;

        if (form.payment_status === "partial") {
          // New partial payment flow: add newPartialPayment to existing amount
          if (newPartialPayment <= 0) {
            toast.error("Please enter a new payment amount greater than 0");
            return;
          }
          const newTotalPaid = previousAmountPaid + newPartialPayment;
          if (newTotalPaid > total) {
            toast.error("New payment amount exceeds the open balance");
            return;
          }
          if (!editPartialPaidDate) {
            toast.error("Please select a payment date");
            return;
          }

          const finalStatus = newTotalPaid >= total ? "paid" : "partial";

          await updateInvoice.mutateAsync({
            id: editingId,
            subtotal: ratesIncludeTax ? Math.max(0, form.subtotal - (form.tax_amount || 0)) : form.subtotal,
            tax_amount: form.tax_amount || null,
            discount_amount: form.discount_amount || null,
            total_amount: total,
            payment_status: finalStatus,
            amount_paid: newTotalPaid,
            payment_method: form.payment_method || null,
            paid_at: finalStatus === "paid" ? new Date().toISOString() : (existingInvoice?.paid_at || null),
            paid_date: finalStatus === "paid" ? editPartialPaidDate : undefined,
            notes: form.notes || null,
          });

          await createPaymentRecord.mutateAsync({
            invoice_id: editingId,
            amount: newPartialPayment,
            payment_date: editPartialPaidDate,
            payment_method: form.payment_method || null,
          });
        } else {
          // Existing flow for paid/pending/overdue/refunded
          const amountPaid = form.payment_status === "paid" ? total : form.payment_status === "pending" ? 0 : form.amount_paid;

          if (form.payment_status === "paid" && !editPaidDate) {
            toast.error("Please select a paid date");
            return;
          }

          const normalizedSubtotal = ratesIncludeTax
            ? Math.max(0, form.subtotal - (form.tax_amount || 0))
            : form.subtotal;

          await updateInvoice.mutateAsync({
            id: editingId,
            subtotal: normalizedSubtotal,
            tax_amount: form.tax_amount || null,
            discount_amount: form.discount_amount || null,
            total_amount: total,
            payment_status: form.payment_status,
            amount_paid: amountPaid,
            payment_method: form.payment_method || null,
            paid_at: form.payment_status === "paid"
              ? (existingInvoice?.paid_at || new Date().toISOString())
              : (amountPaid > 0 ? (existingInvoice?.paid_at || null) : null),
            paid_date: form.payment_status === "paid" ? editPaidDate : (form.payment_status === "pending" ? null : undefined),
            notes: form.notes || null,
          });

          // Insert payment record when payment amount changes (for paid status)
          if (amountPaid > previousAmountPaid) {
            const paymentDelta = amountPaid - previousAmountPaid;
            const paymentDate = form.payment_status === "paid" && editPaidDate
              ? editPaidDate
              : new Date().toISOString().split("T")[0];
            await createPaymentRecord.mutateAsync({
              invoice_id: editingId,
              amount: paymentDelta,
              payment_date: paymentDate,
              payment_method: form.payment_method || null,
            });
          }
        }

        toast.success("Invoice updated");
      } else {
      const isDamageInvoice = form.invoice_type === "damage";
        const lineSubtotal = lineItems.reduce((sum, item) => sum + (item.amount || 0), 0);
        const lineNotes = lineItems
          .filter((item) => item.description?.trim())
          .map((item) => `${item.description.trim()}: ${item.amount.toFixed(2)}`)
          .join("; ");

        const createdInvoice = await createInvoice.mutateAsync({
          reservation_id: form.reservation_id,
          client_id: form.client_id,
          subtotal: isDamageInvoice && damageFormValues ? damageFormValues.totalDamages : lineSubtotal,
          tax_amount: isDamageInvoice ? 0 : (form.tax_amount || null),
          discount_amount: isDamageInvoice && damageFormValues ? damageFormValues.depositApplied : (form.discount_amount || null),
          total_amount: isDamageInvoice && damageFormValues ? damageFormValues.totalDamages : calculateTotal(),
          amount_paid: form.payment_status === "paid" 
            ? (isDamageInvoice && damageFormValues ? damageFormValues.totalDamages : calculateTotal())
            : ((isDamageInvoice || form.invoice_type === "fuel") && damageFormValues?.depositApplied
              ? damageFormValues.depositApplied
              : 0),
          payment_status: form.payment_status === "paid" 
            ? "paid" 
            : ((isDamageInvoice || form.invoice_type === "fuel") && damageFormValues?.depositApplied && damageFormValues.depositApplied >= damageFormValues.totalDamages
              ? "paid" 
              : (isDamageInvoice || form.invoice_type === "fuel") && damageFormValues?.depositApplied && damageFormValues.depositApplied > 0
                ? "partial"
                : form.payment_status),
          due_date: undefined,
          paid_at: form.payment_status === "paid" || ((isDamageInvoice || form.invoice_type === "fuel") && damageFormValues?.depositApplied && damageFormValues.depositApplied >= damageFormValues.totalDamages)
            ? new Date().toISOString() : null,
          payment_method: form.payment_method || null,
          notes: isDamageInvoice && damageFormValues?.refundAmount 
            ? `Damage invoice. Refund due to customer: $${damageFormValues.refundAmount.toFixed(2)}` 
            : (lineNotes || form.notes || null),
          invoice_type: form.invoice_type,
          deposit_received: isDamageInvoice && damageFormValues?.depositReceived ? damageFormValues.depositAmount : null,
          deposit_applied: isDamageInvoice && damageFormValues ? damageFormValues.depositApplied : null,
        });

        // Insert structured line items into invoice_items table
        if (tenantId && createdInvoice?.id && !isDamageInvoice) {
          const structuredItems = lineItems
            .filter((item) => item.description?.trim() && item.amount > 0)
            .map((item) => ({
              description: item.description.trim(),
              quantity: 1,
              unit_amount: item.amount,
              total_amount: item.amount,
              line_type: "other" as const,
            }));
          if (structuredItems.length > 0) {
            await insertInvoiceItems(createdInvoice.id, tenantId, structuredItems);
          }
        }

        toast.success("Invoice created");
      }
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error("Failed to save invoice");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setWizardStep(1);
    setDamageFormValues(null);
    setEditPaidDate(null);
    setShowEditPaidDatePicker(false);
    setEditPartialPaidDate(new Date().toISOString().split("T")[0]);
    setShowEditPartialPaidDatePicker(false);
    setNewPartialPayment(0);
    setEditDiscountType("fixed");
    setEditDiscountPercent(0);
    setLineItems([{ id: crypto.randomUUID(), description: "", amount: 0 }]);
    setForm({
      reservation_id: "",
      client_id: "",
      subtotal: 0,
      tax_amount: 0,
      discount_amount: 0,
      amount_paid: 0,
      payment_status: "pending",
      payment_method: "",
      notes: "",
      invoice_type: "rental",
      deposit_received: 0,
      deposit_applied: 0,
    });
  };

  const openEdit = (invoice: typeof invoices[0]) => {
    setEditingId(invoice.id);
    setWizardStep(2);
    setEditPaidDate(invoice.paid_date || null);
    setShowEditPaidDatePicker(false);
    setNewPartialPayment(0);
    setEditDiscountType("fixed");
    setEditDiscountPercent(0);

    // In tax-inclusive mode, edit subtotal input represents tax-included amount.
    const displaySubtotal = ratesIncludeTax
      ? Number(invoice.subtotal || 0) + Number(invoice.tax_amount || 0)
      : Number(invoice.subtotal || 0);

    const inferredTax = Number(invoice.tax_amount || 0) > 0
      ? Number(invoice.tax_amount || 0)
      : autoCalcTax(displaySubtotal);

    setForm({
      reservation_id: invoice.reservation_id || "",
      client_id: invoice.client_id || "",
      subtotal: displaySubtotal,
      tax_amount: inferredTax,
      discount_amount: invoice.discount_amount || 0,
      amount_paid: invoice.amount_paid || 0,
      payment_status: invoice.payment_status,
      payment_method: invoice.payment_method || "",
      notes: invoice.notes || "",
      invoice_type: invoice.invoice_type,
      deposit_received: invoice.deposit_received || 0,
      deposit_applied: invoice.deposit_applied || 0,
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this invoice?")) return;
    try {
      await deleteInvoice.mutateAsync(id);
      toast.success("Invoice deleted");
    } catch (error) {
      toast.error("Failed to delete invoice");
    }
  };

  // Count invoices missing tax for the recalculate button
  const invoicesMissingTax = invoices.filter((i) => {
    if (Number(i.tax_amount || 0) > 0) return false;
    if (i.invoice_type === "settlement") {
      return Number(i.subtotal || 0) > 0;
    }
    return Number(i.total_amount || 0) > 0;
  });

  const handleRecalculateTax = async () => {
    if (taxRate <= 0) {
      toast.error("No tax rate configured. Please set a tax rate in Settings first.");
      return;
    }
    if (invoicesMissingTax.length === 0) {
      toast.info("All invoices already have tax calculated.");
      return;
    }
    if (!confirm(`This will recalculate tax (${taxRate}%) for ${invoicesMissingTax.length} invoice(s) that currently have no tax. Continue?`)) return;

    setIsRecalculatingTax(true);
    let updated = 0;
    let failed = 0;

    for (const invoice of invoicesMissingTax) {
      try {
        // Settlement invoices can have total_amount = 0 (deposit fully covered),
        // so use subtotal as the source amount in that case.
        const sourceAmount = invoice.invoice_type === "settlement"
          ? Number(invoice.subtotal || 0)
          : Number(invoice.total_amount || 0);

        if (sourceAmount <= 0) {
          failed++;
          continue;
        }

        if (ratesIncludeTax) {
          // Inclusive: source amount already includes tax → extract it.
          const result = calculateTax(sourceAmount, taxRate, true);
          await updateInvoice.mutateAsync({
            id: invoice.id,
            subtotal: result.subtotal,
            tax_amount: result.taxAmount,
            ...(invoice.invoice_type !== "settlement" ? { total_amount: sourceAmount } : {}),
          });
        } else {
          // Exclusive: source amount is pre-tax → add tax on top.
          const result = calculateTax(sourceAmount, taxRate, false);
          await updateInvoice.mutateAsync({
            id: invoice.id,
            subtotal: sourceAmount,
            tax_amount: result.taxAmount,
            ...(invoice.invoice_type !== "settlement" ? { total_amount: result.total } : {}),
          });
        }

        updated++;
      } catch (err) {
        console.error(`Failed to recalculate tax for invoice ${invoice.invoice_number}:`, err);
        failed++;
      }
    }

    setIsRecalculatingTax(false);
    if (failed > 0) {
      toast.warning(`Updated ${updated} invoices, ${failed} failed.`);
    } else {
      toast.success(`Tax recalculated for ${updated} invoice(s).`);
    }
  };

  const nonSettlementInvoices = invoices.filter((i) => i.invoice_type !== "settlement" && i.invoice_type !== "sale");
  const totalRevenue = nonSettlementInvoices
    .reduce((sum, i) => sum + i.total_amount, 0);
  const totalPaid = nonSettlementInvoices
    .reduce((sum, i) => sum + getRealPaid(i), 0);
  const paidCount = nonSettlementInvoices.filter((i) => i.payment_status === "paid").length;

  const totalPending = nonSettlementInvoices
    .filter((i) => i.payment_status === "pending" || i.payment_status === "partial")
    .reduce((sum, i) => sum + i.total_amount, 0);
  const pendingCount = nonSettlementInvoices.filter((i) => i.payment_status === "pending" || i.payment_status === "partial").length;

  const totalOverdue = nonSettlementInvoices
    .filter((i) => i.payment_status === "overdue")
    .reduce((sum, i) => sum + i.total_amount, 0);
  const overdueCount = nonSettlementInvoices.filter((i) => i.payment_status === "overdue").length;

  const totalOutstanding = nonSettlementInvoices
    .filter((i) => i.payment_status !== "paid")
    .reduce((sum, i) => sum + getEffectiveInvoiceBalance(i), 0);
  const outstandingCount = nonSettlementInvoices.filter((i) => i.payment_status !== "paid").length;

  const totalTax = nonSettlementInvoices.reduce((sum, i) => sum + (i.tax_amount || 0), 0);
  const totalDiscount = nonSettlementInvoices.reduce((sum, i) => sum + (i.discount_amount || 0), 0);

  // Data integrity: count invoices that need human review (overpaid OR marked-paid-but-underpaid)
  const integrityIssueCount = useMemo(() => {
    return invoices.filter((i) => {
      if (isInvoiceOverpaid(i)) return true;
      const totalPaid = (i.amount_paid || 0) + (i.deposit_applied || 0);
      if (i.payment_status === "paid" && totalPaid + 0.01 < i.total_amount) return true;
      return false;
    }).length;
  }, [invoices]);


  const handleViewInvoice = (invoice: Invoice) => {
    setSelectedInvoiceId(invoice.id);
    setDetailsDialogOpen(true);
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "rental": return <Car className="h-3 w-3" />;
      case "damage": return <AlertTriangle className="h-3 w-3" />;
      case "fuel": return <Fuel className="h-3 w-3" />;
      case "settlement": return <Receipt className="h-3 w-3" />;
      default: return <Receipt className="h-3 w-3" />;
    }
  };

  const getTypeBadgeClass = (type: string) => {
    switch (type) {
      case "rental": return "bg-emerald-500/10 text-emerald-700 border-emerald-200 dark:text-emerald-400 dark:border-emerald-800";
      case "damage": return "bg-red-500/10 text-red-700 border-red-200 dark:text-red-400 dark:border-red-800";
      case "fuel": return "bg-amber-500/10 text-amber-700 border-amber-200 dark:text-amber-400 dark:border-amber-800";
      case "settlement": return "bg-blue-500/10 text-blue-700 border-blue-200 dark:text-blue-400 dark:border-blue-800";
      default: return "";
    }
  };

  const getStatusDot = (status: string) => {
    switch (status) {
      case "paid": return "bg-emerald-500";
      case "pending": return "bg-amber-500";
      case "partial": return "bg-blue-500";
      case "overdue": return "bg-red-500";
      default: return "bg-muted-foreground";
    }
  };

  const columns = [
    {
      header: "Invoice #",
      accessorKey: "invoice_number" as const,
      cell: (row: Invoice) => (
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{row.invoice_number}</span>
        </div>
      ),
      sortable: true,
    },
    {
      header: "Type",
      accessorKey: "invoice_type" as const,
      cell: (row: Invoice) => (
        <Badge variant="outline" className={getTypeBadgeClass(row.invoice_type)}>
          {getTypeIcon(row.invoice_type)}
          <span className="ml-1 capitalize">{row.invoice_type}</span>
        </Badge>
      ),
      sortable: true,
    },
    {
      header: "Reservation",
      cell: (row: Invoice) => {
        const reservation = reservations.find(r => r.id === row.reservation_id);
        return row.reservations?.reservation_number ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (reservation) {
                setViewReservation(reservation);
                setReservationDialogOpen(true);
              }
            }}
            className="font-mono text-sm text-primary hover:underline cursor-pointer"
          >
            {row.reservations.reservation_number}
          </button>
        ) : (
          <span className="text-muted-foreground">-</span>
        );
      },
      sortable: true,
      sortFn: (a: Invoice, b: Invoice) => {
        const aNum = a.reservations?.reservation_number || "";
        const bNum = b.reservations?.reservation_number || "";
        return aNum.localeCompare(bNum);
      },
    },
    {
      header: "Client",
      cell: (row: Invoice) =>
        row.clients
          ? `${row.clients.first_name} ${row.clients.last_name}`
          : "-",
      sortable: true,
      sortFn: (a: Invoice, b: Invoice) => {
        const aClient = a.clients ? `${a.clients.first_name} ${a.clients.last_name}` : "";
        const bClient = b.clients ? `${b.clients.first_name} ${b.clients.last_name}` : "";
        return aClient.localeCompare(bClient);
      },
    },
    {
      header: "Total",
      accessorKey: "total_amount" as const,
      cell: (row: Invoice) => {
        const effectiveTotal = getEffectiveInvoiceTotal(row);
        return (
          <div>
            <span className="font-medium">{formatCurrency(effectiveTotal)}</span>
            {showDual && <div className="text-xs text-muted-foreground/70">{formatDual(effectiveTotal)}</div>}
          </div>
        );
      },
      sortable: true,
      sortFn: (a: Invoice, b: Invoice) => getEffectiveInvoiceTotal(a) - getEffectiveInvoiceTotal(b),
    },
    {
      header: "Paid",
      accessorKey: "amount_paid" as const,
      cell: (row: Invoice) => {
        const paid = getRealPaid(row);
        const overpayment = getInvoiceOverpayment(row);
        return (
          <div>
            <span className="text-emerald-600">{formatCurrency(paid)}</span>
            {showDual && <div className="text-xs text-muted-foreground/70">{formatDual(paid)}</div>}
            {overpayment > 0 && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge variant="outline" className="mt-1 border-amber-500 bg-amber-50 text-amber-700 hover:bg-amber-100 cursor-help">
                      <AlertTriangle className="h-3 w-3 mr-1" />
                      Overpaid {formatCurrency(overpayment)}
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="max-w-xs text-xs">
                      Amount paid exceeds invoice total by {formatCurrency(overpayment)}.
                      Review payment records — this may need a refund or credit note.
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        );
      },
      sortable: true,
      sortFn: (a: Invoice, b: Invoice) => {
        return getRealPaid(a) - getRealPaid(b);
      },
    },
    {
      header: "Balance",
      cell: (row: Invoice) => {
        const balance = getEffectiveInvoiceBalance(row);
        return (
          <div>
            {balance > 0 ? (
              <span className="font-medium text-amber-600">{formatCurrency(balance)}</span>
            ) : (
              <span className="text-emerald-600">{formatCurrency(0)}</span>
            )}
            {showDual && balance > 0 && <div className="text-xs text-muted-foreground/70">{formatDual(balance)}</div>}
          </div>
        );
      },
      sortable: true,
      sortFn: (a: Invoice, b: Invoice) => getEffectiveInvoiceBalance(a) - getEffectiveInvoiceBalance(b),
    },
    {
      header: "Status",
      accessorKey: "payment_status" as const,
      cell: (row: Invoice) => (
        <StatusBadge variant={row.payment_status}>
          {row.payment_status === "partial" ? "Partially Paid" : row.payment_status}
        </StatusBadge>
      ),
      sortable: true,
    },
    {
      header: "Due Date",
      accessorKey: "due_date" as const,
      cell: (row: Invoice) => (
        <span className="text-muted-foreground text-sm">
          {row.due_date ? format(new Date(row.due_date), "MMM d, yyyy") : "-"}
        </span>
      ),
      sortable: true,
    },
    {
      header: "Date Paid",
      accessorKey: "paid_date" as const,
      cell: (row: Invoice) => (
        <span className="text-muted-foreground text-sm">
          {row.paid_date ? format(new Date(row.paid_date + "T00:00:00"), "MMM d, yyyy") : "-"}
        </span>
      ),
      sortable: true,
      hidden: !showPaidDateColumn,
    },
    {
      header: "Export Status",
      accessorKey: "last_exported_at" as const,
      cell: (row: Invoice) => {
        const status = getExportStatus(row);
        if (status === "never") {
          return <Badge variant="secondary" className="text-xs">Never exported</Badge>;
        }
        if (status === "modified") {
          return (
            <Badge variant="destructive" className="text-xs cursor-pointer bg-amber-500 hover:bg-amber-600 border-amber-500">
              Modified since export
            </Badge>
          );
        }
        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <Badge className="text-xs bg-green-600 hover:bg-green-700 border-green-600">Exported</Badge>
              </TooltipTrigger>
              <TooltipContent>
                Last exported: {row.last_exported_at ? format(new Date(row.last_exported_at), "MMM d, yyyy HH:mm") : ""}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      },
      hidden: !showExportStatusColumn,
    },
    {
      header: "Zoho",
      accessorKey: "zoho_sync_status" as const,
      cell: (row: Invoice) => {
        const status = row.zoho_sync_status || "not_connected";
        if (status === "not_connected") return <span className="text-muted-foreground text-xs">—</span>;
        if (status === "synced") {
          return (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Badge className="text-xs bg-green-600 hover:bg-green-700 border-green-600">
                    <Check className="h-3 w-3 mr-0.5" /> Synced
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  {row.zoho_synced_at ? `Synced: ${format(new Date(row.zoho_synced_at), "MMM d, yyyy HH:mm")}` : "Synced"}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        }
        if (status === "failed") {
          return (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Badge variant="destructive" className="text-xs">
                    <AlertTriangle className="h-3 w-3 mr-0.5" /> Failed
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  {row.zoho_sync_error || "Sync failed"}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        }
        return (
          <Badge variant="secondary" className="text-xs">
            <Clock className="h-3 w-3 mr-0.5" /> Pending
          </Badge>
        );
      },
      sortable: true,
      hidden: !showZohoColumn,
    },
    {
      header: "Date",
      accessorKey: "created_at" as const,
      cell: (row: Invoice) => {
        const displayDate = (row as any).invoice_date
          ? new Date((row as any).invoice_date + "T00:00:00")
          : new Date(row.created_at);
        return (
          <span className="text-muted-foreground text-sm">
            {format(displayDate, "MMM d, yyyy")}
            {!(row as any).invoice_date && row.invoice_type === "rental" && (
              <span className="ml-1 text-xs text-muted-foreground/60">(draft)</span>
            )}
          </span>
        );
      },
      sortable: true,
    },
    {
      header: "Actions",
      cell: (row: Invoice) => (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              handleViewInvoice(row);
            }}
            title="View Details"
          >
            <Eye className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              openEdit(row);
              setDialogOpen(true);
            }}
            title="Edit Invoice"
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(row.id);
            }}
            title="Delete"
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
      sortable: false,
    },
  ];

  const renderDialogContent = () => {
    if (editingId) {
      return (
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Subtotal {ratesIncludeTax ? "(tax-incl.)" : ""}</Label>
              <Input
                type="number"
                value={form.subtotal}
                onChange={(e) => {
                  const newSubtotal = parseFloat(e.target.value) || 0;
                  const newTax = autoCalcTax(newSubtotal);
                  setForm({ ...form, subtotal: newSubtotal, tax_amount: newTax });
                }}
              />
              {ratesIncludeTax && taxRate > 0 && (
                <p className="text-xs text-muted-foreground">Tax-inclusive pricing ({taxRate}%). Tax is extracted automatically.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Tax {taxRate > 0 ? `(${taxRate}%)` : ""}</Label>
              <Input
                type="number"
                value={form.tax_amount}
                onChange={(e) =>
                  setForm({ ...form, tax_amount: parseFloat(e.target.value) || 0 })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Discount (whole invoice)</Label>
              <div className="flex gap-2">
                <Select
                  value={editDiscountType}
                  onValueChange={(v: "fixed" | "percentage") => {
                    setEditDiscountType(v);
                    if (v === "fixed") {
                      setEditDiscountPercent(0);
                    } else {
                      setForm({ ...form, discount_amount: 0 });
                    }
                  }}
                >
                  <SelectTrigger className="w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">
                      <span className="flex items-center gap-1"><DollarSign className="h-3 w-3" /> Fixed</span>
                    </SelectItem>
                    <SelectItem value="percentage">
                      <span className="flex items-center gap-1"><Percent className="h-3 w-3" /> Percent</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
                {editDiscountType === "fixed" ? (
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={form.discount_amount || ""}
                    onChange={(e) =>
                      setForm({ ...form, discount_amount: parseFloat(e.target.value) || 0 })
                    }
                  />
                ) : (
                  <div className="flex flex-1 items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="0"
                      value={editDiscountPercent || ""}
                      onChange={(e) => {
                        const pct = Math.min(100, Math.max(0, parseFloat(e.target.value) || 0));
                        setEditDiscountPercent(pct);
                        // Resolve to currency against the (pre-tax) subtotal.
                        // In tax-inclusive mode form.subtotal is gross; subtract tax to get the pre-tax base.
                        const base = ratesIncludeTax
                          ? Math.max(0, form.subtotal - (form.tax_amount || 0))
                          : form.subtotal;
                        const resolved = Math.round(base * pct) / 100;
                        setForm({ ...form, discount_amount: resolved });
                      }}
                    />
                    {form.discount_amount > 0 && (
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        = {formatCurrency(form.discount_amount)}
                      </span>
                    )}
                  </div>
                )}
              </div>
              {editDiscountType === "percentage" && (
                <p className="text-xs text-muted-foreground">
                  Applied to the {ratesIncludeTax ? "pre-tax " : ""}subtotal.
                </p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Payment Status</Label>
              <Select
                value={form.payment_status}
                onValueChange={(value) => {
                  const status = value as PaymentStatus;
                  const total = calculateTotal();
                  if (status === "paid") {
                    setForm({ ...form, payment_status: status, amount_paid: total });
                    if (!editPaidDate) setShowEditPaidDatePicker(true);
                  } else if (status === "pending") {
                    setForm({ ...form, payment_status: status, amount_paid: 0 });
                    setEditPaidDate(null);
                    setShowEditPaidDatePicker(false);
                  } else {
                    setForm({ ...form, payment_status: status });
                    if (status === "partial") {
                      setNewPartialPayment(0);
                      setEditPartialPaidDate(new Date().toISOString().split("T")[0]);
                    }
                    if (status !== "refunded") {
                      setEditPaidDate(null);
                      setShowEditPaidDatePicker(false);
                    }
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                  <SelectItem value="refunded">Refunded</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.payment_status === "partial" && editingId ? (
              <>
                <div className="space-y-2">
                  <Label className="text-muted-foreground">Already paid</Label>
                  <Input
                    type="text"
                    value={formatCurrency(form.amount_paid || 0)}
                    disabled
                    className="bg-muted text-muted-foreground"
                  />
                </div>
                <div className="space-y-2">
                  <Label>New Payment Amount</Label>
                  <Input
                    type="number"
                    value={newPartialPayment || ""}
                    min={0}
                    max={Math.max(0, calculateTotal() - (form.amount_paid || 0))}
                    placeholder="Enter new payment amount"
                    onChange={(e) => {
                      const val = Math.min(
                        parseFloat(e.target.value) || 0,
                        Math.max(0, calculateTotal() - (form.amount_paid || 0))
                      );
                      setNewPartialPayment(val);
                    }}
                  />
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <Label>Amount Paid</Label>
                <Input
                  type="number"
                  value={form.amount_paid}
                  min={0}
                  max={calculateTotal()}
                  onChange={(e) => {
                    const val = Math.min(parseFloat(e.target.value) || 0, calculateTotal());
                    const total = calculateTotal();
                    const newStatus = val >= total ? "paid" : val > 0 ? "partial" : "pending";
                    setForm({ ...form, amount_paid: val, payment_status: newStatus });
                    if (newStatus === "paid" && !editPaidDate) setShowEditPaidDatePicker(true);
                    if (newStatus !== "paid") { setEditPaidDate(null); setShowEditPaidDatePicker(false); }
                  }}
                  disabled={form.payment_status === "paid"}
                />
                {editingId && (
                  <p className="text-xs text-muted-foreground">
                    Open balance: {formatCurrency(Math.max(0, calculateTotal() - (form.amount_paid || 0)))}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label>Payment Method</Label>
              <Select
                value={form.payment_method}
                onValueChange={(value) =>
                  setForm({ ...form, payment_method: value })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select" />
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

          {/* Partial Payment Running Total */}
          {form.payment_status === "partial" && editingId && newPartialPayment > 0 && (
            <div className="space-y-2 rounded-lg border p-3 bg-muted/30">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Already paid:</span>
                <span>{formatCurrency(form.amount_paid || 0)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">New payment:</span>
                <span>{formatCurrency(newPartialPayment)}</span>
              </div>
              <Separator />
              <div className="flex justify-between text-sm font-medium">
                <span>New total paid:</span>
                <span>{formatCurrency((form.amount_paid || 0) + newPartialPayment)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Open balance:</span>
                <span>{formatCurrency(Math.max(0, calculateTotal() - (form.amount_paid || 0) - newPartialPayment))}</span>
              </div>
              {(form.amount_paid || 0) + newPartialPayment >= calculateTotal() && (
                <p className="text-xs text-primary font-medium mt-1">
                  ✓ This payment will mark the invoice as fully paid.
                </p>
              )}
            </div>
          )}

          {/* Partial Payment Date Picker — shown when status is "partial" and new payment > 0 */}
          {form.payment_status === "partial" && newPartialPayment > 0 && (
            <div className="space-y-3 rounded-lg border p-3 bg-muted/50">
              <Label className="text-sm font-medium">When was this payment received?</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={editPartialPaidDate === new Date().toISOString().split("T")[0] ? "default" : "outline"}
                  onClick={() => {
                    setEditPartialPaidDate(new Date().toISOString().split("T")[0]);
                    setShowEditPartialPaidDatePicker(false);
                  }}
                >
                  <Check className="h-4 w-4 mr-1" />
                  Paid Today
                </Button>
                <Popover open={showEditPartialPaidDatePicker} onOpenChange={setShowEditPartialPaidDatePicker}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" type="button">
                      <CalendarIcon className="h-4 w-4 mr-1" />
                      {editPartialPaidDate && editPartialPaidDate !== new Date().toISOString().split("T")[0]
                        ? format(new Date(editPartialPaidDate + "T00:00:00"), "MMM d, yyyy")
                        : "Pick a Date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={editPartialPaidDate ? new Date(editPartialPaidDate + "T00:00:00") : undefined}
                      onSelect={(d) => {
                        if (d) {
                          const today = new Date();
                          today.setHours(23, 59, 59, 999);
                          if (d > today) {
                            toast.error("Payment date cannot be in the future");
                            return;
                          }
                          setEditPartialPaidDate(d.toISOString().split("T")[0]);
                          setShowEditPartialPaidDatePicker(false);
                        }
                      }}
                      disabled={(date) => date > new Date()}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              {editPartialPaidDate && (
                <p className="text-xs text-muted-foreground">
                  Selected: {format(new Date(editPartialPaidDate + "T00:00:00"), "MMMM d, yyyy")}
                </p>
              )}
              {!editPartialPaidDate && (
                <p className="text-xs text-destructive">Please select a payment date</p>
              )}
            </div>
          )}

          {/* Paid Date Picker — shown when status is "paid" */}
          {form.payment_status === "paid" && (
            <div className="space-y-3 rounded-lg border p-3 bg-muted/50">
              <Label className="text-sm font-medium">When was this invoice paid?</Label>
              <div className="flex gap-2 items-center">
                <Button
                  type="button"
                  size="sm"
                  variant={editPaidDate === new Date().toISOString().split("T")[0] ? "default" : "outline"}
                  onClick={() => {
                    setEditPaidDate(new Date().toISOString().split("T")[0]);
                    setShowEditPaidDatePicker(false);
                  }}
                >
                  <Check className="h-4 w-4 mr-1" />
                  Paid Today
                </Button>
                <Popover open={showEditPaidDatePicker} onOpenChange={setShowEditPaidDatePicker}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" type="button">
                      <CalendarIcon className="h-4 w-4 mr-1" />
                      {editPaidDate && editPaidDate !== new Date().toISOString().split("T")[0]
                        ? format(new Date(editPaidDate + "T00:00:00"), "MMM d, yyyy")
                        : "Pick a Date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={editPaidDate ? new Date(editPaidDate + "T00:00:00") : undefined}
                      onSelect={(d) => {
                        if (d) {
                          const today = new Date();
                          today.setHours(23, 59, 59, 999);
                          if (d > today) {
                            toast.error("Paid date cannot be in the future");
                            return;
                          }
                          setEditPaidDate(d.toISOString().split("T")[0]);
                          setShowEditPaidDatePicker(false);
                        }
                      }}
                      disabled={(date) => date > new Date()}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              {editPaidDate && (
                <p className="text-xs text-muted-foreground">
                  Selected: {format(new Date(editPaidDate + "T00:00:00"), "MMMM d, yyyy")}
                </p>
              )}
              {!editPaidDate && (
                <p className="text-xs text-destructive">Please select a paid date</p>
              )}
            </div>
          )}
          <div className="space-y-2">
            <Label>Notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
          {(() => {
            const showInclBreakdown = ratesIncludeTax && taxRate > 0;

            // Build line items at GROSS (tax-inclusive) amounts — never divide by tax rate
            const lineItems: { label: string; amount: number }[] = [];
            let extrasTotal = 0;
            (editReservationExtras || []).forEach((re: any) => {
              const name = re.rental_extras?.name || "Extra";
              const itemTotal = re.total_price || 0;
              extrasTotal += itemTotal;
              lineItems.push({ label: name, amount: itemTotal });
            });

            // Pickup/dropoff fees (gross amounts)
            const editRes = reservations.find(r => r.id === form.reservation_id);
            const pickupFee = editRes?.pickup_location?.pickup_fee || 0;
            const dropoffFee = editRes?.return_location?.dropoff_fee || 0;
            let feesTotal = 0;
            if (pickupFee > 0) {
              feesTotal += pickupFee;
              lineItems.push({ label: `Pickup fee${editRes?.pickup_location?.name ? ` (${editRes.pickup_location.name})` : ""}`, amount: pickupFee });
            }
            if (dropoffFee > 0) {
              feesTotal += dropoffFee;
              lineItems.push({ label: `Drop-off fee${editRes?.return_location?.name ? ` (${editRes.return_location.name})` : ""}`, amount: dropoffFee });
            }

            // Calculate tiered discount for display (gross amounts)
            const editCarModel = editRes?.vehicles?.car_models;
            const editGracePeriod = parseFloat(businessSettings.find(s => s.key === "grace_period_hours")?.value || "0");
            const editRentalDays = editRes ? calculateRentalDays(new Date(editRes.start_date), new Date(editRes.end_date), editGracePeriod) : 0;
            const editTiered = editCarModel && editRentalDays > 0 ? calculateTieredPricing(editRentalDays, {
              dailyRate: editRes?.daily_rate || 0,
              weeklyDiscountPct: editCarModel.weekly_discount_percentage,
              monthlyDiscountPct: editCarModel.monthly_discount_percentage,
            }) : null;
            const tieredDiscAmt = editTiered ? roundCurrency(editTiered.tieredDiscountAmount) : 0;
            const fullRateRental = editTiered ? roundCurrency(editTiered.fullRateTotal) : 0;
            const rentalAfterDisc = editTiered ? roundCurrency(editTiered.rentalTotal) : 0;
            const displayRentalAmount = tieredDiscAmt > 0 ? fullRateRental : rentalAfterDisc;

            // Gross total and tax extraction from the final total
            const grossTotal = calculateTotal();
            const inclusiveTaxInfo = showInclBreakdown ? extractTaxFromInclusive(grossTotal, taxRate) : null;
            const displayTax = showInclBreakdown ? (inclusiveTaxInfo?.tax ?? 0) : (form.tax_amount || 0);

            const hasLineItems = lineItems.length > 0 || displayRentalAmount > 0;

            return (
              <div className="rounded-lg bg-muted p-4 space-y-2 text-sm">
                {hasLineItems && (
                  <>
                    {displayRentalAmount > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Vehicle rental</span>
                        <span>{formatCurrency(displayRentalAmount)}</span>
                      </div>
                    )}
                    {tieredDiscAmt > 0 && editTiered && (
                      <div className="flex justify-between text-green-600">
                        <span>{editTiered.tierLabel}</span>
                        <span>-{formatCurrency(tieredDiscAmt)}</span>
                      </div>
                    )}
                    {lineItems.map((item, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span className="text-muted-foreground">{item.label}</span>
                        <span>{formatCurrency(item.amount)}</span>
                      </div>
                    ))}
                    {form.discount_amount > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>Discount</span>
                        <span>-{formatCurrency(form.discount_amount)}</span>
                      </div>
                    )}
                    <Separator className="my-1" />
                  </>
                )}

                {showInclBreakdown ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span>{formatCurrency(grossTotal)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span>{formatCurrency(form.subtotal - form.discount_amount)}</span>
                    </div>
                    {displayTax > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Tax{taxRate > 0 ? ` (${taxRate}%)` : ""}</span>
                        <span>{formatCurrency(displayTax)}</span>
                      </div>
                    )}
                  </>
                )}
                {!hasLineItems && form.discount_amount > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Discount</span>
                    <span>-{formatCurrency(form.discount_amount)}</span>
                  </div>
                )}
                <Separator className="my-1" />
                <div className="flex items-center justify-between">
                  <span className="font-medium">Total Amount</span>
                  <span className="text-xl font-bold">
                    {formatCurrency(calculateTotal())}
                  </span>
                </div>
                {showInclBreakdown && displayTax > 0 && (
                  <div className="flex justify-between text-muted-foreground text-sm">
                    <span>Incl. Tax ({taxRate}%)</span>
                    <span>{formatCurrency(displayTax)}</span>
                  </div>
                )}
              </div>
            );
          })()}
          <Button
            onClick={handleSubmit}
            disabled={
              updateInvoice.isPending || 
              (form.payment_status === "paid" && !editPaidDate) ||
              (form.payment_status === "partial" && editingId && newPartialPayment <= 0) ||
              (form.payment_status === "partial" && editingId && newPartialPayment > 0 && !editPartialPaidDate)
            }
          >
            Update Invoice
          </Button>
        </div>
      );
    }

    if (wizardStep === 1) {
      return (
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label>Reservation *</Label>
            <Command className="border rounded-md">
              <CommandInput placeholder="Search by name, number, plate..." />
              <CommandList className="max-h-60">
                <CommandEmpty>No reservations found.</CommandEmpty>
                <CommandGroup>
                  {reservationOptions.map((res) => {
                    const clientName = res.clients
                      ? `${res.clients.first_name} ${res.clients.last_name}`
                      : "Unknown";
                    const plate = res.vehicles?.license_plate || "";
                    return (
                      <CommandItem
                        key={res.id}
                        value={`${res.reservation_number} ${clientName} ${plate}`}
                        onSelect={() => handleReservationSelect(res.id)}
                        className={cn(
                          "cursor-pointer",
                          form.reservation_id === res.id && "bg-primary/10 font-medium"
                        )}
                      >
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium">{res.reservation_number} — {clientName}</span>
                          <span className="text-xs text-muted-foreground">
                            {plate && `${plate} · `}{formatCurrency(res.total_amount)} · {res.status}
                          </span>
                        </div>
                        {form.reservation_id === res.id && (
                          <Check className="ml-auto h-4 w-4 text-primary" />
                        )}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          </div>

          {form.reservation_id && (
            <InvoiceTypeSelector
              value={form.invoice_type}
              onChange={(type) => setForm({ ...form, invoice_type: type })}
              hasDamages={hasDamages}
              damageCount={returnDamages.length}
              estimatedDamageCost={estimatedDamageCost}
            />
          )}

          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setDialogOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => setWizardStep(2)}
              disabled={!form.reservation_id}
            >
              Continue
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="grid gap-4 py-4">
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          onClick={() => setWizardStep(1)}
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          Back
        </Button>

        {form.invoice_type === "damage" ? (
          <DamageInvoiceForm
            damages={returnDamages}
            depositAmount={defaultDepositAmount}
            onValuesChange={setDamageFormValues}
          />
        ) : (
          <InvoiceLineItems
            items={lineItems}
            onChange={setLineItems}
            taxAmount={form.tax_amount}
            onTaxChange={(tax) => setForm({ ...form, tax_amount: tax })}
            discountAmount={form.discount_amount}
            onDiscountChange={(discount) => setForm({ ...form, discount_amount: discount })}
          />
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Payment Status</Label>
            <Select
              value={form.payment_status}
              onValueChange={(value) =>
                setForm({ ...form, payment_status: value as PaymentStatus })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="partial">Partial</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
                <SelectItem value="refunded">Refunded</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Payment Method</Label>
            <Select
              value={form.payment_method}
              onValueChange={(value) =>
                setForm({ ...form, payment_method: value })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Select" />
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

        <div className="space-y-2">
          <Label>Notes</Label>
          <Textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Additional notes (optional)"
          />
        </div>

        <Button
          onClick={handleSubmit}
          disabled={createInvoice.isPending}
          className="w-full"
        >
          {form.invoice_type === "damage" ? (
            <>
              <AlertTriangle className="mr-2 h-4 w-4" />
              Create Damage Invoice
            </>
          ) : (
            <>
              <Receipt className="mr-2 h-4 w-4" />
              Create {form.invoice_type.charAt(0).toUpperCase() + form.invoice_type.slice(1)} Invoice
            </>
          )}
        </Button>
      </div>
    );
  };

  return (
    <AppLayout>
      <PageHeader title={t("invoices.title")} description={t("invoices.description")}>
        {invoicesMissingTax.length > 0 && taxRate > 0 && (
          <Button variant="outline" onClick={handleRecalculateTax} disabled={isRecalculatingTax}>
            <Calculator className="mr-2 h-4 w-4" />
            {isRecalculatingTax ? "Recalculating..." : `Recalculate Tax (${invoicesMissingTax.length})`}
          </Button>
        )}
        <Button variant="outline" onClick={() => setExportDialogOpen(true)}>
          <Download className="mr-2 h-4 w-4" />
          Export
        </Button>
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              {t("invoices.newInvoice")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingId 
                  ? "Edit Invoice" 
                  : wizardStep === 1 
                    ? "Create New Invoice" 
                    : `${form.invoice_type.charAt(0).toUpperCase() + form.invoice_type.slice(1)} Invoice Details`
                }
              </DialogTitle>
            </DialogHeader>
            {renderDialogContent()}
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* Enhanced Summary Stats */}
      <div className="mb-6 grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7">
        <StatCard
          title={t("invoices.totalRevenue", "Total Revenue")}
          value={formatCurrency(totalRevenue)}
          secondaryValue={showDual ? formatDual(totalRevenue) : undefined}
          subtitle={`${nonSettlementInvoices.filter(i => i.payment_status !== "refunded").length} invoices`}
          icon={DollarSign}
        />
        <StatCard
          title={t("invoices.totalPaid")}
          value={formatCurrency(totalPaid)}
          secondaryValue={showDual ? formatDual(totalPaid) : undefined}
          subtitle={`${paidCount} paid`}
          icon={Receipt}
          className="[&_.text-accent]:text-emerald-600 [&_.bg-accent\\/10]:bg-emerald-500/10 [&_.bg-accent\\/20]:bg-emerald-500/20"
        />
        <StatCard
          title={t("invoices.totalPending")}
          value={formatCurrency(totalPending)}
          secondaryValue={showDual ? formatDual(totalPending) : undefined}
          subtitle={`${pendingCount} pending`}
          icon={Clock}
          className="[&_.text-accent]:text-amber-600 [&_.bg-accent\\/10]:bg-amber-500/10 [&_.bg-accent\\/20]:bg-amber-500/20"
        />
        <StatCard
          title={t("invoices.totalOverdue")}
          value={formatCurrency(totalOverdue)}
          secondaryValue={showDual ? formatDual(totalOverdue) : undefined}
          subtitle={overdueCount > 0 ? `${overdueCount} overdue` : "None overdue"}
          icon={AlertTriangle}
          className="[&_.text-accent]:text-red-600 [&_.bg-accent\\/10]:bg-red-500/10 [&_.bg-accent\\/20]:bg-red-500/20"
        />
        <StatCard
          title="Tax Collected"
          value={formatCurrency(totalTax)}
          secondaryValue={showDual ? formatDual(totalTax) : undefined}
          subtitle="Total tax"
          icon={Percent}
        />
        <StatCard
          title="Discounts Given"
          value={formatCurrency(totalDiscount)}
          secondaryValue={showDual ? formatDual(totalDiscount) : undefined}
          subtitle="Total discounts"
          icon={Percent}
          className="[&_.text-accent]:text-blue-600 [&_.bg-accent\\/10]:bg-blue-500/10 [&_.bg-accent\\/20]:bg-blue-500/20"
        />
        {outstandingCount > 0 && (
          <StatCard
            title="Outstanding"
            value={formatCurrency(totalOutstanding)}
            secondaryValue={showDual ? formatDual(totalOutstanding) : undefined}
            subtitle={`${outstandingCount} unpaid`}
            icon={RotateCcw}
            className="[&_.text-accent]:text-purple-600 [&_.bg-accent\\/10]:bg-purple-500/10 [&_.bg-accent\\/20]:bg-purple-500/20"
          />
        )}
      </div>


      {/* Tabs + Table */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="all">{t("common.all")}</TabsTrigger>
              <TabsTrigger value="rental">{t("invoices.rental")}</TabsTrigger>
              <TabsTrigger value="damage">{t("invoices.damage")}</TabsTrigger>
              <TabsTrigger value="fuel">{t("invoices.fuel")}</TabsTrigger>
              <TabsTrigger value="sales">
                <Car className="mr-1 h-3.5 w-3.5" />
                Sales
              </TabsTrigger>
              <TabsTrigger value="settlements">Settlements</TabsTrigger>
              <TabsTrigger value="integrity" className="data-[state=active]:bg-amber-100 data-[state=active]:text-amber-900">
                <AlertTriangle className="mr-1 h-3.5 w-3.5" />
                Data Integrity
                {integrityIssueCount > 0 && (
                  <Badge variant="outline" className="ml-2 h-5 px-1.5 border-amber-500 bg-amber-50 text-amber-700 text-xs">
                    {integrityIssueCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Switch id="show-paid-date" checked={showPaidDateColumn} onCheckedChange={setShowPaidDateColumn} />
              <Label htmlFor="show-paid-date" className="text-sm text-muted-foreground cursor-pointer select-none">
                Date Paid
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="show-export-status" checked={showExportStatusColumn} onCheckedChange={setShowExportStatusColumn} />
              <Label htmlFor="show-export-status" className="text-sm text-muted-foreground cursor-pointer select-none">
                Export Status
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="show-zoho" checked={showZohoColumn} onCheckedChange={setShowZohoColumn} />
              <Label htmlFor="show-zoho" className="text-sm text-muted-foreground cursor-pointer select-none">
                Zoho
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="hide-paid" checked={hidePaid} onCheckedChange={setHidePaid} />
              <Label htmlFor="hide-paid" className="text-sm text-muted-foreground cursor-pointer select-none">
                Hide paid
              </Label>
            </div>
            {showExportStatusColumn && (
              <Select value={exportStatusFilter} onValueChange={(v) => setExportStatusFilter(v as ExportStatus | "all")}>
                <SelectTrigger className="w-[180px] h-8 text-sm">
                  <SelectValue placeholder="Export status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="never">Never exported</SelectItem>
                  <SelectItem value="exported">Exported</SelectItem>
                  <SelectItem value="modified">Modified since export</SelectItem>
                </SelectContent>
              </Select>
            )}
            {showZohoColumn && (
              <Select value={zohoSyncFilter} onValueChange={setZohoSyncFilter}>
                <SelectTrigger className="w-[160px] h-8 text-sm">
                  <SelectValue placeholder="Zoho status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="synced">Synced</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                  <SelectItem value="not_connected">Not connected</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        <TableFilters
          filters={invoiceFilters}
          data={tabFilteredInvoices}
          onFilteredDataChange={handleFilteredInvoicesChange}
        />
        <DataTable
          columns={columns.filter((c: any) => c.hidden !== true)}
          data={filteredInvoices}
          onRowClick={handleViewInvoice}
          emptyMessage={t("invoices.noInvoices")}
          isLoading={isLoading}
        />
      </div>

      {/* Invoice Details Dialog */}
      <InvoiceDetailsDialog
        invoiceId={selectedInvoiceId}
        open={detailsDialogOpen}
        onOpenChange={setDetailsDialogOpen}
      />

      {/* Reservation Details Dialog */}
      <ReservationDetailsDialog
        reservation={viewReservation}
        open={reservationDialogOpen}
        onOpenChange={setReservationDialogOpen}
      />

      <ExportInvoicesDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        invoices={invoices}
        currencyCode={currencyCode}
      />
    </AppLayout>
  );
};

export default Invoices;
