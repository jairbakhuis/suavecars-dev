import { useState, useCallback } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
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
  useClients,
  useCreateClient,
  useDeleteClient,
  Client,
} from "@/hooks/use-clients";
import { ClientDetailsDialog } from "@/components/clients/ClientDetailsDialog";
import { Plus, Trash2, Edit, Phone, Mail } from "lucide-react";
import { toast } from "sonner";

// Filter configuration for clients
const clientFilters: FilterConfig[] = [
  {
    id: "search",
    label: "Search",
    type: "search",
    placeholder: "Search clients by name, email, phone...",
    searchFields: [
      "first_name",
      "last_name",
      "email",
      "phone",
      "city",
      "country",
      "driver_license_number",
    ],
  },
];

const Clients = () => {
  const { data: clients = [], isLoading } = useClients();
  const createClient = useCreateClient();
  const deleteClient = useDeleteClient();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [filteredClients, setFilteredClients] = useState<Client[]>([]);

  // Callback for filtered clients
  const handleFilteredClientsChange = useCallback((data: Client[]) => {
    setFilteredClients(data);
  }, []);

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    country: "",
    driver_license_number: "",
    notes: "",
  });

  const handleSubmit = async () => {
    if (!form.first_name || !form.last_name || !form.phone) {
      toast.error("Please fill in name and phone number");
      return;
    }

    try {
      await createClient.mutateAsync({
        ...form,
        id_type: null,
        id_number: null,
        driver_license_expiry: null,
        date_of_birth: null,
        communication_preference: "email",
      });
      toast.success("Client created");
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error("Failed to save client");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      first_name: "",
      last_name: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      country: "",
      driver_license_number: "",
      notes: "",
    });
  };

  const openClientDetails = (client: Client) => {
    setSelectedClient(client);
    setDetailsOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this client?")) return;
    try {
      await deleteClient.mutateAsync(id);
      toast.success("Client deleted");
    } catch (error) {
      toast.error("Failed to delete client");
    }
  };

  const columns = [
    {
      header: "Name",
      cell: (row: Client) => (
        <div className="font-medium">
          {row.first_name} {row.last_name}
        </div>
      ),
      sortable: true,
      sortFn: (a: Client, b: Client) => {
        const aName = `${a.first_name} ${a.last_name}`;
        const bName = `${b.first_name} ${b.last_name}`;
        return aName.localeCompare(bName);
      },
    },
    {
      header: "Contact",
      cell: (row: Client) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1 text-sm">
            <Phone className="h-3 w-3 text-muted-foreground" />
            {row.phone}
          </div>
          {row.email && (
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Mail className="h-3 w-3" />
              {row.email}
            </div>
          )}
        </div>
      ),
      sortable: true,
      sortFn: (a: Client, b: Client) => (a.phone || "").localeCompare(b.phone || ""),
    },
    {
      header: "Location",
      cell: (row: Client) =>
        [row.city, row.country].filter(Boolean).join(", ") || "-",
      sortable: true,
      sortFn: (a: Client, b: Client) => {
        const aLoc = [a.city, a.country].filter(Boolean).join(", ");
        const bLoc = [b.city, b.country].filter(Boolean).join(", ");
        return aLoc.localeCompare(bLoc);
      },
    },
    {
      header: "License #",
      accessorKey: "driver_license_number" as const,
      cell: (row: Client) => row.driver_license_number || "-",
      sortable: true,
    },
    {
      header: "Actions",
      cell: (row: Client) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              openClientDetails(row);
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
      <PageHeader title="Clients" description="Manage your customer database">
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
              Add Client
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingId ? "Edit Client" : "Add New Client"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>First Name *</Label>
                  <Input
                    value={form.first_name}
                    onChange={(e) =>
                      setForm({ ...form, first_name: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Last Name *</Label>
                  <Input
                    value={form.last_name}
                    onChange={(e) =>
                      setForm({ ...form, last_name: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Phone *</Label>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Address</Label>
                <Input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>City</Label>
                  <Input
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Country</Label>
                  <Input
                    value={form.country}
                    onChange={(e) =>
                      setForm({ ...form, country: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Driver License Number</Label>
                <Input
                  value={form.driver_license_number}
                  onChange={(e) =>
                    setForm({ ...form, driver_license_number: e.target.value })
                  }
                />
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
                disabled={createClient.isPending}
              >
                Add Client
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <div className="space-y-4">
        <TableFilters
          filters={clientFilters}
          data={clients}
          onFilteredDataChange={handleFilteredClientsChange}
        />
        <DataTable
          columns={columns}
          data={filteredClients}
          emptyMessage="No clients match your search."
          isLoading={isLoading}
          onRowClick={(row) => openClientDetails(row)}
        />
      </div>

      <ClientDetailsDialog
        client={selectedClient}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    </AppLayout>
  );
};

export default Clients;
