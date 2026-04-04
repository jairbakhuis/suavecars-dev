import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useClientAttachments,
  useCreateClientAttachment,
  useDeleteClientAttachment,
  ClientAttachment,
} from "@/hooks/use-client-attachments";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Upload,
  Trash2,
  FileText,
  Image,
  CreditCard,
  FileCheck,
  File,
  Download,
  Loader2,
} from "lucide-react";

const CATEGORIES = [
  { value: "driver_license", label: "Driver License", icon: CreditCard },
  { value: "id_document", label: "ID Document", icon: FileCheck },
  { value: "contract", label: "Contract", icon: FileText },
  { value: "insurance", label: "Insurance", icon: FileText },
  { value: "other", label: "Other", icon: File },
] as const;

function getCategoryInfo(category: string) {
  return CATEGORIES.find((c) => c.value === category) || CATEGORIES[CATEGORIES.length - 1];
}

function formatFileSize(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImageType(fileType: string | null) {
  return fileType?.startsWith("image/");
}

interface Props {
  clientId: string;
}

export function ClientAttachmentsTab({ clientId }: Props) {
  const { data: attachments = [], isLoading } = useClientAttachments(clientId);
  const createAttachment = useCreateClientAttachment();
  const deleteAttachment = useDeleteClientAttachment();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("other");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);

    try {
      for (const file of Array.from(files)) {
        const ext = file.name.split(".").pop();
        const storagePath = `${clientId}/${Date.now()}-${file.name}`;

        const { error: uploadError } = await supabase.storage
          .from("client-attachments")
          .upload(storagePath, file, { 
            upsert: false,
            contentType: file.type || "application/octet-stream",
          });

        if (uploadError) {
          console.error("Storage upload error:", uploadError.message, uploadError);
          throw uploadError;
        }

        await createAttachment.mutateAsync({
          client_id: clientId,
          file_name: file.name,
          file_path: storagePath,
          file_type: file.type,
          file_size: file.size,
          category: selectedCategory,
        });
      }
      toast.success(`${files.length} file(s) uploaded`);
    } catch (error: any) {
      console.error("Upload error:", error);
      toast.error(error?.message || "Failed to upload file");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDownload = async (attachment: ClientAttachment) => {
    setDownloadingId(attachment.id);
    try {
      const { data, error } = await supabase.storage
        .from("client-attachments")
        .createSignedUrl(attachment.file_path, 60);
      if (error) throw error;
      window.open(data.signedUrl, "_blank");
    } catch (error) {
      toast.error("Failed to open file");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (attachment: ClientAttachment) => {
    if (!confirm(`Delete "${attachment.file_name}"?`)) return;
    try {
      await deleteAttachment.mutateAsync({
        id: attachment.id,
        filePath: attachment.file_path,
        clientId,
      });
      toast.success("Attachment deleted");
    } catch (error) {
      toast.error("Failed to delete attachment");
    }
  };

  // Group attachments by category
  const grouped = CATEGORIES.map((cat) => ({
    ...cat,
    items: attachments.filter((a) => a.category === cat.value),
  })).filter((g) => g.items.length > 0);

  const hasAttachments = attachments.length > 0;

  return (
    <div className="space-y-4">
      {/* Upload section */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex items-end gap-3">
            <div className="space-y-2 flex-1">
              <Label className="text-sm">Category</Label>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => handleUpload(e.target.files)}
              />
              <Button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                size="sm"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4 mr-1" />
                )}
                {uploading ? "Uploading..." : "Upload Files"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Attachments grouped by category */}
      {isLoading ? (
        <div className="text-center text-muted-foreground py-8">Loading attachments...</div>
      ) : !hasAttachments ? (
        <div className="text-center text-muted-foreground py-8">
          No attachments yet. Upload files to organize client documents.
        </div>
      ) : (
        grouped.map((group) => {
          const Icon = group.icon;
          return (
            <div key={group.value} className="space-y-2">
              <h4 className="text-sm font-medium flex items-center gap-2 text-muted-foreground">
                <Icon className="h-4 w-4" />
                {group.label}
                <span className="text-xs bg-muted px-1.5 py-0.5 rounded-full">
                  {group.items.length}
                </span>
              </h4>
              <div className="grid gap-2">
                {group.items.map((attachment) => (
                  <Card key={attachment.id} className="overflow-hidden">
                    <CardContent className="p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="shrink-0">
                          {isImageType(attachment.file_type) ? (
                            <Image className="h-5 w-5 text-muted-foreground" />
                          ) : (
                            <FileText className="h-5 w-5 text-muted-foreground" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">
                            {attachment.file_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatFileSize(attachment.file_size)}
                            {" · "}
                            {format(new Date(attachment.created_at), "MMM d, yyyy")}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleDownload(attachment)}
                          disabled={downloadingId === attachment.id}
                        >
                          {downloadingId === attachment.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleDelete(attachment)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
