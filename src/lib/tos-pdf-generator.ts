import { jsPDF } from "jspdf";
import bmcLogo from "@/assets/bmc-logo.png";

interface TosSignatureData {
  businessName: string;
  signedByName: string;
  signatureDataUrl: string;
  ipAddress: string;
  signedAt: Date;
  termsVersion: string;
}

export async function generateTosPdf(data: TosSignatureData): Promise<Blob> {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 20;
  const contentW = pageW - margin * 2;
  let y = margin;

  const checkPageBreak = (needed = 10) => {
    if (y + needed > pageH - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  // ── Logo ──────────────────────────────────────────────────────────────────
  try {
    const logoWidth = 50;
    const logoX = (pageW - logoWidth) / 2;
    pdf.addImage(bmcLogo, "PNG", logoX, y, logoWidth, 0);
    // estimate height proportionally — assume roughly square-ish logo
    y += 22;
  } catch {
    // If logo fails, just skip it
    y += 5;
  }

  // ── Title ─────────────────────────────────────────────────────────────────
  pdf.setFontSize(16);
  pdf.setFont("helvetica", "bold");
  const title = "SUAVECARS — TERMS OF SERVICE AGREEMENT";
  pdf.text(title, pageW / 2, y, { align: "center" });
  y += 8;

  // ── Header block ──────────────────────────────────────────────────────────
  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(100, 100, 100);
  const headerLines = [
    `Effective Date: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`,
    "Platform Name: Suavecars",
    "Legal Entity: Bakhuis Management & Consultancy",
    "Registered at: Kamer van Koophandel (KvK), The Netherlands",
  ];
  for (const line of headerLines) {
    pdf.text(line, pageW / 2, y, { align: "center" });
    y += 5;
  }
  pdf.setTextColor(0, 0, 0);
  y += 4;

  // ── Divider ───────────────────────────────────────────────────────────────
  pdf.setDrawColor(200, 200, 200);
  pdf.line(margin, y, pageW - margin, y);
  y += 6;

  // ── Helper to add a section ───────────────────────────────────────────────
  const addSection = (title: string, paragraphs: (string | { bullet: string })[]) => {
    checkPageBreak(14);
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "bold");
    pdf.text(title, margin, y);
    y += 6;

    pdf.setFontSize(9);
    pdf.setFont("helvetica", "normal");

    for (const para of paragraphs) {
      if (typeof para === "string") {
        const lines = pdf.splitTextToSize(para, contentW);
        checkPageBreak(lines.length * 4.5 + 3);
        pdf.text(lines, margin, y);
        y += lines.length * 4.5 + 2;
      } else {
        // bullet point
        const bulletLines = pdf.splitTextToSize(para.bullet, contentW - 6);
        checkPageBreak(bulletLines.length * 4.5 + 1);
        pdf.text("•", margin + 1, y);
        pdf.text(bulletLines, margin + 6, y);
        y += bulletLines.length * 4.5 + 1;
      }
    }
    y += 3;
  };

  // ── Section 1 ─────────────────────────────────────────────────────────────
  addSection("1. Introduction", [
    'This Terms of Service Agreement ("Agreement") is entered into between:',
    "Bakhuis Management & Consultancy, operating under the trade name Suavecars (\"Suavecars\", \"we\", \"us\", \"our\")",
    "and",
    'The registering car rental company or individual ("Customer", "you", "your").',
    "By registering an account on Suavecars and accepting these Terms, you agree to be legally bound by this Agreement.",
  ]);

  // ── Section 2 ─────────────────────────────────────────────────────────────
  addSection("2. Services Provided", [
    "Suavecars provides a car rental management platform that includes, but is not limited to:",
    { bullet: "Online booking system" },
    { bullet: "Branded booking website" },
    { bullet: "Digital contracts & e-signatures" },
    { bullet: "Damage & maintenance tracking" },
    { bullet: "Invoicing & payment tracking" },
    { bullet: "Multi-location support" },
    { bullet: "Email notifications" },
    { bullet: "Customer management" },
    { bullet: "24/7 support (where applicable)" },
  ]);

  // ── Section 3 ─────────────────────────────────────────────────────────────
  addSection("3. Pricing & Subscription Fees", [
    "3.1 Per Car Monthly Fee",
    "The Customer agrees to pay Suavecars a monthly subscription fee based on the number of active vehicles listed on the platform.",
    "Pricing structure:",
    { bullet: "1–10 cars: USD $5.60 per car per month" },
    { bullet: "11–25 cars: USD $5.30 per car per month" },
    { bullet: "26–50 cars: USD $5.00 per car per month" },
    { bullet: "51–100 cars: USD $4.75 per car per month" },
    { bullet: "100+ cars: Custom pricing upon agreement" },
    "Pricing may alternatively be charged in XCG (Caribbean Guilder), starting from XCG 10 per car per month, depending on the agreed billing currency.",
    "3.2 Taxes (6% O.B.)",
    "All prices stated are exclusive of 6% O.B. (Omzetbelasting Curaçao) where applicable. If the Customer is established in Curaçao or where O.B. is legally applicable, Suavecars will add 6% O.B. to the invoice in accordance with Curaçao tax regulations. The Customer is responsible for any other local taxes applicable in their jurisdiction.",
    "3.3 Active Car Definition",
    "An \"active car\" is defined as any vehicle added to the system and available for booking during a billing period.",
    "3.4 Minimum Billing",
    "Billing is calculated monthly based on the number of active cars during the billing cycle.",
  ]);

  // ── Section 4 ─────────────────────────────────────────────────────────────
  addSection("4. Invoicing & Payment Terms", [
    "4.1 Monthly Invoicing Authorization",
    "By accepting this Agreement, the Customer expressly authorizes Suavecars to:",
    { bullet: "Issue monthly invoices" },
    { bullet: "Calculate fees based on active vehicles" },
    { bullet: "Include applicable taxes (including 6% O.B.)" },
    { bullet: "Send invoices electronically" },
    "4.2 Payment Term",
    "Invoices are payable within 14 days from invoice date unless otherwise agreed in writing.",
    "4.3 Late Payment",
    "Failure to pay within the payment term may result in:",
    { bullet: "Temporary suspension of the account" },
    { bullet: "Restricted access to bookings" },
    { bullet: "Administrative fees" },
    { bullet: "Statutory interest charges where legally permitted" },
    "Access may remain suspended until all outstanding amounts are settled.",
    "4.4 Currency",
    "Invoices may be issued in USD or XCG, depending on agreed billing setup.",
  ]);

  // ── Section 5 ─────────────────────────────────────────────────────────────
  addSection("5. Term & Termination", [
    "This Agreement starts upon account registration and remains active until terminated.",
    { bullet: "The Customer may terminate with 30 days written notice." },
    { bullet: "Outstanding fees remain payable." },
    "Suavecars reserves the right to suspend or terminate access in case of:",
    { bullet: "Non-payment" },
    { bullet: "Breach of Terms" },
    { bullet: "Platform misuse" },
  ]);

  // ── Section 6 ─────────────────────────────────────────────────────────────
  addSection("6. Platform Usage Responsibilities", [
    "The Customer agrees to:",
    { bullet: "Provide accurate business information" },
    { bullet: "Maintain proper vehicle insurance" },
    { bullet: "Comply with local rental regulations" },
    { bullet: "Use the platform in good faith" },
    "Suavecars is not responsible for disputes between rental companies and renters.",
  ]);

  // ── Section 7 ─────────────────────────────────────────────────────────────
  addSection("7. Limitation of Liability", [
    "Suavecars provides software as a service. Suavecars is not liable for:",
    { bullet: "Loss of rental income" },
    { bullet: "Downtime beyond reasonable control" },
    { bullet: "Third-party service interruptions" },
    { bullet: "Indirect or consequential damages" },
    "Maximum liability shall not exceed the total subscription fees paid by Customer in the preceding three (3) months.",
  ]);

  // ── Section 8 ─────────────────────────────────────────────────────────────
  addSection("8. Data & Privacy", [
    "Suavecars may process and store customer and booking data to provide services.",
    { bullet: "Data will not be sold to third parties." },
    { bullet: "Processing is done in accordance with applicable data protection laws." },
  ]);

  // ── Section 9 ─────────────────────────────────────────────────────────────
  addSection("9. Modifications", [
    "Suavecars may modify pricing or terms with 30 days written notice. Continued use constitutes acceptance of updated terms.",
  ]);

  // ── Section 10 ────────────────────────────────────────────────────────────
  addSection("10. Governing Law", [
    "This Agreement shall be governed by the laws applicable to the registered entity of Bakhuis Management & Consultancy. Disputes shall be submitted to the competent court within the applicable jurisdiction.",
  ]);

  // ── Section 11 ────────────────────────────────────────────────────────────
  addSection("11. Acceptance", [
    "By checking the acceptance box during registration or digitally signing this Agreement, the Customer confirms that:",
    { bullet: "They are authorized to bind their business" },
    { bullet: "They agree to the pricing structure" },
    { bullet: "They authorize Suavecars to issue monthly invoices" },
    { bullet: "They accept applicable 6% O.B. where required" },
    { bullet: "They agree to these Terms of Service" },
  ]);

  // ── Signature Block ───────────────────────────────────────────────────────
  checkPageBreak(80);
  pdf.setDrawColor(200, 200, 200);
  pdf.line(margin, y, pageW - margin, y);
  y += 6;

  pdf.setFontSize(12);
  pdf.setFont("helvetica", "bold");
  pdf.text("Digital Signature", margin, y);
  y += 8;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");

  // Business Name
  pdf.setFont("helvetica", "bold");
  pdf.text("Business Name:", margin, y);
  pdf.setFont("helvetica", "normal");
  pdf.text(data.businessName, margin + 38, y);
  y += 6;

  // Authorized Representative
  pdf.setFont("helvetica", "bold");
  pdf.text("Authorized Representative:", margin, y);
  pdf.setFont("helvetica", "normal");
  pdf.text(data.signedByName, margin + 58, y);
  y += 6;

  // Date
  pdf.setFont("helvetica", "bold");
  pdf.text("Date:", margin, y);
  pdf.setFont("helvetica", "normal");
  pdf.text(
    data.signedAt.toLocaleString("en-US", {
      year: "numeric", month: "long", day: "numeric",
      hour: "2-digit", minute: "2-digit", timeZoneName: "short",
    }),
    margin + 15,
    y
  );
  y += 8;

  // Signature image
  pdf.setFont("helvetica", "bold");
  pdf.text("Signature:", margin, y);
  y += 3;

  try {
    const sigWidth = 80;
    const sigHeight = 30;
    pdf.addImage(data.signatureDataUrl, "PNG", margin, y, sigWidth, sigHeight);
    y += sigHeight + 3;
  } catch {
    pdf.setFont("helvetica", "italic");
    pdf.text("[Signature image unavailable]", margin, y);
    y += 10;
  }

  // Signature line
  pdf.setDrawColor(0, 0, 0);
  pdf.line(margin, y, margin + 80, y);
  y += 4;
  pdf.setFontSize(8);
  pdf.setFont("helvetica", "italic");
  pdf.text("Authorized Signature", margin, y);
  y += 8;

  // Audit footer
  pdf.setDrawColor(200, 200, 200);
  pdf.line(margin, y, pageW - margin, y);
  y += 4;

  pdf.setFontSize(7.5);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(120, 120, 120);
  pdf.text(`Terms Version: ${data.termsVersion}`, margin, y);
  pdf.text(`IP Address: ${data.ipAddress}`, margin, y + 4);
  pdf.text(`Signed At: ${data.signedAt.toISOString()}`, margin, y + 8);
  pdf.text("This document was digitally signed via Suavecars platform.", pageW - margin, y, { align: "right" });

  return pdf.output("blob");
}
