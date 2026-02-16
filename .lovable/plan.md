

# Onboarding Guide for New Tenants

## Overview
A step-by-step setup wizard that appears for first-time tenant admins, guiding them through configuring their rental business. It displays as a floating checklist panel in the sidebar area and navigates users directly to the relevant page/tab for each step. Users can skip steps, go back, or dismiss the guide entirely.

## Onboarding Steps (in order)

| # | Step | Navigates to | What to configure |
|---|------|-------------|-------------------|
| 1 | General Settings | Settings > General tab | Business name, currency, tax, logo |
| 2 | Website | Settings > Website tab | Public site appearance |
| 3 | Maintenance | Settings > Maintenance tab | Maintenance intervals |
| 4 | Contract Template | Settings > Contract tab | Rental contract template |
| 5 | Locations | Settings > Locations tab | Pickup/return locations |
| 6 | Extras | Settings > Extras tab | Add-ons like GPS, child seat |
| 7 | Categories | Settings > Categories tab | Vehicle categories |
| 8 | Config Options | Settings > Options tab | Fuel types, transmissions |
| 9 | Seasons | Settings > Seasons tab | High/low season pricing |
| 10 | Add Car Model | Fleet page | Create first car model |
| 11 | Add Vehicle | Fleet page | Register first vehicle |
| 12 | First Reservation | Reservations page | Create a booking |

## Technical Approach

### 1. Database Migration
Add a table to track onboarding state per tenant membership:

```sql
CREATE TABLE public.onboarding_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  completed_steps TEXT[] DEFAULT '{}',
  dismissed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(tenant_id, user_id)
);

ALTER TABLE public.onboarding_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own onboarding"
  ON public.onboarding_progress
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
```

### 2. New Hook: `use-onboarding.ts`
- Fetches/creates the onboarding row for current user + tenant
- Exposes: `completedSteps`, `isDismissed`, `isLoading`, `currentStepIndex`, `markStepComplete(stepId)`, `skipStep(stepId)`, `goToStep(index)`, `dismissGuide()`, `resetGuide()`
- Auto-detects completion of some steps by checking if data exists (e.g., if car_models has rows, mark "add-car-model" complete)

### 3. New Component: `OnboardingGuide.tsx`
A collapsible floating panel rendered inside `AppLayout`:
- Shows a progress bar (e.g., "4/12 steps complete")
- Lists all steps as a checklist with completed/current/upcoming states
- Current step is highlighted with a "Go to this step" button that navigates to the correct page and tab
- Each step has a "Skip" button
- "Back" returns to the previous incomplete step
- "Dismiss guide" link at the bottom to permanently hide it
- When all steps are done, shows a congratulations message and auto-hides

### 4. Navigation Logic
For settings steps, navigation uses query params to auto-select the tab:
- Navigate to `/:slug/admin/settings?tab=general`
- The Settings page reads `?tab=` from the URL and sets it as the active tab via `defaultValue`

For Fleet and Reservations, navigate to the page directly. The guide tooltip can prompt "Click the + button to add your first car model."

### 5. Settings Page Update
Modify `Settings.tsx` to read a `tab` query parameter from the URL so the onboarding guide can deep-link to specific tabs:

```typescript
const [searchParams] = useSearchParams();
const defaultTab = searchParams.get("tab") || "general";
// Use as controlled value on Tabs component
```

### 6. AppLayout Integration
Render the `OnboardingGuide` component inside AppLayout, positioned as a dismissible banner or collapsible card below the header. It only renders when `!isDismissed && !allStepsComplete`.

### Files to Create
- `src/hooks/use-onboarding.ts` -- hook for onboarding state management
- `src/components/onboarding/OnboardingGuide.tsx` -- the main guide UI component
- `src/components/onboarding/OnboardingStepItem.tsx` -- individual step row component

### Files to Modify
- `src/components/layout/AppLayout.tsx` -- render OnboardingGuide in the header area
- `src/pages/Settings.tsx` -- read `?tab=` query param for deep-linking
- Database migration for `onboarding_progress` table

