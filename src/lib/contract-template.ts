import { format } from "date-fns";

export interface ContractData {
  contractNumber: string;
  reservationNumber?: string;
  date: Date;
  // Company info (from settings)
  companyName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  // Client info
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  clientAddress?: string;
  clientIdType?: string;
  clientIdNumber?: string;
  clientLicenseNumber?: string;
  clientLicenseExpiry?: string;
  clientDob?: string;
  // Vehicle info
  vehicleBrand: string;
  vehicleModel: string;
  vehicleYear?: number;
  vehicleLicensePlate: string;
  vehicleColor?: string;
  vehicleVin?: string;
  // Rental period
  startDate: Date;
  endDate: Date;
  pickupLocation?: string;
  returnLocation?: string;
  // Pricing
  dailyRate: number;
  rentalDays: number;
  rentalSubtotal: number;
  extras: Array<{
    name: string;
    quantity: number;
    totalPrice: number;
  }>;
  pickupFee: number;
  dropoffFee: number;
  subtotal: number;
  taxRate?: number;
  taxAmount?: number;
  totalAmount: number;
  depositAmount?: number;
  companySignatureUrl?: string;
  fuelOut?: string;
  fuelIn?: string;
  odometerOut?: number | null;
  odometerIn?: number | null;
}

export const TERMS_AND_CONDITIONS = [
  "The Lessee agrees to return the vehicle in the same condition as received, minus normal wear and tear.",
  "The Lessee is responsible for all fuel costs during the rental period. Vehicle must be returned with the same fuel level as at pickup.",
  "The Lessee shall not sublease the vehicle or allow any unlicensed driver to operate it.",
  "The Lessee is responsible for all traffic violations and parking fines incurred during the rental period.",
  "The vehicle may not be used for racing, towing, or any illegal purposes.",
  "In case of an accident, the Lessee must notify the Lessor immediately and file a police report within 24 hours.",
  "The Lessor reserves the right to repossess the vehicle if rental payments are not made as agreed.",
  "The Lessee agrees to pay for any damage to the vehicle beyond normal wear and tear, subject to the selected insurance coverage.",
  "Early return of the vehicle does not entitle the Lessee to a refund for unused rental days.",
  "Late return will be charged at 1.5x the daily rate for each additional day or part thereof.",
  "The vehicle must remain within the country borders unless prior written approval is obtained.",
  "Smoking is strictly prohibited in all rental vehicles. A cleaning fee will be charged for violations.",
];

// Process custom template with placeholder replacement
export function processContractTemplate(template: string, data: ContractData): string {
  const extrasListText = data.extras.length > 0
    ? data.extras.map(e => `${e.name} (x${e.quantity}): $${e.totalPrice.toFixed(2)}`).join(", ")
    : "None";

  const placeholders: Record<string, string> = {
    "{customer_name}": data.clientName,
    "{customer_phone}": data.clientPhone,
    "{customer_email}": data.clientEmail || "N/A",
    "{customer_address}": data.clientAddress || "N/A",
    "{customer_license}": data.clientLicenseNumber || "N/A",
    "{customer_dob}": data.clientDob || "N/A",
    "{company_name}": data.companyName || "Car Rental Company",
    "{company_address}": data.companyAddress || "",
    "{company_phone}": data.companyPhone || "",
    "{company_email}": data.companyEmail || "",
    "{vehicle_brand}": data.vehicleBrand,
    "{vehicle_model}": data.vehicleModel,
    "{vehicle_plate}": data.vehicleLicensePlate,
    "{vehicle_color}": data.vehicleColor || "N/A",
    "{pickup_date}": format(data.startDate, "MMMM d, yyyy"),
    "{dropoff_date}": format(data.endDate, "MMMM d, yyyy"),
    "{pickup_location}": data.pickupLocation || "N/A",
    "{dropoff_location}": data.returnLocation || "N/A",
    "{rental_days}": String(data.rentalDays),
    "{daily_rate}": `$${data.dailyRate.toFixed(2)}`,
    "{subtotal}": `$${data.subtotal.toFixed(2)}`,
    "{tax_amount}": data.taxAmount ? `$${data.taxAmount.toFixed(2)}` : "$0.00",
    "{total}": `$${data.totalAmount.toFixed(2)}`,
    "{deposit_amount}": data.depositAmount ? `$${data.depositAmount.toFixed(2)}` : "$0.00",
    "{extras_list}": extrasListText,
    "{contract_number}": data.contractNumber,
    "{reservation_number}": data.reservationNumber || "N/A",
    "{current_date}": format(data.date, "MMMM d, yyyy"),
    "{company_signature}": data.companySignatureUrl ? `__COMPANY_SIG_IMG__${data.companySignatureUrl}__END_SIG__` : "",
    "{fuel_out}": data.fuelOut || "—",
    "{fuel_in}": data.fuelIn || "—",
    "{odometer_out}": data.odometerOut != null ? String(data.odometerOut) : "—",
    "{odometer_in}": data.odometerIn != null ? String(data.odometerIn) : "—",
  };

  let result = template;
  Object.entries(placeholders).forEach(([key, value]) => {
    result = result.replace(new RegExp(key.replace(/[{}]/g, "\\$&"), "g"), value);
  });

  return result;
}

