import { ReservationStatus } from "@/hooks/use-reservations";
import { CouponValidationResult } from "@/lib/coupon-utils";

export type DiscountType = "fixed" | "percentage";
// "entire_reservation" = rental + pickup + drop-off + extras (whole pre-tax subtotal)
// "rental" / "delivery" / "both" = legacy targets, still supported
// any other string = an extra_id
export type DiscountTarget = "entire_reservation" | "rental" | "delivery" | "pickup" | "dropoff" | "both" | string;

export interface DiscountConfig {
  enabled: boolean;
  type: DiscountType;
  value: number;
  target: DiscountTarget;
  label: string;
}

export interface SelectedExtra {
  extra_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  is_daily: boolean;
  // Exception tracking fields
  original_price?: number;
  exception_type?: string;
  exception_id?: string;
  savings_amount?: number;
}

export interface PendingAttachment {
  file: File;
  category: string;
  id: string; // local unique id for removal
}

export interface WizardState {
  currentStep: 1 | 2 | 3 | 4;
  
  // Step 1: Details
  client_id: string;
  vehicle_id: string;
  start_date: Date | undefined;
  end_date: Date | undefined;
  pickup_time: string;
  return_time: string;
  pickup_location_id: string;
  return_location_id: string;
  pickup_location_details: string;
  return_location_details: string;
  notes: string;
  local_address: string;
  date_of_birth: string; // YYYY-MM-DD or empty
  
  // Biller
  has_separate_biller: boolean;
  biller_name: string;
  biller_email: string;
  biller_address: string;
  communication_preference: string;
  
  // Step 2: Extras & Discounts (multiple)
  selectedExtras: SelectedExtra[];
  discounts: DiscountConfig[];
  
  // Coupon
  appliedCoupon: CouponValidationResult | null;
  
  // Step 3: Contract
  signatureUrl: string | null;
  termsAccepted: boolean;
  
  // Organisation billing
  billing_organisation_id: string | null;

  // Attachments queued for upload
  pendingAttachments: PendingAttachment[];

  // After submission
  reservationId: string | null;
  contractId: string | null;
  contractNumber: string | null;
  reservationNumber: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
}

export const initialDiscountConfig: DiscountConfig = {
  enabled: true,
  type: "fixed",
  value: 0,
  target: "entire_reservation",
  label: "",
};

export const initialWizardState: WizardState = {
  currentStep: 1,
  client_id: "",
  vehicle_id: "",
  start_date: undefined,
  end_date: undefined,
  pickup_time: "10:00",
  return_time: "10:00",
  pickup_location_id: "",
  return_location_id: "",
  pickup_location_details: "",
  return_location_details: "",
  notes: "",
  local_address: "",
  date_of_birth: "",
  communication_preference: "email",
  has_separate_biller: false,
  biller_name: "",
  biller_email: "",
  biller_address: "",
  selectedExtras: [],
  discounts: [],
  appliedCoupon: null,
  signatureUrl: null,
  termsAccepted: false,
  billing_organisation_id: null,
  pendingAttachments: [],
  reservationId: null,
  contractId: null,
  contractNumber: null,
  reservationNumber: null,
  invoiceId: null,
  invoiceNumber: null,
};

export interface StepProps {
  state: WizardState;
  setState: React.Dispatch<React.SetStateAction<WizardState>>;
}
