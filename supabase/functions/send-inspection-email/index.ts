import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";

async function fetchImageAsBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    let binary = "";
    for (let i = 0; i < uint8Array.length; i++) {
      binary += String.fromCharCode(uint8Array[i]);
    }
    const base64 = btoa(binary);
    // Detect format from URL or content type
    const contentType = response.headers.get("content-type") || "";
    const isJpeg = contentType.includes("jpeg") || contentType.includes("jpg") || url.includes(".jpg") || url.includes(".jpeg");
    const prefix = isJpeg ? "data:image/jpeg;base64," : "data:image/png;base64,";
    return prefix + base64;
  } catch (e) {
    console.error("Failed to fetch image as base64:", e);
    return null;
  }
}

function formatFuelLevel(level: string): string {
  const map: Record<string, string> = {
    empty: "Empty", two_eighths: "2/8", quarter: "2/8", three_eighths: "3/8",
    half: "4/8", four_eighths: "4/8", five_eighths: "5/8", six_eighths: "6/8",
    three_quarters: "6/8", seven_eighths: "7/8", full: "Full",
  };
  return map[level] || level.replace("_", " ");
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface InspectionEmailRequest {
  reservationId: string;
  inspectionType: "pickup" | "return";
  recipientEmail?: string;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateShort(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

async function addLogoToHeaderEdge(doc: any, logoUrl: string | undefined, x: number, y: number, maxHeight = 15, maxWidth = 40): Promise<number> {
  if (!logoUrl) return 0;
  try {
    const base64 = await fetchImageAsBase64(logoUrl);
    if (!base64) return 0;
    // Determine format
    const isJpeg = base64.includes("data:image/jpeg") || base64.includes("data:image/jpg");
    const fmt = isJpeg ? "JPEG" : "PNG";
    // Use fixed aspect ratio estimate since we can't measure in Deno
    doc.addImage(base64, fmt, x, y, maxWidth, maxHeight);
    return maxHeight;
  } catch (e) {
    console.error("Failed to add logo to PDF:", e);
    return 0;
  }
}

async function generatePickupDocumentPDF(data: {
  reservationNumber: string;
  contractNumber: string;
  vehicleName: string;
  licensePlate: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  pickupDate: string;
  returnDate: string;
  pickupMileage: number;
  fuelLevel: string;
  existingDamages: any[];
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  inspectedBy?: string;
  totalAmount: number;
  depositAmount?: number;
  paymentStatus: string;
  amountPaid?: number;
  amountRemaining?: number;
  signatureUrl?: string;
  signedAt?: string;
  currencySymbol?: string;
  inspectionPhotos?: string[];
  pickupLocationName?: string;
  returnLocationName?: string;
  dualCurrencyFmt?: (amount: number) => string;
  companySignatureUrl?: string;
  logoUrl?: string;
}): Promise<string> {
  const cs = data.currencySymbol || "€";
  const fmt = (amount: number) => `${cs}${amount.toFixed(2)}`;
  const fmtWithDual = (amount: number) => fmt(amount) + (data.dualCurrencyFmt ? data.dualCurrencyFmt(amount) : "");
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Logo
  const logoHeight = await addLogoToHeaderEdge(doc, data.logoUrl, margin, y);
  if (logoHeight > 0) y += logoHeight + 5;

  // Header
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text("VEHICLE PICKUP REPORT", pageWidth / 2, y, { align: "center" });
  y += 10;

  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Company info
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text(data.companyName, margin, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (data.companyAddress) {
    doc.text(data.companyAddress, margin, y);
    y += 4;
  }
  if (data.companyPhone) {
    doc.text(`Phone: ${data.companyPhone}`, margin, y);
    y += 4;
  }
  y += 6;

  // Reservation & Contract info
  doc.setFontSize(10);
  doc.setTextColor(102, 102, 102);
  doc.text(`Reservation: ${data.reservationNumber}`, margin, y);
  doc.text(`Contract: ${data.contractNumber}`, pageWidth / 2, y);
  y += 5;
  doc.text(`Pickup Date: ${formatDate(data.pickupDate)}`, margin, y);
  y += 5;
  if (data.pickupLocationName) {
    doc.text(`Pickup Location: ${data.pickupLocationName}`, margin, y);
    if (data.returnLocationName) {
      doc.text(`Return Location: ${data.returnLocationName}`, pageWidth / 2, y);
    }
    y += 5;
  }
  y += 3;

  // Vehicle & Client info
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Vehicle Information", margin, y);
  y += 6;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Vehicle: ${data.vehicleName}`, margin, y);
  doc.text(`License Plate: ${data.licensePlate}`, pageWidth / 2, y);
  y += 5;
  doc.text(`Client: ${data.clientName}`, margin, y);
  doc.text(`Phone: ${data.clientPhone}`, pageWidth / 2, y);
  y += 10;

  // Pickup Condition
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Pickup Condition", margin, y);
  y += 8;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Mileage: ${data.pickupMileage.toLocaleString()} km`, margin, y);
  doc.text(`Fuel Level: ${formatFuelLevel(data.fuelLevel)}`, pageWidth / 2, y);
  y += 10;

  // Rental Summary
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Rental Summary", margin, y);
  y += 8;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Expected Return: ${formatDateShort(data.returnDate)}`, margin, y);
  y += 5;
  doc.text(`Total Amount: ${fmtWithDual(data.totalAmount)}`, margin, y);
  if (data.depositAmount && data.depositAmount > 0) {
    doc.text(`Security Deposit: ${fmtWithDual(data.depositAmount)}`, pageWidth / 2, y);
  }
  y += 10;

  // Payment Status Section
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Payment Status", margin, y);
  y += 8;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");

  const statusColors: Record<string, { bg: [number, number, number]; text: [number, number, number]; label: string }> = {
    paid: { bg: [34, 197, 94], text: [255, 255, 255], label: "FULLY PAID" },
    partial: { bg: [245, 158, 11], text: [255, 255, 255], label: "PARTIALLY PAID" },
    pending: { bg: [239, 68, 68], text: [255, 255, 255], label: "PENDING" },
  };

  const status = statusColors[data.paymentStatus] || statusColors.pending;
  
  const badgeWidth = 30;
  const badgeHeight = 6;
  doc.setFillColor(status.bg[0], status.bg[1], status.bg[2]);
  doc.roundedRect(margin, y - 4, badgeWidth, badgeHeight, 1, 1, "F");
  doc.setTextColor(status.text[0], status.text[1], status.text[2]);
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.text(status.label, margin + badgeWidth / 2, y - 0.5, { align: "center" });

  doc.setTextColor(51, 51, 51);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");

  if (data.paymentStatus === "paid") {
    doc.text(`Amount Paid: ${fmtWithDual(data.totalAmount)}`, margin + badgeWidth + 5, y);
  } else if (data.paymentStatus === "partial") {
    const amountPaid = data.amountPaid || 0;
    const amountRemaining = data.amountRemaining || (data.totalAmount - amountPaid);
    doc.text(`Amount Paid: ${fmtWithDual(amountPaid)}`, margin + badgeWidth + 5, y);
    y += 5;
    doc.setTextColor(220, 38, 38);
    doc.text(`Remaining Balance: ${fmtWithDual(amountRemaining)}`, margin, y);
    doc.setTextColor(51, 51, 51);
  } else {
    doc.text(`Amount Due: ${fmtWithDual(data.totalAmount)}`, margin + badgeWidth + 5, y);
  }
  y += 10;

  // Pre-existing Damages Section
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Pre-existing Vehicle Condition", margin, y);
  y += 8;

  if (data.existingDamages.length === 0) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(34, 139, 34);
    doc.text("No pre-existing damage - Vehicle in excellent condition", margin, y);
    doc.setTextColor(51, 51, 51);
    y += 10;
  } else {
    // Table header
    doc.setFillColor(245, 245, 245);
    doc.rect(margin, y - 4, contentWidth, 8, "F");
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 51, 51);
    doc.text("#", margin + 3, y);
    doc.text("Type", margin + 15, y);
    doc.text("Severity", margin + 50, y);
    doc.text("Description", margin + 85, y);
    y += 8;

    doc.setFont("helvetica", "normal");
    data.existingDamages.forEach((damage: any, index: number) => {
      checkPageBreak(10);
      doc.setTextColor(51, 51, 51);
      doc.text((index + 1).toString(), margin + 3, y);
      doc.text(damage.damage_type.replace("_", " "), margin + 15, y);

      const severityColors: Record<string, [number, number, number]> = {
        minor: [34, 139, 34],
        moderate: [255, 165, 0],
        severe: [220, 38, 38],
      };
      const color = severityColors[damage.severity] || [51, 51, 51];
      doc.setTextColor(color[0], color[1], color[2]);
      doc.text(damage.severity.charAt(0).toUpperCase() + damage.severity.slice(1), margin + 50, y);

      doc.setTextColor(51, 51, 51);
      const descLines = doc.splitTextToSize(damage.description || "No description", contentWidth - 85);
      doc.text(descLines[0], margin + 85, y);
      y += 6;

      if (descLines.length > 1) {
        for (let i = 1; i < descLines.length; i++) {
          doc.text(descLines[i], margin + 85, y);
          y += 5;
        }
      }

      doc.setDrawColor(229, 231, 235);
      doc.line(margin, y, pageWidth - margin, y);
      y += 3;
    });
  }

  y += 15;
  checkPageBreak(60);

  // Acknowledgment section
  doc.setDrawColor(221, 221, 221);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);
  const ackText =
    "By signing below, the customer acknowledges receiving the vehicle in the condition described above. Any pre-existing damages noted have been reviewed and accepted.";
  const ackLines = doc.splitTextToSize(ackText, contentWidth);
  ackLines.forEach((line: string) => {
    doc.text(line, margin, y);
    y += 5;
  });

  y += 15;

  // Signature section
  const sigBoxWidth = (contentWidth - 20) / 2;

  if (data.signatureUrl) {
    // Customer signed digitally - show signature and date
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 51, 51);
    doc.text("Customer Signature:", margin, y);
    y += 5;
    
    // Fetch signature image as base64
    const sigBase64 = await fetchImageAsBase64(data.signatureUrl);
    if (sigBase64) {
      try {
        doc.addImage(sigBase64, "PNG", margin, y, 60, 25);
        y += 28;
      } catch (e) {
        console.error("Failed to add signature image:", e);
        doc.setFont("helvetica", "italic");
        doc.setTextColor(102, 102, 102);
        doc.text("[Digital signature on file]", margin, y);
        y += 8;
      }
    } else {
      doc.setFont("helvetica", "italic");
      doc.setTextColor(102, 102, 102);
      doc.text("[Digital signature on file]", margin, y);
      y += 8;
    }
    
    doc.setDrawColor(51, 51, 51);
    doc.line(margin, y, margin + sigBoxWidth, y);
    doc.setFontSize(8);
    doc.setTextColor(102, 102, 102);
    doc.setFont("helvetica", "normal");
    doc.text("Customer Signature", margin, y + 5);
    
    // Show signed date
    y += 3;
    const signedDate = data.signedAt ? formatDate(data.signedAt) : formatDate(new Date().toISOString());
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 51, 51);
    doc.text(`Signed: ${signedDate}`, pageWidth - margin - sigBoxWidth, y);
  } else {
    // No digital signature - show blank signature boxes
    doc.setDrawColor(51, 51, 51);
    doc.line(margin, y, margin + sigBoxWidth, y);
    doc.setFontSize(8);
    doc.setTextColor(102, 102, 102);
    doc.text("Customer Signature", margin, y + 5);

    doc.line(pageWidth - margin - sigBoxWidth, y, pageWidth - margin, y);
    doc.text("Date", pageWidth - margin - sigBoxWidth, y + 5);
  }

  // Company signature
  y += 15;
  const compSigX = pageWidth - margin - sigBoxWidth;
  if (data.companySignatureUrl) {
    const compSigBase64 = await fetchImageAsBase64(data.companySignatureUrl);
    if (compSigBase64) {
      try {
        doc.addImage(compSigBase64, "PNG", compSigX, y - 25, sigBoxWidth, 25);
      } catch (e) {
        console.error("Failed to add company signature:", e);
      }
    }
  }
  doc.setDrawColor(51, 51, 51);
  doc.line(compSigX, y, pageWidth - margin, y);
  doc.setFontSize(8);
  doc.setTextColor(102, 102, 102);
  doc.text(`For ${data.companyName}`, compSigX, y + 5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);
  doc.text(formatDate(new Date().toISOString()), compSigX, y + 10);


  if (data.inspectionPhotos && data.inspectionPhotos.length > 0) {
    y += 10;
    checkPageBreak(50);

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 51, 51);
    doc.text("Inspection Photos", margin, y);
    y += 8;

    const photoWidth = 40;
    const photoHeight = 30;
    const photosPerRow = Math.floor(contentWidth / (photoWidth + 5));
    let photoX = margin;
    let photosInRow = 0;

    for (let i = 0; i < data.inspectionPhotos.length; i++) {
      if (photosInRow >= photosPerRow) {
        photoX = margin;
        photosInRow = 0;
        y += photoHeight + 5;
        checkPageBreak(photoHeight + 10);
      }

      const photoBase64 = await fetchImageAsBase64(data.inspectionPhotos[i]);
      if (photoBase64) {
        try {
          doc.addImage(photoBase64, "JPEG", photoX, y, photoWidth, photoHeight);
        } catch (e) {
          doc.setDrawColor(200, 200, 200);
          doc.rect(photoX, y, photoWidth, photoHeight);
          doc.setFontSize(7);
          doc.setTextColor(150, 150, 150);
          doc.text("Photo", photoX + photoWidth / 2 - 5, y + photoHeight / 2);
        }
      }
      photoX += photoWidth + 5;
      photosInRow++;
    }
    y += photoHeight + 10;
  }

  return doc.output("datauristring").split(",")[1];
}

async function generateReturnDocumentPDF(data: {
  reservationNumber: string;
  vehicleName: string;
  licensePlate: string;
  clientName: string;
  clientPhone: string;
  pickupDate: string;
  returnDate: string;
  pickupMileage: number;
  returnMileage: number;
  pickupFuelLevel: string;
  returnFuelLevel: string;
  newDamages: any[];
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  inspectedBy?: string;
  signatureUrl?: string;
  signedAt?: string;
  inspectionPhotos?: string[];
  currencySymbol?: string;
  companySignatureUrl?: string;
  logoUrl?: string;
}): Promise<string> {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Logo
  const logoHeight2 = await addLogoToHeaderEdge(doc, data.logoUrl, margin, y);
  if (logoHeight2 > 0) y += logoHeight2 + 5;

  // Header
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text("VEHICLE RETURN REPORT", pageWidth / 2, y, { align: "center" });
  y += 10;

  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Company info
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text(data.companyName, margin, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (data.companyAddress) {
    doc.text(data.companyAddress, margin, y);
    y += 4;
  }
  if (data.companyPhone) {
    doc.text(`Phone: ${data.companyPhone}`, margin, y);
    y += 4;
  }
  y += 6;

  // Reservation & Client info
  doc.setFontSize(10);
  doc.setTextColor(102, 102, 102);
  doc.text(`Reservation: ${data.reservationNumber}`, margin, y);
  doc.text(`Return Date: ${formatDate(data.returnDate)}`, pageWidth - margin, y, { align: "right" });
  y += 6;

  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Vehicle Information", margin, y);
  y += 6;
  
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Vehicle: ${data.vehicleName}`, margin, y);
  doc.text(`License Plate: ${data.licensePlate}`, pageWidth / 2, y);
  y += 5;
  doc.text(`Client: ${data.clientName}`, margin, y);
  doc.text(`Phone: ${data.clientPhone}`, pageWidth / 2, y);
  y += 10;

  // Comparison section
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Pickup vs Return Comparison", margin, y);
  y += 8;

  // Table header
  doc.setFillColor(245, 245, 245);
  doc.rect(margin, y - 4, contentWidth, 8, "F");
  doc.setFontSize(9);
  doc.text("", margin + 3, y);
  doc.text("Pickup", margin + contentWidth * 0.4, y);
  doc.text("Return", margin + contentWidth * 0.7, y);
  y += 8;

  // Mileage row
  doc.setFont("helvetica", "normal");
  doc.text("Mileage", margin + 3, y);
  doc.text(`${data.pickupMileage.toLocaleString()} km`, margin + contentWidth * 0.4, y);
  doc.text(`${data.returnMileage.toLocaleString()} km`, margin + contentWidth * 0.7, y);
  y += 6;
  
  const distanceTraveled = data.returnMileage - data.pickupMileage;
  doc.setTextColor(102, 102, 102);
  doc.text(`Distance traveled: ${distanceTraveled.toLocaleString()} km`, margin + 3, y);
  doc.setTextColor(51, 51, 51);
  y += 6;

  // Fuel row
  doc.text("Fuel Level", margin + 3, y);
  doc.text(formatFuelLevel(data.pickupFuelLevel), margin + contentWidth * 0.4, y);
  doc.text(formatFuelLevel(data.returnFuelLevel), margin + contentWidth * 0.7, y);
  y += 10;

  // Damage Diagram Section
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Damage Report - Vehicle Diagram", margin, y);
  y += 8;

  const diagramUrl = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/website-assets/vehicle-damage-diagram.png`;
  const diagramBase64 = await fetchImageAsBase64(diagramUrl);
  
  const diagramX = margin;
  const diagramY = y;
  const diagramWidth = contentWidth;
  const diagramHeight = 80;

  if (diagramBase64) {
    try {
      doc.addImage(diagramBase64, "PNG", diagramX, diagramY, diagramWidth, diagramHeight);
      
      // Draw damage markers on diagram
      const exteriorDamages = data.newDamages.filter((d: any) => d.marker_x != null && d.marker_y != null);
      exteriorDamages.forEach((damage: any, index: number) => {
        const markerX = diagramX + (damage.marker_x / 100) * diagramWidth;
        const markerY = diagramY + (damage.marker_y / 100) * diagramHeight;
        
        doc.setFillColor(220, 38, 38);
        doc.circle(markerX, markerY, 3, "F");
        doc.setDrawColor(255, 255, 255);
        doc.setLineWidth(0.5);
        doc.circle(markerX, markerY, 3, "S");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(6);
        doc.setFont("helvetica", "bold");
        doc.text((index + 1).toString(), markerX, markerY + 1.2, { align: "center" });
      });
    } catch (e) {
      console.error("Failed to add damage diagram:", e);
      doc.setDrawColor(150, 150, 150);
      doc.roundedRect(diagramX, diagramY, diagramWidth, diagramHeight, 5, 5);
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      doc.text("Vehicle Diagram", diagramX + diagramWidth / 2, diagramY + diagramHeight / 2, { align: "center" });
    }
  } else {
    doc.setDrawColor(150, 150, 150);
    doc.roundedRect(diagramX, diagramY, diagramWidth, diagramHeight, 5, 5);
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("Vehicle Diagram", diagramX + diagramWidth / 2, diagramY + diagramHeight / 2, { align: "center" });
  }

  y = diagramY + diagramHeight + 10;

  // Damage Details Section
  checkPageBreak(20);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("New Damage Details", margin, y);
  y += 8;

  if (data.newDamages.length === 0) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(34, 139, 34);
    doc.text("No new damage reported - Vehicle returned in good condition", margin, y);
    doc.setTextColor(51, 51, 51);
    y += 10;
  } else {
    // Table header
    doc.setFillColor(245, 245, 245);
    doc.rect(margin, y - 4, contentWidth, 8, "F");
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 51, 51);
    doc.text("#", margin + 3, y);
    doc.text("Type", margin + 15, y);
    doc.text("Severity", margin + 50, y);
    doc.text("Location", margin + 85, y);
    doc.text("Cost", margin + 120, y);
    y += 8;

    doc.setFont("helvetica", "normal");
    data.newDamages.forEach((damage: any, index: number) => {
      checkPageBreak(10);
      doc.setTextColor(51, 51, 51);
      doc.text((index + 1).toString(), margin + 3, y);
      doc.text(damage.damage_type.replace("_", " "), margin + 15, y);

      const severityColors: Record<string, [number, number, number]> = {
        minor: [34, 139, 34],
        moderate: [255, 165, 0],
        severe: [220, 38, 38],
      };
      const color = severityColors[damage.severity] || [51, 51, 51];
      doc.setTextColor(color[0], color[1], color[2]);
      doc.text(damage.severity.charAt(0).toUpperCase() + damage.severity.slice(1), margin + 50, y);

      doc.setTextColor(51, 51, 51);
      doc.text(damage.location_on_vehicle || "N/A", margin + 85, y);
      doc.text(damage.repair_cost ? `${data.currencySymbol || "€"}${damage.repair_cost}` : "TBD", margin + 120, y);
      y += 6;

      // Description
      if (damage.description) {
        doc.setTextColor(102, 102, 102);
        const descLines = doc.splitTextToSize(`   ${damage.description}`, contentWidth - 15);
        descLines.forEach((line: string) => {
          checkPageBreak(6);
          doc.text(line, margin + 15, y);
          y += 5;
        });
        doc.setTextColor(51, 51, 51);
      }

      doc.setDrawColor(229, 231, 235);
      doc.line(margin, y, pageWidth - margin, y);
      y += 3;
    });
  }

  // Inspection Photos Section
  if (data.inspectionPhotos && data.inspectionPhotos.length > 0) {
    y += 10;
    checkPageBreak(50);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 51, 51);
    doc.text("Inspection Photos", margin, y);
    y += 8;

    const photoWidth = 40;
    const photoHeight = 30;
    const photosPerRow = Math.floor(contentWidth / (photoWidth + 5));
    let photoX = margin;
    let photosInRow = 0;

    for (let i = 0; i < data.inspectionPhotos.length; i++) {
      if (photosInRow >= photosPerRow) {
        photoX = margin;
        photosInRow = 0;
        y += photoHeight + 5;
        checkPageBreak(photoHeight + 10);
      }

      const photoBase64 = await fetchImageAsBase64(data.inspectionPhotos[i]);
      if (photoBase64) {
        try {
          const isJpeg = photoBase64.startsWith("data:image/jpeg");
          doc.addImage(photoBase64, isJpeg ? "JPEG" : "PNG", photoX, y, photoWidth, photoHeight);
        } catch (e) {
          console.error("Failed to add inspection photo:", e);
          doc.setDrawColor(200, 200, 200);
          doc.rect(photoX, y, photoWidth, photoHeight);
          doc.setFontSize(7);
          doc.setTextColor(150, 150, 150);
          doc.text("Photo", photoX + photoWidth / 2, y + photoHeight / 2, { align: "center" });
        }
      } else {
        doc.setDrawColor(200, 200, 200);
        doc.rect(photoX, y, photoWidth, photoHeight);
        doc.setFontSize(7);
        doc.setTextColor(150, 150, 150);
        doc.text("Photo", photoX + photoWidth / 2, y + photoHeight / 2, { align: "center" });
      }
      photoX += photoWidth + 5;
      photosInRow++;
    }
    y += photoHeight + 10;
  }

  y += 15;
  checkPageBreak(60);

  // Acknowledgment section
  doc.setDrawColor(221, 221, 221);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);
  const ackText = "By signing below, the customer acknowledges and agrees that the vehicle has been returned and inspected. The damage report above accurately reflects any new damage found during the return inspection.";
  const ackLines = doc.splitTextToSize(ackText, contentWidth);
  ackLines.forEach((line: string) => {
    doc.text(line, margin, y);
    y += 5;
  });

  y += 15;

  // Signature section
  const sigBoxWidth = (contentWidth - 20) / 2;

  if (data.signatureUrl) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 51, 51);
    doc.text("Customer Signature:", margin, y);
    y += 5;
    
    const sigBase64 = await fetchImageAsBase64(data.signatureUrl);
    if (sigBase64) {
      try {
        doc.addImage(sigBase64, "PNG", margin, y, 60, 25);
        y += 28;
      } catch (e) {
        console.error("Failed to add signature image:", e);
        doc.setFont("helvetica", "italic");
        doc.setTextColor(102, 102, 102);
        doc.text("[Digital signature on file]", margin, y);
        y += 8;
      }
    } else {
      doc.setFont("helvetica", "italic");
      doc.setTextColor(102, 102, 102);
      doc.text("[Digital signature on file]", margin, y);
      y += 8;
    }
    
    doc.setDrawColor(51, 51, 51);
    doc.line(margin, y, margin + sigBoxWidth, y);
    doc.setFontSize(8);
    doc.setTextColor(102, 102, 102);
    doc.setFont("helvetica", "normal");
    doc.text("Customer Signature", margin, y + 5);
    
    y += 3;
    const signedDate = data.signedAt ? formatDate(data.signedAt) : formatDate(new Date().toISOString());
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 51, 51);
    doc.text(`Signed: ${signedDate}`, pageWidth - margin - sigBoxWidth, y);
  } else {
    doc.setDrawColor(51, 51, 51);
    doc.line(margin, y, margin + sigBoxWidth, y);
    doc.setFontSize(8);
    doc.setTextColor(102, 102, 102);
    doc.text("Customer Signature", margin, y + 5);

    doc.line(pageWidth - margin - sigBoxWidth, y, pageWidth - margin, y);
    doc.text("Date", pageWidth - margin - sigBoxWidth, y + 5);
  }

  // Company signature
  y += 15;
  const compSigX2 = pageWidth - margin - sigBoxWidth;
  if (data.companySignatureUrl) {
    const compSigBase64 = await fetchImageAsBase64(data.companySignatureUrl);
    if (compSigBase64) {
      try {
        doc.addImage(compSigBase64, "PNG", compSigX2, y - 25, sigBoxWidth, 25);
      } catch (e) {
        console.error("Failed to add company signature:", e);
      }
    }
  }
  doc.setDrawColor(51, 51, 51);
  doc.line(compSigX2, y, pageWidth - margin, y);
  doc.setFontSize(8);
  doc.setTextColor(102, 102, 102);
  doc.text(`For ${data.companyName}`, compSigX2, y + 5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);
  doc.text(formatDate(new Date().toISOString()), compSigX2, y + 10);

  return doc.output("datauristring").split(",")[1];
}

function generateSettlementPDF(data: {
  invoiceNumber: string;
  reservationNumber: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  vehicleName: string;
  licensePlate: string;
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyKvk?: string;
  companyCrib?: string;
  depositHeld: number;
  fuelSurcharge: number;
  fuelDescription?: string;
  damageCosts: number;
  damageCount: number;
  extraCharges: Array<{ description: string; amount: number }>;
  extraChargesTotal: number;
  depositApplied: number;
  depositRefunded: number;
  refundMethod?: string;
  amountDueFromCustomer: number;
  amountCollected: number;
  paymentMethod?: string;
  paymentStatus: string;
  taxAmount: number;
  taxRate: number;
  currencySymbol: string;
  notes?: string;
  dualCurrencyFmt?: (amount: number) => string;
  bankName?: string;
  bankAccount?: string;
  bankHolder?: string;
  bicSwift?: string;
  downpaymentEnabled?: boolean;
}): string {
  const cs = data.currencySymbol || "€";
  const fmt = (amount: number) => `${cs}${amount.toFixed(2)}`;
  // In settlement docs, dual currency is only shown for final outcome amounts
  const fmtWithDual = (amount: number) => fmt(amount) + (data.dualCurrencyFmt ? data.dualCurrencyFmt(amount) : "");
  const fmtSettlement = (amount: number) => fmt(amount);
  const fmtOutcome = (amount: number) => fmtWithDual(amount);
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Header
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("FINAL SETTLEMENT", pageWidth / 2, y, { align: "center" });
  y += 12;

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  doc.text(`Invoice #: ${data.invoiceNumber}`, margin, y);
  doc.text(`Date: ${formatDateShort(new Date().toISOString())}`, pageWidth - margin, y, { align: "right" });
  y += 12;

  doc.setDrawColor(221, 221, 221);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  // Company info
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text(data.companyName, margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (data.companyAddress) { doc.text(data.companyAddress, margin, y); y += 4; }
  if (data.companyPhone) { doc.text(`Phone: ${data.companyPhone}`, margin, y); y += 4; }
  if (data.companyEmail) { doc.text(`Email: ${data.companyEmail}`, margin, y); y += 4; }
  const regParts: string[] = [];
  if (data.companyKvk) regParts.push(`KVK: ${data.companyKvk}`);
  if (data.companyCrib) regParts.push(`CRIB: ${data.companyCrib}`);
  if (regParts.length > 0) { doc.text(regParts.join(" | "), margin, y); y += 4; }
  y += 8;

  // Bill To
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(102, 102, 102);
  doc.text("BILL TO", margin, y);
  y += 6;
  doc.setTextColor(51, 51, 51);
  doc.setFontSize(11);
  doc.text(data.clientName, margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  doc.text(`Phone: ${data.clientPhone}`, margin, y); y += 4;
  if (data.clientEmail) { doc.text(`Email: ${data.clientEmail}`, margin, y); y += 4; }
  y += 8;

  // Reference
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text(`Reservation: ${data.reservationNumber}`, margin, y); y += 5;
  doc.text(`Vehicle: ${data.vehicleName} (${data.licensePlate})`, margin, y); y += 12;

  // Settlement Breakdown
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Settlement Breakdown", margin, y);
  y += 10;

  const labelX = margin + 5;
  const valueX = pageWidth - margin - 5;

  const addRow = (label: string, value: string, color: [number, number, number] = [51, 51, 51], bold = false) => {
    doc.setFontSize(10);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setTextColor(102, 102, 102);
    doc.text(label, labelX, y);
    doc.setTextColor(color[0], color[1], color[2]);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.text(value, valueX, y, { align: "right" });
    y += 5;
  };

  // Deposit held
  addRow("Deposit held:", fmtSettlement(data.depositHeld));

  // Separator
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, y, pageWidth - margin, y);
  y += 4;

  // Charges section — always show individual items for clarity
  const totalCharges = data.fuelSurcharge + data.damageCosts + data.extraChargesTotal;

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(102, 102, 102);
  doc.text("Charges:", labelX, y);

  if (totalCharges === 0) {
    // No charges — show "None" on the same line
    doc.setTextColor(34, 139, 34);
    doc.text("None", valueX, y, { align: "right" });
    y += 5;
  } else {
    y += 5;

    if (data.fuelSurcharge > 0) {
      addRow("Fuel surcharge", fmtSettlement(data.fuelSurcharge), [220, 38, 38]);
      if (data.fuelDescription) {
        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(140, 140, 140);
        doc.text(`(${data.fuelDescription})`, labelX + 2, y - 1);
        y += 2;
      }
    } else {
      addRow("Fuel surcharge:", "None", [34, 139, 34]);
    }

    if (data.damageCosts > 0) {
      addRow(`Damage costs (${data.damageCount} item${data.damageCount !== 1 ? "s" : ""})`, fmtSettlement(data.damageCosts), [220, 38, 38]);
    } else {
      addRow("Damage costs:", "None", [34, 139, 34]);
    }

    // Extra charges — render each as individual row
    if (data.extraCharges && data.extraCharges.length > 0) {
      for (const ec of data.extraCharges) {
        addRow(`Extra: ${ec.description}`, fmtSettlement(ec.amount), [220, 38, 38]);
      }
    }

    // Total charges line
    y += 1;
    addRow("Total charges:", fmtSettlement(totalCharges), [51, 51, 51], true);
  }

  // Separator
  y += 1;
  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Deposit applied to charges
  if (data.depositApplied > 0) {
    addRow("Deposit applied to charges:", `−${fmtSettlement(data.depositApplied)}`, [34, 139, 34]);
  }

  // Result
  if (data.depositRefunded > 0) {
    addRow("Deposit refunded:", fmtOutcome(data.depositRefunded), [34, 139, 34], true);
    if (data.refundMethod) {
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(102, 102, 102);
      doc.text(`Refund method: ${data.refundMethod}`, labelX, y);
      y += 6;
    }
  }

  if (data.amountDueFromCustomer > 0) {
    addRow("Amount due from customer:", fmtOutcome(data.amountDueFromCustomer), [220, 38, 38], true);
    if (data.amountCollected > 0) {
      addRow("Amount collected:", fmtSettlement(data.amountCollected), [34, 139, 34]);
      if (data.paymentMethod) {
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(102, 102, 102);
        doc.text(`Payment method: ${data.paymentMethod}`, labelX, y);
        y += 6;
      }
      const remaining = data.amountDueFromCustomer - data.amountCollected;
      if (remaining > 0) {
        addRow("Remaining balance:", fmtSettlement(remaining), [220, 38, 38], true);
      }
    }
  }

  // Status badge
  y += 10;
  const statusLabel = data.paymentStatus === "paid" ? "SETTLED" : data.paymentStatus === "partial" ? "PARTIALLY SETTLED" : "PENDING";
  const statusColor: [number, number, number] = data.paymentStatus === "paid" ? [34, 197, 94] : data.paymentStatus === "partial" ? [245, 158, 11] : [239, 68, 68];
  
  const badgeWidth = 40;
  doc.setFillColor(statusColor[0], statusColor[1], statusColor[2]);
  doc.roundedRect(pageWidth / 2 - badgeWidth / 2, y - 4, badgeWidth, 8, 2, 2, "F");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(255, 255, 255);
  doc.text(statusLabel, pageWidth / 2, y + 1, { align: "center" });

  y += 20;

  // Bank details footer
  const hasBankDetails = data.bankName || data.bankAccount || data.bankHolder || data.bicSwift;
  if (hasBankDetails) {
    y += 8;
    const bankParts: string[] = [];
    if (data.bankName) bankParts.push(`Bank: ${data.bankName}`);
    if (data.bankAccount) bankParts.push(`Account: ${data.bankAccount}`);
    if (data.bankHolder) bankParts.push(`Holder: ${data.bankHolder}`);
    if (data.bicSwift) bankParts.push(`BIC/SWIFT: ${data.bicSwift}`);
    doc.setDrawColor(221, 221, 221);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(68, 68, 68);
    doc.text("BANK DETAILS", margin, y);
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 120, 120);
    doc.text(bankParts.join("  |  "), margin, y);
    y += 6;
  }

  // Footer
  doc.setDrawColor(221, 221, 221);
  doc.line(margin, y + (hasBankDetails ? 4 : 8), pageWidth - margin, y + (hasBankDetails ? 4 : 8));
  y += hasBankDetails ? 12 : 16;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(120, 120, 120);
  doc.text(
    `Thank you for choosing ${data.companyName}. Please retain this document for your records.`,
    pageWidth / 2, y, { align: "center" }
  );

  return doc.output("datauristring").split(",")[1];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { reservationId, inspectionType, recipientEmail }: InspectionEmailRequest = await req.json();

    if (!reservationId || !inspectionType) {
      throw new Error("Missing required fields: reservationId and inspectionType");
    }

    console.log(`Processing ${inspectionType} inspection email for reservation:`, reservationId);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Fetch reservation with related data
    const { data: reservation, error: reservationError } = await supabase
      .from("reservations")
      .select(`
        *,
        clients(*),
        vehicles(*, car_models(*)),
        pickup_locations:pickup_location_id(name, address),
        return_locations:return_location_id(name, address)
      `)
      .eq("id", reservationId)
      .single();

    if (reservationError || !reservation) {
      throw new Error(`Reservation not found: ${reservationError?.message}`);
    }

    const client = reservation.clients;
    const vehicle = reservation.vehicles;
    const carModel = vehicle?.car_models;
    const vehicleName = `${carModel?.brand || ""} ${carModel?.model || ""}`.trim();

    const targetEmail = recipientEmail || client?.email;
    if (!targetEmail) {
      throw new Error("No recipient email address available");
    }

    // Fetch tenant settings and tenant info
    const tenantId = reservation.tenant_id;
    const [{ data: settingsData }, { data: tenantData }] = await Promise.all([
      supabase.from("business_settings").select("key, value").eq("tenant_id", tenantId),
      supabase.from("tenants").select("logo_url, name").eq("id", tenantId).single(),
    ]);
    const tenantLogoUrl = settingsData?.find((s: any) => s.key === "website_logo_url")?.value || tenantData?.logo_url || undefined;
    const tenantName = tenantData?.name || "";

    const settings = settingsData || [];
    const getSetting = (key: string, defaultValue: string = "") => {
      return settings.find((s: any) => s.key === key)?.value || defaultValue;
    };

    const companyName = getSetting("business_name", getSetting("company_name", tenantName || "Car Rental Company"));
    const companyAddress = getSetting("business_address", getSetting("company_address"));
    const companyPhone = getSetting("business_phone", getSetting("company_phone"));
    const companyEmail = getSetting("business_email", getSetting("company_email"));
    const companyKvk = getSetting("company_kvk", getSetting("kvk")) || undefined;
    const companyCrib = getSetting("company_crib", getSetting("crib_number")) || undefined;
    const emailSenderName = getSetting("email_sender_name", companyName);
    const emailReplyTo = (getSetting("email_reply_to", companyEmail) || "").trim() || undefined;
    const bankName = getSetting("downpayment_bank_name") || undefined;
    const bankAccount = getSetting("downpayment_bank_account") || undefined;
    const bankHolder = getSetting("downpayment_bank_holder") || undefined;
    const bicSwift = getSetting("downpayment_bic_swift") || undefined;
    const downpaymentEnabled = getSetting("downpayment_enabled") === "true";
    console.log("[inspection-email] reply_to resolved to:", emailReplyTo || "(none)");

    // Fetch contract
    const { data: contract } = await supabase
      .from("contracts")
      .select("*")
      .eq("reservation_id", reservationId)
      .single();

    // Fetch inspection
    const { data: inspection } = await supabase
      .from("vehicle_inspections")
      .select("*")
      .eq("reservation_id", reservationId)
      .eq("inspection_type", inspectionType)
      .order("inspected_at", { ascending: false })
      .limit(1)
      .single();

    // Fetch rental invoice for payment status
    const { data: rentalInvoice } = await supabase
      .from("invoices")
      .select("*")
      .eq("reservation_id", reservationId)
      .eq("invoice_type", "rental")
      .single();

    // Resolve currency symbol from tenant settings
    const currencyCode = getSetting("currency", "EUR");
    const currencySymbolMap: Record<string, string> = { EUR: "€", USD: "$", GBP: "£", ANG: "ƒ", XCG: "cg" };
    const currencySymbol = currencySymbolMap[currencyCode] || currencyCode + " ";

    // Dual currency settings
    const dualEnabled = getSetting("dual_currency_enabled") === "true";
    const dualCurrencyCode = getSetting("dual_currency_code");
    const DEFAULT_RATES: Record<string, number> = { USD: 1, EUR: 0.92, XCG: 1.79 };
    let dualRate = 0;
    let dualSymbol = "";
    if (dualEnabled && dualCurrencyCode && dualCurrencyCode !== currencyCode) {
      const rateStr = getSetting(`exchange_rate_${dualCurrencyCode}`);
      if (rateStr) {
        const parsed = parseFloat(rateStr);
        dualRate = !isNaN(parsed) && parsed > 0 ? parsed : (DEFAULT_RATES[dualCurrencyCode] || 1) / (DEFAULT_RATES[currencyCode] || 1);
      } else {
        dualRate = (DEFAULT_RATES[dualCurrencyCode] || 1) / (DEFAULT_RATES[currencyCode] || 1);
      }
      dualSymbol = currencySymbolMap[dualCurrencyCode] || dualCurrencyCode + " ";
    }
    const fmtDual = (amount: number) => dualRate > 0 ? ` (${dualSymbol}${(amount * dualRate).toFixed(2)})` : "";

    let pdfAttachments: { filename: string; content: string }[] = [];
    let emailSubject = "";
    let emailHtml = "";

    if (inspectionType === "pickup") {
      // Fetch existing damages
      const { data: existingDamages } = await supabase
        .from("damage_reports")
        .select("*")
        .eq("vehicle_id", vehicle.id)
        .is("repaired_at", null)
        .lt("reported_at", inspection?.inspected_at || new Date().toISOString());

      const paymentStatus = rentalInvoice?.payment_status || "pending";
      const amountPaid = rentalInvoice?.amount_paid || 0;

      const pickupPdf = await generatePickupDocumentPDF({
        reservationNumber: reservation.reservation_number,
        contractNumber: contract?.contract_number || "N/A",
        vehicleName,
        licensePlate: vehicle?.license_plate || "N/A",
        clientName: `${client?.first_name || ""} ${client?.last_name || ""}`.trim(),
        clientPhone: client?.phone || "N/A",
        clientEmail: client?.email,
        pickupDate: inspection?.inspected_at || new Date().toISOString(),
        returnDate: reservation.end_date,
        pickupMileage: inspection?.mileage || vehicle?.mileage || 0,
        fuelLevel: inspection?.fuel_level || "full",
        existingDamages: existingDamages || [],
        companyName,
        companyAddress,
        companyPhone,
        inspectedBy: inspection?.inspected_by,
        totalAmount: reservation.total_amount,
        depositAmount: rentalInvoice?.deposit_received || reservation.deposit_amount,
        paymentStatus,
        amountPaid,
        amountRemaining: reservation.total_amount - amountPaid,
        signatureUrl: inspection?.signature_url || contract?.signature_url,
        signedAt: inspection?.signed_at || contract?.signed_at,
        currencySymbol,
        inspectionPhotos: inspection?.photos || [],
        pickupLocationName: reservation.pickup_locations?.name,
        returnLocationName: reservation.return_locations?.name,
        dualCurrencyFmt: dualRate > 0 ? (amount: number) => ` (${dualSymbol}${(amount * dualRate).toFixed(2)})` : undefined,
        companySignatureUrl: getSetting("company_signature_url") || undefined,
        logoUrl: tenantLogoUrl,
      });

      pdfAttachments.push({
        filename: `Pickup-Report-${reservation.reservation_number}.pdf`,
        content: pickupPdf,
      });

      emailSubject = `Vehicle Pickup Confirmation - ${reservation.reservation_number}`;
      emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Vehicle Pickup Confirmation</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; padding: 20px 0; border-bottom: 2px solid #22c55e;">
    <h1 style="margin: 0; color: #22c55e; font-size: 24px;">Vehicle Pickup Complete ✓</h1>
  </div>

  <div style="padding: 20px 0;">
    <p>Dear ${client?.first_name || "Customer"},</p>
    <p>Your vehicle has been successfully picked up! Please find your pickup report attached.</p>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Pickup Details</h2>
    <table style="width: 100%;">
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Vehicle:</td>
        <td style="padding: 8px 0; font-weight: bold;">${vehicleName}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">License Plate:</td>
        <td style="padding: 8px 0;">${vehicle?.license_plate || "N/A"}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Mileage:</td>
        <td style="padding: 8px 0;">${(inspection?.mileage || vehicle?.mileage || 0).toLocaleString()} km</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Fuel Level:</td>
        <td style="padding: 8px 0;">${formatFuelLevel(inspection?.fuel_level || "full")}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Expected Return:</td>
        <td style="padding: 8px 0;">${formatDateShort(reservation.end_date)}</td>
      </tr>
    </table>
  </div>

  <div style="background: #fef3c7; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #f59e0b;">
    <h2 style="margin: 0 0 10px 0; font-size: 14px; color: #92400e;">📎 Documents Attached</h2>
    <p style="margin: 0; font-size: 14px; color: #78350f;">
      Your pickup report is attached. Please keep this for your records.
    </p>
  </div>

  <div style="padding: 20px 0; border-top: 1px solid #eee; margin-top: 20px;">
    <p style="margin: 0; color: #64748b; font-size: 14px;">
      Have a safe trip! If you have any questions, please contact us.
    </p>
    <p style="margin: 15px 0 0 0; color: #64748b; font-size: 14px;">
      Thank you for choosing ${companyName}!
    </p>
  </div>
</body>
</html>
      `;
    } else {
      // Return inspection
      // Fetch pickup inspection for comparison
      const { data: pickupInspections } = await supabase
        .from("vehicle_inspections")
        .select("*")
        .eq("reservation_id", reservationId)
        .eq("inspection_type", "pickup")
        .order("inspected_at", { ascending: false })
        .limit(1);
      const pickupInspection = pickupInspections?.[0] || null;

      // Fetch new damages reported during return (after pickup inspection)
      const { data: newDamages } = await supabase
        .from("damage_reports")
        .select("*")
        .eq("vehicle_id", vehicle.id)
        .eq("reservation_id", reservationId)
        .gte("reported_at", pickupInspection?.inspected_at || reservation.start_date);

      const returnPdf = await generateReturnDocumentPDF({
        reservationNumber: reservation.reservation_number,
        vehicleName,
        licensePlate: vehicle?.license_plate || "N/A",
        clientName: `${client?.first_name || ""} ${client?.last_name || ""}`.trim(),
        clientPhone: client?.phone || "N/A",
        pickupDate: pickupInspection?.inspected_at || reservation.start_date,
        returnDate: inspection?.inspected_at || new Date().toISOString(),
        pickupMileage: pickupInspection?.mileage || vehicle?.mileage || 0,
        returnMileage: inspection?.mileage || vehicle?.mileage || 0,
        pickupFuelLevel: pickupInspection?.fuel_level || "full",
        returnFuelLevel: inspection?.fuel_level || "full",
        newDamages: newDamages || [],
        companyName,
        companyAddress,
        companyPhone,
        inspectedBy: inspection?.inspected_by,
        signatureUrl: inspection?.signature_url,
        signedAt: inspection?.signed_at,
        inspectionPhotos: inspection?.photos || [],
        currencySymbol,
        companySignatureUrl: getSetting("company_signature_url") || undefined,
        logoUrl: tenantLogoUrl,
      });

      pdfAttachments.push({
        filename: `Return-Report-${reservation.reservation_number}.pdf`,
        content: returnPdf,
      });

      // Fetch settlement invoice and attach as PDF
      const { data: settlementInvoice } = await supabase
        .from("invoices")
        .select("*")
        .eq("reservation_id", reservationId)
        .eq("invoice_type", "settlement")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      // Use already-resolved currency settings
      const cs = currencySymbol;
      const taxRate = parseFloat(getSetting("tax_rate", "0"));

      if (settlementInvoice) {
        // Parse notes to extract settlement details
        const notes = settlementInvoice.notes || "";
        const noteLines = notes.split("\n");

        const parseAmount = (line: string): number => {
          const match = line.match(/:\s*([\d.]+)/);
          return match ? parseFloat(match[1]) : 0;
        };

        const depositHeld = parseAmount(noteLines.find((l: string) => l.startsWith("Deposit held:")) || "");
        const fuelLine = noteLines.find((l: string) => l.startsWith("Fuel surcharge:")) || "";
        const fuelSurcharge = parseAmount(fuelLine);
        const fuelDescRaw = fuelLine
          .replace(/Fuel surcharge:\s*[\d.]+\s*/, "")
          .replace(/^\(/, "")
          .replace(/\)$/, "")
          .trim();
        const fuelDesc = fuelDescRaw.replace(/^['"]+|['"]+$/g, "");
        const damageLine = noteLines.find((l: string) => l.startsWith("Damage costs:")) || "";
        const damageCosts = parseAmount(damageLine);
        const damageCountMatch = damageLine.match(/(\d+)\s*item/);
        const damageCount = damageCountMatch ? parseInt(damageCountMatch[1]) : 0;
        const depositApplied = parseAmount(noteLines.find((l: string) => l.startsWith("Deposit applied")) || "");
        const depositRefunded = parseAmount(noteLines.find((l: string) => l.startsWith("Deposit refunded:")) || "");
        const refundMethodMatch = (noteLines.find((l: string) => l.startsWith("Deposit refunded:")) || "").match(/via\s+(.+)/);
        const refundMethod = refundMethodMatch ? refundMethodMatch[1].trim().replace(/^['"]+|['"]+$/g, "") : undefined;
        const amountCollected = parseAmount(noteLines.find((l: string) => l.startsWith("Amount collected")) || "");
        const collectMethodMatch = (noteLines.find((l: string) => l.startsWith("Amount collected")) || "").match(/via\s+(.+)/);
        const collectMethod = collectMethodMatch ? collectMethodMatch[1].trim().replace(/^['"]+|['"]+$/g, "") : undefined;

        // Parse extra charges from notes
        const extraCharges: Array<{ description: string; amount: number }> = [];
        for (const line of noteLines) {
          if (line.startsWith("Extra:") && !line.startsWith("Extra charges total:")) {
            const match = line.match(/^Extra:\s*(.+):\s*([\d.]+)$/);
            if (match) {
              extraCharges.push({ description: match[1].trim(), amount: parseFloat(match[2]) || 0 });
            }
          }
        }
        const extraChargesTotal = parseAmount(noteLines.find((l: string) => l.startsWith("Extra charges total:")) || "");

        const settlementPdf = generateSettlementPDF({
          invoiceNumber: settlementInvoice.invoice_number,
          reservationNumber: reservation.reservation_number,
          clientName: `${client?.first_name || ""} ${client?.last_name || ""}`.trim(),
          clientPhone: client?.phone || "N/A",
          clientEmail: client?.email,
          vehicleName,
          licensePlate: vehicle?.license_plate || "N/A",
          companyName,
          companyAddress,
          companyPhone,
          companyEmail,
          companyKvk,
          companyCrib,
          depositHeld,
          fuelSurcharge,
          fuelDescription: fuelDesc || undefined,
          damageCosts,
          damageCount,
          extraCharges,
          extraChargesTotal,
          depositApplied,
          depositRefunded,
          refundMethod,
          amountDueFromCustomer: settlementInvoice.total_amount,
          amountCollected,
          paymentMethod: collectMethod || settlementInvoice.payment_method,
          paymentStatus: settlementInvoice.payment_status,
          taxAmount: settlementInvoice.tax_amount || 0,
          taxRate,
          currencySymbol: cs,
          notes: settlementInvoice.notes,
          dualCurrencyFmt: dualRate > 0 ? (amount: number) => ` (${dualSymbol}${(amount * dualRate).toFixed(2)})` : undefined,
          bankName,
          bankAccount,
          bankHolder,
          bicSwift,
          downpaymentEnabled,
        });

        pdfAttachments.push({
          filename: `Settlement-${settlementInvoice.invoice_number}.pdf`,
          content: settlementPdf,
        });
      }

      const distanceTraveled = (inspection?.mileage || 0) - (pickupInspection?.mileage || 0);
      const hasDamages = newDamages && newDamages.length > 0;
      const hasSettlement = !!settlementInvoice;

      emailSubject = `Vehicle Return Confirmation - ${reservation.reservation_number}`;
      emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Vehicle Return Confirmation</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; padding: 20px 0; border-bottom: 2px solid #2563eb;">
    <h1 style="margin: 0; color: #2563eb; font-size: 24px;">Vehicle Return Complete</h1>
  </div>

  <div style="padding: 20px 0;">
    <p>Dear ${client?.first_name || "Customer"},</p>
    <p>Your vehicle has been successfully returned. Please find your return report${hasSettlement ? " and final settlement" : ""} attached.</p>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Return Summary</h2>
    <table style="width: 100%;">
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Vehicle:</td>
        <td style="padding: 8px 0; font-weight: bold;">${vehicleName}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Return Mileage:</td>
        <td style="padding: 8px 0;">${(inspection?.mileage || 0).toLocaleString()} km</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Distance Traveled:</td>
        <td style="padding: 8px 0;">${distanceTraveled.toLocaleString()} km</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Fuel Level:</td>
        <td style="padding: 8px 0;">${formatFuelLevel(inspection?.fuel_level || "full")}</td>
      </tr>
    </table>
  </div>

  ${hasDamages ? `
  <div style="background: #fef2f2; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #ef4444;">
    <h2 style="margin: 0 0 10px 0; font-size: 14px; color: #991b1b;">⚠️ Damage Report</h2>
    <p style="margin: 0; font-size: 14px; color: #7f1d1d;">
      ${newDamages.length} new damage(s) were reported during the return inspection. 
      Details are included in the final settlement attached.
    </p>
  </div>
  ` : `
  <div style="background: #f0fdf4; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #22c55e;">
    <h2 style="margin: 0 0 10px 0; font-size: 14px; color: #166534;">✓ No Damage</h2>
    <p style="margin: 0; font-size: 14px; color: #15803d;">
      The vehicle was returned in good condition with no new damage reported.
    </p>
  </div>
  `}

  <div style="background: #fef3c7; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #f59e0b;">
    <h2 style="margin: 0 0 10px 0; font-size: 14px; color: #92400e;">📎 Documents Attached</h2>
    <p style="margin: 0; font-size: 14px; color: #78350f;">
      Your return report${hasSettlement ? " and final settlement are" : " is"} attached. Please keep for your records.
    </p>
  </div>

   ${getSetting("google_review_link") ? `
   <div style="background: #fffbeb; border-radius: 8px; padding: 20px; margin: 20px 0; text-align: center;">
     <p style="margin: 0 0 10px 0; font-size: 16px; font-weight: bold; color: #333;">⭐ Enjoyed your experience?</p>
     <p style="margin: 0 0 15px 0; font-size: 14px; color: #64748b;">We'd love to hear your feedback! A review helps us improve and helps others find us.</p>
     <a href="${getSetting("google_review_link")}" target="_blank" style="display: inline-block; background: #4285f4; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: bold; font-size: 14px;">Leave a Google Review</a>
   </div>
   ` : ""}

   <div style="padding: 20px 0; border-top: 1px solid #eee; margin-top: 20px;">
     <p style="margin: 0; color: #64748b; font-size: 14px;">
       Thank you for renting with us! We hope to see you again.
     </p>
     <p style="margin: 15px 0 0 0; color: #64748b; font-size: 14px;">
       Best regards,<br>${companyName}
     </p>
   </div>
</body>
</html>
      `;
    }

    // Send email
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      console.log("RESEND_API_KEY not configured. Email would be sent to:", targetEmail);
      return new Response(
        JSON.stringify({
          success: true,
          message: "Email logged (RESEND_API_KEY not configured)",
          recipientEmail: targetEmail,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const resendModule = await import("https://esm.sh/resend@2.0.0");
    const Resend = resendModule.Resend;
    const resend = new Resend(resendApiKey);

    // For return inspections with a settlement, send TO biller (if exists) and CC client
    const hasBiller = inspectionType === "return" && reservation.has_separate_biller && reservation.biller_email;
    
    const emailOptions: any = {
      from: `${emailSenderName} <noreply@suavecars.com>`,
      to: hasBiller ? [reservation.biller_email] : [targetEmail],
      subject: emailSubject,
      html: emailHtml,
      attachments: pdfAttachments,
    };

    // CC the client when sending to biller
    if (hasBiller && reservation.biller_email !== targetEmail) {
      emailOptions.cc = [targetEmail];
    }

    if (emailReplyTo) {
      emailOptions.reply_to = emailReplyTo;
    }

    const { error: emailError } = await resend.emails.send(emailOptions);

    if (emailError) {
      throw new Error(`Failed to send email: ${emailError.message}`);
    }

    console.log(`${inspectionType} email sent successfully to:`, targetEmail);

    return new Response(
      JSON.stringify({
        success: true,
        message: `${inspectionType === "pickup" ? "Pickup" : "Return"} confirmation email sent successfully`,
        recipientEmail: targetEmail,
        attachments: pdfAttachments.map(a => a.filename),
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error: any) {
    console.error("Error in send-inspection-email:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
});
