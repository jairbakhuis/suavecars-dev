import jsPDF from "jspdf";
import { format } from "date-fns";
import { ContractData, TERMS_AND_CONDITIONS, processContractTemplate } from "./contract-template";
import { formatCurrencySimple } from "@/hooks/use-currency";
import { addLogoToHeader } from "./pdf-logo-helper";

export async function generateContractPdf(data: ContractData, customTemplate?: string, currencyCode?: string, logoUrl?: string): Promise<Blob> {
  const fmt = (amount: number) => formatCurrencySimple(amount, currencyCode || "EUR");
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

  // Add logo
  const logoHeight = await addLogoToHeader(pdf, logoUrl, margin, y);
  if (logoHeight > 0) y += logoHeight + 5;

  // Helper to add new page if needed
  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  // If custom template is provided, use it
  if (customTemplate) {
    const processedText = processContractTemplate(customTemplate, data);
    
    // Header
    pdf.setFontSize(16);
    pdf.setFont("helvetica", "bold");
    pdf.text("VEHICLE RENTAL AGREEMENT", pageWidth / 2, y, { align: "center" });
    y += 8;

    // Line under header
    pdf.setDrawColor(51, 51, 51);
    pdf.setLineWidth(0.5);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 10;

    // Contract info
    pdf.setFontSize(10);
    pdf.text(`Contract: ${data.contractNumber}`, margin, y);
    pdf.text(`Date: ${format(data.date, "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
    y += 12;

    // Render the custom template text
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(51, 51, 51);

    const lines = processedText.split("\n");
    lines.forEach((line) => {
      checkPageBreak(6);
      
      // Check if it's a header line (all caps or ends with specific patterns)
      const isHeader = /^[A-Z][A-Z\s\/&]+$/.test(line.trim()) && line.trim().length > 2;
      
      if (isHeader) {
        y += 4;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(11);
        pdf.text(line.trim(), margin, y);
        y += 6;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
      } else if (line.trim() === "") {
        y += 3;
      } else {
        const wrappedLines = pdf.splitTextToSize(line, contentWidth);
        wrappedLines.forEach((wLine: string) => {
          checkPageBreak(5);
          pdf.text(wLine, margin, y);
          y += 5;
        });
      }
    });

    y += 10;

    // Add signature section
    checkPageBreak(35);
    pdf.setDrawColor(51, 51, 51);
    pdf.setLineWidth(0.3);
    
    const sigBoxWidth = (contentWidth - 20) / 2;
    
    // Lessee signature
    pdf.line(margin, y, margin + sigBoxWidth, y);
    pdf.setFontSize(8);
    pdf.setTextColor(102, 102, 102);
    pdf.text("Customer Signature", margin, y + 5);

    // Date
    pdf.line(pageWidth - margin - sigBoxWidth, y, pageWidth - margin, y);
    pdf.text("Date", pageWidth - margin - sigBoxWidth, y + 5);

    return pdf.output("blob");
  }

  // Fallback to structured format if no custom template
  // Header
  pdf.setFontSize(20);
  pdf.setFont("helvetica", "bold");
  pdf.text("VEHICLE RENTAL AGREEMENT", pageWidth / 2, y, { align: "center" });
  y += 10;

  // Line under header
  pdf.setDrawColor(51, 51, 51);
  pdf.setLineWidth(0.5);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 10;

  // Contract info
  pdf.setFontSize(10);
  pdf.setFont("helvetica", "bold");
  pdf.text(`Contract Number: ${data.contractNumber}`, margin, y);
  pdf.text(`Date: ${format(data.date, "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
  y += 12;

  // Section: Lessee Information
  const addSection = (title: string) => {
    checkPageBreak(20);
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(102, 102, 102);
    pdf.text(title.toUpperCase(), margin, y);
    y += 2;
    pdf.setDrawColor(221, 221, 221);
    pdf.setLineWidth(0.3);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 6;
    pdf.setTextColor(51, 51, 51);
  };

  const addInfoRow = (label: string, value: string, col: 1 | 2 = 1) => {
    pdf.setFontSize(9);
    const xOffset = col === 1 ? margin : pageWidth / 2;
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(102, 102, 102);
    pdf.text(label, xOffset, y);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(51, 51, 51);
    pdf.text(value, xOffset + 35, y);
  };

  addSection("Lessee Information");
  addInfoRow("Name:", data.clientName, 1);
  addInfoRow("Phone:", data.clientPhone, 2);
  y += 5;
  addInfoRow("Email:", data.clientEmail || "N/A", 1);
  if (data.clientAddress) {
    addInfoRow("Address:", data.clientAddress, 2);
  }
  y += 5;
  if (data.clientIdType && data.clientIdNumber) {
    addInfoRow(`${data.clientIdType}:`, data.clientIdNumber, 1);
  }
  if (data.clientLicenseNumber) {
    const licenseValue = data.clientLicenseNumber + (data.clientLicenseExpiry ? ` (Exp: ${data.clientLicenseExpiry})` : "");
    addInfoRow("License:", licenseValue, 2);
  }
  y += 10;

  // Section: Vehicle Information
  addSection("Vehicle Information");
  const vehicleInfo = `${data.vehicleBrand} ${data.vehicleModel}${data.vehicleYear ? ` (${data.vehicleYear})` : ""}`;
  addInfoRow("Make/Model:", vehicleInfo, 1);
  addInfoRow("Plate:", data.vehicleLicensePlate, 2);
  y += 5;
  if (data.vehicleColor) {
    addInfoRow("Color:", data.vehicleColor, 1);
  }
  if (data.vehicleVin) {
    addInfoRow("VIN:", data.vehicleVin, 2);
  }
  y += 10;

  // Section: Rental Period
  addSection("Rental Period");
  const pickupText = `${format(data.startDate, "MMMM d, yyyy")}${data.pickupLocation ? ` at ${data.pickupLocation}` : ""}`;
  const returnText = `${format(data.endDate, "MMMM d, yyyy")}${data.returnLocation ? ` at ${data.returnLocation}` : ""}`;
  addInfoRow("Pickup:", pickupText, 1);
  y += 5;
  addInfoRow("Return:", returnText, 1);
  y += 5;
  addInfoRow("Duration:", `${data.rentalDays} day${data.rentalDays !== 1 ? "s" : ""}`, 1);
  y += 10;

  // Section: Rental Charges
  addSection("Rental Charges");
  
  // Table header
  pdf.setFillColor(245, 245, 245);
  pdf.rect(margin, y - 3, contentWidth, 7, "F");
  pdf.setFontSize(9);
  pdf.setFont("helvetica", "bold");
  pdf.text("Description", margin + 2, y);
  pdf.text("Amount", pageWidth - margin - 2, y, { align: "right" });
  y += 7;

  const addChargeRow = (description: string, amount: string) => {
    checkPageBreak(7);
    pdf.setFont("helvetica", "normal");
    pdf.text(description, margin + 2, y);
    pdf.text(amount, pageWidth - margin - 2, y, { align: "right" });
    pdf.setDrawColor(229, 231, 235);
    pdf.line(margin, y + 2, pageWidth - margin, y + 2);
    y += 7;
  };

  addChargeRow(`Daily Rate: ${fmt(data.dailyRate)} × ${data.rentalDays} days`, fmt(data.rentalSubtotal));
  
  data.extras.forEach(extra => {
    addChargeRow(`${extra.name} (x${extra.quantity})`, fmt(extra.totalPrice));
  });

  if (data.pickupFee > 0) {
    addChargeRow("Pickup Fee", fmt(data.pickupFee));
  }
  if (data.dropoffFee > 0) {
    addChargeRow("Drop-off Fee", fmt(data.dropoffFee));
  }

  // Tax if applicable
  if (data.taxAmount && data.taxAmount > 0) {
    addChargeRow(`Tax (${data.taxRate || 0}%)`, fmt(data.taxAmount));
  }

  // Total row
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("TOTAL", margin + 2, y + 2);
  pdf.text(fmt(data.totalAmount), pageWidth - margin - 2, y + 2, { align: "right" });
  y += 8;

  if (data.depositAmount) {
    pdf.setFontSize(9);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(102, 102, 102);
    pdf.text("Security Deposit (refundable)", margin + 2, y);
    pdf.text(fmt(data.depositAmount), pageWidth - margin - 2, y, { align: "right" });
    pdf.setTextColor(51, 51, 51);
    y += 5;
  }
  y += 8;

  // Section: Terms and Conditions
  checkPageBreak(50);
  addSection("Terms and Conditions");
  pdf.setFontSize(8);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(85, 85, 85);

  TERMS_AND_CONDITIONS.forEach((term, index) => {
    checkPageBreak(12);
    const text = `${index + 1}. ${term}`;
    const lines = pdf.splitTextToSize(text, contentWidth - 5);
    lines.forEach((line: string) => {
      checkPageBreak(5);
      pdf.text(line, margin, y);
      y += 4;
    });
    y += 2;
  });

  pdf.setTextColor(51, 51, 51);
  y += 5;

  // Signature Section
  checkPageBreak(45);
  pdf.setDrawColor(221, 221, 221);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 8;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");
  const signatureText = "By signing below, the Lessee acknowledges that they have read, understood, and agree to all terms and conditions of this rental agreement.";
  const signatureLines = pdf.splitTextToSize(signatureText, contentWidth);
  signatureLines.forEach((line: string) => {
    pdf.text(line, margin, y);
    y += 4;
  });
  y += 15;

  // Signature boxes
  const sigBoxWidth = (contentWidth - 20) / 2;
  
  // Lessee signature
  pdf.setDrawColor(51, 51, 51);
  pdf.line(margin, y, margin + sigBoxWidth, y);
  pdf.setFontSize(8);
  pdf.setTextColor(102, 102, 102);
  pdf.text("Lessee Signature", margin, y + 5);

  // Date
  pdf.line(pageWidth - margin - sigBoxWidth, y, pageWidth - margin, y);
  pdf.text("Date", pageWidth - margin - sigBoxWidth, y + 5);

  return pdf.output("blob");
}

export async function downloadContractPdf(data: ContractData, filename?: string, customTemplate?: string, currencyCode?: string, logoUrl?: string): Promise<void> {
  const blob = await generateContractPdf(data, customTemplate, currencyCode, logoUrl);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `contract-${data.contractNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
