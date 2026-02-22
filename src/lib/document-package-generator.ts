import jsPDF from "jspdf";
import { format } from "date-fns";
import { ContractData, TERMS_AND_CONDITIONS, processContractTemplate } from "./contract-template";
import vehicleDiagramImage from "@/assets/vehicle-damage-diagram.png";
import { formatCurrencySimple } from "@/hooks/use-currency";
import { addLogoToHeader } from "./pdf-logo-helper";

export interface InvoiceData {
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate?: Date;
  clientName: string;
  clientAddress?: string;
  clientPhone: string;
  clientEmail?: string;
  reservationNumber: string;
  contractNumber: string;
  vehicle: string;
  licensePlate: string;
  rentalPeriod: { start: Date; end: Date };
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  depositAmount?: number;
  companyInfo: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
  };
}

export interface DamageMarkerData {
  id: number;
  x: number;
  y: number;
  damage_type: string;
  severity: "minor" | "moderate" | "severe";
  description: string;
  location: "exterior" | "interior";
}

export interface DocumentPackageData {
  invoice: InvoiceData;
  contract: ContractData;
  customTemplate?: string;
  damageMarkers?: DamageMarkerData[];
  vehicleName?: string;
  licensePlate?: string;
  inspectionDate?: Date;
  signatureUrl?: string;
  signedAt?: Date;
  currencyCode?: string;
  logoUrl?: string;
}

