/**
 * Central type definitions for all database entities.
 * Re-exports from individual hooks for backward compatibility,
 * and adds shared types used across modules.
 */

// Re-export all entity types from their canonical hook files
export type { Client } from "@/hooks/use-clients";
export type { Vehicle, VehicleStatus } from "@/hooks/use-vehicles";
export type { CarModel } from "@/hooks/use-car-models";
export type { Reservation, ReservationStatus } from "@/hooks/use-reservations";
export type { Invoice, PaymentStatus, InvoiceType } from "@/hooks/use-invoices";
export type { Contract } from "@/hooks/use-contracts";
export type { Coupon, CouponInsert } from "@/hooks/use-coupons";
export type { RentalExtra, ReservationExtra } from "@/hooks/use-rental-extras";
export type { PickupLocation, SelfPickupAddress } from "@/hooks/use-locations";
export type {
  BusinessSetting,
  CarCategory,
  ExtraCategory,
  ConfigOption,
  Season,
} from "@/hooks/use-settings";

// ─── Shared analytics row types ─────────────────────────────────────────────
// Narrow interfaces for Supabase query result rows used in analytics hooks.

export interface ReservationRow {
  id: string;
  status: string;
  total_amount: number;
  vehicle_id: string;
  client_id: string;
  created_at: string;
  start_date: string;
  end_date: string;
  daily_rate?: number;
  coupon_code?: string | null;
  coupon_discount_amount?: number | null;
  subtotal_before_discount?: number | null;
  reservation_number?: string;
  notes?: string | null;
  vehicles?: VehicleWithModel | null;
}

export interface VehicleWithModel {
  id?: string;
  status?: string;
  license_plate?: string;
  car_models?: {
    brand: string;
    model: string;
    category?: string | null;
  } | null;
}

export interface InvoiceRow {
  id: string;
  total_amount: number;
  amount_paid?: number | null;
  payment_status: string;
  paid_at?: string | null;
  created_at: string;
  invoice_type?: string;
  payment_method?: string | null;
  discount_amount?: number | null;
  reservation_id?: string;
}

export interface ClientRow {
  id: string;
  first_name: string;
  last_name: string;
  created_at: string;
}

export interface MaintenanceRow {
  id: string;
  vehicle_id: string;
  cost: number;
  service_date: string;
}

export interface ReservationExtraRow {
  id: string;
  reservation_id: string;
  rental_extra_id: string;
  quantity: number;
  total_price: number;
  original_price?: number | null;
  applied_price?: number | null;
  savings_amount?: number | null;
  exception_type?: string | null;
  rental_extras?: { name: string } | null;
}

export interface CustomerExceptionRow {
  id: string;
  client_id: string;
  rental_extra_id?: string | null;
  exception_type: string;
}

export interface VehicleSnapshotRow {
  vehicle_count: number;
}

export interface TenantUserRow {
  tenant_id: string;
}

/** KPI card display data used in analytics tab components */
export interface KpiCardData {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
}

/** Granularity type used across analytics */
export type Granularity = "daily" | "weekly" | "monthly";

/** Dynamic object with string keys (e.g., heatmap row, time series point) */
export type DynamicRecord = Record<string, string | number>;
