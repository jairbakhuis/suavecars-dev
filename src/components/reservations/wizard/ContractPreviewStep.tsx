import { useState } from "react";
import { useVehicles } from "@/hooks/use-vehicles";
import { useClients } from "@/hooks/use-clients";
import { useCarModels } from "@/hooks/use-car-models";
import { useLocations } from "@/hooks/use-locations";
import { useBusinessSettings, useActiveSeasons, getSeasonMultiplier } from "@/hooks/use-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { processContractTemplate, ContractData } from "@/lib/contract-template";
import { format, addDays } from "date-fns";
import { calculateTieredPricing, calculateRentalDays, calculateTax, extractTaxFromInclusive } from "@/lib/pricing-utils";
import { combineDateAndTime } from "@/lib/date-time-utils";
import { FileText, User, Car, Calendar, MapPin, DollarSign, Eye, Receipt } from "lucide-react";
import { StepProps } from "./types";
import { Button } from "@/components/ui/button";
import { CouponInput } from "@/components/coupons/CouponInput";
import { CouponValidationResult } from "@/lib/coupon-utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const DEFAULT_TEMPLATE = `Contract/Agreement

This agreement is between {customer_name} and {company_name}.

Rental Period

The rental period shall commence on {pickup_date} and end on {dropoff_date}. The Vehicle must be returned by {dropoff_date} on the agreed-upon date.

Rental Fees

The Renter agrees to pay a total of {total} for the rental period. A security deposit of {deposit_amount} is required and will be refunded upon the return of the Vehicle, provided no damage has occurred.

Condition of the Vehicle

The Vehicle ({vehicle_brand} {vehicle_model}, License Plate: {vehicle_plate}) is provided in good working condition. The Renter agrees to return the Vehicle in the same condition, subject to normal wear and tear. Any damages will be the responsibility of the Renter.

Use of the Vehicle

The Vehicle may only be used for lawful purposes and by the Renter or authorized drivers. The Renter must not use the Vehicle for towing, racing, or illegal activities.

Insurance and Liability

The Renter agrees to maintain valid insurance during the rental period. The Renter is responsible for any damage, theft, or loss not covered by insurance.

Fuel Policy

The Vehicle must be returned with the same fuel level as at the start of the rental. A refueling fee will apply if the Vehicle is not returned with the appropriate fuel level.

Return of the Vehicle

The Renter agrees to return the Vehicle on the agreed date and time. Late returns may result in additional charges.

