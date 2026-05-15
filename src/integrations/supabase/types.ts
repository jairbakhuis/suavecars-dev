export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      authorized_admin_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "authorized_admin_emails_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authorized_admin_emails_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      business_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_public: boolean | null
          key: string
          label: string | null
          tenant_id: string | null
          updated_at: string
          value: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean | null
          key: string
          label?: string | null
          tenant_id?: string | null
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean | null
          key?: string
          label?: string | null
          tenant_id?: string | null
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      car_categories: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          sort_order: number | null
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          sort_order?: number | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          sort_order?: number | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "car_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      car_models: {
        Row: {
          brand: string
          category: string | null
          created_at: string
          daily_rate: number
          deposit_amount: number | null
          features: string[] | null
          fuel_type: string | null
          id: string
          image_url: string | null
          is_placeholder: boolean
          luggage_capacity: number | null
          model: string
          monthly_discount_percentage: number | null
          seats: number | null
          tenant_id: string | null
          transmission: string | null
          updated_at: string
          weekly_discount_percentage: number | null
          year: number | null
        }
        Insert: {
          brand: string
          category?: string | null
          created_at?: string
          daily_rate?: number
          deposit_amount?: number | null
          features?: string[] | null
          fuel_type?: string | null
          id?: string
          image_url?: string | null
          is_placeholder?: boolean
          luggage_capacity?: number | null
          model: string
          monthly_discount_percentage?: number | null
          seats?: number | null
          tenant_id?: string | null
          transmission?: string | null
          updated_at?: string
          weekly_discount_percentage?: number | null
          year?: number | null
        }
        Update: {
          brand?: string
          category?: string | null
          created_at?: string
          daily_rate?: number
          deposit_amount?: number | null
          features?: string[] | null
          fuel_type?: string | null
          id?: string
          image_url?: string | null
          is_placeholder?: boolean
          luggage_capacity?: number | null
          model?: string
          monthly_discount_percentage?: number | null
          seats?: number | null
          tenant_id?: string | null
          transmission?: string | null
          updated_at?: string
          weekly_discount_percentage?: number | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "car_models_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_models_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      client_attachments: {
        Row: {
          category: string
          client_id: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          id: string
          notes: string | null
          tenant_id: string
          uploaded_by: string | null
        }
        Insert: {
          category?: string
          client_id: string
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          notes?: string | null
          tenant_id: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          client_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          notes?: string | null
          tenant_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_attachments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_attachments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients_public"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          city: string | null
          communication_preference: string
          country: string | null
          created_at: string
          date_of_birth: string | null
          driver_license_expiry: string | null
          driver_license_image_url: string | null
          driver_license_number: string | null
          email: string | null
          first_name: string
          id: string
          id_number: string | null
          id_type: string | null
          last_name: string
          notes: string | null
          phone: string
          tenant_id: string | null
          updated_at: string
          zoho_contact_id: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          communication_preference?: string
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          driver_license_expiry?: string | null
          driver_license_image_url?: string | null
          driver_license_number?: string | null
          email?: string | null
          first_name: string
          id?: string
          id_number?: string | null
          id_type?: string | null
          last_name: string
          notes?: string | null
          phone: string
          tenant_id?: string | null
          updated_at?: string
          zoho_contact_id?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          communication_preference?: string
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          driver_license_expiry?: string | null
          driver_license_image_url?: string | null
          driver_license_number?: string | null
          email?: string | null
          first_name?: string
          id?: string
          id_number?: string | null
          id_type?: string | null
          last_name?: string
          notes?: string | null
          phone?: string
          tenant_id?: string | null
          updated_at?: string
          zoho_contact_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_reminders: {
        Row: {
          created_at: string
          email_body: string
          email_subject: string
          id: string
          is_active: boolean
          name: string
          reminder_type: string
          tenant_id: string
          time_unit: string
          time_value: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          email_body: string
          email_subject: string
          id?: string
          is_active?: boolean
          name: string
          reminder_type: string
          tenant_id: string
          time_unit: string
          time_value: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          email_body?: string
          email_subject?: string
          id?: string
          is_active?: boolean
          name?: string
          reminder_type?: string
          tenant_id?: string
          time_unit?: string
          time_value?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      config_options: {
        Row: {
          category: string
          created_at: string
          icon: string | null
          id: string
          is_active: boolean | null
          label: string
          sort_order: number | null
          tenant_id: string | null
          updated_at: string
          value: string
        }
        Insert: {
          category: string
          created_at?: string
          icon?: string | null
          id?: string
          is_active?: boolean | null
          label: string
          sort_order?: number | null
          tenant_id?: string | null
          updated_at?: string
          value: string
        }
        Update: {
          category?: string
          created_at?: string
          icon?: string | null
          id?: string
          is_active?: boolean | null
          label?: string
          sort_order?: number | null
          tenant_id?: string | null
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "config_options_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "config_options_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          additional_drivers: string[] | null
          contract_number: string
          created_at: string
          document_locked_at: string | null
          end_mileage: number | null
          fuel_level_end: string | null
          fuel_level_start: string | null
          id: string
          insurance_type: string | null
          notes: string | null
          pickup_document_url: string | null
          reservation_id: string
          return_document_url: string | null
          signature_url: string | null
          signed_at: string | null
          signed_document_url: string | null
          start_mileage: number | null
          tenant_id: string | null
          terms_accepted: boolean | null
          updated_at: string
        }
        Insert: {
          additional_drivers?: string[] | null
          contract_number: string
          created_at?: string
          document_locked_at?: string | null
          end_mileage?: number | null
          fuel_level_end?: string | null
          fuel_level_start?: string | null
          id?: string
          insurance_type?: string | null
          notes?: string | null
          pickup_document_url?: string | null
          reservation_id: string
          return_document_url?: string | null
          signature_url?: string | null
          signed_at?: string | null
          signed_document_url?: string | null
          start_mileage?: number | null
          tenant_id?: string | null
          terms_accepted?: boolean | null
          updated_at?: string
        }
        Update: {
          additional_drivers?: string[] | null
          contract_number?: string
          created_at?: string
          document_locked_at?: string | null
          end_mileage?: number | null
          fuel_level_end?: string | null
          fuel_level_start?: string | null
          id?: string
          insurance_type?: string | null
          notes?: string | null
          pickup_document_url?: string | null
          reservation_id?: string
          return_document_url?: string | null
          signature_url?: string | null
          signed_at?: string | null
          signed_document_url?: string | null
          start_mileage?: number | null
          tenant_id?: string | null
          terms_accepted?: boolean | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          code: string
          condition_discount_type: string | null
          condition_discount_value: number | null
          condition_threshold: number | null
          created_at: string
          description: string | null
          discount_type: string
          discount_value: number
          free_day_minimum_days: number | null
          free_day_mode: string | null
          id: string
          is_active: boolean
          max_discount_cap: number | null
          min_order_value: number | null
          min_rental_days: number | null
          rental_period_end: string | null
          rental_period_start: string | null
          tenant_id: string
          updated_at: string
          usage_count: number
          usage_limit: number | null
          usage_limit_type: string
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          code: string
          condition_discount_type?: string | null
          condition_discount_value?: number | null
          condition_threshold?: number | null
          created_at?: string
          description?: string | null
          discount_type: string
          discount_value: number
          free_day_minimum_days?: number | null
          free_day_mode?: string | null
          id?: string
          is_active?: boolean
          max_discount_cap?: number | null
          min_order_value?: number | null
          min_rental_days?: number | null
          rental_period_end?: string | null
          rental_period_start?: string | null
          tenant_id: string
          updated_at?: string
          usage_count?: number
          usage_limit?: number | null
          usage_limit_type: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          code?: string
          condition_discount_type?: string | null
          condition_discount_value?: number | null
          condition_threshold?: number | null
          created_at?: string
          description?: string | null
          discount_type?: string
          discount_value?: number
          free_day_minimum_days?: number | null
          free_day_mode?: string | null
          id?: string
          is_active?: boolean
          max_discount_cap?: number | null
          min_order_value?: number | null
          min_rental_days?: number | null
          rental_period_end?: string | null
          rental_period_start?: string | null
          tenant_id?: string
          updated_at?: string
          usage_count?: number
          usage_limit?: number | null
          usage_limit_type?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_exceptions: {
        Row: {
          client_id: string
          created_at: string
          custom_price: number | null
          discount_percentage: number | null
          exception_type: string
          fuel_tolerance_eighths: number | null
          id: string
          is_active: boolean
          notes: string | null
          rental_extra_id: string | null
          target_type: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          client_id: string
          created_at?: string
          custom_price?: number | null
          discount_percentage?: number | null
          exception_type: string
          fuel_tolerance_eighths?: number | null
          id?: string
          is_active?: boolean
          notes?: string | null
          rental_extra_id?: string | null
          target_type?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          custom_price?: number | null
          discount_percentage?: number | null
          exception_type?: string
          fuel_tolerance_eighths?: number | null
          id?: string
          is_active?: boolean
          notes?: string | null
          rental_extra_id?: string | null
          target_type?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_exceptions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_exceptions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_exceptions_rental_extra_id_fkey"
            columns: ["rental_extra_id"]
            isOneToOne: false
            referencedRelation: "rental_extras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_exceptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_exceptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      damage_reports: {
        Row: {
          created_at: string
          damage_type: string
          description: string
          id: string
          images: string[] | null
          location_on_vehicle: string | null
          marker_x: number | null
          marker_y: number | null
          notes: string | null
          repair_cost: number | null
          repaired_at: string | null
          reported_at: string
          reservation_id: string | null
          severity: Database["public"]["Enums"]["damage_severity"]
          tenant_id: string | null
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          damage_type: string
          description: string
          id?: string
          images?: string[] | null
          location_on_vehicle?: string | null
          marker_x?: number | null
          marker_y?: number | null
          notes?: string | null
          repair_cost?: number | null
          repaired_at?: string | null
          reported_at?: string
          reservation_id?: string | null
          severity?: Database["public"]["Enums"]["damage_severity"]
          tenant_id?: string | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          damage_type?: string
          description?: string
          id?: string
          images?: string[] | null
          location_on_vehicle?: string | null
          marker_x?: number | null
          marker_y?: number | null
          notes?: string | null
          repair_cost?: number | null
          repaired_at?: string | null
          reported_at?: string
          reservation_id?: string | null
          severity?: Database["public"]["Enums"]["damage_severity"]
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "damage_reports_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_reports_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_reports_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_reports_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_reports_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      document_events: {
        Row: {
          created_at: string
          document_type: string
          generated_at: string
          id: string
          reservation_id: string
          sent_at: string | null
          sent_to_email: string | null
          tenant_id: string
        }
        Insert: {
          created_at?: string
          document_type: string
          generated_at?: string
          id?: string
          reservation_id: string
          sent_at?: string | null
          sent_to_email?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          document_type?: string
          generated_at?: string
          id?: string
          reservation_id?: string
          sent_at?: string | null
          sent_to_email?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      document_snapshots: {
        Row: {
          created_at: string
          id: string
          reservation_id: string
          snapshot_data: Json
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          reservation_id: string
          snapshot_data: Json
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reservation_id?: string
          snapshot_data?: Json
          tenant_id?: string
        }
        Relationships: []
      }
      email_send_logs: {
        Row: {
          email_type: string
          error_message: string | null
          id: string
          reservation_id: string
          retry_count: number | null
          sent_at: string
          status: string
          tenant_id: string | null
        }
        Insert: {
          email_type?: string
          error_message?: string | null
          id?: string
          reservation_id: string
          retry_count?: number | null
          sent_at?: string
          status?: string
          tenant_id?: string | null
        }
        Update: {
          email_type?: string
          error_message?: string | null
          id?: string
          reservation_id?: string
          retry_count?: number | null
          sent_at?: string
          status?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      extra_categories: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          sort_order: number | null
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          sort_order?: number | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          sort_order?: number | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "extra_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extra_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          created_at: string
          description: string
          id: string
          invoice_id: string
          is_taxable: boolean
          line_type: string
          paid_at: string | null
          paid_via_payment_id: string | null
          quantity: number
          tenant_id: string
          total_amount: number
          unit_amount: number
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          invoice_id: string
          is_taxable?: boolean
          line_type?: string
          paid_at?: string | null
          paid_via_payment_id?: string | null
          quantity?: number
          tenant_id: string
          total_amount: number
          unit_amount: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          invoice_id?: string
          is_taxable?: boolean
          line_type?: string
          paid_at?: string | null
          paid_via_payment_id?: string | null
          quantity?: number
          tenant_id?: string
          total_amount?: number
          unit_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_paid_via_payment_id_fkey"
            columns: ["paid_via_payment_id"]
            isOneToOne: false
            referencedRelation: "payment_records"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number | null
          client_id: string | null
          created_at: string
          deposit_applied: number | null
          deposit_received: number | null
          discount_amount: number | null
          due_date: string | null
          export_hash: string | null
          id: string
          invoice_date: string | null
          invoice_number: string
          invoice_type: string
          last_exported_at: string | null
          linked_rental_invoice_id: string | null
          notes: string | null
          paid_at: string | null
          paid_date: string | null
          payment_method: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          reservation_id: string | null
          subtotal: number
          tax_amount: number | null
          tenant_id: string | null
          total_amount: number
          updated_at: string
          vehicle_id: string | null
          zoho_invoice_id: string | null
          zoho_invoice_number: string | null
          zoho_sync_error: string | null
          zoho_sync_status: Database["public"]["Enums"]["zoho_sync_status"]
          zoho_synced_at: string | null
        }
        Insert: {
          amount_paid?: number | null
          client_id?: string | null
          created_at?: string
          deposit_applied?: number | null
          deposit_received?: number | null
          discount_amount?: number | null
          due_date?: string | null
          export_hash?: string | null
          id?: string
          invoice_date?: string | null
          invoice_number: string
          invoice_type?: string
          last_exported_at?: string | null
          linked_rental_invoice_id?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_date?: string | null
          payment_method?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          reservation_id?: string | null
          subtotal: number
          tax_amount?: number | null
          tenant_id?: string | null
          total_amount: number
          updated_at?: string
          vehicle_id?: string | null
          zoho_invoice_id?: string | null
          zoho_invoice_number?: string | null
          zoho_sync_error?: string | null
          zoho_sync_status?: Database["public"]["Enums"]["zoho_sync_status"]
          zoho_synced_at?: string | null
        }
        Update: {
          amount_paid?: number | null
          client_id?: string | null
          created_at?: string
          deposit_applied?: number | null
          deposit_received?: number | null
          discount_amount?: number | null
          due_date?: string | null
          export_hash?: string | null
          id?: string
          invoice_date?: string | null
          invoice_number?: string
          invoice_type?: string
          last_exported_at?: string | null
          linked_rental_invoice_id?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_date?: string | null
          payment_method?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          reservation_id?: string | null
          subtotal?: number
          tax_amount?: number | null
          tenant_id?: string | null
          total_amount?: number
          updated_at?: string
          vehicle_id?: string | null
          zoho_invoice_id?: string | null
          zoho_invoice_number?: string | null
          zoho_sync_error?: string | null
          zoho_sync_status?: Database["public"]["Enums"]["zoho_sync_status"]
          zoho_synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_linked_rental_invoice_id_fkey"
            columns: ["linked_rental_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          dismissed_at: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          message: string
          read_at: string | null
          tenant_id: string
          title: string
          type: string
        }
        Insert: {
          created_at?: string
          dismissed_at?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          message: string
          read_at?: string | null
          tenant_id: string
          title: string
          type: string
        }
        Update: {
          created_at?: string
          dismissed_at?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          message?: string
          read_at?: string | null
          tenant_id?: string
          title?: string
          type?: string
        }
        Relationships: []
      }
      onboarding_progress: {
        Row: {
          completed_steps: string[] | null
          created_at: string | null
          dismissed: boolean | null
          id: string
          tenant_id: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          completed_steps?: string[] | null
          created_at?: string | null
          dismissed?: boolean | null
          id?: string
          tenant_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          completed_steps?: string[] | null
          created_at?: string | null
          dismissed?: boolean | null
          id?: string
          tenant_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_progress_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_progress_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      organisation_clients: {
        Row: {
          client_id: string
          created_at: string
          id: string
          organisation_id: string
          role: string | null
          tenant_id: string
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          organisation_id: string
          role?: string | null
          tenant_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          organisation_id?: string
          role?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organisation_clients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organisation_clients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organisation_clients_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      organisations: {
        Row: {
          address: string | null
          created_at: string
          email: string
          id: string
          industry: string | null
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          tax_id: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          email: string
          id?: string
          industry?: string | null
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          tax_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string
          id?: string
          industry?: string | null
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          tax_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      payment_records: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          invoice_id: string
          notes: string | null
          payment_date: string
          payment_method: string | null
          tenant_id: string
          zoho_payment_id: string | null
          zoho_sync_error: string | null
          zoho_sync_status: string | null
          zoho_synced_at: string | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          invoice_id: string
          notes?: string | null
          payment_date: string
          payment_method?: string | null
          tenant_id: string
          zoho_payment_id?: string | null
          zoho_sync_error?: string | null
          zoho_sync_status?: string | null
          zoho_synced_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          invoice_id?: string
          notes?: string | null
          payment_date?: string
          payment_method?: string | null
          tenant_id?: string
          zoho_payment_id?: string | null
          zoho_sync_error?: string | null
          zoho_sync_status?: string | null
          zoho_synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_records_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          description: string | null
          display_name: string
          group_name: string | null
          id: string
          key: string
        }
        Insert: {
          description?: string | null
          display_name: string
          group_name?: string | null
          id?: string
          key: string
        }
        Update: {
          description?: string | null
          display_name?: string
          group_name?: string | null
          id?: string
          key?: string
        }
        Relationships: []
      }
      pickup_locations: {
        Row: {
          address: string | null
          city: string | null
          closing_time: string | null
          created_at: string
          dropoff_fee: number | null
          email: string | null
          id: string
          is_active: boolean | null
          is_self_pickup: boolean
          latitude: number | null
          longitude: number | null
          name: string
          opening_time: string | null
          operating_hours: string | null
          phone: string | null
          pickup_fee: number | null
          requires_customer_address: boolean | null
          self_pickup_addresses: Json
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          closing_time?: string | null
          created_at?: string
          dropoff_fee?: number | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          is_self_pickup?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          opening_time?: string | null
          operating_hours?: string | null
          phone?: string | null
          pickup_fee?: number | null
          requires_customer_address?: boolean | null
          self_pickup_addresses?: Json
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          closing_time?: string | null
          created_at?: string
          dropoff_fee?: number | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          is_self_pickup?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          opening_time?: string | null
          operating_hours?: string | null
          phone?: string | null
          pickup_fee?: number | null
          requires_customer_address?: boolean | null
          self_pickup_addresses?: Json
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pickup_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pickup_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_invoices: {
        Row: {
          billing_period_end: string
          billing_period_start: string
          created_at: string
          currency: string
          id: string
          invoice_number: string
          notes: string | null
          paid_at: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          subtotal: number
          tax_amount: number
          tenant_id: string
          total_amount: number
          unit_price: number
          updated_at: string
          vehicle_count: number
        }
        Insert: {
          billing_period_end: string
          billing_period_start: string
          created_at?: string
          currency?: string
          id?: string
          invoice_number: string
          notes?: string | null
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          subtotal?: number
          tax_amount?: number
          tenant_id: string
          total_amount?: number
          unit_price?: number
          updated_at?: string
          vehicle_count?: number
        }
        Update: {
          billing_period_end?: string
          billing_period_start?: string
          created_at?: string
          currency?: string
          id?: string
          invoice_number?: string
          notes?: string | null
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          subtotal?: number
          tax_amount?: number
          tenant_id?: string
          total_amount?: number
          unit_price?: number
          updated_at?: string
          vehicle_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "platform_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          label: string | null
          updated_at: string
          value: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          label?: string | null
          updated_at?: string
          value?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          label?: string | null
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          first_name: string | null
          id: string
          last_name: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quotes: {
        Row: {
          acceptance_token: string | null
          accepted_at: string | null
          client_id: string | null
          converted_reservation_id: string | null
          created_at: string
          daily_rate: number | null
          declined_at: string | null
          discount_amount: number | null
          dropoff_location: string | null
          extras: Json | null
          id: string
          notes: string | null
          pickup_location: string | null
          prospect_email: string | null
          prospect_name: string | null
          prospect_phone: string | null
          quote_number: string
          rental_days: number | null
          rental_end_date: string | null
          rental_start_date: string | null
          sent_at: string | null
          sent_to_email: string | null
          status: string
          subtotal: number | null
          tax_amount: number | null
          tenant_id: string
          total_amount: number | null
          updated_at: string
          valid_until: string | null
          vehicle_id: string | null
        }
        Insert: {
          acceptance_token?: string | null
          accepted_at?: string | null
          client_id?: string | null
          converted_reservation_id?: string | null
          created_at?: string
          daily_rate?: number | null
          declined_at?: string | null
          discount_amount?: number | null
          dropoff_location?: string | null
          extras?: Json | null
          id?: string
          notes?: string | null
          pickup_location?: string | null
          prospect_email?: string | null
          prospect_name?: string | null
          prospect_phone?: string | null
          quote_number: string
          rental_days?: number | null
          rental_end_date?: string | null
          rental_start_date?: string | null
          sent_at?: string | null
          sent_to_email?: string | null
          status?: string
          subtotal?: number | null
          tax_amount?: number | null
          tenant_id: string
          total_amount?: number | null
          updated_at?: string
          valid_until?: string | null
          vehicle_id?: string | null
        }
        Update: {
          acceptance_token?: string | null
          accepted_at?: string | null
          client_id?: string | null
          converted_reservation_id?: string | null
          created_at?: string
          daily_rate?: number | null
          declined_at?: string | null
          discount_amount?: number | null
          dropoff_location?: string | null
          extras?: Json | null
          id?: string
          notes?: string | null
          pickup_location?: string | null
          prospect_email?: string | null
          prospect_name?: string | null
          prospect_phone?: string | null
          quote_number?: string
          rental_days?: number | null
          rental_end_date?: string | null
          rental_start_date?: string | null
          sent_at?: string | null
          sent_to_email?: string | null
          status?: string
          subtotal?: number | null
          tax_amount?: number | null
          tenant_id?: string
          total_amount?: number | null
          updated_at?: string
          valid_until?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_converted_reservation_id_fkey"
            columns: ["converted_reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_converted_reservation_id_fkey"
            columns: ["converted_reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_converted_reservation_id_fkey"
            columns: ["converted_reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_logs: {
        Row: {
          id: string
          reminder_id: string
          reservation_id: string
          sent_at: string
        }
        Insert: {
          id?: string
          reminder_id: string
          reservation_id: string
          sent_at?: string
        }
        Update: {
          id?: string
          reminder_id?: string
          reservation_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_logs_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "communication_reminders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_logs_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_logs_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_logs_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_public"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_extras: {
        Row: {
          category: string | null
          created_at: string
          daily_rate: number
          description: string | null
          extra_type: string
          flat_fee: number | null
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          daily_rate?: number
          description?: string | null
          extra_type?: string
          flat_fee?: number | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          daily_rate?: number
          description?: string | null
          extra_type?: string
          flat_fee?: number | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_extras_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extras_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      reservation_extras: {
        Row: {
          applied_price: number | null
          created_at: string
          exception_id: string | null
          exception_type: string | null
          id: string
          original_price: number | null
          quantity: number
          rental_extra_id: string
          reservation_id: string
          savings_amount: number | null
          total_price: number
          unit_price: number
        }
        Insert: {
          applied_price?: number | null
          created_at?: string
          exception_id?: string | null
          exception_type?: string | null
          id?: string
          original_price?: number | null
          quantity?: number
          rental_extra_id: string
          reservation_id: string
          savings_amount?: number | null
          total_price: number
          unit_price: number
        }
        Update: {
          applied_price?: number | null
          created_at?: string
          exception_id?: string | null
          exception_type?: string | null
          id?: string
          original_price?: number | null
          quantity?: number
          rental_extra_id?: string
          reservation_id?: string
          savings_amount?: number | null
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "reservation_extras_exception_id_fkey"
            columns: ["exception_id"]
            isOneToOne: false
            referencedRelation: "customer_exceptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_extras_rental_extra_id_fkey"
            columns: ["rental_extra_id"]
            isOneToOne: false
            referencedRelation: "rental_extras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_extras_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_extras_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_extras_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_public"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          actual_return_date: string | null
          biller_address: string | null
          biller_email: string | null
          biller_name: string | null
          billing_organisation_id: string | null
          client_id: string
          communication_preference: string
          coupon_code: string | null
          coupon_discount_amount: number | null
          coupon_id: string | null
          created_at: string
          daily_rate: number
          date_of_birth: string | null
          deposit_amount: number | null
          deposit_received: boolean
          deposit_received_at: string | null
          end_date: string
          has_separate_biller: boolean
          id: string
          local_address: string | null
          modification_count: number
          notes: string | null
          pickup_location_details: string | null
          pickup_location_id: string | null
          reservation_number: string
          return_location_details: string | null
          return_location_id: string | null
          source: string
          start_date: string
          status: Database["public"]["Enums"]["reservation_status"]
          subtotal_before_discount: number | null
          tenant_id: string | null
          total_amount: number
          updated_at: string
          vehicle_id: string
          viewed_at: string | null
        }
        Insert: {
          actual_return_date?: string | null
          biller_address?: string | null
          biller_email?: string | null
          biller_name?: string | null
          billing_organisation_id?: string | null
          client_id: string
          communication_preference?: string
          coupon_code?: string | null
          coupon_discount_amount?: number | null
          coupon_id?: string | null
          created_at?: string
          daily_rate: number
          date_of_birth?: string | null
          deposit_amount?: number | null
          deposit_received?: boolean
          deposit_received_at?: string | null
          end_date: string
          has_separate_biller?: boolean
          id?: string
          local_address?: string | null
          modification_count?: number
          notes?: string | null
          pickup_location_details?: string | null
          pickup_location_id?: string | null
          reservation_number: string
          return_location_details?: string | null
          return_location_id?: string | null
          source?: string
          start_date: string
          status?: Database["public"]["Enums"]["reservation_status"]
          subtotal_before_discount?: number | null
          tenant_id?: string | null
          total_amount: number
          updated_at?: string
          vehicle_id: string
          viewed_at?: string | null
        }
        Update: {
          actual_return_date?: string | null
          biller_address?: string | null
          biller_email?: string | null
          biller_name?: string | null
          billing_organisation_id?: string | null
          client_id?: string
          communication_preference?: string
          coupon_code?: string | null
          coupon_discount_amount?: number | null
          coupon_id?: string | null
          created_at?: string
          daily_rate?: number
          date_of_birth?: string | null
          deposit_amount?: number | null
          deposit_received?: boolean
          deposit_received_at?: string | null
          end_date?: string
          has_separate_biller?: boolean
          id?: string
          local_address?: string | null
          modification_count?: number
          notes?: string | null
          pickup_location_details?: string | null
          pickup_location_id?: string | null
          reservation_number?: string
          return_location_details?: string | null
          return_location_id?: string | null
          source?: string
          start_date?: string
          status?: Database["public"]["Enums"]["reservation_status"]
          subtotal_before_discount?: number | null
          tenant_id?: string | null
          total_amount?: number
          updated_at?: string
          vehicle_id?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_return_location_id_fkey"
            columns: ["return_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      risk_flag_dismissals: {
        Row: {
          dismissed_at: string
          dismissed_by: string
          id: string
          reasons: string[]
          reservation_id: string
          risk_level: string
          tenant_id: string
        }
        Insert: {
          dismissed_at?: string
          dismissed_by: string
          id?: string
          reasons?: string[]
          reservation_id: string
          risk_level: string
          tenant_id: string
        }
        Update: {
          dismissed_at?: string
          dismissed_by?: string
          id?: string
          reasons?: string[]
          reservation_id?: string
          risk_level?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "risk_flag_dismissals_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "risk_flag_dismissals_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "risk_flag_dismissals_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "risk_flag_dismissals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "risk_flag_dismissals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_id: string
          role_id: string
        }
        Insert: {
          permission_id: string
          role_id: string
        }
        Update: {
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string | null
          description: string | null
          display_name: string
          id: string
          is_system: boolean | null
          name: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          display_name: string
          id?: string
          is_system?: boolean | null
          name: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          display_name?: string
          id?: string
          is_system?: boolean | null
          name?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          created_at: string
          end_date: string
          id: string
          is_active: boolean | null
          name: string
          rate_multiplier: number
          start_date: string
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          is_active?: boolean | null
          name: string
          rate_multiplier?: number
          start_date: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          is_active?: boolean | null
          name?: string
          rate_multiplier?: number
          start_date?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seasons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seasons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_agreements: {
        Row: {
          business_name: string
          created_at: string
          id: string
          ip_address: string | null
          signature_url: string | null
          signed_at: string
          signed_by_name: string
          tenant_id: string
          terms_version: string
        }
        Insert: {
          business_name: string
          created_at?: string
          id?: string
          ip_address?: string | null
          signature_url?: string | null
          signed_at?: string
          signed_by_name: string
          tenant_id: string
          terms_version?: string
        }
        Update: {
          business_name?: string
          created_at?: string
          id?: string
          ip_address?: string | null
          signature_url?: string | null
          signed_at?: string
          signed_by_name?: string
          tenant_id?: string
          terms_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_agreements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_agreements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_memberships: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["tenant_role"]
          tenant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["tenant_role"]
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["tenant_role"]
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_users: {
        Row: {
          created_at: string | null
          id: string
          invited_at: string | null
          invited_by: string | null
          is_active: boolean | null
          joined_at: string | null
          role_id: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          is_active?: boolean | null
          joined_at?: string | null
          role_id: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          is_active?: boolean | null
          joined_at?: string | null
          role_id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_users_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_vehicle_snapshots: {
        Row: {
          created_at: string
          id: string
          snapshot_date: string
          tenant_id: string
          vehicle_count: number
        }
        Insert: {
          created_at?: string
          id?: string
          snapshot_date: string
          tenant_id: string
          vehicle_count?: number
        }
        Update: {
          created_at?: string
          id?: string
          snapshot_date?: string
          tenant_id?: string
          vehicle_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenant_vehicle_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_vehicle_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          analytics_enabled: boolean
          billing_currency: string
          billing_email: string | null
          created_at: string
          custom_domain: string | null
          id: string
          integrations_enabled: boolean
          logo_url: string | null
          name: string
          owner_user_id: string
          primary_color: string | null
          secondary_color: string | null
          setup_wizard_completed: boolean
          slug: string
          stripe_account_id: string | null
          stripe_onboarding_complete: boolean | null
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at: string | null
          updated_at: string
          vehicle_discount_migration_acknowledged: boolean
          zoho_access_token: string | null
          zoho_connected: boolean
          zoho_connected_at: string | null
          zoho_export_currency: string | null
          zoho_last_sync_at: string | null
          zoho_organization_id: string | null
          zoho_refresh_token: string | null
          zoho_region: string | null
          zoho_token_expires_at: string | null
        }
        Insert: {
          analytics_enabled?: boolean
          billing_currency?: string
          billing_email?: string | null
          created_at?: string
          custom_domain?: string | null
          id?: string
          integrations_enabled?: boolean
          logo_url?: string | null
          name: string
          owner_user_id: string
          primary_color?: string | null
          secondary_color?: string | null
          setup_wizard_completed?: boolean
          slug: string
          stripe_account_id?: string | null
          stripe_onboarding_complete?: boolean | null
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at?: string | null
          updated_at?: string
          vehicle_discount_migration_acknowledged?: boolean
          zoho_access_token?: string | null
          zoho_connected?: boolean
          zoho_connected_at?: string | null
          zoho_export_currency?: string | null
          zoho_last_sync_at?: string | null
          zoho_organization_id?: string | null
          zoho_refresh_token?: string | null
          zoho_region?: string | null
          zoho_token_expires_at?: string | null
        }
        Update: {
          analytics_enabled?: boolean
          billing_currency?: string
          billing_email?: string | null
          created_at?: string
          custom_domain?: string | null
          id?: string
          integrations_enabled?: boolean
          logo_url?: string | null
          name?: string
          owner_user_id?: string
          primary_color?: string | null
          secondary_color?: string | null
          setup_wizard_completed?: boolean
          slug?: string
          stripe_account_id?: string | null
          stripe_onboarding_complete?: boolean | null
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at?: string | null
          updated_at?: string
          vehicle_discount_migration_acknowledged?: boolean
          zoho_access_token?: string | null
          zoho_connected?: boolean
          zoho_connected_at?: string | null
          zoho_export_currency?: string | null
          zoho_last_sync_at?: string | null
          zoho_organization_id?: string | null
          zoho_refresh_token?: string | null
          zoho_region?: string | null
          zoho_token_expires_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicle_inspections: {
        Row: {
          created_at: string
          exterior_condition: string | null
          fuel_level: Database["public"]["Enums"]["fuel_level"]
          id: string
          inspected_at: string
          inspected_by: string | null
          inspection_type: string
          interior_condition: string | null
          mileage: number
          notes: string | null
          photos: string[] | null
          reservation_id: string
          signature_url: string | null
          signed_at: string | null
          tenant_id: string | null
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          exterior_condition?: string | null
          fuel_level?: Database["public"]["Enums"]["fuel_level"]
          id?: string
          inspected_at?: string
          inspected_by?: string | null
          inspection_type: string
          interior_condition?: string | null
          mileage: number
          notes?: string | null
          photos?: string[] | null
          reservation_id: string
          signature_url?: string | null
          signed_at?: string | null
          tenant_id?: string | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          exterior_condition?: string | null
          fuel_level?: Database["public"]["Enums"]["fuel_level"]
          id?: string
          inspected_at?: string
          inspected_by?: string | null
          inspection_type?: string
          interior_condition?: string | null
          mileage?: number
          notes?: string | null
          photos?: string[] | null
          reservation_id?: string
          signature_url?: string | null
          signed_at?: string | null
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_inspections_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_inspections_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_inspections_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_inspections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_inspections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_inspections_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_inspections_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_insurance: {
        Row: {
          coverage_type: string | null
          created_at: string
          document_url: string | null
          end_date: string
          id: string
          notes: string | null
          policy_number: string
          premium_amount: number
          provider: string
          start_date: string
          tenant_id: string | null
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          coverage_type?: string | null
          created_at?: string
          document_url?: string | null
          end_date: string
          id?: string
          notes?: string | null
          policy_number: string
          premium_amount?: number
          provider: string
          start_date: string
          tenant_id?: string | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          coverage_type?: string | null
          created_at?: string
          document_url?: string | null
          end_date?: string
          id?: string
          notes?: string | null
          policy_number?: string
          premium_amount?: number
          provider?: string
          start_date?: string
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_insurance_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_insurance_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_insurance_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_insurance_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_maintenance: {
        Row: {
          cost: number
          created_at: string
          damage_report_id: string | null
          description: string
          documents: string[] | null
          id: string
          maintenance_type: string
          mileage_at_service: number
          notes: string | null
          service_date: string
          service_provider: string | null
          tenant_id: string | null
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          cost?: number
          created_at?: string
          damage_report_id?: string | null
          description: string
          documents?: string[] | null
          id?: string
          maintenance_type: string
          mileage_at_service: number
          notes?: string | null
          service_date?: string
          service_provider?: string | null
          tenant_id?: string | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          cost?: number
          created_at?: string
          damage_report_id?: string | null
          description?: string
          documents?: string[] | null
          id?: string
          maintenance_type?: string
          mileage_at_service?: number
          notes?: string | null
          service_date?: string
          service_provider?: string | null
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_maintenance_damage_report_id_fkey"
            columns: ["damage_report_id"]
            isOneToOne: false
            referencedRelation: "damage_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_periodic_inspections: {
        Row: {
          cost: number
          created_at: string
          document_url: string | null
          expiry_date: string
          id: string
          inspection_date: string
          inspection_station: string | null
          inspector_name: string | null
          notes: string | null
          result: string
          tenant_id: string | null
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          cost?: number
          created_at?: string
          document_url?: string | null
          expiry_date: string
          id?: string
          inspection_date: string
          inspection_station?: string | null
          inspector_name?: string | null
          notes?: string | null
          result?: string
          tenant_id?: string | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          cost?: number
          created_at?: string
          document_url?: string | null
          expiry_date?: string
          id?: string
          inspection_date?: string
          inspection_station?: string | null
          inspector_name?: string | null
          notes?: string | null
          result?: string
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_periodic_inspections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_periodic_inspections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_periodic_inspections_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_periodic_inspections_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_road_tax: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          payment_date: string
          period_end: string
          period_start: string
          period_type: string
          tenant_id: string | null
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_date: string
          period_end: string
          period_start: string
          period_type: string
          tenant_id?: string | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_date?: string
          period_end?: string
          period_start?: string
          period_type?: string
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_road_tax_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_road_tax_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_road_tax_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_road_tax_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          car_model_id: string
          color: string | null
          created_at: string
          depreciation_years: number | null
          hidden_from_website: boolean
          id: string
          insurance_expiry: string | null
          is_placeholder: boolean
          last_maintenance_km: number | null
          license_plate: string
          mileage: number | null
          notes: string | null
          planned_sell_date: string | null
          purchase_date: string | null
          purchase_price: number | null
          registration_expiry: string | null
          residual_value: number | null
          sell_recommended: boolean
          sell_recommended_at: string | null
          sell_recommended_reasons: Json
          sell_threshold_maintenance_pct: number | null
          sell_threshold_mileage: number | null
          sold_amount: number | null
          sold_at: string | null
          status: Database["public"]["Enums"]["vehicle_status"]
          status_end_date: string | null
          status_notes: string | null
          status_start_date: string | null
          tenant_id: string | null
          updated_at: string
          vin: string | null
        }
        Insert: {
          car_model_id: string
          color?: string | null
          created_at?: string
          depreciation_years?: number | null
          hidden_from_website?: boolean
          id?: string
          insurance_expiry?: string | null
          is_placeholder?: boolean
          last_maintenance_km?: number | null
          license_plate: string
          mileage?: number | null
          notes?: string | null
          planned_sell_date?: string | null
          purchase_date?: string | null
          purchase_price?: number | null
          registration_expiry?: string | null
          residual_value?: number | null
          sell_recommended?: boolean
          sell_recommended_at?: string | null
          sell_recommended_reasons?: Json
          sell_threshold_maintenance_pct?: number | null
          sell_threshold_mileage?: number | null
          sold_amount?: number | null
          sold_at?: string | null
          status?: Database["public"]["Enums"]["vehicle_status"]
          status_end_date?: string | null
          status_notes?: string | null
          status_start_date?: string | null
          tenant_id?: string | null
          updated_at?: string
          vin?: string | null
        }
        Update: {
          car_model_id?: string
          color?: string | null
          created_at?: string
          depreciation_years?: number | null
          hidden_from_website?: boolean
          id?: string
          insurance_expiry?: string | null
          is_placeholder?: boolean
          last_maintenance_km?: number | null
          license_plate?: string
          mileage?: number | null
          notes?: string | null
          planned_sell_date?: string | null
          purchase_date?: string | null
          purchase_price?: number | null
          registration_expiry?: string | null
          residual_value?: number | null
          sell_recommended?: boolean
          sell_recommended_at?: string | null
          sell_recommended_reasons?: Json
          sell_threshold_maintenance_pct?: number | null
          sell_threshold_mileage?: number | null
          sold_amount?: number | null
          sold_at?: string | null
          status?: Database["public"]["Enums"]["vehicle_status"]
          status_end_date?: string | null
          status_notes?: string | null
          status_start_date?: string | null
          tenant_id?: string | null
          updated_at?: string
          vin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_car_model_id_fkey"
            columns: ["car_model_id"]
            isOneToOne: false
            referencedRelation: "car_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      clients_public: {
        Row: {
          address: string | null
          city: string | null
          communication_preference: string | null
          country: string | null
          created_at: string | null
          date_of_birth: string | null
          email: string | null
          first_name: string | null
          id: string | null
          last_name: string | null
          phone: string | null
          tenant_id: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          communication_preference?: string | null
          country?: string | null
          created_at?: string | null
          date_of_birth?: string | null
          email?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
          phone?: string | null
          tenant_id?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          communication_preference?: string | null
          country?: string | null
          created_at?: string | null
          date_of_birth?: string | null
          email?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
          phone?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations_availability: {
        Row: {
          end_date: string | null
          id: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["reservation_status"] | null
          tenant_id: string | null
          vehicle_id: string | null
        }
        Insert: {
          end_date?: string | null
          id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["reservation_status"] | null
          tenant_id?: string | null
          vehicle_id?: string | null
        }
        Update: {
          end_date?: string | null
          id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["reservation_status"] | null
          tenant_id?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations_public: {
        Row: {
          client_id: string | null
          communication_preference: string | null
          created_at: string | null
          daily_rate: number | null
          deposit_amount: number | null
          end_date: string | null
          id: string | null
          notes: string | null
          pickup_location_details: string | null
          pickup_location_id: string | null
          reservation_number: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["reservation_status"] | null
          tenant_id: string | null
          total_amount: number | null
          vehicle_id: string | null
        }
        Insert: {
          client_id?: string | null
          communication_preference?: string | null
          created_at?: string | null
          daily_rate?: number | null
          deposit_amount?: number | null
          end_date?: string | null
          id?: string | null
          notes?: string | null
          pickup_location_details?: string | null
          pickup_location_id?: string | null
          reservation_number?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["reservation_status"] | null
          tenant_id?: string | null
          total_amount?: number | null
          vehicle_id?: string | null
        }
        Update: {
          client_id?: string | null
          communication_preference?: string | null
          created_at?: string | null
          daily_rate?: number | null
          deposit_amount?: number | null
          end_date?: string | null
          id?: string | null
          notes?: string | null
          pickup_location_details?: string | null
          pickup_location_id?: string | null
          reservation_number?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["reservation_status"] | null
          tenant_id?: string | null
          total_amount?: number | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants_public: {
        Row: {
          analytics_enabled: boolean | null
          custom_domain: string | null
          id: string | null
          integrations_enabled: boolean | null
          logo_url: string | null
          name: string | null
          primary_color: string | null
          secondary_color: string | null
          setup_wizard_completed: boolean | null
          slug: string | null
          subscription_status:
            | Database["public"]["Enums"]["subscription_status"]
            | null
          zoho_connected: boolean | null
        }
        Insert: {
          analytics_enabled?: boolean | null
          custom_domain?: string | null
          id?: string | null
          integrations_enabled?: boolean | null
          logo_url?: string | null
          name?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          setup_wizard_completed?: boolean | null
          slug?: string | null
          subscription_status?:
            | Database["public"]["Enums"]["subscription_status"]
            | null
          zoho_connected?: boolean | null
        }
        Update: {
          analytics_enabled?: boolean | null
          custom_domain?: string | null
          id?: string | null
          integrations_enabled?: boolean | null
          logo_url?: string | null
          name?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          setup_wizard_completed?: boolean | null
          slug?: string | null
          subscription_status?:
            | Database["public"]["Enums"]["subscription_status"]
            | null
          zoho_connected?: boolean | null
        }
        Relationships: []
      }
      vehicles_public: {
        Row: {
          car_model_id: string | null
          color: string | null
          created_at: string | null
          hidden_from_website: boolean | null
          id: string | null
          is_placeholder: boolean | null
          status: Database["public"]["Enums"]["vehicle_status"] | null
          tenant_id: string | null
        }
        Insert: {
          car_model_id?: string | null
          color?: string | null
          created_at?: string | null
          hidden_from_website?: boolean | null
          id?: string | null
          is_placeholder?: boolean | null
          status?: Database["public"]["Enums"]["vehicle_status"] | null
          tenant_id?: string | null
        }
        Update: {
          car_model_id?: string | null
          color?: string | null
          created_at?: string | null
          hidden_from_website?: boolean | null
          id?: string | null
          is_placeholder?: boolean | null
          status?: Database["public"]["Enums"]["vehicle_status"] | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_car_model_id_fkey"
            columns: ["car_model_id"]
            isOneToOne: false
            referencedRelation: "car_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants_public"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      count_tenant_vehicles: { Args: { _tenant_id: string }; Returns: number }
      get_user_role: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: string
      }
      get_user_tenant_ids: { Args: { _user_id: string }; Returns: string[] }
      has_permission: {
        Args: { _permission_key: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_tenant_role: {
        Args: {
          _role: Database["public"]["Enums"]["tenant_role"]
          _tenant_id: string
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_or_tenant_member: {
        Args: { _user_id: string }
        Returns: boolean
      }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      is_tenant_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_tenant_staff: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_vehicle_available: {
        Args: {
          _rental_end: string
          _rental_start: string
          _vehicle_id: string
        }
        Returns: boolean
      }
      lookup_client_id:
        | { Args: { _email: string; _tenant_id: string }; Returns: string }
        | {
            Args: {
              _date_of_birth: string
              _first_name: string
              _last_name: string
              _tenant_id: string
            }
            Returns: string
          }
      public_update_client_booking: {
        Args: {
          _address?: string
          _city?: string
          _client_id: string
          _communication_preference?: string
          _country?: string
          _driver_license_expiry?: string
          _driver_license_image_url?: string
          _driver_license_number?: string
          _first_name: string
          _last_name: string
          _phone: string
          _tenant_id: string
        }
        Returns: undefined
      }
      user_has_tenant_access: { Args: { _tenant_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "staff" | "super_admin"
      damage_severity: "minor" | "moderate" | "severe"
      fuel_level:
        | "empty"
        | "quarter"
        | "half"
        | "three_quarters"
        | "full"
        | "two_eighths"
        | "three_eighths"
        | "four_eighths"
        | "five_eighths"
        | "six_eighths"
        | "seven_eighths"
      payment_status: "pending" | "paid" | "partial" | "overdue" | "refunded"
      reservation_status:
        | "pending"
        | "confirmed"
        | "active"
        | "completed"
        | "cancelled"
      subscription_status:
        | "active"
        | "trial"
        | "suspended"
        | "cancelled"
        | "demo"
        | "trial_expired"
      tenant_role: "owner" | "admin" | "staff"
      vehicle_status:
        | "available"
        | "rented"
        | "maintenance"
        | "reserved"
        | "sold"
      zoho_sync_status: "pending" | "synced" | "failed" | "not_connected"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "staff", "super_admin"],
      damage_severity: ["minor", "moderate", "severe"],
      fuel_level: [
        "empty",
        "quarter",
        "half",
        "three_quarters",
        "full",
        "two_eighths",
        "three_eighths",
        "four_eighths",
        "five_eighths",
        "six_eighths",
        "seven_eighths",
      ],
      payment_status: ["pending", "paid", "partial", "overdue", "refunded"],
      reservation_status: [
        "pending",
        "confirmed",
        "active",
        "completed",
        "cancelled",
      ],
      subscription_status: [
        "active",
        "trial",
        "suspended",
        "cancelled",
        "demo",
        "trial_expired",
      ],
      tenant_role: ["owner", "admin", "staff"],
      vehicle_status: [
        "available",
        "rented",
        "maintenance",
        "reserved",
        "sold",
      ],
      zoho_sync_status: ["pending", "synced", "failed", "not_connected"],
    },
  },
} as const
