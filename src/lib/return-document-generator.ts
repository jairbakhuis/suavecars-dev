import jsPDF from "jspdf";
import { format } from "date-fns";
import { formatReservationDateTime } from "./date-time-utils";
import vehicleDiagramImage from "@/assets/vehicle-damage-diagram.png";
import { addLogoToHeader } from "./pdf-logo-helper";

function formatFuelLevel(level: string): string {
  const map: Record<string, string> = {
    empty: "Empty", two_eighths: "2/8", quarter: "2/8", three_eighths: "3/8",
    half: "4/8", four_eighths: "4/8", five_eighths: "5/8", six_eighths: "6/8",
    three_quarters: "6/8", seven_eighths: "7/8", full: "Full",
  };
  return map[level] || level.replace("_", " ");
}

export interface ReturnDamageMarker {
  id: number;
  x: number;
  y: number;
  damage_type: string;
  severity: "minor" | "moderate" | "severe";
  description: string;
  location: "exterior" | "interior";
}

export interface ReturnDocumentData {
  reservationNumber: string;
  vehicleName: string;
  licensePlate: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  pickupDate: Date;
  returnDate: Date;
  pickupMileage: number;
  returnMileage: number;
  pickupFuelLevel: string;
  returnFuelLevel: string;
  damageMarkers: ReturnDamageMarker[];
  signatureUrl?: string;
  signedAt?: Date;
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  inspectedBy?: string;
  logoUrl?: string;
  inspectionPhotos?: string[];
  companySignatureUrl?: string;
}

export async function generateReturnDocumentPdf(data: ReturnDocumentData): Promise<Blob> {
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
  pdf.text("VEHICLE RETURN REPORT", pageWidth / 2, y, { align: "center" });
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

  // Reservation & Client info
  pdf.setFontSize(10);
  pdf.setTextColor(102, 102, 102);
  pdf.text(`Reservation: ${data.reservationNumber}`, margin, y);
  pdf.text(`Return Date: ${formatReservationDateTime(data.returnDate, "MMMM d, yyyy HH:mm")}`, pageWidth - margin, y, { align: "right" });
  y += 6;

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

  // Comparison section
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.text("Pickup vs Return Comparison", margin, y);
  y += 8;

  // Table header
  pdf.setFillColor(245, 245, 245);
  pdf.rect(margin, y - 4, contentWidth, 8, "F");
  pdf.setFontSize(9);
  pdf.text("", margin + 3, y);
  pdf.text("Pickup", margin + contentWidth * 0.4, y);
  pdf.text("Return", margin + contentWidth * 0.7, y);
  y += 8;

  // Mileage row
  pdf.setFont("helvetica", "normal");
  pdf.text("Mileage", margin + 3, y);
  pdf.text(`${data.pickupMileage.toLocaleString()} km`, margin + contentWidth * 0.4, y);
  pdf.text(`${data.returnMileage.toLocaleString()} km`, margin + contentWidth * 0.7, y);
  y += 6;
  
  const distanceTraveled = data.returnMileage - data.pickupMileage;
  pdf.setTextColor(102, 102, 102);
  pdf.text(`Distance traveled: ${distanceTraveled.toLocaleString()} km`, margin + 3, y);
  pdf.setTextColor(51, 51, 51);
  y += 6;

  // Fuel row
  pdf.text("Fuel Level", margin + 3, y);
  pdf.text(formatFuelLevel(data.pickupFuelLevel), margin + contentWidth * 0.4, y);
  pdf.text(formatFuelLevel(data.returnFuelLevel), margin + contentWidth * 0.7, y);
  y += 10;

  // Damage Diagram Section
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.text("Damage Report - Exterior Locations", margin, y);
  y += 8;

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

    // Draw exterior damage markers
    const exteriorMarkers = data.damageMarkers.filter(m => m.location === "exterior");
    exteriorMarkers.forEach((marker, index) => {
      const markerX = diagramX + (marker.x / 100) * diagramWidth;
      const markerY = diagramY + (marker.y / 100) * diagramHeight;
      
      pdf.setFillColor(220, 38, 38);
      pdf.circle(markerX, markerY, 3, "F");
      pdf.setDrawColor(255, 255, 255);
      pdf.setLineWidth(0.5);
      pdf.circle(markerX, markerY, 3, "S");
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(6);
      pdf.setFont("helvetica", "bold");
      pdf.text((index + 1).toString(), markerX, markerY + 1.2, { align: "center" });
    });
  } catch (error) {
    console.error("Failed to load vehicle diagram:", error);
    pdf.setDrawColor(150, 150, 150);
    pdf.roundedRect(diagramX, diagramY, diagramWidth, diagramHeight, 5, 5);
    pdf.setFontSize(10);
    pdf.setTextColor(100, 100, 100);
    pdf.text("Vehicle Diagram", diagramX + diagramWidth / 2, diagramY + diagramHeight / 2, { align: "center" });
  }

  y = diagramY + diagramHeight + 10;

  // Exterior Damage Details
  const exteriorMarkers = data.damageMarkers.filter(m => m.location === "exterior");
  const interiorMarkers = data.damageMarkers.filter(m => m.location === "interior");

  checkPageBreak(40);
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(51, 51, 51);
  pdf.text("Exterior Damage Details", margin, y);
  y += 8;

  if (exteriorMarkers.length === 0) {
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "italic");
    pdf.setTextColor(34, 139, 34);
    pdf.text("No new exterior damage reported", margin, y);
    y += 8;
  } else {
    renderDamageTable(pdf, exteriorMarkers, margin, contentWidth, pageWidth, 0);
    y = pdf.internal.pageSize.getHeight() - margin - 80; // Estimate position after table
  }

  y += 6;
  checkPageBreak(40);

  // Interior Damage Details
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(51, 51, 51);
  pdf.text("Interior Damage Details", margin, y);
  y += 8;

  if (interiorMarkers.length === 0) {
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "italic");
    pdf.setTextColor(34, 139, 34);
    pdf.text("No new interior damage reported", margin, y);
    y += 8;
  } else {
    y = renderDamageTableInline(pdf, interiorMarkers, margin, contentWidth, pageWidth, exteriorMarkers.length, y);
  }

  y += 15;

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

  checkPageBreak(60);

  // Acknowledgment section
  pdf.setDrawColor(221, 221, 221);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 10;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(51, 51, 51);
  const ackText = "By signing below, the customer acknowledges and agrees that the vehicle has been returned and inspected. The damage report above accurately reflects any new damage found during the return inspection.";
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
  pdf.text(format(new Date(), "MMMM d, yyyy"), compSigX, y + 10);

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