export function generateContractHtml(data: ContractData, customTemplate?: string): string {
  // If custom template is provided, use it with simple HTML wrapper
  if (customTemplate) {
    const processedText = processContractTemplate(customTemplate, data);
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Vehicle Rental Agreement - ${data.contractNumber}</title>
  <style>
    body {
      font-family: 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.8;
      color: #333;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #333;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      margin: 0;
      font-size: 24px;
      text-transform: uppercase;
      letter-spacing: 2px;
    }
    .contract-content {
      font-size: 14px;
      line-height: 1.6;
    }
    .contract-content h1, .contract-content h2, .contract-content h3 {
      margin-top: 20px;
      margin-bottom: 10px;
    }
    .contract-content p {
      margin: 5px 0;
    }
    .acceptance-note {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #ddd;
      font-size: 12px;
      color: #666;
      font-style: italic;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>Vehicle Rental Agreement</h1>
  </div>
  
  <div class="contract-content">${processedText}</div>

  <div class="acceptance-note">
    <p>By completing the online booking, the customer has read, understood, and agreed to all terms and conditions of this rental agreement.</p>
  </div>
</body>
</html>
    `;
  }

  // Fallback to structured HTML
  const extrasHtml = data.extras.length > 0
    ? data.extras.map(extra => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${extra.name} (x${extra.quantity})</td>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">$${extra.totalPrice.toFixed(2)}</td>
      </tr>
    `).join('')
    : '';

  const termsHtml = TERMS_AND_CONDITIONS.map((term, index) => 
    `<li style="margin-bottom: 8px;">${index + 1}. ${term}</li>`
  ).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Vehicle Rental Agreement - ${data.contractNumber}</title>
  <style>
    body {
      font-family: 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #333;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      margin: 0;
      font-size: 24px;
      text-transform: uppercase;
      letter-spacing: 2px;
    }
    .contract-info {
      display: flex;
      justify-content: space-between;
      margin-bottom: 30px;
    }
    .section {
      margin-bottom: 25px;
    }
    .section-title {
      font-size: 14px;
      font-weight: bold;
      text-transform: uppercase;
      color: #666;
      border-bottom: 1px solid #ddd;
      padding-bottom: 5px;
      margin-bottom: 15px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .info-item {
      display: flex;
    }
    .info-label {
      color: #666;
      width: 140px;
      flex-shrink: 0;
    }
    .info-value {
      font-weight: 500;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th {
      text-align: left;
      padding: 10px 8px;
      background: #f5f5f5;
      font-weight: 600;
    }
    .total-row {
      font-size: 18px;
      font-weight: bold;
    }
    .terms {
      font-size: 12px;
      color: #555;
    }
    .terms ol {
      padding-left: 0;
      list-style: none;
    }
    .acceptance-note {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #ddd;
      font-size: 12px;
      color: #666;
      font-style: italic;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>Vehicle Rental Agreement</h1>
  </div>

  <div class="contract-info">
    <div>
      <strong>Contract Number:</strong> ${data.contractNumber}
    </div>
    <div>
      <strong>Date:</strong> ${format(data.date, "MMMM d, yyyy")}
    </div>
  </div>

  <div class="section">
    <div class="section-title">Lessee Information</div>
    <div class="info-grid">
      <div class="info-item">
        <span class="info-label">Name:</span>
        <span class="info-value">${data.clientName}</span>
      </div>
      <div class="info-item">
        <span class="info-label">Phone:</span>
        <span class="info-value">${data.clientPhone}</span>
      </div>
      <div class="info-item">
        <span class="info-label">Email:</span>
        <span class="info-value">${data.clientEmail || 'N/A'}</span>
      </div>
      ${data.clientAddress ? `
      <div class="info-item">
        <span class="info-label">Address:</span>
        <span class="info-value">${data.clientAddress}</span>
      </div>
      ` : ''}
      ${data.clientIdType && data.clientIdNumber ? `
      <div class="info-item">
        <span class="info-label">${data.clientIdType}:</span>
        <span class="info-value">${data.clientIdNumber}</span>
      </div>
      ` : ''}
      ${data.clientLicenseNumber ? `
      <div class="info-item">
        <span class="info-label">Driver License:</span>
        <span class="info-value">${data.clientLicenseNumber}${data.clientLicenseExpiry ? ` (Exp: ${data.clientLicenseExpiry})` : ''}</span>
      </div>
      ` : ''}
    </div>
  </div>

  <div class="section">
    <div class="section-title">Vehicle Information</div>
    <div class="info-grid">
      <div class="info-item">
        <span class="info-label">Make / Model:</span>
        <span class="info-value">${data.vehicleBrand} ${data.vehicleModel}${data.vehicleYear ? ` (${data.vehicleYear})` : ''}</span>
      </div>
      <div class="info-item">
        <span class="info-label">License Plate:</span>
        <span class="info-value">${data.vehicleLicensePlate}</span>
      </div>
      ${data.vehicleColor ? `
      <div class="info-item">
        <span class="info-label">Color:</span>
        <span class="info-value">${data.vehicleColor}</span>
      </div>
      ` : ''}
      ${data.vehicleVin ? `
      <div class="info-item">
        <span class="info-label">VIN:</span>
        <span class="info-value">${data.vehicleVin}</span>
      </div>
      ` : ''}
    </div>
  </div>

  <div class="section">
    <div class="section-title">Rental Period</div>
    <div class="info-grid">
      <div class="info-item">
        <span class="info-label">Pickup:</span>
        <span class="info-value">${format(data.startDate, "MMMM d, yyyy")}${data.pickupLocation ? ` at ${data.pickupLocation}` : ''}</span>
      </div>
      <div class="info-item">
        <span class="info-label">Return:</span>
        <span class="info-value">${format(data.endDate, "MMMM d, yyyy")}${data.returnLocation ? ` at ${data.returnLocation}` : ''}</span>
      </div>
      <div class="info-item">
        <span class="info-label">Duration:</span>
        <span class="info-value">${data.rentalDays} day${data.rentalDays !== 1 ? 's' : ''}</span>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Rental Charges</div>
    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th style="text-align: right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Daily Rate: $${data.dailyRate.toFixed(2)} × ${data.rentalDays} days</td>
          <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">$${data.rentalSubtotal.toFixed(2)}</td>
        </tr>
        ${extrasHtml}
        ${data.pickupFee > 0 ? `
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Pickup Fee</td>
          <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">$${data.pickupFee.toFixed(2)}</td>
        </tr>
        ` : ''}
        ${data.dropoffFee > 0 ? `
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Drop-off Fee</td>
          <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">$${data.dropoffFee.toFixed(2)}</td>
        </tr>
        ` : ''}
        <tr class="total-row">
          <td style="padding: 12px 8px;">TOTAL</td>
          <td style="padding: 12px 8px; text-align: right;">$${data.totalAmount.toFixed(2)}</td>
        </tr>
        ${data.depositAmount ? `
        <tr>
          <td style="padding: 8px; color: #666;">Security Deposit (refundable)</td>
          <td style="padding: 8px; text-align: right; color: #666;">$${data.depositAmount.toFixed(2)}</td>
        </tr>
        ` : ''}
      </tbody>
    </table>
  </div>

  <div class="section terms">
    <div class="section-title">Terms and Conditions</div>
    <ol>
      ${termsHtml}
    </ol>
  </div>

  <div class="acceptance-note">
    <p>By completing the online booking, the customer has read, understood, and agreed to all terms and conditions of this rental agreement.</p>
  </div>
</body>
</html>
  `;
}

export function generateContractText(data: ContractData): string {
  const extrasText = data.extras.length > 0
    ? data.extras.map(extra => `${extra.name} (x${extra.quantity}): $${extra.totalPrice.toFixed(2)}`).join('\n')
    : '';

  const termsText = TERMS_AND_CONDITIONS.map((term, index) => `${index + 1}. ${term}`).join('\n');

  return `
VEHICLE RENTAL AGREEMENT
========================

Contract Number: ${data.contractNumber}
Date: ${format(data.date, "MMMM d, yyyy")}

LESSEE INFORMATION
------------------
Name: ${data.clientName}
Phone: ${data.clientPhone}
Email: ${data.clientEmail || 'N/A'}
${data.clientAddress ? `Address: ${data.clientAddress}` : ''}
${data.clientIdType && data.clientIdNumber ? `${data.clientIdType}: ${data.clientIdNumber}` : ''}
${data.clientLicenseNumber ? `Driver License: ${data.clientLicenseNumber}${data.clientLicenseExpiry ? ` (Exp: ${data.clientLicenseExpiry})` : ''}` : ''}

VEHICLE INFORMATION
-------------------
Make / Model: ${data.vehicleBrand} ${data.vehicleModel}${data.vehicleYear ? ` (${data.vehicleYear})` : ''}
License Plate: ${data.vehicleLicensePlate}
${data.vehicleColor ? `Color: ${data.vehicleColor}` : ''}
${data.vehicleVin ? `VIN: ${data.vehicleVin}` : ''}

RENTAL PERIOD
-------------
Pickup: ${format(data.startDate, "MMMM d, yyyy")}${data.pickupLocation ? ` at ${data.pickupLocation}` : ''}
Return: ${format(data.endDate, "MMMM d, yyyy")}${data.returnLocation ? ` at ${data.returnLocation}` : ''}
Duration: ${data.rentalDays} day${data.rentalDays !== 1 ? 's' : ''}

RENTAL CHARGES
--------------
Daily Rate: $${data.dailyRate.toFixed(2)} × ${data.rentalDays} days = $${data.rentalSubtotal.toFixed(2)}
${extrasText}
${data.pickupFee > 0 ? `Pickup Fee: $${data.pickupFee.toFixed(2)}` : ''}
${data.dropoffFee > 0 ? `Drop-off Fee: $${data.dropoffFee.toFixed(2)}` : ''}
----------------------------------------
TOTAL: $${data.totalAmount.toFixed(2)}
${data.depositAmount ? `Security Deposit (refundable): $${data.depositAmount.toFixed(2)}` : ''}

TERMS AND CONDITIONS
--------------------
${termsText}

SIGNATURES
----------
By signing below, the Lessee acknowledges that they have read, understood, and agree to all terms and conditions of this rental agreement.

Lessee Signature: _________________________ Date: _____________
  `.trim();
}
