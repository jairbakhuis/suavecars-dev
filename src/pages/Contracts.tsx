import { useState, useCallback } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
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
import {
  useContracts,
  useCreateContract,
  useUpdateContract,
  useDeleteContract,
} from "@/hooks/use-contracts";
import { useReservations } from "@/hooks/use-reservations";
import { SignaturePad } from "@/components/contracts/SignaturePad";
import { Plus, Trash2, Edit, FileText, Pen, Check } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

// Filter configuration for contracts
const contractFilters: FilterConfig[] = [
  {
    id: "search",
    label: "Search",
    type: "search",
    placeholder: "Search contracts, clients, vehicles...",
    searchFields: [
      "contract_number",
      "reservations.reservation_number",
      "reservations.clients.first_name",
      "reservations.clients.last_name",
      "reservations.vehicles.car_models.brand",
      "reservations.vehicles.car_models.model",
    ],
  },
];

const Contracts = () => {
  const { data: contracts = [], isLoading } = useContracts();
  const { data: reservations = [] } = useReservations();
  const createContract = useCreateContract();
  const updateContract = useUpdateContract();
  const deleteContract = useDeleteContract();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [signatureContractId, setSignatureContractId] = useState<string | null>(null);
  const [filteredContracts, setFilteredContracts] = useState<typeof contracts>([]);

  // Callback for filtered contracts
  const handleFilteredContractsChange = useCallback((data: typeof contracts) => {
    setFilteredContracts(data);
  }, []);

  const [form, setForm] = useState({
    reservation_id: "",
    start_mileage: 0,
    fuel_level_start: "",
    insurance_type: "",
    notes: "",
  });

  // Get reservations that don't have a contract yet
  const availableReservations = reservations.filter(
    (r) =>
      !contracts.some((c) => c.reservation_id === r.id) ||
      (editingId && contracts.find((c) => c.id === editingId)?.reservation_id === r.id)
  );

  const handleSubmit = async () => {
    if (!form.reservation_id) {
      toast.error("Please select a reservation");
      return;
    }

    try {
      if (editingId) {
        await updateContract.mutateAsync({
          id: editingId,
          start_mileage: form.start_mileage || null,
          fuel_level_start: form.fuel_level_start || null,
          insurance_type: form.insurance_type || null,
          notes: form.notes || null,
        });
        toast.success("Contract updated");
      } else {
        await createContract.mutateAsync({
          reservation_id: form.reservation_id,
          signed_at: null,
          start_mileage: form.start_mileage || null,
          end_mileage: null,
          fuel_level_start: form.fuel_level_start || null,
          fuel_level_end: null,
          additional_drivers: null,
          insurance_type: form.insurance_type || null,
          terms_accepted: false,
          signature_url: null,
          signed_document_url: null,
          document_locked_at: null,
          pickup_document_url: null,
          return_document_url: null,
          notes: form.notes || null,
        });
        toast.success("Contract created");
      }
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error("Failed to save contract");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      reservation_id: "",
      start_mileage: 0,
      fuel_level_start: "",
      insurance_type: "",
      notes: "",
    });
  };

  const openEdit = (contract: typeof contracts[0]) => {
    setEditingId(contract.id);
    setForm({
      reservation_id: contract.reservation_id,
      start_mileage: contract.start_mileage || 0,
      fuel_level_start: contract.fuel_level_start || "",
      insurance_type: contract.insurance_type || "",
      notes: contract.notes || "",
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this contract?")) return;
    try {
      await deleteContract.mutateAsync(id);
      toast.success("Contract deleted");
    } catch (error) {
      toast.error("Failed to delete contract");
    }
  };

  const handleSignatureSave = async (signatureUrl: string) => {
    if (!signatureContractId) return;
    try {
      await updateContract.mutateAsync({
        id: signatureContractId,
        signature_url: signatureUrl,
        signed_at: new Date().toISOString(),
        terms_accepted: true,
      });
      toast.success("Contract signed successfully");
      setSignatureContractId(null);
    } catch (error) {
      toast.error("Failed to save signature");
    }
  };

  const columns = [
    {
      header: "Contract #",
      accessorKey: "contract_number" as const,
      cell: (row: typeof contracts[0]) => (
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{row.contract_number}</span>
        </div>
      ),
      sortable: true,
    },
    {
      header: "Reservation",
      cell: (row: typeof contracts[0]) =>
        row.reservations?.reservation_number || "-",
      sortable: true,
      sortFn: (a: typeof contracts[0], b: typeof contracts[0]) => {
        const aNum = a.reservations?.reservation_number || "";
        const bNum = b.reservations?.reservation_number || "";
        return aNum.localeCompare(bNum);
      },
    },
    {
      header: "Client",
      cell: (row: typeof contracts[0]) =>
        row.reservations?.clients
          ? `${row.reservations.clients.first_name} ${row.reservations.clients.last_name}`
          : "-",
      sortable: true,
      sortFn: (a: typeof contracts[0], b: typeof contracts[0]) => {
        const aClient = a.reservations?.clients
          ? `${a.reservations.clients.first_name} ${a.reservations.clients.last_name}`
          : "";
        const bClient = b.reservations?.clients
          ? `${b.reservations.clients.first_name} ${b.reservations.clients.last_name}`
          : "";
        return aClient.localeCompare(bClient);
      },
    },
    {
      header: "Vehicle",
      cell: (row: typeof contracts[0]) =>
        row.reservations?.vehicles?.car_models
          ? `${row.reservations.vehicles.car_models.brand} ${row.reservations.vehicles.car_models.model}`
          : "-",
      sortable: true,
      sortFn: (a: typeof contracts[0], b: typeof contracts[0]) => {
        const aVehicle = a.reservations?.vehicles?.car_models
          ? `${a.reservations.vehicles.car_models.brand} ${a.reservations.vehicles.car_models.model}`
          : "";
        const bVehicle = b.reservations?.vehicles?.car_models
          ? `${b.reservations.vehicles.car_models.brand} ${b.reservations.vehicles.car_models.model}`
          : "";
        return aVehicle.localeCompare(bVehicle);
      },
    },
    {
      header: "Insurance",
      accessorKey: "insurance_type" as const,
      cell: (row: typeof contracts[0]) => row.insurance_type || "-",
      sortable: true,
    },
    {
      header: "Signed",
      cell: (row: typeof contracts[0]) => (
        <StatusBadge variant={row.signed_at ? "completed" : "pending"}>
          {row.signed_at ? "Signed" : "Pending"}
        </StatusBadge>
      ),
      sortable: true,
      sortFn: (a: typeof contracts[0], b: typeof contracts[0]) => {
        const aSigned = a.signed_at ? 1 : 0;
        const bSigned = b.signed_at ? 1 : 0;
        return aSigned - bSigned;
      },
    },
    {
      header: "Actions",
      cell: (row: typeof contracts[0]) => (
        <div className="flex gap-2">
          {!row.signed_at && (
            <Button
              variant="ghost"
              size="icon"
              title="Sign Contract"
              onClick={(e) => {
                e.stopPropagation();
                setSignatureContractId(row.id);
              }}
            >
              <Pen className="h-4 w-4 text-accent" />
            </Button>
          )}
          {row.signed_at && row.signature_url && (
            <Button
              variant="ghost"
              size="icon"
              title="View Signature"
              onClick={(e) => {
                e.stopPropagation();
                window.open(row.signature_url, "_blank");
              }}
            >
              <Check className="h-4 w-4 text-green-500" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              openEdit(row);
            }}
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
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
      sortable: false,
    },
  ];

  return (
    <AppLayout>
      <PageHeader title="Contracts" description="Manage rental contracts">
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
              New Contract
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingId ? "Edit Contract" : "Create New Contract"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label>Reservation *</Label>
                <Select
                  value={form.reservation_id}
                  onValueChange={(value) =>
                    setForm({ ...form, reservation_id: value })
                  }
                  disabled={!!editingId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select reservation" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableReservations.map((res) => (
                      <SelectItem key={res.id} value={res.id}>
                        {res.reservation_number} -{" "}
                        {res.clients
                          ? `${res.clients.first_name} ${res.clients.last_name}`
                          : "Unknown"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Start Mileage</Label>
                  <Input
                    type="number"
                    value={form.start_mileage}
                    onChange={(e) =>
                      setForm({ ...form, start_mileage: parseInt(e.target.value) })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Fuel Level (Start)</Label>
                  <Select
                    value={form.fuel_level_start}
                    onValueChange={(value) =>
                      setForm({ ...form, fuel_level_start: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="full">Full</SelectItem>
                      <SelectItem value="3/4">3/4</SelectItem>
                      <SelectItem value="1/2">1/2</SelectItem>
                      <SelectItem value="1/4">1/4</SelectItem>
                      <SelectItem value="empty">Empty</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Insurance Type</Label>
                <Select
                  value={form.insurance_type}
                  onValueChange={(value) =>
                    setForm({ ...form, insurance_type: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select insurance" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="basic">Basic</SelectItem>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="premium">Premium</SelectItem>
                    <SelectItem value="full">Full Coverage</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Notes</Label>
                <Textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <Button
                onClick={handleSubmit}
                disabled={createContract.isPending || updateContract.isPending}
              >
                {editingId ? "Update Contract" : "Create Contract"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <div className="space-y-4">
        <TableFilters
          filters={contractFilters}
          data={contracts}
          onFilteredDataChange={handleFilteredContractsChange}
        />
        <DataTable
          columns={columns}
          data={filteredContracts}
          emptyMessage="No contracts match your search."
          isLoading={isLoading}
        />
      </div>

      {/* Signature Pad Dialog */}
      {signatureContractId && (
        <SignaturePad
          open={!!signatureContractId}
          onOpenChange={(open) => {
            if (!open) setSignatureContractId(null);
          }}
          onSave={handleSignatureSave}
          contractId={signatureContractId}
        />
      )}
    </AppLayout>
  );
};

export default Contracts;
