import { useState, useRef, useCallback } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
import { useBusinessSettings } from "@/hooks/use-settings";
import { checkMaintenanceStatus } from "@/hooks/use-maintenance";
import { VehicleReturnInspection } from "@/components/fleet/VehicleReturnInspection";
import { VehicleDetailsDialog } from "@/components/fleet/VehicleDetailsDialog";
import { useCurrency } from "@/hooks/use-currency";
import { Plus, Car, Trash2, Edit, ClipboardCheck, AlertTriangle, Eye, Upload, X, Image, Wrench, AlertCircle, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

// Filter configuration for vehicles
const vehicleFilters: FilterConfig[] = [
  {
    id: "search",
    label: "Search",
    type: "search",
    placeholder: "Search vehicles, plates, models...",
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
    label: "Status",
    type: "select",
    options: [
      { label: "Available", value: "available" },
      { label: "Rented", value: "rented" },
      { label: "Reserved", value: "reserved" },
      { label: "Maintenance", value: "maintenance" },
    ],
  },
];

const Fleet = () => {
  const { data: carModels = [], isLoading: modelsLoading } = useCarModels();
  const { data: vehicles = [], isLoading: vehiclesLoading } = useVehicles();
  const { data: settings = [] } = useBusinessSettings();
  const { format: formatCurrency } = useCurrency();
  const createCarModel = useCreateCarModel();
  const updateCarModel = useUpdateCarModel();
  const deleteCarModel = useDeleteCarModel();
  const createVehicle = useCreateVehicle();
  const updateVehicle = useUpdateVehicle();
  const deleteVehicle = useDeleteVehicle();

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
    transmission: "automatic",
    fuel_type: "petrol",
    daily_rate: 0,
    weekly_rate: 0,
    monthly_rate: 0,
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
  });

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast.error("Please select an image file");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Image must be less than 5MB");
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
      toast.error("Failed to upload image");
      return null;
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCreateModel = async () => {
    if (!modelForm.brand || !modelForm.model || modelForm.daily_rate <= 0) {
      toast.error("Please fill in brand, model, and daily rate");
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
        toast.success("Car model updated successfully");
      } else {
        await createCarModel.mutateAsync({
          ...modelForm,
          image_url: imageUrl,
        });
        toast.success("Car model created successfully");
      }
      
      closeModelDialog();
    } catch (error) {
      toast.error(editingModel ? "Failed to update car model" : "Failed to create car model");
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
      transmission: "automatic",
      fuel_type: "petrol",
      daily_rate: 0,
      weekly_rate: 0,
      monthly_rate: 0,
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
      transmission: model.transmission || "automatic",
      fuel_type: model.fuel_type || "petrol",
      daily_rate: model.daily_rate,
      weekly_rate: model.weekly_rate || 0,
      monthly_rate: model.monthly_rate || 0,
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
      toast.error("Please select a car model and enter license plate");
      return;
    }

    try {
      if (editingVehicle) {
        await updateVehicle.mutateAsync({
          id: editingVehicle,
          ...vehicleForm,
        });
        toast.success("Vehicle updated successfully");
      } else {
        await createVehicle.mutateAsync({
          ...vehicleForm,
          insurance_expiry: null,
          registration_expiry: null,
          last_maintenance_km: 0,
        });
        toast.success("Vehicle created successfully");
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
      });
    } catch (error) {
      toast.error("Failed to save vehicle");
    }
  };

  const handleDeleteModel = async (id: string) => {
    if (!confirm("Delete this car model? All associated vehicles will be deleted.")) return;
    try {
      await deleteCarModel.mutateAsync(id);
      toast.success("Car model deleted");
    } catch (error) {
      toast.error("Failed to delete car model");
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    if (!confirm("Delete this vehicle?")) return;
    try {
      await deleteVehicle.mutateAsync(id);
      toast.success("Vehicle deleted");
    } catch (error) {
      toast.error("Failed to delete vehicle");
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
    });
    setVehicleDialogOpen(true);
  };

  const vehicleColumns = [
    {
      header: "License Plate",
      accessorKey: "license_plate" as const,
      className: "font-medium",
      sortable: true,
    },
    {
      header: "Model",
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
      header: "Color",
      accessorKey: "color" as const,
      sortable: true,
    },
    {
      header: "Mileage",
      accessorKey: "mileage" as const,
      cell: (row: typeof vehicles[0]) =>
        row.mileage ? `${row.mileage.toLocaleString()} km` : "-",
      sortable: true,
    },
    {
      header: "Maintenance",
      cell: (row: typeof vehicles[0]) => {
        const status = getVehicleMaintenanceStatus(row);
        
        if (status.needsMaintenance) {
          return (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5 text-destructive">
                    <AlertCircle className="h-4 w-4" />
                    <span className="text-xs font-medium">Overdue</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Maintenance overdue by {Math.abs(status.kmRemaining).toLocaleString()} km</p>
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
                    <span className="text-xs font-medium">Due Soon</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Maintenance due in {status.kmRemaining.toLocaleString()} km</p>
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
                  <span className="text-xs font-medium">OK</span>
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p>Next service in {status.kmRemaining.toLocaleString()} km</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      },
      sortable: false,
    },
    {
      header: "Status",
      accessorKey: "status" as const,
      cell: (row: typeof vehicles[0]) => (
        <StatusBadge variant={row.status}>{row.status}</StatusBadge>
      ),
      sortable: true,
    },
    {
      header: "Actions",
      cell: (row: typeof vehicles[0]) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            title="View Details"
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
            title="Return Inspection"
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
      <PageHeader title="Fleet Management" description="Manage your car models and vehicles">
        <Dialog open={modelDialogOpen} onOpenChange={(open) => {
          if (!open) closeModelDialog();
          else setModelDialogOpen(true);
        }}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <Plus className="mr-2 h-4 w-4" />
              Add Model
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingModel ? "Edit Car Model" : "Add New Car Model"}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Brand *</Label>
                  <Input
                    value={modelForm.brand}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, brand: e.target.value })
                    }
                    placeholder="e.g., Suzuki"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Model *</Label>
                  <Input
                    value={modelForm.model}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, model: e.target.value })
                    }
                    placeholder="e.g., Jimny"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>Year</Label>
                  <Input
                    type="number"
                    value={modelForm.year}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, year: parseInt(e.target.value) })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select
                    value={modelForm.category}
                    onValueChange={(value) =>
                      setModelForm({ ...modelForm, category: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compact">Compact</SelectItem>
                      <SelectItem value="sedan">Sedan</SelectItem>
                      <SelectItem value="suv">SUV</SelectItem>
                      <SelectItem value="van">Van</SelectItem>
                      <SelectItem value="luxury">Luxury</SelectItem>
                      <SelectItem value="sports">Sports</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Seats</Label>
                  <Input
                    type="number"
                    value={modelForm.seats}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, seats: parseInt(e.target.value) })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Transmission</Label>
                  <Select
                    value={modelForm.transmission}
                    onValueChange={(value) =>
                      setModelForm({ ...modelForm, transmission: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="automatic">Automatic</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Fuel Type</Label>
                  <Select
                    value={modelForm.fuel_type}
                    onValueChange={(value) =>
                      setModelForm({ ...modelForm, fuel_type: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="petrol">Petrol</SelectItem>
                      <SelectItem value="diesel">Diesel</SelectItem>
                      <SelectItem value="electric">Electric</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label>Daily Rate *</Label>
                  <Input
                    type="number"
                    value={modelForm.daily_rate}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, daily_rate: parseFloat(e.target.value) })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Weekly Rate</Label>
                  <Input
                    type="number"
                    value={modelForm.weekly_rate}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, weekly_rate: parseFloat(e.target.value) })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Monthly Rate</Label>
                  <Input
                    type="number"
                    value={modelForm.monthly_rate}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, monthly_rate: parseFloat(e.target.value) })
                    }
                  />
                </div>
              </div>
              
              {/* Image Upload Section */}
              <div className="space-y-2">
                <Label>Vehicle Image</Label>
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
                      <span className="text-xs text-muted-foreground">Add image</span>
                    </div>
                  )}
                  
                  <div className="flex-1 text-sm text-muted-foreground">
                    <p>Upload an image of this car model.</p>
                    <p className="text-xs mt-1">Max size: 5MB. Supported: JPG, PNG, WebP</p>
                  </div>
                </div>
              </div>
              <Button onClick={handleCreateModel} disabled={createCarModel.isPending || updateCarModel.isPending || uploadingImage}>
                {uploadingImage ? "Uploading Image..." : (createCarModel.isPending || updateCarModel.isPending) ? "Saving..." : editingModel ? "Update Car Model" : "Create Car Model"}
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
            });
          }
        }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Vehicle
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingVehicle ? "Edit Vehicle" : "Add New Vehicle"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label>Car Model *</Label>
                <Select
                  value={vehicleForm.car_model_id}
                  onValueChange={(value) =>
                    setVehicleForm({ ...vehicleForm, car_model_id: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a car model" />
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
                  <Label>License Plate *</Label>
                  <Input
                    value={vehicleForm.license_plate}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, license_plate: e.target.value })
                    }
                    placeholder="e.g., ABC-1234"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Color</Label>
                  <Input
                    value={vehicleForm.color}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, color: e.target.value })
                    }
                    placeholder="e.g., White"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>VIN</Label>
                  <Input
                    value={vehicleForm.vin}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, vin: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Mileage (km)</Label>
                  <Input
                    type="number"
                    value={vehicleForm.mileage}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, mileage: parseInt(e.target.value) })
                    }
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={vehicleForm.status}
                  onValueChange={(value) =>
                    setVehicleForm({ ...vehicleForm, status: value as VehicleStatus })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Available</SelectItem>
                    <SelectItem value="rented">Rented</SelectItem>
                    <SelectItem value="maintenance">Maintenance</SelectItem>
                    <SelectItem value="reserved">Reserved</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Notes</Label>
                <Textarea
                  value={vehicleForm.notes}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, notes: e.target.value })
                  }
                />
              </div>
              <Button onClick={handleCreateVehicle} disabled={createVehicle.isPending || updateVehicle.isPending}>
                {editingVehicle ? "Update Vehicle" : "Add Vehicle"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <Tabs defaultValue="models" className="space-y-4">
        <TabsList>
          <TabsTrigger value="models">Car Models ({carModels.length})</TabsTrigger>
          <TabsTrigger value="vehicles">All Vehicles ({vehicles.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="models">
          {modelsLoading ? (
            <div className="flex h-48 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
            </div>
          ) : carModels.length === 0 ? (
            <Card>
              <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
                No car models yet. Add your first car model to get started.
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
                          {model.year} • {model.category || "Uncategorized"}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditModel(model)}
                          title="Edit model"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteModel(model.id)}
                          title="Delete model"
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
                          {getVehicleCount(model.id)} vehicles
                        </span>
                      </div>
                      <StatusBadge variant="available">
                        {getAvailableCount(model.id)} available
                      </StatusBadge>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-2xl font-bold">{formatCurrency(model.daily_rate)}</span>
                      <span className="text-muted-foreground">/day</span>
                    </div>
                    <div className="mt-2 flex gap-2 text-xs text-muted-foreground">
                      <span>{model.seats} seats</span>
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
            emptyMessage="No vehicles match your filters."
            isLoading={vehiclesLoading}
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
    </AppLayout>
  );
};

export default Fleet;
