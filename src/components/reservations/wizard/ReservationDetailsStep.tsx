import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { DayPicker } from "react-day-picker";
import { TimeSelect } from "@/components/booking/TimeSelect";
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
import { useVehicles } from "@/hooks/use-vehicles";
import { useClients, useCreateClient } from "@/hooks/use-clients";
import { useLocations, filterLocationsByTime } from "@/hooks/use-locations";
import { SelfPickupAddressSelector } from "@/components/booking/SelfPickupAddressSelector";
import { useCarModels } from "@/hooks/use-car-models";
import { useReservations } from "@/hooks/use-reservations";
import { useActiveSeasons, getSeasonMultiplier, useBusinessSettings } from "@/hooks/use-settings";
import { PhoneInput } from "@/components/ui/phone-input";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { CalendarIcon, UserPlus, ChevronsUpDown, Check, Building2, ChevronLeft, ChevronRight, AlertTriangle, Info, Upload, X, FileText, Image, CreditCard, FileCheck, File as FileIcon } from "lucide-react";
import { calculateAge, validateMinimumAge } from "@/lib/age-utils";
import { useClientOrganisations, useOrganisations, useCreateOrganisation, useLinkClientToOrg, Organisation } from "@/hooks/use-organisations";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { countries } from "@/lib/countries";
import { format, addDays, addMonths, isSameDay } from "date-fns";
import { calculateRentalDays, calculateTieredPricing } from "@/lib/pricing-utils";
import { combineDateAndTime } from "@/lib/date-time-utils";
import { getBufferedEndTime } from "@/lib/buffer-utils";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { StepProps, PendingAttachment } from "./types";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTenant } from "@/contexts/TenantContext";
import { useFleetBlockedDates } from "@/hooks/use-fleet-blocked-dates";
import { CalendarBlockedLegend } from "@/components/booking/CalendarBlockedLegend";

const ATTACHMENT_CATEGORIES = [
  { value: "driver_license", label: "Driver License", icon: CreditCard },
  { value: "id_document", label: "ID Document", icon: FileCheck },
  { value: "contract", label: "Contract", icon: FileText },
  { value: "insurance", label: "Insurance", icon: FileText },
  { value: "other", label: "Other", icon: FileIcon },
] as const;