Contract Number: {contract_number}`;

export function ContractPreviewStep({ state, setState }: StepProps) {
  const [activeTab, setActiveTab] = useState("invoice");
  
  const { data: vehicles = [] } = useVehicles();
  const { data: clients = [] } = useClients();
  const { data: carModels = [] } = useCarModels();
  const { data: locations = [] } = useLocations();
  const { data: settings = [] } = useBusinessSettings();
  const { data: seasons = [] } = useActiveSeasons();

  const client = clients.find((c) => c.id === state.client_id);
  const vehicle = vehicles.find((v) => v.id === state.vehicle_id);
  const model = vehicle ? carModels.find((m) => m.id === vehicle.car_model_id) : null;
  const pickupLocation = locations.find((l) => l.id === state.pickup_location_id);
  const returnLocation = locations.find((l) => l.id === state.return_location_id);

  // Get settings values
  const contractTemplate = settings.find((s) => s.key === "contract_template")?.value || DEFAULT_TEMPLATE;
  const companyName = settings.find((s) => s.key === "business_name")?.value || "Car Rental Company";
  const companyAddress = settings.find((s) => s.key === "business_address")?.value || "";
  const companyPhone = settings.find((s) => s.key === "business_phone")?.value || settings.find((s) => s.key === "whatsapp_number")?.value || "";
  const companyEmail = settings.find((s) => s.key === "business_email")?.value || "";
  const taxRate = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = settings.find((s) => s.key === "rates_include_tax")?.value === "true";
  const depositEnabled = settings.find((s) => s.key === "deposit_enabled")?.value === "true";
  const depositAmount = depositEnabled ? parseFloat(settings.find((s) => s.key === "deposit_amount")?.value || "0") : 0;

  const gracePeriodHours = parseFloat(settings.find((s) => s.key === "grace_period_hours")?.value || "0");
  const rentalDays = state.start_date && state.end_date
    ? calculateRentalDays(
        combineDateAndTime(state.start_date, state.pickup_time),
        combineDateAndTime(state.end_date, state.return_time),
        gracePeriodHours
      )
    : 0;

  // Calculate rental subtotal with tiered pricing and seasonal adjustments
  const calculateRentalSubtotal = () => {
    if (!state.start_date || !state.end_date || !model) return { total: 0, fullRate: 0, tieredDiscount: 0, tierLabel: '' };
    const tiered = calculateTieredPricing(rentalDays, {
      dailyRate: model.daily_rate,
      weeklyDiscountPct: model.weekly_discount_percentage,
      monthlyDiscountPct: model.monthly_discount_percentage,
    });
    // Apply seasonal adjustments
    let totalMultiplier = 0;
    for (let i = 0; i < rentalDays; i++) {
      const currentDate = addDays(state.start_date, i);
      totalMultiplier += getSeasonMultiplier(seasons, currentDate);
    }
    const avgMultiplier = rentalDays > 0 ? totalMultiplier / rentalDays : 1;
    return {
      total: tiered.rentalTotal * avgMultiplier,
      fullRate: tiered.fullRateTotal * avgMultiplier,
      tieredDiscount: tiered.tieredDiscountAmount * avgMultiplier,
      tierLabel: tiered.tierLabel,
      discountPct: tiered.discountPct,
    };
  };

  const dailyRate = model?.daily_rate || 0;
  const rentalCalc = calculateRentalSubtotal();
  const rentalSubtotal = rentalCalc.total;
  const fullRateRental = rentalCalc.fullRate;
  const tieredDiscountAmt = rentalCalc.tieredDiscount;
  const pickupFee = pickupLocation?.pickup_fee || 0;
  const dropoffFee = returnLocation?.dropoff_fee || 0;
  const extrasTotal = state.selectedExtras.reduce((sum, e) => sum + e.total_price, 0);

  // Calculate discount (sum of all discount rows)
  const calculateDiscountAmount = () => {
    return (state.discounts || []).reduce((total, discount) => {
      if (!discount.enabled || discount.value <= 0) return total;
      let applicableAmount = 0;
      if (discount.target === "rental") applicableAmount = rentalSubtotal;
      else if (discount.target === "delivery") applicableAmount = pickupFee + dropoffFee;
      else if (discount.target === "both") applicableAmount = rentalSubtotal + pickupFee + dropoffFee;
      else {
        const extra = state.selectedExtras.find((e) => e.extra_id === discount.target);
        applicableAmount = extra?.total_price || 0;
      }
      if (discount.type === "percentage") return total + Math.min(applicableAmount, applicableAmount * (discount.value / 100));
      return total + Math.min(applicableAmount, discount.value);
    }, 0);
  };

  const discountAmount = calculateDiscountAmount();
  const couponDiscountAmount = state.appliedCoupon?.valid ? (state.appliedCoupon.discount_amount || 0) : 0;
  const totalDiscount = discountAmount + couponDiscountAmount + tieredDiscountAmt;
  const subtotal = fullRateRental + pickupFee + dropoffFee + extrasTotal - totalDiscount;
  const taxResult = calculateTax(subtotal, taxRate, ratesIncludeTax);
  const taxAmount = taxResult.taxAmount;
  const grandTotal = taxResult.total;

  // Build contract data for template processing
  const buildContractData = (): ContractData => ({
    contractNumber: "PENDING",
    reservationNumber: "PENDING",
    date: new Date(),
    companyName,
    companyAddress,
    companyPhone,
    companyEmail,
    clientName: client ? `${client.first_name} ${client.last_name}` : "N/A",
    clientPhone: client?.phone || "",
    clientEmail: client?.email || "",
    clientAddress: [client?.address, client?.city, client?.country].filter(Boolean).join(", ") || undefined,
    clientLicenseNumber: client?.driver_license_number || undefined,
    clientDob: client?.date_of_birth || undefined,
    vehicleBrand: model?.brand || "",
    vehicleModel: model?.model || "",
    vehicleYear: model?.year || undefined,
    vehicleLicensePlate: vehicle?.license_plate || "",
    vehicleColor: vehicle?.color || undefined,
    startDate: state.start_date || new Date(),
    endDate: state.end_date || new Date(),
    pickupLocation: pickupLocation?.name,
    returnLocation: returnLocation?.name,
    dailyRate,
    rentalDays,
    rentalSubtotal,
    extras: state.selectedExtras.map((e) => ({
      name: e.name,
      quantity: e.quantity,
      totalPrice: e.total_price,
    })),
    pickupFee,
    dropoffFee,
    subtotal,
    taxRate,
    taxAmount,
    totalAmount: grandTotal,
    depositAmount: depositEnabled ? depositAmount : undefined,
  });

  const processedContract = processContractTemplate(contractTemplate, buildContractData());

  // Build line items for invoice preview
  const lineItems = [
    {
      description: `Vehicle Rental (${rentalDays} day${rentalDays !== 1 ? "s" : ""})`,
      quantity: rentalDays,
      unitPrice: dailyRate,
      total: tieredDiscountAmt > 0 ? Math.round(fullRateRental * 100) / 100 : rentalSubtotal,
    },
    ...state.selectedExtras.map((extra) => ({
      description: extra.name,
      quantity: extra.quantity,
      unitPrice: extra.unit_price,
      total: extra.total_price,
    })),
  ];

  if (tieredDiscountAmt > 0) {
    lineItems.push({
      description: rentalCalc.tierLabel,
      quantity: 1,
      unitPrice: -Math.round(tieredDiscountAmt * 100) / 100,
      total: -Math.round(tieredDiscountAmt * 100) / 100,
    });
  }

  if (pickupFee > 0) {
    lineItems.push({
      description: `Pickup Fee (${pickupLocation?.name || "Location"})`,
      quantity: 1,
      unitPrice: pickupFee,
      total: pickupFee,
    });
  }

  if (dropoffFee > 0) {
    lineItems.push({
      description: `Drop-off Fee (${returnLocation?.name || "Location"})`,
      quantity: 1,
      unitPrice: dropoffFee,
      total: dropoffFee,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-6">
        <div className="text-center flex-1">
          <h2 className="text-xl font-bold flex items-center justify-center gap-2">
            <FileText className="h-5 w-5" />
            Rental Documents Preview
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Review the invoice and contract. A PDF will be generated and sent to the client.
          </p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Eye className="mr-2 h-4 w-4" />
              Preview Full Documents
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Document Preview</DialogTitle>
            </DialogHeader>
            <Tabs defaultValue="invoice" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="invoice">Invoice</TabsTrigger>
                <TabsTrigger value="contract">Contract</TabsTrigger>
              </TabsList>
              <TabsContent value="invoice" className="mt-4">
                <div className="bg-muted p-4 rounded-lg space-y-4">
                  <div className="text-center">
                    <h3 className="text-2xl font-bold">INVOICE</h3>
                    <p className="text-sm text-muted-foreground">Invoice #: PENDING</p>
                  </div>
                  <Separator />
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="font-medium">{companyName}</p>
                      {companyAddress && <p className="text-muted-foreground">{companyAddress}</p>}
                      {companyPhone && <p className="text-muted-foreground">Phone: {companyPhone}</p>}
                    </div>
                    <div className="text-right">
                      <p className="font-medium">Bill To:</p>
                      <p>{client ? `${client.first_name} ${client.last_name}` : "N/A"}</p>
                      <p className="text-muted-foreground">{client?.phone}</p>
                    </div>
                  </div>
                  <Separator />
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2">Description</th>
                        <th className="text-right py-2">Qty</th>
                        <th className="text-right py-2">Unit Price</th>
                        <th className="text-right py-2">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const showInclBreakdown = ratesIncludeTax && taxRate > 0;
                        const getExTax = (amt: number) => showInclBreakdown ? extractTaxFromInclusive(amt, taxRate).exTax : amt;
                        return lineItems.map((item, idx) => (
                          <tr key={idx} className="border-b">
                            <td className="py-2">{item.description}</td>
                            <td className="text-right py-2">{item.quantity}</td>
                            <td className="text-right py-2">${item.unitPrice.toFixed(2)}</td>
                            <td className="text-right py-2">${getExTax(item.total).toFixed(2)}</td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                    <tfoot>
                      {(() => {
                        const showInclBreakdown = ratesIncludeTax && taxRate > 0;
                        const inclusiveInfo = showInclBreakdown ? extractTaxFromInclusive(grandTotal, taxRate) : null;
                        return (
                          <>
                            <tr>
                              <td colSpan={3} className="text-right py-2">
                                {showInclBreakdown ? "Subtotal (excl. tax):" : "Subtotal:"}
                              </td>
                              <td className="text-right py-2">
                                ${showInclBreakdown ? inclusiveInfo!.exTax.toFixed(2) : (subtotal + totalDiscount).toFixed(2)}
                              </td>
                            </tr>
                            {totalDiscount > 0 && !showInclBreakdown && (
                              <tr className="text-green-600 dark:text-green-400">
                                <td colSpan={3} className="text-right py-2">
                                  Discount:
                                </td>
                                <td className="text-right py-2">-${totalDiscount.toFixed(2)}</td>
                              </tr>
                            )}
                            {showInclBreakdown ? (
                              <>
                                <tr>
                                  <td colSpan={3} className="text-right py-2">Tax ({taxRate}%):</td>
                                  <td className="text-right py-2">${inclusiveInfo!.tax.toFixed(2)}</td>
                                </tr>
                                <tr className="font-bold">
                                  <td colSpan={3} className="text-right py-2">TOTAL (incl. tax):</td>
                                  <td className="text-right py-2">${grandTotal.toFixed(2)}</td>
                                </tr>
                              </>
                            ) : (
                              <>
                                {taxRate > 0 && (
                                  <tr>
                                    <td colSpan={3} className="text-right py-2">Tax ({taxRate}%):</td>
                                    <td className="text-right py-2">${taxAmount.toFixed(2)}</td>
                                  </tr>
                                )}
                                <tr className="font-bold">
                                  <td colSpan={3} className="text-right py-2">TOTAL:</td>
                                  <td className="text-right py-2">${grandTotal.toFixed(2)}</td>
                                </tr>
                              </>
                            )}
                          </>
                        );
                      })()}
                    </tfoot>
                  </table>
                </div>
              </TabsContent>
              <TabsContent value="contract" className="mt-4">
                <div 
                  className="prose prose-sm max-w-none dark:prose-invert bg-muted p-4 rounded-lg"
                  dangerouslySetInnerHTML={{ __html: processedContract }}
                />
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      </div>

      {/* Document Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="invoice" className="flex items-center gap-2">
            <Receipt className="h-4 w-4" />
            Invoice
          </TabsTrigger>
          <TabsTrigger value="contract" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Contract
          </TabsTrigger>
        </TabsList>

        <TabsContent value="invoice" className="mt-4 space-y-4">
          {/* Client & Vehicle Summary */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <User className="h-4 w-4" />
                  Bill To
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <div className="font-medium">
                  {client ? `${client.first_name} ${client.last_name}` : "N/A"}
                </div>
                <div className="text-muted-foreground">{client?.phone || "N/A"}</div>
                <div className="text-muted-foreground">{client?.email || "N/A"}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Car className="h-4 w-4" />
                  Vehicle
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <div className="font-medium">
                  {model ? `${model.brand} ${model.model}` : "N/A"}
                </div>
                <div className="text-muted-foreground">{vehicle?.license_plate || "N/A"}</div>
              </CardContent>
            </Card>
          </div>

          {/* Coupon Input */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Apply Discount Code</CardTitle>
            </CardHeader>
            <CardContent>
              <CouponInput
                subtotal={subtotal + totalDiscount}
                rentalDays={rentalDays}
                dailyRate={dailyRate}
                rentalStartDate={state.start_date ? format(state.start_date, "yyyy-MM-dd") : undefined}
                rentalEndDate={state.end_date ? format(state.end_date, "yyyy-MM-dd") : undefined}
                appliedCoupon={state.appliedCoupon}
                onApply={(result) => setState((prev) => ({ ...prev, appliedCoupon: result }))}
                onRemove={() => setState((prev) => ({ ...prev, appliedCoupon: null }))}
                showBrowseLink
              />
            </CardContent>
          </Card>

          {/* Invoice Charges */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Invoice Items
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-2">
              {(() => {
                const showInclBreakdown = ratesIncludeTax && taxRate > 0;
                const getExTax = (amt: number) => showInclBreakdown ? extractTaxFromInclusive(amt, taxRate).exTax : amt;
                const inclusiveInfo = showInclBreakdown ? extractTaxFromInclusive(grandTotal, taxRate) : null;
                return (
                  <>
                    {lineItems.map((item, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>{item.description}</span>
                        <span>${getExTax(item.total).toFixed(2)}</span>
                      </div>
                    ))}
                    <Separator />
                    {totalDiscount > 0 && !showInclBreakdown && (
                      <div className="flex justify-between text-green-600 dark:text-green-400">
                        <span>
                          Discount
                          {state.appliedCoupon?.valid && ` (${state.appliedCoupon.coupon_code})`}
                        </span>
                        <span>-${totalDiscount.toFixed(2)}</span>
                      </div>
                    )}
                    {showInclBreakdown ? (
                      <>
                        <div className="flex justify-between">
                          <span>Subtotal (excl. tax)</span>
                          <span>${inclusiveInfo!.exTax.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Tax ({taxRate}%)</span>
                          <span>${inclusiveInfo!.tax.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-lg font-bold">
                          <span>TOTAL (incl. tax)</span>
                          <span>${grandTotal.toFixed(2)}</span>
                        </div>
                      </>
                    ) : (taxRate > 0 || totalDiscount > 0) ? (
                      <>
                        <div className="flex justify-between">
                          <span>Subtotal</span>
                          <span>${subtotal.toFixed(2)}</span>
                        </div>
                        {taxRate > 0 && (
                          <div className="flex justify-between text-muted-foreground">
                            <span>Tax ({taxRate}%)</span>
                            <span>${taxAmount.toFixed(2)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-lg font-bold">
                          <span>TOTAL</span>
                          <span>${grandTotal.toFixed(2)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between text-lg font-bold">
                        <span>TOTAL</span>
                        <span>${grandTotal.toFixed(2)}</span>
                      </div>
                    )}
                    {depositEnabled && depositAmount > 0 && (
                      <div className="flex justify-between text-muted-foreground text-xs pt-2">
                        <span>Security Deposit (refundable)</span>
                        <span>${depositAmount.toFixed(2)}</span>
                      </div>
                    )}
                  </>
                );
              })()}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="contract" className="mt-4 space-y-4">
          {/* Contract Summary Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <User className="h-4 w-4" />
                  Client Information
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Name:</span>
                  <span className="font-medium">
                    {client ? `${client.first_name} ${client.last_name}` : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Phone:</span>
                  <span>{client?.phone || "N/A"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Email:</span>
                  <span>{client?.email || "N/A"}</span>
                </div>
                {client?.driver_license_number && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">License:</span>
                    <span>{client.driver_license_number}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Rental Period
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pickup:</span>
                  <span>{state.start_date ? format(state.start_date, "MMM d, yyyy") : "N/A"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Return:</span>
                  <span>{state.end_date ? format(state.end_date, "MMM d, yyyy") : "N/A"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Duration:</span>
                  <span className="font-medium">{rentalDays} day{rentalDays !== 1 ? "s" : ""}</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Contract Text Preview */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Contract Text</CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-48 rounded border p-3">
                <div 
                  className="prose prose-xs max-w-none dark:prose-invert text-xs text-muted-foreground"
                  dangerouslySetInnerHTML={{ __html: processedContract }}
                />
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Confirmation Note */}
      <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
        <p className="text-sm text-center">
          <strong>Note:</strong> Upon creating this reservation, a 2-page PDF document (Invoice + Contract) 
          will be generated and sent to the client's email address ({client?.email || "not provided"}).
        </p>
      </div>
    </div>
  );
}
