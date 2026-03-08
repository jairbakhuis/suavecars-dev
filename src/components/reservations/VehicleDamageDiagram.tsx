import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Trash2, Edit2, Upload, X, Car, Armchair, Plus, AlertTriangle, Clock } from "lucide-react";
import { uploadInspectionPhoto } from "@/hooks/use-vehicle-inspections";
import { toast } from "sonner";
import vehicleDiagramImage from "@/assets/vehicle-damage-diagram.png";

export type DamageSeverity = "minor" | "moderate" | "severe";
export type DamageLocation = "exterior" | "interior";

export interface DamageMarker {
  id: number;
  x: number;
  y: number;
  damage_type: string;
  severity: DamageSeverity;
  description: string;
  location: DamageLocation;
  images?: string[];
  repair_cost?: number;
}

// Existing damage from DB - displayed as read-only reference
export interface ExistingDamage {
  id: string;
  damage_type: string;
  severity: DamageSeverity;
  description: string;
  location_on_vehicle: string | null;
  marker_x: number | null;
  marker_y: number | null;
  reported_at: string;
  images?: string[] | null;
}

interface VehicleDamageDiagramProps {
  markers: DamageMarker[];
  onMarkersChange: (markers: DamageMarker[]) => void;
  readOnly?: boolean;
  reservationId?: string;
  existingDamages?: ExistingDamage[];
}

const EXTERIOR_DAMAGE_TYPES = [
  { value: "scratch", label: "Scratch" },
  { value: "dent", label: "Dent" },
  { value: "crack", label: "Crack" },
  { value: "broken_part", label: "Broken Part" },
  { value: "chip", label: "Chip" },
  { value: "other", label: "Other" },
];

const INTERIOR_DAMAGE_TYPES = [
  { value: "stain", label: "Stain" },
  { value: "tear", label: "Tear" },
  { value: "burn", label: "Burn" },
  { value: "scratch", label: "Scratch" },
  { value: "broken_part", label: "Broken Part" },
  { value: "odor", label: "Odor" },
  { value: "missing_item", label: "Missing Item" },
  { value: "other", label: "Other" },
];

