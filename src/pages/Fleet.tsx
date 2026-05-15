import { useState, useRef, useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useReservations } from "@/hooks/use-reservations";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  useCarModels,
  useCreateCarModel,
  useUpdateCarModel,
  useDeleteCarModel,
  CarModel,
} from "@/hooks/use-car-models";
import {
  useVehicles,
  useCreateVehicle,
  useUpdateVehicle,
  useDeleteVehicle,
  VehicleStatus,
  Vehicle,
} from "@/hooks/use-vehicles";
import { useVehicleDamageReports } from "@/hooks/use-damage-reports";
import { useBusinessSettings, useCarCategories, useCreateCarCategory, useActiveConfigOptions, useCreateConfigOption } from "@/hooks/use-settings";
import { CreatableSelectField } from "@/components/fleet/CreatableSelectField";
import { checkMaintenanceStatus } from "@/hooks/use-maintenance";
import { VehicleReturnInspection } from "@/components/fleet/VehicleReturnInspection";
import { VehicleDetailsDialog } from "@/components/fleet/VehicleDetailsDialog";
import { useCurrency } from "@/hooks/use-currency";
import { getEffectiveStatus, getStatusBadgeLabel, isStatusOverdue } from "@/lib/vehicle-status-utils";
import { Plus, Car, Trash2, Edit, ClipboardCheck, AlertTriangle, Eye, Upload, X, Image, Wrench, AlertCircle, CheckCircle2, CalendarDays, Download, CalendarIcon } from "lucide-react";
import { ExportExpensesDialog } from "@/components/fleet/ExportExpensesDialog";
import { VehicleSaleWizardDialog } from "@/components/fleet/VehicleSaleWizardDialog";
import { FleetCalendarView } from "@/components/reservations/FleetCalendarView";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format, parseISO, isBefore, isToday } from "date-fns";
import { cn } from "@/lib/utils";

