import { supabase } from "@/integrations/supabase/client";

export type DocumentType = "invoice" | "merged" | "contract" | "settlement" | "damage";

interface GenerateDocumentParams {
  reservationId: string;
  contractId?: string;
  documentType?: DocumentType;
  displayCurrency?: string;
}

interface PdfResult {
  filename: string;
  content: string; // base64
}

/**
 * Calls the edge function to generate PDFs server-side (single source of truth).
 * Returns base64-encoded PDF content.
 */
export async function generateDocument(params: GenerateDocumentParams): Promise<PdfResult[]> {
  const { data, error } = await supabase.functions.invoke("send-reservation-email", {
    body: {
      reservationId: params.reservationId,
      contractId: params.contractId,
      displayCurrency: params.displayCurrency,
      generateOnly: true,
      documentType: params.documentType,
    },
  });

  if (error) throw new Error(`Failed to generate document: ${error.message}`);
  if (!data?.success) throw new Error(data?.error || "Failed to generate document");

  return data.pdfs as PdfResult[];
}

/** Convert base64 PDF string to Blob */
function base64ToBlob(base64: string): Blob {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: "application/pdf" });
}

/** View a document in a new browser tab */
export async function viewDocument(params: GenerateDocumentParams): Promise<void> {
  // Open window synchronously to avoid popup blockers
  const newWindow = window.open("", "_blank");
  try {
    const pdfs = await generateDocument(params);
    if (pdfs.length === 0) throw new Error("No PDF generated");
    const blob = base64ToBlob(pdfs[0].content);
    const url = URL.createObjectURL(blob);
    if (newWindow) {
      newWindow.location.href = url;
    } else {
      window.location.href = url;
    }
  } catch (error) {
    if (newWindow) newWindow.close();
    throw error;
  }
}

/** Download a document as a file */
export async function downloadDocument(params: GenerateDocumentParams, filename?: string): Promise<void> {
  const pdfs = await generateDocument(params);
  if (pdfs.length === 0) throw new Error("No PDF generated");
  const blob = base64ToBlob(pdfs[0].content);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || pdfs[0].filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