export function VehicleDamageDiagram({
  markers,
  onMarkersChange,
  readOnly = false,
  reservationId,
  existingDamages = [],
}: VehicleDamageDiagramProps) {
  const [pendingMarker, setPendingMarker] = useState<{ x: number; y: number; location: DamageLocation } | null>(null);
  const [editingMarker, setEditingMarker] = useState<DamageMarker | null>(null);
  const [activeTab, setActiveTab] = useState<DamageLocation>("exterior");
  const [formData, setFormData] = useState({
    damage_type: "",
    severity: "minor" as DamageSeverity,
    description: "",
    images: [] as string[],
    repair_cost: 0,
  });
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const exteriorMarkers = markers.filter((m) => m.location === "exterior");
  const interiorMarkers = markers.filter((m) => m.location === "interior");

  // Split existing damages into exterior and interior
  // A damage is interior if its location starts with "Interior" OR if it has no marker coords AND no location text
  const isInteriorDamage = (d: ExistingDamage) => {
    if (d.location_on_vehicle?.startsWith("Interior")) return true;
    // If it has diagram coordinates, it's exterior
    if (d.marker_x !== null && d.marker_y !== null) return false;
    // If it has a named location that's not interior, it's exterior
    if (d.location_on_vehicle && !d.location_on_vehicle.startsWith("Interior")) return false;
    // No location info and no coords — treat as exterior (unknown)
    return false;
  };
  const existingExteriorDamages = existingDamages.filter((d) => !isInteriorDamage(d));
  const existingInteriorDamages = existingDamages.filter((d) => isInteriorDamage(d));

  const handleDiagramClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (readOnly) return;
    
    const container = e.currentTarget;
    const rect = container.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    setPendingMarker({ x, y, location: "exterior" });
    setFormData({ damage_type: "", severity: "minor", description: "", images: [], repair_cost: 0 });
  };

  const handleAddInteriorDamage = () => {
    if (readOnly) return;
    // For interior, use center position (not visible on diagram anyway)
    setPendingMarker({ x: 50, y: 50, location: "interior" });
    setFormData({ damage_type: "", severity: "minor", description: "", images: [], repair_cost: 0 });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadInspectionPhoto(file, reservationId || "damage");
        uploadedUrls.push(url);
      }
      setFormData({ ...formData, images: [...formData.images, ...uploadedUrls] });
      toast.success(`${uploadedUrls.length} photo(s) uploaded`);
    } catch (error) {
      toast.error("Failed to upload photos");
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = (index: number) => {
    setFormData({
      ...formData,
      images: formData.images.filter((_, i) => i !== index),
    });
  };

  const handleSaveMarker = () => {
    if (!formData.damage_type) return;

    if (editingMarker) {
      // Update existing marker
      const updated = markers.map((m) =>
        m.id === editingMarker.id
          ? { ...m, ...formData, location: editingMarker.location }
          : m
      );
      onMarkersChange(updated);
      setEditingMarker(null);
    } else if (pendingMarker) {
      // Create new marker
      const newMarker: DamageMarker = {
        id: Date.now(),
        x: pendingMarker.x,
        y: pendingMarker.y,
        location: pendingMarker.location,
        ...formData,
      };
      onMarkersChange([...markers, newMarker]);
      setPendingMarker(null);
    }
    setFormData({ damage_type: "", severity: "minor", description: "", images: [], repair_cost: 0 });
  };

  const handleEditMarker = (marker: DamageMarker) => {
    setEditingMarker(marker);
    setFormData({
      damage_type: marker.damage_type,
      severity: marker.severity,
      description: marker.description,
      images: marker.images || [],
      repair_cost: marker.repair_cost || 0,
    });
  };

  const handleDeleteMarker = (id: number) => {
    onMarkersChange(markers.filter((m) => m.id !== id));
    setEditingMarker(null);
  };

  const closeDialog = () => {
    setPendingMarker(null);
    setEditingMarker(null);
    setFormData({ damage_type: "", severity: "minor", description: "", images: [], repair_cost: 0 });
  };

  const currentLocation = editingMarker?.location || pendingMarker?.location || "exterior";
  const damageTypes = currentLocation === "interior" ? INTERIOR_DAMAGE_TYPES : EXTERIOR_DAMAGE_TYPES;

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DamageLocation)}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="exterior" className="flex items-center gap-2">
            <Car className="h-4 w-4" />
            Exterior ({existingExteriorDamages.length + exteriorMarkers.length})
          </TabsTrigger>
          <TabsTrigger value="interior" className="flex items-center gap-2">
            <Armchair className="h-4 w-4" />
            Interior ({existingInteriorDamages.length + interiorMarkers.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="exterior" className="mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Vehicle Diagram */}
            <div className="lg:col-span-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {readOnly 
                      ? "Exterior damage locations" 
                      : "Click on the diagram to mark exterior damage locations"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div 
                    className="relative bg-white rounded-lg cursor-crosshair"
                    onClick={handleDiagramClick}
                  >
                    <img
                      src={vehicleDiagramImage}
                      alt="Vehicle damage diagram"
                      className="w-full h-auto"
                      draggable={false}
                    />
                    
                    {/* EXISTING DAMAGES - amber/orange markers with "E" prefix */}
                    {existingExteriorDamages.map((damage, index) => (
                      <div
                        key={damage.id}
                        className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full bg-amber-500 text-white flex items-center justify-center text-xs font-bold shadow-md border-2 border-amber-600"
                        style={{
                          left: `${damage.marker_x}%`,
                          top: `${damage.marker_y}%`,
                        }}
                        title={`Existing: ${damage.damage_type.replace("_", " ")} (${damage.severity})`}
                      >
                        E{index + 1}
                      </div>
                    ))}

                    {/* NEW Damage Markers overlay - red markers */}
                    {exteriorMarkers.map((marker, index) => (
                      <div
                        key={marker.id}
                        className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center text-xs font-bold cursor-pointer hover:scale-110 transition-transform shadow-md"
                        style={{
                          left: `${marker.x}%`,
                          top: `${marker.y}%`,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!readOnly) handleEditMarker(marker);
                        }}
                      >
                        N{index + 1}
                      </div>
                    ))}

                    {/* Pending marker (not yet saved) */}
                    {pendingMarker && pendingMarker.location === "exterior" && (
                      <div
                        className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold opacity-70 shadow-md"
                        style={{
                          left: `${pendingMarker.x}%`,
                          top: `${pendingMarker.y}%`,
                        }}
                      >
                        ?
                      </div>
                    )}
                  </div>
                  
                  {/* Legend */}
                  <div className="flex gap-4 mt-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      <div className="w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px] font-bold">E</div>
                      <span className="text-muted-foreground">Existing damage</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-4 h-4 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center text-[10px] font-bold">N</div>
                      <span className="text-muted-foreground">New damage</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Exterior Damage Lists */}
            <div className="space-y-4">
              {/* Existing Damages Section */}
              {existingExteriorDamages.length > 0 && (
                <Card className="border-amber-200 bg-amber-50/30">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2 text-amber-700">
                      <AlertTriangle className="h-4 w-4" />
                      Pre-existing Damages ({existingExteriorDamages.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="max-h-[180px] pr-2">
                      <div className="space-y-2">
                        {existingExteriorDamages.map((damage, index) => (
                          <ExistingDamageListItem
                            key={damage.id}
                            damage={damage}
                            index={index}
                          />
                        ))}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              )}
              
              {/* New Damages Section */}
              <Card className="h-full">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    New Exterior Damages ({exteriorMarkers.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {exteriorMarkers.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      {readOnly 
                        ? "No new exterior damages recorded." 
                        : "No new exterior damages marked. Click on the diagram to add."}
                    </p>
                  ) : (
                    <ScrollArea className="max-h-[200px] pr-2">
                      <div className="space-y-2">
                        {exteriorMarkers.map((marker, index) => (
                          <DamageListItem
                            key={marker.id}
                            marker={marker}
                            index={index}
                            readOnly={readOnly}
                            onEdit={handleEditMarker}
                            onDelete={handleDeleteMarker}
                            prefix="N"
                          />
                        ))}
                      </div>
                    </ScrollArea>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="interior" className="mt-4">
          <div className="space-y-4">
            {/* Existing Interior Damages Section */}
            {existingInteriorDamages.length > 0 && (
              <Card className="border-amber-200 bg-amber-50/30">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2 text-amber-700">
                    <AlertTriangle className="h-4 w-4" />
                    Pre-existing Interior Damages ({existingInteriorDamages.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {existingInteriorDamages.map((damage, index) => (
                      <ExistingDamageListItem
                        key={damage.id}
                        damage={damage}
                        index={index}
                      />
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* New Interior Damages */}
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-sm">
                  New Interior Damages ({interiorMarkers.length})
                </CardTitle>
                {!readOnly && (
                  <Button size="sm" onClick={handleAddInteriorDamage}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Interior Damage
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {interiorMarkers.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Armchair className="mx-auto h-10 w-10 mb-3 opacity-50" />
                    <p>No new interior damages recorded.</p>
                    {!readOnly && (
                      <p className="text-sm mt-2">Click "Add Interior Damage" to report issues.</p>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {interiorMarkers.map((marker, index) => (
                      <DamageListItem
                        key={marker.id}
                        marker={marker}
                        index={index}
                        readOnly={readOnly}
                        onEdit={handleEditMarker}
                        onDelete={handleDeleteMarker}
                        showImages
                        prefix="N"
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Add/Edit Damage Dialog */}
      <Dialog open={!!(pendingMarker || editingMarker)} onOpenChange={() => closeDialog()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {currentLocation === "interior" ? (
                <Armchair className="h-5 w-5" />
              ) : (
                <Car className="h-5 w-5" />
              )}
              {editingMarker ? "Edit Damage" : `Add ${currentLocation === "interior" ? "Interior" : "Exterior"} Damage`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Damage Type *</Label>
              <Select
                value={formData.damage_type}
                onValueChange={(value) => setFormData({ ...formData, damage_type: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select damage type" />
                </SelectTrigger>
                <SelectContent>
                  {damageTypes.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Severity</Label>
              <Select
                value={formData.severity}
                onValueChange={(value) =>
                  setFormData({ ...formData, severity: value as DamageSeverity })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="minor">Minor</SelectItem>
                  <SelectItem value="moderate">Moderate</SelectItem>
                  <SelectItem value="severe">Severe</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe the damage..."
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label>Estimated Repair Cost ($)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.repair_cost || ""}
                onChange={(e) => setFormData({ ...formData, repair_cost: parseFloat(e.target.value) || 0 })}
                placeholder="Enter estimated cost..."
              />
            </div>

            {/* Photo Upload */}
            <div className="space-y-2">
              <Label>Photos</Label>
              <div className="border-2 border-dashed rounded-lg p-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handlePhotoUpload}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  <Upload className="mr-2 h-4 w-4" />
                  {uploading ? "Uploading..." : "Upload Photos"}
                </Button>
              </div>
              {formData.images.length > 0 && (
                <div className="grid grid-cols-4 gap-2 mt-2">
                  {formData.images.map((url, idx) => (
                    <div key={idx} className="relative group">
                      <img
                        src={url}
                        alt={`Photo ${idx + 1}`}
                        className="w-full h-14 object-cover rounded"
                      />
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2">
            {editingMarker && (
              <Button
                variant="destructive"
                onClick={() => handleDeleteMarker(editingMarker.id)}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </Button>
            )}
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveMarker}
              disabled={!formData.damage_type}
            >
              {editingMarker ? "Update" : "Add Damage"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Extracted component for damage list items
function DamageListItem({
  marker,
  index,
  readOnly,
  onEdit,
  onDelete,
  showImages,
  prefix = "",
}: {
  marker: DamageMarker;
  index: number;
  readOnly: boolean;
  onEdit: (marker: DamageMarker) => void;
  onDelete: (id: number) => void;
  showImages?: boolean;
  prefix?: string;
}) {
  return (
    <div className="flex items-start gap-2 p-2 rounded-lg border hover:bg-muted/50 transition-colors">
      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center text-xs font-bold">
        {prefix}{index + 1}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-sm capitalize">
            {marker.damage_type.replace("_", " ")}
          </span>
          <StatusBadge variant={marker.severity} className="text-xs">
            {marker.severity}
          </StatusBadge>
        </div>
        {marker.description && (
          <p className="text-xs text-muted-foreground truncate">
            {marker.description}
          </p>
        )}
        {showImages && marker.images && marker.images.length > 0 && (
          <div className="flex gap-1 mt-1">
            {marker.images.slice(0, 3).map((url, idx) => (
              <img
                key={idx}
                src={url}
                alt=""
                className="w-8 h-8 object-cover rounded"
              />
            ))}
            {marker.images.length > 3 && (
              <div className="w-8 h-8 rounded bg-muted flex items-center justify-center text-xs">
                +{marker.images.length - 3}
              </div>
            )}
          </div>
        )}
      </div>
      {!readOnly && (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => onEdit(marker)}
          >
            <Edit2 className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-destructive"
            onClick={() => onDelete(marker.id)}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      )}
    </div>
  );
}

// Component for displaying existing damages (read-only)
function ExistingDamageListItem({
  damage,
  index,
}: {
  damage: ExistingDamage;
  index: number;
}) {
  return (
    <div className="flex items-start gap-2 p-2 rounded-lg border border-amber-200 bg-amber-50/50">
      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center text-xs font-bold">
        E{index + 1}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-sm capitalize">
            {damage.damage_type.replace("_", " ")}
          </span>
          <StatusBadge variant={damage.severity} className="text-xs">
            {damage.severity}
          </StatusBadge>
        </div>
        {damage.description && (
          <p className="text-xs text-muted-foreground truncate">
            {damage.description}
          </p>
        )}
        <p className="text-xs text-amber-600 flex items-center gap-1 mt-0.5">
          <Clock className="h-3 w-3" />
          Reported: {new Date(damage.reported_at).toLocaleDateString()}
        </p>
      </div>
    </div>
  );
}
