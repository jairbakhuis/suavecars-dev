import jsPDF from "jspdf";
import { format } from "date-fns";
import { formatReservationDateTime } from "./date-time-utils";
import vehicleDiagramImage from "@/assets/vehicle-damage-diagram.png";
import { formatCurrencySimple } from "@/hooks/use-currency";
import { addLogoToHeader } from "./pdf-logo-helper";

function formatFuelLevel(level: string): string {
  const map: Record<string, string> = {
    empty: "Empty", two_eighths: "2/8", quarter: "2/8", three_eighths: "3/8",
    half: "4/8", four_eighths: "4/8", five_eighths: "5/8", six_eighths: "6/8",
    three_quarters: "6/8", seven_eighths: "7/8", full: "Full",
  };
  return map[level] || level.replace("_", " ");
}

export interface ExistingDamageData {
  id: string;
  damage_type: string;
  severity: "minor" | "moderate" | "severe";
  description: string;
  location_on_vehicle: string | null;
  marker_x: number | null;
  marker_y: number | null;
  reported_at: string;
}

export interface PickupDocumentData {
  reservationNumber: string;
  contractNumber: string;
  vehicleName: string;
  licensePlate: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  pickupDate: Date;
  returnDate: Date;
  pickupMileage: number;
  fuelLevel: string;
  existingDamages: ExistingDamageData[];
  signatureUrl?: string;
  signedAt?: Date;
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  inspectedBy?: string;
  totalAmount: number;
  depositAmount?: number;
  // Payment status fields
  paymentStatus: "pending" | "paid" | "partial";
  amountPaid?: number;
  amountRemaining?: number;
  currencyCode?: string;
  logoUrl?: string;
  inspectionPhotos?: string[];
  companySignatureUrl?: string;
}