const Fleet = () => {
  const { t } = useTranslation();

  // Filter configuration for vehicles
  const vehicleFilters: FilterConfig[] = [
    {
      id: "search",
      label: t("common.search"),
      type: "search",
      placeholder: t("fleet.searchVehicles"),
      searchFields: [
        "license_plate",
        "vin",
        "color",
        "car_models.brand",
        "car_models.model",
      ],
    },
    {
      id: "status",
      label: t("common.status"),
      type: "select",
      options: [
        { label: t("fleet.status.available"), value: "available" },
        { label: t("fleet.status.rented"), value: "rented" },
        { label: t("fleet.status.reserved"), value: "reserved" },
        { label: t("fleet.status.maintenance"), value: "maintenance" },
        { label: t("fleet.status.sold"), value: "sold" },
      ],
    },
  ];

  const { data: carModels = [], isLoading: modelsLoading } = useCarModels({ includePlaceholder: true });
  const { data: vehicles = [], isLoading: vehiclesLoading } = useVehicles({ includePlaceholder: true });
  const { data: reservations = [] } = useReservations();
  const { data: settings = [] } = useBusinessSettings();
  const { format: formatCurrency } = useCurrency();
  const createCarModel = useCreateCarModel();
  const updateCarModel = useUpdateCarModel();
  const deleteCarModel = useDeleteCarModel();
  const createVehicle = useCreateVehicle();
  const updateVehicle = useUpdateVehicle();
  const deleteVehicle = useDeleteVehicle();
  const { data: carCategories = [] } = useCarCategories();
  const { data: fuelTypeOptions = [] } = useActiveConfigOptions("fuel_type");
  const { data: transmissionOptions = [] } = useActiveConfigOptions("transmission");
  const createCarCategory = useCreateCarCategory();
  const createConfigOption = useCreateConfigOption();

  // Get maintenance settings
  const intervalSetting = settings.find((s) => s.key === "maintenance_interval_km");
  const reminderSetting = settings.find((s) => s.key === "maintenance_reminder_km");
  const intervalKm = parseInt(intervalSetting?.value || "10000");
  const reminderKm = parseInt(reminderSetting?.value || "1000");

  // Helper to get maintenance status for a vehicle
  const getVehicleMaintenanceStatus = (vehicle: Vehicle) => {
    return checkMaintenanceStatus(
      vehicle.mileage || 0,
      vehicle.last_maintenance_km || 0,
      intervalKm,
      reminderKm
    );
  };

  const [modelDialogOpen, setModelDialogOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<CarModel | null>(null);
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<string | null>(null);
  const [inspectionVehicle, setInspectionVehicle] = useState<Vehicle | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [filteredVehicles, setFilteredVehicles] = useState<Vehicle[]>([]);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [saleWizardVehicle, setSaleWizardVehicle] = useState<Vehicle | null>(null);
  const [saleWizardAmount, setSaleWizardAmount] = useState<number | null>(null);
  const currencyCode = settings.find((s) => s.key === "currency")?.value || "EUR";

  const [searchParams, setSearchParams] = useSearchParams();

  // Auto-open vehicle details from URL query param
  useEffect(() => {
    const vehicleId = searchParams.get("vehicle");
    if (vehicleId && vehicles.length > 0 && !selectedVehicle) {
      const found = vehicles.find((v) => v.id === vehicleId);
      if (found) {
        setSelectedVehicle(found);
        searchParams.delete("vehicle");
        setSearchParams(searchParams, { replace: true });
      }
    }
  }, [searchParams, vehicles, selectedVehicle]);

  // Callback for filtered vehicles
  const handleFilteredVehiclesChange = useCallback((data: Vehicle[]) => {
    setFilteredVehicles(data);
  }, []);

  // New car model form
  const [modelForm, setModelForm] = useState({
    brand: "",
    model: "",
    year: new Date().getFullYear(),
    category: "",
    seats: 5,
    luggage_capacity: null as number | null,
    transmission: "",
    fuel_type: "",
    daily_rate: 0,
    weekly_discount_percentage: null as number | null,
    monthly_discount_percentage: null as number | null,
    deposit_amount: 0,
    features: [] as string[],
    image_url: null as string | null,
  });

  // New vehicle form
  const [vehicleForm, setVehicleForm] = useState({
    car_model_id: "",
    license_plate: "",
    color: "",
    vin: "",
    mileage: 0,
    status: "available" as VehicleStatus,
    notes: "",
    sold_amount: null as number | null,
    status_start_date: null as string | null,
    status_end_date: null as string | null,
    status_notes: null as string | null,
    // Financial & Asset
    purchase_price: null as number | null,
    purchase_date: null as string | null,
    residual_value: null as number | null,
    depreciation_years: null as number | null,
    planned_sell_date: null as string | null,
    sell_threshold_mileage: null as number | null,
    sell_threshold_maintenance_pct: null as number | null,
    hidden_from_website: false,
  });
  const [statusConflictWarning, setStatusConflictWarning] = useState<string | null>(null);
  const [statusConflictConfirmed, setStatusConflictConfirmed] = useState(false);
  const [rentedBlockMessage, setRentedBlockMessage] = useState<string | null>(null);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast.error(t("settings.invalidFileType"));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(t("settings.fileTooLarge"));
        return;
      }
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const uploadImage = async (): Promise<string | null> => {
    if (!imageFile) return null;
    
    setUploadingImage(true);
    try {
      const fileExt = imageFile.name.split(".").pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from("car-model-images")
        .upload(fileName, imageFile);
      
      if (uploadError) throw uploadError;
      
      const { data: { publicUrl } } = supabase.storage
        .from("car-model-images")
        .getPublicUrl(fileName);
      
      return publicUrl;
    } catch (error) {
      console.error("Error uploading image:", error);
      toast.error(t("settings.uploadError"));
      return null;
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCreateModel = async () => {
    if (!modelForm.brand || !modelForm.model || modelForm.daily_rate <= 0 || !modelForm.category || !modelForm.transmission || !modelForm.fuel_type) {
      toast.error(t("fleet.requiredFieldsMissing", "Please fill in all required fields (brand, model, category, transmission, fuel type, daily rate)"));
      return;
    }

    try {
      let imageUrl = modelForm.image_url;
      
      if (imageFile) {
        imageUrl = await uploadImage();
      }

      if (editingModel) {
        await updateCarModel.mutateAsync({
          id: editingModel.id,
          ...modelForm,
          image_url: imageUrl,
        });
        toast.success(t("messages.updateSuccess"));
      } else {
        await createCarModel.mutateAsync({
          ...modelForm,
          image_url: imageUrl,
        });
        toast.success(t("messages.saveSuccess"));
      }
      
      closeModelDialog();
    } catch (error) {
      toast.error(t("messages.saveFailed"));
    }
  };

  const closeModelDialog = () => {
    setModelDialogOpen(false);
    setEditingModel(null);
    setModelForm({
      brand: "",
      model: "",
      year: new Date().getFullYear(),
      category: "",
      seats: 5,
      luggage_capacity: null,
      transmission: "",
      fuel_type: "",
      daily_rate: 0,
      weekly_discount_percentage: null,
      monthly_discount_percentage: null,
      deposit_amount: 0,
      features: [],
      image_url: null,
    });
    clearImage();
  };

  const openEditModel = (model: CarModel) => {
    setEditingModel(model);
    setModelForm({
      brand: model.brand,
      model: model.model,
      year: model.year || new Date().getFullYear(),
      category: model.category || "",
      seats: model.seats || 5,
      luggage_capacity: model.luggage_capacity ?? null,
      transmission: model.transmission || "",
      fuel_type: model.fuel_type || "",
      daily_rate: model.daily_rate,
      weekly_discount_percentage: model.weekly_discount_percentage,
      monthly_discount_percentage: model.monthly_discount_percentage,
      deposit_amount: model.deposit_amount || 0,
      features: model.features || [],
      image_url: model.image_url,
    });
    if (model.image_url) {
      setImagePreview(model.image_url);
    }
    setModelDialogOpen(true);
  };

  const handleCreateVehicle = async () => {
    if (!vehicleForm.car_model_id || !vehicleForm.license_plate) {
      toast.error(t("messages.saveFailed"));
      return;
    }

    // For sold status on edit, open the sale wizard instead
    if (editingVehicle && vehicleForm.status === "sold") {
      const vehicleObj = vehicles.find(v => v.id === editingVehicle);
      if (vehicleObj && vehicleObj.status !== "sold") {
        // Only open wizard if transitioning TO sold — wizard handles sale price
        setSaleWizardVehicle(vehicleObj);
        setSaleWizardAmount(null);
        setVehicleDialogOpen(false);
        return;
      }
    }

    // For new vehicles set to sold, also validate
    if (!editingVehicle && vehicleForm.status === "sold") {
      toast.error("New vehicles cannot be added with 'sold' status. Add the vehicle first, then mark as sold.");
      return;
    }

    // Validate status dates
    if ((vehicleForm.status === "maintenance" || vehicleForm.status === "reserved") && vehicleForm.status_end_date && vehicleForm.status_start_date) {
      if (vehicleForm.status_end_date < vehicleForm.status_start_date) {
        toast.error("End date must be on or after start date");
        return;
      }
    }

    // Check for conflicting bookings when setting maintenance/reserved
    if (editingVehicle && (vehicleForm.status === "maintenance" || vehicleForm.status === "reserved") && !statusConflictConfirmed) {
      // Check if currently rented
      const activeRental = reservations.find(r => 
        r.vehicle_id === editingVehicle && 
        r.status === "active"
      );
      if (activeRental) {
        const client = (activeRental as any).clients;
        const clientName = client ? `${client.first_name} ${client.last_name}` : "a customer";
        const endDate = format(new Date(activeRental.end_date), "MMM d, yyyy");
        setRentedBlockMessage(`Vehicle is currently rented to ${clientName} until ${endDate}. Cannot change status.`);
        return;
      }

      // Check for overlapping future bookings
      const startDate = vehicleForm.status_start_date || format(new Date(), "yyyy-MM-dd");
      const endDate = vehicleForm.status_end_date;
      const conflicting = reservations.filter(r => {
        if (r.vehicle_id !== editingVehicle) return false;
        if (r.status === "cancelled" || r.status === "completed") return false;
        const resStart = r.start_date.split("T")[0];
        const resEnd = r.end_date.split("T")[0];
        if (endDate) {
          return resStart <= endDate && resEnd >= startDate;
        }
        return resEnd >= startDate;
      });

      if (conflicting.length > 0) {
        const list = conflicting.map(r => `• ${r.reservation_number} (${format(new Date(r.start_date), "MMM d")} – ${format(new Date(r.end_date), "MMM d")})`).join("\n");
        setStatusConflictWarning(`${conflicting.length} booking(s) overlap with this period:\n${list}\n\nContinue anyway? Bookings will NOT be cancelled.`);
        return;
      }
    }

    try {
      if (editingVehicle) {
        await updateVehicle.mutateAsync({
          id: editingVehicle,
          ...vehicleForm,
          sold_amount: vehicleForm.status === "sold" ? vehicleForm.sold_amount : null,
          sold_at: vehicleForm.status === "sold" ? new Date().toISOString() : null,
        });
        toast.success(t("messages.updateSuccess"));
      } else {
        await createVehicle.mutateAsync({
          ...vehicleForm,
          insurance_expiry: null,
          registration_expiry: null,
          last_maintenance_km: 0,
        });
        toast.success(t("messages.saveSuccess"));
      }
      setVehicleDialogOpen(false);
      setEditingVehicle(null);
      setVehicleForm({
        car_model_id: "",
        license_plate: "",
        color: "",
        vin: "",
        mileage: 0,
        status: "available",
        notes: "",
        sold_amount: null,
        status_start_date: null,
        status_end_date: null,
        status_notes: null,
        purchase_price: null,
        purchase_date: null,
        residual_value: null,
        depreciation_years: null,
        planned_sell_date: null,
        sell_threshold_mileage: null,
        sell_threshold_maintenance_pct: null,
        hidden_from_website: false,
      });
      setStatusConflictConfirmed(false);
      setStatusConflictWarning(null);
      setRentedBlockMessage(null);
    } catch (error) {
      toast.error(t("messages.saveFailed"));
    }
  };

  const handleDeleteModel = async (id: string) => {
    if (!confirm(t("fleet.deleteModelConfirm"))) return;
    try {
      await deleteCarModel.mutateAsync(id);
      toast.success(t("messages.deleteSuccess"));
    } catch (error) {
      toast.error(t("messages.deleteFailed"));
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    if (!confirm(t("fleet.deleteVehicleConfirm"))) return;
    try {
      await deleteVehicle.mutateAsync(id);
      toast.success(t("messages.deleteSuccess"));
    } catch (error) {
      toast.error(t("messages.deleteFailed"));
    }
  };

  const openEditVehicle = (vehicle: typeof vehicles[0]) => {
    setEditingVehicle(vehicle.id);
    setVehicleForm({
      car_model_id: vehicle.car_model_id,
      license_plate: vehicle.license_plate,
      color: vehicle.color || "",
      vin: vehicle.vin || "",
      mileage: vehicle.mileage || 0,
      status: vehicle.status,
      notes: vehicle.notes || "",
      sold_amount: vehicle.sold_amount || null,
      status_start_date: vehicle.status_start_date || null,
      status_end_date: vehicle.status_end_date || null,
      status_notes: vehicle.status_notes || null,
      purchase_price: vehicle.purchase_price ?? null,
      purchase_date: vehicle.purchase_date ?? null,
      residual_value: vehicle.residual_value ?? null,
      depreciation_years: vehicle.depreciation_years ?? null,
      planned_sell_date: vehicle.planned_sell_date ?? null,
      sell_threshold_mileage: vehicle.sell_threshold_mileage ?? null,
      sell_threshold_maintenance_pct: vehicle.sell_threshold_maintenance_pct ?? null,
      hidden_from_website: vehicle.hidden_from_website ?? false,
    });
    setVehicleDialogOpen(true);
  };

  const vehicleColumns = [
    {
      header: t("fleet.licensePlate"),
      accessorKey: "license_plate" as const,
      className: "font-medium",
      sortable: true,
    },
    {
      header: t("fleet.model"),
      cell: (row: typeof vehicles[0]) =>
        row.car_models
          ? `${row.car_models.brand} ${row.car_models.model}`
          : "Unknown",
      sortable: true,
      sortFn: (a: typeof vehicles[0], b: typeof vehicles[0]) => {
        const aModel = a.car_models ? `${a.car_models.brand} ${a.car_models.model}` : "";
        const bModel = b.car_models ? `${b.car_models.brand} ${b.car_models.model}` : "";
        return aModel.localeCompare(bModel);
      },
    },
    {
      header: t("fleet.category", "Category"),
      cell: (row: typeof vehicles[0]) =>
        row.car_models?.category || "-",
      className: "hidden sm:table-cell",
      sortable: true,
      sortFn: (a: typeof vehicles[0], b: typeof vehicles[0]) => {
        const aCat = a.car_models?.category || "";
        const bCat = b.car_models?.category || "";
        return aCat.localeCompare(bCat);
      },
    },
    {
      header: t("fleet.color"),
      accessorKey: "color" as const,
      className: "hidden sm:table-cell",
      sortable: true,
    },
    {
      header: t("fleet.mileage"),
      accessorKey: "mileage" as const,
      className: "hidden sm:table-cell",
      cell: (row: typeof vehicles[0]) =>
        row.mileage ? `${row.mileage.toLocaleString()} km` : "-",
      sortable: true,
    },
    {
      header: t("fleet.maintenance"),
      className: "hidden sm:table-cell",
      cell: (row: typeof vehicles[0]) => {
        const status = getVehicleMaintenanceStatus(row);
        
        if (status.needsMaintenance) {
          return (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5 text-destructive">
                    <AlertCircle className="h-4 w-4" />
                    <span className="text-xs font-medium">{t("common.overdue")}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{t("fleet.maintenanceOverdue", { km: Math.abs(status.kmRemaining).toLocaleString() })}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        }
        
        if (status.isDueSoon) {
          return (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5 text-amber-600">
                    <Wrench className="h-4 w-4" />
                    <span className="text-xs font-medium">{t("common.dueSoon")}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{t("fleet.maintenanceDueSoon", { km: status.kmRemaining.toLocaleString() })}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        }
        
        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center gap-1.5 text-green-600">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="text-xs font-medium">{t("common.ok")}</span>
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p>{t("fleet.maintenanceNextService", { km: status.kmRemaining.toLocaleString() })}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      },
      sortable: false,
    },
    {
      header: t("common.status"),
      accessorKey: "status" as const,
      cell: (row: typeof vehicles[0]) => {
        const effective = getEffectiveStatus(row);
        const overdue = isStatusOverdue(row);
        const label = getStatusBadgeLabel(row);
        return (
          <StatusBadge
            variant={effective as any}
            className={overdue ? "bg-destructive text-destructive-foreground" : undefined}
          >
            {effective === row.status && ["maintenance", "reserved"].includes(row.status)
              ? label
              : t(`fleet.status.${effective}`)}
          </StatusBadge>
        );
      },
      sortable: true,
    },
    {
      header: t("common.actions"),
      cell: (row: typeof vehicles[0]) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            title={t("fleet.viewDetails")}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedVehicle(row);
            }}
          >
            <Eye className="h-4 w-4 text-primary" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title={t("fleet.returnInspection")}
            onClick={(e) => {
              e.stopPropagation();
              setInspectionVehicle(row);
            }}
          >
            <ClipboardCheck className="h-4 w-4 text-accent" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              openEditVehicle(row);
            }}
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteVehicle(row.id);
            }}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
      sortable: false,
    },
  ];

  // Get vehicle count per model
  const getVehicleCount = (modelId: string) =>
    vehicles.filter((v) => v.car_model_id === modelId).length;

  const getAvailableCount = (modelId: string) =>
    vehicles.filter((v) => v.car_model_id === modelId && v.status === "available").length;

  return (
    <AppLayout>
      <PageHeader title={t("fleet.title")} description={t("fleet.description")}>
        <Button variant="outline" onClick={() => setExportDialogOpen(true)}>
          <Download className="mr-2 h-4 w-4" />
          Export Expenses
        </Button>
        <Dialog open={modelDialogOpen} onOpenChange={(open) => {
          if (!open) closeModelDialog();
          else setModelDialogOpen(true);
        }}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <Plus className="mr-2 h-4 w-4" />
              {t("fleet.addCarModel")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingModel ? t("fleet.editCarModel") : t("fleet.newCarModel")}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("fleet.brand")} *</Label>
                  <Input
                    value={modelForm.brand}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, brand: e.target.value })
                    }
                    placeholder="e.g., Suzuki"
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("fleet.model")} *</Label>
                  <Input
                    value={modelForm.model}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, model: e.target.value })
                    }
                    placeholder="e.g., Jimny"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>{t("fleet.year")}</Label>
                  <Input
                    type="number"
                    value={modelForm.year || ""}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, year: e.target.value ? parseInt(e.target.value) : 0 })
                    }
                    placeholder="e.g., 2024"
                  />
                </div>
                <CreatableSelectField
                  label={t("fleet.category")}
                  required
                  value={modelForm.category}
                  onValueChange={(value) => setModelForm({ ...modelForm, category: value })}
                  options={carCategories.filter(c => c.is_active).map((cat) => ({ value: cat.name, label: cat.name }))}
                  emptyMessage={t("fleet.noCategoriesConfigured", "No categories configured.")}
                  createPlaceholder="e.g. Economy, SUV"
                  onCreateNew={async (label) => {
                    await createCarCategory.mutateAsync({ name: label, sort_order: carCategories.length + 1 });
                    return label;
                  }}
                />
                <div className="space-y-2">
                  <Label>{t("fleet.seats")}</Label>
                  <Input
                    type="number"
                    value={modelForm.seats || ""}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, seats: e.target.value ? parseInt(e.target.value) : 0 })
                    }
                    placeholder="e.g., 5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("fleet.luggageCapacity", "Luggage capacity")}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={modelForm.luggage_capacity ?? ""}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, luggage_capacity: e.target.value ? parseInt(e.target.value) : null })
                    }
                    placeholder={t("fleet.luggageCapacityPlaceholder", "e.g., 3 bags")}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <CreatableSelectField
                  label={t("fleet.transmission")}
                  required
                  value={modelForm.transmission}
                  onValueChange={(value) => setModelForm({ ...modelForm, transmission: value })}
                  options={transmissionOptions.map((opt) => ({ value: opt.value, label: opt.label }))}
                  emptyMessage={t("fleet.noOptionsConfigured", "No options configured.")}
                  createPlaceholder="e.g. Automatic, Manual"
                  onCreateNew={async (label) => {
                    const value = label.trim().toLowerCase().replace(/\s+/g, "_");
                    await createConfigOption.mutateAsync({ category: "transmission", value, label, sort_order: transmissionOptions.length + 1 });
                    return value;
                  }}
                />
                <CreatableSelectField
                  label={t("fleet.fuelType")}
                  required
                  value={modelForm.fuel_type}
                  onValueChange={(value) => setModelForm({ ...modelForm, fuel_type: value })}
                  options={fuelTypeOptions.map((opt) => ({ value: opt.value, label: opt.label }))}
                  emptyMessage={t("fleet.noOptionsConfigured", "No options configured.")}
                  createPlaceholder="e.g. Petrol, Diesel, Electric"
                  onCreateNew={async (label) => {
                    const value = label.trim().toLowerCase().replace(/\s+/g, "_");
                    await createConfigOption.mutateAsync({ category: "fuel_type", value, label, sort_order: fuelTypeOptions.length + 1 });
                    return value;
                  }}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label>{t("fleet.dailyRate")} *</Label>
                  <Input
                    type="number"
                    value={modelForm.daily_rate || ""}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, daily_rate: e.target.value ? parseFloat(e.target.value) : 0 })
                    }
                    placeholder="0.00"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Weekly discount %</Label>
                  <Input
                    type="number"
                    min="0"
                    max="99"
                    value={modelForm.weekly_discount_percentage ?? ""}
                    onChange={(e) => {
                      const val = e.target.value ? parseFloat(e.target.value) : null;
                      setModelForm({ ...modelForm, weekly_discount_percentage: val });
                    }}
                    placeholder="e.g. 10"
                  />
                  <p className="text-xs text-muted-foreground">Applied automatically for rentals of 7–29 days. Leave empty for no discount.</p>
                  {modelForm.weekly_discount_percentage !== null && modelForm.weekly_discount_percentage !== undefined && (modelForm.weekly_discount_percentage < 0 || modelForm.weekly_discount_percentage > 99) && (
                    <p className="text-xs text-destructive">Must be between 0 and 99</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>Monthly discount %</Label>
                  <Input
                    type="number"
                    min="0"
                    max="99"
                    value={modelForm.monthly_discount_percentage ?? ""}
                    onChange={(e) => {
                      const val = e.target.value ? parseFloat(e.target.value) : null;
                      setModelForm({ ...modelForm, monthly_discount_percentage: val });
                    }}
                    placeholder="e.g. 20"
                  />
                  <p className="text-xs text-muted-foreground">Applied automatically for rentals of 30 days or more. Leave empty for no discount.</p>
                  {modelForm.monthly_discount_percentage !== null && modelForm.monthly_discount_percentage !== undefined && (modelForm.monthly_discount_percentage < 0 || modelForm.monthly_discount_percentage > 99) && (
                    <p className="text-xs text-destructive">Must be between 0 and 99</p>
                  )}
                </div>
              </div>
              {/* Live discount preview */}
              {modelForm.daily_rate > 0 && (modelForm.weekly_discount_percentage || modelForm.monthly_discount_percentage) ? (
                <div className="rounded-md border bg-muted/50 p-3 space-y-1 text-sm">
                  {modelForm.weekly_discount_percentage != null && modelForm.weekly_discount_percentage > 0 && modelForm.weekly_discount_percentage <= 99 && (
                    <p>7 days × {formatCurrency(Math.round(modelForm.daily_rate * (1 - modelForm.weekly_discount_percentage / 100) * 100) / 100)}/day with {modelForm.weekly_discount_percentage}% off = {formatCurrency(Math.round(modelForm.daily_rate * (1 - modelForm.weekly_discount_percentage / 100) * 7 * 100) / 100)} total</p>
                  )}
                  {modelForm.monthly_discount_percentage != null && modelForm.monthly_discount_percentage > 0 && modelForm.monthly_discount_percentage <= 99 && (
                    <p>30 days × {formatCurrency(Math.round(modelForm.daily_rate * (1 - modelForm.monthly_discount_percentage / 100) * 100) / 100)}/day with {modelForm.monthly_discount_percentage}% off = {formatCurrency(Math.round(modelForm.daily_rate * (1 - modelForm.monthly_discount_percentage / 100) * 30 * 100) / 100)} total</p>
                  )}
                </div>
              ) : null}
              
              {/* Image Upload Section */}
              <div className="space-y-2">
                <Label>{t("fleet.image")}</Label>
                <div className="flex items-start gap-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                  
                  {imagePreview ? (
                    <div className="relative">
                      <img
                        src={imagePreview}
                        alt="Preview"
                        className="w-32 h-24 object-cover rounded-md border border-border"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute -top-2 -right-2 h-6 w-6"
                        onClick={clearImage}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ) : (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="w-32 h-24 border-2 border-dashed border-muted-foreground/25 rounded-md flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 transition-colors"
                    >
                      <Image className="h-6 w-6 text-muted-foreground mb-1" />
                      <span className="text-xs text-muted-foreground">{t("fleet.uploadImage")}</span>
                    </div>
                  )}
                  
                  <div className="flex-1 text-sm text-muted-foreground">
                    <p>{t("fleet.uploadImage")}</p>
                    <p className="text-xs mt-1">Max: 5MB. JPG, PNG, WebP</p>
                    <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">Recommended: 1200×750px minimum to avoid pixelation</p>
                  </div>
                </div>
              </div>
              <Button onClick={handleCreateModel} disabled={createCarModel.isPending || updateCarModel.isPending || uploadingImage}>
                {uploadingImage ? t("common.uploading") : (createCarModel.isPending || updateCarModel.isPending) ? t("common.processing") : editingModel ? t("fleet.editCarModel") : t("fleet.addCarModel")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={vehicleDialogOpen} onOpenChange={(open) => {
          setVehicleDialogOpen(open);
          if (!open) {
            setEditingVehicle(null);
            setVehicleForm({
              car_model_id: "",
              license_plate: "",
              color: "",
              vin: "",
              mileage: 0,
              status: "available",
              notes: "",
              sold_amount: null,
              status_start_date: null,
              status_end_date: null,
              status_notes: null,
              purchase_price: null,
              purchase_date: null,
              residual_value: null,
              depreciation_years: null,
              planned_sell_date: null,
              sell_threshold_mileage: null,
              sell_threshold_maintenance_pct: null,
        hidden_from_website: false,
            });
            setStatusConflictConfirmed(false);
            setStatusConflictWarning(null);
            setRentedBlockMessage(null);
          }
        }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              {t("fleet.addVehicle")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingVehicle ? t("common.edit") + " " + t("common.vehicle") : t("fleet.addVehicle")}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label>{t("fleet.selectModel")} *</Label>
                <Select
                  value={vehicleForm.car_model_id}
                  onValueChange={(value) =>
                    setVehicleForm({ ...vehicleForm, car_model_id: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("fleet.selectModel")} />
                  </SelectTrigger>
                  <SelectContent>
                    {carModels.map((model) => (
                      <SelectItem key={model.id} value={model.id}>
                        {model.brand} {model.model} ({model.year})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("fleet.licensePlate")} *</Label>
                  <Input
                    value={vehicleForm.license_plate}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, license_plate: e.target.value })
                    }
                    placeholder="e.g., ABC-1234"
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("fleet.color")}</Label>
                  <Input
                    value={vehicleForm.color}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, color: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("fleet.vin")}</Label>
                  <Input
                    value={vehicleForm.vin}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, vin: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("fleet.mileage")} (km)</Label>
                  <Input
                    type="number"
                    value={vehicleForm.mileage || ""}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, mileage: e.target.value ? parseInt(e.target.value) : 0 })
                    }
                    placeholder="e.g., 15000"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("common.status")}</Label>
                <Select
                  value={vehicleForm.status}
                  onValueChange={(value) => {
                    const newStatus = value as VehicleStatus;
                    const updates: any = { status: newStatus };
                    if (newStatus === "maintenance" || newStatus === "reserved") {
                      if (!vehicleForm.status_start_date) {
                        updates.status_start_date = format(new Date(), "yyyy-MM-dd");
                      }
                    } else {
                      updates.status_start_date = null;
                      updates.status_end_date = null;
                      updates.status_notes = null;
                    }
                    setVehicleForm({ ...vehicleForm, ...updates });
                    setStatusConflictConfirmed(false);
                    setStatusConflictWarning(null);
                    setRentedBlockMessage(null);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">{t("fleet.status.available")}</SelectItem>
                    <SelectItem value="rented">{t("fleet.status.rented")}</SelectItem>
                    <SelectItem value="maintenance">{t("fleet.status.maintenance")}</SelectItem>
                    <SelectItem value="reserved">{t("fleet.status.reserved")}</SelectItem>
                    <SelectItem value="sold">{t("fleet.status.sold")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {/* Status Date Range - only for maintenance/reserved */}
              {(vehicleForm.status === "maintenance" || vehicleForm.status === "reserved") && (
                <div className="space-y-3 rounded-lg border bg-muted/50 p-3">
                  <p className="text-sm font-medium">
                    {vehicleForm.status === "maintenance" ? "🔧 Maintenance Period" : "🔒 Reserved Period"}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Start Date</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="outline" className={cn("w-full justify-start text-left font-normal text-sm h-9", !vehicleForm.status_start_date && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                            {vehicleForm.status_start_date ? format(parseISO(vehicleForm.status_start_date), "MMM d, yyyy") : "Today"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={vehicleForm.status_start_date ? parseISO(vehicleForm.status_start_date) : new Date()}
                            onSelect={(date) => {
                              if (date) {
                                setVehicleForm({ ...vehicleForm, status_start_date: format(date, "yyyy-MM-dd") });
                              }
                            }}
                            className="pointer-events-auto"
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">End Date <span className="text-muted-foreground">(optional)</span></Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="outline" className={cn("w-full justify-start text-left font-normal text-sm h-9", !vehicleForm.status_end_date && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                            {vehicleForm.status_end_date ? format(parseISO(vehicleForm.status_end_date), "MMM d, yyyy") : "No end date"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={vehicleForm.status_end_date ? parseISO(vehicleForm.status_end_date) : undefined}
                            onSelect={(date) => {
                              if (date) {
                                setVehicleForm({ ...vehicleForm, status_end_date: format(date, "yyyy-MM-dd") });
                              }
                            }}
                            disabled={(date) => vehicleForm.status_start_date ? date < parseISO(vehicleForm.status_start_date) : false}
                            className="pointer-events-auto"
                          />
                        </PopoverContent>
                      </Popover>
                      {vehicleForm.status_end_date && (
                        <button
                          type="button"
                          className="text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => setVehicleForm({ ...vehicleForm, status_end_date: null })}
                        >
                          Clear end date
                        </button>
                      )}
                    </div>
                  </div>
                  {/* Validation: end < start */}
                  {vehicleForm.status_end_date && vehicleForm.status_start_date && vehicleForm.status_end_date < vehicleForm.status_start_date && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" /> End date must be on or after start date
                    </p>
                  )}
                  {/* Warning: end date in the past */}
                  {vehicleForm.status_end_date && isBefore(parseISO(vehicleForm.status_end_date), new Date()) && !isToday(parseISO(vehicleForm.status_end_date)) && (
                    <p className="text-xs text-warning flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> End date is in the past — vehicle will be marked available immediately.
                    </p>
                  )}
                  <div className="space-y-1">
                    <Label className="text-xs">Notes <span className="text-muted-foreground">(optional, max 200 chars)</span></Label>
                    <Input
                      value={vehicleForm.status_notes || ""}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, status_notes: e.target.value.slice(0, 200) || null })}
                      placeholder="e.g., Engine repair at dealer"
                      maxLength={200}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Leave end date blank if the duration is unknown.
                  </p>
                </div>
              )}
              {/* Rented block error */}
              {rentedBlockMessage && (
                <div className="rounded-lg border border-destructive bg-destructive/10 p-3">
                  <p className="text-sm text-destructive">{rentedBlockMessage}</p>
                </div>
              )}
              {vehicleForm.status === "sold" && !editingVehicle && (
                <p className="text-sm text-muted-foreground">{t("fleet.soldAmountHint", "Sale price will be set in the sale wizard after saving.")}</p>
              )}
              <div className="space-y-2">
                <Label>{t("common.notes")}</Label>
                <Textarea
                  value={vehicleForm.notes}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, notes: e.target.value })
                  }
                />
              </div>

              <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
                <Checkbox
                  id="hidden_from_website"
                  checked={vehicleForm.hidden_from_website}
                  onCheckedChange={(checked) =>
                    setVehicleForm({ ...vehicleForm, hidden_from_website: checked === true })
                  }
                />
                <div className="space-y-1 leading-none">
                  <Label htmlFor="hidden_from_website" className="cursor-pointer">
                    Hide from website
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    When enabled, this vehicle will not appear on the public booking site and won't be auto-assigned for online reservations.
                  </p>
                </div>
              </div>

              {/* Financial & Asset Section */}
              <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
                <p className="text-sm font-semibold">💰 Financial & Asset</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Purchase price</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={vehicleForm.purchase_price ?? ""}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, purchase_price: e.target.value ? parseFloat(e.target.value) : null })}
                      placeholder="e.g., 18500"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Purchase date</Label>
                    <Input
                      type="date"
                      value={vehicleForm.purchase_date ?? ""}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, purchase_date: e.target.value || null })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Residual value</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={vehicleForm.residual_value ?? ""}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, residual_value: e.target.value ? parseFloat(e.target.value) : null })}
                      placeholder="e.g., 4000"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Depreciation period (years)</Label>
                    <Input
                      type="number"
                      value={vehicleForm.depreciation_years ?? ""}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, depreciation_years: e.target.value ? parseInt(e.target.value) : null })}
                      placeholder="e.g., 5"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Planned sell date</Label>
                    <Input
                      type="date"
                      value={vehicleForm.planned_sell_date ?? ""}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, planned_sell_date: e.target.value || null })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Sell threshold mileage (km)</Label>
                    <Input
                      type="number"
                      value={vehicleForm.sell_threshold_mileage ?? ""}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, sell_threshold_mileage: e.target.value ? parseInt(e.target.value) : null })}
                      placeholder="e.g., 150000"
                    />
                  </div>
                  <div className="space-y-1 col-span-2">
                    <Label className="text-xs">Sell threshold maintenance (% of purchase price)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={vehicleForm.sell_threshold_maintenance_pct ?? ""}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, sell_threshold_maintenance_pct: e.target.value ? parseFloat(e.target.value) : null })}
                      placeholder="e.g., 30"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  These thresholds drive the daily sell-signal evaluator. Leave blank to disable a check.
                </p>
              </div>
              <Button onClick={handleCreateVehicle} disabled={createVehicle.isPending || updateVehicle.isPending || !!rentedBlockMessage}>
                {editingVehicle ? t("common.update") : t("fleet.addVehicle")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Conflict confirmation dialog */}
        <AlertDialog open={!!statusConflictWarning} onOpenChange={(open) => { if (!open) setStatusConflictWarning(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Overlapping Bookings</AlertDialogTitle>
              <AlertDialogDescription className="whitespace-pre-line">
                {statusConflictWarning}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => {
                setStatusConflictConfirmed(true);
                setStatusConflictWarning(null);
                // Re-trigger save
                setTimeout(() => {
                  handleCreateVehicle();
                }, 0);
              }}>
                Continue Anyway
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </PageHeader>

      <Tabs defaultValue="models" className="space-y-4">
        <TabsList>
          <TabsTrigger value="models">{t("fleet.carModels")} ({carModels.length})</TabsTrigger>
          <TabsTrigger value="vehicles">{t("fleet.vehicles")} ({vehicles.length})</TabsTrigger>
          <TabsTrigger value="calendar" className="gap-1.5">
            <CalendarDays className="h-4 w-4" />
            {t("calendar.calendarView")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="models">
          {modelsLoading ? (
            <div className="flex h-48 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
            </div>
          ) : carModels.length === 0 ? (
            <Card>
              <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
                {t("fleet.noVehicles")}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {carModels.map((model) => (
                <Card key={model.id} className="card-hover">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">
                          {model.brand} {model.model}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground">
                          {model.year} • {model.category || "-"}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditModel(model)}
                          title={t("fleet.editCarModel")}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteModel(model.id)}
                          title={t("common.delete")}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4 text-sm">
                      <div className="flex items-center gap-1">
                        <Car className="h-4 w-4 text-muted-foreground" />
                        <span>
                          {getVehicleCount(model.id)} {t("common.vehicles")}
                        </span>
                      </div>
                      <StatusBadge variant="available">
                        {getAvailableCount(model.id)} {t("common.available")}
                      </StatusBadge>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-2xl font-bold">{formatCurrency(model.daily_rate)}</span>
                      <span className="text-muted-foreground">/{t("common.day")}</span>
                    </div>
                    <div className="mt-2 flex gap-2 text-xs text-muted-foreground">
                      <span>{model.seats} {t("fleet.seats")}</span>
                      <span>•</span>
                      <span className="capitalize">{model.transmission}</span>
                      <span>•</span>
                      <span className="capitalize">{model.fuel_type}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="vehicles" className="space-y-4">
          <TableFilters
            filters={vehicleFilters}
            data={vehicles}
            onFilteredDataChange={handleFilteredVehiclesChange}
          />
          <DataTable
            columns={vehicleColumns}
            data={filteredVehicles}
            onRowClick={(row) => setSelectedVehicle(row)}
            emptyMessage={t("fleet.noMatchingVehicles")}
            isLoading={vehiclesLoading}
          />
        </TabsContent>
        <TabsContent value="calendar">
          <FleetCalendarView
            vehicles={vehicles}
            reservations={reservations}
            onVehicleClick={(vehicle) => setSelectedVehicle(vehicle)}
          />
        </TabsContent>
      </Tabs>
      {/* Vehicle Return Inspection Dialog */}
      {inspectionVehicle && (
        <VehicleReturnInspection
          vehicle={inspectionVehicle}
          open={!!inspectionVehicle}
          onOpenChange={(open) => {
            if (!open) setInspectionVehicle(null);
          }}
        />
      )}

      {/* Vehicle Details Dialog */}
      <VehicleDetailsDialog
        vehicle={selectedVehicle}
        open={!!selectedVehicle}
        onOpenChange={(open) => {
          if (!open) setSelectedVehicle(null);
        }}
      />

      <ExportExpensesDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        currencyCode={currencyCode}
      />

      {/* Vehicle Sale Wizard */}
      <VehicleSaleWizardDialog
        vehicle={saleWizardVehicle}
        open={!!saleWizardVehicle}
        onOpenChange={(open) => {
          if (!open) {
            setSaleWizardVehicle(null);
            setSaleWizardAmount(null);
          }
        }}
        prefillAmount={saleWizardAmount}
        onComplete={() => {
          setSaleWizardVehicle(null);
          setSaleWizardAmount(null);
          setEditingVehicle(null);
          setVehicleForm({
            car_model_id: "",
            license_plate: "",
            color: "",
            vin: "",
            mileage: 0,
            status: "available",
            notes: "",
            sold_amount: null,
            status_start_date: null,
            status_end_date: null,
            status_notes: null,
            purchase_price: null,
            purchase_date: null,
            residual_value: null,
            depreciation_years: null,
            planned_sell_date: null,
            sell_threshold_mileage: null,
            sell_threshold_maintenance_pct: null,
        hidden_from_website: false,
          });
        }}
      />
    </AppLayout>
  );
};

export default Fleet;