function renderDamageTableInline(
  doc: jsPDF, 
  markers: ReturnDamageMarker[], 
  margin: number, 
  contentWidth: number, 
  pageWidth: number, 
  startIndex: number,
  startY: number
): number {
  let y = startY;
  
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
  markers.forEach((marker, index) => {
    doc.setTextColor(51, 51, 51);
    doc.text((startIndex + index + 1).toString(), margin + 3, y);
    doc.text(marker.damage_type.replace("_", " "), margin + 15, y);
    
    const severityColors: Record<string, [number, number, number]> = {
      minor: [34, 139, 34],
      moderate: [255, 165, 0],
      severe: [220, 38, 38],
    };
    const color = severityColors[marker.severity] || [51, 51, 51];
    doc.setTextColor(color[0], color[1], color[2]);
    doc.text(marker.severity.charAt(0).toUpperCase() + marker.severity.slice(1), margin + 50, y);
    
    doc.setTextColor(51, 51, 51);
    const descLines = doc.splitTextToSize(marker.description, contentWidth - 85);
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
  
  return y;
}

function renderDamageTable(
  doc: jsPDF, 
  markers: ReturnDamageMarker[], 
  margin: number, 
  contentWidth: number, 
  pageWidth: number, 
  startIndex: number
): void {
  let y = doc.internal.pageSize.getHeight() - margin - 60;
  renderDamageTableInline(doc, markers, margin, contentWidth, pageWidth, startIndex, y);
}

export async function downloadReturnDocument(data: ReturnDocumentData, filename?: string): Promise<void> {
  const blob = await generateReturnDocumentPdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `return-report-${data.reservationNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateReturnDocumentHtml(data: ReturnDocumentData): string {
  const exteriorMarkers = data.damageMarkers.filter(m => m.location === "exterior");
  const interiorMarkers = data.damageMarkers.filter(m => m.location === "interior");
  const distanceTraveled = data.returnMileage - data.pickupMileage;

  const generateDamageTable = (markers: ReturnDamageMarker[], startIndex: number, markerColor: string) => {
    if (markers.length === 0) {
      return '<p style="color: #228B22; font-style: italic;">No damage reported</p>';
    }
    return `
      <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
        <thead>
          <tr style="background: #f5f5f5;">
            <th style="text-align: left; padding: 8px; border: 1px solid #ddd; width: 30px;">#</th>
            <th style="text-align: left; padding: 8px; border: 1px solid #ddd;">Type</th>
            <th style="text-align: left; padding: 8px; border: 1px solid #ddd;">Severity</th>
            <th style="text-align: left; padding: 8px; border: 1px solid #ddd;">Description</th>
          </tr>
        </thead>
        <tbody>
          ${markers.map((marker, index) => {
            const severityColors: Record<string, string> = {
              minor: '#228B22',
              moderate: '#FFA500',
              severe: '#DC2626',
            };
            return `
              <tr>
                <td style="padding: 8px; border: 1px solid #ddd; text-align: center;">
                  <span style="display: inline-block; width: 20px; height: 20px; background: ${markerColor}; color: white; border-radius: 50%; font-size: 12px; line-height: 20px; text-align: center;">${startIndex + index + 1}</span>
                </td>
                <td style="padding: 8px; border: 1px solid #ddd; text-transform: capitalize;">${marker.damage_type.replace('_', ' ')}</td>
                <td style="padding: 8px; border: 1px solid #ddd; color: ${severityColors[marker.severity] || '#333'}; text-transform: capitalize; font-weight: bold;">${marker.severity}</td>
                <td style="padding: 8px; border: 1px solid #ddd;">${marker.description}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  };

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Vehicle Return Report - ${data.reservationNumber}</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          margin: 40px;
          color: #333;
          line-height: 1.6;
        }
        @media print {
          body { margin: 20px; }
        }
      </style>
    </head>
    <body>
      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 24px; color: #333; margin: 0;">VEHICLE RETURN REPORT</h1>
        <div style="border-bottom: 2px solid #333; margin: 15px 0;"></div>
        <p style="color: #666;">
          Reservation: ${data.reservationNumber} | Return Date: ${formatReservationDateTime(data.returnDate, "MMMM d, yyyy HH:mm")}
        </p>
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">VEHICLE & CLIENT INFORMATION</h3>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <p><strong>Vehicle:</strong> ${data.vehicleName}</p>
          <p><strong>License Plate:</strong> ${data.licensePlate}</p>
          <p><strong>Client:</strong> ${data.clientName}</p>
          <p><strong>Phone:</strong> ${data.clientPhone}</p>
        </div>
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">PICKUP VS RETURN COMPARISON</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #f5f5f5;">
              <th style="text-align: left; padding: 10px; border: 1px solid #ddd;"></th>
              <th style="text-align: left; padding: 10px; border: 1px solid #ddd;">Pickup</th>
              <th style="text-align: left; padding: 10px; border: 1px solid #ddd;">Return</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding: 10px; border: 1px solid #ddd;"><strong>Mileage</strong></td>
              <td style="padding: 10px; border: 1px solid #ddd;">${data.pickupMileage.toLocaleString()} km</td>
              <td style="padding: 10px; border: 1px solid #ddd;">${data.returnMileage.toLocaleString()} km</td>
            </tr>
            <tr>
              <td style="padding: 10px; border: 1px solid #ddd;"><strong>Fuel Level</strong></td>
              <td style="padding: 10px; border: 1px solid #ddd;">${formatFuelLevel(data.pickupFuelLevel)}</td>
              <td style="padding: 10px; border: 1px solid #ddd;">${formatFuelLevel(data.returnFuelLevel)}</td>
            </tr>
          </tbody>
        </table>
        <p style="color: #666; margin-top: 10px;"><strong>Distance Traveled:</strong> ${distanceTraveled.toLocaleString()} km</p>
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">EXTERIOR DAMAGE DETAILS</h3>
        ${generateDamageTable(exteriorMarkers, 0, '#DC2626')}
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">INTERIOR DAMAGE DETAILS</h3>
        ${generateDamageTable(interiorMarkers, exteriorMarkers.length, '#F97316')}
      </div>

      <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd;">
        <p style="font-size: 12px; color: #666; margin-bottom: 30px;">By signing below, the customer acknowledges and agrees that the vehicle has been returned and inspected. The damage report above accurately reflects any new damage found during the return inspection.</p>
        <div style="display: flex; justify-content: space-between; margin-top: 40px;">
          <div style="width: 45%;">
            ${data.signatureUrl 
              ? `<img src="${data.signatureUrl}" alt="Signature" style="max-width: 100%; height: 40px; object-fit: contain; margin-bottom: 5px;" />`
              : '<div style="height: 40px;"></div>'
            }
            <div style="border-bottom: 1px solid #333; margin-bottom: 5px;"></div>
            <p style="font-size: 12px; color: #666;">Customer Signature</p>
          </div>
          <div style="width: 45%;">
            ${data.signedAt 
              ? `<p style="font-size: 14px; margin-bottom: 5px;">${format(data.signedAt, "MMMM d, yyyy")}</p>`
              : '<div style="height: 40px;"></div>'
            }
            <div style="border-bottom: 1px solid #333; margin-bottom: 5px;"></div>
            <p style="font-size: 12px; color: #666;">Date</p>
          </div>
        </div>
        <div style="display: flex; justify-content: space-between; margin-top: 30px;">
          <div style="width: 45%;">
            ${data.inspectedBy 
              ? `<p style="font-size: 14px; margin-bottom: 5px;">${data.inspectedBy}</p>`
              : '<div style="height: 40px;"></div>'
            }
            <div style="border-bottom: 1px solid #333; margin-bottom: 5px;"></div>
            <p style="font-size: 12px; color: #666;">Inspector</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
}