export function ReservationDetailsStep({ state, setState }: StepProps) {
  const { data: vehicles = [] } = useVehicles({ includePlaceholder: true });
  const { data: clients = [] } = useClients();
  const { data: locations = [] } = useLocations();
  const { data: carModels = [] } = useCarModels();
  const { data: reservations = [] } = useReservations();
  const { data: seasons = [] } = useActiveSeasons();
  const { data: settings = [] } = useBusinessSettings();
  const createClient = useCreateClient();
  const { tenantId } = useTenant();

  // Get buffer settings
  const bufferHours = parseFloat(settings.find(s => s.key === "operational_buffer_hours")?.value || "0") || 0;
  const defaultLocation = locations.find(l => l.is_active);
  const closingTime = defaultLocation?.closing_time || null;
  const openingTime = defaultLocation?.opening_time || null;

  const [showNewClientForm, setShowNewClientForm] = useState(false);
  const [countryOpen, setCountryOpen] = useState(false);
  const [clientOpen, setClientOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const isMobile = useIsMobile();
  const [calendarMonth, setCalendarMonth] = useState<Date>(state.start_date ?? new Date());
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const [attachmentCategory, setAttachmentCategory] = useState("other");

  const { data: blockedDates = [] } = useFleetBlockedDates(calendarMonth, tenantId);

  const [newClientForm, setNewClientForm] = useState({
    first_name: "",
    last_name: "",
    phone: "",
    email: "",
    country: "",
    date_of_birth: "",
    driver_license_number: "",
    driver_license_expiry: "",
  });

  useEffect(() => {
    if (calendarOpen) {
      setCalendarMonth(state.start_date ?? new Date());
    }
  }, [calendarOpen, state.start_date]);

  // Pre-fill DOB from selected client
  useEffect(() => {
    if (state.client_id && !state.date_of_birth) {
      const selectedClient = clients.find(c => c.id === state.client_id);
      if (selectedClient?.date_of_birth) {
        setState(prev => ({ ...prev, date_of_birth: selectedClient.date_of_birth! }));
      }
    }
  }, [state.client_id, clients]);

  const minimumAge = parseInt(settings.find(s => s.key === "minimum_age")?.value || "0") || null;
  const dobError = validateMinimumAge(state.date_of_birth || null, minimumAge);
  const [dobOverrideConfirmed, setDobOverrideConfirmed] = useState(false);

  // Filter vehicles that are available for the selected date range (including times)
  const getAvailableVehicles = () => {
    if (!state.start_date || !state.end_date) {
      // Without dates, show all non-sold vehicles but mark maintenance/reserved
      return vehicles.filter((v) => v.status !== "sold");
    }

    // Use combined date+time for accurate overlap detection
    const startDateTime = combineDateAndTime(state.start_date, state.pickup_time);
    const endDateTime = combineDateAndTime(state.end_date, state.return_time);

    return vehicles.filter((vehicle) => {
      if (vehicle.status === "sold") return false;

      // Check status-based blocking (maintenance/reserved with date ranges)
      if (["maintenance", "reserved"].includes(vehicle.status)) {
        // If status_end_date is past, treat as available (frontend auto-expiry)
        if (vehicle.status_end_date) {
          const endDate = new Date(vehicle.status_end_date);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          if (endDate < today) {
            // Expired, treat as available - still check reservation conflicts
          } else if (!vehicle.status_end_date) {
            // No end date = indefinitely blocked
            return false;
          } else {
            // Check overlap with status period
            const statusStart = vehicle.status_start_date ? new Date(vehicle.status_start_date) : new Date();
            const statusEnd = new Date(vehicle.status_end_date);
            const rentalStartDate = new Date(state.start_date);
            rentalStartDate.setHours(0, 0, 0, 0);
            const rentalEndDate = new Date(state.end_date);
            rentalEndDate.setHours(0, 0, 0, 0);
            if (rentalStartDate <= statusEnd && rentalEndDate >= statusStart) {
              return false;
            }
          }
        } else {
          // No end date = indefinitely blocked
          return false;
        }
      }

      const hasConflict = reservations.some((reservation) => {
        if (reservation.status === "cancelled" || reservation.status === "completed") {
          return false;
        }
        if (reservation.vehicle_id !== vehicle.id) return false;

        const reservationStart = new Date(reservation.start_date);
        const reservationEnd = new Date(reservation.end_date);
        
        // Apply buffer to reservation end time
        const bufferedEnd = getBufferedEndTime(reservationEnd, bufferHours, closingTime, openingTime);
        
        return startDateTime < bufferedEnd && reservationStart < endDateTime;
      });

      return !hasConflict;
    });
  };

  // Get all vehicles (including unavailable) for display in admin wizard
  const getAllVehiclesWithAvailability = () => {
    const available = new Set(getAvailableVehicles().map(v => v.id));
    return vehicles.filter(v => v.status !== "sold").map(v => ({
      ...v,
      isAvailable: available.has(v.id),
      unavailableReason: !available.has(v.id) ? getUnavailableReason(v) : null,
    }));
  };

  const getUnavailableReason = (vehicle: typeof vehicles[0]): string | null => {
    if (["maintenance", "reserved"].includes(vehicle.status)) {
      if (!vehicle.status_end_date) return "No return date set — contact admin";
      const endDate = new Date(vehicle.status_end_date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (endDate >= today) {
        return `Unavailable until ${format(endDate, "MMM d")}`;
      }
    }
    return "Unavailable for selected dates";
  };

  const availableVehicles = getAvailableVehicles();

  const getVehicleModel = (vehicleId: string) => {
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return null;
    return carModels.find((m) => m.id === vehicle.car_model_id);
  };

  const getLocationFees = () => {
    const pickupLocation = locations.find((l) => l.id === state.pickup_location_id);
    const returnLocation = locations.find((l) => l.id === state.return_location_id);
    const pickupFee = pickupLocation?.pickup_fee || 0;
    const dropoffFee = returnLocation?.dropoff_fee || 0;
    return { pickupFee, dropoffFee, total: pickupFee + dropoffFee };
  };

  // Calculate rental cost with seasonal pricing (day-by-day)
  const calculateRentalWithSeasons = () => {
    if (!state.vehicle_id || !state.start_date || !state.end_date) {
      return { totalRentalCost: 0, days: 0, breakdown: [] as { date: Date; rate: number; multiplier: number }[] };
    }
    const model = getVehicleModel(state.vehicle_id);
    if (!model) {
      return { totalRentalCost: 0, days: 0, breakdown: [] as { date: Date; rate: number; multiplier: number }[] };
    }
    
    const baseRate = model.daily_rate;
    const startDateTime = combineDateAndTime(state.start_date, state.pickup_time);
    const endDateTime = combineDateAndTime(state.end_date, state.return_time);
    const gracePeriodHours = parseFloat(settings.find(s => s.key === "grace_period_hours")?.value || "0");
    const days = calculateRentalDays(startDateTime, endDateTime, gracePeriodHours);

    // Apply weekly/monthly discount percentages
    const tiered = calculateTieredPricing(days, {
      dailyRate: baseRate,
      weeklyDiscountPct: model.weekly_discount_percentage,
      monthlyDiscountPct: model.monthly_discount_percentage,
    });
    const effectiveRate = tiered.effectiveDailyRate;

    let totalRentalCost = 0;
    const breakdown: { date: Date; rate: number; multiplier: number }[] = [];
    
    for (let i = 0; i < days; i++) {
      const currentDate = addDays(state.start_date, i);
      const multiplier = getSeasonMultiplier(seasons, currentDate);
      const dayRate = effectiveRate * multiplier;
      totalRentalCost += dayRate;
      breakdown.push({ date: currentDate, rate: dayRate, multiplier });
    }
    
    return { totalRentalCost, days, breakdown, tierLabel: tiered.tierLabel, discountPct: tiered.discountPct, effectiveRate };
  };

  const calculateTotal = () => {
    const { totalRentalCost } = calculateRentalWithSeasons();
    const { total: locationFees } = getLocationFees();
    return totalRentalCost + locationFees;
  };

  const getBaseRate = () => {
    if (!state.vehicle_id) return 0;
    const model = getVehicleModel(state.vehicle_id);
    return model?.daily_rate || 0;
  };

  // Check if seasonal pricing applies
  const hasSeasonalPricing = () => {
    const { breakdown } = calculateRentalWithSeasons();
    return breakdown.some((b) => b.multiplier !== 1);
  };

  const licenseRequired = settings.find(s => s.key === "license_required")?.value === "true";

  // Organisation billing
  const { data: clientOrgs = [] } = useClientOrganisations(state.client_id || undefined);
  const linkedOrgIds = new Set(clientOrgs.map((co: any) => co.organisation_id));
  const { data: allOrganisations = [] } = useOrganisations();
  const createOrganisation = useCreateOrganisation();
  const linkClientToOrg = useLinkClientToOrg();
  const [billerMode, setBillerMode] = useState<"org" | "manual">(state.billing_organisation_id ? "org" : "manual");
  const [showCreateOrgDialog, setShowCreateOrgDialog] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgEmail, setNewOrgEmail] = useState("");

  const handleCreateClient = async () => {
    if (!newClientForm.first_name || !newClientForm.last_name || !newClientForm.phone || !newClientForm.date_of_birth) {
      toast.error("Please fill in first name, last name, phone, and date of birth");
      return;
    }
    const phoneDigits = newClientForm.phone.replace(/[^\d]/g, "");
    if (phoneDigits.length < 7) {
      toast.error("Please enter a valid phone number (not just the country code)");
      return;
    }
    if (licenseRequired && (!newClientForm.driver_license_number || !newClientForm.driver_license_expiry)) {
      toast.error("Please fill in driver's license number and expiry date");
      return;
    }

    try {
      const newClient = await createClient.mutateAsync({
        first_name: newClientForm.first_name,
        last_name: newClientForm.last_name,
        phone: newClientForm.phone,
        email: newClientForm.email?.trim() || null,
        address: null,
        city: null,
        country: newClientForm.country || null,
        id_type: null,
        id_number: null,
        driver_license_number: newClientForm.driver_license_number,
        driver_license_expiry: newClientForm.driver_license_expiry || null,
        driver_license_image_url: null,
        date_of_birth: newClientForm.date_of_birth,
        notes: null,
        communication_preference: "email",
      });
      toast.success("Client created successfully");
      setState((prev) => ({ ...prev, client_id: newClient.id }));
      setShowNewClientForm(false);
      setNewClientForm({ first_name: "", last_name: "", phone: "", email: "", country: "", date_of_birth: "", driver_license_number: "", driver_license_expiry: "" });
    } catch (error) {
      toast.error("Failed to create client");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Client Selection */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Label className="flex items-center gap-1 cursor-help">Client * <Info className="h-3 w-3 text-muted-foreground" /></Label>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p className="text-xs">Select the person picking up the vehicle. To bill a company, use the organisation billing option below.</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 text-xs"
              onClick={() => setShowNewClientForm(!showNewClientForm)}
            >
              <UserPlus className="mr-1 h-3 w-3" />
              {showNewClientForm ? "Cancel" : "New Client"}
            </Button>
          </div>
          {!showNewClientForm ? (
            <Popover open={clientOpen} onOpenChange={setClientOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={clientOpen}
                  className="w-full justify-between font-normal"
                >
                  {state.client_id
                    ? (() => {
                        const c = clients.find((c) => c.id === state.client_id);
                        return c ? `${c.first_name} ${c.last_name}` : "Select client";
                      })()
                    : "Select client"}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0 z-50 bg-popover" align="start">
                <Command>
                  <CommandInput placeholder="Search client..." />
                  <CommandList>
                    <CommandEmpty>No client found.</CommandEmpty>
                    <CommandGroup>
                      {clients.map((client) => {
                        const fullName = `${client.first_name} ${client.last_name}`.trim();
                        const subtitle = client.email || client.phone || "";
                        // Include id in cmdk value so duplicate-named clients each match/highlight individually
                        const itemValue = `${fullName} ${subtitle} ${client.id}`.trim();
                        return (
                          <CommandItem
                            key={client.id}
                            value={itemValue}
                            onSelect={() => {
                              setState((prev) => ({ ...prev, client_id: client.id }));
                              setClientOpen(false);
                            }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", state.client_id === client.id ? "opacity-100" : "opacity-0")} />
                            <div className="flex flex-col">
                              <span>{fullName}</span>
                              {subtitle && (
                                <span className="text-xs text-muted-foreground">{subtitle}</span>
                              )}
                            </div>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          ) : (
            <div className="space-y-3 rounded-lg border bg-muted/50 p-3">
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="First name *"
                  value={newClientForm.first_name}
                  onChange={(e) => setNewClientForm({ ...newClientForm, first_name: e.target.value })}
                />
                <Input
                  placeholder="Last name *"
                  value={newClientForm.last_name}
                  onChange={(e) => setNewClientForm({ ...newClientForm, last_name: e.target.value })}
                />
              </div>
              <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={countryOpen}
                    className="w-full justify-between font-normal"
                  >
                    {newClientForm.country || "Select country..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0 z-50 bg-popover" align="start">
                  <Command>
                    <CommandInput placeholder="Search country..." />
                    <CommandList>
                      <CommandEmpty>No country found.</CommandEmpty>
                      <CommandGroup>
                        {countries.map((c) => (
                          <CommandItem
                            key={c}
                            value={c}
                            onSelect={(val) => {
                              setNewClientForm({ ...newClientForm, country: val });
                              setCountryOpen(false);
                            }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", newClientForm.country === c ? "opacity-100" : "opacity-0")} />
                            {c}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <PhoneInput
                placeholder="Phone *"
                value={newClientForm.phone}
                onChange={(val) => setNewClientForm({ ...newClientForm, phone: val })}
                selectedCountry={newClientForm.country}
              />
              <Input
                placeholder="Email (optional)"
                type="email"
                value={newClientForm.email}
                onChange={(e) => setNewClientForm({ ...newClientForm, email: e.target.value })}
              />
              <div className="space-y-1">
                <Label htmlFor="new-client-dob" className="text-xs text-muted-foreground">Date of Birth *</Label>
                <Input
                  id="new-client-dob"
                  type="date"
                  value={newClientForm.date_of_birth}
                  onChange={(e) => setNewClientForm({ ...newClientForm, date_of_birth: e.target.value })}
                />
              </div>
              <Input
                placeholder={licenseRequired ? "License Number *" : "License Number (optional)"}
                value={newClientForm.driver_license_number}
                onChange={(e) => setNewClientForm({ ...newClientForm, driver_license_number: e.target.value })}
              />
              <div className="space-y-1">
                <Label htmlFor="new-client-license-expiry" className="text-xs text-muted-foreground">{licenseRequired ? "License Expiry *" : "License Expiry (optional)"}</Label>
                <Input
                  id="new-client-license-expiry"
                  type="date"
                  value={newClientForm.driver_license_expiry}
                  onChange={(e) => setNewClientForm({ ...newClientForm, driver_license_expiry: e.target.value })}
                />
              </div>
              <Button
                type="button"
                size="sm"
                className="w-full"
                onClick={handleCreateClient}
                disabled={createClient.isPending}
              >
                {createClient.isPending ? "Creating..." : "Create & Select Client"}
              </Button>
            </div>
          )}
        </div>

        {/* Vehicle Selection */}
        <div className="space-y-2">
          <Label>Vehicle *</Label>
          <Select
            value={state.vehicle_id}
            onValueChange={(value) => setState((prev) => ({ ...prev, vehicle_id: value }))}
            disabled={!state.start_date || !state.end_date}
          >
            <SelectTrigger>
              <SelectValue
                placeholder={
                  !state.start_date || !state.end_date
                    ? "Select dates first"
                    : availableVehicles.length === 0
                    ? "No vehicles available"
                    : "Select vehicle"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {(() => {
                const allVehicles = getAllVehiclesWithAvailability();
                if (allVehicles.length === 0) {
                  return (
                    <div className="px-2 py-4 text-center text-sm text-muted-foreground">
                      No vehicles available for the selected dates
                    </div>
                  );
                }
                return allVehicles.map((vehicle) => {
                  const model = carModels.find((m) => m.id === vehicle.car_model_id);
                  const label = `${model?.brand} ${model?.model} - ${vehicle.license_plate}`;
                  if (!vehicle.isAvailable) {
                    return (
                      <SelectItem key={vehicle.id} value={vehicle.id} disabled>
                        <span className="text-muted-foreground">
                          {label}
                          {["maintenance", "reserved"].includes(vehicle.status) && " · "}
                          {vehicle.status === "maintenance" && "🔧"}
                          {vehicle.status === "reserved" && "🔒"}
                          {vehicle.unavailableReason && (
                            <span className="text-xs ml-1">{vehicle.unavailableReason}</span>
                          )}
                        </span>
                      </SelectItem>
                    );
                  }
                  return (
                    <SelectItem key={vehicle.id} value={vehicle.id}>
                      {label}
                    </SelectItem>
                  );
                });
              })()}
            </SelectContent>
          </Select>
          {state.start_date && state.end_date && (
            <p className="text-xs text-muted-foreground">
              {availableVehicles.length} vehicle{availableVehicles.length !== 1 ? "s" : ""} available
            </p>
          )}
        </div>
      </div>

      {/* Date of Birth */}
      {state.client_id && (
        <div className="space-y-2">
          <Label>Date of Birth{minimumAge ? " *" : ""}</Label>
          <Input
            type="date"
            value={state.date_of_birth}
            onChange={(e) => {
              setState(prev => ({ ...prev, date_of_birth: e.target.value }));
              setDobOverrideConfirmed(false);
            }}
            max={new Date().toISOString().split("T")[0]}
          />
          {dobError && state.date_of_birth && (
            <div className="flex items-start gap-2 text-sm">
              <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-destructive">{dobError}</p>
                {!dobOverrideConfirmed && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => setDobOverrideConfirmed(true)}
                  >
                    Override — I confirm this is an exception
                  </Button>
                )}
                {dobOverrideConfirmed && (
                  <Badge variant="outline" className="text-xs bg-yellow-500/10 text-yellow-600 border-yellow-500/20">
                    Age override confirmed
                  </Badge>
                )}
              </div>
            </div>
          )}
          {!dobError && state.date_of_birth && (
            <p className="text-xs text-muted-foreground">
              Age: {calculateAge(state.date_of_birth)} years old
            </p>
          )}
        </div>
      )}

      {/* Date & Time Selection - Collapsible Range Calendar */}
      <div className="space-y-3">
        <Label>Pickup & Return Dates *</Label>
        <Button
          type="button"
          variant="outline"
          className={cn(
            "w-full justify-start text-left font-normal",
            !state.start_date && "text-muted-foreground"
          )}
          onClick={() => setCalendarOpen(!calendarOpen)}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {state.start_date && state.end_date
            ? `${format(state.start_date, "MMM d, yyyy")} — ${format(state.end_date, "MMM d, yyyy")}`
            : state.start_date
            ? `${format(state.start_date, "MMM d, yyyy")} — Select return`
            : "Select pickup & return dates"}
          {(state.start_date || state.end_date) && (
            <span
              className="ml-auto text-xs text-muted-foreground hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                setState((prev) => ({ ...prev, start_date: undefined, end_date: undefined, vehicle_id: "" }));
              }}
            >
              Clear
            </span>
          )}
        </Button>
        {calendarOpen && (
        <div className="rounded-lg border bg-card p-4 animate-in fade-in-0 slide-in-from-top-2 duration-200">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-medium">
              {format(calendarMonth, "MMMM yyyy")}
            </p>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCalendarMonth((prev) => addMonths(prev, -1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCalendarMonth((prev) => addMonths(prev, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <DayPicker
            mode="range"
            month={calendarMonth}
            onMonthChange={setCalendarMonth}
            selected={state.start_date && state.end_date ? { from: state.start_date, to: state.end_date } : state.start_date ? { from: state.start_date, to: undefined } : undefined}
            onSelect={(range) => {
              if (range?.from && range?.to) {
                // Prevent range across blocked dates
                const hasBlockedInRange = blockedDates.some((bd) => bd >= range.from! && bd <= range.to!);
                if (hasBlockedInRange) {
                  setState((prev) => ({
                    ...prev,
                    start_date: range.from || undefined,
                    end_date: undefined,
                    vehicle_id: "",
                  }));
                  return;
                }
              }

              setState((prev) => ({
                ...prev,
                start_date: range?.from || undefined,
                end_date: range?.to || undefined,
                vehicle_id: "",
              }));

              if (range?.from && !range?.to) {
                setCalendarMonth(range.from);
              }

              if (range?.from && range?.to) {
                setTimeout(() => setCalendarOpen(false), 300);
              }
            }}
            disabled={blockedDates.map(d => new Date(d))}
            numberOfMonths={isMobile ? 1 : 2}
            className="p-3 pointer-events-auto"
            classNames={{
              months: "flex flex-col sm:flex-row gap-4",
              month: "space-y-4",
              caption: "hidden",
              nav: "hidden",
              table: "w-full border-collapse",
              head_row: "flex",
              head_cell: "text-muted-foreground w-9 font-normal text-xs",
              row: "flex w-full mt-1",
              cell: cn(
                "relative h-9 w-9 text-center text-sm p-0 focus-within:relative focus-within:z-20",
                "[&:has([aria-selected])]:bg-primary/10 [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-range-start)]:rounded-l-md"
              ),
              day: cn(
                "h-9 w-9 p-0 font-normal aria-selected:opacity-100 rounded-md hover:bg-accent hover:text-accent-foreground inline-flex items-center justify-center transition-colors"
              ),
              day_range_start: "day-range-start bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground rounded-l-md",
              day_range_end: "day-range-end bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground rounded-r-md",
              day_selected: "bg-primary text-primary-foreground",
              day_today: "border border-primary font-semibold",
              day_outside: "opacity-50",
              day_disabled: "text-muted-foreground opacity-50",
              day_range_middle: "aria-selected:bg-primary/10 aria-selected:text-foreground",
              day_hidden: "invisible",
            }}
          />
          {blockedDates.length > 0 && (
            <div className="px-3 pb-2">
              <CalendarBlockedLegend />
            </div>
          )}
        </div>
        )}

        {/* Time Selection */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Pickup Time</Label>
            <TimeSelect
              value={state.pickup_time}
              onChange={(value) => setState((prev) => ({ ...prev, pickup_time: value, vehicle_id: "" }))}
              placeholder="Pickup time"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Return Time</Label>
            <TimeSelect
              value={state.return_time}
              onChange={(value) => setState((prev) => ({ ...prev, return_time: value, vehicle_id: "" }))}
              placeholder="Return time"
            />
          </div>
        </div>
      </div>

      {/* Location Selection */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Pickup Location</Label>
          <Select
            value={state.pickup_location_id}
            onValueChange={(value) => setState((prev) => ({ 
              ...prev, 
              pickup_location_id: value, 
              pickup_location_details: "",
              // Auto-fill return location to match pickup
              return_location_id: prev.return_location_id || value,
            }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select location" />
            </SelectTrigger>
            <SelectContent>
              {filterLocationsByTime(locations, state.pickup_time).map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  {location.name}
                  <span className="text-xs text-muted-foreground ml-1">
                    ({location.opening_time || "08:00"}–{location.closing_time || "17:00"})
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(() => {
            const selectedPickup = locations.find((l) => l.id === state.pickup_location_id);
            if (selectedPickup?.is_self_pickup && selectedPickup.self_pickup_addresses?.length > 0) {
              return (
                <div className="space-y-1">
                  <Label className="text-xs">Self Pickup — Address</Label>
                  {selectedPickup.self_pickup_addresses.length === 1 ? (
                    <SelfPickupAddressSelector
                      addresses={selectedPickup.self_pickup_addresses}
                      value={selectedPickup.self_pickup_addresses[0].address}
                      onChange={() => {}}
                    />
                  ) : (
                    <SelfPickupAddressSelector
                      addresses={selectedPickup.self_pickup_addresses}
                      value={state.pickup_location_details}
                      onChange={(val) => setState((prev) => ({ ...prev, pickup_location_details: val }))}
                    />
                  )}
                </div>
              );
            }
            if (selectedPickup?.requires_customer_address) {
              return (
                <div className="space-y-1">
                  <Label className="text-xs">Address / Hotel Name</Label>
                  <Input
                    value={state.pickup_location_details}
                    onChange={(e) => setState((prev) => ({ ...prev, pickup_location_details: e.target.value }))}
                    placeholder="Enter address or hotel name"
                  />
                </div>
              );
            }
            return null;
          })()}
          {/* Local Address (optional) */}
          <div className="space-y-1">
            <Label className="text-xs">Local Address (optional)</Label>
            <Input
              value={state.local_address}
              onChange={(e) => setState((prev) => ({ ...prev, local_address: e.target.value }))}
              placeholder="Hotel name, resort, or local address"
            />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Return Location</Label>
            <Button
              type="button"
              variant={state.return_location_id === state.pickup_location_id && state.pickup_location_id ? "default" : "outline"}
              size="sm"
              className="h-6 text-xs"
              onClick={() => setState((prev) => ({ ...prev, return_location_id: prev.pickup_location_id, return_location_details: "" }))}
              disabled={!state.pickup_location_id}
            >
              Same as pickup
            </Button>
          </div>
          <Select
            value={state.return_location_id}
            onValueChange={(value) => setState((prev) => ({ ...prev, return_location_id: value, return_location_details: "" }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select location" />
            </SelectTrigger>
            <SelectContent>
              {filterLocationsByTime(locations, state.return_time).map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  {location.name}
                  <span className="text-xs text-muted-foreground ml-1">
                    ({location.opening_time || "08:00"}–{location.closing_time || "17:00"})
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(() => {
            const selectedReturn = locations.find((l) => l.id === state.return_location_id);
            if (selectedReturn?.requires_customer_address) {
              return (
                <div className="space-y-1">
                  <Label className="text-xs">Address / Hotel Name</Label>
                  <Input
                    value={state.return_location_details}
                    onChange={(e) => setState((prev) => ({ ...prev, return_location_details: e.target.value }))}
                    placeholder="Enter address or hotel name"
                  />
                </div>
              );
            }
            return null;
          })()}
        </div>
      </div>


      {/* Unified Biller Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            <Label>Biller</Label>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {state.has_separate_biller ? "Separate biller" : "Same as driver"}
            </span>
            <Switch
              checked={state.has_separate_biller}
              onCheckedChange={(checked) => {
                if (!checked) {
                  setState((prev) => ({
                    ...prev,
                    has_separate_biller: false,
                    billing_organisation_id: null,
                    biller_name: "",
                    biller_email: "",
                    biller_address: "",
                  }));
                  setBillerMode("manual");
                } else {
                  setState((prev) => ({ ...prev, has_separate_biller: true }));
                }
              }}
            />
          </div>
        </div>

        {state.has_separate_biller && (
          <div className="space-y-3 rounded-lg border bg-muted/50 p-3">
            <div className="flex gap-1 rounded-lg bg-background p-1">
              <button
                type="button"
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  billerMode === "org"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setBillerMode("org")}
              >
                Organisation
              </button>
              <button
                type="button"
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  billerMode === "manual"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => {
                  setBillerMode("manual");
                  setState((prev) => ({ ...prev, billing_organisation_id: null }));
                }}
              >
                Manual
              </button>
            </div>

            {billerMode === "org" ? (
              <div className="space-y-3">
                <Select
                  value={state.billing_organisation_id || ""}
                  onValueChange={async (value) => {
                    if (value === "__create__") {
                      setShowCreateOrgDialog(true);
                      return;
                    }
                    const org = allOrganisations.find((o) => o.id === value);
                    if (org) {
                      setState((prev) => ({
                        ...prev,
                        billing_organisation_id: org.id,
                        biller_name: org.name,
                        biller_email: org.email,
                        biller_address: org.address || "",
                      }));
                      if (state.client_id && !linkedOrgIds.has(org.id)) {
                        try {
                          await linkClientToOrg.mutateAsync({ organisationId: org.id, clientId: state.client_id });
                        } catch (e) {}
                      }
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select organisation" />
                  </SelectTrigger>
                  <SelectContent>
                    {allOrganisations.map((org) => (
                      <SelectItem key={org.id} value={org.id}>
                        <span className="flex items-center gap-2">
                          {org.name}
                          {linkedOrgIds.has(org.id) && (
                            <Badge variant="secondary" className="text-[10px] px-1 py-0">linked</Badge>
                          )}
                        </span>
                      </SelectItem>
                    ))}
                    <SelectItem value="__create__">
                      <span className="flex items-center gap-1 text-primary">
                        <UserPlus className="h-3 w-3" /> Create new organisation
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>

                {state.billing_organisation_id && (() => {
                  const selectedOrg = allOrganisations.find((o) => o.id === state.billing_organisation_id);
                  return selectedOrg ? (
                    <div className="rounded-md bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-3 text-sm text-blue-700 dark:text-blue-300">
                      <p className="font-medium">Invoice will be sent to {selectedOrg.name} at {selectedOrg.email}</p>
                      {(!selectedOrg.address || !selectedOrg.tax_id) && (
                        <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">⚠ Organisation is missing {!selectedOrg.address ? "address" : ""}{!selectedOrg.address && !selectedOrg.tax_id ? " and " : ""}{!selectedOrg.tax_id ? "tax ID" : ""}</p>
                      )}
                    </div>
                  ) : null;
                })()}
              </div>
            ) : (
              <div className="space-y-3">
                <Input
                  placeholder="Biller / Company Name *"
                  value={state.biller_name}
                  onChange={(e) => setState((prev) => ({ ...prev, biller_name: e.target.value }))}
                />
                <Input
                  placeholder="Biller Email *"
                  type="email"
                  value={state.biller_email}
                  onChange={(e) => setState((prev) => ({ ...prev, biller_email: e.target.value }))}
                />
                <Input
                  placeholder="Biller Address"
                  value={state.biller_address}
                  onChange={(e) => setState((prev) => ({ ...prev, biller_address: e.target.value }))}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Organisation Dialog */}
      <Dialog open={showCreateOrgDialog} onOpenChange={setShowCreateOrgDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Organisation</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>Organisation Name *</Label>
              <Input value={newOrgName} onChange={(e) => setNewOrgName(e.target.value)} placeholder="Company name" />
            </div>
            <div className="space-y-1">
              <Label>Email *</Label>
              <Input type="email" value={newOrgEmail} onChange={(e) => setNewOrgEmail(e.target.value)} placeholder="billing@company.com" />
            </div>
            <Button
              className="w-full"
              disabled={!newOrgName.trim() || !newOrgEmail.trim() || createOrganisation.isPending}
              onClick={async () => {
                try {
                  const created = await createOrganisation.mutateAsync({
                    name: newOrgName.trim(),
                    email: newOrgEmail.trim(),
                    industry: null, phone: null, address: null, tax_id: null, notes: null,
                  });
                  if (state.client_id && created?.id) {
                    try { await linkClientToOrg.mutateAsync({ organisationId: created.id, clientId: state.client_id }); } catch (e) {}
                  }
                  setState((prev) => ({
                    ...prev,
                    billing_organisation_id: created.id,
                    biller_name: created.name,
                    biller_email: created.email,
                    biller_address: created.address || "",
                  }));
                  setShowCreateOrgDialog(false);
                  setNewOrgName("");
                  setNewOrgEmail("");
                  toast.success("Organisation created and selected");
                } catch (e: any) {
                  toast.error(e.message || "Failed to create organisation");
                }
              }}
            >
              {createOrganisation.isPending ? "Creating..." : "Create & Select"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Notes */}
      <div className="space-y-2">
        <Label>Notes</Label>
        <Textarea
          value={state.notes}
          onChange={(e) => setState((prev) => ({ ...prev, notes: e.target.value }))}
          placeholder="Any additional notes..."
        />
      </div>

      {/* Attachments */}
      {state.client_id && (
        <div className="space-y-3">
          <Label>Attachments</Label>
          <div className="flex items-end gap-3">
            <div className="space-y-1 flex-1">
              <Label className="text-xs text-muted-foreground">Category</Label>
              <Select value={attachmentCategory} onValueChange={setAttachmentCategory}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ATTACHMENT_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <input
                ref={attachmentInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files;
                  if (!files || files.length === 0) return;
                  const newAttachments: PendingAttachment[] = Array.from(files).map((file) => ({
                    file,
                    category: attachmentCategory,
                    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                  }));
                  setState((prev) => ({
                    ...prev,
                    pendingAttachments: [...prev.pendingAttachments, ...newAttachments],
                  }));
                  if (attachmentInputRef.current) attachmentInputRef.current.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => attachmentInputRef.current?.click()}
              >
                <Upload className="h-4 w-4 mr-1" />
                Add Files
              </Button>
            </div>
          </div>

          {state.pendingAttachments.length > 0 && (
            <div className="space-y-1.5">
              {state.pendingAttachments.map((att) => {
                const catInfo = ATTACHMENT_CATEGORIES.find((c) => c.value === att.category) || ATTACHMENT_CATEGORIES[4];
                const CatIcon = catInfo.icon;
                return (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm"
                  >
                    <CatIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="truncate flex-1">{att.file.name}</span>
                    <span className="text-xs text-muted-foreground shrink-0">{catInfo.label}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          pendingAttachments: prev.pendingAttachments.filter((a) => a.id !== att.id),
                        }))
                      }
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Price Summary */}
      {state.vehicle_id && state.start_date && state.end_date && (() => {
        const { totalRentalCost, days, breakdown, tierLabel, discountPct, effectiveRate } = calculateRentalWithSeasons();
        const seasonalApplied = hasSeasonalPricing();
        const baseRate = getBaseRate();
        
        return (
          <div className="rounded-lg bg-muted p-4 space-y-2">
            {!seasonalApplied ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {days} days @ ${baseRate.toFixed(2)}/day
                  </span>
                  <span>${(baseRate * days).toLocaleString()}</span>
                </div>
                {discountPct > 0 && (
                  <div className="flex items-center justify-between text-sm text-green-600">
                    <span>{tierLabel}</span>
                    <span>-${(baseRate * days - totalRentalCost).toLocaleString()}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-sm font-medium">
                  <span>Rental ({days} days with seasonal pricing)</span>
                  <span>${totalRentalCost.toLocaleString()}</span>
                </div>
                <div className="text-xs text-muted-foreground space-y-0.5 pl-2 border-l-2 border-primary/20">
                  {breakdown.map((day, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>
                        {format(day.date, "MMM d")} 
                        {day.multiplier !== 1 && (
                          <span className="ml-1 text-primary">
                            ({day.multiplier > 1 ? "+" : ""}{Math.round((day.multiplier - 1) * 100)}%)
                          </span>
                        )}
                      </span>
                      <span>${day.rate.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {getLocationFees().pickupFee > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Pickup fee</span>
                <span>${getLocationFees().pickupFee.toLocaleString()}</span>
              </div>
            )}
            {getLocationFees().dropoffFee > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Drop-off fee</span>
                <span>${getLocationFees().dropoffFee.toLocaleString()}</span>
              </div>
            )}
            <div className="flex items-center justify-between border-t pt-2">
              <span className="font-medium">Subtotal</span>
              <span className="text-xl font-bold">${calculateTotal().toLocaleString()}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Add-ons will be calculated in the next step
            </p>
          </div>
        );
      })()}
    </div>
  );
}
