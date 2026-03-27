import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Organisation } from "@/hooks/use-organisations";

interface OrganisationFormProps {
  initialData?: Organisation | null;
  onSubmit: (data: {
    name: string;
    email: string;
    industry: string | null;
    phone: string | null;
    address: string | null;
    tax_id: string | null;
    notes: string | null;
  }) => void;
  isLoading?: boolean;
  submitLabel?: string;
}

export function OrganisationForm({ initialData, onSubmit, isLoading, submitLabel = "Save" }: OrganisationFormProps) {
  const [form, setForm] = useState({
    name: initialData?.name || "",
    email: initialData?.email || "",
    industry: initialData?.industry || "",
    phone: initialData?.phone || "",
    address: initialData?.address || "",
    tax_id: initialData?.tax_id || "",
    notes: initialData?.notes || "",
  });

  const handleSubmit = () => {
    if (!form.name.trim() || !form.email.trim()) return;
    onSubmit({
      name: form.name.trim(),
      email: form.email.trim(),
      industry: form.industry.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
      tax_id: form.tax_id.trim() || null,
      notes: form.notes.trim() || null,
    });
  };

  return (
    <div className="grid gap-4 py-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Organisation Name *</Label>
          <Input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Company name"
          />
        </div>
        <div className="space-y-2">
          <Label>Email *</Label>
          <Input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="billing@company.com"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Industry</Label>
          <Input
            value={form.industry}
            onChange={(e) => setForm({ ...form, industry: e.target.value })}
            placeholder="e.g. Travel Agency, Hotel"
          />
        </div>
        <div className="space-y-2">
          <Label>Phone</Label>
          <Input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Address</Label>
        <Input
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          placeholder="Full billing address"
        />
      </div>
      <div className="space-y-2">
        <Label>Tax ID / VAT Number</Label>
        <Input
          value={form.tax_id}
          onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label>Notes</Label>
        <Textarea
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </div>
      <Button onClick={handleSubmit} disabled={isLoading || !form.name.trim() || !form.email.trim()}>
        {submitLabel}
      </Button>
    </div>
  );
}