async function generateInvoicePage(doc: jsPDF, data: InvoiceData, currencyCode: string = "EUR", logoUrl?: string): Promise<number> {
  const fmt = (amount: number) => formatCurrencySimple(amount, currencyCode);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Helper for page breaks
  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Add logo
  const logoHeight = await addLogoToHeader(doc, logoUrl, margin, y);
  if (logoHeight > 0) y += logoHeight + 5;

  // Header - INVOICE
  doc.setFontSize(24);
  doc.setFont("helvetica", "bold");
  doc.text("INVOICE", pageWidth / 2, y, { align: "center" });
  y += 12;

  // Invoice number and date
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  doc.text(`Invoice #: ${data.invoiceNumber}`, margin, y);
  doc.text(`Date: ${format(data.invoiceDate, "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
  y += 6;
  if (data.dueDate) {
    doc.text(`Due Date: ${format(data.dueDate, "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
  }
  y += 12;

  // Line separator
  doc.setDrawColor(221, 221, 221);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  // Company info
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text(data.companyInfo.name, margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (data.companyInfo.address) {
    doc.text(data.companyInfo.address, margin, y);
    y += 4;
  }
  if (data.companyInfo.phone) {
    doc.text(`Phone: ${data.companyInfo.phone}`, margin, y);
    y += 4;
  }
  if (data.companyInfo.email) {
    doc.text(`Email: ${data.companyInfo.email}`, margin, y);
    y += 4;
  }
  y += 8;

  // Bill To section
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
  if (data.clientAddress) {
    doc.text(data.clientAddress, margin, y);
    y += 4;
  }
  doc.text(`Phone: ${data.clientPhone}`, margin, y);
  y += 4;
  if (data.clientEmail) {
    doc.text(`Email: ${data.clientEmail}`, margin, y);
    y += 4;
  }
  y += 8;

  // Reference numbers
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text(`Reservation: ${data.reservationNumber}`, margin, y);
  doc.text(`Contract: ${data.contractNumber}`, pageWidth / 2, y);
  y += 6;

  // Vehicle and rental period
  doc.text(`Vehicle: ${data.vehicle} (${data.licensePlate})`, margin, y);
  y += 5;
  doc.text(
    `Rental Period: ${format(data.rentalPeriod.start, "MMM d, yyyy")} - ${format(data.rentalPeriod.end, "MMM d, yyyy")}`,
    margin,
    y
  );
  y += 12;

  // Items table header
  doc.setFillColor(245, 245, 245);
  doc.rect(margin, y - 4, contentWidth, 10, "F");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Description", margin + 3, y + 2);
  doc.text("Qty", pageWidth - margin - 70, y + 2, { align: "right" });
  doc.text("Unit Price", pageWidth - margin - 40, y + 2, { align: "right" });
  doc.text("Amount", pageWidth - margin - 3, y + 2, { align: "right" });
  y += 10;

  // Line items
  doc.setFont("helvetica", "normal");
  data.lineItems.forEach((item) => {
    checkPageBreak(8);
    doc.setTextColor(51, 51, 51);
    doc.text(item.description, margin + 3, y);
    doc.text(item.quantity.toString(), pageWidth - margin - 70, y, { align: "right" });
    doc.text(fmt(item.unitPrice), pageWidth - margin - 40, y, { align: "right" });
    doc.text(fmt(item.total), pageWidth - margin - 3, y, { align: "right" });
    y += 6;
    // Separator line
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.1);
    doc.line(margin, y - 1, pageWidth - margin, y - 1);
  });

  y += 6;

  // Totals section
  const totalsX = pageWidth - margin - 60;
  
  // Subtotal
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text("Subtotal:", totalsX, y);
  doc.setTextColor(51, 51, 51);
  doc.text(fmt(data.subtotal), pageWidth - margin - 3, y, { align: "right" });
  y += 6;

  // Tax (if applicable)
  if (data.taxRate > 0 && data.taxAmount > 0) {
    doc.setTextColor(102, 102, 102);
    doc.text(`Tax (${data.taxRate}%):`, totalsX, y);
    doc.setTextColor(51, 51, 51);
    doc.text(fmt(data.taxAmount), pageWidth - margin - 3, y, { align: "right" });
    y += 6;
  }

  // Total
  y += 2;
  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(totalsX - 10, y, pageWidth - margin, y);
  y += 8;
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL:", totalsX, y);
  doc.text(fmt(data.total), pageWidth - margin - 3, y, { align: "right" });
  y += 10;

  // Deposit note (if applicable)
  if (data.depositAmount && data.depositAmount > 0) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(102, 102, 102);
    doc.text(`Security Deposit (refundable): ${fmt(data.depositAmount)}`, totalsX - 30, y);
    y += 8;
  }

  // Payment terms
  y += 10;
  checkPageBreak(20);
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text("Payment Terms: Due upon receipt", margin, y);
  y += 5;
  doc.text("Thank you for your business!", margin, y);

  return y;
}

async function generateContractPage(doc: jsPDF, data: ContractData, customTemplate?: string, currencyCode: string = "EUR", logoUrl?: string): Promise<void> {
  const fmt = (amount: number) => formatCurrencySimple(amount, currencyCode);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Helper for page breaks
  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Add logo
  const logoHeight = await addLogoToHeader(doc, logoUrl, margin, y);
  if (logoHeight > 0) y += logoHeight + 5;

  // If custom template, render it
  if (customTemplate) {
    const processedText = processContractTemplate(customTemplate, data);

    // Header
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("VEHICLE RENTAL AGREEMENT", pageWidth / 2, y, { align: "center" });
    y += 8;

    // Line under header
    doc.setDrawColor(51, 51, 51);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    // Contract info
    doc.setFontSize(10);
    doc.text(`Contract: ${data.contractNumber}`, margin, y);
    doc.text(`Date: ${format(data.date, "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
    y += 12;

    // Render the custom template text
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 51, 51);

    const lines = processedText.split("\n");
    lines.forEach((line) => {
      checkPageBreak(6);

      // Check if it's a header line
      const isHeader = /^[A-Z][A-Z\s\/&]+$/.test(line.trim()) && line.trim().length > 2;

      if (isHeader) {
        y += 4;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.text(line.trim(), margin, y);
        y += 6;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
      } else if (line.trim() === "") {
        y += 3;
      } else {
        const wrappedLines = doc.splitTextToSize(line, contentWidth);
        wrappedLines.forEach((wLine: string) => {
          checkPageBreak(5);
          doc.text(wLine, margin, y);
          y += 5;
        });
      }
    });
  } else {
    // Fallback to structured format when no custom template
    // Header
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text("VEHICLE RENTAL AGREEMENT", pageWidth / 2, y, { align: "center" });
    y += 10;

    doc.setDrawColor(51, 51, 51);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    // Contract info
    doc.setFontSize(10);
    doc.text(`Contract Number: ${data.contractNumber}`, margin, y);
    doc.text(`Date: ${format(data.date, "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
    y += 12;

    // Section helper
    const addSection = (title: string) => {
      checkPageBreak(20);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(102, 102, 102);
      doc.text(title.toUpperCase(), margin, y);
      y += 2;
      doc.setDrawColor(221, 221, 221);
      doc.setLineWidth(0.3);
      doc.line(margin, y, pageWidth - margin, y);
      y += 6;
      doc.setTextColor(51, 51, 51);
    };

    const addInfoRow = (label: string, value: string, col: 1 | 2 = 1) => {
      doc.setFontSize(9);
      const xOffset = col === 1 ? margin : pageWidth / 2;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(102, 102, 102);
      doc.text(label, xOffset, y);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(51, 51, 51);
      doc.text(value, xOffset + 35, y);
    };

    // Lessee Information
    addSection("Lessee Information");
    addInfoRow("Name:", data.clientName, 1);
    addInfoRow("Phone:", data.clientPhone, 2);
    y += 5;
    addInfoRow("Email:", data.clientEmail || "N/A", 1);
    if (data.clientAddress) {
      addInfoRow("Address:", data.clientAddress, 2);
    }
    y += 10;

    // Vehicle Information
    addSection("Vehicle Information");
    const vehicleInfo = `${data.vehicleBrand} ${data.vehicleModel}${data.vehicleYear ? ` (${data.vehicleYear})` : ""}`;
    addInfoRow("Make/Model:", vehicleInfo, 1);
    addInfoRow("Plate:", data.vehicleLicensePlate, 2);
    y += 10;

    // Rental Period
    addSection("Rental Period");
    const pickupText = `${format(data.startDate, "MMMM d, yyyy")}${data.pickupLocation ? ` at ${data.pickupLocation}` : ""}`;
    const returnText = `${format(data.endDate, "MMMM d, yyyy")}${data.returnLocation ? ` at ${data.returnLocation}` : ""}`;
    addInfoRow("Pickup:", pickupText, 1);
    y += 5;
    addInfoRow("Return:", returnText, 1);
    y += 5;
    addInfoRow("Duration:", `${data.rentalDays} day${data.rentalDays !== 1 ? "s" : ""}`, 1);
    y += 10;

    // Rental Charges
    addSection("Rental Charges");
    doc.setFillColor(245, 245, 245);
    doc.rect(margin, y - 3, contentWidth, 7, "F");
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("Description", margin + 2, y);
    doc.text("Amount", pageWidth - margin - 2, y, { align: "right" });
    y += 7;

    const addChargeRow = (description: string, amount: string) => {
      checkPageBreak(7);
      doc.setFont("helvetica", "normal");
      doc.text(description, margin + 2, y);
      doc.text(amount, pageWidth - margin - 2, y, { align: "right" });
      doc.setDrawColor(229, 231, 235);
      doc.line(margin, y + 2, pageWidth - margin, y + 2);
      y += 7;
    };

    addChargeRow(`Daily Rate: ${fmt(data.dailyRate)} × ${data.rentalDays} days`, fmt(data.rentalSubtotal));
    data.extras.forEach((extra) => {
      addChargeRow(`${extra.name} (x${extra.quantity})`, fmt(extra.totalPrice));
    });
    if (data.pickupFee > 0) {
      addChargeRow("Pickup Fee", fmt(data.pickupFee));
    }
    if (data.dropoffFee > 0) {
      addChargeRow("Drop-off Fee", fmt(data.dropoffFee));
    }
    if (data.taxAmount && data.taxAmount > 0) {
      addChargeRow(`Tax (${data.taxRate || 0}%)`, fmt(data.taxAmount));
    }

    // Total
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("TOTAL", margin + 2, y + 2);
    doc.text(fmt(data.totalAmount), pageWidth - margin - 2, y + 2, { align: "right" });
    y += 8;

    if (data.depositAmount) {
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(102, 102, 102);
      doc.text("Security Deposit (refundable)", margin + 2, y);
      doc.text(fmt(data.depositAmount), pageWidth - margin - 2, y, { align: "right" });
      doc.setTextColor(51, 51, 51);
      y += 5;
    }
    y += 8;

    // Terms and Conditions
    checkPageBreak(50);
    addSection("Terms and Conditions");
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(85, 85, 85);

    TERMS_AND_CONDITIONS.forEach((term, index) => {
      checkPageBreak(12);
      const text = `${index + 1}. ${term}`;
      const lines = doc.splitTextToSize(text, contentWidth - 5);
      lines.forEach((line: string) => {
        checkPageBreak(5);
        doc.text(line, margin, y);
        y += 4;
      });
      y += 2;
    });
  }

  // Add acceptance note at the end (no signature boxes since customer agreed during checkout)
  y += 10;
  checkPageBreak(20);
  doc.setDrawColor(221, 221, 221);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  doc.setFontSize(9);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(102, 102, 102);
  const acceptanceText = "By completing the online booking, the customer has read, understood, and agreed to all terms and conditions of this rental agreement.";
  const acceptanceLines = doc.splitTextToSize(acceptanceText, contentWidth);
  acceptanceLines.forEach((line: string) => {
    doc.text(line, margin, y);
    y += 4;
  });
}

async function generateDamageReportPage(doc: jsPDF, data: DocumentPackageData): Promise<void> {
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

  // Header
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("VEHICLE CONDITION REPORT", pageWidth / 2, y, { align: "center" });
  y += 10;

  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Vehicle info
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (data.vehicleName) {
    doc.text(`Vehicle: ${data.vehicleName}`, margin, y);
  }
  if (data.licensePlate) {
    doc.text(`License Plate: ${data.licensePlate}`, pageWidth - margin, y, { align: "right" });
  }
  y += 6;
  if (data.inspectionDate) {
    doc.text(`Inspection Date: ${format(data.inspectionDate, "MMMM d, yyyy HH:mm")}`, margin, y);
  }
  y += 12;

  // Vehicle Diagram Section
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Damage Locations", margin, y);
  y += 8;

  // Load and add the vehicle diagram image
  const diagramX = margin;
  const diagramY = y;
  const diagramWidth = contentWidth;
  const diagramHeight = 100; // Proportional height for the diagram

  try {
    // Convert image to base64 for embedding in PDF
    const response = await fetch(vehicleDiagramImage);
    const blob = await response.blob();
    const base64 = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });

    // Add the vehicle diagram image
    doc.addImage(base64, "PNG", diagramX, diagramY, diagramWidth, diagramHeight);

    // Draw damage markers on top of the image
    const markers = data.damageMarkers || [];
    markers.forEach((marker, index) => {
      const markerX = diagramX + (marker.x / 100) * diagramWidth;
      const markerY = diagramY + (marker.y / 100) * diagramHeight;
      
      // Draw red circle marker
      doc.setFillColor(220, 38, 38); // Red
      doc.circle(markerX, markerY, 3, "F");
      
      // Add white border for visibility
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.5);
      doc.circle(markerX, markerY, 3, "S");
      
      // Add number label
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(6);
      doc.setFont("helvetica", "bold");
      doc.text((index + 1).toString(), markerX, markerY + 1.2, { align: "center" });
    });
  } catch (error) {
    console.error("Failed to load vehicle diagram image:", error);
    
    // Fallback to simplified rectangle if image fails to load
    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(1);
    doc.roundedRect(diagramX + 20, diagramY, diagramWidth - 40, diagramHeight, 10, 10);
    
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text("Vehicle Diagram", diagramX + diagramWidth / 2, diagramY + diagramHeight / 2, { align: "center" });
    
    // Draw markers on fallback diagram
    const markers = data.damageMarkers || [];
    markers.forEach((marker, index) => {
      const markerX = diagramX + 20 + (marker.x / 100) * (diagramWidth - 40);
      const markerY = diagramY + (marker.y / 100) * diagramHeight;
      
      doc.setFillColor(220, 38, 38);
      doc.circle(markerX, markerY, 3, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(6);
      doc.text((index + 1).toString(), markerX, markerY + 1.2, { align: "center" });
    });
  }

  y = diagramY + diagramHeight + 10;

  const allMarkers = data.damageMarkers || [];
  const exteriorMarkers = allMarkers.filter(m => m.location === "exterior");
  const interiorMarkers = allMarkers.filter(m => m.location === "interior");

  // Helper function to render damage table
  const renderDamageTable = (markers: typeof allMarkers, startIndex: number) => {
    if (markers.length === 0) return startIndex;
    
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

    // Table rows
    doc.setFont("helvetica", "normal");
    markers.forEach((marker, index) => {
      checkPageBreak(8);
      doc.setTextColor(51, 51, 51);
      doc.text((startIndex + index + 1).toString(), margin + 3, y);
      doc.text(marker.damage_type.replace("_", " "), margin + 15, y);
      
      // Color-coded severity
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
      
      // Additional description lines
      if (descLines.length > 1) {
        for (let i = 1; i < descLines.length; i++) {
          checkPageBreak(5);
          doc.text(descLines[i], margin + 85, y);
          y += 5;
        }
      }
      
      doc.setDrawColor(229, 231, 235);
      doc.line(margin, y, pageWidth - margin, y);
      y += 3;
    });
    
    return startIndex + markers.length;
  };

  // Exterior Damage Section
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Exterior Damage Details", margin, y);
  y += 8;

  if (exteriorMarkers.length === 0) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(34, 139, 34); // Green
    doc.text("No exterior damage reported", margin, y);
    y += 10;
  } else {
    renderDamageTable(exteriorMarkers, 0);
  }

  y += 10;
  checkPageBreak(40);

  // Interior Damage Section
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Interior Damage Details", margin, y);
  y += 8;

  if (interiorMarkers.length === 0) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(34, 139, 34); // Green
    doc.text("No interior damage reported", margin, y);
    y += 10;
  } else {
    renderDamageTable(interiorMarkers, exteriorMarkers.length);
  }

  y += 15;
  checkPageBreak(50);

  // Acknowledgment section
  doc.setDrawColor(221, 221, 221);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);
  const ackText = "By signing below, the customer acknowledges and agrees that they have inspected the vehicle and that the condition report above accurately reflects the state of the vehicle at the time of pickup.";
  const ackLines = doc.splitTextToSize(ackText, contentWidth);
  ackLines.forEach((line: string) => {
    doc.text(line, margin, y);
    y += 5;
  });

  y += 20;

  // Signature boxes
  const sigBoxWidth = (contentWidth - 20) / 2;
  
  if (data.signatureUrl) {
    // Add signature image if available
    try {
      doc.addImage(data.signatureUrl, "PNG", margin, y - 25, sigBoxWidth, 25);
    } catch (e) {
      console.error("Failed to add signature image to damage report:", e);
    }
  }
  
  doc.setDrawColor(51, 51, 51);
  doc.line(margin, y, margin + sigBoxWidth, y);
  doc.setFontSize(8);
  doc.setTextColor(102, 102, 102);
  doc.text("Customer Signature", margin, y + 5);

  doc.line(pageWidth - margin - sigBoxWidth, y, pageWidth - margin, y);
  doc.text("Date", pageWidth - margin - sigBoxWidth, y + 5);
  
  // Add signed date if available
  if (data.signedAt) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 51, 51);
    doc.text(format(data.signedAt, "MMMM d, yyyy"), pageWidth - margin - sigBoxWidth, y - 5);
  }
}