export async function generatePickupDocumentPdf(data: PickupDocumentData): Promise<Blob> {
  const fmt = (amount: number) => formatCurrencySimple(amount, data.currencyCode || "EUR");
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  // Add logo
  const logoHeight = await addLogoToHeader(pdf, data.logoUrl, margin, y);
  if (logoHeight > 0) y += logoHeight + 5;

  // Header
  pdf.setFontSize(20);
  pdf.setFont("helvetica", "bold");
  pdf.text("VEHICLE PICKUP REPORT", pageWidth / 2, y, { align: "center" });
  y += 10;

  pdf.setDrawColor(51, 51, 51);
  pdf.setLineWidth(0.5);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Company info
  pdf.setFontSize(10);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(51, 51, 51);
  pdf.text(data.companyName, margin, y);
  y += 5;
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(102, 102, 102);
  if (data.companyAddress) {
    pdf.text(data.companyAddress, margin, y);
    y += 4;
  }
  if (data.companyPhone) {
    pdf.text(`Phone: ${data.companyPhone}`, margin, y);
    y += 4;
  }
  y += 6;

  // Reservation & Contract info
  pdf.setFontSize(10);
  pdf.setTextColor(102, 102, 102);
  pdf.text(`Reservation: ${data.reservationNumber}`, margin, y);
  pdf.text(`Contract: ${data.contractNumber}`, pageWidth / 2, y);
  y += 5;
  pdf.text(`Pickup Date: ${formatReservationDateTime(data.pickupDate, "MMMM d, yyyy HH:mm")}`, margin, y);
  y += 8;

  // Vehicle & Client info
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(51, 51, 51);
  pdf.text("Vehicle Information", margin, y);
  y += 6;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");
  pdf.text(`Vehicle: ${data.vehicleName}`, margin, y);
  pdf.text(`License Plate: ${data.licensePlate}`, pageWidth / 2, y);
  y += 5;
  pdf.text(`Client: ${data.clientName}`, margin, y);
  pdf.text(`Phone: ${data.clientPhone}`, pageWidth / 2, y);
  y += 10;

  // Pickup Condition
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.text("Pickup Condition", margin, y);
  y += 8;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");
  pdf.text(`Mileage: ${data.pickupMileage.toLocaleString()} km`, margin, y);
  pdf.text(`Fuel Level: ${formatFuelLevel(data.fuelLevel)}`, pageWidth / 2, y);
  y += 10;

  // Rental Summary
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.text("Rental Summary", margin, y);
  y += 8;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");
  pdf.text(`Expected Return: ${formatReservationDateTime(data.returnDate, "MMMM d, yyyy HH:mm")}`, margin, y);
  y += 5;
  pdf.text(`Total Amount: ${fmt(data.totalAmount)}`, margin, y);
  if (data.depositAmount && data.depositAmount > 0) {
    pdf.text(`Security Deposit: ${fmt(data.depositAmount)}`, pageWidth / 2, y);
  }
  y += 10;

  // Payment Status Section
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.text("Payment Status", margin, y);
  y += 8;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");

  // Payment status badge styling
  const statusColors: Record<string, { bg: [number, number, number]; text: [number, number, number]; label: string }> = {
    paid: { bg: [34, 197, 94], text: [255, 255, 255], label: "FULLY PAID" },
    partial: { bg: [245, 158, 11], text: [255, 255, 255], label: "PARTIALLY PAID" },
    pending: { bg: [239, 68, 68], text: [255, 255, 255], label: "PENDING" },
  };

  const status = statusColors[data.paymentStatus] || statusColors.pending;
  
  // Draw status badge
  const badgeWidth = 30;
  const badgeHeight = 6;
  pdf.setFillColor(status.bg[0], status.bg[1], status.bg[2]);
  pdf.roundedRect(margin, y - 4, badgeWidth, badgeHeight, 1, 1, "F");
  pdf.setTextColor(status.text[0], status.text[1], status.text[2]);
  pdf.setFontSize(7);
  pdf.setFont("helvetica", "bold");
  pdf.text(status.label, margin + badgeWidth / 2, y - 0.5, { align: "center" });

  pdf.setTextColor(51, 51, 51);
  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");

  if (data.paymentStatus === "paid") {
    pdf.text(`Amount Paid: ${fmt(data.totalAmount)}`, margin + badgeWidth + 5, y);
  } else if (data.paymentStatus === "partial") {
    const amountPaid = data.amountPaid || 0;
    const amountRemaining = data.amountRemaining || (data.totalAmount - amountPaid);
    pdf.text(`Amount Paid: ${fmt(amountPaid)}`, margin + badgeWidth + 5, y);
    y += 5;
    pdf.setTextColor(220, 38, 38);
    pdf.text(`Remaining Balance: ${fmt(amountRemaining)}`, margin, y);
    pdf.setTextColor(51, 51, 51);
  } else {
    pdf.text(`Amount Due: ${fmt(data.totalAmount)}`, margin + badgeWidth + 5, y);
  }
  y += 10;

  // Pre-existing Damages Section
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.text("Pre-existing Vehicle Condition", margin, y);
  y += 8;

  const exteriorDamages = data.existingDamages.filter(
    (d) => d.location_on_vehicle === "exterior" && d.marker_x !== null && d.marker_y !== null
  );
  const interiorDamages = data.existingDamages.filter(
    (d) => d.location_on_vehicle === "interior" || d.marker_x === null
  );

  if (data.existingDamages.length === 0) {
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "italic");
    pdf.setTextColor(34, 139, 34);
    pdf.text("No pre-existing damage - Vehicle in excellent condition", margin, y);
    pdf.setTextColor(51, 51, 51);
    y += 10;
  } else {
    // Draw vehicle diagram with existing damage markers
    const diagramX = margin;
    const diagramY = y;
    const diagramWidth = contentWidth;
    const diagramHeight = 80;

    try {
      const response = await fetch(vehicleDiagramImage);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });

      pdf.addImage(base64, "PNG", diagramX, diagramY, diagramWidth, diagramHeight);

      // Draw existing damage markers (amber/orange color with "E" for existing)
      exteriorDamages.forEach((damage, index) => {
        if (damage.marker_x !== null && damage.marker_y !== null) {
          const markerX = diagramX + (damage.marker_x / 100) * diagramWidth;
          const markerY = diagramY + (damage.marker_y / 100) * diagramHeight;

          // Amber/orange color for existing damages
          pdf.setFillColor(245, 158, 11);
          pdf.circle(markerX, markerY, 3, "F");
          pdf.setDrawColor(255, 255, 255);
          pdf.setLineWidth(0.5);
          pdf.circle(markerX, markerY, 3, "S");
          pdf.setTextColor(255, 255, 255);
          pdf.setFontSize(6);
          pdf.setFont("helvetica", "bold");
          pdf.text("E", markerX, markerY + 1.2, { align: "center" });
        }
      });
    } catch (error) {
      console.error("Failed to load vehicle diagram:", error);
      pdf.setDrawColor(150, 150, 150);
      pdf.roundedRect(diagramX, diagramY, diagramWidth, diagramHeight, 5, 5);
      pdf.setFontSize(10);
      pdf.setTextColor(100, 100, 100);
      pdf.text("Vehicle Diagram", diagramX + diagramWidth / 2, diagramY + diagramHeight / 2, {
        align: "center",
      });
    }

    y = diagramY + diagramHeight + 10;

    // Damage Details Table
    checkPageBreak(40);
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(51, 51, 51);
    pdf.text("Pre-existing Damage Details", margin, y);
    y += 8;

    // Table header
    pdf.setFillColor(245, 245, 245);
    pdf.rect(margin, y - 4, contentWidth, 8, "F");
    pdf.setFontSize(9);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(51, 51, 51);
    pdf.text("#", margin + 3, y);
    pdf.text("Type", margin + 15, y);
    pdf.text("Severity", margin + 50, y);
    pdf.text("Description", margin + 85, y);
    y += 8;

    pdf.setFont("helvetica", "normal");
    data.existingDamages.forEach((damage, index) => {
      checkPageBreak(10);
      pdf.setTextColor(51, 51, 51);
      pdf.text((index + 1).toString(), margin + 3, y);
      pdf.text(damage.damage_type.replace("_", " "), margin + 15, y);

      const severityColors: Record<string, [number, number, number]> = {
        minor: [34, 139, 34],
        moderate: [255, 165, 0],
        severe: [220, 38, 38],
      };
      const color = severityColors[damage.severity] || [51, 51, 51];
      pdf.setTextColor(color[0], color[1], color[2]);
      pdf.text(damage.severity.charAt(0).toUpperCase() + damage.severity.slice(1), margin + 50, y);

      pdf.setTextColor(51, 51, 51);
      const descLines = pdf.splitTextToSize(damage.description || "No description", contentWidth - 85);
      pdf.text(descLines[0], margin + 85, y);
      y += 6;

      if (descLines.length > 1) {
        for (let i = 1; i < descLines.length; i++) {
          pdf.text(descLines[i], margin + 85, y);
          y += 5;
        }
      }

      pdf.setDrawColor(229, 231, 235);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 3;
    });
  }

  y += 10;
  checkPageBreak(75);

  // Compact damage diagram before signature
  pdf.setFontSize(10);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(51, 51, 51);
  pdf.text("Vehicle Condition at Pickup", margin, y);
  y += 5;

  const compactDiagramX = margin;
  const compactDiagramY = y;
  const compactDiagramWidth = contentWidth * 0.6;
  const compactDiagramHeight = 45;

  try {
    const response = await fetch(vehicleDiagramImage);
    const blob = await response.blob();
    const base64 = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });

    pdf.addImage(base64, "PNG", compactDiagramX, compactDiagramY, compactDiagramWidth, compactDiagramHeight);

    exteriorDamages.forEach((damage) => {
      if (damage.marker_x !== null && damage.marker_y !== null) {
        const mx = compactDiagramX + (damage.marker_x / 100) * compactDiagramWidth;
        const my = compactDiagramY + (damage.marker_y / 100) * compactDiagramHeight;
        pdf.setFillColor(245, 158, 11);
        pdf.circle(mx, my, 2.5, "F");
        pdf.setDrawColor(255, 255, 255);
        pdf.setLineWidth(0.4);
        pdf.circle(mx, my, 2.5, "S");
        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(5);
        pdf.setFont("helvetica", "bold");
        pdf.text("E", mx, my + 1, { align: "center" });
      }
    });
  } catch (error) {
    console.error("Failed to load compact vehicle diagram:", error);
  }

  y = compactDiagramY + compactDiagramHeight + 8;

  // Inspection Photos Section
  if (data.inspectionPhotos && data.inspectionPhotos.length > 0) {
    checkPageBreak(50);
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(51, 51, 51);
    pdf.text("Inspection Photos", margin, y);
    y += 6;

    const photoWidth = 40;
    const photoHeight = 30;
    const photosPerRow = Math.floor(contentWidth / (photoWidth + 5));
    let photoX = margin;

    for (let i = 0; i < data.inspectionPhotos.length; i++) {
      if (i > 0 && i % photosPerRow === 0) {
        photoX = margin;
        y += photoHeight + 5;
        checkPageBreak(photoHeight + 10);
      }

      try {
        const photoResponse = await fetch(data.inspectionPhotos[i]);
        const photoBlob = await photoResponse.blob();
        const photoBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(photoBlob);
        });
        pdf.addImage(photoBase64, "JPEG", photoX, y, photoWidth, photoHeight);
      } catch (e) {
        // Draw placeholder if image fails
        pdf.setDrawColor(200, 200, 200);
        pdf.rect(photoX, y, photoWidth, photoHeight);
        pdf.setFontSize(7);
        pdf.setTextColor(150, 150, 150);
        pdf.text("Photo", photoX + photoWidth / 2, y + photoHeight / 2, { align: "center" });
      }
      photoX += photoWidth + 5;
    }
    y += photoHeight + 10;
  }

  // Acknowledgment section
  pdf.setDrawColor(221, 221, 221);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 10;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(51, 51, 51);
  const ackText =
    "By signing below, the customer acknowledges receiving the vehicle in the condition described above. Any pre-existing damages noted have been reviewed and accepted. The customer agrees to return the vehicle in the same condition, subject to normal wear and tear.";
  const ackLines = pdf.splitTextToSize(ackText, contentWidth);
  ackLines.forEach((line: string) => {
    pdf.text(line, margin, y);
    y += 5;
  });

  y += 20;

  // Signature boxes
  const sigBoxWidth = (contentWidth - 20) / 2;

  if (data.signatureUrl) {
    try {
      const sigResponse = await fetch(data.signatureUrl);
      const sigBlob = await sigResponse.blob();
      const sigBase64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(sigBlob);
      });
      pdf.addImage(sigBase64, "PNG", margin, y - 25, sigBoxWidth, 25);
    } catch (e) {
      console.error("Failed to add signature image:", e);
    }
  }

  pdf.setDrawColor(51, 51, 51);
  pdf.line(margin, y, margin + sigBoxWidth, y);
  pdf.setFontSize(8);
  pdf.setTextColor(102, 102, 102);
  pdf.text("Customer Signature", margin, y + 5);

  pdf.line(pageWidth - margin - sigBoxWidth, y, pageWidth - margin, y);
  pdf.text("Date", pageWidth - margin - sigBoxWidth, y + 5);

  if (data.signedAt) {
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(51, 51, 51);
    pdf.text(format(data.signedAt, "MMMM d, yyyy"), pageWidth - margin - sigBoxWidth, y - 5);
  }

  y += 15;

  // Company signature
  const compSigX = pageWidth - margin - sigBoxWidth;
  if (data.companySignatureUrl) {
    try {
      const compSigResponse = await fetch(data.companySignatureUrl);
      const compSigBlob = await compSigResponse.blob();
      const compSigBase64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(compSigBlob);
      });
      pdf.addImage(compSigBase64, "PNG", compSigX, y - 25, sigBoxWidth, 25);
    } catch (e) {
      console.error("Failed to add company signature:", e);
    }
  }

  pdf.setDrawColor(51, 51, 51);
  pdf.line(compSigX, y, pageWidth - margin, y);
  pdf.setFontSize(8);
  pdf.setTextColor(102, 102, 102);
  pdf.text(`For ${data.companyName}`, compSigX, y + 5);

  // Company date
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(51, 51, 51);
  pdf.text(format(new Date(), "MMMM d, yyyy"), compSigX + sigBoxWidth + 5 > pageWidth - margin ? compSigX : compSigX, y + 10);

  // Inspector signature
  y += 20;
  pdf.setDrawColor(51, 51, 51);
  pdf.line(margin, y, margin + sigBoxWidth, y);
  pdf.setFontSize(8);
  pdf.setTextColor(102, 102, 102);
  pdf.text("Inspector", margin, y + 5);
  if (data.inspectedBy) {
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(51, 51, 51);
    pdf.text(data.inspectedBy, margin, y - 5);
  }

  return pdf.output("blob");
}

export async function downloadPickupDocument(
  data: PickupDocumentData,
  filename?: string
): Promise<void> {
  const blob = await generatePickupDocumentPdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `pickup-report-${data.reservationNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
