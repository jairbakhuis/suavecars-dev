
CREATE INDEX IF NOT EXISTS idx_reservations_tenant_created ON public.reservations (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reservations_tenant_start ON public.reservations (tenant_id, start_date);
CREATE INDEX IF NOT EXISTS idx_reservations_tenant_status ON public.reservations (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_tenant_client ON public.reservations (tenant_id, client_id);
CREATE INDEX IF NOT EXISTS idx_reservations_tenant_vehicle ON public.reservations (tenant_id, vehicle_id);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_created ON public.invoices (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_paid ON public.invoices (tenant_id, paid_at);
CREATE INDEX IF NOT EXISTS idx_clients_tenant_created ON public.clients (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reservation_extras_reservation ON public.reservation_extras (reservation_id);