export async function generateDocumentPackagePdf(data: DocumentPackageData): Promise<Blob> {
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  // Page 1: Invoice
  await generateInvoicePage(pdf, data.invoice, data.currencyCode || "EUR", data.logoUrl);

  // Page 2: Contract
  pdf.addPage();
  await generateContractPage(pdf, data.contract, data.customTemplate, data.currencyCode || "EUR", data.logoUrl);

  // Page 3: Damage Report (if damage markers are provided)
  if (data.damageMarkers !== undefined) {
    pdf.addPage();
    await generateDamageReportPage(pdf, data);
  }

  return pdf.output("blob");
}

export async function downloadDocumentPackagePdf(
  data: DocumentPackageData,
  filename?: string
): Promise<void> {
  const blob = await generateDocumentPackagePdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `rental-documents-${data.contract.contractNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateDocumentPackageHtml(data: DocumentPackageData): string {
  const { invoice, contract, customTemplate } = data;
  const fmt = (amount: number) => formatCurrencySimple(amount, data.currencyCode || "EUR");

  // Generate Invoice HTML
  const lineItemsHtml = invoice.lineItems.map(item => 
    `<tr>
      <td style="padding: 10px; border-bottom: 1px solid #eee;">${item.description}</td>
      <td style="text-align: right; padding: 10px; border-bottom: 1px solid #eee;">${item.quantity}</td>
      <td style="text-align: right; padding: 10px; border-bottom: 1px solid #eee;">${fmt(item.unitPrice)}</td>
      <td style="text-align: right; padding: 10px; border-bottom: 1px solid #eee;">${fmt(item.total)}</td>
    </tr>`
  ).join("");

  const invoiceHtml = `
    <div style="page-break-after: always;">
      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 28px; color: #333; margin: 0;">INVOICE</h1>
        <p style="color: #666; margin: 5px 0;">Invoice #: ${invoice.invoiceNumber}</p>
        <p style="color: #666; margin: 5px 0;">Date: ${format(invoice.invoiceDate, "MMMM d, yyyy")}</p>
        ${invoice.dueDate ? `<p style="color: #666; margin: 5px 0;">Due Date: ${format(invoice.dueDate, "MMMM d, yyyy")}</p>` : ""}
      </div>

      <div style="display: flex; justify-content: space-between; margin-bottom: 30px;">
        <div>
          <h3 style="color: #333; margin: 0 0 10px 0;">${invoice.companyInfo.name}</h3>
          ${invoice.companyInfo.address ? `<p style="margin: 3px 0; color: #666;">${invoice.companyInfo.address}</p>` : ""}
          ${invoice.companyInfo.phone ? `<p style="margin: 3px 0; color: #666;">Phone: ${invoice.companyInfo.phone}</p>` : ""}
          ${invoice.companyInfo.email ? `<p style="margin: 3px 0; color: #666;">Email: ${invoice.companyInfo.email}</p>` : ""}
        </div>
        <div style="text-align: right;">
          <h4 style="color: #666; margin: 0 0 10px 0;">BILL TO</h4>
          <p style="margin: 3px 0; font-weight: bold;">${invoice.clientName}</p>
          ${invoice.clientAddress ? `<p style="margin: 3px 0; color: #666;">${invoice.clientAddress}</p>` : ""}
          <p style="margin: 3px 0; color: #666;">Phone: ${invoice.clientPhone}</p>
          ${invoice.clientEmail ? `<p style="margin: 3px 0; color: #666;">Email: ${invoice.clientEmail}</p>` : ""}
        </div>
      </div>

      <div style="margin-bottom: 20px; padding: 10px; background: #f5f5f5; border-radius: 5px;">
        <p style="margin: 3px 0;"><strong>Reservation:</strong> ${invoice.reservationNumber} | <strong>Contract:</strong> ${invoice.contractNumber}</p>
        <p style="margin: 3px 0;"><strong>Vehicle:</strong> ${invoice.vehicle} (${invoice.licensePlate})</p>
        <p style="margin: 3px 0;"><strong>Rental Period:</strong> ${format(invoice.rentalPeriod.start, "MMM d, yyyy")} - ${format(invoice.rentalPeriod.end, "MMM d, yyyy")}</p>
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
        <thead>
          <tr style="background: #f5f5f5;">
            <th style="text-align: left; padding: 10px; border-bottom: 1px solid #ddd;">Description</th>
            <th style="text-align: right; padding: 10px; border-bottom: 1px solid #ddd;">Qty</th>
            <th style="text-align: right; padding: 10px; border-bottom: 1px solid #ddd;">Unit Price</th>
            <th style="text-align: right; padding: 10px; border-bottom: 1px solid #ddd;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${lineItemsHtml}
        </tbody>
      </table>

      <div style="text-align: right; margin-top: 20px;">
        <p style="margin: 5px 0;"><strong>Subtotal:</strong> ${fmt(invoice.subtotal)}</p>
        ${invoice.taxRate > 0 ? `<p style="margin: 5px 0;"><strong>Tax (${invoice.taxRate}%):</strong> ${fmt(invoice.taxAmount)}</p>` : ""}
        <p style="margin: 10px 0; font-size: 18px; font-weight: bold; border-top: 2px solid #333; padding-top: 10px;"><strong>TOTAL:</strong> ${fmt(invoice.total)}</p>
        ${invoice.depositAmount ? `<p style="margin: 5px 0; color: #666;">Security Deposit (refundable): ${fmt(invoice.depositAmount)}</p>` : ""}
      </div>

      <div style="margin-top: 30px; padding: 15px; background: #f9f9f9; border-radius: 5px;">
        <p style="margin: 5px 0; color: #666;">Payment Terms: Due upon receipt</p>
        <p style="margin: 5px 0; color: #666;">Thank you for your business!</p>
      </div>
    </div>
  `;

  // Generate Contract HTML
  let contractContent = "";
  if (customTemplate) {
    const processedText = processContractTemplate(customTemplate, contract);
    contractContent = processedText.split("\n").map((line: string) => {
      const isHeader = /^[A-Z][A-Z\s\/&]+$/.test(line.trim()) && line.trim().length > 2;
      if (isHeader) {
        return `<h3 style="color: #333; margin: 15px 0 10px 0;">${line.trim()}</h3>`;
      } else if (line.trim() === "") {
        return "<br/>";
      } else {
        return `<p style="margin: 5px 0;">${line}</p>`;
      }
    }).join("");
  } else {
    const termsHtml = TERMS_AND_CONDITIONS.map((term: string) => `<li style="margin-bottom: 5px;">${term}</li>`).join("");
    contractContent = `
      <div style="margin-bottom: 20px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">LESSEE INFORMATION</h3>
        <p><strong>Name:</strong> ${contract.clientName}</p>
        <p><strong>Phone:</strong> ${contract.clientPhone}</p>
        <p><strong>Email:</strong> ${contract.clientEmail || "N/A"}</p>
        ${contract.clientAddress ? `<p><strong>Address:</strong> ${contract.clientAddress}</p>` : ""}
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">VEHICLE INFORMATION</h3>
        <p><strong>Vehicle:</strong> ${contract.vehicleBrand} ${contract.vehicleModel}${contract.vehicleYear ? ` (${contract.vehicleYear})` : ""}</p>
        <p><strong>License Plate:</strong> ${contract.vehicleLicensePlate}</p>
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">RENTAL PERIOD</h3>
        <p><strong>Pickup:</strong> ${format(contract.startDate, "MMMM d, yyyy")}${contract.pickupLocation ? ` at ${contract.pickupLocation}` : ""}</p>
        <p><strong>Return:</strong> ${format(contract.endDate, "MMMM d, yyyy")}${contract.returnLocation ? ` at ${contract.returnLocation}` : ""}</p>
        <p><strong>Duration:</strong> ${contract.rentalDays} day${contract.rentalDays !== 1 ? "s" : ""}</p>
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">TERMS AND CONDITIONS</h3>
        <ol style="font-size: 12px; color: #555;">
          ${termsHtml}
        </ol>
      </div>
    `;
  }

  const contractHtml = `
    <div>
      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 24px; color: #333; margin: 0;">VEHICLE RENTAL AGREEMENT</h1>
        <div style="border-bottom: 2px solid #333; margin: 15px 0;"></div>
        <p style="color: #666;">Contract: ${contract.contractNumber} | Date: ${format(contract.date, "MMMM d, yyyy")}</p>
      </div>

      ${contractContent}

      <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd;">
        <p style="font-size: 12px; color: #666; font-style: italic;">By completing the online booking, the customer has read, understood, and agreed to all terms and conditions of this rental agreement.</p>
      </div>
    </div>
  `;

  // Generate Damage Report HTML (Page 3)
  const allMarkers = data.damageMarkers || [];
  const exteriorMarkers = allMarkers.filter(m => m.location === "exterior");
  const interiorMarkers = allMarkers.filter(m => m.location === "interior");
  
  const generateDamageTable = (markers: typeof allMarkers, startIndex: number, markerColor: string) => {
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
  
  const damageReportHtml = data.damageMarkers !== undefined ? `
    <div style="page-break-before: always;">
      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 24px; color: #333; margin: 0;">VEHICLE CONDITION REPORT</h1>
        <div style="border-bottom: 2px solid #333; margin: 15px 0;"></div>
        <p style="color: #666;">
          ${data.vehicleName ? `Vehicle: ${data.vehicleName}` : ""} 
          ${data.licensePlate ? `| Plate: ${data.licensePlate}` : ""}
          ${data.inspectionDate ? `| Date: ${format(data.inspectionDate, "MMMM d, yyyy HH:mm")}` : ""}
        </p>
      </div>

      <div style="margin-bottom: 30px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">DAMAGE LOCATIONS</h3>
        <div style="position: relative; width: 100%; margin: 20px 0;">
          <img src="${vehicleDiagramImage}" alt="Vehicle Diagram" style="width: 100%; height: auto; display: block;" />
          ${exteriorMarkers.map((marker, index) => `
            <div style="
              position: absolute;
              left: ${marker.x}%;
              top: ${marker.y}%;
              transform: translate(-50%, -50%);
              width: 24px;
              height: 24px;
              background: #DC2626;
              color: white;
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 12px;
              font-weight: bold;
              border: 2px solid white;
              box-shadow: 0 2px 4px rgba(0,0,0,0.3);
            ">${index + 1}</div>
          `).join('')}
        </div>
      </div>

      <div style="margin-bottom: 30px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">EXTERIOR DAMAGE DETAILS</h3>
        ${generateDamageTable(exteriorMarkers, 0, '#DC2626')}
      </div>

      <div style="margin-bottom: 30px;">
        <h3 style="color: #666; border-bottom: 1px solid #ddd; padding-bottom: 5px;">INTERIOR DAMAGE DETAILS</h3>
        ${generateDamageTable(interiorMarkers, exteriorMarkers.length, '#F97316')}
      </div>

      <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd;">
        <p style="font-size: 12px; color: #666; margin-bottom: 30px;">By signing below, the customer acknowledges and agrees that they have inspected the vehicle and that the condition report above accurately reflects the state of the vehicle at the time of pickup.</p>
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
      </div>
    </div>
  ` : '';

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Rental Documents - ${contract.contractNumber}</title>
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
      ${invoiceHtml}
      ${contractHtml}
      ${damageReportHtml}
    </body>
    </html>
  `;
}
