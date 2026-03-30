import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useUpdateContract, Contract } from "@/hooks/use-contracts";
import { useInsertDocumentEvent } from "@/hooks/use-document-events";
import { toast } from "sonner";
import { Upload, FileText, Eye, Trash2, Loader2 } from "lucide-react";

interface SignedDocumentUploadProps {
  contract: Contract;
  compact?: boolean;
  reservationId?: string;
  tenantId?: string;
}

export function SignedDocumentUpload({ contract, compact = false, reservationId, tenantId }: SignedDocumentUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const updateContract = useUpdateContract();
  const insertDocEvent = useInsertDocumentEvent();

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type (PDF, images, etc.)
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Please upload a PDF or image file");
      return;
    }

    // Max 10MB
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File size must be less than 10MB");
      return;
    }

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${contract.contract_number}-signed.${fileExt}`;
      const filePath = `${contract.id}/${fileName}`;

      // Upload to storage
      const { error: uploadError } = await supabase.storage
        .from('signed-contracts')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('signed-contracts')
        .getPublicUrl(filePath);

      // Update contract with document URL and set signed_at if not already signed
      const updateData: { id: string; signed_document_url: string; signed_at?: string } = {
        id: contract.id,
        signed_document_url: publicUrl,
      };
      
      // If contract is not already signed, mark it as signed now
      if (!contract.signed_at) {
        updateData.signed_at = new Date().toISOString();
      }

      await updateContract.mutateAsync(updateData);

      // Track signed contract upload event
      if (contract.tenant_id && contract.reservation_id) {
        insertDocEvent.mutate({
          reservationId: contract.reservation_id,
          tenantId: contract.tenant_id,
          documentType: "signed_contract",
        });
      }

      toast.success("Signed contract uploaded");
    } catch (error) {
      console.error("Upload error:", error);
      toast.error("Failed to upload document");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDelete = async () => {
    if (!contract.signed_document_url) return;
    if (!confirm("Remove the signed document?")) return;

    setDeleting(true);
    try {
      // Extract file path from URL
      const url = new URL(contract.signed_document_url);
      const pathParts = url.pathname.split('/signed-contracts/');
      if (pathParts.length > 1) {
        const filePath = decodeURIComponent(pathParts[1]);
        await supabase.storage.from('signed-contracts').remove([filePath]);
      }

      // Update contract
      await updateContract.mutateAsync({
        id: contract.id,
        signed_document_url: null,
      });

      toast.success("Signed document removed");
    } catch (error) {
      console.error("Delete error:", error);
      toast.error("Failed to remove document");
    } finally {
      setDeleting(false);
    }
  };

  if (compact) {
    return (
      <div className="flex items-center gap-2">
        {contract.signed_document_url ? (
          <>
            <a
              href={contract.signed_document_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center h-7 px-3 text-xs font-medium border rounded-md bg-background hover:bg-accent hover:text-accent-foreground"
            >
              <Eye className="h-3 w-3 mr-1" />
              View Signed
            </a>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
              className="h-7 text-xs text-destructive"
            >
              {deleting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
            </Button>
          </>
        ) : (
          <>
            <Input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              onChange={handleUpload}
              className="hidden"
              id={`upload-${contract.id}`}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="h-7 text-xs"
            >
              {uploading ? (
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
              ) : (
                <Upload className="h-3 w-3 mr-1" />
              )}
              Upload Signed
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Label className="text-sm font-medium">Signed Contract Document</Label>
      
      {contract.signed_document_url ? (
        <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
          <FileText className="h-8 w-8 text-muted-foreground" />
          <div className="flex-1">
            <p className="text-sm font-medium">Signed document uploaded</p>
            <p className="text-xs text-muted-foreground">
              Click to view the signed document
            </p>
          </div>
          <div className="flex gap-2">
            <a
              href={contract.signed_document_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center h-9 px-4 text-sm font-medium border rounded-md bg-background hover:bg-accent hover:text-accent-foreground"
            >
              <Eye className="h-4 w-4 mr-1" />
              View
            </a>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
              className="text-destructive"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      ) : (
        <div className="border-2 border-dashed rounded-lg p-6 text-center">
          <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground mb-3">
            Upload the signed contract document (PDF or image)
          </p>
          <Input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={handleUpload}
            className="hidden"
            id={`upload-full-${contract.id}`}
          />
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 mr-2" />
                Choose File
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
